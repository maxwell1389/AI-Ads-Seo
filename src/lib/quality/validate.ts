/**
 * The gate that decides what ships.
 *
 * Runs three checks over every composed page: per-page thinness, near-duplicate
 * detection among siblings, and template dominance per archetype. Any failure
 * makes the report not-ok, and the build treats not-ok as fatal.
 *
 * Duplication is scoped to a single archetype on purpose. A product hub and its
 * own pricing page share a great deal of legitimate content — the same plan
 * table, the same vendor figures — and comparing across archetypes would flag
 * every product on the site. A report that cries wolf on every run gets ignored,
 * and an ignored gate is worse than no gate.
 *
 * This module is pure: it takes pages and thresholds and returns a report. It
 * does not read the filesystem or compose anything, which is what makes it
 * testable and what lets `check-quality.ts` and the build hook share it.
 */

import { DEFAULT_LOCALE, isLocale, type Locale } from "../i18n.ts";
import { localeConsistency } from "./locale.ts";
import { findNearDuplicates, templateDominance, type DuplicatePair, type SiblingPage } from "./similarity.ts";
import { assessThinness } from "./thinness.ts";

export interface QualityThresholds {
  minWords: number;
  minFacts: number;
  duplicateThreshold: number;
  maxTemplateRatio: number;
  /** Minimum share of CJK content tokens required on a `zh` page. */
  minCjkRatio?: number;
  /** Per-archetype floors, keyed by archetype name. */
  overrides?: Record<
    string,
    {
      minWords?: number;
      minFacts?: number;
      duplicateThreshold?: number;
      maxTemplateRatio?: number;
    }
  >;
}

export interface QualityPage {
  route: { path: string; archetype: string };
  /** Everything a reader sees on the page, excluding shared site chrome. */
  bodyText: string;
  /** Distinct facts the page renders. */
  facts: string[];
  /** Defaults to the site's default locale when omitted. */
  locale?: string;
}

export interface PageCheck {
  path: string;
  archetype: string;
  ok: boolean;
  problems: string[];
  words: number;
  facts: number;
}

export interface DuplicateFinding extends DuplicatePair {
  archetype: string;
}

export interface DominanceFinding {
  archetype: string;
  ok: boolean;
  /** False when the archetype had too few pages for the ratio to mean anything. */
  sampled: boolean;
  /** Highest template share in the archetype. */
  worst: number;
  worstPath: string;
  threshold: number;
}

export interface QualityReport {
  ok: boolean;
  pages: PageCheck[];
  duplicates: DuplicateFinding[];
  dominance: DominanceFinding[];
  summary: {
    total: number;
    passed: number;
    failed: number;
    duplicatePairs: number;
  };
}

export function runQualityChecks({
  pages,
  thresholds,
}: {
  pages: QualityPage[];
  thresholds: QualityThresholds;
}): QualityReport {
  const pageChecks: PageCheck[] = pages.map((page) => {
    const override = thresholds.overrides?.[page.route.archetype] ?? {};
    const result = assessThinness({
      bodyText: page.bodyText,
      facts: page.facts,
      minWords: override.minWords ?? thresholds.minWords,
      minFacts: override.minFacts ?? thresholds.minFacts,
    });

    // Language is checked separately from substance: a page can be long,
    // fact-rich and still be half-English, which is its own kind of failure.
    const locale = (page.locale ?? DEFAULT_LOCALE) as Locale;
    const language = isLocale(locale)
      ? localeConsistency(page.bodyText, locale, thresholds.minCjkRatio ?? 0.6)
      : { ok: true, problems: [] as string[] };

    return {
      path: page.route.path,
      archetype: page.route.archetype,
      ok: result.ok && language.ok,
      problems: [...result.problems, ...language.problems],
      words: result.words,
      facts: result.facts,
    };
  });

  const groups = new Map<string, QualityPage[]>();
  for (const page of pages) {
    const key = `${page.locale ?? DEFAULT_LOCALE}:${page.route.archetype}`;
    const group = groups.get(key) ?? [];
    group.push(page);
    groups.set(key, group);
  }

  const duplicates: DuplicateFinding[] = [];
  const dominance: DominanceFinding[] = [];

  for (const key of [...groups.keys()].sort()) {
    const archetype = key.split(":")[1]!;
    const group = groups.get(key)!;
    const siblings: SiblingPage[] = group.map((page) => ({
      id: page.route.path,
      bodyText: page.bodyText,
    }));

    const override = thresholds.overrides?.[archetype] ?? {};
    const duplicateThreshold = override.duplicateThreshold ?? thresholds.duplicateThreshold;
    const maxTemplateRatio = override.maxTemplateRatio ?? thresholds.maxTemplateRatio;

    for (const pair of findNearDuplicates(siblings, { threshold: duplicateThreshold })) {
      duplicates.push({ ...pair, archetype });
    }

    const result = templateDominance(siblings, { maxTemplateRatio });
    let worst = { id: "", templateRatio: 0 };
    for (const page of result.pages) {
      if (page.templateRatio > worst.templateRatio) worst = { id: page.id, templateRatio: page.templateRatio };
    }
    dominance.push({
      archetype,
      ok: result.ok,
      sampled: result.sampled,
      worst: worst.templateRatio,
      worstPath: worst.id,
      threshold: maxTemplateRatio,
    });
  }

  const passed = pageChecks.filter((page) => page.ok).length;

  return {
    ok:
      pageChecks.every((page) => page.ok) &&
      duplicates.length === 0 &&
      dominance.every((entry) => entry.ok),
    pages: pageChecks,
    duplicates,
    dominance,
    summary: {
      total: pageChecks.length,
      passed,
      failed: pageChecks.length - passed,
      duplicatePairs: duplicates.length,
    },
  };
}

/** Human-readable rendering of a report, for CLI output and CI logs. */
export function formatQualityReport(report: QualityReport): string {
  const lines: string[] = [];

  lines.push(
    `Pages: ${report.summary.total} total, ${report.summary.passed} passed, ${report.summary.failed} failed`,
  );

  for (const page of report.pages.filter((p) => !p.ok)) {
    lines.push(`  ✗ ${page.path} [${page.archetype}]`);
    for (const problem of page.problems) lines.push(`      ${problem}`);
  }

  if (report.duplicates.length > 0) {
    lines.push(`Near-duplicate pairs: ${report.duplicates.length}`);
    for (const pair of report.duplicates) {
      lines.push(
        `  ✗ [${pair.archetype}] ${pair.a} ≈ ${pair.b} (similarity ${pair.similarity.toFixed(3)})`,
      );
    }
  }

  for (const entry of report.dominance.filter((d) => !d.ok)) {
    lines.push(
      `  ✗ archetype "${entry.archetype}" is template-dominated: worst ${(entry.worst * 100).toFixed(1)}% ` +
        `at ${entry.worstPath}, limit ${(entry.threshold * 100).toFixed(0)}%`,
    );
  }

  if (report.ok) lines.push("Quality gate: PASS");
  else lines.push("Quality gate: FAIL — these pages must not be published");

  return lines.join("\n");
}
