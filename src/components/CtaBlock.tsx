import type { Locale } from "@/lib/i18n";
import { ctaFor } from "@/lib/store";

/**
 * The conversion block shown on content pages that are not close enough to a
 * decision to be asked directly (those get the inline form instead — see
 * `PageView`).
 *
 * One offer, repeated, rather than a different pitch per archetype: a reader who
 * has just consumed a page of verified data is deciding whether to trust the
 * site, and a loud per-page sales pitch undermines exactly the trust the page
 * was built to earn.
 */
export function CtaBlock({ locale }: { locale: Locale }) {
  const cta = ctaFor(locale);

  return (
    <aside className="mt-10 rounded-lg border border-rule bg-accent-soft p-5">
      <h2 className="font-serif text-lg text-ink">{cta.headline}</h2>
      <p className="mt-2 max-w-prose text-sm text-ink-soft">{cta.body}</p>
      <p className="mt-4">
        <a
          href={cta.href}
          className="inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-paper-raised hover:opacity-90"
        >
          {cta.buttonLabel}
        </a>
      </p>
    </aside>
  );
}
