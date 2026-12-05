import { NextResponse } from "next/server";
import { formatOf, parseLead, webhookBody } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reject anything past this; a lead payload is a few hundred bytes. */
const MAX_BYTES = 4_000;

/**
 * Capture a lead and hand it off.
 *
 * Deliberately stateless: it forwards to `LEAD_WEBHOOK_URL` (Feishu, DingTalk,
 * Slack, Zapier, Make, a CRM endpoint — anything that takes a POST) and
 * otherwise logs. That keeps the site a static build with no database to
 * provision, and lets the operator repoint leads without a redeploy.
 *
 * Set `LEAD_WEBHOOK_FORMAT` to match the destination: `json` (default),
 * `slack`, `feishu` or `dingtalk`. Parsing and envelope shaping live in
 * `src/lib/leads.ts`, where they can be tested.
 *
 * Not handled here, and worth knowing before this takes real traffic: there is
 * no rate limiting and no CAPTCHA. On Vercel, put a WAF rule or Upstash
 * Ratelimit in front of this route if it starts attracting abuse. Feishu and
 * DingTalk robots with signature verification enabled are also not supported —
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

  const lead = parseLead(body);
  if (!lead) {
    return NextResponse.json({ error: "A valid email address is required" }, { status: 400 });
  }

  const record = { ...lead, receivedAt: new Date().toISOString() };
  const webhook = process.env.LEAD_WEBHOOK_URL;

  if (!webhook) {
    /*
     * In production this is a misconfiguration, not a fallback. Returning
     * success here would show the visitor "thanks, that is in" while the lead
     * went nowhere, and the operator would discover it months later as an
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

  const payload = webhookBody(formatOf(process.env.LEAD_WEBHOOK_FORMAT), record);

  try {
    const forwarded = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      signal: AbortSignal.timeout(8_000),
    });
    if (!forwarded.ok) {
      console.error(
        `[lead] webhook responded ${forwarded.status}; lead retained in log:`,
        JSON.stringify(record),
      );
      return NextResponse.json({ error: "Could not record your request" }, { status: 502 });
    }
  } catch (error) {
    console.error("[lead] webhook failed; lead retained in log:", error, JSON.stringify(record));
    return NextResponse.json({ error: "Could not record your request" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, delivered: true });
}
