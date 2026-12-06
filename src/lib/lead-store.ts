/**
 * Lead persistence.
 *
 * The webhook in `leads.ts` is a notification: it tells you a lead arrived. It
 * is not a record, because a chat message is not something you can filter,
 * deduplicate or work through six weeks later. This module is the durable half.
 *
 * Two backends, selected by `LEAD_STORE`:
 *
 *   feishu-bitable — rows in a Feishu Bitable. Chosen as the default
 *     recommendation for a China-based operator because the data lands somewhere
 *     readable without a VPN, inside a tool they already have open, with no
 *     infrastructure to provision.
 *   postgres — a `leads` table over the standard wire protocol, so Neon,
 *     Supabase, Vercel Postgres and RDS all work. See `scripts/schema.sql`.
 *
 * Google Sheets was considered and rejected: for an operator in mainland China
 * the sheet itself is not reliably reachable, and storing leads somewhere you
 * cannot open is not persistence.
 *
 * Misconfiguration fails loudly, in the same shape as the webhook. A store that
 * silently accepts writes it then drops is indistinguishable from working right
 * up until the moment you need the data.
 */

import type { Lead } from "./leads.ts";

export type StoreKind = "none" | "feishu-bitable" | "postgres" | "unknown";

const SUPPORTED: readonly string[] = ["feishu-bitable", "postgres"];

const FEISHU_VARS = [
  "LEAD_FEISHU_APP_ID",
  "LEAD_FEISHU_APP_SECRET",
  "LEAD_FEISHU_APP_TOKEN",
  "LEAD_FEISHU_TABLE_ID",
] as const;

type Env = Record<string, string | undefined>;

function present(value: string | undefined): boolean {
  return typeof value === "string" && value.trim() !== "";
}

export function resolveStore(env: Env = process.env): StoreKind {
  const raw = (env.LEAD_STORE ?? "").trim().toLowerCase();
  if (raw === "") return "none";
  return SUPPORTED.includes(raw) ? (raw as StoreKind) : "unknown";
}

/**
 * Every reason the configured store would not work.
 *
 * Checked at startup rather than at write time, so a missing variable surfaces
 * on the first request instead of after a lead has already been accepted and
 * dropped.
 */
export function storeProblems(env: Env = process.env): string[] {
  const kind = resolveStore(env);
  if (kind === "none") return [];
  if (kind === "unknown") {
    return [`LEAD_STORE "${env.LEAD_STORE}" is not supported; use feishu-bitable or postgres`];
  }
  if (kind === "feishu-bitable") {
    return FEISHU_VARS.filter((name) => !present(env[name])).map(
      (name) => `${name} is required for feishu-bitable`,
    );
  }
  return present(env.DATABASE_URL) ? [] : ["DATABASE_URL is required for postgres"];
}

// ---------------------------------------------------------------------------
// Field mapping
// ---------------------------------------------------------------------------

/**
 * Shown instead of an empty string for a field the visitor left blank.
 *
 * An empty Bitable cell is indistinguishable from "never collected" when you
 * filter the table later, and some field types reject an empty string outright.
 */
const BLANK = "—";

const BLANK_LOCALE = "未知";

/**
 * The lead as a Bitable record.
 *
 * Column names are fixed and documented; create the table with these headers.
 * Making them configurable would mean one more env var per deployment for no
 * gain — renaming a column in Bitable is easier than getting six variables
 * right.
 */
export function feishuFields(lead: Lead): Record<string, string> {
  return {
    邮箱: lead.email,
    语言: lead.locale || BLANK_LOCALE,
    来源页面: lead.source || BLANK,
    团队规模: lead.teamSize || BLANK,
    需求: lead.context || BLANK,
    收到时间: lead.receivedAt,
  };
}

/**
 * The lead as an insert.
 *
 * Blanks become NULL rather than empty strings so `WHERE team_size IS NULL`
 * means "not collected" and a partial index or a filter stays usable.
 */
export function leadRow(lead: Lead): { columns: string[]; values: Array<string | null> } {
  const nullIfBlank = (value: string) => (value.trim() === "" ? null : value);
  return {
    columns: ["email", "locale", "source", "team_size", "context", "received_at"],
    values: [
      lead.email,
      nullIfBlank(lead.locale),
      nullIfBlank(lead.source),
      nullIfBlank(lead.teamSize),
      nullIfBlank(lead.context),
      lead.receivedAt,
    ],
  };
}

// ---------------------------------------------------------------------------
// Backends
// ---------------------------------------------------------------------------

const TIMEOUT_MS = 8_000;

async function feishuTenantToken(env: Env): Promise<string> {
  const response = await fetch(
    "https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        app_id: env.LEAD_FEISHU_APP_ID,
        app_secret: env.LEAD_FEISHU_APP_SECRET,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    code?: number;
    msg?: string;
    tenant_access_token?: string;
  } | null;

  if (!response.ok || data?.code !== 0 || !data.tenant_access_token) {
    throw new Error(`Feishu auth failed (${response.status}): ${data?.msg ?? "no response"}`);
  }
  return data.tenant_access_token;
}

async function storeInFeishu(lead: Lead, env: Env): Promise<void> {
  const token = await feishuTenantToken(env);
  const url =
    `https://open.feishu.cn/open-apis/bitable/v1/apps/${env.LEAD_FEISHU_APP_TOKEN}` +
    `/tables/${env.LEAD_FEISHU_TABLE_ID}/records`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: feishuFields(lead) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await response.json().catch(() => null)) as { code?: number; msg?: string } | null;

  if (!response.ok || data?.code !== 0) {
    throw new Error(`Feishu insert failed (${response.status}): ${data?.msg ?? "no response"}`);
  }
}

async function storeInPostgres(lead: Lead, env: Env): Promise<void> {
  // Imported lazily: a deployment using Feishu should not pay for loading a
  // Postgres client on every request, and one using neither should not need the
  // package present at all.
  const pg = (await import("pg")).default;
  const { columns, values } = leadRow(lead);

  const sslMode = (env.DATABASE_SSL ?? "require").trim().toLowerCase();
  const ssl =
    sslMode === "disable"
      ? false
      : { rejectUnauthorized: sslMode !== "no-verify" };

  const client = new pg.Client({ connectionString: env.DATABASE_URL, ssl });
  await client.connect();
  try {
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
    await client.query(
      `INSERT INTO leads (${columns.join(", ")}) VALUES (${placeholders})`,
      values,
    );
  } finally {
    await client.end();
  }
}

export interface StoreResult {
  stored: boolean;
  kind: StoreKind;
  /** Present when the write failed or was skipped. */
  detail?: string;
}

/**
 * Write a lead to the configured store.
 *
 * Never throws. The caller decides what a failure means — usually "the webhook
 * still delivered, so warn loudly but do not fail the visitor's submission" —
 * and an exception escaping from here would turn a persistence problem into a
 * broken form.
 */
export async function persistLead(lead: Lead, env: Env = process.env): Promise<StoreResult> {
  const kind = resolveStore(env);

  if (kind === "none") {
    return { stored: false, kind, detail: "no store configured (LEAD_STORE unset)" };
  }

  const problems = storeProblems(env);
  if (problems.length > 0) {
    return { stored: false, kind, detail: problems.join("; ") };
  }

  try {
    if (kind === "feishu-bitable") await storeInFeishu(lead, env);
    else await storeInPostgres(lead, env);
    return { stored: true, kind };
  } catch (error) {
    return {
      stored: false,
      kind,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
