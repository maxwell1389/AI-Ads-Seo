import type { MetadataRoute } from "next";
import { absoluteUrl, isPlaceholderDomain } from "@/lib/seo/text";
import { siteConfig } from "@/lib/store";

export default function robots(): MetadataRoute.Robots {
  const config = siteConfig();

  // If the domain was never configured, block crawling entirely. Letting Google
  // index a placeholder host and then 301-ing it to the real one later wastes
  // crawl budget and can leave the wrong host in the index for months.
  if (isPlaceholderDomain(config.domain)) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: absoluteUrl(config.domain, "/sitemap.xml"),
    host: config.domain,
  };
}
