"use client";

import { usePathname } from "next/navigation";
import { localePrefix, messagesFor, parseLocalePath, type Locale } from "@/lib/i18n";

/**
 * Language switcher.
 *
 * A client component for one reason only: the root layout cannot read the
 * current path, and `headers()` would make the whole document dynamic. Reading
 * the pathname on the client keeps every page statically prerendered while
 * still linking to the same page in the other language rather than to its home.
 */
export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const target: Locale = locale === "en" ? "zh" : "en";
  const m = messagesFor(locale);

  const { path } = parseLocalePath(pathname ?? "/");
  const href = `${localePrefix(target)}${path}`;

  return (
    <a
      href={href}
      lang={target === "zh" ? "zh-Hans" : "en"}
      aria-label={m.localeSwitchLabel}
      className="text-ink-muted hover:text-accent"
    >
      {m.localeSwitch}
    </a>
  );
}
