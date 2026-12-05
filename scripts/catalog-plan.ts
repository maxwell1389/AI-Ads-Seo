#!/usr/bin/env node
/**
 * Page-count arithmetic for the catalog.
 *
 * Answers the question that decides whether this system is worth feeding: given
 * what is in `data/` now, how many pages exist — and how many would exist at a
 * larger catalog? The scaling is not linear in products, because comparisons
 * grow as pairs.
 *
 *   node scripts/catalog-plan.ts
 */

import {
  allCategories,
  allComparisons,
  allProducts,
  allQuestions,
  allUseCases,
  integrationPages,
} from "../src/lib/store.ts";

const products = allProducts();
const comparisons = allComparisons();
const useCases = allUseCases();
const categories = allCategories();
const questions = allQuestions();

const integrations = products.reduce((total, p) => total + integrationPages(p).length, 0);
const integrationEntries = products.reduce((total, p) => total + p.integrations.length, 0);

/** Pages that exist now, counting only records that could be approved. */
const now = {
  fixed: 4, // home, tools index, methodology, contact
  product: products.length,
  pricing: products.length,
  alternatives: products.length,
  integration: integrations,
  comparison: comparisons.length,
  useCase: useCases.length,
  category: categories.length,
  question: questions.length,
};

const currentTotal = Object.values(now).reduce((a, b) => a + b, 0);

const row = (label: string, count: number, note = "") =>
  `  ${label.padEnd(26)} ${String(count).padStart(5)}   ${note}`;

console.log("Current catalog\n");
console.log(row("fixed pages", now.fixed, "home, tools, methodology, contact"));
console.log(row("product hubs", now.product, "one per product"));
console.log(row("pricing pages", now.pricing, "one per product"));
console.log(row("alternatives pages", now.alternatives, "one per product"));
console.log(
  row(
    "integration pages",
    now.integration,
    `${integrationEntries} entries recorded, ${integrations} substantial enough to page`,
  ),
);
console.log(row("comparisons", now.comparison, "one per pair authored"));
console.log(row("use cases", now.useCase, ""));
console.log(row("category pages", now.category, ""));
console.log(row("question pages", now.question, ""));
console.log(`\n  ${"TOTAL".padEnd(26)} ${String(currentTotal).padStart(5)}`);

// --- projection ------------------------------------------------------------

/**
 * What the catalog would yield at a given size, assuming the same shape per
 * product as today. Comparisons are the term that dominates: every new product
 * adds one comparison against each existing product.
 */
function project(n: number) {
  /*
   * Projected from integration *entries* recorded, not integration *pages*
   * built. Almost every entry can become a page once it has setup steps and
   * real caveats, so projecting from the current page count would report zero
   * forever and hide the cheapest lever in the catalog.
   */
  const perProductIntegrations =
    products.length > 0 ? integrationEntries / products.length : 8;
  // Defaults used while the catalog has none of a type yet, so the projection
  // shows the shape of a mature catalog rather than zero times anything.
  const ratios = {
    useCasePerProduct: useCases.length > 0 ? useCases.length / products.length : 2,
    questionPerProduct: questions.length > 0 ? questions.length / products.length : 4,
    categoryCount: Math.max(1, Math.ceil(n / 8)),
  };

  // Every pair gets a page. This is the ceiling, not a promise: a comparison is
  // only worth writing when someone would actually search it.
  const maxComparisons = (n * (n - 1)) / 2;

  return {
    products: n,
    hubs: n,
    pricing: n,
    alternatives: n,
    integrations: Math.round(n * perProductIntegrations),
    comparisonsCeiling: maxComparisons,
    useCases: Math.round(n * ratios.useCasePerProduct),
    questions: Math.round(n * ratios.questionPerProduct),
    categories: ratios.categoryCount,
  };
}

console.log("\n\nProjection at larger catalogs (same shape per product)\n");
console.log(
  "  products  hubs+pricing+alts  integration  comparisons*  use  quest  cat    TOTAL*",
);
for (const n of [3, 10, 25, 50, 100]) {
  const p = project(n);
  const total =
    4 + p.hubs + p.pricing + p.alternatives + p.integrations + p.comparisonsCeiling +
    p.useCases + p.questions + p.categories;
  console.log(
    `  ${String(n).padStart(8)}  ${String(p.hubs + p.pricing + p.alternatives).padStart(17)}  ` +
      `${String(p.integrations).padStart(11)}  ${String(p.comparisonsCeiling).padStart(12)}  ` +
      `${String(p.useCases).padStart(3)}  ${String(p.questions).padStart(5)}  ` +
      `${String(p.categories).padStart(3)}  ${String(total).padStart(7)}`,
  );
}

console.log("\n* comparisons are the every-pair ceiling. Do not build to it blindly:");
console.log("  a head-to-head nobody searches is a thin page, and the gate will reject it.");
console.log("  Write the pairs that carry real query volume first.");
console.log("\nProjection assumptions: integration pages are projected from entries already");
console.log(`  recorded (${integrationEntries} across ${products.length} products), each needing setup steps before it`);
console.log("  can page. Use cases are projected at 2 per product and questions at 4 per");
console.log("  product, which are placeholders until the catalog has real ones to measure.");

console.log("\nThe lever that is not products:");
console.log(`  ${products.length} products currently carry ${integrationEntries} integration entries,`);
console.log(`  of which ${integrations} have enough setup detail to justify their own page.`);
console.log("  Adding setup steps to the rest is cheaper than researching a new product");
console.log("  and produces pages with genuine long-tail intent.");
