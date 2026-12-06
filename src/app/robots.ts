import type { MetadataRoute } from "next";
import { absoluteUrl, isIndexableHost } from "@/lib/seo/text";
import { siteConfig } from "@/lib/store";

export default function robots(): MetadataRoute.Robots {
  const config = siteConfig();

  /*
   * Block crawling unless the origin is a real publishing target. Covers both
   * the unconfigured placeholder and the platform host you deploy to while
   * waiting for a domain: indexing a throwaway host and then moving means
   * duplicate content across two origins and a 301 migration to undo.
   */
  if (!isIndexableHost(config.domain)) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: absoluteUrl(config.domain, "/sitemap.xml"),
    host: config.domain,
  };
}
