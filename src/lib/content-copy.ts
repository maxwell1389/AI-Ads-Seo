/**
 * Every sentence the site generates, in both locales.
 *
 * Nothing in `compose.ts` is allowed to contain a literal string that reaches
 * the reader. That rule is what makes the locale-consistency gate meaningful:
 * if all prose comes from here and all facts come from a record, then a page
 * tagged `zh` cannot contain English unless someone put English in the `zh`
 * column below.
 *
 * `Copy` is inferred from the English object and the Chinese object is typed
 * against it, so a missing or misnamed key is a compile error rather than
 * `undefined` in production.
 *
 * Numbers never appear in this file except as template placeholders. Where a
 * template wraps a fact — a price, a count, a size — the value arrives as an
 * argument from a record. `priceLine` deliberately renders the record's unit
 * and basis verbatim in both languages: they are fact enums, and the zh page
 * is allowed to show "CNY per piece, wholesale" for the same reason it shows
 * a Latin style number — a checked figure translated on the way to the page
 * is no longer the checked figure.
 */

import type { Locale } from "./i18n.ts";

const EN = {
  // --- section headings ---------------------------------------------------
  h: {
    whoWeAre: "Who we are",
    howChecked: "How every number here was checked",
    whatBuyerGets: "What a checked catalog lets you decide",
    catalogSummary: "The catalog summary",
    aboutIndex: "How to read this table",
    stylesTable: "Every style in the catalog",
    byCategory: "Styles by category",
    theDesign: "The design",
    designDetails: "Design details",
    atAGlance: "At a glance",
    colourways: "Colourways",
    questionsBuyers: "Questions buyers ask",
    categoryCovers: "What this category covers",
    howToChoose: "How to choose in this category",
    stylesInCategory: "Styles in this category",
  },

  // --- page furniture ------------------------------------------------------
  homeH1: "Wholesale swimwear, checked against the price sheet",

  // --- table column headers, keyed by the English label --------------------
  th: {
    "Style no": "Style no",
    Category: "Category",
    Sizes: "Sizes",
    Colours: "Colours",
    "Colour count": "Colours",
    Price: "Price",
    MOQ: "MOQ",
    Detail: "Detail",
    Value: "Value",
  } as Record<string, string>,

  // --- table captions ------------------------------------------------------
  cap: {
    homeSummary: "Publishable styles, from the seller's own sheet",
    indexStyles: "The full catalog table",
    atGlance: (name: string) => `${name}: the checked line items`,
    categoryStyles: (name: string) => `Styles filed under ${name}`,
  },

  // --- generated sentences -------------------------------------------------
  s: {
    homeLede: (name: string) =>
      `The working catalog of ${name}: style numbers, size runs, colour lists and per-piece ` +
      `wholesale prices, each page checked against the sheet and signed off by a named human ` +
      `before it goes live.`,
    homeWhoWeAre:
      `We are the export side of a Huayang swimwear factory, and this site is our working catalog ` +
      `rather than a brochure. Every style you see here is one we actually make and ship: ` +
      `photographed in our own studio against a plain background, priced from our own wholesale ` +
      `sheet, listed with the size run we keep in stock and the colourways we can actually dye. We ` +
      `built the pages because the usual way of buying swimwear from overseas — an undated PDF, a ` +
      `price that only exists after an email chain, photos borrowed from somebody else's factory — ` +
      `wastes time on both sides. So each style gets a page of its own: the style number exactly as ` +
      `it is printed on the sheet, the sizes, the colours with photographs attached, and the ` +
      `wholesale price for a single piece.`,
    homeHowChecked:
      `Every figure on these pages was checked against one source: our current price sheet, the ` +
      `same document we quote from when a buyer writes in. The photographs are ours, taken of the ` +
      `garments we ship, and each one names the colourway it shows. A named person — not a brand, ` +
      `not a script — reads every page against that sheet and against the photos, and the page only ` +
      `goes live after that person signs it off; the date of the check sits at the top of every ` +
      `page, and when a figure moves, the page moves with it and gets re-checked. Where the sheet ` +
      `does not state something, the page says so instead of guessing: no invented style numbers, ` +
      `no rounded prices, no colour claims a photograph cannot support.`,
    homeWhatBuyerGets:
      `For a boutique, an online shop or a market stall, the point of a catalog like this is a ` +
      `decision you can make without a conversation first. Each style page tells you the per-piece ` +
      `wholesale price in Chinese yuan, the exact size run, every colour we can supply and what each ` +
      `photographed colourway actually looks like, and the minimum order in our own words rather ` +
      `than a footnote. From that you can work out landed cost on a handful of styles before you ` +
      `write to us, and when you do write, we are confirming stock and shipping rather than ` +
      `negotiating a price you could not find. If a style you saw elsewhere is missing here, it has ` +
      `not been checked yet — not hidden.`,
    homeSummary: (styles: number, categories: number, range: string, sizes: string, moq: string) =>
      `The checked catalog currently covers ${styles} style${styles === 1 ? "" : "s"} across ` +
      `${categories} categor${categories === 1 ? "y" : "ies"}. Wholesale prices run from ${range}, ` +
      `the size runs together cover ${sizes}, and ordering terms read, in the seller's own words: ` +
      `${moq}.`,
    homeEmpty: (styles: number, categories: number) =>
      `Nothing has cleared review yet: ${styles} published style${styles === 1 ? "" : "s"} across ` +
      `${categories} categor${categories === 1 ? "y" : "ies"} at the time of writing. A row appears ` +
      `here only once its style number, sizes, colours and price have been checked against the ` +
      `sheet by a named reviewer, so an empty table is the honest state of a catalog in progress, ` +
      `not a broken page.`,
    stylesIndexLede:
      `The whole checked catalog in one table: style numbers, size runs, colour lists and current ` +
      `per-piece wholesale prices, row by row, exactly as the sheet reads today.`,
    stylesIndexIntroA:
      `Each row in the table is one style we sell, and every column comes from our own wholesale ` +
      `sheet rather than a marketplace listing or a competitor's page. The style number is printed ` +
      `as the factory writes it, so you can quote it in an enquiry and get the right garment back. ` +
      `Sizes are the run we stock for that style, colours are the ones we can actually supply, and ` +
      `the price is the wholesale figure for a single piece — not a starting price invented to draw ` +
      `emails. Rows appear here only after a named reviewer has compared the page against the sheet ` +
      `and the photographs and signed it off, so what you read is what we would put on an invoice.`,
    stylesIndexIntroB:
      `How to read the rest of it: prices are in Chinese yuan per piece and cover the garment ` +
      `itself, so shipping, duties and any custom-label fee are quoted separately once you tell us ` +
      `the styles and quantities you have in mind. Colour names are ours, and each style page ` +
      `photographs every colourway we could shoot, so you can match a name to the fabric before ` +
      `ordering. The groupings under the table are the same styles filed by category, which is ` +
      `usually the fastest way to narrow a line-up for a shop. Prices and availability move with ` +
      `the season; the review date at the top of each page says when its figures were last ` +
      `confirmed, and a cell reading not stated means our sheet genuinely does not say.`,
    stylesIndexSummary: (styles: number, categories: number) =>
      `The index currently lists ${styles} checked style${styles === 1 ? "" : "s"} across ` +
      `${categories} categor${categories === 1 ? "y" : "ies"}.`,
    stylesIndexEmpty:
      `No style has cleared review yet, so the table is empty. That is deliberate: a row appears ` +
      `only once its price, sizes, colours and photographs have been checked against the sheet by a ` +
      `named reviewer. This page is the first place each one lands.`,
    categoryGroup: (name: string, count: number) =>
      `${name}: ${count} checked style${count === 1 ? "" : "s"} so far — the category page carries ` +
      `its buying guide.`,
    ungroupedNote: (count: number) =>
      `${count} of these styles do not belong to a listed category yet; they still appear in the ` +
      `table above.`,
    noStyleNo: "not stated on the sheet",
    noCategory: "not filed under a category yet",
    notStated: "not stated",
    priceLine: (amount: string, currency: string, unit: string, basis: string) =>
      `${amount} ${currency} ${unit}, ${basis}`,
    priceRange: (min: string, max: string, currency: string, unit: string) =>
      min === max
        ? `${min} ${currency} ${unit}`
        : `${min}–${max} ${currency} ${unit}`,
    glanceIntro:
      `Everything below is a line from the price sheet or from the record's own photographs. Where ` +
      `an item is not stated, the row says so.`,
    colourwayIntro: (count: number, total: number) =>
      `${count} of the ${total} listed colourway${total === 1 ? "" : "s"} are photographed on this ` +
      `page; each line below names the colourway the photo shows.`,
    faqIntro:
      `The questions buyers actually send us about this style, with the answers we are willing to ` +
      `put our name to.`,
    categoryLede: (name: string) =>
      `${name}, wholesale: every style on this page has had its style number, size run, colour list ` +
      `and per-piece price checked against the seller's own sheet, and the buying guide below is ` +
      `how we would narrow this category down ourselves.`,
    categorySummary: (styles: number, range: string, sizes: string) =>
      `This category currently lists ${styles} checked style${styles === 1 ? "" : "s"}, priced ` +
      `${range}, with size runs together covering ${sizes}.`,
    categoryNoStyles:
      `No checked style has been filed under this category yet. Styles appear here as soon as each ` +
      `one clears review against the price sheet.`,
  },

  // --- lead form (key names are shared with LeadForm.tsx) -------------------
  form: {
    heading: "Request a quote on these styles",
    body: "Tell us the style numbers and quantities you are weighing and we will confirm stock, colours and the current per-piece price before you commit. One reply, no drip campaign.",
    emailLabel: "Work email",
    emailPlaceholder: "you@company.com",
    contextLabel: "Which styles are you asking about?",
    contextPlaceholder: "e.g. the high-waist brief in black and the scoop-neck set",
    teamLabel: "Order size",
    teamPlaceholder: "Select",
    teamOptions: [
      "Just samples first",
      "A single style",
      "A few styles",
      "A full rack of styles",
      "Ongoing restocking",
    ],
    submit: "Send the request",
    sending: "Sending...",
    done: "Thanks - that is in. We will answer with stock and the current price for those styles, and nothing else.",
    privacy: "Stored so we can answer your quote. Not sold, not added to a mailing list.",
    errorFallback: "Something went wrong. Try again.",
  },

  // --- link labels ---------------------------------------------------------
  link: {
    allStyles: "All styles",
    stylePage: (name: string) => `${name}: style page`,
    categoryPage: (name: string) => `${name} category`,
  },
  linkNote: {
    allStyles: "The full catalog table with current prices",
    stylePage: "Photos, design notes and the checked price",
    categoryPage: "The buying guide and the styles filed under it",
  },

  // --- titles and meta descriptions ----------------------------------------
  title: {
    home: (name: string) => `${name} — wholesale swimwear catalog, checked style by style`,
    stylesIndex: "Every style in the catalog",
    style: (name: string, year: number) =>
      `${name} wholesale: price, sizes and colours (${year})`,
    category: (name: string, year: number) =>
      `${name}: wholesale styles (${year})`,
  },
  meta: {
    home:
      "A wholesale swimwear catalog where every style number, size run, colour list and per-piece price is checked against the seller's own sheet by a named human before the page goes live.",
    stylesIndex:
      "The full checked catalog in one table: style numbers, size runs, colour lists and current per-piece wholesale prices, each row signed off by a named reviewer.",
    style: (name: string) =>
      `${name}: current per-piece wholesale price, size run, colour list and minimum order, checked against the seller's own price sheet, with photographs and design notes.`,
    category: (name: string) =>
      `Wholesale ${name} styles with checked per-piece prices, size runs and colours, plus a buying guide on how to narrow the category down.`,
  },

  // --- breadcrumbs ---------------------------------------------------------
  crumb: {
    home: "Home",
    styles: "Styles",
  },
};

