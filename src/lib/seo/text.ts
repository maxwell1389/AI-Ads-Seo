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

/** True when the configured domain is still the shipped placeholder. */
export function isPlaceholderDomain(domain: string): boolean {
  return domain.includes(".example.com");
}
