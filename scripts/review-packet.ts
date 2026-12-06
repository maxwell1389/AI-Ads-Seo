#!/usr/bin/env node
/**
 * The reviewer's checklist.
 *
 * `review.ts preview` prints the whole page, which is the right way to judge
 * whether a page is worth publishing and the wrong way to check whether its
 * numbers are right — a price is four characters inside four thousand words.
 *
 * This does the other job. It lifts every number a record will put on a page
 * into one table, next to the sources that are supposed to back it, so approval
 * is a list of things to confirm rather than an essay to read.
 *
 *   node scripts/review-packet.ts                    every pending record
 *   node scripts/review-packet.ts <path-or-slug>     one record
 *   node scripts/review-packet.ts --out review.md    write to a file
 *
 * A reporting tool, not a gate: it changes nothing and blocks nothing.
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
const DATA_DIR = path.join(process.cwd(), "data");
const RECORD_DIRS = ["products", "comparisons", "use-cases", "categories", "questions"] as const;

const HAS_DIGIT = /\d/;

interface NumberClaim {
  where: string;
  value: string;
}

interface Packet {
  file: string;
  kind: string;
  name: string;
  status: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  claims: NumberClaim[];
  sources: Array<{ title: string; url: string; accessedAt: string }>;
  unverifiable: string[];
}

function readRecord(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Every number-bearing claim in a product record, labelled by where it appears.
 *
 * Walks the fields that can hold a figure rather than scanning raw text, so a
 * number in a URL or a slug does not show up as a claim to verify.
 */
function productClaims(record: Record<string, unknown>): NumberClaim[] {
  const claims: NumberClaim[] = [];
  const pricing = record.pricing as
    | {
        freeTier?: boolean;
        plans?: Array<{
          name: string;
          priceMonthly: number | null;
          priceAnnual: number | null;
          currency: string;
          billingUnit: string;
          limits?: Array<{ label: string; value: string }>;
        }>;
      }
    | undefined;

  for (const plan of pricing?.plans ?? []) {
    claims.push({
      where: `plan "${plan.name}" monthly`,
      value: plan.priceMonthly === null ? "not disclosed" : `${plan.priceMonthly} ${plan.currency}`,
    });
    claims.push({
      where: `plan "${plan.name}" annual`,
      value: plan.priceAnnual === null ? "not disclosed" : `${plan.priceAnnual} ${plan.currency}`,
    });
    for (const limit of plan.limits ?? []) {
      if (HAS_DIGIT.test(limit.value)) {
        claims.push({ where: `plan "${plan.name}" · ${limit.label}`, value: limit.value });
      }
    }
  }

  const specs = (record.specs ?? []) as Array<{ label: string; value: string; group?: string }>;
  for (const spec of specs) {
    if (HAS_DIGIT.test(spec.value)) {
      claims.push({ where: `spec · ${spec.label}`, value: spec.value });
    }
  }

  const rating = record.rating as Record<string, number> | undefined;
  if (rating) {
    claims.push({
      where: "rating (editorial judgement, not a vendor fact)",
      value: `overall ${rating.overall} · value ${rating.value} · ease ${rating.easeOfUse} · support ${rating.support}`,
    });
  }

  return claims;
}

/** Numbers hiding in prose are the dangerous ones: they duplicate a table. */
function proseNumberWarnings(record: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  const proseFields: Array<[string, unknown]> = [
    ["overview", record.overview],
    ["tagline", record.tagline],
    ["pricing.verdict", (record.pricing as { verdict?: string } | undefined)?.verdict],
    ["rating.rationale", (record.rating as { rationale?: string } | undefined)?.rationale],
  ];
  for (const [label, value] of proseFields) {
    if (typeof value !== "string") continue;
    // A currency amount or a bare figure with a unit, in running prose.
    const hits = value.match(/[$€£]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:x|×|%|k|K|M|MTok|tokens?|万|亿)\b/g);
    if (hits) {
      warnings.push(
        `${label} restates figures that the tables already render: ${[...new Set(hits)].join(", ")}. ` +
          `If the record is updated these will silently disagree.`,
      );
    }
  }
  return warnings;
}

function buildPacket(file: string): Packet | null {
  const record = readRecord(file);
  if (!record) return null;
  const kind = path.basename(path.dirname(file));
  const review = (record.review ?? {}) as Record<string, string | undefined>;

  const claims = kind === "products" ? productClaims(record) : [];
  const sources = ((record.sources ?? []) as Array<{ title: string; url: string; accessedAt: string }>);

  // Anything the researcher already flagged. This is the highest-signal part of
  // the packet: it is the list of things the person who did the work could not
  // confirm, written down at the time rather than reconstructed later.
  const unverifiable: string[] = [];
  const note = review.reviewNote ?? "";
  if (note) unverifiable.push(...note.split(/(?=\(\d+\))|\n(?=\d+\.)/).map((s) => s.trim()).filter(Boolean));
  if (kind === "products") unverifiable.push(...proseNumberWarnings(record));

  return {
    file: path.relative(process.cwd(), file),
    kind,
    name: String(record.name ?? record.question ?? record.slug ?? path.basename(file)),
    status: String(review.reviewStatus ?? "unknown"),
    reviewedBy: review.reviewedBy,
    reviewedAt: review.reviewedAt,
    reviewNote: note,
    claims,
    sources,
    unverifiable,
  };
}

