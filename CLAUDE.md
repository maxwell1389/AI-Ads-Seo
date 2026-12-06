# CLAUDE.md

Instructions for Claude Code when working in this repository.

## What this is

A programmatic SEO engine that turns structured product data into indexed pages.
It is not a blog and not a CMS. The site's entire value proposition is that its
numbers are checked and a named human approved every page, so the rules below
protect that proposition. Breaking them silently is worse than not shipping.

## The rules that matter most

**Never invent a number.** If a price, limit, model name, or date cannot be
verified from a source you actually fetched, use `null` for nullable fields or
omit the field. Record what you could not verify in `review.reviewNote`. One
invented figure discredits every checked one, and the site has no other asset.

**Never set `reviewStatus` to `"approved"`.** Only a human does that, via
`node scripts/review.ts approve <path> --by <identity>`. Write `"draft"`. An
approval you grant yourself is indistinguishable from no approval, and the gate
is designed to treat it that way.

**Never bypass the quality gate.** `pnpm build` runs it before `next build`.
There is a `build:next-only` script for debugging only — do not use it to ship,
do not wire it into CI, and do not suggest it as a fix for a failing gate. Fix
the content.

**Do not lower a quality threshold to make a page pass.** The floors in
`data/site.config.json` exist to stop thin and duplicated pages shipping. If a
page fails, the page is wrong. The one legitimate exception: an archetype whose
floor is genuinely mis-specified for a reason you can write down. That goes in
`quality.overrides` with a `rationale` string, never in a lowered global number.

There is currently exactly one override, and it is worth understanding before
adding another. `alternatives` has `maxTemplateRatio: 0.88` instead of 0.85
because with three mutually-competing products, every alternatives page
describes the same three products — the shared vocabulary is a property of the
catalog's connectivity, not of templating. Chinese scores higher again because
ICU segments one concept into more tokens than English does. The rationale in
the config says to recalibrate toward 0.85 once a category passes roughly ten
products. If you are tempted to add an override, first check whether the real
problem is a catalog too small to support that page type.

`comparison` sits at roughly 84–85% against the unmodified 0.85 limit, for the
same connectivity reason: every pair among three products shares two of the
three products' data. It was over the limit until the side-by-side spec table
was narrowed to rows where the two products actually differ — which is both the
better page and the more distinct one. **It is now passing by a tenth of a
point.** Adding a fourth product, or any edit that increases shared wording,
will tip it over. When that happens, try the content fix first (what else on
that page is repeated from another page verbatim?) and treat an override as the
second resort, not the first.

**WebFetch may be network-blocked here.** If it is, use `curl` and parse the
HTML. Do not substitute a guess because fetching failed.

## Commands

```bash
pnpm test                                  # vitest, the quality gate logic
pnpm typecheck                             # tsc --noEmit
pnpm verify                                # the quality gate (blocks build)
pnpm verify -- --all                       # with per-page word/fact counts
pnpm build                                 # gate, then next build
pnpm dev                                   # local dev server

node scripts/review.ts                     # what is pending human review
node scripts/review.ts preview <path>      # read the pages a record produces
node scripts/review.ts approve <path> --by you@example.com
node scripts/check-record.ts <path>        # validate one record against schema
node scripts/generate.ts missing           # what is worth generating next
node scripts/generate.ts prompt <kind> <target>
node scripts/catalog-plan.ts               # page-count arithmetic
```

To read drafts locally before approving them:

```bash
TOOLPROOF_PREVIEW_DRAFTS=1 pnpm dev
```

That flag is ignored when `NODE_ENV=production`, so it cannot leak drafts into a
real build.

## Architecture in one paragraph

`data/*.json` is the database — typed by `src/lib/schema.ts` (Zod), read by
`src/lib/store.ts`, the only module that knows records live on the filesystem.
`src/lib/compose.ts` turns a `Route` into a `ComposedPage`: the exact text,
tables and fact list a page renders. **Both the React routes and the quality
gate call `composePage`**, so the gate certifies what actually ships rather than
a parallel approximation of it. `src/lib/quality/` holds the gate.
`publishableRoutes()` in the store is the single list that the routes'
`generateStaticParams`, the sitemap, and the gate all derive from.

When adding a page type: extend `Archetype` and `publishableRoutes()` in the
store, add a composer in `compose.ts`, add the route file, and add the archetype
to `CHANGE_FREQUENCY` in `app/sitemap.ts`. TypeScript will find the last one.

## Editing content

Prose in `data/` is **plain text with blank lines between paragraphs**, not
markdown. What the reviewer reads in the JSON is what ships.

After editing any record:

1. `node scripts/check-record.ts <path>` — schema valid
2. `node scripts/review.ts preview <path>` — read the pages, check the verdict
3. If the record was approved and you changed anything substantive, set it back
   to `"draft"`. The previous approval covered the previous content.

## Tests

`src/lib/quality/` and `src/lib/catalog.ts` are test-first: the gate is the part
of the system where a bug costs a Google penalty that arrives silently, with no
Search Console notification. Change gate behaviour by changing its test first.

Test fixtures for similarity must use real words, not `a b c` — single letters
collide with the stopword list and the test will assert something other than
what you think.

## Localisation

Two locales: English at the root path, Chinese under `/zh/`. Both are served by
one composition path — composers never branch on language, they are handed a
record whose prose is already translated and a `Copy` bundle of already-
translated headings and sentence templates.

The rules that keep this honest:

**Never put a reader-visible literal in `compose.ts`.** All prose comes from
`src/lib/content-copy.ts` (`COPY.en` / `COPY.zh`) or from a record's
`locales.zh` block. `Copy` is inferred from the English object and the Chinese
one is typed against it, so a missing key is a compile error.

**Facts are never translated.** The `locales.zh` blocks contain no numeric
fields at all — no prices, no limits, no URLs. That is structural, not
disciplinary: there is nowhere to put a second copy of a number, so the two
languages cannot quote different prices.

**An incomplete translation produces no page.** `localizedProducts(locale)`
returns only records that are fully translated, so a half-done catalog omits
routes rather than rendering English inside a page tagged `zh`. Check what is
still missing with `node scripts/check-record.ts <path>`, which prints the exact
list of untranslated strings.

**The locale-consistency gate enforces all of the above.** A `zh` page whose
content tokens are less than 60% CJK fails the build, which catches English
connective sentences that slipped past the translation. Symmetrically, an `en`
page that is mostly Chinese fails too — that means the locale tag is wrong.

Near-duplicate and template-dominance checks are scoped by locale as well as
archetype: an English page and its Chinese counterpart share a template by
design and must not be compared with each other.

## Known traps

- **CJK tokenisation depends on ICU.** `Intl.Segmenter` segments Chinese into
  words; without it, a whole clause becomes one token and every similarity
  metric reads zero. Node ships ICU, so this works, but it means the quality
  gate's numbers are only meaningful on a runtime with full ICU.
- **`process.cwd()` is the data root.** Scripts must be run from the repo root.
- **Do not import `store.ts`, `compose.ts`, or `seo/metadata.ts` into a client
  component.** They read the filesystem. `seo/text.ts`, `slug.ts`, `i18n.ts` and
  `content-copy.ts` are safe — they are pure data.
- **Canonical comparison slugs are alphabetical.** `/compare/a-vs-b` only; the
  catalog validator rejects the reverse spelling because it would split one
  query's authority across two pages.
- **There are two root layouts**, `app/(en)/layout.tsx` and `app/zh/layout.tsx`,
  each rendering its own `<html lang>`. There is deliberately no `app/layout.tsx`
  — adding one breaks both. Language switching is therefore a full navigation.
