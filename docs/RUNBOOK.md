# Runbook

Operational procedures. For what the system is and why it is built this way, see
the README. For the rules that govern edits, see CLAUDE.md.

---

## Add a product

```bash
node scripts/generate.ts missing                              # see what else is waiting
node scripts/generate.ts prompt product <slug> > /tmp/p.md      # emit the brief
```

Paste `/tmp/p.md` into Claude Code. It will research and write
`data/products/<slug>.json` as a draft. Then:

```bash
node scripts/check-record.ts data/products/<slug>.json        # schema
node scripts/review.ts preview data/products/<slug>.json      # read the pages
node scripts/review.ts approve data/products/<slug>.json --by you@company.com
git add data/ && git commit -m "Add <slug>"
```

A new product adds four page types on its own (hub, pricing, alternatives, and
its share of the category and index pages). It also creates a comparison gap
against every existing product in the same category — `generate.ts missing` will
list them.

**Also update the existing products' `alternatives` arrays** to include the new
slug. A one-sided alternatives edge produces a warning, and the two pages will
contradict each other in front of a reader.

---

## Add a comparison

```bash
node scripts/generate.ts prompt comparison <a>-vs-<b>
```

The slug must be canonical: the two product slugs in **alphabetical order**,
joined by `-vs-`. The catalog validator rejects the reverse spelling, because
`/compare/a-vs-b` and `/compare/b-vs-a` would split one query's authority across
two pages and rank neither.

Do not write comparisons for pairs nobody searches. The every-pair count in
`catalog-plan.ts` is a ceiling, not a target.

---

## Add setup detail to unlock integration pages

An integration entry in a product record only becomes its own page when it has
at least three `setup` steps. Entries without them still appear in the hub page's
spec table — they just do not get a URL.

```bash
node scripts/generate.ts missing                  # lists thin integrations per product
node scripts/generate.ts prompt integration-setup <product-slug>
```

This is the cheapest page yield in the system: the integration is already
researched, only the steps and caveats are missing.

**If you enrich an already-approved record, set it back to `"draft"`.** The
previous approval covered the previous content, not yours.

---

## Translate a record into Chinese

Chinese pages live under `/zh/` and are produced by the same composers as the
English ones — only the data handed to them differs. You add a `locales.zh`
block to an existing record; you never create a second record.

```bash
node scripts/check-record.ts data/products/<slug>.json
```

With no `zh` block it prints `no zh locale block on this record`. Once you start
translating, it prints every remaining gap by name:

```
○ zh: 14 string(s) still untranslated — no zh pages yet
    · spec label: Context window
    · plan includes (Pro): Unlimited completions
    · feature: Subagents
    · faq: 3 translated, 8 in English
```

That list is the work order. When it reports `✓ zh: translation complete`, the
`/zh/` routes for that record start existing on the next build.

Two rules that are easy to get wrong:

- **Put no numbers in the `zh` block.** It has no numeric fields by design. If a
  Chinese sentence needs a price, phrase it so the price comes from the data, or
  leave it out. A second copy of a number is how the two languages start
  disagreeing.
- **Keep proper nouns in Latin script.** Product names, model names, version
  numbers and units stay as they are. Where the coverage checker demands a term
  that genuinely should not be translated (an integration kind of `IDE`), map it
  to itself — an explicit identity mapping is correct, a skipped one is not.

Translating a record that is already `approved` invalidates that approval for
the new content. Set it back to `draft` and have it re-read.

### If a Chinese page fails the locale check

```
only 41% of content tokens are Chinese (minimum 60%) — untranslated English
text remains on a zh page
```

Some generated sentence was not routed through `content-copy.ts`. Grep
`src/lib/compose.ts` for literal English text — there should be none outside
fact labels (which are never rendered) and the `Copy` keys.

---

## The gate failed. Now what

Read the output in order. Each section has a different cause.

### `Catalog integrity: N error(s)`

A reference points at something that does not exist, or a comparison slug is not
canonical. Fix the data. Do not delete the reference to silence the error unless
the reference was genuinely wrong.

### `Unfinished content: N placeholder marker(s)`

A record contains `TODO`, `TBD`, `FIXME`, `PLACEHOLDER`, or `example.com`. The
report names the exact field. Either fill it in or set the field to `null`.

`example.com` in a `sources[].url` means the citation is made up. Delete the
source, and delete any claim that rested on it.

### `N words of body copy is too thin`

The page does not have enough to say. Three causes, in order of likelihood:

1. **The underlying record is thin.** Add real content — more specs, more
   features, more substantive integration notes, more FAQ answers. This is
   usually the answer.
2. **The archetype is mis-specified.** A navigation page held to a content
   page's floor. Fix with a `quality.overrides` entry in `site.config.json` and a
   comment saying why. Do not lower the global number.
3. **The page really should not exist.** If there is nothing to say, delete the
   route, not the check.

### `Near-duplicate pairs`

Two pages of the same type are the same page with a noun swapped. The report
gives the similarity. Fix by making one of them say something the other does not
— different criteria, different data, a different conclusion. If you cannot, one
of them should not exist.

### `archetype "X" is template-dominated`

Most pages of one type share most of their wording. This is the failure mode
that pairwise comparison can miss when you have forty pages that each differ
from their neighbour slightly but are all the same mould. Rewrite the outliers,
or reduce how many pages of that type you publish.

---

## Leads

Two independent channels. Either alone is a partial answer, so both are
attempted and a failure in one does not cancel the other.

| Channel | Env | What it is for |
|---|---|---|
| Notification | `LEAD_WEBHOOK_URL`, `LEAD_WEBHOOK_FORMAT` | Tells you a lead arrived, right now |
| Persistence | `LEAD_STORE` + backend vars | The list you work through six weeks later |

