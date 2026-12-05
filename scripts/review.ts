#!/usr/bin/env node
/**
 * The human confirmation step.
 *
 *   node scripts/review.ts                             status board
 *   node scripts/review.ts preview <path>              read the pages a record produces
 *   node scripts/review.ts <path>                      inspect one record's review state
 *   node scripts/review.ts approve <path> [--by X] [--note Y]
 *   node scripts/review.ts reject  <path> [--by X] [--note Y]
 *   node scripts/review.ts reset   <path>              back to draft
 *   node scripts/review.ts gate                        run the gate only
 *
 * `preview` exists because reviewing a page you cannot see is not review. It
 * prints the composed text of every page the record feeds, with the thinness
 * verdict beside it, so the decision is made against what will actually ship.
 *
 * `approve` writes the record and then runs the full gate, because approving
 * one record can fail the whole site: it may turn a sibling page into a
 * near-duplicate, or push an archetype over its template-dominance limit. The
 * reviewer needs to hear that immediately, not at deploy time.
 *
 * `--by` defaults to your git email. An approval with no reviewer identity is
 * refused by the gate itself, so this is not cosmetic.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { composePage, composedRoutes } from "../src/lib/compose.ts";
import { assessThinness } from "../src/lib/quality/thinness.ts";
import { REVIEW_STATUSES } from "../src/lib/quality/review.ts";
import { formatQualityReport, runQualityChecks, type QualityThresholds } from "../src/lib/quality/validate.ts";
import { publishableRoutes, siteConfig } from "../src/lib/store.ts";
import type { Review } from "../src/lib/schema.ts";

const DATA_DIR = path.join(process.cwd(), "data");
const RECORD_DIRS = ["products", "comparisons", "use-cases", "categories", "questions"] as const;

interface RecordFile {
  path: string;
  kind: string;
  slug: string;
  name: string;
  review: Review;
}

function gitEmail(): string {
  try {
    return execFileSync("git", ["config", "user.email"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

function thresholds(): QualityThresholds {
  const config = siteConfig();
  return {
    minWords: config.quality.minWords,
    minFacts: config.quality.minFacts,
    duplicateThreshold: config.quality.duplicateThreshold,
    maxTemplateRatio: config.quality.maxTemplateRatio,
    minCjkRatio: config.quality.minCjkRatio,
    overrides: config.quality.overrides,
  };
}

/** Every record file under data/ that carries a review block. */
function allRecordFiles(): RecordFile[] {
  const out: RecordFile[] = [];
  for (const kind of RECORD_DIRS) {
    const dir = path.join(DATA_DIR, kind);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const full = path.join(dir, name);
      const parsed = JSON.parse(readFileSync(full, "utf8")) as {
        review?: Review;
        name?: string;
        question?: string;
        slug?: string;
      };
      if (!parsed.review) continue;
      out.push({
        path: path.relative(process.cwd(), full),
        kind,
        slug: parsed.slug ?? name.replace(/\.json$/, ""),
        name: parsed.name ?? parsed.question ?? parsed.slug ?? name,
        review: parsed.review,
      });
    }
  }
  return out;
}

function resolveRecord(target: string): RecordFile {
  const normalised = target.replace(/\\/g, "/");
  const found = allRecordFiles().find(
    (record) =>
      record.path === normalised ||
      record.path.endsWith(normalised) ||
      normalised.endsWith(record.path) ||
      record.slug === normalised,
  );
  if (!found) {
    console.error(`No reviewable record matches "${target}".`);
    console.error(`Known records:\n${allRecordFiles().map((r) => `  ${r.path}`).join("\n")}`);
    process.exit(2);
  }
  return found;
}

function parseFlags(argv: string[]): { positional: string[]; by: string; note: string } {
  const positional: string[] = [];
  let by = "";
  let note = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--by") by = argv[++i] ?? "";
    else if (arg === "--note") note = argv[++i] ?? "";
    else if (arg.startsWith("--by=")) by = arg.slice(5);
    else if (arg.startsWith("--note=")) note = arg.slice(7);
    else positional.push(arg);
  }
  return { positional, by, note };
}

function runGate(verbose = false): boolean {
  const limits = thresholds();
  const report = runQualityChecks({
    pages: composedRoutes().map(({ route, page }) => ({
      route: { path: route.path, archetype: route.archetype },
      bodyText: page.bodyText,
      facts: page.facts,
      locale: route.locale,
    })),
    thresholds: limits,
  });
  console.log(formatQualityReport(report));
  if (verbose) {
    console.log("\nPer-page detail:");
    for (const page of report.pages) {
      console.log(
        `  ${page.ok ? "✓" : "✗"} ${page.path} [${page.archetype}] — ${page.words} words, ${page.facts} facts`,
      );
    }
  }
  return report.ok;
}

