#!/usr/bin/env node
/**
 * Generation planning and prompt emission.
 *
 * This script does not call a model. Generation happens in Claude Code, which
 * is the point: the operator stays in the loop, reads the diff, and approves.
 * What this script does is work out *what is worth generating next* and produce
 * a prompt that carries the rules a draft has to satisfy.
 *
 *   node scripts/generate.ts missing                      gaps, ranked by yield
 *   node scripts/generate.ts prompt <kind> <target>       one prompt
 *   node scripts/generate.ts batch <kind>                 every prompt of that kind
 *
 * Kinds: style, zh
 */

import { allCategories, allProducts, recordGaps } from "../src/lib/store.ts";

const HARD_RULES = `
HARD RULES — these are not preferences:
1. Never invent a number. If you cannot verify a price, a size run, a style number
   or a colourway from the source you actually opened (the sheet in odata/, or a
   page you fetched), use null for nullable fields or omit the field. An
   unverified number is worse than a gap: the entire value of this catalog is
   that its figures are checked, and one invented number discredits all of them.
2. review.reviewStatus MUST be "draft". Never "approved" — only a human approves
   records, via scripts/review.ts.
3. review.reviewNote must list every claim you could NOT verify from the source.
   That note is the human reviewer's checklist; make it specific.
4. sources[] must list only the sources you actually opened — the sheet file and
   row for catalog facts, a URL only if you fetched it — with accessedAt set to
   today.
5. Respect every min() length in the schema. Read the schema before writing.
6. No marketing adjectives. "stunning", "must-have", "luxurious", "premium" are
   banned. The design prose describes what is visible in the photos, because a
   buyer who ordered from an invented description is a returned carton.
7. Prose may only describe what the evidence shows. If there is no photo, write
   no design section. If the sheet is silent about fabric or weight, say nothing
   about fabric or weight anywhere on the record.
8. WebFetch may be network-blocked here. If it is, use curl and parse the HTML.
   Do not fall back to guessing because fetching failed.
`.trim();

function selfCheck(file: string) {
  return `\nSELF-CHECK until it passes:\n  node scripts/check-record.ts ${file}\nExpected: "○ ${file} — schema valid". Fix and re-run until you see that.`;
}

/** The zh strings still missing on a style record, if any. */
function zhGaps(slug: string): string[] {
  return recordGaps("zh").find((gap) => gap.path === `data/products/${slug}.json`)?.missing ?? [];
}

// --- gap analysis ----------------------------------------------------------

interface Gap {
  kind: string;
  target: string;
  detail: string;
  yield: number;
}

/**
 * What is worth doing next, ranked by pages unlocked.
 *
 * After the re-theme the catalog is one flat list of styles plus their
 * categories, so there is no combinatorics left to mine: the gaps are coverage
 * gaps, not page-type gaps. Every one of them is closable with material that
 * already exists (a sheet row, a photo file, a translation), which is why they
 * outrank writing anything new.
 */
function findGaps(): Gap[] {
  const products = allProducts();
  const categories = allCategories();
  const gaps: Gap[] = [];

  // 1. Styles whose zh block is incomplete. The cheapest page in the system:
  //    every fact already exists, only translated prose is missing, and each
  //    completed record adds a whole Chinese page.
  for (const gap of recordGaps("zh")) {
    if (!gap.path.startsWith("data/products/")) continue;
    const slug = gap.path.split("/").pop()!.replace(/\.json$/, "");
    gaps.push({
      kind: "zh",
      target: slug,
      detail: `${slug}: ${gap.missing.length} string(s) untranslated — e.g. ${gap.missing.slice(0, 3).join("; ")}`,
      yield: 1,
    });
  }

  // 2. Styles with no photos. Not a writing gap: the design prose and the page
  //    itself are blocked on imagery the seller already has in odata/media.
  //    The fix is supplying files, never inventing descriptions.
  for (const product of products) {
    if (product.photos.length > 0) continue;
    gaps.push({
      kind: "photo",
      target: product.slug,
      detail: `${product.name}: no photos — supply from odata/media (do not write design prose without them)`,
      yield: 1,
    });
  }

  // 3. Categories with zero styles. The route will render an empty shelf: the
  //    fix is more style records in that category, or folding the category
  //    away, not more prose on the category page.
  const usedCategories = new Set(products.map((p) => p.category).filter(Boolean));
  for (const category of categories) {
    if (usedCategories.has(category.slug)) continue;
    gaps.push({
      kind: "category",
      target: category.slug,
      detail: `${category.name}: no styles assigned — author one with "prompt style <slug>" or retire the category`,
      yield: 1,
    });
  }

  return gaps.sort((a, b) => b.yield - a.yield || a.kind.localeCompare(b.kind) || a.target.localeCompare(b.target));
}