A chat message is not a record: you cannot filter it, deduplicate it, or mark
rows handled. A table is not a notification: you will not notice a lead for
days. Set both.

### Feishu Bitable (recommended for a China-based operator)

The data lands somewhere readable without a VPN, inside a tool already open,
with no infrastructure to provision.

1. Feishu → create a **custom app** (自建应用), grant it the `bitable:app`
   scope, publish a version.
2. Create a Bitable base, then a table with **exactly** these column headers:
   `邮箱` `语言` `来源页面` `团队规模` `需求` `收到时间`
3. Add the app as a collaborator on the base (可编辑).
4. Set the four variables. `APP_TOKEN` is the `bascn…` id in the base URL;
   `TABLE_ID` is the `tbl…` id in the table URL.

```
LEAD_STORE=feishu-bitable
LEAD_FEISHU_APP_ID=cli_...
LEAD_FEISHU_APP_SECRET=...
LEAD_FEISHU_APP_TOKEN=bascn...
LEAD_FEISHU_TABLE_ID=tbl...
```

### Postgres

```bash
psql "$DATABASE_URL" -f scripts/schema.sql
```

```
LEAD_STORE=postgres
DATABASE_URL=postgres://...
DATABASE_SSL=require      # require | no-verify | disable
```

The schema adds `status`, `note`, `handled_at` and `handled_by`, so the table
stays the single source of truth until you outgrow it. `status` is constrained
to `new | contacted | qualified | won | lost | spam`. Useful queries are at the
foot of `scripts/schema.sql`.

### Chat notification formats

`LEAD_WEBHOOK_FORMAT` must match the destination. Chat robots **silently drop**
a body whose envelope they do not recognise, so a wrong value looks configured
while delivering nothing.

| Value | Destination |
|---|---|
| `json` (default) | Zapier, Make, n8n, a CRM ingest URL, your own function |
| `feishu` | Feishu custom robot |
| `dingtalk` | DingTalk custom robot |
| `slack` | Slack incoming webhook |

Feishu and DingTalk robots with **signature verification** enabled are not
supported. Use a keyword-triggered robot — put a keyword such as `线索` in the
robot's settings, which the message already contains — or terminate the
signature upstream.

### Testing without deploying

```bash
curl -X POST http://localhost:3000/api/lead -H 'Content-Type: application/json' \
  -d '{"email":"you@company.com","context":"test","teamSize":"2-10","locale":"zh","source":"/zh/contact"}'
```

`{"ok":true,"stored":true,"notified":true}` means both channels took it. A
`false` in either field is echoed back rather than hidden, and the reason is in
the server log along with the full lead, so a failed write can be re-inserted by
hand.

### In production, a misconfigured endpoint returns 503

Not 200. A form that says "thanks, that is in" while dropping every lead is
discovered months later as an absence of leads rather than as an error, so the
first test submission fails loudly instead. Locally the check is skipped, where
nothing is being lost and requiring credentials would make the form untestable.

### Still missing

No rate limiting and no CAPTCHA. Before driving real traffic, put a Vercel WAF
rule or Upstash Ratelimit in front of `/api/lead` — the form is public and
scriptable, and `LEAD_WEBHOOK_URL` gives an attacker a way to fill your chat
channel.

---

## Deploy

```bash
git push origin main
```

Vercel builds automatically. `pnpm build` runs the gate first, so a failing gate
fails the deployment.

Check the deploy log for:

- `Quality gate: PASS`
- The route count under `○ Generating static pages`
- No warning about the placeholder domain

### First deploy checklist

1. `NEXT_PUBLIC_SITE_DOMAIN` is set to the real origin. Without it, `robots.txt`
   blocks all crawling and `sitemap.xml` is empty — correct behaviour, but the
   site cannot rank.
2. `LEAD_WEBHOOK_URL` is set. Without it, leads go to the deploy log and the
   form still reports success, so you will not notice it is broken.
3. Submit `/sitemap.xml` in Search Console.
4. Request indexing for the three or four pages you most want ranked, rather
   than the whole sitemap. Let the rest be discovered.

---

## Traffic dropped and nothing changed

Assume a core update first, not a bug. Google's enforcement of scaled content
abuse is algorithmic: there is no Search Console message, no manual action,
nothing to appeal. Check in this order:

1. **Search Console → Manual actions.** If there is one, it will say so, and it
   will name the policy. This is the only case with a formal recovery path.
2. **Coverage.** Are the pages still indexed? If yes but unranked, it is a
   quality assessment, not an indexing problem.
3. **Which archetypes fell.** If one page type lost everything and the others
   held, that type was too thin or too templated. `pnpm verify -- --all` shows
   per-page word and fact counts — look for the cluster at the bottom.
4. **Whether a competitor simply got better.** Compare a sample query manually.

Recovery is the same as prevention: raise the floor for the affected archetype,
cut the pages that cannot clear it, and let the site get smaller. A site with
forty pages that each answer a real question outranks one with four hundred that
mostly restate each other, and it survives the next update.

**Do not respond by generating more pages.** That is the move that caused it.

---

## Routine maintenance

| Cadence | Task |
|---|---|
| Weekly | `node scripts/review.ts` — clear the pending queue. |
| Monthly | Re-check pricing on the highest-traffic product pages. Vendors change tiers without announcing it, and a stale price is worse than no price. |
| Monthly | `node scripts/generate.ts missing` — pick the top gap and fill it. |
| Quarterly | Read the `reviewNote` on every approved record. The things flagged as unverified are the things most likely to be wrong. |

Every page renders the date it was last human-checked. That date is a promise;
if it gets old, the promise starts costing trust rather than earning it.