// --- commands --------------------------------------------------------------

function statusBoard() {
  const records = allRecordFiles();
  if (records.length === 0) {
    console.log("No records with a review block found under data/.");
    return;
  }

  console.log(`Review board — ${records.length} records\n`);
  for (const status of REVIEW_STATUSES) {
    const count = records.filter((r) => r.review.reviewStatus === status).length;
    console.log(`  ${status.padEnd(10)} ${count}`);
  }

  const pending = records.filter((r) => r.review.reviewStatus !== "approved");
  console.log(`\nPending (${pending.length}):\n`);
  if (pending.length === 0) console.log("  (nothing pending)");
  for (const record of pending) {
    const mark = record.review.reviewStatus === "rejected" ? "✗" : "○";
    console.log(`  ${mark} ${record.path}`);
    console.log(`      ${record.name} — ${record.review.reviewStatus}`);
    if (record.review.reviewNote) console.log(`      note: ${record.review.reviewNote}`);
  }

  if (pending.length > 0) {
    console.log("\nRead a record before deciding:");
    console.log(`  node scripts/review.ts preview ${pending[0]!.path}`);
    console.log("\nThen:");
    console.log(`  node scripts/review.ts approve ${pending[0]!.path} --by you@example.com`);
  }
}

function inspect(record: RecordFile) {
  console.log(`${record.path}\n  ${record.name}`);
  console.log(`  status:    ${record.review.reviewStatus}`);
  console.log(`  reviewer:  ${record.review.reviewedBy ?? "(none)"}`);
  console.log(`  reviewed:  ${record.review.reviewedAt ?? "(never)"}`);
  console.log(`  drafted:   see provenance in the file`);
  if (record.review.reviewNote) console.log(`  note:      ${record.review.reviewNote}`);
  console.log(`\n  Read it with: node scripts/review.ts preview ${record.path}`);
}

/**
 * Print every page a record feeds, as it will render, with its verdict.
 *
 * Runs in preview mode so drafts compose; guarded by NODE_ENV in the store, so
 * this cannot leak drafts into a production build.
 */
function preview(record: RecordFile) {
  process.env.TOOLPROOF_PREVIEW_DRAFTS = "1";

  const { kind, slug } = record;
  const routes = publishableRoutes().filter((route) => {
    switch (kind) {
      case "products":
        return route.entities.includes(slug) || route.path.startsWith(`/tools/${slug}`);
      case "comparisons":
        return route.path === `/compare/${slug}`;
      case "use-cases":
        return route.path === `/use-cases/${slug}`;
      case "categories":
        return route.path === `/best/${slug}`;
      case "questions":
        return route.path === `/questions/${slug}`;
      default:
        return false;
    }
  });

  if (routes.length === 0) {
    console.log(`This record produces no routes.`);
    console.log(`Check reviewStatus (rejected records never render) and the catalog integrity.`);
    return;
  }

  const limits = thresholds();
  const rule = "=".repeat(74);

  console.log(`\n${rule}\nPREVIEW — ${record.path}  [${record.review.reviewStatus}]\n${rule}`);
  console.log(`Feeds ${routes.length} route(s). Drafts are rendered here for review only.\n`);

  const mine: string[] = [];

  for (const route of routes) {
    const page = composePage(route);
    if (!page) {
      console.log(`${rule}\n${route.path}  [${route.archetype}]\n  did not compose\n`);
      continue;
    }
    mine.push(route.path);

    const override = limits.overrides?.[route.archetype] ?? {};
    const thin = assessThinness({
      bodyText: page.bodyText,
      facts: page.facts,
      minWords: override.minWords ?? limits.minWords,
      minFacts: override.minFacts ?? limits.minFacts,
    });

    console.log(rule);
    console.log(`${route.path}   [${route.archetype}]`);
    console.log(rule);
    console.log(`title: ${page.title}`);
    console.log(`meta:  ${page.metaDescription}`);
    console.log(
      `${thin.ok ? "✓ passes" : "✗ fails"}  ${thin.words} words, ${thin.facts} distinct facts`,
    );
    for (const problem of thin.problems) console.log(`    · ${problem}`);
    console.log(`\n${page.bodyText}\n`);
  }

  // Approving this record could break a *different* page — usually by making a
  // sibling look duplicated. Check the whole site in preview mode and surface
  // only the findings that involve this record's pages.
  const report = runQualityChecks({
    pages: composedRoutes().map(({ route, page }) => ({
      route: { path: route.path, archetype: route.archetype },
      bodyText: page.bodyText,
      facts: page.facts,
      locale: route.locale,
    })),
    thresholds: limits,
  });

  const touchingMine = report.duplicates.filter(
    (pair) => mine.includes(pair.a) || mine.includes(pair.b),
  );

  console.log(rule);
  console.log("Effect on the rest of the site if this record were approved");
  console.log(rule);
  console.log(`Site-wide gate: ${report.ok ? "PASS" : "FAIL"}`);
  if (touchingMine.length > 0) {
    console.log(`\nNear-duplicates involving this record's pages:`);
    for (const pair of touchingMine) {
      console.log(
        `  ✗ [${pair.archetype}] ${pair.a} ≈ ${pair.b} (${pair.similarity.toFixed(3)})`,
      );
    }
  }
  const failingMine = report.pages.filter((page) => !page.ok && mine.includes(page.path));
  if (failingMine.length > 0) {
    console.log(`\nThis record's pages that fail:`);
    for (const page of failingMine) {
      console.log(`  ✗ ${page.path}`);
      for (const problem of page.problems) console.log(`      ${problem}`);
    }
  }
  if (touchingMine.length === 0 && failingMine.length === 0) {
    console.log("No adverse effect on other pages.");
  }
}

