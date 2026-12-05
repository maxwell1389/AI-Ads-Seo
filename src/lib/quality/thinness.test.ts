import { describe, expect, it } from "vitest";
import { assessThinness, countWords } from "./thinness.ts";

const longProse = Array.from(
  { length: 40 },
  (_, i) => `Sentence number ${i} carries a specific detail worth reading.`,
).join(" ");

const stub = "Claude Code runs in your terminal. It edits files directly.";

describe("countWords", () => {
  it("counts whitespace-separated words", () => {
    expect(countWords("one two three")).toBe(3);
  });

  it("does not count markdown syntax as words", () => {
    expect(countWords("## Heading\n\n- **bold** item")).toBe(3);
  });

  it("returns zero for whitespace", () => {
    expect(countWords("   \n\t ")).toBe(0);
  });

  // Chinese has no spaces, so whitespace splitting counts a whole paragraph as
  // one word and every Chinese page looks thin — or, with a lowered floor, no
  // floor is enforceable at all.
  it("counts Chinese by segmented words, not by whitespace runs", () => {
    const words = countWords("在终端里运行，可以直接读写你的代码仓库");
    expect(words).toBeGreaterThan(4);
  });

  it("counts a mixed Chinese and Latin sentence without losing either half", () => {
    const words = countWords("Claude Code 在终端里运行，支持 VS Code 和 JetBrains");
    expect(words).toBeGreaterThan(8);
  });

  it("counts English exactly as before", () => {
    expect(countWords("one two three")).toBe(3);
  });
});

describe("assessThinness", () => {
  const floor = { minWords: 120, minFacts: 6 };
  const facts = ["a1", "b2", "c3", "d4", "e5", "f6"];

  it("passes a page with enough prose and enough distinct facts", () => {
    const r = assessThinness({ bodyText: longProse, facts, ...floor });
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
  });

  it("fails a page whose prose is too short", () => {
    const r = assessThinness({ bodyText: stub, facts, ...floor });
    expect(r.ok).toBe(false);
    expect(r.words).toBeLessThan(120);
    expect(r.problems.some((p) => p.includes("too thin"))).toBe(true);
  });

  it("fails a page with too few facts even when the prose is long", () => {
    const r = assessThinness({ bodyText: longProse, facts: ["a1", "b2"], ...floor });
    expect(r.ok).toBe(false);
    expect(r.problems.some((p) => p.includes("facts"))).toBe(true);
  });

  // Padding the fact list is the cheapest way to fake a substantial page.
  it("does not let a repeated fact pad the count", () => {
    const padded = Array(30).fill("Unlimited requests on the Pro plan");
    const r = assessThinness({ bodyText: longProse, facts: padded, ...floor });
    expect(r.facts).toBe(1);
    expect(r.ok).toBe(false);
  });

  it("treats facts differing only by case and spacing as the same fact", () => {
    const r = assessThinness({
      bodyText: longProse,
      facts: ["Pro plan", "  pro   PLAN ", "PRO PLAN"],
      minWords: 120,
      minFacts: 2,
    });
    expect(r.facts).toBe(1);
  });

  it("ignores empty and whitespace-only facts", () => {
    const r = assessThinness({
      bodyText: longProse,
      facts: ["a1", "", "   ", "b2"],
      minWords: 120,
      minFacts: 2,
    });
    expect(r.facts).toBe(2);
    expect(r.ok).toBe(true);
  });

  it("reports the measured numbers so a reviewer can see how far off it is", () => {
    const r = assessThinness({ bodyText: stub, facts: ["only"], ...floor });
    expect(r).toMatchObject({ ok: false, facts: 1 });
    expect(r.problems).toHaveLength(2);
  });
});
