import type { Metadata } from "next";
import { localePrefix, messagesFor, type Locale } from "@/lib/i18n";
import { siteConfig } from "@/lib/store";
import { LeadForm } from "./LeadForm";

/**
 * Hand-authored trust pages, in both locales.
 *
 * These are not composed from records — they describe the process, not a style
 * — so they are not in `publishableRoutes` and the machine-content gate does not
 * apply to them. They are held to a different standard instead: the process
 * described here has to be the process actually running in `scripts/` and
 * `src/lib/quality/`, or the page is a claim the site does not keep. Every
 * contact channel on the contact page is one that has been verified; an
 * unconfirmed phone number or mailbox is worse than none, because an enquiry
 * sent there is a lost order.
 */

const METHODOLOGY = {
  en: {
    title: "Methodology",
    metaTitle: "Methodology",
    metaDescription:
      "How every style page is built: figures straight from the seller's own price sheet, photos from the seller, a named human approval per page, and an automated gate that blocks thin or duplicated pages.",
    lede: (name: string) =>
      `${name} publishes the working wholesale catalog of Huayang Foreign Trade. A buyer cannot check a fabric from across an ocean, so this page is the part you can check: how every figure and every page is produced, including the parts that are automated and the parts that are not.`,
    steps: [
      {
        title: "Every figure comes from the seller's own price sheet",
        body: "Style numbers, size runs, colour lists and per-piece prices are taken from 华阳外贸更新文件夹.xlsx — the sheet the seller quotes from. Nothing on a style page is sourced from third-party listings or another website. Each record carries the list of sources it was built from, with the date each was checked, and that list renders at the foot of every page.",
      },
      {
        title: "Photos are the seller's",
        body: "Every image on the site is product photography supplied by the seller, attached to the style it shows. Before a page is approved, each colour name is checked against the photo it belongs to: a colourway named on a page must be a colour the picture actually shows.",
      },
      {
        title: "If the sheet does not state it, we do not state it",
        body: "Fabric composition, stretch, lining, packaging: where the source is silent, the page leaves it out and the record notes what could not be verified. We would rather publish a gap than a plausible number. Estimates, industry guesses and figures carried over from an older page are not permitted, and a record that contains them is rejected at review.",
      },
      {
        title: "A named person approves every page before it goes live",
        body: "No page is published on the strength of being written. Each record carries a review status, and only records marked approved — with a reviewer identity and a timestamp attached — are included in the build. An approval with no reviewer recorded is treated as no approval at all, which stops anything from approving its own output.",
      },
      {
        title: "An automated gate blocks thin and duplicated pages",
        body: "Before the site can build, every page is measured. A page must carry a minimum amount of body copy and a minimum number of distinct facts drawn from the underlying record. Pages of the same type and language are then compared against each other: two style pages that amount to the same text with a style number swapped are rejected, and any group of pages where most of the wording is shared boilerplate is rejected together. A page tagged Chinese must also actually be in Chinese. The build fails rather than shipping.",
      },
    ],
    correctionsTitle: "Corrections",
    correctionsBody:
      "Wholesale prices, colours and stock change between sheet updates, and our pages can go stale between reviews. If something here is wrong, tell us the page address and what you found — we check it against the seller's current sheet and re-date the page when it changes.",
    emailUs: "Email",
    channelsPointer: "The verified channels are listed on the contact page.",
  },
  zh: {
    title: "核验流程",
    metaTitle: "核验流程",
    metaDescription:
      "每个款式页面是怎么做出来的：数字全部取自卖方自己的价目表，图片由卖方提供，每页由具名审核人签核，并有一道自动闸门拦下内容过薄或彼此重复的页面。",
    lede: (name: string) =>
      `${name} 发布的是华阳外贸的在售批发目录。买家隔着大洋摸不到面料，所以这一页写的正是你可以核对的部分：每个数字、每个页面是怎么做出来的，包括哪些环节是自动的、哪些不是。`,
    steps: [
      {
        title: "所有数字都来自卖方自己的价目表",
        body: "款号、尺码组合、颜色清单和单件价格，一律取自卖方报价时使用的那份价目表（华阳外贸更新文件夹.xlsx）。任何页面上的数字都不来自第三方列表或其他网站。每条记录都保存了出处清单和每个出处的核对日期，这份清单会显示在每个页面的底部。",
      },
      {
        title: "图片是卖方自己的实拍图",
        body: "站内所有图片都是卖方提供的产品实拍图，并与所展示的款式一一对应。页面上线批准前，每个颜色名称都会对照所属的图片逐一核实——页面上写出的颜色，必须是图片里看得见的颜色。",
      },
      {
        title: "价目表没写的，我们也不写",
        body: "面料成分、弹性、里衬、包装方式：只要出处没有写明，页面上就直接省略，并在记录里注明哪些未能核实。我们宁愿留一个空白，也不写一个看起来合理的数字。估算值、行业传闻和沿用旧页面的数字一律不允许，含有这类内容的记录会在审核环节被退回。",
      },
      {
        title: "每个页面上线前都由具名的人批准",
        body: "页面不会因为「写完了」就发布。每条记录都带审核状态，只有标记为已批准、并且附有审核人身份和时间戳的记录才会进入构建。没有记录审核人的批准等同于没有批准——这样可以杜绝任何东西给自己盖章。",
      },
      {
        title: "自动闸门拦下过薄和重复的页面",
        body: "站点构建之前，每个页面都会被度量：正文必须达到最低篇幅，并且必须承载足够数量、来自底层记录的独立事实。同一类型、同一语言的页面之间还要互相比对——实质上只是换了个款号的两个页面会被判为重复；如果某一类页面的措辞大部分是共用模板，整类会被一起拦下。标注为中文的页面还必须真的是中文。构建会直接失败，而不是带着问题上线。",
      },
    ],
    correctionsTitle: "纠错",
    correctionsBody:
      "批发价、颜色和库存会在两次价目表更新之间变化，页面也可能在两次复核之间过期。如果发现这里有错，请告诉我们页面地址和你的依据——我们会对照卖方最新的价目表核实，改动后重新标注核对日期。",
    emailUs: "发邮件至",
    channelsPointer: "已核实的联系渠道列在「联系我们」页面上。",
  },
} as const;

