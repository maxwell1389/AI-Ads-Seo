/**
 * Pure SEO string helpers. Isomorphic — no filesystem, no store, safe to
 * import from a client component.
 */

/**
 * Google truncates titles by pixel width (~580px), not character count, so any
 * character limit is an approximation. 65 rather than the oft-quoted 60
 * because every inner page also carries a 12-character brand suffix, and 48
 * characters of descriptive title is not enough for a product name like
 * "GitHub Copilot" plus a qualifier. Being clipped by Google is cosmetic; it is
 * not a ranking signal.
 */
export const TITLE_LIMIT = 65;
/** Snippets are cut around 155–160 characters. */
export const DESCRIPTION_LIMIT = 155;

/**
 * Flatten whitespace and cut to `limit` at a word boundary, adding an ellipsis.
 *
 * Cutting mid-word reads as broken in a SERP, so the cut backs up to the last
 * space unless doing so would lose too much of the allowance.
 */
export function truncate(text: string, limit: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= limit) return flat;

  const slice = flat.slice(0, limit - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > limit * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,;:.\s]+$/, "")}…`;
}

export function absoluteUrl(domain: string, path: string): string {
  const base = domain.replace(/\/+$/, "");
  if (path === "/") return `${base}/`;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * True when the configured domain is still the reserved documentation host.
 *
 * Parsed as a URL and matched on the hostname, because a substring test for
 * ".example.com" misses the bare apex — `https://example.com` has no dot in
 * front of it and would have sailed through as a real domain.
 */
export function isPlaceholderDomain(domain: string): boolean {
  let host: string;
  try {
    host = new URL(domain).hostname.toLowerCase();
  } catch {
    return false;
  }
  return host === "example.com" || host.endsWith(".example.com");
}

/**
 * Hosts that are never a real publishing target.
 *
 * Platform-assigned hosts are throwaway by definition: you deploy to
 * `x.vercel.app` while waiting for a domain, and if robots.txt is open Google
 * indexes it. Moving to the real domain afterwards means duplicate content
 * across two hosts and a 301 migration to undo — for a site that earned nothing
 * on the first one. Reserved documentation hosts and loopback are here for the
 * same reason: nothing good comes from asking a crawler to visit them.
 */
const NON_INDEXABLE_HOSTS = [
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "onrender.com",
  "herokuapp.com",
  "fly.dev",
  "example.com",
  "example.org",
  "example.net",
  "localhost",
  "invalid",
];

/**
 * Whether the configured origin is one a crawler should be pointed at.
 *
 * Fails closed: an empty, malformed or unrecognisable value returns false, so a
 * misconfigured deployment blocks crawling rather than opening it. Subdomains of
 * a real domain are allowed — plenty of sites legitimately live on `docs.` or
 * `zh.` — only the platform hosts themselves are blocked.
 */
export function isIndexableHost(domain: string): boolean {
  let host: string;
  try {
    host = new URL(domain).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === "") return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  if (host.includes(":")) return false; // bare IPv6
  return !NON_INDEXABLE_HOSTS.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}
