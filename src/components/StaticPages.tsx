import type { Metadata } from "next";
import { localePrefix, messagesFor, type Locale } from "@/lib/i18n";
import { siteConfig } from "@/lib/store";
import { LeadForm } from "./LeadForm";

/**
 * Hand-authored trust pages, in both locales.
 *
 * These are not composed from records — they describe the process, not a
 * product — so they are not in `publishableRoutes` and the machine-content gate
 * does not apply to them. They are held to a different standard instead: the
 * process described here has to be the process actually running in `scripts/`
 * and `src/lib/quality/`, or the page is a claim the site does not keep.
 */

const METHODOLOGY = {
  en: {
    title: "How we review",
    metaTitle: "How we review",
    metaDescription:
      "The process behind every page: primary sources only, named human sign-off, and an automated gate that blocks thin or duplicated pages from being published.",
    lede: (name: string) =>
      `${name} exists because most tool roundups are written from other tool roundups. This is what we do instead, including the parts that are automated and the parts that are not.`,
    steps: [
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
        body: "Before the site can build, every page is measured. A page must carry a minimum amount of body copy and a minimum number of distinct facts drawn from the underlying record. Pages of the same type and language are then compared against each other: two pages that amount to the same text with a noun swapped are rejected, and any category of pages where most of the wording is shared boilerplate is rejected as a group. A page tagged Chinese must also actually be in Chinese. The build fails rather than shipping.",
      },
      {
        title: "We score, and we justify the score",
        body: "Ratings are published for overall, value, ease of use and support, and every overall score comes with written reasoning. A number with no justification behind it tells a reader nothing, and it cannot be checked, so it is not published.",
      },
      {
        title: "Weaknesses are stated as plainly as strengths",
        body: "Every product record lists who should not buy it, alongside who should. A page that only praises a product is not a review, and readers can tell. The same applies to our own scores: where a tool is weak, the page says so and says why.",
      },
    ],
    correctionsTitle: "Corrections",
    correctionsBody:
      "Vendors change pricing without announcing it, and our pages can go stale between reviews. If something here is wrong, email us with the page address and what you found. Corrections are checked against the primary source and the page is re-dated when it changes.",
    emailUs: "Email",
  },
  zh: {
    title: "评测方法",
    metaTitle: "评测方法",
    metaDescription:
      "每个页面背后的流程：只采用一手来源、由具名审核人签核，并用自动闸门拦下内容过薄或彼此重复的页面。",
    lede: (name: string) =>
      `${name} 之所以存在，是因为大多数工具排行榜都是从别的排行榜抄来的。下面是我们真正的做法，包括哪些环节是自动的、哪些不是。`,
    steps: [
      {
        title: "数据来自厂商，不来自其他博客",
        body: "价格、限制、可用模型和发布日期，一律取自厂商的价格页面、官方文档和官方更新日志。其他网站写的排行榜最多只用来提示我们该去核实什么，不作为任何数字的出处。每条记录都保存了它所依据的网址清单和每个网址的核实日期，这份清单会渲染在每个页面的底部。",
      },
      {
        title: "不知道就写不知道",
        body: "凡是无法从一手来源确认的数字，一律标注「未公开」。我们宁愿留一个空白，也不写一个看起来合理的数字。估算、行业传闻、从旧页面沿用的数字都不允许；含有这类内容的记录会在审核环节被退回。",
      },
      {
        title: "每个页面上线前都由具名的人批准",
        body: "页面不会因为「写完了」就发布。每条记录都带审核状态，只有标记为已批准、并且附有审核人身份和时间戳的记录才会进入构建。没有记录审核人的批准等同于没有批准——这样可以杜绝任何东西给自己盖章。",
      },
      {
        title: "自动闸门拦下过薄和重复的页面",
        body: "站点构建之前，每个页面都会被度量：正文必须达到最低篇幅，并且必须承载足够数量、来自底层记录的独立事实。同一类型、同一语言的页面之间还要互相比对——两个实质上只是换了个名词的页面会被判为重复；如果某一类页面的措辞大部分是共用模板，整类会被一起拦下。标注为中文的页面还必须真的是中文。构建会直接失败，而不是带着问题上线。",
      },
      {
        title: "我们打分，并且说明为什么这么打",
        body: "综合、性价比、易用性、客户支持四项都会公布分数，而每一个综合分都附有书面理由。一个背后没有依据的数字对读者没有任何意义，也无法被检验，所以我们不发布这样的数字。",
      },
      {
        title: "短板和优点写得一样直白",
        body: "每条产品记录在写明适合谁的同时，也写明不适合谁。只夸不贬的页面不是评测，读者一眼就能看出来。同样的标准也适用于我们自己的评分：某个工具弱在哪里，页面上会写清楚，并说明为什么。",
      },
    ],
    correctionsTitle: "纠错",
    correctionsBody:
      "厂商会在不公告的情况下调整价格，我们的页面在两次复核之间也可能过期。如果发现这里有错，请发邮件告诉我们页面地址和你的依据。我们会对照一手来源核实，改动后重新标注核对日期。",
    emailUs: "发邮件至",
  },
} as const;

