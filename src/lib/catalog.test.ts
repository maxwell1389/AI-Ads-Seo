import { describe, expect, it } from "vitest";
import { canonicalPairSlug, catalogIssues } from "./catalog.ts";

const provenance = { draftedBy: "human", draftedAt: "2026-12-01" };
const review = { reviewStatus: "approved" as const };
const source = { title: "Vendor pricing page", url: "https://example.com", accessedAt: "2026-12-01" };

const product = (slug: string, over: Record<string, unknown> = {}) => ({
  slug,
  name: slug,
  vendor: "V",
  category: "coding",
  alternatives: [],
  useCases: [],
  ...over,
});

const comparison = (a: string, b: string, over: Record<string, unknown> = {}) => ({
  slug: canonicalPairSlug(a, b),
  products: [a, b] as [string, string],
  ...over,
});

describe("canonicalPairSlug", () => {
  it("orders the pair alphabetically so both directions collapse to one URL", () => {
    expect(canonicalPairSlug("cursor", "claude-code")).toBe("claude-code-vs-cursor");
    expect(canonicalPairSlug("claude-code", "cursor")).toBe("claude-code-vs-cursor");
  });
});

describe("catalogIssues", () => {
  it("is quiet about a consistent catalog", () => {
    expect(
      catalogIssues({
        products: [
          product("alpha", { alternatives: ["beta"] }),
          product("beta", { alternatives: ["alpha"] }),
        ],
        comparisons: [comparison("alpha", "beta")],
        useCases: [],
        questions: [],
        categories: [],
      }),
    ).toEqual([]);
  });

  it("rejects two products claiming the same slug", () => {
    const issues = catalogIssues({
      products: [product("alpha"), product("alpha")],
      comparisons: [],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'duplicate product slug "alpha"',
    });
  });

  it("rejects an alternative pointing at a product that does not exist", () => {
    const issues = catalogIssues({
      products: [product("alpha", { alternatives: ["ghost"] })],
      comparisons: [],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'product "alpha" lists unknown alternative "ghost"',
    });
  });

  it("rejects a comparison against an unknown product", () => {
    const issues = catalogIssues({
      products: [product("alpha")],
      comparisons: [comparison("alpha", "ghost")],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues.some((i) => i.level === "error" && i.message.includes("ghost"))).toBe(true);
  });

  it("rejects a comparison slug that is not in canonical order", () => {
    const issues = catalogIssues({
      products: [product("alpha"), product("beta")],
      comparisons: [comparison("alpha", "beta", { slug: "beta-vs-alpha" })],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'comparison slug "beta-vs-alpha" must be canonical "alpha-vs-beta"',
    });
  });

  it("rejects the same pair published twice", () => {
    const issues = catalogIssues({
      products: [product("alpha"), product("beta")],
      comparisons: [comparison("alpha", "beta"), comparison("alpha", "beta")],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'duplicate comparison for pair "alpha-vs-beta"',
    });
  });

  it("rejects a comparison of a product with itself", () => {
    const issues = catalogIssues({
      products: [product("alpha")],
      comparisons: [{ slug: "alpha-vs-alpha", products: ["alpha", "alpha"] }],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'comparison "alpha-vs-alpha" compares a product with itself',
    });
  });

  it("rejects a use-case pick naming an unknown product", () => {
    const issues = catalogIssues({
      products: [product("alpha")],
      comparisons: [],
      useCases: [{ slug: "shipping", picks: [{ product: "ghost" }] }],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'use case "shipping" picks unknown product "ghost"',
    });
  });

  it("rejects a product pointing at an unknown use case", () => {
    const issues = catalogIssues({
      products: [product("alpha", { useCases: ["ghost"] })],
      comparisons: [],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message: 'product "alpha" lists unknown use case "ghost"',
    });
  });

  it("warns when alternatives are one-sided, because a reader will notice", () => {
    const issues = catalogIssues({
      products: [product("alpha", { alternatives: ["beta"] }), product("beta")],
      comparisons: [],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "warning",
      message: 'product "beta" is listed as an alternative of "alpha" but does not reciprocate',
    });
  });

  // Two integrations whose names slugify alike would both claim the same URL.
  // Whichever sorts first silently wins and the other never renders, so nothing
  // looks broken — the page just quietly covers the wrong thing.
  it("rejects two integrations that map to the same page slug", () => {
    const issues = catalogIssues({
      products: [
        {
          slug: "alpha",
          integrations: [{ name: "Neovim" }, { name: "neovim" }, { name: "VS Code" }],
        },
      ],
      comparisons: [],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "error",
      message:
        'product "alpha" has two integrations mapping to the slug "neovim": Neovim, neovim',
    });
    // The unrelated integration must not be implicated.
    expect(issues.some((i) => i.message.includes("vs-code"))).toBe(false);
  });

  it("is quiet about integrations whose slugs genuinely differ", () => {
    expect(
      catalogIssues({
        products: [
          { slug: "alpha", integrations: [{ name: "Neovim / Vim" }, { name: "Neovim" }] },
        ],
        comparisons: [],
        useCases: [],
        questions: [],
        categories: [],
      }).filter((i) => i.level === "error"),
    ).toEqual([]);
  });

  it("warns about a product nobody compares, since the compare page is the money query", () => {
    const issues = catalogIssues({
      products: [product("alpha"), product("beta"), product("lonely")],
      comparisons: [comparison("alpha", "beta")],
      useCases: [],
      questions: [],
      categories: [],
    });
    expect(issues).toContainEqual({
      level: "warning",
      message: 'product "lonely" appears in no comparison',
    });
  });
});
