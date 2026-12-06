/**
 * The database schema.
 *
 * "Product materials organised into a database" here means: typed JSON files
 * under `data/`, validated by these schemas on every build. Git is the storage
 * engine. That choice is deliberate and worth stating plainly:
 *
 *   - The catalog is small (hundreds of records, not millions) and read-only at
 *     request time. Nothing needs a query planner.
 *   - Every record change is a commit, so `git diff` *is* the human review UI.
 *     A reviewer approving a page is looking at a PR, which is the workflow
 *     that keeps this out of scaled-content-abuse territory.
 *   - Builds stay fully static, so pages are prerendered and there is no
 *     runtime dependency that can serve unreviewed content.
 *
 * If the catalog outgrows this, `store.ts` is the only file that knows records
 * come from the filesystem — swap its internals for Postgres and the rest of
 * the system, gate included, is unchanged.
 */

import { z } from "zod";
import { REVIEW_STATUSES } from "./quality/review.ts";

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

/** Where a fact came from. Required so a reviewer can verify rather than trust. */
export const SourceSchema = z.object({
  title: z.string().min(3),
  url: z.string().min(1),
  /** ISO date, day precision is fine. */
  accessedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "accessedAt must be YYYY-MM-DD"),
});
export type Source = z.infer<typeof SourceSchema>;

export const ReviewSchema = z.object({
  reviewStatus: z.enum(REVIEW_STATUSES),
  reviewedBy: z.string().optional(),
  reviewedAt: z.string().optional(),
  reviewNote: z.string().optional(),
});
export type Review = z.infer<typeof ReviewSchema>;

