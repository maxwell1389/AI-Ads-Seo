#!/usr/bin/env node
/**
 * Validate one data record against its schema.
 *
 * Usage: node scripts/check-record.ts data/products/cursor.json
 *
 * Exists so a generated record can be checked before it is committed, rather
 * than discovering a schema violation halfway through a site build.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { isPublishable, reviewProblems } from "../src/lib/quality/review.ts";
import { recordMissingTranslations } from "../src/lib/translate.ts";
import {
  CategorySchema,
  ComparisonSchema,
  ProductSchema,
  QuestionSchema,
  SiteConfigSchema,
  UseCaseSchema,
} from "../src/lib/schema.ts";

const SCHEMAS: Array<[RegExp, z.ZodType<unknown>, string]> = [
  [/^data[\\/]site\.config\.json$/, SiteConfigSchema, "site config"],
  [/^data[\\/]products[\\/]/, ProductSchema, "product"],
  [/^data[\\/]comparisons[\\/]/, ComparisonSchema, "comparison"],
  [/^data[\\/]use-cases[\\/]/, UseCaseSchema, "use case"],
  [/^data[\\/]categories[\\/]/, CategorySchema, "category"],
  [/^data[\\/]questions[\\/]/, QuestionSchema, "question"],
];

const target = process.argv[2];
if (!target) {
  console.error("usage: node scripts/check-record.ts <path-to-record.json>");
  process.exit(2);
}

const relative = path.relative(process.cwd(), path.resolve(target));
const match = SCHEMAS.find(([pattern]) => pattern.test(relative));
if (!match) {
  console.error(`No schema matches ${relative}`);
  process.exit(2);
}

const [, schema, label] = match;
let raw: unknown;
try {
  raw = JSON.parse(readFileSync(relative, "utf8"));
} catch (error) {
  console.error(`${relative}: not valid JSON — ${(error as Error).message}`);
  process.exit(1);
}

const result = schema.safeParse(raw);
if (!result.success) {
  console.error(`✗ ${relative} failed ${label} schema validation:`);
  for (const issue of result.error.issues) {
    const at = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    console.error(`    ${at}: ${issue.message}`);
  }
  process.exit(1);
}

const record = result.data as { review?: { reviewStatus: string }; slug?: string };

// --- translation coverage -------------------------------------------------
// Reported per locale so a translator gets an exact checklist rather than
// discovering gaps one build at a time. A gap does not fail this command — the
// record is still valid English — it means the locale's pages will not exist.
if (label !== "site config") {
  for (const locale of ["zh"] as const) {
    const kind =
      label === "product"
        ? "product"
        : label === "comparison"
          ? "comparison"
          : label === "use case"
            ? "useCase"
            : "other";
    const missing = recordMissingTranslations(
      { kind, value: record } as never,
      locale,
    );
    if (missing.length === 0) {
      console.log(`✓ ${locale}: translation complete — ${locale} pages will be generated`);
    } else {
      console.log(`○ ${locale}: ${missing.length} string(s) still untranslated — no ${locale} pages yet`);
      for (const item of missing.slice(0, 40)) console.log(`    · ${item}`);
      if (missing.length > 40) console.log(`    … and ${missing.length - 40} more`);
    }
  }
}

const review = record.review;
if (review) {
  const publishable = isPublishable(review as never);
  console.log(
    `${publishable ? "✓" : "○"} ${relative} — schema valid, reviewStatus "${review.reviewStatus}"` +
      (publishable ? " (publishable)" : " (held back)"),
  );
  for (const problem of reviewProblems(review as never)) {
    console.log(`    · ${problem}`);
  }
} else {
  console.log(`✓ ${relative} — schema valid (no review block on a ${label})`);
}
