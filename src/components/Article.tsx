/**
 * Renders a composed page. Deliberately presentational: every decision about
 * *what* a page says lives in `lib/compose.ts`, so the quality gate and the
 * browser cannot disagree.
 */

import type { ComposedPage, Section } from "@/lib/compose";
import { messagesFor, type Locale } from "@/lib/i18n";
import type { Source } from "@/lib/schema";

function DataTable({ caption, head, rows }: { caption?: string; head: string[]; rows: string[][] }) {
  if (rows.length === 0) return null;
  return (
    <div className="table-scroll">
      <table className="data-table">
        {caption ? <caption>{caption}</caption> : null}
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            // Rows come from composed data, not user input, and carry no stable
            // identifier of their own; index is the correct key here.
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionBlock({ part }: { part: Section }) {
  const hasBody =
    part.paragraphs.length > 0 || (part.bullets && part.bullets.length > 0) || Boolean(part.table);
  if (!hasBody) return null;

  return (
    <section className="border-t border-rule pt-6">
      <h2 className="font-serif text-xl text-ink sm:text-2xl">{part.heading}</h2>

      {part.paragraphs.length > 0 ? (
        <div className="prose-block mt-3">
          {part.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      ) : null}

      {part.bullets && part.bullets.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {part.bullets.map((bullet, index) => (
            <li key={index} className="flex gap-3 text-ink-soft">
              <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {part.table ? (
        <div className="mt-4">
          <DataTable {...part.table} />
        </div>
      ) : null}
    </section>
  );
}

function Breadcrumbs({ items }: { items: ComposedPage["breadcrumbs"] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-x-2 text-sm text-ink-muted">
        {items.map((crumb, index) => (
          <li key={crumb.path + index} className="flex items-center gap-x-2">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {index === items.length - 1 ? (
              <span aria-current="page" className="text-ink-soft">
                {crumb.name}
              </span>
            ) : (
              <a href={crumb.path} className="hover:text-accent hover:underline">
                {crumb.name}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function ReviewStamp({ updatedAt, locale }: { updatedAt?: string; locale: Locale }) {
  const m = messagesFor(locale);
  const date = updatedAt ? new Date(updatedAt) : null;
  const valid = date && !Number.isNaN(date.getTime());
  return (
    <p className="text-sm text-ink-muted">
      {valid
        ? m.reviewStampDated(date.toISOString().slice(0, 10))
        : m.reviewStampUndated}
    </p>
  );
}

function SourceList({ sources, locale }: { sources: Source[]; locale: Locale }) {
  const m = messagesFor(locale);
  if (sources.length === 0) return null;

  // The same vendor page is cited by several records; showing it four times
  // under one heading is noise, not evidence.
  const unique = new Map<string, Source>();
  for (const source of sources) {
    if (!unique.has(source.url)) unique.set(source.url, source);
  }
  const list = [...unique.values()];

  return (
    <aside className="border-t border-rule pt-6" aria-labelledby="sources-heading">
      <h2 id="sources-heading" className="font-serif text-lg text-ink">
        {m.sourcesHeading}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">{m.sourcesNote}</p>
      <ol className="mt-3 space-y-1.5 text-sm">
        {list.map((source) => (
          <li key={source.url} className="flex gap-2">
            <span aria-hidden="true" className="text-ink-muted">
              –
            </span>
            <span>
              <a
                href={source.url}
                rel="nofollow noopener noreferrer"
                target="_blank"
                className="text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent"
              >
                {source.title}
              </a>
              <span className="text-ink-muted">
                {" "}
                · {m.sourcesChecked} {source.accessedAt}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function RelatedLinks({ links, locale }: { links: ComposedPage["related"]; locale: Locale }) {
  const m = messagesFor(locale);
  if (links.length === 0) return null;
  return (
    <nav className="border-t border-rule pt-6" aria-labelledby="related-heading">
      <h2 id="related-heading" className="font-serif text-lg text-ink">
        {m.relatedHeading}
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.path + link.label}>
            <a
              href={link.path}
              className="block rounded-md border border-rule bg-paper-raised px-3 py-2.5 hover:border-accent/40 hover:bg-accent-soft/50"
            >
              <span className="block text-sm font-medium text-ink">{link.label}</span>
              {link.note ? (
                <span className="mt-0.5 block text-xs text-ink-muted">{link.note}</span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The style's photos, rendered as a plain lazy-loaded gallery.
 *
 * Alt text is an attribute, never part of any measured text prop: the quality
 * gate scores the page's prose, and counting alt strings as content would let
 * photography substitute for writing.
 */
function ImageGallery({ images }: { images?: Array<{ src: string; alt: string; href?: string }> }) {
  if (!images || images.length === 0) return null;
  return (
    <section aria-label="Photos" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {images.map((image) => (
        // The same photo path cannot appear twice on one page (it is one row
        // of the seller's gallery), so src is a stable key. With an href the
        // thumbnail is a doorway to the style page (hub pages); without one it
        // is plain photography (style pages).
        <a key={image.src} href={image.href} className={image.href ? "block" : undefined}>
          <img
            src={image.src}
            alt={image.alt}
            loading="lazy"
            className="aspect-square w-full rounded-md border border-rule object-cover"
          />
        </a>
      ))}
    </section>
  );
}

export function Article({ page, children }: { page: ComposedPage; children?: React.ReactNode }) {
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <Breadcrumbs items={page.breadcrumbs} />

      <header className="mb-8">
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">{page.h1}</h1>
        <p className="mt-3 text-lg text-ink-soft">{page.lede}</p>
        <div className="mt-4">
          <ReviewStamp updatedAt={page.updatedAt} locale={page.locale} />
        </div>
      </header>

      <ImageGallery images={page.images} />

      <div className="space-y-8">
        {page.sections.map((part) => (
          <SectionBlock key={part.heading} part={part} />
        ))}
      </div>

      {children}

      <div className="mt-10 space-y-8">
        <RelatedLinks links={page.related} locale={page.locale} />
        <SourceList sources={page.sources} locale={page.locale} />
      </div>
    </article>
  );
}
