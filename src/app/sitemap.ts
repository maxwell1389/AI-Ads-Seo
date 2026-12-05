import type { MetadataRoute } from "next";
import { composedRoutes } from "@/lib/compose";
import { HREFLANG } from "@/lib/i18n";
import { absoluteUrl, isPlaceholderDomain } from "@/lib/seo/text";
import { alternatesFor, siteConfig } from "@/lib/store";
import type { Archetype } from "@/lib/store";

const CHANGE_FREQUENCY: Record<Archetype, "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never"> = {
  home: "weekly",
  "tools-index": "weekly",
  product: "monthly",
  pricing: "monthly",
  alternatives: "monthly",
  integration: "monthly",
  comparison: "monthly",
  "use-case": "monthly",
  category: "monthly",
  question: "yearly",
};

/**
 * The sitemap is derived from the same composed-route list the quality gate
 * walks, so a page cannot be advertised to Google without having passed the
 * gate. Hand-authored trust pages are appended separately below — they are
 * written by a person by definition, so the machine-content gate does not apply.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const config = siteConfig();

  // Shipping a sitemap that points at a reserved placeholder domain is worse
  // than shipping none: it submits a real URL set to Search Console under a
  // host nobody controls.
  if (isPlaceholderDomain(config.domain)) return [];

  const now = new Date();

  const composed: MetadataRoute.Sitemap = composedRoutes().map(({ route, page }) => ({
    url: absoluteUrl(config.domain, route.path),
    lastModified: page.updatedAt ? new Date(page.updatedAt) : now,
    changeFrequency: CHANGE_FREQUENCY[route.archetype],
    priority: route.priority,
    // Sitemap hreflang must agree with the on-page hreflang, or Google treats
    // the signals as contradictory and may ignore both.
    alternates: {
      languages: Object.fromEntries(
        alternatesFor(route.path).map((alternate) => [
          HREFLANG[alternate.locale],
          absoluteUrl(config.domain, alternate.path),
        ]),
      ),
    },
  }));

  const staticPages: MetadataRoute.Sitemap = ["/methodology", "/contact", "/zh/methodology", "/zh/contact"].map(
    (path) => ({
      url: absoluteUrl(config.domain, path),
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    }),
  );

  return [...composed, ...staticPages];
}
