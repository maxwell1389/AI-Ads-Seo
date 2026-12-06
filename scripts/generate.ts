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
 *   node scripts/generate.ts prompt <kind> <args...>      one prompt
 *   node scripts/generate.ts batch <kind>                 every prompt of that kind
 *
 * Kinds: product, comparison, use-case, question, integration-setup
 */

import { canonicalPairSlug } from "../src/lib/catalog.ts";
import { slugify } from "../src/lib/slug.ts";
import {
  allComparisons,
  allProducts,
  allQuestions,
  allUseCases,
  integrationPages,
} from "../src/lib/store.ts";

const HARD_RULES = `
HARD RULES — these are not preferences:
1. Never invent a number. If you cannot verify a price, a limit, a model name or a
   date from a source you actually fetched, use null (for nullable fields) or omit
   the field. An unverified number is worse than a gap: the entire value of this
   site is that its numbers are checked, and one invented figure discredits all of them.
2. review.reviewStatus MUST be "draft". Never "approved" — a human approves records.
3. review.reviewNote must list every claim you could NOT verify from a primary
   source. That note is the human reviewer's checklist; make it specific.
4. sources[] must contain only URLs you actually fetched, with accessedAt set to
   today. Minimum 4 for a product, 3 otherwise.
5. Respect every min() length in the schema. Read the schema before writing.
6. No marketing adjectives. "revolutionary", "seamless", "game-changing", "powerful"
   are banned. Every sentence carries a fact or a judgement the reader can act on.
7. Include weaknesses. notFor and cons are required and must be honest — a page
   that only praises is not a review, and readers can tell.
8. WebFetch may be network-blocked here. If it is, use curl and parse the HTML.
   Do not fall back to guessing because fetching failed.
`.trim();

function selfCheck(file: string) {
  return `\nSELF-CHECK until it passes:\n  node scripts/check-record.ts ${file}\nExpected: "○ ${file} — schema valid". Fix and re-run until you see that.`;
}

// --- gap analysis ----------------------------------------------------------

interface Gap {
  kind: string;
  target: string;
  detail: string;
  yield: number;
}

function findGaps(): Gap[] {
  const products = allProducts();
  const comparisons = allComparisons();
  const gaps: Gap[] = [];

  // 1. Missing head-to-heads. Highest value per page: "a vs b" is a purchase
  //    query, and one record unlocks one page that ranks for both directions.
  const existing = new Set(comparisons.map((c) => c.slug));
  for (let i = 0; i < products.length; i++) {
    for (let j = i + 1; j < products.length; j++) {
      const a = products[i]!;
      const b = products[j]!;
      if (a.category !== b.category) continue; // cross-category pairs are filler
      const slug = canonicalPairSlug(a.slug, b.slug);
      if (existing.has(slug)) continue;
      gaps.push({
        kind: "comparison",
        target: slug,
        detail: `${a.name} vs ${b.name}`,
        yield: 1,
      });
    }
  }

  // 2. Integration entries that are recorded but too thin to page. Cheapest
  //    yield in the system: the integration is already known, only the setup
  //    steps and caveats are missing.
  for (const product of products) {
    const paged = new Set(integrationPages(product).map((i) => i.slug));
    const thin = product.integrations.filter(
      (i) => i.status !== "none" && !paged.has(slugify(i.name)),
    );
    if (thin.length === 0) continue;
    gaps.push({
      kind: "integration-setup",
      target: product.slug,
      detail: `${thin.length} integration(s) need setup steps: ${thin.map((i) => i.name).join(", ")}`,
      yield: thin.length,
    });
  }

  // 3. Products with no use-case coverage.
  const coveredByUseCase = new Set(allUseCases().flatMap((u) => u.picks.map((p) => p.product)));
  for (const product of products) {
    if (coveredByUseCase.has(product.slug)) continue;
    gaps.push({
      kind: "use-case",
      target: product.slug,
      detail: `${product.name} appears in no use-case page`,
      yield: 1,
    });
  }

  // 4. Products with a thin FAQ. Each substantive FAQ entry can become a
  //    standalone question page targeting a specific long-tail query.
  for (const product of products) {
    if (product.faq.length >= 6) continue;
    gaps.push({
      kind: "question",
      target: product.slug,
      detail: `${product.name} has ${product.faq.length} FAQ entries; 6+ supports question pages`,
      yield: Math.max(0, 6 - product.faq.length),
    });
  }

  return gaps.sort((a, b) => b.yield - a.yield || a.kind.localeCompare(b.kind));
}

