import type { ComposedPage } from "@/lib/compose";
import { jsonLdForPage, jsonLdScript } from "@/lib/seo/metadata";
import type { Product } from "@/lib/schema";
import { Article } from "./Article";
import { CtaBlock } from "./CtaBlock";
import { LeadForm } from "./LeadForm";

/**
 * Archetypes where the reader is close enough to a decision to be asked
 * directly.
 *
 * Everywhere else gets the CTA block alone. A full form on every page — home,
 * index, category — trains readers to scroll past it, and the pages that
 * convert a wholesale buyer are the ones for a specific style number, where
 * someone is weighing an actual order, not browsing the catalog.
 */
const INLINE_FORM_ARCHETYPES = new Set(["style"]);

/**
 * The standard rendering of a composed page: structured data, the article, the
 * conversion block. Routes supply the data; nothing here decides content.
 */
export function PageView({
  page,
  product,
  variant = "auto",
}: {
  page: ComposedPage;
  product?: Product;
  /**
   * "auto" picks by archetype (below). "cta" and "form" force one or the other,
   * which the hand-authored pages use.
   */
  variant?: "auto" | "cta" | "form" | "none";
}) {
  const blocks = jsonLdForPage(page, product);

  const resolved =
    variant === "auto"
      ? INLINE_FORM_ARCHETYPES.has(page.route.archetype)
        ? "form"
        : "cta"
      : variant;

  return (
    <>
      {blocks.map((block, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdScript(block) }}
        />
      ))}
      <Article page={page}>
        {/*
          * The form replaces the CTA rather than sitting under it. Both say
          * "get the evaluation pack"; showing a button that links to a form
          * which is already on the page is a wasted click and reads as a
          * template that was not thought about.
          */}
        {resolved === "cta" ? <CtaBlock locale={page.locale} /> : null}
        {resolved === "form" ? <LeadForm source={page.route.path} locale={page.locale} /> : null}
      </Article>
    </>
  );
}
