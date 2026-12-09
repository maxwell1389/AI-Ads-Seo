/**
 * The reviewer's checklist, as data.
 *
 * `preview` prints the whole page, which is the right way to judge whether a
 * page is worth publishing and the wrong way to check whether its numbers are
 * right — a price is four characters inside four thousand words. This lifts
 * every figure a record will publish into a list beside the sources meant to
 * back it, so approval is a set of things to confirm rather than an essay to
 * re-read.
 *
 * Shared by the CLI (`scripts/review-packet.ts`) and the local review UI
 * (`scripts/admin.ts`) so the two cannot drift apart on what counts as a claim
 * worth checking.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
const DATA_DIR = path.join(process.cwd(), "data");
const RECORD_DIRS = ["products", "categories"] as const;

const HAS_DIGIT = /\d/;

interface NumberClaim {
  where: string;
  value: string;
}

export interface Packet {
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
 * Every figure a style record will publish, labelled by where it appears.
 *
 * Walks the fields that can hold a claim rather than scanning raw text, so a
 * number in a URL or a slug does not show up as something to verify. For a
 * wholesale catalog the verifiable core is the sheet row: style number, price,
 * size run, minimum order. Anything numeric inside the drafted prose is listed
 * too — those are the ones a reviewer must find in a photo rather than a table.
 */
function productClaims(record: Record<string, unknown>): NumberClaim[] {
  const claims: NumberClaim[] = [];

  const styleNo = record.styleNo;
  if (typeof styleNo === "string" && styleNo.trim() !== "") {
    claims.push({ where: "style number (sheet)", value: styleNo });
  }

  const price = record.price as
    | { amount?: number; currency?: string; unit?: string; basis?: string }
    | undefined;
  if (price?.amount) {
    const where = ["price", price.basis, price.unit].filter(Boolean).join(" · ");
    claims.push({ where, value: `${price.amount} ${price.currency ?? "?"}`.trim() });
  }

  const sizes = record.sizes as string[] | undefined;
  if (Array.isArray(sizes) && sizes.length > 0) {
    claims.push({ where: "size run (sheet)", value: sizes.join(", ") });
  }

  const moqNote = record.moqNote;
  if (typeof moqNote === "string" && moqNote.trim() !== "") {
    claims.push({ where: "minimum order (seller's words)", value: moqNote });
  }

  // `typeof` guards because this runs on files on disk, not on parsed records:
  // a half-migrated catalog must produce a packet, not a stack trace.
  for (const feature of (record.features ?? []) as unknown[]) {
    if (typeof feature === "string" && HAS_DIGIT.test(feature)) {
      claims.push({ where: "feature", value: feature });
    }
  }

  for (const entry of (record.faq ?? []) as Array<{ question?: unknown; answer?: unknown }>) {
    const question = typeof entry?.question === "string" ? entry.question : "";
    const answer = typeof entry?.answer === "string" ? entry.answer : "";
    if (HAS_DIGIT.test(question) || HAS_DIGIT.test(answer)) {
      claims.push({ where: `faq · ${question || "(unlabelled)"}`, value: answer });
    }
  }

  return claims;
}

/** Numbers hiding in prose are the dangerous ones: they duplicate a fact. */
function proseNumberWarnings(record: Record<string, unknown>): string[] {
  const warnings: string[] = [];
  const proseFields: Array<[string, unknown]> = [
    ["tagline", record.tagline],
    ["design", record.design],
  ];
  for (const [label, value] of proseFields) {
    if (typeof value !== "string") continue;
    // A currency amount or a bare figure with a unit, in running prose.
    const hits = value.match(
      /[$€£¥￥]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:x|×|%|k|K|M|件|片|万|亿)\b/g,
    );
    if (hits) {
      warnings.push(
        `${label} restates figures that the price and size facts already carry: ${[...new Set(hits)].join(", ")}. ` +
          `If the record is updated these will silently disagree.`,
      );
    }
  }
  return warnings;
}

export function buildPacket(file: string): Packet | null {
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
    name: String(record.name ?? record.slug ?? path.basename(file)),
    status: String(review.reviewStatus ?? "unknown"),
    reviewedBy: review.reviewedBy,
    reviewedAt: review.reviewedAt,
    reviewNote: note,
    claims,
    sources,
    unverifiable,
  };
}

export function allRecordFiles(): string[] {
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

export function resolveTarget(target: string): string[] {
  const files = allRecordFiles();
  const normalised = target.replace(/\\/g, "/").replace(/\.json$/, "");
  const matched = files.filter(
    (file) =>
      path.relative(process.cwd(), file).replace(/\\/g, "/").replace(/\.json$/, "") === normalised ||
      path.basename(file, ".json") === normalised,
  );
  return matched.length > 0 ? matched : files;
}

export function render(packets: Packet[]): string {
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
          "page: style numbers, prices and size runs trace to one sheet row, and every figure " +
          "inside drafted prose has to trace to a photo.",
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

