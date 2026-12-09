/**
 * Translation coverage and resolution.
 *
 * The rule this module enforces: **an incomplete translation produces no page,
 * not a half-translated page.** A page whose colour list is Chinese but whose
 * description is English is worse than no Chinese page at all — it reads as
 * machine-sloppy to a human and as low-quality to a ranking system, and it is
 * the kind of thing that gets a whole locale demoted rather than one page.
 *
 * `missingTranslations` is therefore a checklist as much as a gate: its output
 * names every English string that still needs a Chinese rendering, which is
 * exactly what a translator (or a generation prompt) needs.
 */

import { DEFAULT_LOCALE, type Locale } from "./i18n.ts";
import type { Category, Faq, Product, ProductLocale } from "./schema.ts";

/**
 * The slice of a product record that can carry untranslated text.
 *
 * A narrow structural view rather than the full `Product`, so this can be
 * tested without building an entire record and so the fields that matter are
 * visible at a glance. Notably absent: every numeric field — sizes, price,
 * style number. Facts have one source and no locale variant.
 */
export interface TranslatableProduct {
  name: string;
  tagline: string;
  design?: string;
  features: string[];
  colors: string[];
  faq: unknown[];
  locales: { zh?: ProductLocale };
}

export function missingTranslations(product: TranslatableProduct, locale: Locale): string[] {
  if (locale === DEFAULT_LOCALE) return [];

  const zh = product.locales.zh;
  if (!zh) return ["no zh locale block on this record"];

  const missing: string[] = [];

  if (!zh.name.trim()) missing.push("name");
  if (!zh.tagline.trim()) missing.push("tagline");
  // Only demanded when the English record actually carries the prose; a
  // photo-less style has no description in either language.
  if (product.design && !zh.design?.trim()) missing.push("design");
  if (product.features.length && zh.features.length !== product.features.length) {
    missing.push(`features: ${zh.features.length} translated, ${product.features.length} in English`);
  }
  for (const color of product.colors) {
    const value = zh.colors[color];
    if (typeof value !== "string" || value.trim() === "") missing.push(`color: ${color}`);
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
 * composers stay locale-agnostic: they are handed a product whose `design` is
 * already Chinese, and never branch on locale themselves. Every field that is
 * not touched below is a fact — a number, a size, a style number, a photo
 * path — and having no code path that could change it is the whole anti-drift
 * guarantee.
 */

export function localizeProduct(p: Product, locale: Locale): Product {
  if (locale === DEFAULT_LOCALE) return p;
  const zh = p.locales.zh;
  if (!zh) return p;

  return {
    ...p,
    name: zh.name,
    tagline: zh.tagline,
    design: p.design ? zh.design : undefined,
    features: zh.features.length === p.features.length ? zh.features : p.features,
    colors: p.colors.map((color) => zh.colors[color]?.trim() || color),
    faq: localizeFaq(zh, p.faq),
    // slug, styleNo, category, sizes, price, photos, sources and the review
    // block are facts or proper nouns and are deliberately untouched. `name`
    // is the one swapped identifier: its garment phrase is prose, not a noun.
  };
}

export function localizeCategory(c: Category, locale: Locale): Category {
  if (locale === DEFAULT_LOCALE) return c;
  const zh = c.locales.zh;
  if (!zh) return c;
  return { ...c, name: zh.name, description: zh.description, buyingGuide: zh.buyingGuide };
}

// ---------------------------------------------------------------------------
// Coverage for non-product records
// ---------------------------------------------------------------------------

/**
 * Whether a record's locale block is complete enough to publish.
 *
 * For products this delegates to `missingTranslations`. For categories the
 * schema already requires every prose field once a locale block exists, so
 * presence is the whole check.
 */
export function recordMissingTranslations(
  record:
    | { kind: "product"; value: TranslatableProduct }
    | { kind: "other"; value: { locales: { zh?: unknown } } },
  locale: Locale,
): string[] {
  if (locale === DEFAULT_LOCALE) return [];

  switch (record.kind) {
    case "product":
      return missingTranslations(record.value, locale);
    default:
      return record.value.locales.zh ? [] : ["no zh locale block on this record"];
  }
}
