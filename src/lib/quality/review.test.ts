import { describe, expect, it } from "vitest";
import { isPublishable, reviewProblems } from "./review.ts";

const approved = {
  reviewStatus: "approved" as const,
  reviewedBy: "jane@toolproof.com",
  reviewedAt: "2026-12-01T09:00:00.000Z",
};

describe("isPublishable", () => {
  it("publishes a fully attributed approval", () => {
    expect(isPublishable(approved)).toBe(true);
  });

  it("refuses a draft even when a reviewer is named", () => {
    expect(isPublishable({ ...approved, reviewStatus: "draft" })).toBe(false);
  });

  it("refuses a rejection even when a reviewer is named", () => {
    expect(isPublishable({ ...approved, reviewStatus: "rejected" })).toBe(false);
  });

  // This is the loophole that matters most: an "approved" stamp with no human
  // attached is indistinguishable from the generator approving its own output.
  it("refuses an approval with no reviewer attached", () => {
    expect(isPublishable({ reviewStatus: "approved", reviewedAt: approved.reviewedAt })).toBe(false);
  });

  it("refuses an approval with no review date", () => {
    expect(isPublishable({ reviewStatus: "approved", reviewedBy: "jane" })).toBe(false);
  });

  it("refuses a whitespace-only reviewer", () => {
    expect(isPublishable({ ...approved, reviewedBy: "   " })).toBe(false);
  });

  it("refuses a review date that cannot be parsed", () => {
    expect(isPublishable({ ...approved, reviewedAt: "last tuesday" })).toBe(false);
  });

  it("refuses a review date in the future", () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    expect(isPublishable({ ...approved, reviewedAt: future })).toBe(false);
  });

  it("accepts a review stamped moments ago", () => {
    const justNow = new Date(Date.now() - 30_000).toISOString();
    expect(isPublishable({ ...approved, reviewedAt: justNow })).toBe(true);
  });
});

describe("reviewProblems", () => {
  it("returns nothing for a clean approval", () => {
    expect(reviewProblems(approved)).toEqual([]);
  });

  it("names every missing attribution on a bare approval", () => {
    expect(reviewProblems({ reviewStatus: "approved" })).toEqual([
      "reviewedBy is required for an approved page",
      "reviewedAt is required for an approved page",
    ]);
  });

  it("reports an unrecognised status verbatim", () => {
    expect(reviewProblems({ reviewStatus: "shipped" as never })).toEqual([
      'reviewStatus must be "draft", "approved" or "rejected", got "shipped"',
    ]);
  });

  it("explains why a draft is not publishable", () => {
    expect(reviewProblems({ reviewStatus: "draft" })).toEqual([
      "reviewStatus is \"draft\"; only \"approved\" pages are publishable",
    ]);
  });
});