const CONTACT = {
  en: {
    title: "Contact",
    metaDescription:
      "Request a wholesale quote from Huayang Swimwear: stock, colours and the current per-piece price confirmed before you commit, through verified order channels only.",
    lede: "Buying wholesale means the number that matters is today's price, not the one printed on a page. Send us the style numbers and quantities you are weighing and we confirm stock, colours and the current per-piece price before you commit.",
    quoteTitle: "Request a quote",
    quoteBody: "Include style numbers, quantities and your destination, and we reply with what the seller's current sheet says. One reply, no drip campaign.",
    channelsTitle: "Verified channels",
    channels: [
      { label: "Office & pickup", value: "弘西园二村5/5门市" },
      { label: "Order QQ group", value: "251761759" },
    ],
    channelsNote:
      "These are the only contact channels verified so far. Phone numbers, personal WeChat IDs and other addresses stay off this page until they are confirmed, because an enquiry sent to a channel nobody reads is a lost order.",
    readFirst: "Read",
    readFirstLink: "Methodology",
    readFirstTail: "first if you want to know how the figures on a style page are checked.",
    emailLabel: "Email",
  },
  zh: {
    title: "联系我们",
    metaDescription:
      "向华阳外贸询价：下单前先确认现货、颜色和当前单件批发价，联系一律走已核实的渠道。",
    lede: "批发生意里真正有用的是今天的报价，不是印在页面旧价。把你在考虑的款号和数量发给我们，下单之前我们会先确认现货、颜色和当前单价。",
    quoteTitle: "询价",
    quoteBody: "请写清款号、数量和收货地，我们按卖方最新价目表回复。只回一封，不发营销信息。",
    channelsTitle: "已核实渠道",
    channels: [
      { label: "办公与自提地址", value: "弘西园二村5/5门市" },
      { label: "下单QQ群", value: "251761759" },
    ],
    channelsNote:
      "以上是我们目前唯一核实过的联系渠道。没有核实过的电话、个人微信号和地址不会写在页面上——发到没人看的渠道的询价，等于丢了一单生意。",
    readFirst: "如果你想知道款式页面上的数字是怎么核对的，请先阅读",
    readFirstLink: "核验流程",
    readFirstTail: "。",
    emailLabel: "邮箱",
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

      {/*
        * `contactEmail` is optional in the schema and unset today: the verified
        * channels live on the contact page, and no mailto is rendered here
        * unless the config actually carries an address.
        */}
      <section className="mt-10 border-t border-rule pt-6">
        <h2 className="font-serif text-xl text-ink">{copy.correctionsTitle}</h2>
        <p className="mt-2 text-ink-soft">
          {copy.correctionsBody}
          {config.contactEmail ? (
            <>
              {" "}
              {copy.emailUs}{" "}
              <a href={`mailto:${config.contactEmail}`} className="text-accent underline">
                {config.contactEmail}
              </a>
              .
            </>
          ) : (
            <> {copy.channelsPointer}</>
          )}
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
        <h2 className="font-serif text-xl text-ink">{copy.quoteTitle}</h2>
        <p className="mt-2 text-ink-soft">{copy.quoteBody}</p>
        <p className="mt-2 text-ink-soft">
          {copy.readFirst}{" "}
          <a href={`${prefix}/methodology`} className="text-accent underline">
            {copy.readFirstLink}
          </a>
          {copy.readFirstTail}
        </p>
        <p className="mt-2 text-sm text-ink-muted">{m.footerStale}</p>
      </section>

      <section className="mt-8 border-t border-rule pt-6">
        <h2 className="font-serif text-xl text-ink">{copy.channelsTitle}</h2>
        <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {copy.channels.map((channel) => (
            <div key={channel.label}>
              <dt className="text-sm text-ink-muted">{channel.label}</dt>
              <dd className="text-ink">{channel.value}</dd>
            </div>
          ))}
          {config.contactEmail ? (
            <div>
              <dt className="text-sm text-ink-muted">{copy.emailLabel}</dt>
              <dd>
                <a href={`mailto:${config.contactEmail}`} className="text-accent underline">
                  {config.contactEmail}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-3 text-sm text-ink-muted">{copy.channelsNote}</p>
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
