import { HTML_LANG, type Locale } from "@/lib/i18n";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import "@/app/globals.css";

/**
 * The document shell, shared by both root layouts.
 *
 * Next.js needs one `<html>` per root layout, and the `lang` attribute cannot
 * be derived from route params in a shared parent layout. Rather than duplicate
 * the shell, each locale's layout renders it with its own tag — which is also
 * why switching language is a full navigation rather than a client transition.
 */
export function RootShell({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  return (
    <html lang={HTML_LANG[locale]}>
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-paper-raised"
        >
          {locale === "zh" ? "跳到正文" : "Skip to content"}
        </a>
        <SiteHeader locale={locale} />
        <main id="main">{children}</main>
        <SiteFooter locale={locale} />
      </body>
    </html>
  );
}
