import { describe, expect, it } from "vitest";
import { blockingIssues, catalogIssues } from "./catalog.ts";

/**
 * Swimwear-shaped fixtures: real words and real-looking slugs, because the
 * quality-tooling convention is that fixtures must survive the same text
 * handling as production data (and single-letter slugs collide with the
 * similarity stopword lists elsewhere).
 */
const style = (slug: string, category?: string) =>
  category === undefined ? { slug } : { slug, category };

describe("catalogIssues", () => {
  it("is quiet about a consistent catalog", () => {
    expect(
      catalogIssues({
        products: [
          style("high-neck-one-piece", "one-pieces"),
          style("retro-cut-bikini", "bikinis"),
          style("unlabelled-tankini"), // category is optional; an orphaned shelf is allowed
        ],
        categories: [{ slug: "one-pieces" }, { slug: "bikinis" }],
      }),
    ).toEqual([]);
  });

  it("rejects two styles claiming the same slug", () => {
    const issues = catalogIssues({
      products: [style("hy2566-one-piece"), style("hy2566-one-piece")],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'duplicate product slug "hy2566-one-piece"',
    });
  });

  it("rejects two categories claiming the same slug", () => {
    const issues = catalogIssues({
      products: [],
      categories: [{ slug: "one-pieces" }, { slug: "one-pieces" }],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'duplicate category slug "one-pieces"',
    });
  });

  // A style pointing at a category that does not exist would vanish from every
  // category page while still occupying its own URL — an orphan a buyer can
  // reach but never navigate back from.
  it("rejects a style in a category that does not exist", () => {
    const issues = catalogIssues({
      products: [style("crinkle-cut-swim-dress", "dresses")],
      categories: [{ slug: "one-pieces" }],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'product "crinkle-cut-swim-dress" lists unknown category "dresses"',
    });
  });

  it("warns about a category with no styles, because the page would be an empty shelf", () => {
    const issues = catalogIssues({
      products: [style("mesh-panel-one-piece", "one-pieces")],
      categories: [{ slug: "one-pieces" }, { slug: "cover-ups" }],
    });
    expect(issues).toContainEqual({
      level: "warning",
      message: 'category "cover-ups" has no products',
    });
  });

  it("does not flag a stocked category twice over", () => {
    const issues = catalogIssues({
      products: [style("retro-cut-bikini", "bikinis"), style("tie-side-bikini", "bikinis")],
      categories: [{ slug: "bikinis" }],
    });
    expect(issues).toEqual([]);
  });
});

describe("blockingIssues", () => {
  it("keeps the empty-shelf warning out of the build block", () => {
    const issues = catalogIssues({
      products: [style("unknown-shelf-brief", "leggings")],
      categories: [{ slug: "cover-ups" }],
    });
    const blocking = blockingIssues(issues);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]!.level).toBe("error");
    expect(blocking[0]!.message).toContain("leggings");
  });
});
