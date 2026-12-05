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
  navTools: "Tools",
  navContact: "Contact",
  navMethodology: "How we review",
  navSitemap: "Sitemap",
  skipToContent: "Skip to content",
  footerStatement:
    "Independent research on AI coding tools. Every figure is traced to a vendor document and every page is signed off by a named reviewer before it is published. We do not take money from the vendors we cover and we do not run affiliate links on review pages.",
  footerCorrections: "Corrections to",
  footerStale:
    "Prices and limits change; where ours are stale the page says when it was last checked.",
  breadcrumbHome: "Home",
  breadcrumbTools: "Tools",
  sourcesHeading: "Sources",
  sourcesNote:
    "Facts on this page are drawn from the following, checked on the date shown. A figure we could not confirm reads “not disclosed” rather than being estimated.",
  sourcesChecked: "checked",
  relatedHeading: "Related",
  reviewStampDated: (date: string) => `Last checked by a human reviewer on ${date}.`,
  reviewStampUndated: "Last checked by a human reviewer before publication.",
  ctaHeadingFallback: "Get the evaluation pack",
  localeSwitch: "中文",
  localeSwitchLabel: "Switch language",
};

export type Messages = typeof EN_MESSAGES;

/** Typed against `Messages`, so a missing or renamed key is a compile error. */
const ZH_MESSAGES: Messages = {
  navTools: "工具",
  navContact: "联系我们",
  navMethodology: "评测方法",
  navSitemap: "站点地图",
  skipToContent: "跳到正文",
  footerStatement:
    "关于 AI 编程工具的独立调研。每一个数字都追溯到厂商官方文档，每一个页面在发布前都经具名审核人签核。我们不收受访厂商的费用，评测页面上也不放联盟链接。",
  footerCorrections: "纠错请寄",
  footerStale: "价格和额度会变；如果我们这里过期了，页面上会标注最后一次核实的时间。",
  breadcrumbHome: "首页",
  breadcrumbTools: "工具",
  sourcesHeading: "资料来源",
  sourcesNote: "本页事实取自下列来源，核实日期见后。无法核实的数字一律标注「未公开」，不做估算。",
  sourcesChecked: "核实于",
  relatedHeading: "相关内容",
  reviewStampDated: (date: string) => `最后由人工审核者核对于 ${date}。`,
  reviewStampUndated: "发布前已由人工审核者核对。",
  ctaHeadingFallback: "获取评测资料包",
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
