/**
 * Page composition — the single source of truth for what a page says.
 *
 * Both the React routes and the quality gate call `composePage`. That is the
 * whole point of this file existing. If the gate measured text assembled by its
 * own logic while the browser rendered text assembled by the route's, the two
 * would drift, and the gate would be certifying a page nobody ever sees.
 *
 * Every `Section` carries the facts it renders. `bodyText` and `facts` are then
 * derived from the sections, never authored separately, so a fact cannot be
 * claimed without being on the page.
 *
 * Locale handling: composers never branch on language. They are handed a
 * record whose prose is already localised (see `translate.ts`) and a `Copy`
 * bundle of already-localised headings and sentence templates. That is what
 * lets one composition path serve both languages instead of two that diverge,
 * and it is why the locale-consistency gate can hold: there is no place left
 * for a stray English literal to hide.
 *
 * Prose in the data layer is plain text with blank lines between paragraphs —
 * not markdown. What the reviewer reads in the JSON is what ships.
 */

import { COPY, headers, type Copy } from "./content-copy.ts";
import { DEFAULT_LOCALE, messagesFor, type Locale } from "./i18n.ts";
import type { Category, Comparison, Product, Question, Source, UseCase } from "./schema.ts";
import { slugify } from "./slug.ts";
import {
  allComparisons,
  integrationPage as getIntegrationPage,
  localizedCategories,
  localizedCategory,
  localizedComparison,
  localizedComparisons,
  localizedProduct,
  localizedProducts,
  localizedProductsInCategory,
  localizedQuestion,
  localizedQuestions,
  localizedUseCase,
  localizedUseCases,
  publishableRoutes,
  siteConfig,
  type Archetype,
  type Route,
} from "./store.ts";

export interface Table {
  caption?: string;
  head: string[];
  rows: string[][];
}

export interface Section {
  heading: string;
  paragraphs: string[];
  facts: string[];
  table?: Table;
  /** Rendered as a bulleted list rather than paragraphs. */
  bullets?: string[];
}

export interface Breadcrumb {
  name: string;
  path: string;
}

export interface RelatedLink {
  label: string;
  path: string;
  note?: string;
}

export interface ComposedPage {
  route: Route;
  locale: Locale;
  title: string;
  metaDescription: string;
  h1: string;
  lede: string;
  sections: Section[];
  breadcrumbs: Breadcrumb[];
  related: RelatedLink[];
  sources: Source[];
  /** Everything a reader sees on this page, excluding shared site chrome. */
  bodyText: string;
  /** Every distinct fact rendered above. */
  facts: string[];
  /** Last substantive change, from the record's review timestamp. */
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

export function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s*\n\s*/g, " ").trim())
    .filter((block) => block.length > 0);
}

export function money(value: number | null, currency: string): string {
  if (value === null) return "";
  const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return currency === "USD" ? `$${amount}` : `${amount} ${currency}`;
}

function perMonth(value: number | null, currency: string, copy: Copy): string {
  if (value === null) return copy.s.notDisclosed;
  return copy.s.perMonth(money(value, currency));
}

/** Cheapest disclosed monthly price, or null when the vendor publishes none. */
function entryPrice(p: Product): { amount: number; currency: string } | null {
  const disclosed = p.pricing.plans.filter((plan) => plan.priceMonthly !== null);
  if (disclosed.length === 0) return null;
  const cheapest = disclosed.sort(
    (a, b) => (a.priceMonthly as number) - (b.priceMonthly as number),
  )[0]!;
  return { amount: cheapest.priceMonthly as number, currency: cheapest.currency };
}

function priceSummary(p: Product, copy: Copy): string {
  const entry = entryPrice(p);
  if (!entry) return copy.s.priceUndisclosed(p.name);
  const highest = Math.max(
    ...p.pricing.plans
      .filter((plan) => plan.priceMonthly !== null)
      .map((plan) => plan.priceMonthly as number),
  );
  const range =
    entry.amount === highest
      ? perMonth(entry.amount, entry.currency, copy)
      : `${money(entry.amount, entry.currency)}–${money(highest, entry.currency)}`;
  return copy.s.priceSummary(p.name, range, p.pricing.freeTier);
}

function yesNo(value: boolean, copy: Copy): string {
  return value ? copy.s.yes : copy.s.no;
}

function section(
  heading: string,
  parts: { paragraphs?: string[]; bullets?: string[]; facts?: string[]; table?: Table },
): Section {
  return {
    heading,
    paragraphs: parts.paragraphs ?? [],
    bullets: parts.bullets,
    facts: parts.facts ?? [],
    table: parts.table,
  };
}

/** Facts are locale-neutral: the same data underpins both language versions. */
function productIdentityFacts(p: Product): string[] {
  return [
    `Product: ${p.name}`,
    `Vendor: ${p.vendor}`,
    `Category: ${p.category}`,
    `First released: ${p.launchedAt}`,
    `Pricing model: ${p.pricingModel}`,
    `Website: ${p.website}`,
  ];
}

function ratingFacts(p: Product): string[] {
  return [
    `Overall score: ${p.rating.overall} out of 5`,
    `Value score: ${p.rating.value} out of 5`,
    `Ease of use score: ${p.rating.easeOfUse} out of 5`,
    `Support score: ${p.rating.support} out of 5`,
  ];
}

