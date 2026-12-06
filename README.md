# Toolproof — an AI customer-acquisition engine

A programmatic SEO site whose pages are generated from a structured product
database, and whose **quality gate makes it structurally impossible to publish a
page nobody checked.**

Built for Claude Code + GitHub + Vercel.

---

## Why the gate is the product

Google's [scaled content abuse
policy](https://developers.google.com/search/docs/essentials/spam-policies) is
**technology-neutral**. It does not care that a page was written by a model. It
asks whether the page exists to serve a searcher or to capture a query. Enforcement
in 2026 has been [algorithmic and
silent](https://bulkbase.ai/seo/scaled-content-abuse-googles-policy-enforcement-how-to-stay-compliant-in-2026)
— no Search Console notification, no manual action to appeal. Traffic just stops.

That means a site that batch-generates pages has exactly one durable defence: a
mechanical check that every page carries real, differentiated value, and a human
decision on every page that ships. Both are built into the build, not into
guidelines someone has to remember.

```
draft record ──▶ human preview ──▶ human approve ──▶ quality gate ──▶ build ──▶ sitemap
   (Claude)       (reads the         (named,          (thinness,
                   actual page)      timestamped)      duplicates,
                                                       template
                                                       dominance)
```

Nothing reaches the sitemap without clearing all four.

---

## What is here

| | |
|---|---|
| `data/` | **The database.** Typed JSON, version-controlled. `git diff` is the review UI. |
| `src/lib/schema.ts` | Zod schemas — the contract every record must satisfy. |
| `src/lib/store.ts` | The only module that knows records live on disk. Swap it for Postgres and nothing else changes. |
| `src/lib/compose.ts` | Route → page text, tables and fact list. **Used by both the pages and the gate.** |
| `src/lib/quality/` | The gate: review attribution, thinness, near-duplicates, template dominance, placeholders. |
| `src/lib/catalog.ts` | Cross-record integrity — broken references fail the build. |
| `src/app/` | Next.js 16 routes, sitemap, robots, lead capture. |
| `scripts/` | Review, generate-plan, validate, and the build gate. |

---

## Quickstart

```bash
pnpm install
pnpm test          # 73 tests over the gate logic
pnpm verify        # the quality gate
pnpm dev           # local site
```

### The build fails until you approve something — on purpose

A fresh clone has three product records and one category, all at
`reviewStatus: "draft"`. Nothing is approved, so the catalog contributes no
pages, so the home page and tools index have nothing to render, so they fail the
thinness check, so `pnpm build` exits non-zero:

```
Records: 3 products, 2 publishable routes
  ○ 3 product record(s) are not approved and contribute no pages
Pages: 2 total, 0 passed, 2 failed
  ✗ / [home]
  ✗ /tools [tools-index]
Quality gate: FAIL — these pages must not be published
```

That is the system enforcing the manual-confirmation requirement rather than a
bug. An empty site should not deploy. Read the records, approve them, and the
build goes green:

```bash
node scripts/review.ts preview data/products/claude-code.json   # read the pages first
node scripts/review.ts approve data/products/claude-code.json --by you@company.com
```

To browse drafts in the browser before approving:

```bash
TOOLPROOF_PREVIEW_DRAFTS=1 pnpm dev
```

The flag is ignored when `NODE_ENV=production`, so it cannot leak drafts into a
real build or a Vercel deployment.

**Claude Code will not approve records for you.** It is instructed not to in
`CLAUDE.md`, and the approval command refuses to run without a reviewer
identity. An agent approving its own output is indistinguishable from no review
at all, which is the exact failure the gate exists to prevent.

---

## The workflow

### Or use the console

```bash
pnpm admin          # → http://127.0.0.1:4173
```

The same workflow as a local web page: the pending queue, the numbers each
record will publish beside their sources, the researcher's own list of what they
could not verify, every page a record renders in both languages, and approve /
reject buttons.

It is **not** a route in the app and cannot be deployed. Approval is the one
guarantee the whole system rests on; if the console shipped to Vercel, anyone
who found it could approve content. So it lives in `scripts/`, binds to loopback
only, refuses to start under `NODE_ENV=production`, and requires a per-run token.
Approvals shell out to `scripts/review.ts`, so the UI and the CLI enforce
identical rules rather than two copies that drift.

The commands below remain the canonical description of what the console does.

### 1. Find out what is worth generating

```bash
node scripts/generate.ts missing
```

Ranks the gaps by page yield: missing head-to-heads, integrations recorded but
too thin to page, products with no use-case coverage, thin FAQs.

### 2. Generate the prompt, then generate the record

```bash
node scripts/generate.ts prompt comparison claude-code-vs-cursor
```

Paste that into Claude Code. It carries the rules the draft must satisfy —
primary sources only, `null` instead of a guess, `reviewStatus: "draft"`, and a
`reviewNote` listing everything it could not verify.

Nothing calls a model API from a script. Generation happens in Claude Code,
where you read the diff. That is deliberate.

### 3. Validate

```bash
node scripts/check-record.ts data/comparisons/claude-code-vs-cursor.json
```

### 4. Review — read the page, not the JSON

```bash
node scripts/review.ts preview data/comparisons/claude-code-vs-cursor.json
```

Prints every page the record feeds, as it will render, with the word count,
distinct-fact count and pass/fail verdict beside it. Then tells you whether
approving it would break a *different* page (usually by making a sibling look
duplicated).

### 5. Approve

```bash
node scripts/review.ts approve data/comparisons/claude-code-vs-cursor.json --by you@company.com
```

Writes the approval, then runs the whole-site gate. If the gate fails it tells
you the exact rollback command. Commit the approval — the decision belongs in
git history.

An approval with no reviewer identity is refused. An unattributed approval is
indistinguishable from a generator approving its own output.

---

## How this reaches hundreds of pages

Pages scale with catalog dimensions, not with effort per page. From
`node scripts/catalog-plan.ts`:

| products | hubs+pricing+alts | integrations | comparisons¹ | use | questions | **total** |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 9 | 24 | 3 | 6 | 12 | **~58** |
| 10 | 30 | 80 | 45 | 20 | 40 | **~220** |
| 25 | 75 | 200 | 300 | 50 | 100 | **~730** |
| 50 | 150 | 400 | 1225 | 100 | 200 | **~2,080** |

¹ Every-pair ceiling. **Do not build to it.** A head-to-head nobody searches is a
thin page and the gate will reject it. Write the pairs with real query volume.

The comparisons term dominates because pairs grow as n². That is the whole
argument for a wider catalog: 3 products cannot honestly support several hundred
pages, and trying to make them will produce exactly the doorway pages the gate
blocks.

**The cheapest lever is not more products.** `generate.ts missing` reports
integration entries that are recorded but lack setup steps. Adding three concrete
steps and some real caveats turns each into an indexed page with genuine
long-tail intent, from research you have already done.

---

## Two languages, one composition path

English at the root path, Chinese under `/zh/`, on one domain so they share
authority. `hreflang` is emitted in both directions from the page metadata and
the sitemap, and each locale has its own root layout so `<html lang>` is correct.

The design constraint that matters: **facts are never translated.** A record's
`locales.zh` block has no numeric fields at all — no prices, no limits, no URLs.
There is nowhere to put a second copy of a number, so the Chinese page cannot
quote a different price from the English one. For a site whose entire claim is
that its numbers are checked, two copies of a price is not a translation
problem, it is the failure mode that ends the site.

Composers never branch on language. They are handed a record whose prose is
already translated plus a `Copy` bundle of already-translated headings and
sentence templates, so one code path serves both locales instead of two that
drift.

**An incomplete translation produces no page, not a half-translated one.** A
record joins the Chinese catalog only when every translatable string is covered;
until then its `/zh/` routes do not exist. `node scripts/check-record.ts <path>`
prints the exact remaining list, which doubles as the work order.

And because a page can be long, fact-rich and still half-English, the gate also
measures language: a `zh` page below 60% CJK content tokens fails the build, as
does an `en` page that is mostly Chinese. See `src/lib/quality/locale.ts`.

CJK also needed a fix to the similarity metrics themselves. Splitting on
non-alphanumerics turns a whole Chinese clause into one token, which made
near-duplicate detection read 0 for everything — a gate that passes silently
rather than one that fails loudly. `src/lib/quality/cjk.ts` now segments with
ICU, and deliberately keeps negation (`不`, `没有`) as content: `支持` and
`不支持` are opposite facts one character apart.

---

## Collecting leads

The form appears inline on the three archetypes where a reader is close to a
decision — product review, pricing, head-to-head — and as a linked CTA block
everywhere else. Showing a full form on index and category pages trains readers
to scroll past it, and showing a button that links to a form already on the page
wastes a click.

Submission goes to `/api/lead`, which drives two independent channels:

- **Notification** — `LEAD_WEBHOOK_URL` + `LEAD_WEBHOOK_FORMAT` (`json`,
  `feishu`, `dingtalk`, `slack`). Chat robots silently drop an envelope they do
  not recognise, so the format is explicit rather than discovered by watching
  leads fail to arrive.
- **Persistence** — `LEAD_STORE`, either `feishu-bitable` or `postgres`
  (`scripts/schema.sql` creates the table, with `status`/`note`/`handled_by`
  columns so it stays usable as a working list).

A chat message is not a record and a table is not a notification, so both run
and a failure in one does not cancel the other. Every lead carries `locale` and
`source`, which together tell you which page in which language produced it — the
first thing you want when deciding what to write next.

**In production an unconfigured or misconfigured endpoint returns 503, not
200.** A form that reports success while dropping every lead is discovered
months late, as an absence of leads rather than as an error. See
`docs/RUNBOOK.md` for setup.

---

## Deployment

### GitHub

```bash
git init && git add -A && git commit -m "Initial commit"
git branch -M main
git remote add origin git@github.com:<you>/<repo>.git
git push -u origin main
```

`.github/workflows/ci.yml` runs types, tests, the gate, and a build on every push
and PR, and prints the review board.

### Vercel

Import the repository. Vercel detects Next.js and uses `pnpm build` from
`vercel.json`, which runs the gate before `next build` — so an unreviewed page
cannot deploy even if CI is skipped or a branch rule is misconfigured.

Then set two environment variables (Settings → Environment Variables):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_DOMAIN` | Canonical origin. Drives sitemap, robots, every canonical tag, all JSON-LD. |
| `LEAD_WEBHOOK_URL` | Where captured leads are POSTed as JSON — Slack, Feishu, DingTalk, Zapier, a CRM endpoint. |

**Until `NEXT_PUBLIC_SITE_DOMAIN` is set, `robots.txt` disallows everything and
`sitemap.xml` is empty.** That is intentional. Shipping a sitemap that points at
a reserved placeholder host submits URLs to Search Console under a domain nobody
controls.

### Search Console

Once the domain is set and deployed: verify the property, submit
`/sitemap.xml`, and watch coverage. Set up an alert on the leads webhook so a
form submission reaches you.

---

## Making it yours

Three things to change, all of them data:

1. **`data/site.config.json`** — name, domain, tagline, description, the CTA,
   and the quality floors.
2. **`data/products/*.json`** — replace the seed records with your own products.
   The seed set (Claude Code, Cursor, GitHub Copilot) is there to prove the
   engine, not because it is your catalog.
3. **`src/app/methodology/page.tsx`** — the review process is described in prose
   there. If your process differs, say so. This page is the site's trust signal;
   it should not describe a process you do not run.

The engine itself does not change when the products change.

---

## Design decisions worth knowing

**Why JSON in Git rather than a database.** The catalog is hundreds of records,
read-only at request time. Git gives you the thing a database would not: every
content change is a reviewable diff with an author and a timestamp, which is
exactly the artifact the review process needs. `store.ts` is the single seam if
that ever stops being true.

**Why the gate and the pages share `composePage`.** If the gate measured text
assembled by its own logic while the browser rendered text assembled by the
route's, the two would drift and the gate would certify a page nobody sees. One
composer, two consumers.

**Why similarity uses a stopword-filtered word set, not n-grams.** n-gram
shingling looks right and is wrong here. A 32-word template with a brand name in
four places, brand swapped, scores **0.27** on 5-gram Jaccard — functionally
identical pages reading as barely related, walking straight through the gate.
The same pair scores **0.88** on a stopword-filtered word set, and two pages that
genuinely diverge score 0.03. Long shingles punish exactly the small mechanical
edits that characterise template spam. See `src/lib/quality/similarity.ts`.

**Why `Review`, not `AggregateRating`, in the JSON-LD.** We publish one
editorial score per product. Marking that up as an aggregate rating with a count
of one is review-snippet abuse and draws manual actions. An editorial review
attributed to the site is honest markup and still eligible for stars.

**Known limitation: CJK.** `normalizeTokens` splits on non-alphanumerics, so
Chinese or Japanese prose arrives as one token per run of characters and the
similarity ratios are meaningless. Adding Chinese content needs a segmenter
plugged in there first.

---

## Not handled yet

- **No rate limiting or CAPTCHA on `/api/lead`.** Put a WAF rule or Upstash
  Ratelimit in front of it before driving traffic.
- **No search-volume data.** `generate.ts missing` ranks gaps by page yield, not
  by query volume. Wiring in a keyword API would make it rank by demand, which
  is the better ordering.
- **No image/OG generation.** Pages ship text-only Open Graph. `next/og` would
  add generated cards.
- **No analytics.** Nothing is instrumented, so there is no feedback loop
  telling you which pages convert.
