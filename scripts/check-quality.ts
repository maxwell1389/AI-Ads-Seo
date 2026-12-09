#!/usr/bin/env node
/**
 * The build gate. Run in CI before every deploy, and locally before committing.
 *
 *   node scripts/check-quality.ts            human-readable report
 *   node scripts/check-quality.ts --json     machine-readable
 *   node scripts/check-quality.ts --all      also list pages that passed
 *
 * Exits 1 if anything would ship that should not. Nothing here is advisory: a
 * failing gate must stop the deploy, because Google's enforcement of scaled
 * content abuse is algorithmic and silent. There is no Search Console message
 * to react to — the traffic just stops arriving.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { composedRoutes } from "../src/lib/compose.ts";
import { blockingIssues } from "../src/lib/catalog.ts";
import { findPlaceholders } from "../src/lib/quality/placeholders.ts";
import { formatQualityReport, runQualityChecks } from "../src/lib/quality/validate.ts";
import { isPlaceholderDomain } from "../src/lib/seo/text.ts";
import { allCategories, allProducts, catalogReport, publishableRoutes, siteConfig } from "../src/lib/store.ts";

const args = new Set(process.argv.slice(2));
const asJson = args.has("--json");
const showAll = args.has("--all");

let exitCode = 0;
const lines: string[] = [];
const log = (line = "") => lines.push(line);

// --- 1. Referential integrity ------------------------------------------------
// Checked first: a broken reference makes the composed pages meaningless, so
// running the quality checks afterwards would just produce confusing output.
const integrity = catalogReport();
const blocking = blockingIssues(integrity);
const warnings = integrity.filter((issue) => issue.level === "warning");

if (blocking.length > 0) {
  exitCode = 1;
  log(`Catalog integrity: ${blocking.length} error(s)`);
  for (const issue of blocking) log(`  ✗ ${issue.message}`);
} else {
  log(`Catalog integrity: OK`);
}
if (warnings.length > 0) {
  log(`Catalog warnings: ${warnings.length} (not blocking)`);
  if (showAll) for (const issue of warnings) log(`  ! ${issue.message}`);
}

// --- 2. Unfinished content --------------------------------------------------
// Scanned on parsed values so the report names the exact field. Record files
// only: site.config.json legitimately carries the placeholder domain until the
// operator configures it, and that is reported separately below as a warning.
const dataDir = path.join(process.cwd(), "data");
const records: Array<{ file: string; value: unknown }> = [];
for (const kind of ["products", "categories"]) {
  const dir = path.join(dataDir, kind);
  if (!existsSync(dir)) continue;
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const full = path.join(dir, name);
    records.push({
      file: path.relative(process.cwd(), full),
      value: JSON.parse(readFileSync(full, "utf8")),
    });
  }
}

const placeholders = findPlaceholders(records);
log();
if (placeholders.length > 0) {
  exitCode = 1;
  log(`Unfinished content: ${placeholders.length} placeholder marker(s)`);
  for (const hit of placeholders) {
    log(`  ✗ ${hit.file} → ${hit.path}: contains "${hit.marker}"`);
  }
} else {
  log(`Unfinished content: OK (${records.length} record files scanned)`);
}

// --- 3. Review status -------------------------------------------------------
const products = allProducts();
const categories = allCategories();
const publishable = publishableRoutes();
const heldBack =
  products.filter((p) => p.review.reviewStatus !== "approved").length +
  categories.filter((c) => c.review.reviewStatus !== "approved").length;

log();
log(
  `Records: ${products.length} styles, ${categories.length} categories, ${publishable.length} publishable routes`,
);
if (heldBack > 0) {
  log(`  ○ ${heldBack} record(s) are not approved and contribute no pages`);
}

// --- 4. Page quality --------------------------------------------------------
const config = siteConfig();
const composed = composedRoutes();

const report = runQualityChecks({
  pages: composed.map(({ route, page }) => ({
    route: { path: route.path, archetype: route.archetype },
    bodyText: page.bodyText,
    facts: page.facts,
    locale: route.locale,
  })),
  thresholds: {
    minWords: config.quality.minWords,
    minFacts: config.quality.minFacts,
    duplicateThreshold: config.quality.duplicateThreshold,
    maxTemplateRatio: config.quality.maxTemplateRatio,
    minCjkRatio: config.quality.minCjkRatio,
    overrides: config.quality.overrides,
  },
});

log();
if (asJson) {
  process.stdout.write(
    `${JSON.stringify({ ok: report.ok && blocking.length === 0, integrity, report }, null, 2)}\n`,
  );
  process.exit(exitCode || (report.ok ? 0 : 1));
}

log(formatQualityReport(report));

if (showAll) {
  log();
  log("Per-page detail:");
  for (const page of report.pages) {
    log(`  ${page.ok ? "✓" : "✗"} ${page.path} [${page.archetype}] — ${page.words} words, ${page.facts} facts`);
  }
  log();
  log("Template share by archetype:");
  for (const entry of report.dominance) {
    log(
      `  ${entry.ok ? "✓" : "✗"} ${entry.archetype}: worst ${(entry.worst * 100).toFixed(1)}%` +
        `${entry.sampled ? "" : " (too few pages to judge)"}`,
    );
  }
}

// --- 5. Deployment sanity ---------------------------------------------------
if (isPlaceholderDomain(config.domain)) {
  log();
  log("⚠ site.config.json still uses the placeholder domain.");
  log("  Set NEXT_PUBLIC_SITE_DOMAIN in Vercel, or edit data/site.config.json.");
  log("  Until then robots.txt blocks all crawling and the sitemap is empty —");
  log("  which is correct behaviour, but it means the site cannot rank.");
}

process.stdout.write(`${lines.join("\n")}\n`);

if (!report.ok) exitCode = 1;
process.exit(exitCode);
