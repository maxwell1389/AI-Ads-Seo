/**
 * Metadata and JSON-LD construction.
 *
 * Server-only: reads the store. Never import this from a client component.
 *
 * On structured data, one deliberate omission: these pages carry `Review`, not
 * `AggregateRating`. We publish a single editorial score per product, and
 * marking that up as an aggregate rating with a count of one is the kind of
 * review-snippet abuse Google issues manual actions for. An editorial review
 * attributed to this site is honest markup and still eligible for stars.
 */

import type { Metadata } from "next";
import type { ComposedPage } from "../compose.ts";
import type { Product } from "../schema.ts";
import { HREFLANG } from "../i18n.ts";
import { alternatesFor, siteConfig } from "../store.ts";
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

export function softwareApplicationLd(product: Product): JsonLd {
  const config = siteConfig();
  const offers = product.pricing.plans.map((plan) => ({
    "@type": "Offer",
    name: `${product.name} ${plan.name}`,
    category: plan.bestFor,
    priceCurrency: plan.currency,
    ...(plan.priceMonthly !== null ? { price: plan.priceMonthly } : {}),
    url: absoluteUrl(config.domain, `/tools/${product.slug}/pricing`),
  }));

  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: product.name,
    applicationCategory: "DeveloperApplication",
    description: truncate(product.tagline, DESCRIPTION_LIMIT),
    url: absoluteUrl(config.domain, `/tools/${product.slug}`),
    sameAs: product.website,
    author: { "@type": "Organization", name: product.vendor },
    offers,
    review: {
      "@type": "Review",
      name: `${product.name} review`,
      reviewBody: product.rating.rationale,
      author: { "@type": "Organization", name: config.name },
      reviewRating: {
        "@type": "Rating",
        ratingValue: product.rating.overall,
        bestRating: 5,
        worstRating: 0,
      },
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

/** All JSON-LD blocks that apply to a composed page, in emission order. */
export function jsonLdForPage(page: ComposedPage, product?: Product): JsonLd[] {
  const config = siteConfig();
  const blocks: JsonLd[] = [breadcrumbLd(page)];

  if (product) {
    blocks.push(softwareApplicationLd(product));
    const faq = faqLd(product);
    if (faq && page.route.archetype === "product") blocks.push(faq);
  }

  if (page.route.archetype === "category" || page.route.archetype === "use-case") {
    blocks.push(
      itemListLd(
        page.h1,
        page.related.map((link) => ({ name: link.label, path: link.path })),
      ),
    );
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