/** How a record came to exist. Provenance is what makes review tractable. */
export const ProvenanceSchema = z.object({
  /** "human" means written by a person; anything else names the model. */
  draftedBy: z.string().min(1),
  draftedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  /** Prompt or command that produced the draft, when it was generated. */
  promptRef: z.string().optional(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug must be lowercase kebab-case");

// ---------------------------------------------------------------------------
// Localised prose
// ---------------------------------------------------------------------------

/**
 * Translated prose for one record.
 *
 * Two properties are load-bearing and both are enforced by what is absent:
 *
 *   - **No numbers, no URLs, no enums.** There is no field here that could hold
 *     a second copy of a price or a limit. Facts have exactly one source, so
 *     the English and Chinese pages cannot disagree about what something costs.
 *   - **Keyed by the English source string, not by array position.** Reordering
 *     the English `specs` array cannot silently misalign the translation, and a
 *     missing key is a visible gap rather than a wrong sentence attached to the
 *     right row.
 */
export const ProductLocaleSchema = z.object({
  tagline: z.string().min(8),
  overview: z.string().min(150),
  bestFor: z.array(z.string().min(6)).min(2),
  notFor: z.array(z.string().min(6)).default([]),
  pros: z.array(z.string().min(6)).min(3),
  cons: z.array(z.string().min(6)).min(2),
  pricingVerdict: z.string().min(60),
  ratingRationale: z.string().min(40),

  /**
   * Short strings, keyed by their exact English text: spec labels, spec group
   * names, plan billing units, plan inclusions and limit labels. One flat map
   * rather than one per field, because they are all the same kind of thing and
   * the same English string should not need translating twice.
   */
  terms: z.record(z.string(), z.string()).default({}),

  /** Keyed by the English feature name. */
  features: z
    .record(z.string(), z.object({ name: z.string().min(1), description: z.string().min(15) }))
    .default({}),

  /** Keyed by the English integration name. */
  integrations: z
    .record(
      z.string(),
      z.object({
        note: z.string().min(8),
        setup: z.array(z.string().min(8)).optional(),
        limitations: z.array(z.string().min(6)).optional(),
      }),
    )
    .default({}),

  /** Order-independent; matched to the English FAQ by position after sorting. */
  faq: z.array(z.object({ question: z.string().min(5), answer: z.string().min(30) })).default([]),
});
export type ProductLocale = z.infer<typeof ProductLocaleSchema>;

export const ComparisonLocaleSchema = z.object({
  decision: z.string().min(15),
  summary: z.string().min(80),
  /** Keyed by the English dimension name. */
  dimensionReasoning: z.record(z.string(), z.string()).default({}),
  chooseFirstIf: z.array(z.string().min(8)).min(2),
  chooseSecondIf: z.array(z.string().min(8)).min(2),
});
export type ComparisonLocale = z.infer<typeof ComparisonLocaleSchema>;

export const UseCaseLocaleSchema = z.object({
  name: z.string().min(1),
  intent: z.string().min(15),
  body: z.string().min(150),
  criteria: z.array(z.string().min(8)).min(3),
  /** Keyed by product slug. */
  pickWhys: z.record(z.string(), z.string()).default({}),
});
export type UseCaseLocale = z.infer<typeof UseCaseLocaleSchema>;

export const CategoryLocaleSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(80),
  buyingGuide: z.string().min(120),
});
export type CategoryLocale = z.infer<typeof CategoryLocaleSchema>;

export const QuestionLocaleSchema = z.object({
  question: z.string().min(5),
  shortAnswer: z.string().min(30),
  body: z.string().min(150),
});
export type QuestionLocale = z.infer<typeof QuestionLocaleSchema>;

/**
 * A record's translations, keyed by locale.
 *
 * Optional per locale, and an incomplete translation does not produce a
 * half-translated page — the route simply is not emitted. See
 * `missingTranslations` in `translate.ts`.
 */
export function localesSchema<T extends z.ZodTypeAny>(schema: T) {
  return z.object({ zh: schema.optional() }).default({});
}

// ---------------------------------------------------------------------------
// Site configuration
// ---------------------------------------------------------------------------

export const SiteConfigSchema = z.object({
  name: z.string().min(1),
  /** Canonical origin, no trailing slash. Drives sitemap, canonicals and JSON-LD. */
  domain: z.string().min(1),
  tagline: z.string().min(1),
  description: z.string().min(50),
  locale: z.string().min(2),
  /** Who the site is trying to turn into a lead. */
  audience: z.string().min(1),
  cta: z.object({
    headline: z.string().min(1),
    body: z.string().min(1),
    buttonLabel: z.string().min(1),
    /** Where a lead lands. Relative route or absolute URL. */
    href: z.string().min(1),
  }),
  contactEmail: z.string().email(),
  /**
   * Localised overrides for site-level copy. The CTA is the one piece of
   * marketing prose that lives in config rather than in a record, so it needs
   * its own translation path. href is not overridable: it is a route, and the
   * locale prefix is added by the component.
   */
  locales: z
    .object({
      zh: z
        .object({
          tagline: z.string().min(1).optional(),
          description: z.string().min(20).optional(),
          cta: z
            .object({
              headline: z.string().min(1),
              body: z.string().min(1),
              buttonLabel: z.string().min(1),
            })
            .optional(),
        })
        .optional(),
    })
    .default({}),
  /** Per-archetype quality floors. Deliberately data, not constants. */
  quality: z.object({
    minWords: z.number().int().positive(),
    minFacts: z.number().int().positive(),
    duplicateThreshold: z.number().min(0).max(1),
    maxTemplateRatio: z.number().min(0).max(1),
    /**
     * Minimum share of content tokens that must be CJK on a zh page.
     *
     * Not 1.0, because product names, model names and units legitimately stay
     * Latin on a Chinese page. Low enough to allow those, high enough that a
     * page with untranslated English sentences cannot pass.
     */
    minCjkRatio: z.number().min(0).max(1).default(0.6),
    /**
     * Archetype-specific floors, keyed by archetype name.
     *
     * A pricing page and a product hub carry different amounts of prose for
     * the same amount of value: the pricing page is mostly a table. One global
     * number would either let hub pages go thin or force padding into pricing
     * pages, and padding is precisely what the gate is meant to prevent.
     */
    overrides: z
      .record(
        z.string(),
        z.object({
          minWords: z.number().int().positive().optional(),
          minFacts: z.number().int().positive().optional(),
          duplicateThreshold: z.number().min(0).max(1).optional(),
          maxTemplateRatio: z.number().min(0).max(1).optional(),
          /**
           * Required whenever a floor is lowered below the global one. The
           * reason lives next to the number, in version control, where whoever
           * next wonders why this archetype gets special treatment will see it.
           */
          rationale: z.string().min(20).optional(),
        }),
      )
      .optional(),
  }),
});
export type SiteConfig = z.infer<typeof SiteConfigSchema>;

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export const PricingPlanSchema = z.object({
  name: z.string().min(1),
  /**
   * Both fields are a MONTHLY rate, in the plan currency.
   *
   * `priceAnnual` is the effective per-month price when the plan is billed
   * annually — not the annual total. This matches how vendors advertise
   * ("$20/month, or $17/month billed annually") and how buyers read a plan
   * table, and it keeps the two columns directly comparable. Storing an annual
   * total here instead would put $200 under a column headed "annual" next to
   * $20 under "monthly", on a site whose entire claim is that its prices are
   * checked.
   *
   * Null means "not disclosed" — never invent a number.
   */
  priceMonthly: z.number().nonnegative().nullable(),
  priceAnnual: z.number().nonnegative().nullable(),
  currency: z.string().length(3),
  /** What one unit of price buys: "seat", "1k credits", "workspace". */
  billingUnit: z.string().min(1),
  bestFor: z.string().min(1),
  limits: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) })).default([]),
  includes: z.array(z.string().min(1)).min(1),
  url: z.string().min(1),
});
export type PricingPlan = z.infer<typeof PricingPlanSchema>;

export const SpecSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  /** Grouping heading on the spec table, e.g. "Models", "Limits". */
  group: z.string().min(1),
});
export type Spec = z.infer<typeof SpecSchema>;

export const FeatureSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(40),
  category: z.string().min(1),
});
export type Feature = z.infer<typeof FeatureSchema>;

