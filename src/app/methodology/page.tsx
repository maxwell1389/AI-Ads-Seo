import type { Metadata } from "next";
import { LeadForm } from "@/components/LeadForm";
import { siteConfig } from "@/lib/store";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "How we review",
  description:
    "The process behind every page: primary sources only, named human sign-off, and an automated gate that blocks thin or duplicated pages from being published.",
};

const STEPS = [
  {
    title: "Facts come from the vendor, not from other blogs",
    body: "Prices, limits, model availability and release dates are taken from vendor pricing pages, official documentation and official changelogs. Roundup posts written by other sites are used at most to decide what to go and check. Every record carries the list of URLs it was built from, with the date each was checked, and that list is rendered at the foot of every page.",
  },
  {
    title: "Unknown means unknown",
    body: 'When a figure cannot be confirmed from a primary source it is recorded as not disclosed. We would rather publish a gap than a plausible number. Estimates, industry guesses and figures carried over from an older page are not permitted, and a record that contains them is rejected at review.',
  },
  {
    title: "A named person approves every page before it goes live",
    body: "No page is published on the strength of being written. Each record carries a review status, and only records marked approved — with a reviewer identity and a timestamp attached — are included in the build. An approval with no reviewer recorded is treated as no approval at all, which stops anything from approving its own output.",
  },
  {
    title: "An automated gate blocks thin and duplicated pages",
    body: "Before the site can build, every page is measured. A page must carry a minimum amount of body copy and a minimum number of distinct facts drawn from the underlying record. Pages of the same type are then compared against each other: two pages that amount to the same text with a noun swapped are rejected, and any category of pages where most of the wording is shared boilerplate is rejected as a group. The build fails rather than shipping.",
  },
  {
    title: "We score, and we justify the score",
    body: "Ratings are published for overall, value, ease of use and support, and every overall score comes with written reasoning. A number with no justification behind it tells a reader nothing, and it cannot be checked, so it is not published.",
  },
  {
    title: "Weaknesses are stated as plainly as strengths",
    body: "Every product record lists who should not buy it, alongside who should. A page that only praises a product is not a review, and readers can tell. The same applies to our own scores: where a tool is weak, the page says so and says why.",
  },
];

export default function MethodologyPage() {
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
          How we review
        </span>
      </nav>

      <header className="mb-8">
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">How we review</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {config.name} exists because most tool roundups are written from other tool roundups. This
          is what we do instead, including the parts that are automated and the parts that are not.
        </p>
      </header>

      <ol className="space-y-6">
        {STEPS.map((step, index) => (
          <li key={step.title} className="border-t border-rule pt-5">
            <h2 className="font-serif text-xl text-ink">
              <span className="mr-2 text-ink-muted">{index + 1}.</span>
              {step.title}
            </h2>
            <p className="mt-2 text-ink-soft">{step.body}</p>
          </li>
        ))}
      </ol>

      <section className="mt-10 border-t border-rule pt-6">
        <h2 className="font-serif text-xl text-ink">Corrections</h2>
        <p className="mt-2 text-ink-soft">
          Vendors change pricing without announcing it, and our pages can go stale between reviews.
          If something here is wrong, email{" "}
          <a href={`mailto:${config.contactEmail}`} className="text-accent underline">
            {config.contactEmail}
          </a>{" "}
          with the page address and what you found. Corrections are checked against the primary
          source and the page is re-dated when it changes.
        </p>
      </section>

      <div className="mt-10">
        <LeadForm source="/methodology" />
      </div>
    </article>
  );
}