function setStatus(record: RecordFile, status: Review["reviewStatus"], by: string, note: string) {
  const resolved = path.resolve(process.cwd(), record.path);
  const raw = JSON.parse(readFileSync(resolved, "utf8")) as { review?: Review };
  if (!raw.review) {
    console.error(`${record.path} has no review block — nothing to approve.`);
    process.exit(2);
  }

  const reviewer = by || gitEmail();
  if (status === "approved" && reviewer.trim() === "") {
    console.error(
      "Refusing to approve without a reviewer identity.\n" +
        '  Pass --by "you@example.com", or set git config user.email.\n' +
        "  An unattributed approval is indistinguishable from a generator\n" +
        "  approving its own output, and the gate rejects it either way.",
    );
    process.exit(1);
  }
  if (status === "rejected" && note.trim() === "") {
    console.error("A rejection needs --note explaining what to fix.");
    process.exit(1);
  }

  raw.review = {
    ...raw.review,
    reviewStatus: status,
    reviewedBy: reviewer || undefined,
    reviewedAt: new Date().toISOString(),
    reviewNote: note || raw.review.reviewNote,
  };

  writeFileSync(resolved, `${JSON.stringify(raw, null, 2)}\n`);
  const mark = status === "approved" ? "✓" : status === "rejected" ? "✗" : "○";
  console.log(
    `${mark} ${record.path} → ${status} by ${reviewer || "(unattributed)"}\n`,
  );

  if (status === "approved") {
    console.log("Running the quality gate with this record included…\n");
    const passed = runGate();
    if (!passed) {
      console.log(
        `\nThe gate fails with this record approved. Fix the record, or roll back:\n` +
          `  node scripts/review.ts reject ${record.path} --by "${reviewer}" --note "rolled back: gate failure"`,
      );
      process.exit(1);
    }
    console.log("\nGate passes. Commit the approval so the decision is in git history.");
  }
}

// --- main -------------------------------------------------------------------

const { positional, by, note } = parseFlags(process.argv.slice(2));
const [command, ...rest] = positional;

switch (command) {
  case undefined:
    statusBoard();
    break;

  case "gate":
    process.exit(runGate(rest.includes("--all")) ? 0 : 1);
    break;

  case "preview": {
    const target = rest[0];
    if (!target) {
      console.error("usage: node scripts/review.ts preview <path>");
      process.exit(2);
    }
    preview(resolveRecord(target));
    break;
  }

  case "approve":
  case "reject":
  case "reset": {
    const target = rest[0];
    if (!target) {
      console.error(`usage: node scripts/review.ts ${command} <path> [--by X] [--note Y]`);
      process.exit(2);
    }
    const nextStatus: Record<string, Review["reviewStatus"]> = {
      approve: "approved",
      reject: "rejected",
      reset: "draft",
    };
    setStatus(resolveRecord(target), nextStatus[command]!, by, note);
    break;
  }

  default:
    inspect(resolveRecord(command));
}