function printGaps() {
  const gaps = findGaps();
  if (gaps.length === 0) {
    console.log("No gaps found — the catalog is saturated for its current product set.");
    console.log("The next lever is more products, not more pages per product.");
    return;
  }

  const total = gaps.reduce((sum, gap) => sum + gap.yield, 0);
  console.log(`Gaps worth filling — ${gaps.length} actions, ${total} pages\n`);
  console.log("  KIND                 PAGES  TARGET");
  for (const gap of gaps) {
    console.log(
      `  ${gap.kind.padEnd(20)} ${String(gap.yield).padStart(5)}  ${gap.target}\n` +
        `  ${"".padEnd(20)} ${"".padStart(5)}  ${gap.detail}`,
    );
  }

  console.log("\nEmit a prompt for any of these:");
  console.log("  node scripts/generate.ts prompt <kind> <target>");
  console.log("  node scripts/generate.ts batch <kind>     # all of one kind");
}

// --- prompt emission -------------------------------------------------------

function promptFor(kind: string, target: string, detail?: string): string | null {
  const products = allProducts();
  const today = new Date().toISOString().slice(0, 10);

  switch (kind) {
    case "product":
      return `Author one product record for the Toolproof catalog. Today is ${today}.

SUBJECT: ${target}

TARGET FILE (create it): data/products/${target}.json

STEP 1 — Read the schema and obey it exactly: src/lib/schema.ts (see ProductSchema).
Read an existing record for depth and tone: data/products/${products[0]?.slug ?? "claude-code"}.json
STEP 2 — Research with WebSearch and WebFetch (or curl if WebFetch is blocked).
Primary sources only for any number: the vendor's own pricing page, official docs,
official changelog. Roundup blogs may point you at what to verify, never be the citation.
STEP 3 — Write the JSON.
${HARD_RULES}

Set: slug "${target}", category "${products[0]?.category ?? "ai-coding-tools"}",
provenance.draftedAt "${today}", alternatives to the products it genuinely competes with
in this catalog: ${products.map((p) => p.slug).join(", ")}.
integrations: 6-9 real ones. Any you give a "setup" array of at least 3 concrete steps
to (each step >= 30 chars) becomes its own indexed page, so be thorough there.
${selfCheck(`data/products/${target}.json`)}`;

    case "comparison": {
      const [a, b] = target.split("-vs-");
      const pa = products.find((p) => p.slug === a);
      const pb = products.find((p) => p.slug === b);
      if (!pa || !pb) {
        console.error(`Unknown product in pair "${target}". Have: ${products.map((p) => p.slug).join(", ")}`);
        return null;
      }
      return `Author one comparison record for the Toolproof catalog. Today is ${today}.

SUBJECT: ${pa.name} vs ${pb.name}
TARGET FILE (create it): data/comparisons/${target}.json

STEP 1 — Read src/lib/schema.ts (see ComparisonSchema) and BOTH product records:
  data/products/${pa.slug}.json
  data/products/${pb.slug}.json
The comparison must be consistent with those records. If you find a contradiction,
say so in review.reviewNote rather than silently disagreeing.
STEP 2 — Research only what the product records do not already settle: real-world
behaviour differences, what users report, anything that decides a dimension.
Cite what you fetch.
STEP 3 — Write the JSON.

Requirements beyond the schema:
- slug MUST be "${target}" (canonical alphabetical order — the catalog validator enforces it).
- products MUST be ["${pa.slug}", "${pb.slug}"] in that order.
- dimensions: at least 6, each with a winner (one of the two slugs, or "tie") and
  reasoning >= 60 chars that cites a concrete difference, not a vibe.
- chooseFirstIf / chooseSecondIf: at least 3 each, phrased as situations, so a reader
  can decide without reading the whole page.
${HARD_RULES}
${selfCheck(`data/comparisons/${target}.json`)}`;
    }

    case "use-case":
      return `Author one use-case record for the Toolproof catalog. Today is ${today}.

SUBJECT: ${detail ?? target}
TARGET FILE (create it): data/use-cases/${target}.json

STEP 1 — Read src/lib/schema.ts (see UseCaseSchema) and every product record in
data/products/. The picks must be products that exist, and the justification for
each must rest on something in that product's record.
STEP 2 — Research the job to be done: what people in this situation actually
struggle with, and what decides the tool choice. Cite what you fetch.
STEP 3 — Write the JSON.

Requirements beyond the schema:
- intent: the searcher's own words, not ours.
- criteria: at least 4, each a thing a buyer could actually test or ask about.
- picks: ranked, each with a "why" >= 40 chars that names a specific strength
  from that product's record.
${HARD_RULES}
${selfCheck(`data/use-cases/${target}.json`)}`;

    case "question":
      return `Author one question record for the Toolproof catalog. Today is ${today}.

QUESTION: ${detail ?? target}
TARGET FILE (create it): data/questions/${target}.json

STEP 1 — Read src/lib/schema.ts (see QuestionSchema).
STEP 2 — Find the authoritative answer. For a product question that means vendor
documentation, not a forum. Cite what you fetch.
STEP 3 — Write the JSON.

Requirements beyond the schema:
- question: phrased the way someone would actually type it.
- shortAnswer: 60-400 chars, self-contained, and correct on its own. This is what
  a featured snippet or an AI assistant would quote — it must not need the body
  to make sense, and it must not overclaim.
- body: >= 400 chars of detail, including the conditions under which the short
  answer stops being true.
- products: slugs this concerns, only if it genuinely concerns them.
${HARD_RULES}
${selfCheck(`data/questions/${target}.json`)}`;

    case "integration-setup": {
      const product = products.find((p) => p.slug === target);
      if (!product) {
        console.error(`Unknown product "${target}"`);
        return null;
      }
      const paged = new Set(integrationPages(product).map((i) => i.slug));
      const thin = product.integrations.filter(
      (i) => i.status !== "none" && !paged.has(slugify(i.name)),
    );
      return `Enrich the integration entries in an EXISTING record. Today is ${today}.

FILE TO EDIT (do not create a new one): data/products/${product.slug}.json
ENTRY(IES): ${thin.map((i) => i.name).join(", ")}

These integrations are already listed on ${product.name}, but without enough detail
to justify their own page. For each one, add:
- setup: at least 3 concrete steps, each >= 30 characters, that someone could follow.
  Where a step depends on plan tier or a workspace setting, say so explicitly.
- limitations: the real caveats — what it will not do, where it breaks, what it costs.
- note: expand to something specific if the current one is generic.

Verify against ${product.vendor}'s official documentation. If you cannot confirm how a
setup step works, leave that integration without a "setup" array — it will simply not
get a page, which is the correct outcome. Do not write plausible-sounding steps.

${HARD_RULES}

Change review.reviewStatus back to "draft" if you alter anything substantive: the
previous approval covered the previous content, not yours.
${selfCheck(`data/products/${product.slug}.json`)}`;
    }

    default:
      console.error(`Unknown kind "${kind}". Use: product, comparison, use-case, question, integration-setup`);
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
    console.log(`# ${gaps.length} ${kind} record(s) to author\n`);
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
