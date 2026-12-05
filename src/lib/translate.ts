/**
 * Translation coverage and resolution.
 *
 * The rule this module enforces: **an incomplete translation produces no page,
 * not a half-translated page.** A page whose spec table is Chinese but whose
 * column headers are English is worse than no Chinese page at all — it reads as
 * machine-sloppy to a human and as low-quality to a ranking system, and it is
 * the kind of thing that gets a whole locale demoted rather than one page.
 *
 * `missingTranslations` is therefore a checklist as much as a gate: its output
 * names every English string that still needs a Chinese rendering, which is
 * exactly what a translator (or a generation prompt) needs.
 */

import { DEFAULT_LOCALE, type Locale } from "./i18n.ts";
import type {
  Category,
  Comparison,
  Faq,
  Feature,
  Integration,
  Product,
  ProductLocale,
  Question,
  UseCase,
} from "./schema.ts";

/**
 * The slice of a product record that can carry untranslated text.
 *
 * A narrow structural view rather than the full `Product`, so this can be
 * tested without building an entire record and so the fields that matter are
 * visible at a glance. Notably absent: every numeric and URL field. Facts have
 * one source and no locale variant.
 */
export interface TranslatableProduct {
  pricingModel: string;
  specs: Array<{ label: string; group: string; value: string }>;
  features: Array<{ name: string; category: string }>;
  integrations: Array<{ name: string; kind: string; setup?: string[] }>;
  faq: unknown[];
  pricing: {
    freeTier: boolean;
    freeTierNote?: string;
    plans: Array<{
      name: string;
      billingUnit: string;
      bestFor: string;
      includes: string[];
      limits: Array<{ label: string; value: string }>;
    }>;
  };
  locales: { zh?: ProductLocale };
}

/**
 * Whether a value contains English words rather than being a bare number,
 * version string or unit. Those need no translation, and demanding one would
 * bury the real gaps in noise.
 */
function hasEnglishProse(value: string): boolean {
  return /[A-Za-z]{3,}/.test(value);
}

/** Setup steps an integration needs before it earns its own page. */
export const MIN_SETUP_STEPS = 3;

export function missingTranslations(product: TranslatableProduct, locale: Locale): string[] {
  if (locale === DEFAULT_LOCALE) return [];

  const zh = product.locales.zh;
  if (!zh) return ["no zh locale block on this record"];

  const missing: string[] = [];

  const needTerm = (english: string, label: string) => {
    const value = zh.terms[english];
    if (typeof value !== "string" || value.trim() === "") missing.push(`${label}: ${english}`);
  };

  needTerm(product.pricingModel, "pricing model");
  // Required whenever the note exists, not only when a free tier does.
  // `localizeProduct` translates this field unconditionally, so gating the
  // requirement on `freeTier` would let the checker and the renderer disagree
  // about what reaches the page — the exact drift this checklist exists to
  // prevent. A record can legitimately carry a note explaining the *absence*
  // of a free tier, and that note is still prose a reader may see.
  if (product.pricing.freeTierNote) {
    needTerm(product.pricing.freeTierNote, "free tier note");
  }

  for (const spec of product.specs) {
    needTerm(spec.label, "spec label");
    needTerm(spec.group, "spec group");
    if (hasEnglishProse(spec.value)) needTerm(spec.value, `spec value (${spec.label})`);
  }

  for (const plan of product.pricing.plans) {
    needTerm(plan.billingUnit, `plan billing unit (${plan.name})`);
    needTerm(plan.bestFor, `plan best-for (${plan.name})`);
    for (const inclusion of plan.includes) needTerm(inclusion, `plan includes (${plan.name})`);
    for (const limit of plan.limits) {
      needTerm(limit.label, `plan limit label (${plan.name})`);
      if (hasEnglishProse(limit.value)) {
        needTerm(limit.value, `plan limit value (${plan.name}: ${limit.label})`);
      }
    }
  }

  for (const feature of product.features) {
    const translated = zh.features[feature.name];
    if (!translated) missing.push(`feature: ${feature.name}`);
    else if (!translated.description.trim()) missing.push(`feature description: ${feature.name}`);
    needTerm(feature.category, "feature category");
  }

  for (const integration of product.integrations) {
    const translated = zh.integrations[integration.name];
    if (!translated) {
      missing.push(`integration: ${integration.name}`);
      continue;
    }
    if (!translated.note.trim()) missing.push(`integration note: ${integration.name}`);
    needTerm(integration.kind, `integration kind (${integration.name})`);
    // Only required when the English integration pages itself. Otherwise the
    // Chinese hub page would link to a route that does not exist.
    const englishSteps = integration.setup?.length ?? 0;
    const translatedSteps = translated.setup?.length ?? 0;
    if (englishSteps >= MIN_SETUP_STEPS && translatedSteps < MIN_SETUP_STEPS) {
      missing.push(`integration setup steps: ${integration.name}`);
    }
  }

  if (zh.faq.length !== product.faq.length) {
    missing.push(`faq: ${zh.faq.length} translated, ${product.faq.length} in English`);
  }

  return missing;
}

