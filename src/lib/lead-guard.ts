/**
 * Cheap abuse defences for the lead form.
 *
 * The form is public and scriptable, and `LEAD_WEBHOOK_URL` gives anyone who
 * finds it a way to fill a chat channel with noise. These checks cost nothing
 * and need no infrastructure, which is the point: they stop the naive script
 * that accounts for most form spam, without the operator having to provision a
 * Redis instance before launching.
 *
 * They are not sufficient on their own and are not meant to be. A determined
 * attacker solves all three. Real protection is a WAF rule or a distributed
 * limiter in front of the route — see the note on `takeRateSlot` for why the
 * in-memory one here cannot be that on a serverless deployment.
 */

export type BotReason = "honeypot" | "too-fast" | "stale" | "bad-timing";

export interface BotVerdict {
  bot: boolean;
  reason?: BotReason;
}

/**
 * Filling three fields and a dropdown takes a person longer than this. Anything
 * faster arrived from a script that submitted the form the moment it parsed it.
 */
export const MIN_ELAPSED_MS = 3_000;

/**
 * A tab left open for over a day and then submitted is either a replayed
 * request or automation driving a stale page. Not proof of a bot, but not a lead
 * worth interrupting anyone for either.
 */
export const MAX_ELAPSED_MS = 24 * 60 * 60 * 1000;

export interface BotSignals {
  /** Value of the hidden honeypot field. Empty for every real visitor. */
  honeypot: string;
  /** Milliseconds between the form rendering and submission, per the client. */
  elapsedMs: number | undefined;
}

/**
 * Classify a submission from signals the client supplies.
 *
 * Both signals are spoofable by anything that reads this source, so this is a
 * filter for opportunistic spam rather than a security boundary. It is still
 * worth having: the majority of form spam is undifferentiated and fills every
 * input it finds.
 */
export function isLikelyBot({ honeypot, elapsedMs }: BotSignals): BotVerdict {
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return { bot: true, reason: "honeypot" };
  }

  // A missing or non-finite value means the client did not send it. Treating
  // that as human would make removing the field the easiest bypass available.
  if (typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs)) {
    return { bot: true, reason: "bad-timing" };
  }
  if (elapsedMs < MIN_ELAPSED_MS) return { bot: true, reason: "too-fast" };
  if (elapsedMs > MAX_ELAPSED_MS) return { bot: true, reason: "stale" };

  return { bot: false, reason: undefined };
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateSlot {
  allowed: boolean;
  /** Milliseconds until the oldest hit leaves the window. Only set when blocked. */
  retryAfterMs?: number;
}

/**
 * Sliding-window counter over a caller-supplied map.
 *
 * Honest limitation: on a serverless deployment each invocation may land on a
 * fresh instance with an empty map, so this bounds bursts on a warm instance
 * and does very little against a distributed attacker. It is here because it is
 * free and because a long-lived Node server (or a low-traffic site that reuses
 * one instance) does get real protection from it. For anything load-bearing, put
 * Upstash Ratelimit or a Vercel WAF rule in front of the route instead — the
 * call site is one function, so swapping it is contained.
 *
 * Expired entries are pruned on every call, so the map cannot grow without
 * bound in a long-lived process.
 */
export function takeRateSlot(
  store: Map<string, number[]>,
  key: string,
  now: number,
  { limit, windowMs }: RateLimitOptions,
): RateSlot {
  const cutoff = now - windowMs;

  for (const [existingKey, hits] of store) {
    const kept = hits.filter((hit) => hit > cutoff);
    if (kept.length === 0) store.delete(existingKey);
    else store.set(existingKey, kept);
  }

  const hits = store.get(key) ?? [];
  if (hits.length >= limit) {
    const oldest = Math.min(...hits);
    return { allowed: false, retryAfterMs: Math.max(0, oldest + windowMs - now) };
  }

  hits.push(now);
  store.set(key, hits);
  return { allowed: true };
}
