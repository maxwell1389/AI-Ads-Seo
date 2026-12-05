import type { Metadata } from "next";
import { LeadForm } from "@/components/LeadForm";
import { siteConfig } from "@/lib/store";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Request the evaluation pack, send a correction, or ask us to cover a tool we have not reviewed yet.",
};

export default function ContactPage() {
  const config = siteConfig();
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <a href="/" className="hover:text-accent hover:underline">
          Home
        </a>
        <span aria-hidden="true" className="px-2">
          /
        </span>
        <span aria-current="page" className="text-ink-soft">
          Contact
        </span>
      </nav>

      <header className="mb-8">
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">Contact</h1>
        <p className="mt-3 text-lg text-ink-soft">
          Three reasons to get in touch: you want the evaluation pack, you found an error, or you
          think we should cover a tool we have not got to yet.
        </p>
      </header>

      <section className="border-t border-rule pt-6">
        <h2 className="font-serif text-xl text-ink">Corrections and coverage requests</h2>
        <p className="mt-2 text-ink-soft">
          Email{" "}
          <a href={`mailto:${config.contactEmail}`} className="text-accent underline">
            {config.contactEmail}
          </a>
          . For a correction, include the page address and the source you are working from — we check
          against primary documentation before changing a published figure. For a coverage request,
          tell us what decision the tool would help you make.
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          Read{" "}
          <a href="/methodology" className="text-accent underline">
            how we review
          </a>{" "}
          first if you want to know what we will and will not publish.
        </p>
      </section>

      <div className="mt-8">
        <LeadForm source="/contact" />
      </div>
    </article>
  );
}
