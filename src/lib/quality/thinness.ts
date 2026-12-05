/**
 * Thin-content detection.
 *
 * A page is thin when it has too little prose, or too little prose *about
 * anything*: the second failure mode is a page that reads at length while
 * rendering almost no facts from the product record behind it. Both are
 * measured here so the check cannot be satisfied by padding.
 */

import { containsCjk, segmentCjk } from "./cjk.ts";

export interface ThinnessInput {
  /** Rendered body copy. Navigation, footer and shared chrome must be excluded. */
  bodyText: string;
  /** Atomic facts pulled from the structured record, one per string. */
  facts: string[];
  minWords: number;
  minFacts: number;
}

export interface ThinnessResult {
  ok: boolean;
  words: number;
  facts: number;
  problems: string[];
}

/**
 * Remove markdown syntax so that markup is not counted as prose.
 *
 * Link labels are kept (they are words a reader sees); image alt text is
 * dropped (it is usually a filename).
 */
export function stripMarkdown(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}[-*+]\s+/gm, " ")
    .replace(/^\s{0,3}>\s?/gm, " ")
    .replace(/[#*_`~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prose length in words.
 *
 * CJK goes through ICU segmentation: whitespace splitting would count an entire
 * Chinese paragraph as one word, so every Chinese page would read as thin no
 * matter how much it actually said. Stopwords are counted here — this measures
 * how much prose a reader gets, not how much of it is distinctive, which is
 * `similarity.ts`'s job.
 */
export function countWords(text: string): number {
  const stripped = stripMarkdown(text);
  if (stripped === "") return 0;
  if (containsCjk(stripped)) return segmentCjk(stripped).length;
  return stripped.split(/\s+/).filter(Boolean).length;
}

/** Case- and whitespace-insensitive identity, so restating a fact adds nothing. */
function normalizeFact(fact: string): string {
  return fact.toLowerCase().replace(/\s+/g, " ").trim();
}

export function assessThinness({ bodyText, facts, minWords, minFacts }: ThinnessInput): ThinnessResult {
  const words = countWords(bodyText);
  const distinctFacts = new Set(facts.map(normalizeFact).filter((f) => f.length > 0));

  const problems: string[] = [];
  if (words < minWords) {
    problems.push(`${words} words of body copy is too thin: needs at least ${minWords}`);
  }
  if (distinctFacts.size < minFacts) {
    problems.push(
      `${distinctFacts.size} distinct data facts rendered: needs at least ${minFacts}`,
    );
  }

  return { ok: problems.length === 0, words, facts: distinctFacts.size, problems };
}
