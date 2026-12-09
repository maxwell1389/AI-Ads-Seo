/**
 * Cross-record integrity for the catalog.
 *
 * Zod validates one record at a time. It cannot see that a style claims a
 * category that does not exist, or that two records claim the same slug —
 * which would leave one style unreachable while nothing looks broken.
 *
 * These are build-time errors, not runtime ones. A broken reference discovered
 * in production is a 404 or a silently empty section, and by then the page has
 * already been crawled.
 */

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
  products: Array<{ slug: string; category?: string }>;
  categories: Array<{ slug: string }>;
}

export function catalogIssues(catalog: CatalogInput): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const error = (message: string) => issues.push({ level: "error", message });
  const warning = (message: string) => issues.push({ level: "warning", message });

  const { products, categories } = catalog;

  const productSlugs = new Set<string>();
  for (const product of products) {
    if (productSlugs.has(product.slug)) error(`duplicate product slug "${product.slug}"`);
    productSlugs.add(product.slug);
  }

  const categorySlugs = new Set<string>();
  for (const category of categories) {
    if (categorySlugs.has(category.slug)) error(`duplicate category slug "${category.slug}"`);
    categorySlugs.add(category.slug);
  }

  // A style pointing at a category that does not exist would vanish from every
  // category page while still occupying its own URL — an orphan a reader can
  // reach but never navigate back from.
  for (const product of products) {
    if (product.category && !categorySlugs.has(product.category)) {
      error(`product "${product.slug}" lists unknown category "${product.category}"`);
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
