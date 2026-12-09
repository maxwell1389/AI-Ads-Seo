/**
 * Metadata and JSON-LD construction.
 *
 * Server-only: reads the store. Never import this from a client component.
 *
 * On structured data, one deliberate omission: these pages carry neither
 * `AggregateRating` nor `Review`. This is a wholesale catalog, not a review
 * site — there is no editorial score to mark up, and star markup without
 * genuine user reviews is the kind of structured-data abuse Google issues
 * manual actions for. The `Product` markup therefore states only what the
 * seller's price sheet states: name, photos, and one price.
 */

import type { Metadata } from "next";
import type { ComposedPage } from "../compose.ts";
import type { Product } from "../schema.ts";
import { HREFLANG, localePrefix } from "../i18n.ts";
import { alternatesFor, localizedProducts, localizedProductsInCategory, siteConfig } from "../store.ts";
import { absoluteUrl, truncate, DESCRIPTION_LIMIT, TITLE_LIMIT } from "./text.ts";

type JsonLd = Record<string, unknown>;

export function buildMetadata(page: ComposedPage): Metadata {
  const config = siteConfig();
  const url = absoluteUrl(config.domain, page.route.path);

  // `absolute` rather than a plain string: the root layout declares a
  // `%s | Brand` template, and returning a string here would apply the brand
  // twice. Absolute titles bypass the template.
  const suffix = ` | ${config.name}`;
  const budget = TITLE_LIMIT - suffix.length;
  const title =
    page.route.archetype === "home"
      ? truncate(page.title, TITLE_LIMIT)
      : `${truncate(page.title, budget)}${suffix}`;

  /*
   * hreflang in both directions. Each locale version must point at every other
   * version *and at itself*; omitting the self-reference is the common mistake
   * and it makes Google treat the set as incomplete. Only locales that actually
   * have a published page are listed, so a half-translated catalog does not
   * advertise a URL that 404s.
   */
  const languages: Record<string, string> = {};
  for (const alternate of alternatesFor(page.route.path)) {
    languages[HREFLANG[alternate.locale]] = absoluteUrl(config.domain, alternate.path);
  }
  languages["x-default"] = url;

  return {
    title: { absolute: title },
    description: truncate(page.metaDescription, DESCRIPTION_LIMIT),
    alternates: { canonical: url, languages },
    openGraph: {
      type: "website",
      url,
      siteName: config.name,
      title: truncate(page.title, TITLE_LIMIT),
      description: truncate(page.metaDescription, DESCRIPTION_LIMIT),
      locale: config.locale.replace("-", "_"),
    },
    twitter: {
      card: "summary",
      title: truncate(page.title, TITLE_LIMIT),
      description: truncate(page.metaDescription, DESCRIPTION_LIMIT),
    },
    robots: { index: true, follow: true },
  };
}

export function breadcrumbLd(page: ComposedPage): JsonLd {
  const config = siteConfig();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: page.breadcrumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(config.domain, crumb.path),
    })),
  };
}

export function faqLd(product: Product): JsonLd | null {
  if (product.faq.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: product.faq.map((entry) => ({
      "@type": "Question",
      name: entry.question,
      acceptedAnswer: { "@type": "Answer", text: entry.answer },
    })),
  };
}

/**
 * Product markup for one style page.
 *
 * Every value here traces to the record: name, style number, the price pair
 * from the seller's sheet, and the photos the page actually renders. No rating,
 * no aggregate, no invented fields. `availability` says InStock because the
 * catalog is the seller's list of styles they are currently selling — a style
 * with no stock is removed from the sheet, and removal is what takes the page
 * out of the build.
 */
export function productLd(page: ComposedPage, product: Product): JsonLd {
  const config = siteConfig();
  const images = (page.images ?? []).map((image) =>
    /^https?:\/\//.test(image.src) ? image.src : absoluteUrl(config.domain, image.src),
  );

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(images.length > 0 ? { image: images } : {}),
    ...(product.styleNo ? { sku: product.styleNo } : {}),
    description: truncate(page.metaDescription, DESCRIPTION_LIMIT),
    url: absoluteUrl(config.domain, page.route.path),
    offers: {
      "@type": "Offer",
      priceCurrency: product.price.currency,
      price: product.price.amount,
      availability: "https://schema.org/InStock",
      url: absoluteUrl(config.domain, page.route.path),
    },
  };
}

export function itemListLd(name: string, items: Array<{ name: string; path: string }>): JsonLd {
  const config = siteConfig();
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(config.domain, item.path),
    })),
  };
}

/** Serialise for a <script type="application/ld+json"> tag. */
export function jsonLdScript(data: JsonLd): string {
  // Escape the sequences that would close the script tag or break out of a
  // string literal — JSON.stringify alone does not handle these.
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp("\\u2028", "g"), "\\u2028")
    .replace(new RegExp("\\u2029", "g"), "\\u2029");
}

/**
 * The styles a hub page lists, in the order the page shows them.
 *
 * Taken from the same localized store accessors the composer is given, so the
 * ItemList can never advertise a style the page does not render — a half-
 * translated record is absent from both.
 */
function listedStyles(page: ComposedPage): Array<{ name: string; path: string }> {
  const prefix = localePrefix(page.route.locale);
  const items =
    page.route.archetype === "category"
      ? localizedProductsInCategory(page.route.entities[0]!, page.route.locale)
      : localizedProducts(page.route.locale);
  return items.map((item) => ({ name: item.name, path: `${prefix}/styles/${item.slug}` }));
}

/** All JSON-LD blocks that apply to a composed page, in emission order. */
export function jsonLdForPage(page: ComposedPage, product?: Product): JsonLd[] {
  const config = siteConfig();
  const blocks: JsonLd[] = [breadcrumbLd(page)];

  if (product && page.route.archetype === "style") {
    blocks.push(productLd(page, product));
    const faq = faqLd(product);
    if (faq) blocks.push(faq);
  }

  if (page.route.archetype === "styles-index" || page.route.archetype === "category") {
    const items = listedStyles(page);
    if (items.length > 0) blocks.push(itemListLd(page.h1, items));
  }

  if (page.route.archetype === "home") {
    blocks.push({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: config.name,
      url: absoluteUrl(config.domain, "/"),
      description: config.description,
      publisher: { "@type": "Organization", name: config.name },
    });
  }

  return blocks;
}
