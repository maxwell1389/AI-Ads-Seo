/**
 * Locale consistency.
 *
 * A page tagged `zh` that still contains English sentences is worse than no
 * Chinese page at all. It reads as machine-sloppy to a person, and to a ranking
 * system it is a low-quality page in a locale that now looks low-quality
 * overall — the damage is not confined to the one page.
 *
 * The failure is easy to hit and easy to miss: translating the data-derived
 * prose while leaving the generated connective sentences in English produces a
 * page that looks right at a glance and is half-English on inspection. So the
 * ratio is measured rather than trusted.
 *
 * The check runs in both directions. An `en` page that is mostly Chinese means
 * the locale tag is wrong, which would put Chinese content under an English
 * canonical and an `hreflang="en"` claim.
 */

import type { Locale } from "../i18n.ts";
import { containsCjk } from "./cjk.ts";
import { normalizeTokens } from "./similarity.ts";

export interface LocaleConsistencyResult {
  ok: boolean;
  /** Share of content tokens that are CJK. */
  ratio: number;
  problems: string[];
}

/**
 * Share of content tokens containing CJK.
 *
 * Measured on stopword-filtered tokens, so function words in either language
 * do not skew it. Product names, model names and units legitimately stay Latin
 * on a Chinese page, which is why the bar for `zh` is a majority rather than
 * everything.
 */
export function cjkRatio(text: string): number {
  const tokens = normalizeTokens(text);
  if (tokens.length === 0) return 0;
  const cjkTokens = tokens.filter((token) => containsCjk(token)).length;
  return cjkTokens / tokens.length;
}

export function localeConsistency(
  text: string,
  locale: Locale,
  minCjkRatio: number,
): LocaleConsistencyResult {
  const ratio = cjkRatio(text);
  const percent = (ratio * 100).toFixed(0);
  const floor = (minCjkRatio * 100).toFixed(0);
  const problems: string[] = [];

  if (locale === "zh") {
    if (ratio < minCjkRatio) {
      problems.push(
        `only ${percent}% of content tokens are Chinese (minimum ${floor}%) — ` +
          `untranslated English text remains on a zh page`,
      );
    }
  } else if (ratio > 1 - minCjkRatio) {
    problems.push(
      `${percent}% of content tokens are Chinese (maximum ${100 - Number(floor)}%) — ` +
        `an en page should contain almost none, so the locale tag is probably wrong`,
    );
  }

  return { ok: problems.length === 0, ratio, problems };
}