export const IntegrationSchema = z.object({
  name: z.string().min(1),
  /** What kind of thing it connects to: "IDE", "CI", "chat", "storage". */
  kind: z.string().min(1),
  status: z.enum(["native", "community", "none"]),
  /** What the integration does and what to watch out for. */
  note: z.string().min(20),
  /**
   * Concrete setup steps. An integration page is only built when this is
   * present — without it the page is a product name and a sentence, which is
   * exactly the thin doorway page the quality gate exists to block. Making it
   * optional here rather than required means the record stays valid while the
   * route simply does not exist yet.
   */
  setup: z.array(z.string().min(30)).optional(),
  /** Real caveats. The reason to trust the page. */
  limitations: z.array(z.string().min(20)).optional(),
  docsUrl: z.string().optional(),
});
export type Integration = z.infer<typeof IntegrationSchema>;

export const FaqSchema = z.object({
  question: z.string().min(10),
  answer: z.string().min(60),
});
export type Faq = z.infer<typeof FaqSchema>;

export const RatingSchema = z.object({
  overall: z.number().min(0).max(5),
  value: z.number().min(0).max(5),
  easeOfUse: z.number().min(0).max(5),
  support: z.number().min(0).max(5),
  /** The reasoning behind `overall`. A bare number is not a review. */
  rationale: z.string().min(80),
});
export type Rating = z.infer<typeof RatingSchema>;

export const ProductSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  vendor: z.string().min(1),
  category: slugSchema,
  tagline: z.string().min(20).max(160),
  website: z.string().min(1),
  launchedAt: z.string().regex(/^\d{4}(-\d{2})?$/, "launchedAt must be YYYY or YYYY-MM"),
  pricingModel: z.string().min(1),

  /** Human-reviewed prose. This is what makes the hub page more than a table. */
  overview: z.string().min(400),
  /** Who should actually buy this, and who should not. */
  bestFor: z.array(z.string().min(20)).min(2),
  notFor: z.array(z.string().min(20)).default([]),
  pros: z.array(z.string().min(15)).min(3),
  cons: z.array(z.string().min(15)).min(2),

  pricing: z.object({
    freeTier: z.boolean(),
    freeTierNote: z.string().min(20).optional(),
    plans: z.array(PricingPlanSchema).min(1),
    /** What a buyer should actually expect to spend, and why. */
    verdict: z.string().min(120),
  }),

  specs: z.array(SpecSchema).min(5),
  features: z.array(FeatureSchema).min(4),
  integrations: z.array(IntegrationSchema).default([]),
  faq: z.array(FaqSchema).default([]),
  rating: RatingSchema,

  /** Slugs of products this competes with. Used for alternatives + compare. */
  alternatives: z.array(slugSchema).default([]),
  /** Slugs of use cases this product genuinely serves. */
  useCases: z.array(slugSchema).default([]),

  locales: localesSchema(ProductLocaleSchema),

  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type Product = z.infer<typeof ProductSchema>;

// ---------------------------------------------------------------------------
// Use cases, categories, comparisons, questions
// ---------------------------------------------------------------------------

export const UseCaseSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  /** The job to be done, in the searcher's words. */
  intent: z.string().min(40),
  body: z.string().min(400),
  /** What makes a tool good at this — the criteria the recommendations use. */
  criteria: z.array(z.string().min(20)).min(3),
  /** Ranked product slugs with a one-line justification each. */
  picks: z.array(z.object({ product: slugSchema, why: z.string().min(40) })).min(2),
  locales: localesSchema(UseCaseLocaleSchema),
  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type UseCase = z.infer<typeof UseCaseSchema>;

export const CategorySchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  description: z.string().min(200),
  /** How a buyer should narrow this category down. */
  buyingGuide: z.string().min(300),
  locales: localesSchema(CategoryLocaleSchema),
  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type Category = z.infer<typeof CategorySchema>;

/**
 * A head-to-head. The `pair` slug is both product slugs joined by `-vs-` in
 * alphabetical order, so `/compare/a-vs-b` and `/compare/b-vs-a` cannot both
 * exist and split the query.
 */
export const ComparisonSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+-vs-[a-z0-9-]+$/),
  products: z.tuple([slugSchema, slugSchema]),
  /** The decision the searcher is actually trying to make. */
  decision: z.string().min(40),
  summary: z.string().min(200),
  /** Per-dimension winner, with the reason. This is the substance of the page. */
  dimensions: z
    .array(
      z.object({
        name: z.string().min(1),
        winner: z.union([slugSchema, z.literal("tie")]),
        reasoning: z.string().min(60),
      }),
    )
    .min(4),
  /** "Choose A if… / choose B if…" — the part a reader can act on. */
  chooseFirstIf: z.array(z.string().min(20)).min(2),
  chooseSecondIf: z.array(z.string().min(20)).min(2),
  locales: localesSchema(ComparisonLocaleSchema),
  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type Comparison = z.infer<typeof ComparisonSchema>;

/** A standalone question page, for queries too specific for a product FAQ. */
export const QuestionSchema = z.object({
  slug: slugSchema,
  question: z.string().min(15),
  /** Direct answer up front — this is what a featured snippet needs. */
  shortAnswer: z.string().min(60).max(400),
  body: z.string().min(400),
  products: z.array(slugSchema).default([]),
  locales: localesSchema(QuestionLocaleSchema),
  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type Question = z.infer<typeof QuestionSchema>;