export type Copy = typeof EN;

const ZH: Copy = {
  h: {
    whoWeAre: "我们是谁",
    howChecked: "页面上的数字是怎么核对的",
    whatBuyerGets: "核对过的目录能帮你定什么",
    catalogSummary: "目录概览",
    aboutIndex: "这张表怎么读",
    stylesTable: "全部在售款式",
    byCategory: "按品类看款式",
    theDesign: "设计说明",
    designDetails: "设计细节",
    atAGlance: "基本信息",
    colourways: "颜色实拍",
    questionsBuyers: "采购商常问的问题",
    categoryCovers: "这个品类包含什么",
    howToChoose: "这个品类怎么挑",
    stylesInCategory: "品类下的款式",
  },

  homeH1: "对照价目表逐条核实的泳衣批发目录",

  th: {
    "Style no": "款号",
    Category: "品类",
    Sizes: "尺码",
    Colours: "颜色",
    "Colour count": "颜色数",
    Price: "单价",
    MOQ: "起订量",
    Detail: "项目",
    Value: "内容",
  },

  cap: {
    homeSummary: "可发布的款式，数据取自卖方自己的价目表",
    indexStyles: "完整目录表格",
    atGlance: (name: string) => `${name}：逐条核实的信息`,
    categoryStyles: (name: string) => `归入${name}的款式`,
  },

  s: {
    homeLede: (name: string) =>
      `这里是${name}的在售目录：款号、尺码组合、颜色清单与单件批发价，每个页面上线前都由具名审核人对照价目表逐条核对并签核。`,
    homeWhoWeAre:
      `我们是华阳泳衣工厂的出口部门，这个网站是我们的在售目录，不是宣传册。页面上每一个款式都是我们自己生产、实际发货的：在自家摄影棚对着纯色背景实拍，价格取自我们自己的批发价目表，尺码是我们真正备货的尺码范围，颜色是我们确实能染、能供的颜色。之所以做成网页，是因为海外采购通常要忍受的那一套——一份没有日期的价目表、一个不写信就不存在的报价、从别人工厂抄来的图片——对买卖双方都是浪费时间。所以每个款式都有自己的页面：款号照价目表原样写出，列出备货尺码、颜色并附实拍图，价格就是单件的批发价。`,
    homeHowChecked:
      `页面上每个数字只对照一个来源核实：我们现行的批发价目表——买家来询价时我们报的就是这张表。照片全部是我们自己拍的，拍的就是要发货的成衣，每张都注明它展示的颜色。每一个页面在上线前，都由一个具名的人（不是机构名义，也不是脚本）逐条对照价目表和照片核对；核过的日期标在页面顶部，数字一变，页面跟着变，并且重新核对。价目表没有写明的，页面上就直说没有注明，绝不猜测：不编款号，不凑价格，不写照片撑不起来的颜色描述。`,
    homeWhatBuyerGets:
      `对精品店、网店或档口来说，这样的目录的意义在于：不用先往来几封信就能做决定。每个款式页面给出单件批发价（人民币）、确切的尺码范围、我们能供的全部颜色、有实拍图的每一种颜色长什么样，以及我们用自己的话写明的起订量。凭这些，你在写信询价之前就能把几个款式的到岸成本算出来；等你真的来信，我们确认的是库存和物流，而不是重新议一个你原本看不到的价格。如果你在别处见过某个款式而这里没有，那说明它还没核对完——不是被藏起来了。`,
    homeSummary: (styles, categories, range, sizes, moq) =>
      `目前已核对发布的目录共收录 ${styles} 个款式，分布于 ${categories} 个品类；批发单价区间为 ${range}，各款尺码合计覆盖 ${sizes}；订购条件按我们自己的表述为：${moq}。`,
    homeEmpty: (styles, categories) =>
      `目前还没有款式通过核对：${styles} 个已发布款式、${categories} 个品类（以本页生成时为准）。只有款号、尺码、颜色与价格都被具名审核人对照价目表核实后，才会在这里出现一行。所以空表格是目录核对进行中的如实状态，不是页面坏了。`,
    stylesIndexLede:
      `整本核对过的目录汇成一张表：款号、尺码范围、颜色清单与当前单件批发价，逐行照价目表现行内容呈现。`,
    stylesIndexIntroA:
      `表里每一行就是一个在售款式，每一列都取自我们自己的批发价目表，而不是某个平台的列表页或同行的页面。款号按工厂填写的原样标注，你写信询价时报出款号就能对上正确的款式。尺码是该款我们实际备货的范围，颜色是我们确实能供的颜色，价格是单件批发价——不是为骗询盘编出来的起价。只有当具名审核人把页面与价目表、实拍照片逐条比对并签核之后，这一行才会出现。所以你读到的，就是我们开进发票里的内容。`,
    stylesIndexIntroB:
      `其余读法：单价以人民币按件计，只含服装本身；运费、关税和任何定制洗标的费用，要等你告知款式与数量后另行报价。颜色名是我们的叫法，每个款式页面会拍我们能拍的每一种色样，下单前你可以先对色。表格下方按品类把同样的款式重新分组，这是给店铺配货盘最快的筛选方式。价格与库存随季节变动；每页顶部的核对日期说明数字最后一次确认的时间；写着「未注明」的格子，就是价目表确实没有写。`,
    stylesIndexSummary: (styles, categories) =>
      `本表当前收录 ${styles} 个已核对款式，分布于 ${categories} 个品类。`,
    stylesIndexEmpty:
      `还没有款式通过核对，所以表格是空的。这是有意为之：只有价格、尺码、颜色和实拍图都对照价目表经具名审核人核实后，才会出现一行。每个款式通过后都会最先出现在这里。`,
    categoryGroup: (name, count) =>
      `${name}：已核对 ${count} 个款式；选购指南见该品类页面。`,
    ungroupedNote: (count) =>
      `另有 ${count} 个款式尚未归入任何品类，但仍完整列于上方表格。`,
    noStyleNo: "价目表未注明",
    noCategory: "尚未归入品类",
    notStated: "未注明",
    priceLine: (amount, currency, unit, basis) =>
      `${amount} ${currency} ${unit}，${basis}`,
    priceRange: (min, max, currency, unit) =>
      min === max
        ? `${min} ${currency} ${unit}`
        : `${min}–${max} ${currency} ${unit}`,
    glanceIntro:
      `下表内容逐条来自价目表或该款自己的实拍记录；没有注明的项目会直接在行里写明。`,
    colourwayIntro: (count, total) =>
      `清单共列 ${total} 种颜色，本页已实拍其中 ${count} 种；下面每一行标注对应照片展示的颜色。`,
    faqIntro:
      `以下是采购商对这个款式实际会问到的问题，以及我们愿意署名的答复。`,
    categoryLede: (name) =>
      `${name}（批发）：本页每个款式的款号、尺码范围、颜色清单与单件价格都已对照卖方价目表核实；下面的选购指南，就是我们自己给这类款式筛货时的做法。`,
    categorySummary: (styles, range, sizes) =>
      `本品类当前收录 ${styles} 个已核对款式，价格区间 ${range}，各款尺码合计覆盖 ${sizes}。`,
    categoryNoStyles:
      `这个品类下暂时还没有通过核对的款式。每个款式只要对照价目表完成核对，就会出现在这里。`,
  },

  form: {
    heading: "就这些款式询价",
    body: "把你正在考虑的款号和数量发给我们，我们会在下单前确认现货、颜色和当前单价。只回一封，不发营销邮件。",
    emailLabel: "工作邮箱",
    emailPlaceholder: "you@company.com",
    contextLabel: "你想问哪些款式？",
    contextPlaceholder: "例如：高腰三角裤黑色，加上圆领分体两色",
    teamLabel: "订单规模",
    teamPlaceholder: "请选择",
    teamOptions: [
      "先拿样品",
      "单个款号",
      "少量几款",
      "整杆配货",
      "长期补货",
    ],
    submit: "发送询价",
    sending: "发送中…",
    done: "已收到，谢谢。我们会回复这些款式的库存和当前单价，此外不会再打扰你。",
    privacy: "仅用于回复你的询价。不出售，不加入任何邮件列表。",
    errorFallback: "出了点问题，请重试。",
  },

  link: {
    allStyles: "全部款式",
    stylePage: (name) => `${name}：款式页`,
    categoryPage: (name) => `${name}品类`,
  },
  linkNote: {
    allStyles: "完整目录表格与当前单价",
    stylePage: "实拍图、设计说明与核实过的价格",
    categoryPage: "选购指南与该品类下的款式",
  },

  title: {
    home: (name) => `${name} 泳衣批发目录——每个款式逐一核对`,
    stylesIndex: "全部在售款式",
    style: (name, year) => `${name} 批发：价格、尺码与颜色（${year}）`,
    category: (name, year) => `${name}：批发款式（${year}）`,
  },
  meta: {
    home:
      "一份泳衣批发目录：每个款号、尺码范围、颜色清单与单件价格都对照卖方自己的价目表核实，页面上线前由具名审核人签核。",
    stylesIndex:
      "整本核对过的目录汇成一张表：款号、尺码、颜色与当前单件批发价，每一行都经具名审核人签核。",
    style: (name) =>
      `${name}：当前单件批发价、尺码范围、颜色清单与起订量，均对照卖方价目表核实，并附实拍图与设计说明。`,
    category: (name) =>
      `${name}的批发款式：单件价格、尺码范围与颜色均已核实，另附该品类的筛货指南。`,
  },

  crumb: {
    home: "首页",
    styles: "款式",
  },
};

export const COPY: Record<Locale, Copy> = { en: EN, zh: ZH };

/** Column headers, translated as a group. */
export function headers(copy: Copy, columns: string[]): string[] {
  return columns.map((column) => copy.th[column] ?? column);
}
