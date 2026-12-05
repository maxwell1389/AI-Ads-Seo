/**
 * Page composition — the single source of truth for what a page says.
 *
 * Both the React routes and the quality gate call `composePage`. That is the
 * whole point of this file existing. If the gate measured text assembled by its
 * own logic while the browser rendered text assembled by the route's logic, the
 * two would drift, and the gate would be certifying a page nobody ever sees.
 *
 * Every `Section` carries the facts it renders. `bodyText` and `facts` are then
 * derived from the sections, never authored separately, so a fact cannot be
 * claimed without being on the page.
 *
 * Prose in the data layer is plain text with blank lines between paragraphs —
 * not markdown. Keeping it plain means what the reviewer reads in the JSON is
 * character-for-character what ships.
 */

import type { Category, Comparison, Product, Question, Source, UseCase } from "./schema.ts";
import {
  category as getCategory,
  comparison as getComparison,
  integrationPage as getIntegrationPage,
  product as getProduct,
  products as allProducts,
  productsInCategory,
  question as getQuestion,
  siteConfig,
  useCase as getUseCase,
  useCases as allUseCases,
  categories as allCategories,
  comparisons as allComparisons,
  publishableRoutes,
  type Archetype,
  type Route,
} from "./store.ts";
import { slugify } from "./slug.ts";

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
  if (value === null) return "not disclosed";
  const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return currency === "USD" ? `$${amount}` : `${amount} ${currency}`;
}