/** True when every translatable string has a rendering. */
export function isFullyTranslated(product: TranslatableProduct, locale: Locale): boolean {
  return missingTranslations(product, locale).length === 0;
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

/**
 * Look up a short term, falling back to the English string.
 *
 * Falling back rather than returning blank keeps a page readable if a term is
 * missed; `missingTranslations` is what prevents that from reaching production.
 */
export function term(zh: ProductLocale | undefined, english: string): string {
  const value = zh?.terms[english];
  return typeof value === "string" && value.trim() !== "" ? value : english;
}

export function localizeFeature(zh: ProductLocale | undefined, feature: Feature): Feature {
  const translated = zh?.features[feature.name];
  if (!translated) return feature;
  return {
    name: translated.name || feature.name,
    description: translated.description || feature.description,
    category: term(zh, feature.category),
  };
}

export function localizeIntegration(
  zh: ProductLocale | undefined,
  integration: Integration,
): Integration {
  const translated = zh?.integrations[integration.name];
  if (!translated) return integration;
  return {
    ...integration,
    kind: term(zh, integration.kind),
    note: translated.note || integration.note,
    setup: translated.setup ?? integration.setup,
    limitations: translated.limitations ?? integration.limitations,
  };
}

/**
 * Localised FAQ.
 *
 * Matched by index, which is the one place this module uses position rather
 * than a key. Questions are natural keys in English but a translated question
 * cannot be looked up by its English original without storing both, and the
 * count is already enforced equal by `missingTranslations` — so a mismatch
 * cannot reach here.
 */
export function localizeFaq(zh: ProductLocale | undefined, faq: Faq[]): Faq[] {
  if (!zh || zh.faq.length !== faq.length) return faq;
  return faq.map((entry, index) => ({
    question: zh.faq[index]!.question,
    answer: zh.faq[index]!.answer,
  }));
}

// ---------------------------------------------------------------------------
// Whole-record localisation
// ---------------------------------------------------------------------------

/*
 * These return the same record type with prose swapped, which is what lets the
 * composers stay locale-agnostic: they are handed a product whose `overview` is
 * already Chinese, and never branch on locale themselves. Every field that is
 * not touched below is a fact — a number, a URL, a plan name, an enum — and
 * having no code path that could change it is the whole anti-drift guarantee.
 */

export function localizeProduct(p: Product, locale: Locale): Product {
  if (locale === DEFAULT_LOCALE) return p;
  const zh = p.locales.zh;
  if (!zh) return p;

  return {
    ...p,
    tagline: zh.tagline,
    overview: zh.overview,
    bestFor: zh.bestFor,
    notFor: zh.notFor,
    pros: zh.pros,
    cons: zh.cons,
    pricing: {
      ...p.pricing,
      freeTierNote: p.pricing.freeTierNote ? term(zh, p.pricing.freeTierNote) : undefined,
      verdict: zh.pricingVerdict,
      plans: p.pricing.plans.map((plan) => ({
        ...plan,
        billingUnit: term(zh, plan.billingUnit),
        bestFor: term(zh, plan.bestFor),
        includes: plan.includes.map((item) => term(zh, item)),
        limits: plan.limits.map((limit) => ({
          label: term(zh, limit.label),
          value: term(zh, limit.value),
        })),
      })),
    },
    specs: p.specs.map((spec) => ({
      ...spec,
      label: term(zh, spec.label),
      value: term(zh, spec.value),
      group: term(zh, spec.group),
    })),
    features: p.features.map((feature) => localizeFeature(zh, feature)),
    integrations: p.integrations.map((integration) => localizeIntegration(zh, integration)),
    faq: localizeFaq(zh, p.faq),
    rating: { ...p.rating, rationale: zh.ratingRationale },
    // name, vendor, slug, category, website, launchedAt, prices, sources and
    // the review block are facts or proper nouns and are deliberately untouched.
  };
}

export function localizeComparison(c: Comparison, locale: Locale): Comparison {
  if (locale === DEFAULT_LOCALE) return c;
  const zh = c.locales.zh;
  if (!zh) return c;
  return {
    ...c,
    decision: zh.decision,
    summary: zh.summary,
    dimensions: c.dimensions.map((dimension) => ({
      ...dimension,
      reasoning: zh.dimensionReasoning[dimension.name]?.trim() || dimension.reasoning,
    })),
    chooseFirstIf: zh.chooseFirstIf,
    chooseSecondIf: zh.chooseSecondIf,
  };
}

export function localizeUseCase(u: UseCase, locale: Locale): UseCase {
  if (locale === DEFAULT_LOCALE) return u;
  const zh = u.locales.zh;
  if (!zh) return u;
  return {
    ...u,
    name: zh.name,
    intent: zh.intent,
    body: zh.body,
    criteria: zh.criteria,
    picks: u.picks.map((pick) => ({
      ...pick,
      why: zh.pickWhys[pick.product]?.trim() || pick.why,
    })),
  };
}

export function localizeCategory(c: Category, locale: Locale): Category {
  if (locale === DEFAULT_LOCALE) return c;
  const zh = c.locales.zh;
  if (!zh) return c;
  return { ...c, name: zh.name, description: zh.description, buyingGuide: zh.buyingGuide };
}

export function localizeQuestion(q: Question, locale: Locale): Question {
  if (locale === DEFAULT_LOCALE) return q;
  const zh = q.locales.zh;
  if (!zh) return q;
  return { ...q, question: zh.question, shortAnswer: zh.shortAnswer, body: zh.body };
}

// ---------------------------------------------------------------------------
// Coverage for non-product records
// ---------------------------------------------------------------------------

/**
 * Whether a record's locale block is complete enough to publish.
 *
 * For products this delegates to `missingTranslations`. For the other record
 * types the schema already requires every prose field once a locale block
 * exists, so the only gaps that can hide are the keyed maps — a comparison
 * dimension with no translated reasoning, or a use-case pick with no
 * translated justification.
 */
export function recordMissingTranslations(
  record:
    | { kind: "product"; value: TranslatableProduct }
    | { kind: "comparison"; value: Comparison }
    | { kind: "useCase"; value: UseCase }
    | { kind: "other"; value: { locales: { zh?: unknown } } },
  locale: Locale,
): string[] {
  if (locale === DEFAULT_LOCALE) return [];

  switch (record.kind) {
    case "product":
      return missingTranslations(record.value, locale);

    case "comparison": {
      const zh = record.value.locales.zh;
      if (!zh) return ["no zh locale block on this record"];
      return record.value.dimensions
        .filter((dimension) => !zh.dimensionReasoning[dimension.name]?.trim())
        .map((dimension) => `dimension reasoning: ${dimension.name}`);
    }

    case "useCase": {
      const zh = record.value.locales.zh;
      if (!zh) return ["no zh locale block on this record"];
      return record.value.picks
        .filter((pick) => !zh.pickWhys[pick.product]?.trim())
        .map((pick) => `pick justification: ${pick.product}`);
    }

    default:
      return record.value.locales.zh ? [] : ["no zh locale block on this record"];
  }
}
