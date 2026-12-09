/**
 * Locale plumbing.
 *
 * Two layers of translation live here and one does not:
 *
 *   - Interface strings (nav, table headers, the review stamp) are in
 *     `MESSAGES` below. They are ours, they are short, and they rarely change.
 *   - Record prose (overviews, verdicts, FAQ answers) lives in each record's
 *     `locales.zh` block, next to the facts it describes, so a reviewer sees
 *     both in one diff.
 *   - Facts are never translated. Prices, limits, URLs and enum values have a
 *     single source and no locale variant, because a site whose whole claim is
 *     "these numbers are checked" cannot afford two copies of a number to
 *     drift apart.
 *
 * Generated prose — section headings, connective sentences, titles — lives in
 * `content-copy.ts`, which follows the same rule.
 *
 * English is the default locale and stays at the root path. Chinese is prefixed
 * with `/zh/`. Keeping both on one domain means they share authority rather
 * than splitting it across a subdomain.
 */

export const LOCALES = ["en", "zh"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/** Path prefix for a locale. The default locale has none, so English URLs stay clean. */
export function localePrefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${locale}`;
}

/** Strip a locale prefix from a path, returning the locale and the bare path. */
export function parseLocalePath(path: string): { locale: Locale; path: string } {
  for (const locale of LOCALES) {
    const prefix = `/${locale}`;
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return { locale, path: path.slice(prefix.length) || "/" };
    }
  }
  return { locale: DEFAULT_LOCALE, path };
}

/** BCP-47 tags, for hreflang alternates and sitemap `alternates.languages`. */
export const HREFLANG: Record<Locale, string> = {
  en: "en",
  zh: "zh-Hans",
};

/** Value for the `lang` attribute on `<html>`. */
export const HTML_LANG: Record<Locale, string> = {
  en: "en",
  zh: "zh-Hans",
};

/**
 * Interface strings.
 *
 * Not `as const`: that would fix each English value as a literal type and then
 * require the Chinese object to contain the English text.
 */
const EN_MESSAGES = {
  navStyles: "Styles",
  navContact: "Contact",
  navMethodology: "Methodology",
  navSitemap: "Sitemap",
  skipToContent: "Skip to content",
  footerStatement:
    "An independent catalog of Huayang Foreign Trade's wholesale swimwear. Every style number, size run, colour list and per-piece price is checked against the seller's own price sheet, and every page is approved by a named human reviewer before it is published. Anything the sheet does not state is left out, never invented.",
  footerCorrections: "Corrections to",
  footerStale:
    "Wholesale prices and stock change; where ours are stale the page says when it was last checked.",
  breadcrumbHome: "Home",
  // Key name kept because compose.ts references it for the styles breadcrumb;
  // the value now labels /styles. Rename only in lockstep with the composer.
  breadcrumbTools: "Styles",
  sourcesHeading: "Sources",
  sourcesNote:
    "Facts on this page are drawn from the following, checked on the date shown. Anything the seller's price sheet does not state is omitted rather than estimated.",
  sourcesChecked: "checked",
  relatedHeading: "Related",
  reviewStampDated: (date: string) => `Last checked by a human reviewer on ${date}.`,
  reviewStampUndated: "Last checked by a human reviewer before publication.",
  ctaHeadingFallback: "Request a quote",
  localeSwitch: "中文",
  localeSwitchLabel: "Switch language",
};

export type Messages = typeof EN_MESSAGES;

/** Typed against `Messages`, so a missing or renamed key is a compile error. */
const ZH_MESSAGES: Messages = {
  navStyles: "款式",
  navContact: "联系我们",
  navMethodology: "核验流程",
  navSitemap: "站点地图",
  skipToContent: "跳到正文",
  footerStatement:
    "本站是华阳外贸泳衣批发目录的独立页面。每个款号、尺码组合、颜色清单和单件价格，发布前都对照卖方自己的价目表逐一核实；每个页面都由具名审核人签核。价目表没有写明的内容一律省略，绝不编造。",
  footerCorrections: "纠错请寄",
  footerStale: "批发价和库存随时在变；页面上会标注最后一次核对价目表的日期。",
  breadcrumbHome: "首页",
  breadcrumbTools: "款式",
  sourcesHeading: "资料来源",
  sourcesNote: "本页事实取自下列来源，核实日期见后。卖方价目表没有写明的内容一律省略，不做估算。",
  sourcesChecked: "核实于",
  relatedHeading: "相关款式",
  reviewStampDated: (date: string) => `最后由人工审核者核对于 ${date}。`,
  reviewStampUndated: "发布前已由人工审核者核对。",
  ctaHeadingFallback: "询价",
  localeSwitch: "English",
  localeSwitchLabel: "切换语言",
};

export const MESSAGES: Record<Locale, Messages> = {
  en: EN_MESSAGES,
  zh: ZH_MESSAGES,
};

export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale];
}
