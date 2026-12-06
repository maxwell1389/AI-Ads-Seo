/**
 * Cross-record integrity for the catalog.
 *
 * Zod validates one record at a time. It cannot see that a product lists an
 * alternative that does not exist, or that the same head-to-head has been
 * published under both `/compare/a-vs-b` and `/compare/b-vs-a` — which splits
 * the query's authority between two pages and ranks neither.
 *
 * These are build-time errors, not runtime ones. A broken reference discovered
 * in production is a 404 or a silently empty section, and by then the page has
 * already been crawled.
 */

import { slugify } from "./slug.ts";

export interface CatalogIssue {
  level: "error" | "warning";
  message: string;
}

/**
 * Structural views rather than the full record types, so a caller can check
 * references without hydrating every field — and so the rules stay readable
 * next to what they actually touch.
 */
export interface CatalogInput {
  products: Array<{
    slug: string;
    category?: string;
    alternatives?: string[];
    useCases?: string[];
    integrations?: Array<{ name: string }>;
  }>;
  comparisons: Array<{ slug: string; products: [string, string] }>;
  useCases: Array<{ slug: string; picks?: Array<{ product: string }> }>;
  questions: Array<{ slug: string; products?: string[] }>;
  categories: Array<{ slug: string }>;
}

/**
 * The one canonical URL for a pair of products.
 *
 * Alphabetical order means `("cursor","claude-code")` and
 * `("claude-code","cursor")` produce the same slug, so a pair can only ever
 * have one page.
 */
export function canonicalPairSlug(a: string, b: string): string {
  return [a, b].sort().join("-vs-");
}

export function catalogIssues(catalog: CatalogInput): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const error = (message: string) => issues.push({ level: "error", message });
  const warning = (message: string) => issues.push({ level: "warning", message });

  const { products, comparisons, useCases, questions, categories } = catalog;

  const productSlugs = new Set<string>();
  for (const product of products) {
    if (productSlugs.has(product.slug)) error(`duplicate product slug "${product.slug}"`);
    productSlugs.add(product.slug);
  }

  for (const [kind, records] of [
    ["use case", useCases],
    ["question", questions],
    ["category", categories],
  ] as const) {
    const seen = new Set<string>();
    for (const record of records) {
      if (seen.has(record.slug)) error(`duplicate ${kind} slug "${record.slug}"`);
      seen.add(record.slug);
    }
  }

  // Two integrations whose names slugify alike would both claim the same
  // `/tools/<product>/integrations/<slug>` URL. Whichever the route enumeration
  // reaches first wins and the other never renders, so nothing looks broken —
  // the page just quietly describes the wrong integration. Caught here rather
  // than at build time because the build succeeds either way.
  for (const product of products) {
    const bySlug = new Map<string, string[]>();
    for (const integration of product.integrations ?? []) {
      const slug = slugify(integration.name);
      const names = bySlug.get(slug) ?? [];
      names.push(integration.name);
      bySlug.set(slug, names);
    }
    for (const [slug, names] of bySlug) {
      if (names.length > 1) {
        error(
          `product "${product.slug}" has two integrations mapping to the slug "${slug}": ${names.join(", ")}`,
        );
      }
    }
  }

  const useCaseSlugs = new Set(useCases.map((u) => u.slug));

  // Outbound references from products.
  const referencedAsAlternativeBy = new Map<string, string[]>();
  for (const product of products) {
    for (const alternative of product.alternatives ?? []) {
      if (!productSlugs.has(alternative)) {
        error(`product "${product.slug}" lists unknown alternative "${alternative}"`);
        continue;
      }
      const sources = referencedAsAlternativeBy.get(alternative) ?? [];
      sources.push(product.slug);
      referencedAsAlternativeBy.set(alternative, sources);
    }
    for (const useCase of product.useCases ?? []) {
      if (!useCaseSlugs.has(useCase)) {
        error(`product "${product.slug}" lists unknown use case "${useCase}"`);
      }
    }
  }

  // A one-sided "alternatives" edge is not broken, but the two pages disagree
  // with each other in front of a reader.
  for (const product of products) {
    for (const source of referencedAsAlternativeBy.get(product.slug) ?? []) {
      if (!(product.alternatives ?? []).includes(source)) {
        warning(
          `product "${product.slug}" is listed as an alternative of "${source}" but does not reciprocate`,
        );
      }
    }
  }

  const seenPairs = new Set<string>();
  const comparedProducts = new Set<string>();
  for (const entry of comparisons) {
    const [a, b] = entry.products;

    if (a === b) {
      error(`comparison "${entry.slug}" compares a product with itself`);
    }
    for (const slug of [a, b]) {
      if (!productSlugs.has(slug)) {
        error(`comparison "${entry.slug}" references unknown product "${slug}"`);
      }
      comparedProducts.add(slug);
    }

    const canonical = canonicalPairSlug(a, b);
    if (entry.slug !== canonical) {
      error(`comparison slug "${entry.slug}" must be canonical "${canonical}"`);
    }
    if (seenPairs.has(canonical)) {
      error(`duplicate comparison for pair "${canonical}"`);
    }
    seenPairs.add(canonical);
  }

  for (const useCase of useCases) {
    for (const pick of useCase.picks ?? []) {
      if (!productSlugs.has(pick.product)) {
        error(`use case "${useCase.slug}" picks unknown product "${pick.product}"`);
      }
    }
  }

  for (const question of questions) {
    for (const slug of question.products ?? []) {
      if (!productSlugs.has(slug)) {
        error(`question "${question.slug}" references unknown product "${slug}"`);
      }
    }
  }

  // "<x> vs <y>" is the highest-intent query in the catalog. A product absent
  // from every comparison is leaving that traffic on the table.
  for (const product of products) {
    if (!comparedProducts.has(product.slug)) {
      warning(`product "${product.slug}" appears in no comparison`);
    }
  }

  for (const category of categories) {
    if (!products.some((p) => p.category === category.slug)) {
      warning(`category "${category.slug}" has no products`);
    }
  }

  return issues;
}

/** Only the errors block a build; warnings are for the operator to triage. */
export function blockingIssues(issues: CatalogIssue[]): CatalogIssue[] {
  return issues.filter((issue) => issue.level === "error");
}