function perMonth(value: number | null, currency: string): string {
  return value === null ? "not disclosed" : `${money(value, currency)}/month`;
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

/** Facts shared by every page about one product. */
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
    facts.push(`${p.name} ${plan.name} plan: ${perMonth(plan.priceMonthly, plan.currency)}`);
    if (plan.priceAnnual !== null) {
      facts.push(`${p.name} ${plan.name} annual: ${money(plan.priceAnnual, plan.currency)} per year`);
    }
    facts.push(`${p.name} ${plan.name} billed per: ${plan.billingUnit}`);
    facts.push(`${p.name} ${plan.name} suited to: ${plan.bestFor}`);
    for (const limit of plan.limits) {
      facts.push(`${p.name} ${plan.name} ${limit.label}: ${limit.value}`);
    }
    for (const item of plan.includes) {
      facts.push(`${p.name} ${plan.name} includes: ${item}`);
    }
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

function faqFacts(p: Product): string[] {
  return p.faq.map((entry) => `${entry.question} ${entry.answer}`);
}

function priceSummary(p: Product): string {
  const priced = p.pricing.plans.filter((plan) => plan.priceMonthly !== null);
  if (priced.length === 0) return `${p.name} does not disclose pricing`;
  const lowest = Math.min(...priced.map((plan) => plan.priceMonthly as number));
  const highest = Math.max(...priced.map((plan) => plan.priceMonthly as number));
  const currency = priced[0]!.currency;
  const range =
    lowest === highest
      ? perMonth(lowest, currency)
      : `${money(lowest, currency)}–${money(highest, currency)} per month`;
  return `${p.name} runs from ${range}${p.pricing.freeTier ? ", with a free tier" : ""}`;
}

// ---------------------------------------------------------------------------
// Shared section builders
// ---------------------------------------------------------------------------

function specTable(p: Product): Table {
  const groups = new Map<string, string[][]>();
  for (const spec of p.specs) {
    const rows = groups.get(spec.group) ?? [];
    rows.push([spec.group, spec.label, spec.value]);
    groups.set(spec.group, rows);
  }
  return {
    caption: `${p.name} specifications`,
    head: ["Group", "Specification", "Value"],
    rows: [...groups.values()].flat(),
  };
}

function planTable(p: Product): Table {
  return {
    caption: `${p.name} plans`,
    head: ["Plan", "Monthly", "Annual", "Billed per", "Best for"],
    rows: p.pricing.plans.map((plan) => [
      plan.name,
      perMonth(plan.priceMonthly, plan.currency),
      plan.priceAnnual === null ? "not disclosed" : money(plan.priceAnnual, plan.currency),
      plan.billingUnit,
      plan.bestFor,
    ]),
  };
}

function ratingTable(p: Product): Table {
  return {
    caption: `${p.name} scores`,
    head: ["Criterion", "Score out of 5"],
    rows: [
      ["Overall", String(p.rating.overall)],
      ["Value for money", String(p.rating.value)],
      ["Ease of use", String(p.rating.easeOfUse)],
      ["Support", String(p.rating.support)],
    ],
  };
}

function planSections(p: Product): Section[] {
  return p.pricing.plans.map((plan) =>
    section(`The ${plan.name} plan`, {
      paragraphs: [
        `${plan.name} is billed per ${plan.billingUnit} at ${perMonth(plan.priceMonthly, plan.currency)}. ` +
          `It is the tier aimed at ${plan.bestFor}.`,
      ],
      bullets: plan.includes,
      facts: [
        `${p.name} ${plan.name} plan: ${perMonth(plan.priceMonthly, plan.currency)}`,
        `${p.name} ${plan.name} billed per: ${plan.billingUnit}`,
        `${p.name} ${plan.name} suited to: ${plan.bestFor}`,
        ...plan.includes.map((item) => `${p.name} ${plan.name} includes: ${item}`),
        ...plan.limits.map((limit) => `${p.name} ${plan.name} ${limit.label}: ${limit.value}`),
      ],
      table:
        plan.limits.length > 0
          ? {
              caption: `${plan.name} limits`,
              head: ["Limit", "Value"],
              rows: plan.limits.map((limit) => [limit.label, limit.value]),
            }
          : undefined,
    }),
  );
}

function faqSections(p: Product): Section[] {
  return p.faq.length === 0
    ? []
    : [
        section("Questions buyers ask", {
          paragraphs: p.faq.flatMap((entry) => [entry.question, entry.answer]),
          facts: faqFacts(p),
        }),
      ];
}

function relatedForProduct(p: Product): RelatedLink[] {
  const links: RelatedLink[] = [
    { label: `${p.name} pricing`, path: `/tools/${p.slug}/pricing`, note: "Plans, limits and what they cost" },
    { label: `${p.name} alternatives`, path: `/tools/${p.slug}/alternatives`, note: "What else to consider" },
  ];
  for (const other of allProducts()) {
    if (other.slug === p.slug) continue;
    if (!p.alternatives.includes(other.slug) && !other.alternatives.includes(p.slug)) continue;
    const pair = [p.slug, other.slug].sort().join("-vs-");
    links.push({
      label: `${p.name} vs ${other.name}`,
      path: `/compare/${pair}`,
      note: "Head-to-head on the dimensions that decide it",
    });
  }
  for (const item of allUseCases()) {
    if (item.picks.some((pick) => pick.product === p.slug)) {
      links.push({ label: item.name, path: `/use-cases/${item.slug}`, note: item.intent });
    }
  }
  return links;
}

// ---------------------------------------------------------------------------
// Archetype composers
// ---------------------------------------------------------------------------

function composeHome(route: Route): ComposedPage {
  const config = siteConfig();
  const products = allProducts();
  const categories = allCategories();
  const cases = allUseCases();

  const facts = products.flatMap((p) => [
    `${p.name} by ${p.vendor}`,
    `${p.name} overall score: ${p.rating.overall} out of 5`,
    priceSummary(p),
    `${p.name} tagline: ${p.tagline}`,
    `${p.name} strength: ${p.pros[0] ?? ""}`,
    `${p.name} weakness: ${p.cons[0] ?? ""}`,
  ]);

  return {
    route,
    title: `${config.name} — ${config.tagline}`,
    metaDescription: config.description,
    h1: config.tagline,
    lede: config.description,
    sections: [
      section("What is on this site", {
        paragraphs: [
          `We cover ${products.length} product${products.length === 1 ? "" : "s"} across ` +
            `${categories.length} categor${categories.length === 1 ? "y" : "ies"}, and ` +
            `${cases.length} decision${cases.length === 1 ? "" : "s"} people actually face when ` +
            `choosing between them. Each record is built from vendor documentation and published ` +
            `pricing, and a named person checks it before it is allowed to go live. Pages that ` +
            `cannot be verified do not get published, and figures we could not confirm read as not ` +
            `disclosed rather than being estimated.`,
        ],
        facts,
        table: {
          caption: "Products covered",
          head: ["Product", "Vendor", "Overall score", "Entry price", "Free tier"],
          rows: products.map((p) => {
            const cheapest = p.pricing.plans
              .filter((plan) => plan.priceMonthly !== null)
              .sort((a, b) => (a.priceMonthly as number) - (b.priceMonthly as number))[0];
            return [
              p.name,
              p.vendor,
              `${p.rating.overall}/5`,
              cheapest ? perMonth(cheapest.priceMonthly, cheapest.currency) : "not disclosed",
              p.pricing.freeTier ? "yes" : "no",
            ];
          }),
        },
      }),

      ...categories.map((entry) =>
        section(entry.name, {
          paragraphs: paragraphs(entry.description),
          facts: [
            `Category: ${entry.name}`,
            `About ${entry.name}: ${entry.description}`,
            ...productsInCategory(entry.slug).map((p) => `${p.name} is in ${entry.name}`),
          ],
        }),
      ),

      section("The short version on each tool", {
        paragraphs: products.map(
          (p) =>
            `${p.name} — ${p.tagline} Scored ${p.rating.overall} out of 5. ` +
            `Its strongest point: ${p.pros[0] ?? "not stated"}. ` +
            `Its biggest weakness: ${p.cons[0] ?? "not stated"}. ${priceSummary(p)}.`,
        ),
        facts: products.flatMap((p) => [
          `${p.name} tagline: ${p.tagline}`,
          `${p.name} overall score: ${p.rating.overall} out of 5`,
          `${p.name} strength: ${p.pros[0] ?? ""}`,
          `${p.name} weakness: ${p.cons[0] ?? ""}`,
          priceSummary(p),
        ]),
      }),

      section("Browse by the decision you are making", {
        paragraphs: cases.map((u) => `${u.name}: ${u.intent}`),
        facts: cases.map((u) => `Use case: ${u.name}: ${u.intent}`),
      }),

      section("How we work", {
        paragraphs: [
          `Every figure traces to a vendor document, every page carries the list of sources it was ` +
            `built from and the date each was checked, and every page is signed off by a named ` +
            `reviewer before it goes live. An automated gate additionally blocks any page that is ` +
            `too thin, or that amounts to another page with a noun swapped. The full process, ` +
            `including what we refuse to publish, is on the methodology page.`,
        ],
        facts: [
          `Site policy: sources cited on every page`,
          `Site policy: named human reviewer approves every page`,
          `Site policy: thin and duplicated pages are blocked from building`,
        ],
      }),
    ],
    breadcrumbs: [{ name: "Home", path: "/" }],
    related: [
      { label: "All tools", path: "/tools", note: "The full index" },
      ...categories.map((c) => ({
        label: `Best ${c.name.toLowerCase()}`,
        path: `/best/${c.slug}`,
        note: "Ranked, with a buying guide",
      })),
      { label: "How we review", path: "/methodology", note: "Sources, scoring and what we will not publish" },
    ],
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeToolsIndex(route: Route): ComposedPage {
  const products = allProducts();
  const facts = products.flatMap((p) => [
    `${p.name} by ${p.vendor}`,
    `${p.name} tagline: ${p.tagline}`,
    priceSummary(p),
    `${p.name} overall score: ${p.rating.overall} out of 5`,
    `${p.name} value score: ${p.rating.value} out of 5`,
    `${p.name} strength: ${p.pros[0] ?? ""}`,
    `${p.name} weakness: ${p.cons[0] ?? ""}`,
  ]);

  return {
    route,
    title: "All tools",
    metaDescription:
      `Every AI coding tool reviewed on this site, with verified pricing, real limits and a ` +
      `score you can trace back to the reasoning behind it.`,
    h1: "Every tool we cover",
    lede:
      `Sorted by overall score. Each entry links to a full review, a pricing breakdown and a list of ` +
      `alternatives. Nothing here is ranked by what a vendor paid us.`,
    sections: [
      section("The index", {
        paragraphs: products.map((p) => {
          const cheapest = p.pricing.plans
            .filter((plan) => plan.priceMonthly !== null)
            .sort((a, b) => (a.priceMonthly as number) - (b.priceMonthly as number))[0];
          return (
            `${p.name} (${p.vendor}) — ${p.tagline} Scored ${p.rating.overall} out of 5 overall and ` +
            `${p.rating.value} out of 5 for value. Strongest point: ${p.pros[0] ?? "not stated"}. ` +
            `Biggest weakness: ${p.cons[0] ?? "not stated"}. ` +
            `Entry price ${cheapest ? perMonth(cheapest.priceMonthly, cheapest.currency) : "not disclosed"}` +
            `${p.pricing.freeTier ? ", free tier available" : ", no free tier"}.`
          );
        }),
        facts,
        table: {
          caption: "All covered products",
          head: ["Product", "Vendor", "Overall", "Value", "Entry price", "Free tier"],
          rows: products.map((p) => {
            const cheapest = p.pricing.plans
              .filter((plan) => plan.priceMonthly !== null)
              .sort((a, b) => (a.priceMonthly as number) - (b.priceMonthly as number))[0];
            return [
              p.name,
              p.vendor,
              `${p.rating.overall}/5`,
              `${p.rating.value}/5`,
              cheapest ? perMonth(cheapest.priceMonthly, cheapest.currency) : "not disclosed",
              p.pricing.freeTier ? "yes" : "no",
            ];
          }),
        },
      }),
      section("Head-to-heads", {
        paragraphs: allComparisons().map((c) => c.decision),
        facts: allComparisons().map((c) => `Comparison ${c.slug}: ${c.decision}`),
      }),
    ],
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
    ],
    related: products.map((p) => ({ label: p.name, path: `/tools/${p.slug}`, note: p.tagline })),
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeProduct(p: Product, route: Route): ComposedPage {
  const sections: Section[] = [
    section("What it is", {
      paragraphs: paragraphs(p.overview),
      facts: productIdentityFacts(p),
    }),
    section("Who it is for", {
      paragraphs: p.bestFor.map((line) => `Worth it if: ${line}`),
      bullets: p.bestFor,
      facts: p.bestFor.map((line) => `${p.name} is a good fit when: ${line}`),
    }),
    section("Who should look elsewhere", {
      paragraphs: p.notFor.map((line) => `Skip it if: ${line}`),
      bullets: p.notFor,
      facts: p.notFor.map((line) => `${p.name} is a poor fit when: ${line}`),
    }),
    section("What it does well", {
      bullets: p.pros,
      facts: p.pros.map((pro) => `${p.name} strength: ${pro}`),
    }),
    section("What it does not", {
      bullets: p.cons,
      facts: p.cons.map((con) => `${p.name} weakness: ${con}`),
    }),
    section("Features", {
      paragraphs: p.features.map((f) => `${f.name} (${f.category}): ${f.description}`),
      facts: featureFacts(p),
      table: {
        caption: `${p.name} features`,
        head: ["Feature", "Category", "What it does"],
        rows: p.features.map((f) => [f.name, f.category, f.description]),
      },
    }),
    section("Specifications", {
      paragraphs: [
        `Numbers below are taken from ${p.vendor} documentation and the published plan pages, and each ` +
          `row cites a source at the foot of this page. Where a figure could not be confirmed it is ` +
          `listed as not disclosed rather than estimated.`,
      ],
      facts: specFacts(p),
      table: specTable(p),
    }),
    section("Integrations", {
      paragraphs: p.integrations.map((i) => `${i.name} (${i.kind}): ${i.status} — ${i.note}`),
      facts: integrationFacts(p),
      table: {
        caption: `${p.name} integrations`,
        head: ["Integration", "Kind", "Support level", "Notes"],
        rows: p.integrations.map((i) => [i.name, i.kind, i.status, i.note]),
      },
    }),
    section("Pricing summary", {
      paragraphs: paragraphs(p.pricing.verdict),
      facts: planFacts(p),
      table: planTable(p),
    }),
    section("How we scored it", {
      paragraphs: [p.rating.rationale],
      facts: ratingFacts(p),
      table: ratingTable(p),
    }),
    ...faqSections(p),
  ];

  return {
    route,
    title: `${p.name} review (${new Date().getFullYear()}): pricing and verdict`,
    metaDescription:
      `${p.name} reviewed against ${p.vendor}'s own documentation. Verified pricing, real limits, ` +
      `${p.pros.length} strengths, ${p.cons.length} weaknesses and a scored verdict.`,
    h1: `${p.name} review`,
    lede: p.tagline,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: p.name, path: `/tools/${p.slug}` },
    ],
    related: relatedForProduct(p),
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composePricing(p: Product, route: Route): ComposedPage {
  const sections: Section[] = [
    section("How it is priced", {
      paragraphs: [
        `${p.name} is sold on a ${p.pricingModel.toLowerCase()} basis. ` +
          `${p.pricing.freeTier ? `There is a free tier. ${p.pricing.freeTierNote ?? ""}`.trim() : "There is no free tier."}`,
      ],
      facts: [
        `${p.name} pricing model: ${p.pricingModel}`,
        `${p.name} free tier available: ${p.pricing.freeTier ? "yes" : "no"}`,
        ...(p.pricing.freeTierNote ? [`${p.name} free tier terms: ${p.pricing.freeTierNote}`] : []),
      ],
    }),
    section("Plans side by side", {
      paragraphs: [
        `${p.pricing.plans.length} tiers are published. The table is the vendor's own plan matrix; the ` +
          `sections that follow break down what each one actually gets you and where the limits bite.`,
      ],
      facts: planFacts(p),
      table: planTable(p),
    }),
    ...planSections(p),
    section("What we think it costs in practice", {
      paragraphs: paragraphs(p.pricing.verdict),
      facts: [
        `${p.name} pricing verdict: ${p.pricing.verdict}`,
        priceSummary(p),
      ],
    }),
    section("Limits worth reading before you commit", {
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
    title: `${p.name} pricing (${new Date().getFullYear()}): plans and limits`,
    metaDescription:
      `All ${p.pricing.plans.length} ${p.name} plans with verified monthly and annual prices, ` +
      `per-${p.pricing.plans[0]?.billingUnit ?? "seat"} billing, and the limits that decide which tier you need.`,
    h1: `${p.name} pricing`,
    lede: priceSummary(p) + `.`,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: p.name, path: `/tools/${p.slug}` },
      { name: "Pricing", path: `/tools/${p.slug}/pricing` },
    ],
    related: [
      { label: `${p.name} review`, path: `/tools/${p.slug}`, note: "The full assessment" },
      { label: `${p.name} alternatives`, path: `/tools/${p.slug}/alternatives`, note: "Cheaper or better fits" },
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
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

/**
 * The alternatives page is a hub, not a deep-content page.
 *
 * It exists to catch "<product> alternatives" and route the reader to the
 * head-to-head that actually answers their question. It deliberately does NOT
 * reproduce the comparison's depth, for a reason the quality gate found rather
 * than one anyone designed in: in a catalog where the products are mutual
 * competitors, every alternatives page ends up describing the same set of
 * products. Making those pages richer made them more alike, not less — three
 * pages that each detailed the other two products scored 100% template
 * similarity and tripped the near-duplicate check.
 *
 * So this page stays focal: why you would leave THIS product, a compact score
 * and price table, one short verdict per alternative, and a link out. The depth
 * lives on `/compare/<pair>`, where each page genuinely covers a different pair.
 */
function composeAlternatives(p: Product, route: Route): ComposedPage {
  const alts = p.alternatives
    .map((slug) => allProducts().find((candidate) => candidate.slug === slug))
    .filter((found): found is Product => found !== undefined);

  const focalEntry = entryPrice(p);

  const sections: Section[] = [
    section(`Why you would leave ${p.name}`, {
      paragraphs: [
        `${p.name} scores ${p.rating.overall} out of 5 overall and ${p.rating.value} out of 5 for ` +
          `value. ${p.rating.rationale}`,
        `The weaknesses we recorded are the only good reason to switch: ${p.cons.join("; ")}. ` +
          `If none of those is what is blocking your team, staying is the cheaper answer — ` +
          `every migration costs real time.`,
      ],
      facts: [
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        `${p.name} value score: ${p.rating.value} out of 5`,
        `${p.name} rating rationale: ${p.rating.rationale}`,
        ...p.cons.map((con) => `${p.name} weakness: ${con}`),
        `${p.name} pricing model: ${p.pricingModel}`,
        priceSummary(p),
      ],
      bullets: p.cons,
    }),

    section(`${alts.length} ${p.name} alternative${alts.length === 1 ? "" : "s"}, at a glance`, {
      paragraphs: [
        `Entry price is the cheapest published tier with a disclosed monthly figure. It is not what ` +
          `a team actually pays, which depends on seat count and usage, but it is the only figure ` +
          `comparable across vendors without a sales call. Each row links to a full head-to-head ` +
          `against ${p.name}.`,
      ],
      facts: [p, ...alts].flatMap((item) => [
        `${item.name} entry price: ${priceSummary(item)}`,
        `${item.name} overall score: ${item.rating.overall} out of 5`,
        `${item.name} pricing model: ${item.pricingModel}`,
      ]),
      table: {
        caption: `${p.name} and its alternatives`,
        head: ["Product", "Overall", "Value", "Entry price", "Free tier"],
        rows: [p, ...alts].map((item) => {
          const entry = entryPrice(item);
          return [
            item === p ? `${item.name} (this page)` : item.name,
            `${item.rating.overall}/5`,
            `${item.rating.value}/5`,
            entry ? perMonth(entry.amount, entry.currency) : "not disclosed",
            item.pricing.freeTier ? "yes" : "no",
          ];
        }),
      },
    }),

    /*
     * One short verdict per alternative, framed as a delta against the focal
     * product. Kept deliberately brief — the substance is on the comparison
     * page, and duplicating it here is what made these pages collapse into one
     * another.
     */
    ...alts.map((alt) => {
      const altEntry = entryPrice(alt);
      const scoreDelta = alt.rating.overall - p.rating.overall;
      const deltaSentence =
        scoreDelta === 0
          ? `Scores the same as ${p.name} at ${alt.rating.overall} out of 5.`
          : `Scores ${Math.abs(scoreDelta).toFixed(1)} ${scoreDelta > 0 ? "higher" : "lower"} than ${p.name} at ${alt.rating.overall} out of 5.`;
      const priceSentence =
        !altEntry || !focalEntry
          ? `No comparable entry price is published for both.`
          : altEntry.amount === focalEntry.amount
            ? `Same entry price as ${p.name}.`
            : `${altEntry.amount < focalEntry.amount ? "Cheaper" : "Dearer"} to start with: ` +
              `${perMonth(altEntry.amount, altEntry.currency)} against ` +
              `${focalEntry ? perMonth(focalEntry.amount, focalEntry.currency) : "undisclosed"}.`;

      return section(`${alt.name}`, {
        paragraphs: [
          `${alt.vendor}'s ${alt.name}: ${alt.tagline} ${deltaSentence} ${priceSentence} ` +
            `The trade-off, in one line — what it gains you: ${alt.pros[0] ?? "not stated"}. ` +
            `What it costs you: ${alt.cons[0] ?? "not stated"}.`,
        ],
        facts: [
          `${alt.name} vendor: ${alt.vendor}`,
          `${alt.name} tagline: ${alt.tagline}`,
          `${alt.name} overall score: ${alt.rating.overall} out of 5`,
          `${alt.name} score delta vs ${p.name}: ${scoreDelta.toFixed(1)}`,
          priceSummary(alt),
          `${alt.name} top strength: ${alt.pros[0] ?? ""}`,
          `${alt.name} top weakness: ${alt.cons[0] ?? ""}`,
        ],
      });
    }),

    section(`When staying with ${p.name} is the right call`, {
      paragraphs: [
        `${p.name} is built for ${p.bestFor[0] ?? "the use cases its vendor describes"}. ` +
          `If that describes your team and none of the weaknesses above is biting, switching buys ` +
          `you a migration and not much else.`,
      ],
      bullets: p.bestFor,
      facts: p.bestFor.map((line) => `${p.name} is a good fit when: ${line}`),
    }),
  ];

  return {
    route,
    title: `${alts.length} ${p.name} alternatives (${new Date().getFullYear()})`,
    metaDescription:
      `${p.name} alternatives compared on verified pricing and scored ratings, with the specific ` +
      `weakness of ${p.name} that each one addresses.`,
    h1: `${p.name} alternatives`,
    lede:
      `We cover ${alts.length} product${alts.length === 1 ? "" : "s"} that compete directly with ` +
      `${p.name}. Each is scored on the same criteria, and the pricing below is from vendor pages.`,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: p.name, path: `/tools/${p.slug}` },
      { name: "Alternatives", path: `/tools/${p.slug}/alternatives` },
    ],
    related: [
      { label: `${p.name} review`, path: `/tools/${p.slug}` },
      ...alts.map((alt) => ({
        label: `${p.name} vs ${alt.name}`,
        path: `/compare/${[p.slug, alt.slug].sort().join("-vs-")}`,
        note: "Full head-to-head",
      })),
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeIntegration(p: Product, integration: NonNullable<ReturnType<typeof getIntegrationPage>>, route: Route): ComposedPage {
  const setup = integration.setup ?? [];
  const limitations = integration.limitations ?? [];
  const statusSentence =
    integration.status === "native"
      ? `${p.vendor} ships and maintains this integration directly.`
      : integration.status === "community"
        ? `This integration is maintained by the community rather than by ${p.vendor}, so support comes from whoever wrote it.`
        : `${p.vendor} does not support this directly.`;

  const sections: Section[] = [
    section(`What the ${integration.name} integration does`, {
      paragraphs: [
        `${p.name} connects to ${integration.name}, which is a ${integration.kind.toLowerCase()} tool. ${integration.note}`,
        statusSentence,
      ],
      facts: [
        `${p.name} ${integration.name} integration status: ${integration.status}`,
        `${p.name} ${integration.name} kind: ${integration.kind}`,
        `${p.name} ${integration.name} detail: ${integration.note}`,
      ],
    }),
    section("How to set it up", {
      paragraphs: [
        `The steps below are the shortest path we could confirm from ${p.vendor} documentation. ` +
          `Where a step depends on your plan or workspace settings, that is called out rather than ` +
          `glossed over.`,
      ],
      bullets: setup,
      facts: setup.map((step, index) => `${p.name} ${integration.name} setup step ${index + 1}: ${step}`),
    }),
    ...(limitations.length > 0
      ? [
          section("What it will not do", {
            bullets: limitations,
            facts: limitations.map(
              (limit) => `${p.name} ${integration.name} limitation: ${limit}`,
            ),
          }),
        ]
      : []),
    section(`Where ${integration.name} fits with ${p.name}`, {
      paragraphs: [
        `${p.name} is a ${p.pricingModel.toLowerCase()} product scoring ${p.rating.overall} out of 5 ` +
          `overall. ${integration.name} support is one of ${p.integrations.length} integrations we have ` +
          `recorded for it. If this integration is a hard requirement, check the plan you are buying: ` +
          `access to it is not always uniform across tiers.`,
      ],
      facts: [
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        `${p.name} pricing model: ${p.pricingModel}`,
        `${p.name} total integrations recorded: ${p.integrations.length}`,
        ...p.integrations.map((i) => `${p.name} supports ${i.name}: ${i.status}`),
      ],
      table: {
        caption: `All ${p.name} integrations`,
        head: ["Integration", "Kind", "Support"],
        rows: p.integrations.map((i) => [i.name, i.kind, i.status]),
      },
    }),
  ];

  return {
    route,
    title: `${p.name} + ${integration.name}: setup and limits`,
    metaDescription:
      `Does ${p.name} work with ${integration.name}? ${integration.status} support, the setup steps, ` +
      `and the limitations we could confirm from ${p.vendor} documentation.`,
    h1: `${p.name} ${integration.name} integration`,
    lede: `${integration.status === "none" ? "Not supported" : integration.status === "native" ? "Natively supported" : "Community supported"} — ${integration.note}`,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: p.name, path: `/tools/${p.slug}` },
      { name: integration.name, path: route.path },
    ],
    related: [
      { label: `${p.name} review`, path: `/tools/${p.slug}` },
      { label: `${p.name} pricing`, path: `/tools/${p.slug}/pricing` },
      ...p.integrations
        .filter((i) => i.name !== integration.name)
        .slice(0, 4)
        .map((i) => ({ label: `${p.name} and ${i.name}`, path: `/tools/${p.slug}/integrations/${slugify(i.name)}` })),
    ],
    sources: p.sources,
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeComparison(entry: Comparison, route: Route): ComposedPage {
  const [slugA, slugB] = entry.products;
  const a = allProducts().find((p) => p.slug === slugA);
  const b = allProducts().find((p) => p.slug === slugB);
  if (!a || !b) throw new Error(`Comparison ${entry.slug} references a product that is not publishable`);

  const winnerName = (winner: string) =>
    winner === "tie" ? "Neither — this one is a tie" : (winner === a.slug ? a.name : b.name);

  const specLabels = [...new Set([...a.specs.map((s) => s.label), ...b.specs.map((s) => s.label)])];
  const specValue = (p: Product, label: string) => p.specs.find((s) => s.label === label)?.value ?? "not disclosed";

  const sections: Section[] = [
    section("The decision in front of you", {
      paragraphs: [entry.decision, entry.summary],
      facts: [
        `Comparison decision: ${entry.decision}`,
        `Comparison summary: ${entry.summary}`,
        `${a.name} vendor: ${a.vendor}`,
        `${b.name} vendor: ${b.vendor}`,
        `${a.name} overall score: ${a.rating.overall} out of 5`,
        `${b.name} overall score: ${b.rating.overall} out of 5`,
      ],
    }),
    section("Who wins on what", {
      paragraphs: entry.dimensions.map(
        (dimension) =>
          `${dimension.name} — ${winnerName(dimension.winner)}. ${dimension.reasoning}`,
      ),
      facts: entry.dimensions.map(
        (dimension) =>
          `${a.name} vs ${b.name} on ${dimension.name}: ${winnerName(dimension.winner)} — ${dimension.reasoning}`,
      ),
      table: {
        caption: "Verdict by dimension",
        head: ["Dimension", "Winner", "Why"],
        rows: entry.dimensions.map((dimension) => [
          dimension.name,
          winnerName(dimension.winner),
          dimension.reasoning,
        ]),
      },
    }),
    section("Prices and plans", {
      paragraphs: [
        `${priceSummary(a)}. ${priceSummary(b)}. The two use different pricing models — ${a.name} is ` +
          `${a.pricingModel.toLowerCase()} while ${b.name} is ${b.pricingModel.toLowerCase()} — so the ` +
          `monthly figures below are not the whole story and the billing unit matters as much as the number.`,
      ],
      facts: [
        priceSummary(a),
        priceSummary(b),
        `${a.name} pricing model: ${a.pricingModel}`,
        `${b.name} pricing model: ${b.pricingModel}`,
        ...a.pricing.plans.map((plan) => `${a.name} ${plan.name}: ${perMonth(plan.priceMonthly, plan.currency)}`),
        ...b.pricing.plans.map((plan) => `${b.name} ${plan.name}: ${perMonth(plan.priceMonthly, plan.currency)}`),
      ],
      table: {
        caption: "Plan comparison",
        head: ["Product", "Plan", "Monthly", "Billed per", "Best for"],
        rows: [
          ...a.pricing.plans.map((plan) => [
            a.name,
            plan.name,
            perMonth(plan.priceMonthly, plan.currency),
            plan.billingUnit,
            plan.bestFor,
          ]),
          ...b.pricing.plans.map((plan) => [
            b.name,
            plan.name,
            perMonth(plan.priceMonthly, plan.currency),
            plan.billingUnit,
            plan.bestFor,
          ]),
        ],
      },
    }),
    section("Specifications side by side", {
      paragraphs: [
        "Every figure below is from the vendor's own documentation. A cell reading not disclosed means " +
          "we could not confirm it, not that the capability is absent.",
      ],
      facts: specLabels.flatMap((label) => [
        `${a.name} ${label}: ${specValue(a, label)}`,
        `${b.name} ${label}: ${specValue(b, label)}`,
      ]),
      table: {
        caption: `${a.name} vs ${b.name} specifications`,
        head: ["Specification", a.name, b.name],
        rows: specLabels.map((label) => [label, specValue(a, label), specValue(b, label)]),
      },
    }),
    section(`Choose ${a.name} if`, {
      bullets: entry.chooseFirstIf,
      facts: entry.chooseFirstIf.map((line) => `Choose ${a.name} when: ${line}`),
    }),
    section(`Choose ${b.name} if`, {
      bullets: entry.chooseSecondIf,
      facts: entry.chooseSecondIf.map((line) => `Choose ${b.name} when: ${line}`),
    }),
    section("Scores", {
      paragraphs: [
        `${a.name}: ${a.rating.rationale}`,
        `${b.name}: ${b.rating.rationale}`,
      ],
      facts: [...ratingFacts(a), ...ratingFacts(b)],
      table: {
        caption: "Score comparison",
        head: ["Criterion", a.name, b.name],
        rows: [
          ["Overall", String(a.rating.overall), String(b.rating.overall)],
          ["Value for money", String(a.rating.value), String(b.rating.value)],
          ["Ease of use", String(a.rating.easeOfUse), String(b.rating.easeOfUse)],
          ["Support", String(a.rating.support), String(b.rating.support)],
        ],
      },
    }),
  ];

  return {
    route,
    title: `${a.name} vs ${b.name}: which one? (${new Date().getFullYear()})`,
    metaDescription:
      `${a.name} vs ${b.name} compared across ${entry.dimensions.length} dimensions with verified ` +
      `pricing, side-by-side specs and a clear recommendation for each kind of team.`,
    h1: `${a.name} vs ${b.name}`,
    lede: entry.decision,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Compare", path: "/" },
      { name: `${a.name} vs ${b.name}`, path: route.path },
    ],
    related: [
      { label: `${a.name} review`, path: `/tools/${a.slug}` },
      { label: `${b.name} review`, path: `/tools/${b.slug}` },
      { label: `${a.name} pricing`, path: `/tools/${a.slug}/pricing` },
      { label: `${b.name} pricing`, path: `/tools/${b.slug}/pricing` },
    ],
    sources: [...entry.sources, ...a.sources, ...b.sources],
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeUseCase(entry: UseCase, route: Route): ComposedPage {
  const picks = entry.picks
    .map((pick) => ({ pick, product: allProducts().find((p) => p.slug === pick.product) }))
    .filter((item): item is { pick: { product: string; why: string }; product: Product } => item.product !== undefined);

  const sections: Section[] = [
    section("What you are trying to do", {
      paragraphs: [entry.intent, ...paragraphs(entry.body)],
      facts: [`Use case: ${entry.name}`, `Intent: ${entry.intent}`],
    }),
    section("What to judge tools on", {
      bullets: entry.criteria,
      facts: entry.criteria.map((criterion) => `${entry.name} criterion: ${criterion}`),
    }),
    section("What we would use", {
      paragraphs: picks.map(
        ({ pick, product: p }) =>
          `${p.name} (${p.vendor}, ${p.rating.overall}/5 overall): ${pick.why} ${priceSummary(p)}.`,
      ),
      facts: picks.flatMap(({ pick, product: p }) => [
        `${entry.name} pick: ${p.name} — ${pick.why}`,
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        priceSummary(p),
      ]),
      table: {
        caption: `Tools for ${entry.name}`,
        head: ["Rank", "Tool", "Vendor", "Overall", "Entry price", "Why"],
        rows: picks.map(({ pick, product: p }, index) => {
          const cheapest = p.pricing.plans
            .filter((plan) => plan.priceMonthly !== null)
            .sort((x, y) => (x.priceMonthly as number) - (y.priceMonthly as number))[0];
          return [
            String(index + 1),
            p.name,
            p.vendor,
            `${p.rating.overall}/5`,
            cheapest ? perMonth(cheapest.priceMonthly, cheapest.currency) : "not disclosed",
            pick.why,
          ];
        }),
      },
    }),
  ];

  return {
    route,
    title: `Best AI tools for ${entry.name.toLowerCase()} (${new Date().getFullYear()})`,
    metaDescription:
      `${entry.name}: the criteria that decide it, and which of the ${picks.length} tools we cover ` +
      `actually holds up, with verified pricing for each.`,
    h1: `Best AI coding tools for ${entry.name.toLowerCase()}`,
    lede: entry.intent,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Use cases", path: "/" },
      { name: entry.name, path: route.path },
    ],
    related: picks.map(({ product: p }) => ({
      label: `${p.name} review`,
      path: `/tools/${p.slug}`,
      note: p.tagline,
    })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeCategoryPage(entry: Category, route: Route): ComposedPage {
  const inCategory = productsInCategory(entry.slug);

  const sections: Section[] = [
    section("What this category covers", {
      paragraphs: paragraphs(entry.description),
      facts: [`Category: ${entry.name}`, ...inCategory.map((p) => `${p.name} by ${p.vendor}`)],
    }),
    section("How to choose", {
      paragraphs: paragraphs(entry.buyingGuide),
      facts: [`Buying guide for ${entry.name}: ${entry.buyingGuide}`],
    }),
    section(`Every ${entry.name.toLowerCase()} we cover`, {
      paragraphs: inCategory.map(
        (p) => `${p.name} (${p.rating.overall}/5): ${p.tagline} ${priceSummary(p)}.`,
      ),
      facts: inCategory.flatMap((p) => [
        `${p.name} overall score: ${p.rating.overall} out of 5`,
        `${p.name} tagline: ${p.tagline}`,
        priceSummary(p),
        `${p.name} rating rationale: ${p.rating.rationale}`,
      ]),
      table: {
        caption: `Ranked ${entry.name}`,
        head: ["Rank", "Tool", "Vendor", "Overall", "Value", "Entry price"],
        rows: inCategory.map((p, index) => {
          const cheapest = p.pricing.plans
            .filter((plan) => plan.priceMonthly !== null)
            .sort((x, y) => (x.priceMonthly as number) - (y.priceMonthly as number))[0];
          return [
            String(index + 1),
            p.name,
            p.vendor,
            `${p.rating.overall}/5`,
            `${p.rating.value}/5`,
            cheapest ? perMonth(cheapest.priceMonthly, cheapest.currency) : "not disclosed",
          ];
        }),
      },
    }),
    section("Head-to-heads", {
      bullets: allComparisons()
        .filter((c) => c.products.every((slug) => inCategory.some((p) => p.slug === slug)))
        .map((c) => `${c.slug.replaceAll("-", " ")} — ${c.decision}`),
      facts: allComparisons()
        .filter((c) => c.products.every((slug) => inCategory.some((p) => p.slug === slug)))
        .map((c) => `Comparison ${c.slug}: ${c.decision}`),
    }),
  ];

  return {
    route,
    title: `Best ${entry.name.toLowerCase()} (${new Date().getFullYear()})`,
    metaDescription:
      `${inCategory.length} ${entry.name.toLowerCase()} ranked on verified pricing, real limits and ` +
      `scored criteria — plus a buying guide for picking between the three shapes of tool.`,
    h1: `Best ${entry.name.toLowerCase()}`,
    lede: `We cover ${inCategory.length} ${entry.name.toLowerCase()}, scored on the same criteria and priced from vendor pages.`,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: entry.name, path: route.path },
    ],
    related: inCategory.map((p) => ({ label: `${p.name} review`, path: `/tools/${p.slug}` })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

function composeQuestionPage(entry: Question, route: Route): ComposedPage {
  const referenced = entry.products
    .map((slug) => allProducts().find((p) => p.slug === slug))
    .filter((found): found is Product => found !== undefined);

  const sections: Section[] = [
    section("Short answer", {
      paragraphs: [entry.shortAnswer],
      facts: [`Question: ${entry.question}`, `Short answer: ${entry.shortAnswer}`],
    }),
    section("In detail", {
      paragraphs: paragraphs(entry.body),
      facts: [`Full answer to ${entry.question}: ${entry.body}`],
    }),
    ...(referenced.length > 0
      ? [
          section("Tools this applies to", {
            paragraphs: referenced.map(
              (p) => `${p.name} (${p.vendor}): ${p.tagline} ${priceSummary(p)}.`,
            ),
            facts: referenced.flatMap((p) => [
              `${p.name} vendor: ${p.vendor}`,
              `${p.name} tagline: ${p.tagline}`,
              priceSummary(p),
              `${p.name} overall score: ${p.rating.overall} out of 5`,
            ]),
          }),
        ]
      : []),
  ];

  return {
    route,
    title: entry.question,
    metaDescription: entry.shortAnswer,
    h1: entry.question,
    lede: entry.shortAnswer,
    sections,
    breadcrumbs: [
      { name: "Home", path: "/" },
      { name: "Questions", path: "/" },
      { name: entry.question, path: route.path },
    ],
    related: referenced.map((p) => ({ label: `${p.name} review`, path: `/tools/${p.slug}` })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

function finalize(page: Omit<ComposedPage, "bodyText" | "facts">): ComposedPage {
  const parts: string[] = [page.h1, page.lede];
  const facts: string[] = [];

  for (const part of page.sections) {
    parts.push(part.heading, ...part.paragraphs);
    if (part.bullets) parts.push(...part.bullets);
    if (part.table) {
      parts.push(part.table.caption ?? "", ...part.table.head, ...part.table.rows.flat());
    }
    facts.push(...part.facts);
  }

  return {
    ...page,
    bodyText: parts.filter((part) => part.length > 0).join("\n"),
    facts,
  };
}

/**
 * Compose the page for a route.
 *
 * Returns `undefined` when the route's backing record is not publishable. This
 * should not happen for routes from `publishableRoutes`, and the caller in the
 * route layer turns it into a 404 — which is the correct outcome, because an
 * unapproved page must not render at all.
 */
export function composePage(route: Route): ComposedPage | undefined {
  const archetype: Archetype = route.archetype;
  const [slug] = route.entities;

  switch (archetype) {
    case "home":
      return finalize(composeHome(route));
    case "tools-index":
      return finalize(composeToolsIndex(route));

    case "product": {
      const p = slug ? getProduct(slug) : undefined;
      return p ? finalize(composeProduct(p, route)) : undefined;
    }
    case "pricing": {
      const p = slug ? getProduct(slug) : undefined;
      return p ? finalize(composePricing(p, route)) : undefined;
    }
    case "alternatives": {
      const p = slug ? getProduct(slug) : undefined;
      return p ? finalize(composeAlternatives(p, route)) : undefined;
    }
    case "integration": {
      const p = slug ? getProduct(slug) : undefined;
      const integrationSlug = route.path.split("/").pop();
      const integration = p && integrationSlug ? getIntegrationPage(p, integrationSlug) : undefined;
      return p && integration ? finalize(composeIntegration(p, integration, route)) : undefined;
    }
    case "comparison": {
      const entry = route.path.split("/").pop();
      const found = entry ? getComparison(entry) : undefined;
      return found ? finalize(composeComparison(found, route)) : undefined;
    }
    case "use-case": {
      const entry = route.path.split("/").pop();
      const found = entry ? getUseCase(entry) : undefined;
      return found ? finalize(composeUseCase(found, route)) : undefined;
    }
    case "category": {
      const entry = route.path.split("/").pop();
      const found = entry ? getCategory(entry) : undefined;
      return found ? finalize(composeCategoryPage(found, route)) : undefined;
    }
    case "question": {
      const entry = route.path.split("/").pop();
      const found = entry ? getQuestion(entry) : undefined;
      return found ? finalize(composeQuestionPage(found, route)) : undefined;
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
