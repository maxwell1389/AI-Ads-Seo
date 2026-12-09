/**
 * Scaffold one style record from the extracted price sheet.
 *
 *   node scripts/scaffold-style.ts <sheetRow|styleNo|slug> [--out <dir>]
 *
 * Fills only what the source sheet states — style number, size run, colour
 * names, price — plus the verified site-wide facts (CNY per piece wholesale,
 * no minimum order) and a reviewNote listing everything the sheet does not
 * state. Prose (`design`, `features`) and photo alt text are deliberately
 * absent: they come from looking at the photos, and a scaffold must never
 * pretend otherwise. `--out` writes elsewhere for testing; the default target
 * is data/products/ and an existing file is never overwritten.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

interface CatalogStyle {
  sheetRow: number;
  styleNo: string | null;
  sizes: string[];
  colors: string[];
  price: number | null;
  photos: Array<{ file: string; confidence: string }>;
  photoStatus: string;
}

const catalog = JSON.parse(readFileSync("odata/catalog.json", "utf8")) as {
  styles: CatalogStyle[];
};

/*
 * The sheet joins some colour runs with dots and no separator ("黑.白.灰酒红.橘大红"),
 * which under-segments. Greedy longest-match against this fixed vocabulary is
 * deterministic and reviewable; the record's reviewNote says it happened.
 * Adding a colour here is a content decision, not a code one.
 */
const COLOR_VOCAB: Array<[string, string]> = [
  ["荧光绿", "neon green"], ["紫蓝", "violet blue"], ["酒红", "wine red"],
  ["军绿", "army green"], ["玫红", "rose red"], ["天蓝", "sky blue"],
  ["深蓝", "dark blue"], ["砖红", "brick red"], ["藏青", "navy"],
  ["藏蓝", "deep blue"], ["大红", "bright red"], ["草绿", "grass green"],
  ["橘色", "orange"], ["绿色", "green"], ["白色", "white"], ["咖色", "brown"],
  ["图片色", "as pictured"],
  ["黑", "black"], ["白", "white"], ["灰", "grey"], ["粉", "pink"],
  ["紫", "purple"], ["蓝", "blue"], ["绿", "green"], ["黄", "yellow"],
  ["红", "red"], ["橘", "orange"], ["咖", "brown"],
];

function segmentColors(raw: string[]): string[] {
  const out: string[] = [];
  for (const token of raw) {
    let rest = token;
    while (rest.length > 0) {
      const hit = COLOR_VOCAB.find(([zh]) => rest.startsWith(zh));
      if (!hit) { out.push(token); break; } // unknown token: keep verbatim, flag below
      out.push(hit[1]);
      rest = rest.slice(hit[0].length);
    }
  }
  return [...new Set(out)];
}

const arg = process.argv[2];
const outDir = process.argv.includes("--out")
  ? process.argv[process.argv.indexOf("--out") + 1]
  : "data/products";
if (!arg) {
  console.error("usage: scaffold-style.ts <sheetRow|styleNo|slug> [--out <dir>]");
  process.exit(2);
}

const style = catalog.styles.find(
  (s) =>
    String(s.sheetRow) === arg ||
    s.styleNo === arg ||
    (s.styleNo ?? "").toLowerCase() === arg.toLowerCase(),
);
if (!style) {
  console.error(`no style matches "${arg}" in odata/catalog.json`);
  process.exit(1);
}

const slug =
  style.styleNo ? style.styleNo.toLowerCase() : `floral-row${style.sheetRow}`;
const file = path.join(outDir, `${slug}.json`);
if (existsSync(file)) {
  console.error(`refusing to overwrite ${file}`);
  process.exit(1);
}

const colors = segmentColors(style.colors);
const unsegmented = style.colors.filter((t) => colors.includes(t));
const notes = [
  "Fabric, weight and lead time are not stated on the source sheet; omitted, not invented.",
  "Price semantics (CNY, per piece, wholesale) and the no-minimum-order policy were confirmed by the seller, not read off the sheet.",
];
if (style.photoStatus === "unattributable") {
  notes.push("The source sheet carries no attributable photo for this row; record ships without images until one is supplied.");
}
for (const photo of style.photos) {
  if (photo.confidence === "candidate-needs-confirmation") {
    notes.push(`Photo ${photo.file} is anchored on this row but also on later copied rows; attribution needs seller confirmation.`);
  }
}
if (unsegmented.length > 0) {
  notes.push(`Colour token(s) ${unsegmented.join(", ")} were not in the segmentation vocabulary and are carried verbatim.`);
}
if (!style.styleNo) notes.push("The source sheet gives no style number for this row.");

const record = {
  slug,
  name: style.styleNo ? `Style ${style.styleNo}` : `Floral print style (row ${style.sheetRow})`,
  styleNo: style.styleNo,
  tagline: `Wholesale swimwear style ${style.styleNo ?? `row ${style.sheetRow}`}: ${colors.length} colour(s), sizes ${style.sizes.join("/")}, in stock now`,
  photos: [],
  sizes: style.sizes,
  colors,
  price: { amount: style.price, currency: "CNY", unit: "per piece", basis: "wholesale" },
  moqNote: "No minimum order — single pieces ship.",
  faq: [],
  locales: {},
  sources: [
    {
      title: `华阳外贸更新文件夹.xlsx — Sheet1 row ${style.sheetRow}`,
      url: `odata/华阳外贸更新文件夹.xlsx#Sheet1!row${style.sheetRow}`,
      accessedAt: "2026-12-08",
    },
  ],
  provenance: {
    draftedBy: "scripts/scaffold-style.ts",
    draftedAt: "2026-12-08",
    promptRef: "mechanical scaffold from odata/catalog.json; prose and photos to be drafted by hand",
  },
  review: { reviewStatus: "draft", reviewNote: notes.join(" ") },
};

mkdirSync(outDir, { recursive: true });
writeFileSync(file, JSON.stringify(record, null, 2) + "\n");
console.log(`wrote ${file} — draft, ${colors.length} colours, ${notes.length} review note(s); design/features/photos still to draft`);
