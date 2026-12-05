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
floor is genuinely mis-specified (a navigation page held to a content page's
word count). That goes in `quality.overrides` with a written rationale, not in a
lowered global number.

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

## Known traps

- **CJK content will not work with the similarity gate yet.** `normalizeTokens`
  in `src/lib/quality/similarity.ts` splits on non-alphanumerics, so Chinese or
  Japanese prose arrives as one token per run of characters. It needs a segmenter
  before those ratios mean anything. See the module docstring.
- **`process.cwd()` is the data root.** Scripts must be run from the repo root.
- **Do not import `store.ts`, `compose.ts`, or `seo/metadata.ts` into a client
  component.** They read the filesystem. `seo/text.ts` and `slug.ts` are safe.
- **Canonical comparison slugs are alphabetical.** `/compare/a-vs-b` only; the
  catalog validator rejects the reverse spelling because it would split one
  query's authority across two pages.