function planFacts(p: Product): string[] {
  const facts = [`Free tier available: ${p.pricing.freeTier ? "yes" : "no"}`];
  if (p.pricing.freeTierNote) facts.push(`Free tier terms: ${p.pricing.freeTierNote}`);
  for (const plan of p.pricing.plans) {
    const monthly = plan.priceMonthly === null ? "undisclosed" : `${plan.priceMonthly} ${plan.currency}/month`;
    facts.push(`${p.name} ${plan.name} plan: ${monthly}`);
    if (plan.priceAnnual !== null) {
      facts.push(
        `${p.name} ${plan.name} per month when billed annually: ${plan.priceAnnual} ${plan.currency}`,
      );
    }
    for (const limit of plan.limits) facts.push(`${p.name} ${plan.name} ${limit.label}: ${limit.value}`);
  }
  return facts;
}

function specFacts(p: Product): string[] {
  return p.specs.map((spec) => `${p.name} ${spec.label}: ${spec.value}`);
}

function featureFacts(p: Product): string[] {
  return p.features.map((feature) => `${p.name} ${feature.name}: ${feature.description}`);
}

function integrationFacts(p: Product): string[] {
  return p.integrations.map(
    (i) => `${p.name} ${i.kind} integration ${i.name}: ${i.status} — ${i.note}`,
  );
}

// ---------------------------------------------------------------------------
// Shared section builders
// ---------------------------------------------------------------------------

function specTable(p: Product, copy: Copy): Table {
  return {
    caption: copy.capSpecs(p.name),
    head: headers(copy, ["Group", "Specification", "Value_"]),
    rows: p.specs.map((spec) => [spec.group, spec.label, spec.value]),
  };
}

function planTable(p: Product, copy: Copy): Table {
  return {
    caption: copy.capPlans(p.name),
    head: headers(copy, ["Plan", "Monthly", "Annual", "Billed per", "Best for"]),
    rows: p.pricing.plans.map((plan) => [
      plan.name,
      perMonth(plan.priceMonthly, plan.currency, copy),
      plan.priceAnnual === null ? copy.s.notDisclosed : money(plan.priceAnnual, plan.currency),
      plan.billingUnit,
      plan.bestFor,
    ]),
  };
}

function ratingTable(p: Product, copy: Copy): Table {
  return {
    caption: copy.capScores(p.name),
    head: headers(copy, ["Criterion", "Score out of 5"]),
    rows: [
      [copy.th["Overall score"]!, String(p.rating.overall)],
      [copy.th["Value"]!, String(p.rating.value)],
      [copy.th["Ease of use"]!, String(p.rating.easeOfUse)],
      [copy.th["Support"]!, String(p.rating.support)],
    ],
  };
}

function planSections(p: Product, copy: Copy): Section[] {
  return p.pricing.plans.map((plan) =>
    section(copy.planSection(plan.name), {
      paragraphs: [
        copy.s.planBody(
          plan.name,
          plan.billingUnit,
          perMonth(plan.priceMonthly, plan.currency, copy),
          plan.bestFor,
        ),
      ],
      bullets: plan.includes,
      facts: [
        `${p.name} ${plan.name} includes: ${plan.includes.join("; ")}`,
        `${p.name} ${plan.name} suited to: ${plan.bestFor}`,
      ],
      table:
        plan.limits.length > 0
          ? {
              caption: copy.capLimits(plan.name),
              head: headers(copy, ["Limit", "Value_"]),
              rows: plan.limits.map((limit) => [limit.label, limit.value]),
            }
          : undefined,
    }),
  );
}

function faqSections(p: Product, copy: Copy): Section[] {
  return p.faq.length === 0
    ? []
    : [
        section(copy.h.questionsBuyers, {
          paragraphs: p.faq.flatMap((entry) => [entry.question, entry.answer]),
          facts: p.faq.map((entry) => `${entry.question} ${entry.answer}`),
        }),
      ];
}

function relatedForProduct(p: Product, copy: Copy, prefix: string, locale: Locale): RelatedLink[] {
  const links: RelatedLink[] = [
    {
      label: copy.link.pricing(p.name),
      path: `${prefix}/tools/${p.slug}/pricing`,
      note: copy.linkNote.pricing,
    },
    {
      label: copy.link.alternatives(p.name),
      path: `${prefix}/tools/${p.slug}/alternatives`,
      note: copy.linkNote.alternatives,
    },
  ];
  for (const other of localizedProducts(locale)) {
    if (other.slug === p.slug) continue;
    if (!p.alternatives.includes(other.slug) && !other.alternatives.includes(p.slug)) continue;
    links.push({
      label: copy.link.versus(p.name, other.name),
      path: `${prefix}/compare/${[p.slug, other.slug].sort().join("-vs-")}`,
      note: copy.linkNote.versus,
    });
  }
  return links;
}

function localeOf(route: Route): Locale {
  return route.locale;
}

