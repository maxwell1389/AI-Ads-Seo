#!/usr/bin/env node
/**
 * Page-count arithmetic for the catalog.
 *
 * Answers the question that decides whether this system is worth feeding: given
 * what is in `data/` now, how many pages exist — and how many would exist at a
 * larger catalog? After the re-theme the arithmetic is flat: one page per style,
 * one per category, four fixed pages, and the whole second locale waiting on
 * translations.
 *
 *   node scripts/catalog-plan.ts
 */

import { allCategories, allProducts, recordGaps } from "../src/lib/store.ts";

const products = allProducts();
const categories = allCategories();

/** Pages that exist now, counting only records that could be approved. */
const now = {
  fixed: 4, // home, styles index, methodology, contact
  style: products.length,
  category: categories.length,
};

const currentTotal = Object.values(now).reduce((a, b) => a + b, 0);

const row = (label: string, count: number, note = "") =>
  `  ${label.padEnd(26)} ${String(count).padStart(5)}   ${note}`;

console.log("Current catalog\n");
console.log(row("fixed pages", now.fixed, "home, styles, methodology, contact"));
console.log(row("style pages", now.style, "one per style record"));
console.log(row("category pages", now.category, "one per category record"));
console.log(`\n  ${"TOTAL (English)".padEnd(26)} ${String(currentTotal).padStart(5)}`);

// --- levers ----------------------------------------------------------------

/*
 * The two multipliers that do not need a new sheet row. Each fully translated
 * style adds its Chinese twin — a whole page for a paragraph of prose — and
 * each style without photos is a page the thinness gate will not let through
 * however good the prose is.
 */
const zhGaps = recordGaps("zh");
const stylesMissingZh = zhGaps.filter((gap) => gap.path.startsWith("data/products/")).length;
const categoriesMissingZh = zhGaps.filter((gap) => gap.path.startsWith("data/categories/")).length;
const stylesMissingPhotos = products.filter((p) => p.photos.length === 0);

// --- projection ------------------------------------------------------------

/**
 * What the catalog would yield at a given number of styles. Categories grow
 * more slowly than styles — a buyer browses one-pieces and bikinis, not forty
 * shelves — so the projection keeps them at one per eight styles once the
 * current set is exceeded.
 */
function project(n: number) {
  const projectedCategories = Math.max(categories.length, Math.ceil(n / 8));
  return {
    fixed: now.fixed,
    styles: n,
    categories: projectedCategories,
    english: now.fixed + n + projectedCategories,
    bilingual: (now.fixed + n + projectedCategories) * 2,
  };
}

console.log("\n\nProjection at larger catalogs\n");
console.log("  styles  categories   EN pages   EN+ZH pages*");
for (const n of [30, 60, 120, 250]) {
  const p = project(n);
  console.log(
    `  ${String(n).padStart(6)}  ${String(p.categories).padStart(10)}  ` +
      `${String(p.english).padStart(10)}  ${String(p.bilingual).padStart(11)}`,
  );
}

console.log("\n* EN+ZH assumes every record is fully translated. That assumption is");
console.log("  currently false, and it is the cheapest page-source in the system:");
console.log(`  ${stylesMissingZh} style(s) and ${categoriesMissingZh} category record(s) are missing zh strings`);
console.log("  right now — each completed translation is one indexed page with zero new");
console.log("  facts to verify, because the zh block cannot hold numbers at all.");

console.log("\nThe other lever that is not new styles:");
console.log(`  ${products.length} styles currently carry ${stylesMissingPhotos.length} photo-less record(s)`);
if (stylesMissingPhotos.length > 0) {
  console.log(`  (${stylesMissingPhotos.map((p) => p.slug).join(", ")})`);
}
console.log("  Those pages cannot honestly describe a garment nobody has photographed,");
console.log("  so they fail thinness rather than earning approval. Copying the real");
console.log("  images from odata/media is supply, not invention — it is far cheaper");
console.log("  than researching a new style, and it is the only fix that does not");
console.log("  quietly manufacture a claim.");
