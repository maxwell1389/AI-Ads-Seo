import { describe, expect, it } from "vitest";
import { isLikelyBot, takeRateSlot } from "./lead-guard.ts";

describe("isLikelyBot", () => {
  it("passes a normal human submission", () => {
    expect(
      isLikelyBot({
        honeypot: "",
        elapsedMs: 24_000,
      }),
    ).toEqual({ bot: false, reason: undefined });
  });

  // The honeypot is invisible to a person and labelled "do not fill" in the
  // markup, so anything in it came from a script walking every input it found.
  it("flags a filled honeypot field", () => {
    const result = isLikelyBot({ honeypot: "acme inc", elapsedMs: 30_000 });
    expect(result.bot).toBe(true);
    expect(result.reason).toBe("honeypot");
  });

  it("flags a submission faster than a person could read and fill the form", () => {
    const result = isLikelyBot({ honeypot: "", elapsedMs: 400 });
    expect(result.bot).toBe(true);
    expect(result.reason).toBe("too-fast");
  });

  it("flags a missing or nonsensical elapsed time rather than trusting it", () => {
    expect(isLikelyBot({ honeypot: "", elapsedMs: undefined }).bot).toBe(true);
    expect(isLikelyBot({ honeypot: "", elapsedMs: -1 }).bot).toBe(true);
    expect(isLikelyBot({ honeypot: "", elapsedMs: Number.NaN }).bot).toBe(true);
  });

  // A timestamp from the future means the client clock is wrong or the value was
  // fabricated. Either way it is not evidence of a human.
  // A tab left open for over a day and then submitted is either a replayed
  // request or automation driving a stale page.
  it("flags a submission from a page left open implausibly long", () => {
    const result = isLikelyBot({ honeypot: "", elapsedMs: 25 * 60 * 60 * 1000 });
    expect(result.bot).toBe(true);
    expect(result.reason).toBe("stale");
  });

  it("accepts a long but plausible reading time", () => {
    expect(isLikelyBot({ honeypot: "", elapsedMs: 16 * 60 * 1000 }).bot).toBe(false);
  });

  it("treats whitespace-only honeypot as empty", () => {
    expect(isLikelyBot({ honeypot: "   ", elapsedMs: 30_000 }).bot).toBe(false);
  });
});

describe("takeRateSlot", () => {
  it("allows submissions up to the limit within the window", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 3; i++) {
      expect(takeRateSlot(store, "1.2.3.4", 1_000, { limit: 3, windowMs: 60_000 }).allowed).toBe(
        true,
      );
    }
  });

  it("blocks the submission after the limit within the same window", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 3; i++) takeRateSlot(store, "1.2.3.4", 1_000, { limit: 3, windowMs: 60_000 });
    const fourth = takeRateSlot(store, "1.2.3.4", 2_000, { limit: 3, windowMs: 60_000 });
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterMs).toBeGreaterThan(0);
  });

  it("counts each key separately", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 3; i++) takeRateSlot(store, "1.1.1.1", 1_000, { limit: 3, windowMs: 60_000 });
    expect(takeRateSlot(store, "2.2.2.2", 1_000, { limit: 3, windowMs: 60_000 }).allowed).toBe(true);
  });

  it("lets the key through again once the window has passed", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 3; i++) takeRateSlot(store, "1.2.3.4", 1_000, { limit: 3, windowMs: 60_000 });
    expect(takeRateSlot(store, "1.2.3.4", 62_000, { limit: 3, windowMs: 60_000 }).allowed).toBe(
      true,
    );
  });

  it("prunes expired entries so a long-lived process does not grow without bound", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 500; i++) {
      takeRateSlot(store, `10.0.${i % 256}.${i}`, 1_000, { limit: 3, windowMs: 60_000 });
    }
    expect(store.size).toBeGreaterThan(0);
    // Long after every entry has expired, a single call clears them all out.
    takeRateSlot(store, "9.9.9.9", 500_000, { limit: 3, windowMs: 60_000 });
    expect(store.size).toBe(1);
  });

  it("reports how long to wait, rounded up to whole seconds", () => {
    const store = new Map<string, number[]>();
    for (let i = 0; i < 2; i++) takeRateSlot(store, "k", 1_000, { limit: 2, windowMs: 60_000 });
    const blocked = takeRateSlot(store, "k", 30_000, { limit: 2, windowMs: 60_000 });
    expect(blocked.allowed).toBe(false);
    // Oldest hit was at 1_000; window is 60_000; now is 30_000 → 31_000 left.
    expect(blocked.retryAfterMs).toBe(31_000);
  });
});
