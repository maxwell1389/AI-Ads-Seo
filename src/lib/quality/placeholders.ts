/**
 * Placeholder detection.
 *
 * A half-finished record is more dangerous than a missing one. A missing
 * record produces no page; a record containing "TODO: confirm price" produces a
 * page that looks finished to a reviewer skimming a long diff, gets approved,
 * and publishes an unfinished sentence under a review stamp.
 *
 * This walks every string in every record and reports markers that should never
 * reach production. It runs on parsed values rather than raw file text so the
 * report can name the exact field, which is what makes it actionable.
 */

export interface PlaceholderHit {
  file: string;
  /** Dotted, indexed path to the offending field, e.g. `pricing.plans[0].name`. */
  path: string;
  marker: string;
}

const MARKERS = [
  "TODO",
  "FIXME",
  "TBD",
  "PLACEHOLDER",
  "LOREM",
  "CHANGEME",
  "XXX",
  "<insert",
  // Reserved for documentation, so its presence in a data file means either a
  // made-up citation or an unconfigured domain — both of which break things
  // quietly rather than loudly.
  "example.com",
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Word-boundary-anchored where the marker starts and ends on a word character.
 * Without the anchors, "todos" would match "TODO" and every Spanish word
 * containing it would fail the build.
 */
const PATTERNS: Array<[string, RegExp]> = MARKERS.map((marker) => {
  const body = escapeRegExp(marker);
  const prefix = /^\w/.test(marker) ? "\\b" : "";
  const suffix = /\w$/.test(marker) ? "\\b" : "";
  return [marker, new RegExp(`${prefix}${body}${suffix}`, "i")];
});

function walk(value: unknown, path: string, file: string, hits: PlaceholderHit[]): void {
  if (typeof value === "string") {
    for (const [marker, pattern] of PATTERNS) {
      if (pattern.test(value)) {
        hits.push({ file, path: path === "" ? "(root)" : path, marker });
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, `${path}[${index}]`, file, hits));
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      walk(child, path === "" ? key : `${path}.${key}`, file, hits);
    }
  }
}

export function findPlaceholders(
  records: Array<{ file: string; value: unknown }>,
): PlaceholderHit[] {
  const hits: PlaceholderHit[] = [];
  for (const record of records) {
    walk(record.value, "", record.file, hits);
  }
  return hits;
}
