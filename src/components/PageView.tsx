import type { ComposedPage } from "@/lib/compose";
import { jsonLdForPage, jsonLdScript } from "@/lib/seo/metadata";
import type { Product } from "@/lib/schema";
import { Article } from "./Article";
import { CtaBlock } from "./CtaBlock";
import { LeadForm } from "./LeadForm";

/**
 * The standard rendering of a composed page: structured data, the article, the
 * conversion block. Routes supply the data; nothing here decides content.
 */
export function PageView({
  page,
  product,
  variant = "cta",
}: {
  page: ComposedPage;
  product?: Product;
  /** "cta" on content pages, "form" on the contact page, "none" nowhere yet. */
  variant?: "cta" | "form" | "none";
}) {
  const blocks = jsonLdForPage(page, product);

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
        {variant === "cta" ? <CtaBlock locale={page.locale} /> : null}
        {variant === "form" ? <LeadForm source={page.route.path} locale={page.locale} /> : null}
      </Article>
    </>
  );
}
