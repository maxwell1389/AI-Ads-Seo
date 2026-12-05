import { describe, expect, it } from "vitest";
import { runQualityChecks } from "./validate.ts";

const thresholds = {
  minWords: 12,
  minFacts: 3,
  duplicateThreshold: 0.72,
  maxTemplateRatio: 0.85,
};

// Three pages that genuinely say different things.
const terminalText =
  "Terminal agents plan across a whole repository, run the test suite, and iterate without a human shuttling context.";
const editorText =
  "Editor plugins keep the model beside the cursor, which suits writing new code inside one large unfamiliar file.";
const completionText =
  "Completion services live inside the IDE a team already uses, so adoption does not require changing anything at all.";

// One mould, one swapped noun: the doorway-page pattern.
const clonedText = (brand: string) =>
  `${brand} ships a free trial and a per seat price, with limits that reset monthly.`;

const factsFor = (seed: string) => [`${seed} one`, `${seed} two`, `${seed} three`];

const page = (path: string, archetype: string, bodyText: string, facts = factsFor(path)) => ({
  route: { path, archetype },
  bodyText,
  facts,
});

describe("runQualityChecks", () => {
  it("passes a page that clears both floors and has no near-duplicate sibling", () => {
    const report = runQualityChecks({
      pages: [page("/tools/a", "product", terminalText)],
      thresholds,
    });
    expect(report.ok).toBe(true);
    expect(report.pages[0]).toMatchObject({ ok: true, problems: [] });
  });

  it("fails a page under the word floor and reports the measured count", () => {
    const report = runQualityChecks({
      pages: [page("/tools/a", "product", "Short page.", factsFor("a"))],
      thresholds,
    });
    expect(report.ok).toBe(false);
    expect(report.pages[0]!.ok).toBe(false);
    expect(report.pages[0]!.words).toBe(2);
    expect(report.pages[0]!.problems.some((p) => p.includes("too thin"))).toBe(true);
  });

  it("fails a page that renders too few distinct facts", () => {
    const report = runQualityChecks({
      pages: [page("/tools/a", "product", terminalText, ["only one"])],
      thresholds,
    });
    expect(report.ok).toBe(false);
    expect(report.pages[0]!.facts).toBe(1);
  });

  it("applies an archetype override in place of the global floor", () => {
    const pages = [
      page("/tools/a/pricing", "pricing", terminalText),
      page("/tools/a", "product", terminalText),
    ];
    const report = runQualityChecks({
      pages,
      thresholds: { ...thresholds, overrides: { pricing: { minWords: 40 } } },
    });
    const pricing = report.pages.find((p) => p.archetype === "pricing")!;
    const product = report.pages.find((p) => p.archetype === "product")!;
    expect(pricing.ok).toBe(false);
    expect(product.ok).toBe(true);
  });

  it("flags near-duplicates that sit in the same archetype", () => {
    const report = runQualityChecks({
      pages: [
        page("/tools/acme", "product", clonedText("Acme")),
        page("/tools/globex", "product", clonedText("Globex")),
        page("/tools/initech", "product", completionText),
      ],
      thresholds,
    });
    expect(report.duplicates).toHaveLength(1);
    expect(report.duplicates[0]).toMatchObject({
      archetype: "product",
      a: "/tools/acme",
      b: "/tools/globex",
    });
    expect(report.ok).toBe(false);
  });

  // A hub page and its own pricing page legitimately overlap. Comparing across
  // archetypes would flag every product on the site and train the operator to
  // ignore the report.
  it("does not compare pages that belong to different archetypes", () => {
    const report = runQualityChecks({
      pages: [
        page("/tools/acme", "product", clonedText("Acme")),
        page("/tools/acme/pricing", "pricing", clonedText("Acme")),
      ],
      thresholds,
    });
    expect(report.duplicates).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("applies a per-archetype template-dominance override", () => {
    const pages = ["Acme", "Globex", "Initech"].map((brand, i) =>
      page(`/tools/${brand.toLowerCase()}/alternatives`, "alternatives", clonedText(brand), factsFor(`f${i}`)),
    );
    // Without an override these fail; with one raised above the measured ratio
    // they pass. The override exists so an archetype whose pages legitimately
    // share vocabulary can be calibrated without loosening the whole site.
    expect(runQualityChecks({ pages, thresholds }).dominance[0]!.ok).toBe(false);
    const relaxed = runQualityChecks({
      pages,
      thresholds: { ...thresholds, overrides: { alternatives: { maxTemplateRatio: 0.99 } } },
    });
    expect(relaxed.dominance[0]!.ok).toBe(true);
    expect(relaxed.dominance[0]!.threshold).toBe(0.99);
  });

  it("flags an archetype whose pages are mostly one shared mould", () => {
    const report = runQualityChecks({
      pages: ["Acme", "Globex", "Initech"].map((brand, i) =>
        page(`/tools/${brand.toLowerCase()}`, "product", clonedText(brand), factsFor(`f${i}`)),
      ),
      thresholds,
    });
    const dominance = report.dominance.find((d) => d.archetype === "product")!;
    expect(dominance.ok).toBe(false);
    expect(dominance.worst).toBeGreaterThan(0.85);
    expect(report.ok).toBe(false);
  });

  it("does not judge template dominance on fewer than three pages", () => {
    const report = runQualityChecks({
      pages: [
        page("/tools/acme", "product", clonedText("Acme")),
        page("/tools/globex", "product", clonedText("Globex")),
      ],
      thresholds,
    });
    const dominance = report.dominance.find((d) => d.archetype === "product")!;
    expect(dominance.ok).toBe(true);
    expect(dominance.sampled).toBe(false);
  });

  it("counts the summary correctly", () => {
    const report = runQualityChecks({
      pages: [
        page("/a", "product", terminalText),
        page("/b", "product", editorText),
        page("/c", "pricing", "Thin."),
      ],
      thresholds,
    });
    expect(report.summary).toMatchObject({ total: 3, passed: 2, failed: 1 });
  });

  it("passes an empty catalog rather than inventing a failure", () => {
    const report = runQualityChecks({ pages: [], thresholds });
    expect(report.ok).toBe(true);
    expect(report.summary.total).toBe(0);
  });
});
