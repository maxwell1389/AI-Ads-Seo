import { localePrefix, messagesFor, type Locale } from "@/lib/i18n";
import { ctaFor, siteConfig } from "@/lib/store";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader({ locale }: { locale: Locale }) {
  const config = siteConfig();
  const m = messagesFor(locale);
  const prefix = localePrefix(locale);

  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-3">
        <a href={(prefix || "/")} className="font-serif text-lg font-semibold tracking-tight text-ink">
          {config.name}
        </a>
        <nav aria-label="Main" className="flex items-center gap-4 text-sm">
          <a href={`${prefix}/styles`} className="text-ink-soft hover:text-accent">
            {m.navStyles}
          </a>
          <a href={`${prefix}/methodology`} className="text-ink-soft hover:text-accent">
            {m.navMethodology}
          </a>
          <a href={`${prefix}/contact`} className="text-ink-soft hover:text-accent">
            {m.navContact}
          </a>
          <LanguageSwitcher locale={locale} />
          <a
            href={ctaFor(locale).href}
            className="rounded-md bg-accent px-3 py-1.5 font-medium text-paper-raised hover:opacity-90"
          >
            {ctaFor(locale).buttonLabel}
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ locale }: { locale: Locale }) {
  const config = siteConfig();
  const m = messagesFor(locale);
  const prefix = localePrefix(locale);
  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-rule bg-paper-raised">
      <div className="mx-auto max-w-3xl px-5 py-10 text-sm">
        <p className="font-serif text-base text-ink">{config.name}</p>
        <p className="mt-2 max-w-prose text-ink-muted">{m.footerStatement}</p>

        <nav aria-label="Footer" className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
          <a href={`${prefix}/styles`} className="text-ink-soft hover:text-accent">
            {m.navStyles}
          </a>
          <a href={`${prefix}/methodology`} className="text-ink-soft hover:text-accent">
            {m.navMethodology}
          </a>
          <a href={`${prefix}/contact`} className="text-ink-soft hover:text-accent">
            {m.navContact}
          </a>
          <a href="/sitemap.xml" className="text-ink-soft hover:text-accent">
            {m.navSitemap}
          </a>
        </nav>

        {/*
          * The contact email is optional in the schema and unset today: an
          * invented address is worse than none, because an enquiry would vanish
          * into a mailbox nobody reads. So the mailto only renders when config
          * actually carries one.
          */}
        <p className="mt-6 text-xs text-ink-muted">
          © {year} {config.name}.{" "}
          {config.contactEmail ? (
            <>
              {m.footerCorrections}{" "}
              <a href={`mailto:${config.contactEmail}`} className="underline hover:text-accent">
                {config.contactEmail}
              </a>
              .{" "}
            </>
          ) : null}
          {m.footerStale}
        </p>
      </div>
    </footer>
  );
}
