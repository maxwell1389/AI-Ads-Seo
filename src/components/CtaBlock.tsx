import { localePrefix, type Locale } from "@/lib/i18n";
import { siteConfig } from "@/lib/store";

/**
 * The conversion block shown on every content page.
 *
 * One offer, repeated, rather than a different pitch per archetype: a reader
 * who has just consumed a page of verified data is deciding whether to trust
 * the site, and a loud per-page sales pitch undermines exactly the trust the
 * page was built to earn.
 *
 * Copy comes from the site config's locale override when one exists. The href
 * is a route, so the locale prefix is applied here rather than stored twice —
 * two copies of a path is two chances for them to disagree.
 */
export function CtaBlock({ locale }: { locale: Locale }) {
  const config = siteConfig();
  const override = locale === "zh" ? config.locales.zh?.cta : undefined;

  const headline = override?.headline ?? config.cta.headline;
  const body = override?.body ?? config.cta.body;
  const buttonLabel = override?.buttonLabel ?? config.cta.buttonLabel;
  const href = `${localePrefix(locale)}${config.cta.href}`;

  return (
    <aside className="mt-10 rounded-lg border border-rule bg-accent-soft p-5">
      <h2 className="font-serif text-lg text-ink">{headline}</h2>
      <p className="mt-2 max-w-prose text-sm text-ink-soft">{body}</p>
      <p className="mt-4">
        <a
          href={href}
          className="inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-paper-raised hover:opacity-90"
        >
          {buttonLabel}
        </a>
      </p>
    </aside>
  );
}
