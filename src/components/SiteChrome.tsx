import { siteConfig } from "@/lib/store";

export function SiteHeader() {
  const config = siteConfig();
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-3">
        <a href="/" className="font-serif text-lg font-semibold tracking-tight text-ink">
          {config.name}
        </a>
        <nav aria-label="Main" className="flex items-center gap-4 text-sm">
          <a href="/tools" className="text-ink-soft hover:text-accent">
            Tools
          </a>
          <a href="/contact" className="text-ink-soft hover:text-accent">
            Contact
          </a>
          <a
            href={config.cta.href}
            className="rounded-md bg-accent px-3 py-1.5 font-medium text-paper-raised hover:opacity-90"
          >
            {config.cta.buttonLabel}
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const config = siteConfig();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-16 border-t border-rule bg-paper-raised">
      <div className="mx-auto max-w-3xl px-5 py-10 text-sm">
        <p className="font-serif text-base text-ink">{config.name}</p>
        <p className="mt-2 max-w-prose text-ink-muted">
          Independent research on AI coding tools. Every figure is traced to a vendor document and
          every page is signed off by a named reviewer before it is published. We do not take money
          from the vendors we cover and we do not run affiliate links on review pages.
        </p>

        <nav aria-label="Footer" className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
          <a href="/tools" className="text-ink-soft hover:text-accent">
            All tools
          </a>
          <a href="/methodology" className="text-ink-soft hover:text-accent">
            How we review
          </a>
          <a href="/contact" className="text-ink-soft hover:text-accent">
            Contact
          </a>
          <a href="/sitemap.xml" className="text-ink-soft hover:text-accent">
            Sitemap
          </a>
        </nav>

        <p className="mt-6 text-xs text-ink-muted">
          © {year} {config.name}. Corrections to{" "}
          <a href={`mailto:${config.contactEmail}`} className="underline hover:text-accent">
            {config.contactEmail}
          </a>
          . Prices and limits change; where ours are stale the page says when it was last checked.
        </p>
      </div>
    </footer>
  );
}
