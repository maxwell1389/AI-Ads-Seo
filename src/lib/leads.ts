/**
 * Lead parsing and webhook formatting.
 *
 * Lives outside `app/api/lead/route.ts` for one reason: Next.js only permits a
 * fixed set of exports from a route module, so anything defined there cannot be
 * imported by a test. The formatting rules are the part most likely to be wrong
 * — a chat robot silently drops a body whose envelope it does not recognise —
 * so they are the part that most needs tests.
 */

export interface LeadPayload {
  email: string;
  context: string;
  teamSize: string;
  /** Route path the form was submitted from, including any locale prefix. */
  source: string;
  /** Which language version the lead came from; empty when not stated. */
  locale: string;
}

export type Lead = LeadPayload & { receivedAt: string };

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const KNOWN_LOCALES = ["en", "zh"];

const LIMITS = {
  email: 254,
  context: 500,
  teamSize: 20,
  source: 200,
} as const;

function bounded(value: unknown, limit: number): string {
  return typeof value === "string" ? value.slice(0, limit) : "";
}

/**
 * Validate a submission. Returns null when it is not a usable lead.
 *
 * `locale` is checked against the site's own list rather than forwarded: it
 * ends up in whatever downstream system consumes leads, and an arbitrary
 * client-supplied string is not worth trusting just because a client sent it.
 */
export function parseLead(body: unknown): LeadPayload | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;

  const email = typeof record.email === "string" ? record.email.trim() : "";
  if (!EMAIL.test(email) || email.length > LIMITS.email) return null;

  const locale = typeof record.locale === "string" ? record.locale.trim() : "";

  return {
    email,
    context: bounded(record.context, LIMITS.context),
    teamSize: bounded(record.teamSize, LIMITS.teamSize),
    source: bounded(record.source, LIMITS.source),
    locale: KNOWN_LOCALES.includes(locale) ? locale : "",
  };
}

// ---------------------------------------------------------------------------
// Destination formats
// ---------------------------------------------------------------------------

export type WebhookFormat = "json" | "slack" | "feishu" | "dingtalk";

const FORMATS: WebhookFormat[] = ["json", "slack", "feishu", "dingtalk"];

/**
 * Resolve `LEAD_WEBHOOK_FORMAT`, defaulting to raw JSON.
 *
 * Defaulting rather than erroring matters: raw JSON is what Zapier, Make, n8n,
 * a CRM ingest endpoint and your own function all want, and an unrecognised
 * value should not take lead capture down.
 */
export function formatOf(raw: string | undefined): WebhookFormat {
  const value = (raw ?? "").trim().toLowerCase();
  return (FORMATS as string[]).includes(value) ? (value as WebhookFormat) : "json";
}

/**
 * Human-readable summary for chat destinations.
 *
 * Labels stay bilingual rather than switching on the lead's locale: the reader
 * is the operator, who may handle leads from both sites, and a message that
 * changes language per lead is harder to scan in a busy channel. The lead's own
 * locale appears as a field, which is the part that actually matters.
 *
 * Blank optional fields are omitted entirely. An empty "团队规模:" line in a
 * chat notification is noise that trains people to stop reading them.
 */
export function describeLead(lead: Lead): string {
  const lines = [
    "新线索 / New lead",
    `邮箱 email: ${lead.email}`,
    `语言 locale: ${lead.locale || "unspecified"}`,
    `来源页面 source: ${lead.source || "unspecified"}`,
  ];
  if (lead.teamSize) lines.push(`团队规模 team size: ${lead.teamSize}`);
  if (lead.context) lines.push(`需求 context: ${lead.context}`);
  lines.push(`时间 at: ${lead.receivedAt}`);
  return lines.join("\n");
}

/**
 * Serialise for the destination.
 *
 * Each chat platform requires its own envelope and silently drops a body that
 * does not match it, which is why the format is an explicit setting rather than
 * something discovered by watching leads fail to arrive.
 */
export function webhookBody(format: WebhookFormat, lead: Lead): string {
  switch (format) {
    case "slack":
      return JSON.stringify({ text: describeLead(lead) });
    case "feishu":
      return JSON.stringify({ msg_type: "text", content: { text: describeLead(lead) } });
    case "dingtalk":
      return JSON.stringify({ msgtype: "text", text: { content: describeLead(lead) } });
    default:
      return JSON.stringify(lead);
  }
}
