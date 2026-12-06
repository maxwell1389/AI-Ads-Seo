import { NextResponse } from "next/server";
import { formatOf, parseLead, webhookBody, webhookSucceeded, type Lead } from "@/lib/leads";
import { isLikelyBot, takeRateSlot } from "@/lib/lead-guard";
import { persistLead, resolveStore, storeProblems } from "@/lib/lead-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reject anything past this; a lead payload is a few hundred bytes. */
const MAX_BYTES = 4_000;

/** Submissions per source IP per window. Generous: a real person fills this once. */
const RATE_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 };

/*
 * Module-scoped, so it bounds bursts on a warm instance. On a serverless
 * deployment each cold instance starts empty, which is a real limitation and
 * the reason this is not the primary defence — see lead-guard.ts.
 */
const rateStore = new Map<string, number[]>();

/** Best-effort client identity. Vercel sets x-forwarded-for; may be a list. */
function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "unknown";
}

/**
 * Capture a lead, notify, and persist.
 *
 * Notification (`LEAD_WEBHOOK_URL`) and persistence (`LEAD_STORE`) are
 * independent channels, and deliberately so. A chat message tells you a lead
 * arrived; a row in a table is what you work through six weeks later. Either
 * alone is a partial answer, so both are attempted and a failure in one does not
 * cancel the other.
 *
 * The visitor sees success if at least one channel took the lead. If both fail
 * the submission returns 502 — the lead is still in the deployment log, so it is
 * recoverable, but pretending otherwise would mean losing it silently.
 *
 * Not handled here: rate limiting and CAPTCHA. On Vercel, put a WAF rule or
 * Upstash Ratelimit in front of this route before driving real traffic. Feishu
 * and DingTalk robots with signature verification enabled are not supported —
 * use a keyword-triggered robot, or terminate the signature upstream.
 */
export async function POST(request: Request) {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ error: "Unreadable request body" }, { status: 400 });
  }

  if (raw.length > MAX_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const record = body as Record<string, unknown>;

  /*
   * Bot checks run before validation and before any delivery, and a detected
   * bot gets a success response. Telling a script it failed teaches whoever
   * wrote it which signal to fix; a silent no-op costs them nothing to keep
   * doing and gets them nothing.
   */
  const verdict = isLikelyBot({
    honeypot: typeof record.company === "string" ? record.company : "",
    elapsedMs: typeof record.elapsedMs === "number" ? record.elapsedMs : undefined,
  });
  if (verdict.bot) {
    console.info(`[lead] discarded as ${verdict.reason} from ${clientKey(request)}`);
    return NextResponse.json({ ok: true, discarded: true });
  }

  const key = clientKey(request);
  const slot = takeRateSlot(rateStore, key, Date.now(), RATE_LIMIT);
  if (!slot.allowed) {
    const retryAfter = Math.ceil((slot.retryAfterMs ?? 0) / 1000);
    console.warn(`[lead] rate limited ${key}; retry after ${retryAfter}s`);
    return NextResponse.json(
      { error: "Too many submissions. Try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const parsed = parseLead(body);
  if (!parsed) {
    return NextResponse.json({ error: "A valid email address is required" }, { status: 400 });
  }

  const lead: Lead = { ...parsed, receivedAt: new Date().toISOString() };
  const production = process.env.NODE_ENV === "production";

  const webhook = process.env.LEAD_WEBHOOK_URL;
  const storeKind = resolveStore();
  const configProblems = storeProblems();
  const storeEnabled = storeKind === "feishu-bitable" || storeKind === "postgres";

  /*
   * Misconfiguration is checked before accepting the lead. Returning success
   * here would show the visitor "thanks, that is in" while the lead went
   * nowhere, and the operator would discover it months later as an absence of
   * leads rather than as an error. Failing on the first test submission is far
   * cheaper. Local development is exempt: nothing is being lost, and requiring
   * credentials to try the form would make it untestable.
   */
  if (production && configProblems.length > 0) {
    console.error("[lead] store misconfigured, lead NOT accepted:", configProblems.join("; "));
    return NextResponse.json({ error: configProblems.join("; ") }, { status: 503 });
  }
  if (production && !webhook && !storeEnabled) {
    console.error(
      "[lead] neither LEAD_WEBHOOK_URL nor LEAD_STORE is set; lead NOT delivered:",
      JSON.stringify(lead),
    );
    return NextResponse.json(
      { error: "Lead capture is not configured on this deployment" },
      { status: 503 },
    );
  }

  // --- persist -------------------------------------------------------------
  const store = storeEnabled
    ? await persistLead(lead)
    : { stored: false, kind: storeKind, detail: "no store configured (LEAD_STORE unset)" };

  if (!store.stored && storeEnabled) {
    // Loud, and with the whole lead: this is the copy you would re-insert by
    // hand if the store stays down.
    console.error(
      `[lead] store (${store.kind}) failed: ${store.detail}; lead retained in log:`,
      JSON.stringify(lead),
    );
  }

  // --- notify --------------------------------------------------------------
  let notified = false;
  if (webhook) {
    const format = formatOf(process.env.LEAD_WEBHOOK_FORMAT);
    const payload = webhookBody(format, lead);
    try {
      const forwarded = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        signal: AbortSignal.timeout(8_000),
      });
      // The body, not the status, decides this. Feishu, DingTalk and Slack all
      // answer HTTP 200 when they reject a message, so `forwarded.ok` alone
      // would report every lead as delivered while the robot discarded them.
      const responseText = await forwarded.text().catch(() => "");
      const verdict = webhookSucceeded(format, forwarded.status, responseText);
      if (verdict.ok) {
        notified = true;
      } else {
        console.error(
          `[lead] webhook rejected the lead (${verdict.detail}); lead retained in log:`,
          JSON.stringify(lead),
        );
      }
    } catch (error) {
      console.error(
        "[lead] webhook failed; lead retained in log:",
        error instanceof Error ? error.message : error,
        JSON.stringify(lead),
      );
    }
  }

  if (!store.stored && !notified) {
    if (!production) {
      // Nothing is configured locally; echoing the lead back is more useful
      // than an error when you are trying the form out.
      console.warn("[lead] no destination configured; lead logged only:", JSON.stringify(lead));
      return NextResponse.json({ ok: true, stored: false, notified: false });
    }
    return NextResponse.json({ error: "Could not record your request" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, stored: store.stored, notified });
}
