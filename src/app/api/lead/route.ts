import { NextResponse } from "next/server";
import { isLocale } from "@/lib/i18n";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reject anything past this; a lead payload is a few hundred bytes. */
const MAX_BYTES = 4_000;

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

interface LeadPayload {
  email: string;
  context: string;
  teamSize: string;
  source: string;
  /** Which language version the lead came from — the first thing you want to segment by. */
  locale: string;
}

function parse(body: unknown): LeadPayload | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;
  const email = typeof record.email === "string" ? record.email.trim() : "";
  if (!EMAIL.test(email) || email.length > 254) return null;

  const locale = typeof record.locale === "string" ? record.locale : "";

  return {
    email,
    context: typeof record.context === "string" ? record.context.slice(0, 500) : "",
    teamSize: typeof record.teamSize === "string" ? record.teamSize.slice(0, 20) : "",
    source: typeof record.source === "string" ? record.source.slice(0, 200) : "",
    // Validated rather than passed through: an arbitrary string here lands in
    // whatever downstream system consumes leads, and "zh" is not a value worth
    // trusting just because a client sent it.
    locale: isLocale(locale) ? locale : "",
  };
}

/**
 * Capture a lead and hand it off.
 *
 * Deliberately stateless: it forwards to `LEAD_WEBHOOK_URL` (Slack, Feishu,
 * DingTalk, Zapier, a CRM endpoint — anything that takes a JSON POST) and
 * otherwise logs. That keeps the site a static build with no database to
 * provision, and lets the operator repoint leads without a redeploy.
 *
 * Not handled here, and worth knowing before this takes real traffic: there is
 * no rate limiting and no CAPTCHA. On Vercel, put a WAF rule or Upstash
 * Ratelimit in front of this route if it starts attracting abuse.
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

  const lead = parse(body);
  if (!lead) {
    return NextResponse.json({ error: "A valid email address is required" }, { status: 400 });
  }

  const record = { ...lead, receivedAt: new Date().toISOString() };
  const webhook = process.env.LEAD_WEBHOOK_URL;

  if (!webhook) {
    /*
     * In production this is a misconfiguration, not a fallback. Returning
     * success here would show the visitor "thanks, that is in" while the lead
     * went nowhere — and the operator would discover it months later as an
     * absence of leads rather than as an error. Failing loudly on the first
     * test submission is far cheaper.
     *
     * The lead is still logged, so it is recoverable from the deployment logs.
     */
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[lead] LEAD_WEBHOOK_URL is not set; lead NOT delivered:",
        JSON.stringify(record),
      );
      return NextResponse.json(
        { error: "Lead capture is not configured on this deployment" },
        { status: 503 },
      );
    }
    console.warn("[lead] LEAD_WEBHOOK_URL is not set; lead logged only:", JSON.stringify(record));
    return NextResponse.json({ ok: true, delivered: false });
  }

  try {
    const forwarded = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(8_000),
    });
    if (!forwarded.ok) {
      console.error(`[lead] webhook responded ${forwarded.status}`, JSON.stringify(record));
      return NextResponse.json({ error: "Could not record your request" }, { status: 502 });
    }
  } catch (error) {
    console.error("[lead] webhook failed", error, JSON.stringify(record));
    return NextResponse.json({ error: "Could not record your request" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, delivered: true });
}
