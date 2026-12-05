/**
 * The quality gate. Import from here; the individual modules are an
 * implementation detail.
 */

export { isPublishable, reviewProblems, REVIEW_STATUSES, type ReviewRecord, type ReviewStatus } from "./review.ts";
export { assessThinness, countWords, stripMarkdown, type ThinnessInput, type ThinnessResult } from "./thinness.ts";
export {
  findNearDuplicates,
  jaccard,
  normalizeTokens,
  shingles,
  templateDominance,
  type DominanceOptions,
  type DominancePage,
  type DominanceResult,
  type DuplicatePair,
  type SiblingPage,
  type SimilarityOptions,
} from "./similarity.ts";
export { findPlaceholders, type PlaceholderHit } from "./placeholders.ts";
export { cjkRatio, localeConsistency, type LocaleConsistencyResult } from "./locale.ts";
export {
  formatQualityReport,
  runQualityChecks,
  type DominanceFinding,
  type DuplicateFinding,
  type PageCheck,
  type QualityPage,
  type QualityReport,
  type QualityThresholds,
} from "./validate.ts";
