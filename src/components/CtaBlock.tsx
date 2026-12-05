import { siteConfig } from "@/lib/store";

/**
 * The conversion block shown on every content page.
 *
 * One offer, repeated, rather than a different pitch per archetype: a reader
 * who has just consumed a page of verified data is deciding whether to trust
 * the site, and a loud per-page sales pitch undermines exactly the trust the
 * page was built to earn.
 */
export function CtaBlock() {
  const config = siteConfig();
  return (
    <aside className="mt-10 rounded-lg border border-rule bg-accent-soft p-5">
      <h2 className="font-serif text-lg text-ink">{config.cta.headline}</h2>
      <p className="mt-2 max-w-prose text-sm text-ink-soft">{config.cta.body}</p>
      <p className="mt-4">
        <a
          href={config.cta.href}
          className="inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-paper-raised hover:opacity-90"
        >
          {config.cta.buttonLabel}
        </a>
      </p>
    </aside>
  );
}
