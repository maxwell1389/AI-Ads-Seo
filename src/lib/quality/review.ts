/**
 * The human-review gate.
 *
 * Google's scaled-content-abuse policy is technology-neutral: it does not care
 * that a page was drafted by a model, only whether a page exists to serve a
 * real searcher. The one control that actually answers that question is a
 * person deciding, per page, that it should ship.
 *
 * So an approval is only an approval if it is attributable. `reviewStatus:
 * "approved"` with no reviewer and no timestamp is exactly what a generator
 * would write to approve its own output, and it is refused here.
 */

export const REVIEW_STATUSES = ["draft", "approved", "rejected"] as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface ReviewRecord {
  reviewStatus: ReviewStatus;
  reviewedBy?: string;
  /** ISO-8601 timestamp of the human decision. */
  reviewedAt?: string;
  reviewNote?: string;
}

/** Tolerance for clock skew between the reviewer's machine and the build. */
const FUTURE_TOLERANCE_MS = 60_000;

/**
 * Every reason this record is not publishable. Empty means it may ship.
 *
 * Returns at most one status problem: an unrecognised or non-approved status
 * makes the attribution checks meaningless, so they are skipped.
 */
export function reviewProblems(record: ReviewRecord): string[] {
  const problems: string[] = [];

  if (!REVIEW_STATUSES.includes(record.reviewStatus)) {
    return [
      `reviewStatus must be "draft", "approved" or "rejected", got ${JSON.stringify(record.reviewStatus)}`,
    ];
  }

  if (record.reviewStatus !== "approved") {
    return [
      `reviewStatus is ${JSON.stringify(record.reviewStatus)}; only "approved" pages are publishable`,
    ];
  }

  if (typeof record.reviewedBy !== "string" || record.reviewedBy.trim() === "") {
    problems.push("reviewedBy is required for an approved page");
  }

  if (typeof record.reviewedAt !== "string" || record.reviewedAt.trim() === "") {
    problems.push("reviewedAt is required for an approved page");
  } else {
    const parsed = Date.parse(record.reviewedAt);
    if (Number.isNaN(parsed)) {
      problems.push(`reviewedAt is not a parseable ISO date: ${JSON.stringify(record.reviewedAt)}`);
    } else if (parsed > Date.now() + FUTURE_TOLERANCE_MS) {
      problems.push(`reviewedAt is in the future: ${record.reviewedAt}`);
    }
  }

  return problems;
}

/** True only for an approval that a named human made at a real past time. */
export function isPublishable(record: ReviewRecord): boolean {
  return reviewProblems(record).length === 0;
}
