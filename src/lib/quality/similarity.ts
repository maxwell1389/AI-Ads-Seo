/**
 * Near-duplicate and template-dominance detection.
 *
 * The failure mode this exists for is the doorway page: one mould, a swapped
 * noun, a hundred URLs. It is worth recording why the obvious metric is the
 * wrong one.
 *
 * n-gram shingling looks like the right tool and is not. Take a 32-word
 * template with the brand name in four places and swap the brand: 16 of the 28
 * five-grams contain it, so only 12 survive. Jaccard comes out at 12/44 = 0.27
 * — a page pair that is functionally identical scores as barely related, and
 * walks straight through the gate. Long shingles punish exactly the small,
 * mechanical edits that characterise template spam.
 *
 * So the default is k=1: a set of normalised content words. Stopwords go first,
 * because they are shared by every template on earth and would otherwise
 * dominate the ratio in both directions. The same clone pair now scores
 * 15/17 = 0.88, and two pages that genuinely say different things score 0.03.
 *
 * CJK is handled by ICU word segmentation in `cjk.ts`, because splitting on
 * non-alphanumerics turns a whole Chinese clause into one token and would make
 * every ratio here read as zero.
 */

import { CJK_STOPWORDS, containsCjk, segmentCjk } from "./cjk.ts";

export interface SiblingPage {
  /** Stable identifier — usually the route path — used in diagnostics. */
  id: string;
  bodyText: string;
}

export interface DuplicatePair {
  a: string;
  b: string;
  similarity: number;
}

export interface SimilarityOptions {
  /** Flag a pair at or above this Jaccard similarity. */
  threshold?: number;
  /** Shingle width. 1 (default) is a bag of content words; see module docs. */
  k?: number;
}

const STOPWORDS = new Set([
  "about", "above", "after", "again", "against", "all", "am", "an", "and", "any",
  "are", "as", "at", "be", "because", "been", "before", "being", "below",
  "between", "both", "but", "by", "can", "cannot", "could", "did", "do", "does",
  "doing", "down", "during", "each", "few", "for", "from", "further", "had",
  "has", "have", "having", "he", "her", "here", "hers", "him", "his", "how", "i",
  "if", "in", "into", "is", "it", "its", "itself", "just", "many", "may", "me",
  "might", "more", "most", "much", "must", "my", "no", "nor", "not", "now", "of",
  "off", "on", "once", "only", "or", "other", "our", "ours", "out", "over",
  "own", "per", "same", "she", "should", "so", "some", "such", "than", "that",
  "the", "their", "theirs", "them", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "we",
  "were", "what", "when", "where", "whether", "which", "while", "who", "whom",
  "why", "will", "with", "within", "without", "would", "you", "your", "yours",
  "a",
]);

/**
 * Lowercased, stopword-filtered content tokens.
 *
 * Two paths: ICU word segmentation for text containing CJK, punctuation
 * splitting otherwise. Single-character tokens are kept only when they are CJK,
 * since 不 and 万 are words while a stray Latin "a" is noise. See `cjk.ts` for
 * why the split is necessary and why negation is not a stopword there.
 */
export function normalizeTokens(text: string): string[] {
  if (containsCjk(text)) {
    return segmentCjk(text).filter(
      (token) =>
        !CJK_STOPWORDS.has(token) &&
        !STOPWORDS.has(token) &&
        (token.length >= 2 || containsCjk(token)),
    );
  }
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/** Distinct k-token shingles in first-seen order. Defaults to a word set. */
export function shingles(text: string, k = 1): Set<string> {
  const tokens = normalizeTokens(text);
  const out = new Set<string>();
  if (k <= 1) {
    for (const token of tokens) out.add(token);
    return out;
  }
  for (let i = 0; i + k <= tokens.length; i++) {
    out.add(tokens.slice(i, i + k).join(" "));
  }
  return out;
}

/**
 * Intersection over union.
 *
 * Returns 0 when either side is empty. Two blank pages are certainly identical,
 * but blankness is a thinness failure and reporting it as duplication too would
 * make the two checks tell the same story twice.
 */
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let intersection = 0;
  for (const token of small) {
    if (large.has(token)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
}

/**
 * Every sibling pair at or above the threshold, worst first.
 *
 * O(n^2) in pages. Fine to a few thousand per archetype; past that, bucket by
 * a cheap sketch before comparing.
 */
export function findNearDuplicates(
  pages: SiblingPage[],
  options: SimilarityOptions = {},
): DuplicatePair[] {
  const { threshold = 0.72, k = 1 } = options;

  const vectors = pages
    .map((page) => ({ id: page.id, tokens: shingles(page.bodyText, k) }))
    .filter((vector) => vector.tokens.size > 0);

  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < vectors.length; i++) {
    for (let j = i + 1; j < vectors.length; j++) {
      const similarity = jaccard(vectors[i]!.tokens, vectors[j]!.tokens);
      if (similarity >= threshold) {
        pairs.push({ a: vectors[i]!.id, b: vectors[j]!.id, similarity });
      }
    }
  }
  return pairs.sort((x, y) => y.similarity - x.similarity);
}

export interface DominancePage {
  id: string;
  /** Share of this page's content words that it shares with most siblings. */
  templateRatio: number;
  sharedTokens: number;
  totalTokens: number;
}

export interface DominanceResult {
  ok: boolean;
  pages: DominancePage[];
  /** False when there were too few pages for a shared word to mean anything. */
  sampled: boolean;
  threshold: number;
}

export interface DominanceOptions {
  /** A word counts as template if it appears in at least this share of pages. */
  commonRatio?: number;
  /** Fail a page whose template share reaches this. */
  maxTemplateRatio?: number;
  /** Below this many pages the ratio carries no signal. */
  minPages?: number;
}

/**
 * How much of each page is mould rather than substance.
 *
 * Complementary to `findNearDuplicates` and cheaper: linear rather than
 * quadratic, and it reports per page instead of per pair, which is what a
 * reviewer needs when deciding what to rewrite.
 */
export function templateDominance(
  pages: SiblingPage[],
  options: DominanceOptions = {},
): DominanceResult {
  const { commonRatio = 0.5, maxTemplateRatio = 0.85, minPages = 3 } = options;

  const vectors = pages
    .map((page) => ({ id: page.id, tokens: new Set(normalizeTokens(page.bodyText)) }))
    .filter((vector) => vector.tokens.size > 0);

  if (vectors.length < minPages) {
    return {
      ok: true,
      sampled: false,
      threshold: maxTemplateRatio,
      pages: pages.map((page) => ({
        id: page.id,
        templateRatio: 0,
        sharedTokens: 0,
        totalTokens: 0,
      })),
    };
  }

  const documentFrequency = new Map<string, number>();
  for (const vector of vectors) {
    for (const token of vector.tokens) {
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  const cutoff = commonRatio * vectors.length;
  const templateTokens = new Set<string>();
  for (const [token, count] of documentFrequency) {
    if (count >= cutoff) templateTokens.add(token);
  }

  const results: DominancePage[] = vectors.map((vector) => {
    let sharedTokens = 0;
    for (const token of vector.tokens) {
      if (templateTokens.has(token)) sharedTokens++;
    }
    return {
      id: vector.id,
      templateRatio: sharedTokens / vector.tokens.size,
      sharedTokens,
      totalTokens: vector.tokens.size,
    };
  });

  return {
    ok: results.every((page) => page.templateRatio < maxTemplateRatio),
    sampled: true,
    threshold: maxTemplateRatio,
    pages: results,
  };
}