const CONTACT = {
  en: {
    title: "Contact",
    metaDescription:
      "Request the evaluation pack, send a correction, or ask us to cover a tool we have not reviewed yet.",
    lede: "Three reasons to get in touch: you want the evaluation pack, you found an error, or you think we should cover a tool we have not got to yet.",
    correctionsTitle: "Corrections and coverage requests",
    body: (email: string) =>
      `Email ${email}. For a correction, include the page address and the source you are working from — we check against primary documentation before changing a published figure. For a coverage request, tell us what decision the tool would help you make.`,
    readFirst: "Read",
    readFirstLink: "how we review",
    readFirstTail: "first if you want to know what we will and will not publish.",
  },
  zh: {
    title: "联系我们",
    metaDescription: "获取评测资料包、提交纠错，或者建议我们评测某个还没覆盖到的工具。",
    lede: "有三种情况值得联系我们：你想要评测资料包、你发现了错误、或者你认为我们应该覆盖某个还没评测过的工具。",
    correctionsTitle: "纠错与选题建议",
    body: (email: string) =>
      `请发邮件至 ${email}。如果是纠错，请附上页面地址和你的依据——在修改任何已发布的数字之前，我们都会对照官方文档核实。如果是选题建议，请告诉我们这个工具能帮你做什么决定。`,
    readFirst: "如果你想知道我们发布什么、不发布什么，请先阅读",
    readFirstLink: "评测方法",
    readFirstTail: "。",
  },
} as const;

function PageShell({
  locale,
  title,
  lede,
  children,
}: {
  locale: Locale;
  title: string;
  lede?: string;
  children: React.ReactNode;
}) {
  const m = messagesFor(locale);
  const prefix = localePrefix(locale);
  return (
    <article className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-muted">
        <a href={(prefix || "/")} className="hover:text-accent hover:underline">
          {m.breadcrumbHome}
        </a>
        <span aria-hidden="true" className="px-2">
          /
        </span>
        <span aria-current="page" className="text-ink-soft">
          {title}
        </span>
      </nav>

      <header className="mb-8">
        <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">{title}</h1>
        {lede ? <p className="mt-3 text-lg text-ink-soft">{lede}</p> : null}
      </header>

      {children}
    </article>
  );
}

export function MethodologyPageContent({ locale }: { locale: Locale }) {
  const config = siteConfig();
  const copy = METHODOLOGY[locale];
  const prefix = localePrefix(locale);

  return (
    <PageShell locale={locale} title={copy.title} lede={copy.lede(config.name)}>
      <ol className="space-y-6">
        {copy.steps.map((step, index) => (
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
        <h2 className="font-serif text-xl text-ink">{copy.correctionsTitle}</h2>
        <p className="mt-2 text-ink-soft">
          {copy.correctionsBody} {copy.emailUs}{" "}
          <a href={`mailto:${config.contactEmail}`} className="text-accent underline">
            {config.contactEmail}
          </a>
          .
        </p>
      </section>

      <div className="mt-10">
        <LeadForm source={`${prefix}/methodology`} locale={locale} />
      </div>
    </PageShell>
  );
}

export function ContactPageContent({ locale }: { locale: Locale }) {
  const config = siteConfig();
  const copy = CONTACT[locale];
  const m = messagesFor(locale);
  const prefix = localePrefix(locale);

  return (
    <PageShell locale={locale} title={copy.title} lede={copy.lede}>
      <section className="border-t border-rule pt-6">
        <h2 className="font-serif text-xl text-ink">{copy.correctionsTitle}</h2>
        <p className="mt-2 text-ink-soft">
          {copy.body(config.contactEmail)} {copy.readFirst}{" "}
          <a href={`${prefix}/methodology`} className="text-accent underline">
            {copy.readFirstLink}
          </a>
          {copy.readFirstTail}
        </p>
        <p className="mt-2 text-sm text-ink-muted">{m.footerStale}</p>
      </section>

      <div className="mt-8">
        <LeadForm source={`${prefix}/contact`} locale={locale} />
      </div>
    </PageShell>
  );
}

export function methodologyMetadata(locale: Locale): Metadata {
  const copy = METHODOLOGY[locale];
  return { title: copy.metaTitle, description: copy.metaDescription };
}

export function contactMetadata(locale: Locale): Metadata {
  return { title: CONTACT[locale].title, description: CONTACT[locale].metaDescription };
}