function allRecordFiles(): string[] {
  const out: string[] = [];
  for (const dir of RECORD_DIRS) {
    const absolute = path.join(DATA_DIR, dir);
    if (!existsSync(absolute)) continue;
    for (const name of readdirSync(absolute).filter((f) => f.endsWith(".json")).sort()) {
      out.push(path.join(absolute, name));
    }
  }
  return out;
}

function resolveTarget(target: string): string[] {
  const files = allRecordFiles();
  const normalised = target.replace(/\\/g, "/").replace(/\.json$/, "");
  const matched = files.filter(
    (file) =>
      path.relative(process.cwd(), file).replace(/\\/g, "/").replace(/\.json$/, "") === normalised ||
      path.basename(file, ".json") === normalised,
  );
  return matched.length > 0 ? matched : files;
}

function render(packets: Packet[]): string {
  const lines: string[] = [];
  const pending = packets.filter((p) => p.status !== "approved");

  lines.push("# Review packet");
  lines.push("");
  lines.push(
    `${packets.length} record(s), ${pending.length} pending. Every number each one will publish, ` +
      `next to the sources meant to back it. Confirm the numbers, not the prose — the prose was ` +
      `already read when it was written.`,
  );
  lines.push("");

  for (const packet of packets) {
    lines.push("---");
    lines.push("");
    lines.push(`## ${packet.name}`);
    lines.push("");
    lines.push(`\`${packet.file}\` · ${packet.kind} · **${packet.status}**`);
    if (packet.reviewedBy) {
      lines.push(`· approved by ${packet.reviewedBy} on ${packet.reviewedAt}`);
    }
    lines.push("");

    if (packet.claims.length > 0) {
      lines.push("### Numbers this record publishes");
      lines.push("");
      lines.push("| Where | Value |");
      lines.push("| --- | --- |");
      for (const claim of packet.claims) {
        const flagged = claim.value === "not disclosed" ? "" : " ⬅︎";
        lines.push(`| ${claim.where} | \`${claim.value}\`${flagged} |`);
      }
      lines.push("");
      lines.push(
        "⬅︎ = a concrete figure. These are what a stale or invented number looks like on the " +
          "page. `not disclosed` rows are safe by construction — nothing was claimed.",
      );
      lines.push("");
    }

    if (packet.sources.length > 0) {
      lines.push("### Sources claimed");
      lines.push("");
      for (const source of packet.sources) {
        lines.push(`- [${source.title}](${source.url}) · checked ${source.accessedAt}`);
      }
      lines.push("");
      lines.push(
        "Open the ones backing a ⬅︎ figure. If a source no longer says what the record claims, " +
          "the record is wrong, not the source.",
      );
      lines.push("");
    }

    if (packet.unverifiable.length > 0) {
      lines.push("### Flagged by whoever drafted this");
      lines.push("");
      for (const item of packet.unverifiable) {
        lines.push(`- ${item}`);
      }
      lines.push("");
    }
  }

  lines.push("---");
  lines.push("");
  lines.push("## Approving");
  lines.push("");
  lines.push("```bash");
  for (const packet of pending) {
    lines.push(`node scripts/review.ts preview ${packet.file}   # read it first`);
  }
  lines.push("");
  for (const packet of pending) {
    lines.push(`node scripts/review.ts approve ${packet.file}`);
  }
  lines.push("```");
  lines.push("");
  lines.push(
    "Approval is attributed to your git identity. Do not delegate it: the page renders " +
      "“last checked by a human reviewer”, and that sentence is the product.",
  );

  return `${lines.join("\n")}\n`;
}

// --- main ------------------------------------------------------------------

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0 ? args[outIndex + 1] : undefined;
const positional = args.filter((_, index) => index !== outIndex && index !== outIndex + 1);

const files = positional.length > 0 ? positional.flatMap(resolveTarget) : allRecordFiles();
const packets = files.map(buildPacket).filter((p): p is Packet => p !== null);

if (packets.length === 0) {
  console.error("No records found under data/.");
  process.exit(2);
}

const output = render(packets);
if (outPath) {
  writeFileSync(outPath, output);
  console.log(`Wrote ${packets.length} record(s) to ${outPath}`);
} else {
  process.stdout.write(output);
}