function prefixFor(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${locale}`;
}

// ---------------------------------------------------------------------------
// Archetype composers
// ---------------------------------------------------------------------------

function composeHome(route: Route, copy: Copy): ComposedPage {
  const config = siteConfig();
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const products = localizedProducts(locale);
  const categories = localizedCategories(locale);
  const cases = localizedUseCases(locale);
  const messages = messagesFor(locale);

  const facts = products.flatMap((p) => [
    `${p.name} by ${p.vendor}`,
    `${p.name} overall score: ${p.rating.overall} out of 5`,
    `${p.name} tagline: ${p.tagline}`,
    `${p.name} strength: ${p.pros[0] ?? ""}`,
    `${p.name} weakness: ${p.cons[0] ?? ""}`,
  ]);

  return {
    route,
    locale,
    title: `${config.name} — ${config.tagline}`,
    metaDescription: config.description,
    h1: config.tagline,
    lede: config.description,
    sections: [
      section(copy.h.whatOnSite, {
        paragraphs: [copy.s.homeWhat(products.length, categories.length, cases.length)],
        facts,
        table: {
          caption: copy.capProductsCovered,
          head: headers(copy, ["Product", "Vendor", "Overall score", "Entry price", "Free tier"]),
          rows: products.map((p) => {
            const entry = entryPrice(p);
            return [
              p.name,
              p.vendor,
              `${p.rating.overall}/5`,
              entry ? perMonth(entry.amount, entry.currency, copy) : copy.s.notDisclosed,
              yesNo(p.pricing.freeTier, copy),
            ];
          }),
        },
      }),

      ...categories.map((entry) =>
        section(entry.name, {
          paragraphs: paragraphs(entry.description),
          facts: [
            `Category: ${entry.slug}`,
            `About ${entry.slug}: ${entry.description}`,
            ...localizedProductsInCategory(entry.slug, locale).map(
              (p) => `${p.name} is in category ${entry.slug}`,
            ),
          ],
        }),
      ),

      section(copy.h.shortVersion, {
        paragraphs: products.map((p) =>
          copy.s.homeShortItem(
            p.name,
            p.tagline,
            p.rating.overall,
            p.pros[0] ?? copy.s.notStated,
            p.cons[0] ?? copy.s.notStated,
            priceSummary(p, copy),
          ),
        ),
        facts: products.flatMap((p) => [
          `${p.name} tagline: ${p.tagline}`,
          `${p.name} overall score: ${p.rating.overall} out of 5`,
          `${p.name} strength: ${p.pros[0] ?? ""}`,
          `${p.name} weakness: ${p.cons[0] ?? ""}`,
        ]),
      }),

      section(copy.h.decisions, {
        paragraphs: cases.map((u) => `${u.name}: ${u.intent}`),
        facts: cases.map((u) => `Use case ${u.slug}: ${u.intent}`),
      }),

      section(copy.h.howWeWork, {
        paragraphs: [copy.s.homeHowWeWork],
        facts: [
          "Site policy: sources cited on every page",
          "Site policy: named human reviewer approves every page",
          "Site policy: thin and duplicated pages are blocked from building",
        ],
      }),
    ],
    breadcrumbs: [{ name: messages.breadcrumbHome, path: (prefix || "/") }],
    related: [
      { label: copy.link.allTools, path: `${prefix}/tools`, note: copy.linkNote.allTools },
      ...categories.map((c) => ({
        label: copy.link.bestCategory(c.name),
        path: `${prefix}/best/${c.slug}`,
        note: copy.linkNote.bestCategory,
      })),
      {
        label: copy.link.methodology,
        path: `${prefix}/methodology`,
        note: copy.linkNote.methodology,
      },
    ],
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeToolsIndex(route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const products = localizedProducts(locale);
  const messages = messagesFor(locale);

  const facts = products.flatMap((p) => [
    `${p.name} by ${p.vendor}`,
    `${p.name} tagline: ${p.tagline}`,
    `${p.name} overall score: ${p.rating.overall} out of 5`,
    `${p.name} value score: ${p.rating.value} out of 5`,
    `${p.name} strength: ${p.pros[0] ?? ""}`,
    `${p.name} weakness: ${p.cons[0] ?? ""}`,
  ]);

  return {
    route,
    locale,
    title: copy.title.toolsIndex,
    metaDescription: copy.meta.toolsIndex,
    h1: copy.title.toolsIndex,
    lede: copy.s.toolsIndexLede,
    sections: [
      section(copy.h.index, {
        paragraphs: products.map((p) => {
          const entry = entryPrice(p);
          return copy.s.toolsIndexItem(
            p.name,
            p.vendor,
            p.tagline,
            p.rating.overall,
            p.rating.value,
            p.pros[0] ?? copy.s.notStated,
            p.cons[0] ?? copy.s.notStated,
            entry ? perMonth(entry.amount, entry.currency, copy) : copy.s.notDisclosed,
            p.pricing.freeTier,
          );
        }),
        facts,
        table: {
          caption: copy.capAllCovered,
          head: headers(copy, ["Product", "Vendor", "Overall", "Value", "Entry price", "Free tier"]),
          rows: products.map((p) => {
            const entry = entryPrice(p);
            return [
              p.name,
              p.vendor,
              `${p.rating.overall}/5`,
              `${p.rating.value}/5`,
              entry ? perMonth(entry.amount, entry.currency, copy) : copy.s.notDisclosed,
              yesNo(p.pricing.freeTier, copy),
            ];
          }),
        },
      }),
      section(copy.h.headToHead, {
        paragraphs: localizedComparisons(locale).map((c) => c.decision),
        facts: allComparisons().map((c) => `Comparison ${c.slug}: exists`),
      }),
    ],
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: messages.breadcrumbTools, path: `${prefix}/tools` },
    ],
    related: products.map((p) => ({
      label: p.name,
      path: `${prefix}/tools/${p.slug}`,
      note: p.tagline,
    })),
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeProduct(p: Product, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const sections: Section[] = [
    section(copy.h.whatItIs, {
      paragraphs: paragraphs(p.overview),
      facts: productIdentityFacts(p),
    }),
    section(copy.h.whoFor, {
      paragraphs: p.bestFor.map((line) => copy.s.worthItIf(line)),
      bullets: p.bestFor,
      facts: p.bestFor.map((line) => `${p.name} is a good fit when: ${line}`),
    }),
    section(copy.h.whoElsewhere, {
      paragraphs: p.notFor.map((line) => copy.s.skipItIf(line)),
      bullets: p.notFor,
      facts: p.notFor.map((line) => `${p.name} is a poor fit when: ${line}`),
    }),
    section(copy.h.doesWell, {
      bullets: p.pros,
      facts: p.pros.map((pro) => `${p.name} strength: ${pro}`),
    }),
    section(copy.h.doesNot, {
      bullets: p.cons,
      facts: p.cons.map((con) => `${p.name} weakness: ${con}`),
    }),
    section(copy.h.features, {
      paragraphs: p.features.map((f) => `${f.name} (${f.category}): ${f.description}`),
      facts: featureFacts(p),
      table: {
        caption: copy.capFeatures(p.name),
        head: headers(copy, ["Feature", "Category", "What it does"]),
        rows: p.features.map((f) => [f.name, f.category, f.description]),
      },
    }),
    section(copy.h.specifications, {
      paragraphs: [copy.s.specsIntro(p.vendor)],
      facts: specFacts(p),
      table: specTable(p, copy),
    }),
    section(copy.h.integrations, {
      paragraphs: p.integrations.map(
        (i) => `${i.name} (${i.kind}): ${statusLabel(i.status, copy)} — ${i.note}`,
      ),
      facts: integrationFacts(p),
      table: {
        caption: copy.capIntegrations(p.name),
        head: headers(copy, ["Integration", "Kind", "Support level", "Notes"]),
        rows: p.integrations.map((i) => [i.name, i.kind, statusLabel(i.status, copy), i.note]),
      },
    }),
    section(copy.h.pricingSummary, {
      paragraphs: paragraphs(p.pricing.verdict),
      facts: planFacts(p),
      table: planTable(p, copy),
    }),
    section(copy.h.howScored, {
      paragraphs: [p.rating.rationale],
      facts: ratingFacts(p),
      table: ratingTable(p, copy),
    }),
    ...faqSections(p, copy),
  ];

  return {
    route,
    locale,
    title: copy.title.product(p.name, year),
    metaDescription: copy.meta.product(p.name, p.vendor, p.pros.length, p.cons.length),
    h1: copy.title.product(p.name, year),
    lede: p.tagline,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: messages.breadcrumbTools, path: `${prefix}/tools` },
      { name: p.name, path: `${prefix}/tools/${p.slug}` },
    ],
    related: relatedForProduct(p, copy, prefix, locale),
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function statusLabel(status: string, copy: Copy): string {
  if (status === "native") return copy.s.statusNative;
  if (status === "community") return copy.s.statusCommunity;
  return copy.s.statusNone;
}

function composePricing(p: Product, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const sections: Section[] = [
    section(copy.h.howPriced, {
      paragraphs: [
        copy.s.pricedHow(
          p.name,
          p.pricingModel,
          p.pricing.freeTier,
          p.pricing.freeTierNote ?? "",
        ),
      ],
      facts: [
        `${p.name} pricing model: ${p.pricingModel}`,
        `${p.name} free tier available: ${p.pricing.freeTier ? "yes" : "no"}`,
        ...(p.pricing.freeTierNote ? [`${p.name} free tier terms: ${p.pricing.freeTierNote}`] : []),
      ],
    }),
    section(copy.h.plansSideBySide, {
      paragraphs: [copy.s.plansIntro(p.pricing.plans.length)],
      facts: planFacts(p),
      table: planTable(p, copy),
    }),
    ...planSections(p, copy),
    section(copy.h.costsInPractice, {
      paragraphs: paragraphs(p.pricing.verdict),
      facts: [`${p.name} pricing verdict: ${p.pricing.verdict}`],
    }),
    section(copy.h.limitsBeforeCommit, {
      bullets: p.pricing.plans.flatMap((plan) =>
        plan.limits.map((limit) => `${plan.name}: ${limit.label} — ${limit.value}`),
      ),
      facts: p.pricing.plans.flatMap((plan) =>
        plan.limits.map((limit) => `${p.name} ${plan.name} ${limit.label}: ${limit.value}`),
      ),
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.pricing(p.name, year),
    metaDescription: copy.meta.pricing(
      p.pricing.plans.length,
      p.name,
      p.pricing.plans[0]?.billingUnit ?? "seat",
    ),
    h1: copy.title.pricing(p.name, year),
    lede: `${priceSummary(p, copy)}.`,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: messages.breadcrumbTools, path: `${prefix}/tools` },
      { name: p.name, path: `${prefix}/tools/${p.slug}` },
      { name: copy.crumb.pricing, path: `${prefix}/tools/${p.slug}/pricing` },
    ],
    related: [
      { label: copy.link.review(p.name), path: `${prefix}/tools/${p.slug}`, note: copy.linkNote.fullReview },
      {
        label: copy.link.alternatives(p.name),
        path: `${prefix}/tools/${p.slug}/alternatives`,
        note: copy.linkNote.cheaperOrBetter,
      },
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeAlternatives(p: Product, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const catalog = localizedProducts(locale);
  const alts = p.alternatives
    .map((slug) => catalog.find((candidate) => candidate.slug === slug))
    .filter((found): found is Product => found !== undefined);

  const focalEntry = entryPrice(p);

  const sections: Section[] = [
    section(copy.whyLeave(p.name), {
      paragraphs: [
        copy.s.whyLeaveRationale(p.name, p.rating.overall, p.rating.value, p.rating.rationale),
        copy.s.whyLeaveCons(p.name, p.cons.join("; ")),
      ],
      facts: [
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        `${p.name} value score: ${p.rating.value} out of 5`,
        `${p.name} rating rationale: ${p.rating.rationale}`,
        ...p.cons.map((con) => `${p.name} weakness: ${con}`),
        `${p.name} pricing model: ${p.pricingModel}`,
      ],
      bullets: p.cons,
    }),

    section(copy.altsAtGlance(alts.length, p.name), {
      paragraphs: [copy.s.entryPriceNote],
      facts: [p, ...alts].flatMap((item) => [
        `${item.name} entry price: ${priceSummary(item, copy)}`,
        `${item.name} overall score: ${item.rating.overall} out of 5`,
        `${item.name} pricing model: ${item.pricingModel}`,
      ]),
      table: {
        caption: copy.capAlts(p.name),
        head: headers(copy, ["Product", "Overall", "Value", "Entry price", "Free tier"]),
        rows: [p, ...alts].map((item) => {
          const entry = entryPrice(item);
          return [
            item.slug === p.slug ? copy.s.thisPage(item.name) : item.name,
            `${item.rating.overall}/5`,
            `${item.rating.value}/5`,
            entry ? perMonth(entry.amount, entry.currency, copy) : copy.s.notDisclosed,
            yesNo(item.pricing.freeTier, copy),
          ];
        }),
      },
    }),

    ...alts.map((alt) => {
      const altEntry = entryPrice(alt);
      const delta = alt.rating.overall - p.rating.overall;
      const deltaSentence =
        delta === 0
          ? copy.s.deltaSame(p.name, alt.rating.overall)
          : delta > 0
            ? copy.s.deltaHigher(p.name, delta.toFixed(1), alt.rating.overall)
            : copy.s.deltaLower(p.name, Math.abs(delta).toFixed(1), alt.rating.overall);

      const priceSentence =
        !altEntry || !focalEntry
          ? copy.s.priceNoCompare
          : altEntry.amount === focalEntry.amount
            ? copy.s.priceSame(p.name)
            : altEntry.amount < focalEntry.amount
              ? copy.s.priceCheaper(
                  perMonth(altEntry.amount, altEntry.currency, copy),
                  perMonth(focalEntry.amount, focalEntry.currency, copy),
                )
              : copy.s.priceDearer(
                  perMonth(altEntry.amount, altEntry.currency, copy),
                  perMonth(focalEntry.amount, focalEntry.currency, copy),
                );

      return section(copy.altSection(alt.name), {
        paragraphs: [
          copy.s.altItem(
            alt.vendor,
            alt.name,
            alt.tagline,
            deltaSentence,
            priceSentence,
            alt.pros[0] ?? copy.s.notStated,
            alt.cons[0] ?? copy.s.notStated,
          ),
        ],
        facts: [
          `${alt.name} vendor: ${alt.vendor}`,
          `${alt.name} tagline: ${alt.tagline}`,
          `${alt.name} overall score: ${alt.rating.overall} out of 5`,
          `${alt.name} score delta vs ${p.name}: ${delta.toFixed(1)}`,
          `${alt.name} top strength: ${alt.pros[0] ?? ""}`,
          `${alt.name} top weakness: ${alt.cons[0] ?? ""}`,
        ],
      });
    }),

    section(copy.stayingRight(p.name), {
      paragraphs: [copy.s.stayingBody(p.name, p.bestFor[0] ?? "")],
      bullets: p.bestFor,
      facts: p.bestFor.map((line) => `${p.name} is a good fit when: ${line}`),
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.alternatives(alts.length, p.name, year),
    metaDescription: copy.meta.alternatives(p.name),
    h1: copy.title.alternatives(alts.length, p.name, year),
    lede: copy.altsLede(alts.length, p.name),
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: messages.breadcrumbTools, path: `${prefix}/tools` },
      { name: p.name, path: `${prefix}/tools/${p.slug}` },
      { name: copy.crumb.alternatives, path: `${prefix}/tools/${p.slug}/alternatives` },
    ],
    related: [
      { label: copy.link.review(p.name), path: `${prefix}/tools/${p.slug}` },
      ...alts.map((alt) => ({
        label: copy.link.versus(p.name, alt.name),
        path: `${prefix}/compare/${[p.slug, alt.slug].sort().join("-vs-")}`,
        note: copy.linkNote.versus,
      })),
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeIntegration(
  p: Product,
  integration: NonNullable<ReturnType<typeof getIntegrationPage>>,
  route: Route,
  copy: Copy,
): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);

  const setup = integration.setup ?? [];
  const limitations = integration.limitations ?? [];
  const lede =
    integration.status === "none"
      ? copy.s.integrationLedeNone(integration.note)
      : integration.status === "native"
        ? copy.s.integrationLedeNative(integration.note)
        : copy.s.integrationLedeCommunity(integration.note);

  const sections: Section[] = [
    section(copy.integrationDoes(integration.name), {
      paragraphs: [
        copy.s.integrationIntro(p.name, integration.name, integration.kind, integration.note),
        copy.s.integrationStatus(p.vendor, integration.status),
      ],
      facts: [
        `${p.name} ${integration.name} integration status: ${integration.status}`,
        `${p.name} ${integration.name} kind: ${integration.kind}`,
        `${p.name} ${integration.name} detail: ${integration.note}`,
      ],
    }),
    section(copy.h.howToSetUp, {
      paragraphs: [copy.s.setupIntro(p.vendor)],
      bullets: setup,
      facts: setup.map((step, index) => `${p.name} ${integration.name} setup step ${index + 1}: ${step}`),
    }),
    ...(limitations.length > 0
      ? [
          section(copy.h.willNotDo, {
            bullets: limitations,
            facts: limitations.map((limit) => `${p.name} ${integration.name} limitation: ${limit}`),
          }),
        ]
      : []),
    /*
     * Deliberately no closing "where this fits" section listing every
     * integration the product has. It was near-identical across all nine of a
     * product's integration pages — the same nine-row table, plus a paragraph
     * differing by one noun — which is the exact pattern the template-dominance
     * check exists to catch, and it would have failed the moment these pages
     * existed. The related links below already carry that navigation, and they
     * are not part of the measured body text.
     */
  ];

  return {
    route,
    locale,
    title: copy.title.integration(p.name, integration.name),
    metaDescription: copy.meta.integration(
      p.name,
      integration.name,
      statusLabel(integration.status, copy),
      p.vendor,
    ),
    h1: copy.title.integration(p.name, integration.name),
    lede,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: messages.breadcrumbTools, path: `${prefix}/tools` },
      { name: p.name, path: `${prefix}/tools/${p.slug}` },
      { name: integration.name, path: route.path },
    ],
    related: [
      { label: copy.link.review(p.name), path: `${prefix}/tools/${p.slug}` },
      { label: copy.link.pricing(p.name), path: `${prefix}/tools/${p.slug}/pricing` },
      ...p.integrations
        .filter((i) => i.name !== integration.name)
        .slice(0, 4)
        .map((i) => ({
          label: copy.link.andIntegration(p.name, i.name),
          path: `${prefix}/tools/${p.slug}/integrations/${slugify(i.name)}`,
        })),
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeComparison(entry: Comparison, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const [slugA, slugB] = entry.products;
  const catalog = localizedProducts(locale);
  const a = catalog.find((p) => p.slug === slugA);
  const b = catalog.find((p) => p.slug === slugB);
  if (!a || !b) {
    throw new Error(`Comparison ${entry.slug} references a product that is not publishable`);
  }

  const winnerName = (winner: string) =>
    winner === "tie" ? copy.s.winnerTie : winner === a.slug ? a.name : b.name;

  const specValue = (p: Product, label: string) =>
    p.specs.find((s) => s.label === label)?.value ?? copy.s.notDisclosed;
  /*
   * Only the rows where the two products actually differ. A comparison that
   * lists every specification, including the ones both share, repeats the same
   * product data on every page that product appears on — which for a catalog
   * where every product is compared with every other means the pages converge
   * on the same vocabulary. Showing the difference is both the better page and
   * the more distinct one.
   */
  const specLabels = [
    ...new Set([...a.specs.map((s) => s.label), ...b.specs.map((s) => s.label)]),
  ].filter(
    (label) => specValue(a, label).toLowerCase() !== specValue(b, label).toLowerCase(),
  );

  const sections: Section[] = [
    section(copy.h.decision, {
      // `entry.decision` is already the page lede. Repeating it as the first
      // paragraph would print the same sentence twice above the fold, which
      // reads as padding and costs the reader the first thing they came for.
      paragraphs: paragraphs(entry.summary),
      facts: [
        `Comparison decision: ${entry.decision}`,
        `Comparison summary: ${entry.summary}`,
        `${a.name} vendor: ${a.vendor}`,
        `${b.name} vendor: ${b.vendor}`,
        `${a.name} overall score: ${a.rating.overall} out of 5`,
        `${b.name} overall score: ${b.rating.overall} out of 5`,
      ],
    }),
    section(copy.h.whoWins, {
      paragraphs: entry.dimensions.map((d) =>
        copy.s.comparisonDimension(d.name, winnerName(d.winner), d.reasoning),
      ),
      facts: entry.dimensions.map(
        (d) => `${a.slug} vs ${b.slug} on ${d.name}: winner ${d.winner} — ${d.reasoning}`,
      ),
      table: {
        caption: copy.capVerdictByDimension,
        head: headers(copy, ["Dimension", "Winner", "Why"]),
        rows: entry.dimensions.map((d) => [d.name, winnerName(d.winner), d.reasoning]),
      },
    }),
    section(copy.h.pricesPlans, {
      paragraphs: [
        copy.s.comparisonPrices(
          a.name,
          priceSummary(a, copy),
          b.name,
          priceSummary(b, copy),
          a.pricingModel,
          b.pricingModel,
        ),
      ],
      facts: [
        `${a.slug} pricing model: ${a.pricingModel}`,
        `${b.slug} pricing model: ${b.pricingModel}`,
        ...planFacts(a),
        ...planFacts(b),
      ],
      table: {
        caption: copy.capPlanComparison,
        head: headers(copy, ["Product", "Plan", "Monthly", "Billed per", "Best for"]),
        rows: [a, b].flatMap((item) =>
          item.pricing.plans.map((plan) => [
            item.name,
            plan.name,
            perMonth(plan.priceMonthly, plan.currency, copy),
            plan.billingUnit,
            plan.bestFor,
          ]),
        ),
      },
    }),
    section(copy.h.specsSideBySide, {
      paragraphs: [copy.s.comparisonSpecsIntro],
      facts: specLabels.flatMap((label) => [
        `${a.slug} ${label}: ${specValue(a, label)}`,
        `${b.slug} ${label}: ${specValue(b, label)}`,
      ]),
      table: {
        caption: copy.capVsSpecs(a.name, b.name),
        head: [copy.th["Specification"]!, a.name, b.name],
        rows: specLabels.map((label) => [label, specValue(a, label), specValue(b, label)]),
      },
    }),
    section(copy.chooseIf(a.name), {
      bullets: entry.chooseFirstIf,
      facts: entry.chooseFirstIf.map((line) => `Choose ${a.slug} when: ${line}`),
    }),
    section(copy.chooseIf(b.name), {
      bullets: entry.chooseSecondIf,
      facts: entry.chooseSecondIf.map((line) => `Choose ${b.slug} when: ${line}`),
    }),
    section(copy.h.scores, {
      paragraphs: [a.rating.rationale, b.rating.rationale],
      facts: [
        `${a.slug} rating rationale: ${a.rating.rationale}`,
        `${b.slug} rating rationale: ${b.rating.rationale}`,
        ...ratingFacts(a),
        ...ratingFacts(b),
      ],
      table: {
        caption: copy.capScoreComparison,
        head: [copy.th["Criterion"]!, a.name, b.name],
        rows: [
          [copy.th["Overall"]!, String(a.rating.overall), String(b.rating.overall)],
          [copy.th["Value"]!, String(a.rating.value), String(b.rating.value)],
          [copy.th["Support"]!, String(a.rating.support), String(b.rating.support)],
        ],
      },
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.comparison(a.name, b.name, year),
    metaDescription: copy.meta.comparison(a.name, b.name, entry.dimensions.length),
    h1: copy.title.comparison(a.name, b.name, year),
    lede: entry.decision,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: copy.crumb.compare, path: `${prefix}/tools` },
      { name: copy.link.versus(a.name, b.name), path: route.path },
    ],
    related: [
      { label: copy.link.review(a.name), path: `${prefix}/tools/${a.slug}` },
      { label: copy.link.review(b.name), path: `${prefix}/tools/${b.slug}` },
      { label: copy.link.pricing(a.name), path: `${prefix}/tools/${a.slug}/pricing` },
      { label: copy.link.pricing(b.name), path: `${prefix}/tools/${b.slug}/pricing` },
    ],
    sources: [...entry.sources, ...a.sources, ...b.sources],
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeUseCase(entry: UseCase, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const catalog = localizedProducts(locale);
  const picks = entry.picks
    .map((pick) => ({ pick, product: catalog.find((p) => p.slug === pick.product) }))
    .filter(
      (item): item is { pick: { product: string; why: string }; product: Product } =>
        item.product !== undefined,
    );

  const sections: Section[] = [
    section(copy.h.tryingToDo, {
      paragraphs: [entry.intent, ...paragraphs(entry.body)],
      facts: [`Use case: ${entry.slug}`, `Intent: ${entry.intent}`],
    }),
    section(copy.h.judgeOn, {
      bullets: entry.criteria,
      facts: entry.criteria.map((criterion) => `${entry.slug} criterion: ${criterion}`),
    }),
    section(copy.h.wouldUse, {
      paragraphs: picks.map(({ pick, product: p }) =>
        copy.s.useCaseItem(p.name, p.vendor, p.rating.overall, pick.why, priceSummary(p, copy)),
      ),
      facts: picks.flatMap(({ pick, product: p }) => [
        `${entry.slug} pick: ${p.slug} — ${pick.why}`,
        `${p.name} overall score: ${p.rating.overall} out of 5`,
      ]),
      table: {
        caption: copy.capToolsFor(entry.name),
        head: headers(copy, ["Rank", "Tool", "Vendor", "Overall", "Entry price", "Why"]),
        rows: picks.map(({ pick, product: p }, index) => {
          const entry2 = entryPrice(p);
          return [
            String(index + 1),
            p.name,
            p.vendor,
            `${p.rating.overall}/5`,
            entry2 ? perMonth(entry2.amount, entry2.currency, copy) : copy.s.notDisclosed,
            pick.why,
          ];
        }),
      },
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.useCase(entry.name, year),
    metaDescription: copy.meta.useCase(entry.name, picks.length),
    h1: copy.title.useCase(entry.name, year),
    lede: entry.intent,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: copy.crumb.useCases, path: `${prefix}/tools` },
      { name: entry.name, path: route.path },
    ],
    related: picks.map(({ product: p }) => ({
      label: copy.link.review(p.name),
      path: `${prefix}/tools/${p.slug}`,
      note: p.tagline,
    })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeCategoryPage(entry: Category, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);
  const year = new Date().getFullYear();

  const inCategory = localizedProductsInCategory(entry.slug, locale);

  const sections: Section[] = [
    section(copy.h.categoryCovers, {
      paragraphs: paragraphs(entry.description),
      facts: [
        `Category: ${entry.slug}`,
        ...inCategory.map((p) => `${p.name} is in category ${entry.slug}`),
      ],
    }),
    section(copy.h.howToChoose, {
      paragraphs: paragraphs(entry.buyingGuide),
      facts: [`Buying guide for ${entry.slug}: ${entry.buyingGuide}`],
    }),
    section(copy.everyWeCover(entry.name), {
      paragraphs: inCategory.map((p) =>
        copy.s.categoryItem(p.name, p.rating.overall, p.tagline, priceSummary(p, copy)),
      ),
      facts: inCategory.flatMap((p) => [
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        `${p.name} tagline: ${p.tagline}`,
        `${p.name} rating rationale: ${p.rating.rationale}`,
      ]),
      table: {
        caption: copy.capRanked(entry.name),
        head: headers(copy, ["Rank", "Tool", "Vendor", "Overall", "Value", "Entry price"]),
        rows: inCategory.map((p, index) => {
          const entry2 = entryPrice(p);
          return [
            String(index + 1),
            p.name,
            p.vendor,
            `${p.rating.overall}/5`,
            `${p.rating.value}/5`,
            entry2 ? perMonth(entry2.amount, entry2.currency, copy) : copy.s.notDisclosed,
          ];
        }),
      },
    }),
    section(copy.h.headToHead, {
      bullets: localizedComparisons(locale)
        .filter((c) => c.products.every((slug) => inCategory.some((p) => p.slug === slug)))
        .map((c) => c.decision),
      facts: allComparisons()
        .filter((c) => c.products.every((slug) => inCategory.some((p) => p.slug === slug)))
        .map((c) => `Comparison ${c.slug}: ${c.decision}`),
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.category(entry.name, year),
    metaDescription: copy.meta.category(inCategory.length, entry.name),
    h1: copy.title.category(entry.name, year),
    lede: copy.s.toolsIndexLede,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: entry.name, path: route.path },
    ],
    related: inCategory.map((p) => ({
      label: copy.link.review(p.name),
      path: `${prefix}/tools/${p.slug}`,
    })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeQuestionPage(entry: Question, route: Route, copy: Copy): ComposedPage {
  const locale = localeOf(route);
  const prefix = prefixFor(locale);
  const messages = messagesFor(locale);

  const catalog = localizedProducts(locale);
  const referenced = entry.products
    .map((slug) => catalog.find((p) => p.slug === slug))
    .filter((found): found is Product => found !== undefined);

  const sections: Section[] = [
    section(copy.h.shortAnswer, {
      paragraphs: [entry.shortAnswer],
      facts: [`Question ${entry.slug}: ${entry.shortAnswer}`],
    }),
    section(copy.h.inDetail, {
      paragraphs: paragraphs(entry.body),
      facts: [`Full answer to ${entry.slug}: ${entry.body}`],
    }),
    ...(referenced.length > 0
      ? [
          section(copy.h.toolsAppliesTo, {
            paragraphs: referenced.map((p) =>
              copy.s.questionItem(p.name, p.vendor, p.tagline, priceSummary(p, copy)),
            ),
            facts: referenced.flatMap((p) => [
              `${p.name} vendor: ${p.vendor}`,
              `${p.name} tagline: ${p.tagline}`,
              `${p.name} overall score: ${p.rating.overall} out of 5`,
            ]),
          }),
        ]
      : []),
  ];

  return {
    route,
    locale,
    title: copy.title.question(entry.question),
    metaDescription: entry.shortAnswer,
    h1: entry.question,
    lede: entry.shortAnswer,
    sections,
    breadcrumbs: [
      { name: messages.breadcrumbHome, path: (prefix || "/") },
      { name: copy.crumb.questions, path: `${prefix}/tools` },
      { name: entry.question, path: route.path },
    ],
    related: referenced.map((p) => ({
      label: copy.link.review(p.name),
      path: `${prefix}/tools/${p.slug}`,
    })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

function finalize(page: Omit<ComposedPage, "bodyText" | "facts">, facts: string[]): ComposedPage {
  const parts: string[] = [page.h1, page.lede];
  const collected: string[] = [];

  for (const part of page.sections) {
    parts.push(part.heading, ...part.paragraphs);
    if (part.bullets) parts.push(...part.bullets);
    if (part.table) {
      parts.push(part.table.caption ?? "", ...part.table.head, ...part.table.rows.flat());
    }
    collected.push(...part.facts);
  }

  return {
    ...page,
    facts: [...collected, ...facts],
    bodyText: parts.filter((part) => part.length > 0).join("\n"),
  };
}

/**
 * Compose the page for a route, in the route's locale.
 *
 * Returns `undefined` when the route's backing record is not publishable or not
 * translated. Callers turn that into a 404, which is the correct outcome: an
 * unapproved or half-translated page must not render at all.
 */
export function composePage(route: Route): ComposedPage | undefined {
  const locale = route.locale;
  const copy = COPY[locale];
  const [slug] = route.entities;
  const last = route.path.split("/").pop() ?? "";

  const productPage = (build: (p: Product) => Omit<ComposedPage, "bodyText" | "facts">) => {
    const p = slug ? localizedProduct(slug, locale) : undefined;
    return p ? finalize(build(p), []) : undefined;
  };

  switch (route.archetype) {
    case "home":
      return finalize(composeHome(route, copy), []);
    case "tools-index":
      return finalize(composeToolsIndex(route, copy), []);
    case "product":
      return productPage((p) => composeProduct(p, route, copy));
    case "pricing":
      return productPage((p) => composePricing(p, route, copy));
    case "alternatives":
      return productPage((p) => composeAlternatives(p, route, copy));
    case "integration": {
      const p = slug ? localizedProduct(slug, locale) : undefined;
      const integration = p ? getIntegrationPage(p, last) : undefined;
      return p && integration ? finalize(composeIntegration(p, integration, route, copy), []) : undefined;
    }
    case "comparison": {
      const entry = localizedComparison(last, locale);
      return entry ? finalize(composeComparison(entry, route, copy), []) : undefined;
    }
    case "use-case": {
      const entry = localizedUseCase(last, locale);
      return entry ? finalize(composeUseCase(entry, route, copy), []) : undefined;
    }
    case "category": {
      const entry = localizedCategory(last, locale);
      return entry ? finalize(composeCategoryPage(entry, route, copy), []) : undefined;
    }
    case "question": {
      const entry = localizedQuestion(last, locale);
      return entry ? finalize(composeQuestionPage(entry, route, copy), []) : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Every publishable route that actually composes, with its page.
 *
 * This is what the quality gate iterates and what the sitemap emits. Because
 * both come from here, a route can never be advertised in the sitemap without
 * having been through the gate.
 */
export function composedRoutes(): Array<{ route: Route; page: ComposedPage }> {
  const out: Array<{ route: Route; page: ComposedPage }> = [];
  for (const route of publishableRoutes()) {
    const page = composePage(route);
    if (page) out.push({ route, page });
  }
  return out;
}
