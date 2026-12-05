import { describe, expect, it } from "vitest";
import { findPlaceholders } from "./placeholders.ts";

const scan = (value: unknown) => findPlaceholders([{ file: "data/products/a.json", value }]);

describe("findPlaceholders", () => {
  it("is quiet about real content", () => {
    expect(
      scan({ name: "Claude Code", overview: "Runs in your terminal and edits files directly." }),
    ).toEqual([]);
  });

  it("finds a TODO left in prose and reports its path", () => {
    expect(scan({ overview: "TODO: write this properly" })).toEqual([
      { file: "data/products/a.json", path: "overview", marker: "TODO" },
    ]);
  });

  it("descends into arrays and reports an indexed path", () => {
    expect(scan({ pricing: { plans: [{ name: "Pro", bestFor: "TBD" }] } })).toEqual([
      { file: "data/products/a.json", path: "pricing.plans[0].bestFor", marker: "TBD" },
    ]);
  });

  it("catches the reserved placeholder domain, which would silently break every canonical", () => {
    const hits = scan({ website: "https://toolproof.example.com/pricing" });
    expect(hits.some((hit) => hit.marker === "example.com")).toBe(true);
  });

  it("catches a citation that points at a made-up source", () => {
    const hits = scan({ sources: [{ url: "https://example.com/pricing" }] });
    expect(hits).toHaveLength(1);
    expect(hits[0]!.path).toBe("sources[0].url");
  });

  it("is case-insensitive about the marker but not about ordinary words", () => {
    expect(scan({ a: "todo", b: "Todo", c: "TODO" })).toHaveLength(3);
    // "todos" is a legitimate word in Spanish and in some product names.
    expect(scan({ a: "todos", b: "undefined behaviour" })).toEqual([]);
  });

  it("reports every hit across several records, not just the first", () => {
    const hits = findPlaceholders([
      { file: "a.json", value: { x: "FIXME later" } },
      { file: "b.json", value: { y: "clean" } },
      { file: "c.json", value: { z: "PLACEHOLDER" } },
    ]);
    expect(hits.map((h) => `${h.file}:${h.marker}`)).toEqual(["a.json:FIXME", "c.json:PLACEHOLDER"]);
  });

  it("ignores non-string values rather than crashing on them", () => {
    expect(scan({ count: 3, active: true, nothing: null, nested: { list: [1, 2] } })).toEqual([]);
  });
});