function printGaps() {
  const gaps = findGaps();
  if (gaps.length === 0) {
    console.log("No gaps found — every style is translated, photographed, and every category is stocked.");
    console.log("The next lever is more styles from the sheet, not more pages per style.");
    return;
  }

  const total = gaps.reduce((sum, gap) => sum + gap.yield, 0);
  console.log(`Gaps worth filling — ${gaps.length} actions, ${total} pages\n`);
  console.log("  KIND      PAGES  TARGET");
  for (const gap of gaps) {
    console.log(
      `  ${gap.kind.padEnd(9)} ${String(gap.yield).padStart(5)}  ${gap.target}\n` +
        `  ${"".padEnd(9)} ${"".padStart(5)}  ${gap.detail}`,
    );
  }

  console.log("\nEmit a prompt for any translation gap:");
  console.log("  node scripts/generate.ts prompt zh <style-slug>");
  console.log("  node scripts/generate.ts batch zh            # every untranslated style");
  console.log("Author a new style from the sheet:");
  console.log("  node scripts/generate.ts prompt style <style-slug>");
  console.log("Photo gaps are not writing tasks: copy the real files from");
  console.log("odata/media into public/, then add them to the record.");
}

// --- prompt emission -------------------------------------------------------

function promptFor(kind: string, target: string, detail?: string): string | null {
  const products = allProducts();
  const categories = allCategories();
  const today = new Date().toISOString().slice(0, 10);

  switch (kind) {
    case "style":
      return `Author one style record for the Huayang Swimwear wholesale catalog. Today is ${today}.

SUBJECT: style ${target}

TARGET FILE (create it): data/products/${target}.json

STEP 1 — Read the schema and obey it exactly: src/lib/schema.ts (see ProductSchema).
The source of truth is the seller's own sheet, odata/华阳外贸更新文件夹.xlsx, which has
already been extracted to odata/catalog.json (row numbers, colour lists, photo
candidates, and a list of what the extraction could NOT verify). Read both if the
extract disagrees with anything you can see in the workbook itself.
Read an existing record for shape: ${products.length > 0 ? `data/products/${products[0]!.slug}.json` : "(none yet — the schema is the only reference)"}.

STEP 2 — Find the sheet row for "${target}" and transcribe:
- styleNo: exactly as the sheet prints it. Null only when the row genuinely has
  none (see duplicates.rowsWithoutStyleNumber in the extract) — and say so in
  reviewNote.
- sizes: the row's size run, verbatim. Never infer a size the row does not list.
- colors: only the colourways the row lists. The sheet names them in Chinese: the
  English canonical name goes in colors[], and locales.zh.colors maps that exact
  English string back to the sheet's Chinese name. Do not add colourways to make
  the page look fuller.
- price: {amount from the row, currency "CNY", unit "per piece", basis
  "wholesale"} per the operator's instruction that the sheet is in yuan per
  piece. The sheet itself does not print a currency, so record that in
  reviewNote as an assumption for the reviewer to confirm.
- moqNote: "No minimum order — single pieces ship."
- photos: only images from odata/media you can match to this row with real
  confidence. Copy the file under public/ and reference that path; alt says
  what the photo shows. If the mapping is a guess (see duplicates and the
  unverified list in the extract), leave photos empty — an honest empty gallery
  beats a wrong image.
- design (optional, >= 400 chars): written ONLY from the photos you attached.
  Cut, straps, neckline, print placement, back shape. No fabric composition,
  weight, or lead time unless the sheet says them; the extract lists those as
  unverified, so the schema's absence of such fields is deliberate.
- features: short visible details, each checkable against one attached photo.
- category: an existing category slug (${categories.map((c) => c.slug).join(", ") || "none yet"}),
  or omit the field if none fits. Never invent a category on a style record.
- faq: only questions the sheet or photos can answer (sizes, colourways, MOQ,
  pickup). min(60) chars per answer means each one must actually say something.

STEP 3 — Write the JSON.
${HARD_RULES}

Set: slug "${target}", sources to the sheet row itself
(title naming the workbook and row, url "odata/华阳外贸更新文件夹.xlsx", accessedAt "${today}"),
provenance.draftedAt "${today}", review.reviewStatus "draft",
and reviewNote listing every sheet row the extraction flagged (duplicate style
numbers, guessed photo mappings, currency, fabric, weight, lead time).
${selfCheck(`data/products/${target}.json`)}`;

    case "zh": {
      const product = products.find((p) => p.slug === target);
      if (!product) {
        console.error(`Unknown style "${target}". Have: ${products.map((p) => p.slug).join(", ") || "(no records yet)"}`);
        return null;
      }
      const gaps = zhGaps(target);
      return `Complete the zh translation block of an EXISTING style record. Today is ${today}.

FILE TO EDIT (do not create a new one): data/products/${target}.json
STYLE: ${product.name}

TRANSLATION CHECKLIST — the exact strings still missing, as the store sees them:
${gaps.length > 0 ? gaps.map((m) => `- ${m}`).join("\n") : "- (store reports none; re-read locales.zh against every English string anyway)"}

Translate every translatable string on the record into the locales.zh block:
tagline, design (only if the English record has one), features (same count and
order), colours (keyed by the EXACT English colour string), and faq (same count
and order). Natural trade Chinese a buyer would use — 高弹面料, not machine gloss.

HARD CONSTRAINTS for a zh block:
- Numbers never appear here that are not also on the English side, and no
  numeric field belongs in locales.zh at all — prices, sizes and style numbers
  have one source and no locale variant.
- features[] and faq[] must line up positionally with the English arrays:
  count-equal, same order. A reordered list attaches the wrong answer to the
  right question.
- colours is keyed by the English string; check each key is byte-identical.
${HARD_RULES}

Change review.reviewStatus back to "draft" if you alter anything substantive: the
previous approval covered the previous content, not yours.
${selfCheck(`data/products/${target}.json`)}`;
    }

    default:
      console.error(`Unknown kind "${kind}". Use: style, zh`);
      return null;
  }
}

// --- main ------------------------------------------------------------------

const [, , command, kind, ...rest] = process.argv;

if (!command || command === "missing") {
  printGaps();
} else if (command === "prompt") {
  if (!kind || rest.length === 0) {
    console.error("usage: node scripts/generate.ts prompt <kind> <target>");
    process.exit(2);
  }
  const prompt = promptFor(kind, rest[0]!, rest.slice(1).join(" ") || undefined);
  if (!prompt) process.exit(1);
  console.log(prompt);
} else if (command === "batch") {
  if (!kind) {
    console.error("usage: node scripts/generate.ts batch <kind>");
    process.exit(2);
  }
  const gaps = findGaps().filter((gap) => gap.kind === kind);
  if (gaps.length === 0) {
    console.log(`No ${kind} gaps to fill.`);
  } else {
    console.log(`# ${gaps.length} ${kind} action(s)\n`);
    for (const gap of gaps) {
      console.log(`\n${"=".repeat(78)}\n# ${gap.detail}\n${"=".repeat(78)}\n`);
      const prompt = promptFor(gap.kind, gap.target, gap.detail);
      if (prompt) console.log(prompt);
    }
  }
} else {
  console.error(`Unknown command "${command}". Use: missing, prompt, batch`);
  process.exit(2);
}
