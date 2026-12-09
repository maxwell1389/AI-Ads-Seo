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
 *     a second copy of a price or a size run. Facts have exactly one source, so
 *     the English and Chinese pages cannot disagree about what something costs.
 *   - **Keyed by the English source string wherever a stable key exists**
 *     (colours), and count-enforced where it does not (features, FAQ), so a
 *     missing translation is a visible gap rather than a wrong sentence
 *     attached to the right row.
 */
export const ProductLocaleSchema = z.object({
  /**
   * The English `name` carries a garment phrase ("ribbed halter bikini"), which
   * is prose rather than a proper noun, so the Chinese page gets its own.
   * Style numbers inside it stay Latin on purpose.
   */
  name: z.string().min(1),
  tagline: z.string().min(8),
  /**
   * Optional, mirroring the English record: a photo-less style has no design
   * in either language, and `missingTranslations` only demands this field
   * when the English `design` exists. A required field here would force a
   * invented description onto a garment nobody has photographed.
   */
  design: z.string().min(150).optional(),
  /** Positionally aligned with the English `features`; count is enforced. */
  features: z.array(z.string().min(6)).default([]),
  /**
   * Chinese colour names, keyed by their exact English colour string. Keyed
   * rather than positional because reordering the English colour list must not
   * silently attach 玫红 to the black colourway.
   */
  colors: z.record(z.string(), z.string()).default({}),
  /** Matched to the English FAQ by position; count is enforced equal. */
  faq: z.array(z.object({ question: z.string().min(5), answer: z.string().min(30) })).default([]),
});
export type ProductLocale = z.infer<typeof ProductLocaleSchema>;

export const CategoryLocaleSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(80),
  buyingGuide: z.string().min(120),
});
export type CategoryLocale = z.infer<typeof CategoryLocaleSchema>;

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
  /**
   * Optional: an invented address is worse than none, because a buyer's
   * enquiry would vanish into a mailbox nobody reads. When absent, the contact
   * page shows only the verified channels from the record data.
   */
  contactEmail: z.string().email().optional(),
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

export const PhotoSchema = z.object({
  /** Repo-relative path under `public/`. */
  src: z.string().min(1),
  /**
   * What the photo shows, in words. This is the gallery's alt text and the
   * drafter's claim about the image — a reviewer checks the two agree.
   */
  alt: z.string().min(10),
  /** Which of the listed colours this photo shows, when known. */
  colorway: z.string().optional(),
});
export type Photo = z.infer<typeof PhotoSchema>;

export const PriceSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3),
  /** What one unit of price buys: "per piece", "per set". */
  unit: z.string().min(1),
  /** "wholesale" or "retail" — the source sheet's figures are wholesale. */
  basis: z.string().min(1),
});
export type Price = z.infer<typeof PriceSchema>;

export const FaqSchema = z.object({
  question: z.string().min(10),
  answer: z.string().min(60),
});
export type Faq = z.infer<typeof FaqSchema>;

/**
 * One wholesale style — a row of the seller's price sheet plus the photos and
 * the human-reviewed description drafted from them.
 *
 * The schema is deliberately permissive where the source is silent (`design`
 * and `features` are optional, `photos` may be empty): a sparse honest record
 * must stay loadable so a reviewer can see what is missing. The quality gate,
 * not the schema, is what stops a thin page from publishing.
 */
export const ProductSchema = z.object({
  slug: slugSchema,
  name: z.string().min(1),
  /** The seller's style number. Null when the source sheet has none. */
  styleNo: z.string().nullable(),
  category: slugSchema.optional(),
  tagline: z.string().min(20).max(160),
  photos: z.array(PhotoSchema).default([]),
  /** Size run as the seller lists it: "S", "M", "L", "XL". */
  sizes: z.array(z.string().min(1)).min(1),
  /** Colour names in English; the zh block carries the Chinese names. */
  colors: z.array(z.string().min(1)).min(1),
  price: PriceSchema,
  /** Minimum order quantity in the seller's own words. */
  moqNote: z.string().min(10),
  /** Human-reviewed description of the garment, drafted from the photos. */
  design: z.string().min(400).optional(),
  /** Visible design details, each checkable against a photo. */
  features: z.array(z.string().min(10)).default([]),
  faq: z.array(FaqSchema).default([]),

  locales: localesSchema(ProductLocaleSchema),

  sources: z.array(SourceSchema).min(1),
  provenance: ProvenanceSchema,
  review: ReviewSchema,
});
export type Product = z.infer<typeof ProductSchema>;

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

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
