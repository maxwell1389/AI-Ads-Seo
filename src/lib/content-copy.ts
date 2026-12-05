/**
 * Every sentence the site generates, in both locales.
 *
 * Nothing in `compose.ts` is allowed to contain a literal string that reaches
 * the reader. That rule is what makes the locale-consistency gate meaningful:
 * if all prose comes from here and all facts come from a record's `locales`
 * block, then a page tagged `zh` cannot contain English unless someone put
 * English in the `zh` column below.
 *
 * `Copy` is inferred from the English object and the Chinese object is typed
 * against it, so a missing or misnamed key is a compile error rather than
 * `undefined` in production.
 */

import type { Locale } from "./i18n.ts";

const EN = {
  // --- section headings, static ------------------------------------------
  h: {
    whatOnSite: "What is on this site",
    shortVersion: "The short version on each tool",
    decisions: "Browse by the decision you are making",
    howWeWork: "How we work",
    index: "The index",
    headToHead: "Head-to-heads",
    whatItIs: "What it is",
    whoFor: "Who it is for",
    whoElsewhere: "Who should look elsewhere",
    doesWell: "What it does well",
    doesNot: "What it does not",
    features: "Features",
    specifications: "Specifications",
    integrations: "Integrations",
    pricingSummary: "Pricing summary",
    howScored: "How we scored it",
    questionsBuyers: "Questions buyers ask",
    howPriced: "How it is priced",
    plansSideBySide: "Plans side by side",
    costsInPractice: "What we think it costs in practice",
    limitsBeforeCommit: "Limits worth reading before you commit",
    decision: "The decision in front of you",
    whoWins: "Who wins on what",
    pricesPlans: "Prices and plans",
    specsSideBySide: "Specifications side by side",
    scores: "Scores",
    tryingToDo: "What you are trying to do",
    judgeOn: "What to judge tools on",
    wouldUse: "What we would use",
    categoryCovers: "What this category covers",
    howToChoose: "How to choose",
    shortAnswer: "Short answer",
    inDetail: "In detail",
    toolsAppliesTo: "Tools this applies to",
    howToSetUp: "How to set it up",
    willNotDo: "What it will not do",
  },

  // --- section headings with parameters ----------------------------------
  chooseIf: (name: string) => `Choose ${name} if`,
  everyWeCover: (name: string) => `Every ${name} we cover`,
  planSection: (plan: string) => `The ${plan} plan`,
  integrationDoes: (name: string) => `What the ${name} integration does`,
  integrationFits: (integration: string, product: string) =>
    `Where ${integration} fits with ${product}`,
  stayingRight: (name: string) => `When staying with ${name} is the right call`,
  whyLeave: (name: string) => `Why you would leave ${name}`,
  altsAtGlance: (count: number, name: string) =>
    `${count} ${name} alternative${count === 1 ? "" : "s"}, at a glance`,
  altsLede: (count: number, name: string) =>
    `We cover ${count} product${count === 1 ? "" : "s"} that compete directly with ${name}, scored on the same criteria and priced from vendor pages rather than from a sales conversation.`,
  altSection: (name: string) => name,

  // --- table column headers, keyed by the English label ------------------
  th: {
    Product: "Product",
    Vendor: "Vendor",
    Overall: "Overall",
    "Overall score": "Overall score",
    Value: "Value",
    "Entry price": "Entry price",
    "Free tier": "Free tier",
    Rank: "Rank",
    Tool: "Tool",
    Why: "Why",
    Plan: "Plan",
    Monthly: "Monthly",
    Annual: "Annual",
    "Billed per": "Billed per",
    "Best for": "Best for",
    Limit: "Limit",
    Limits: "Limits",
    Feature: "Feature",
    Category: "Category",
    "What it does": "What it does",
    Group: "Group",
    Specification: "Specification",
    Value_: "Value",
    Integration: "Integration",
    Kind: "Kind",
    Support: "Support",
    "Support level": "Support level",
    Notes: "Notes",
    "Ease of use": "Ease of use",
    Criterion: "Criterion",
    "Score out of 5": "Score out of 5",
    Dimension: "Dimension",
    Winner: "Winner",
  } as Record<string, string>,

  // --- table captions ----------------------------------------------------
  capProductsCovered: "Products covered",
  capAllCovered: "All covered products",
  capFeatures: (name: string) => `${name} features`,
  capSpecs: (name: string) => `${name} specifications`,
  capIntegrations: (name: string) => `${name} integrations`,
  capAllIntegrations: (name: string) => `All ${name} integrations`,
  capPlans: (name: string) => `${name} plans`,
  capScores: (name: string) => `${name} scores`,
  capLimits: (plan: string) => `${plan} limits`,
  capAlts: (name: string) => `${name} and its alternatives`,
  capVerdictByDimension: "Verdict by dimension",
  capPlanComparison: "Plan comparison",
  capScoreComparison: "Score comparison",
  capVsSpecs: (a: string, b: string) => `${a} vs ${b} specifications`,
  capToolsFor: (name: string) => `Tools for ${name}`,
  capRanked: (name: string) => `Ranked ${name}`,

  // --- generated sentences ----------------------------------------------
  s: {
    homeWhat: (products: number, categories: number, cases: number) =>
      `We cover ${products} product${products === 1 ? "" : "s"} across ${categories} ` +
      `categor${categories === 1 ? "y" : "ies"}, and ${cases} decision${cases === 1 ? "" : "s"} ` +
      `people actually face when choosing between them. Each record is built from vendor ` +
      `documentation and published pricing, and a named person checks it before it is allowed to go ` +
      `live. Pages that cannot be verified do not get published, and figures we could not confirm ` +
      `read as not disclosed rather than being estimated.`,
    homeHowWeWork:
      `Every figure traces to a vendor document, every page carries the list of sources it was ` +
      `built from and the date each was checked, and every page is signed off by a named reviewer ` +
      `before it goes live. An automated gate additionally blocks any page that is too thin, or ` +
      `that amounts to another page with a noun swapped. The full process, including what we refuse ` +
      `to publish, is on the methodology page.`,
    homeShortItem: (
      name: string,
      tagline: string,
      score: number,
      pro: string,
      con: string,
      price: string,
    ) =>
      `${name} — ${tagline} Scored ${score} out of 5. Its strongest point: ${pro}. ` +
      `Its biggest weakness: ${con}. ${price}.`,
    toolsIndexLede:
      `Sorted by overall score. Each entry links to a full review, a pricing breakdown and a list ` +
      `of alternatives. Nothing here is ranked by what a vendor paid us.`,
    toolsIndexItem: (
      name: string,
      vendor: string,
      tagline: string,
      overall: number,
      value: number,
      pro: string,
      con: string,
      entry: string,
      freeTier: boolean,
    ) =>
      `${name} (${vendor}) — ${tagline} Scored ${overall} out of 5 overall and ${value} out of 5 ` +
      `for value. Strongest point: ${pro}. Biggest weakness: ${con}. Entry price ${entry}` +
      `${freeTier ? ", free tier available" : ", no free tier"}.`,
    worthItIf: (line: string) => `Worth it if: ${line}`,
    skipItIf: (line: string) => `Skip it if: ${line}`,
    specsIntro: (vendor: string) =>
      `Numbers below are taken from ${vendor} documentation and the published plan pages, and each ` +
      `row cites a source at the foot of this page. Where a figure could not be confirmed it is ` +
      `listed as not disclosed rather than estimated.`,
    pricedHow: (name: string, model: string, freeTier: boolean, freeNote: string) =>
      `${name} is sold on a ${model} basis. ` +
      (freeTier ? `There is a free tier. ${freeNote}`.trim() : "There is no free tier."),
    plansIntro: (count: number) =>
      `${count} tiers are published. The table is the vendor's own plan matrix; the sections that ` +
      `follow break down what each one actually gets you and where the limits bite.`,
    planBody: (plan: string, unit: string, price: string, bestFor: string) =>
      `${plan} is billed per ${unit} at ${price}. It is the tier aimed at ${bestFor}.`,
    entryPriceNote:
      "Entry price is the cheapest published tier with a disclosed monthly figure. It is not what " +
      "a team actually pays, which depends on seat count and usage, but it is the only number that " +
      "is comparable across vendors without a sales call.",
    whyLeaveRationale: (name: string, overall: number, value: number, rationale: string) =>
      `${name} scores ${overall} out of 5 overall and ${value} out of 5 for value. ${rationale}`,
    whyLeaveCons: (name: string, cons: string) =>
      `The weaknesses we recorded are the only good reason to switch: ${cons}. If none of those is ` +
      `what is blocking your team, staying is the cheaper answer — every migration costs real time.`,
    altItem: (
      vendor: string,
      altName: string,
      tagline: string,
      delta: string,
      price: string,
      pro: string,
      con: string,
    ) =>
      `${vendor}'s ${altName}: ${tagline} ${delta} ${price} The trade-off, in one line — what it ` +
      `gains you: ${pro}. What it costs you: ${con}.`,
    deltaSame: (name: string, score: number) =>
      `Scores the same as ${name} at ${score} out of 5.`,
    deltaHigher: (name: string, diff: string, score: number) =>
      `Scores ${diff} higher than ${name} at ${score} out of 5.`,
    deltaLower: (name: string, diff: string, score: number) =>
      `Scores ${diff} lower than ${name} at ${score} out of 5.`,
    priceNoCompare: "No comparable entry price is published for both.",
    priceSame: (name: string) => `Same entry price as ${name}.`,
    priceCheaper: (alt: string, focal: string) => `Cheaper to start with: ${alt} against ${focal}.`,
    priceDearer: (alt: string, focal: string) => `Dearer to start with: ${alt} against ${focal}.`,
    stayingBody: (name: string, bestFor: string) =>
      `${name} is built for ${bestFor}. If that describes your team and none of the weaknesses ` +
      `above is biting, switching buys you a migration and not much else.`,
    integrationStatus: (vendor: string, status: string) =>
      status === "native"
        ? `${vendor} ships and maintains this integration directly.`
        : status === "community"
          ? `This integration is maintained by the community rather than by ${vendor}, so support ` +
            `comes from whoever wrote it.`
          : `${vendor} does not support this directly.`,
    integrationIntro: (name: string, integration: string, kind: string, note: string) =>
      `${name} connects to ${integration}, which is a ${kind} tool. ${note}`,
    setupIntro: (vendor: string) =>
      `The steps below are the shortest path we could confirm from ${vendor} documentation. Where ` +
      `a step depends on your plan or workspace settings, that is called out rather than glossed ` +
      `over.`,
    integrationFits: (
      name: string,
      model: string,
      score: number,
      integration: string,
      total: number,
    ) =>
      `${name} is a ${model} product scoring ${score} out of 5 overall. ${integration} support is ` +
      `one of ${total} integrations we have recorded for it. If this integration is a hard ` +
      `requirement, check the plan you are buying: access to it is not always uniform across tiers.`,
    comparisonPrices: (
      a: string,
      priceA: string,
      b: string,
      priceB: string,
      modelA: string,
      modelB: string,
    ) =>
      `${priceA}. ${priceB}. The two use different pricing models — ${a} is ${modelA} while ${b} ` +
      `is ${modelB} — so the monthly figures below are not the whole story and the billing unit ` +
      `matters as much as the number.`,
    comparisonSpecsIntro:
      "Every figure below is from the vendor's own documentation. A cell reading not disclosed " +
      "means we could not confirm it, not that the capability is absent.",
    comparisonDimension: (dimension: string, winner: string, reasoning: string) =>
      `${dimension} — ${winner}. ${reasoning}`,
    winnerTie: "Neither — this one is a tie",
    useCaseItem: (name: string, vendor: string, score: number, why: string, price: string) =>
      `${name} (${vendor}, ${score}/5 overall): ${why} ${price}.`,
    categoryItem: (name: string, score: number, tagline: string, price: string) =>
      `${name} (${score}/5): ${tagline} ${price}.`,
    questionItem: (name: string, vendor: string, tagline: string, price: string) =>
      `${name} (${vendor}): ${tagline} ${price}.`,
    priceSummary: (name: string, range: string, freeTier: boolean) =>
      `${name} runs from ${range}${freeTier ? ", with a free tier" : ""}`,
    priceUndisclosed: (name: string) => `${name} does not disclose pricing`,
    notDisclosed: "not disclosed",
    yes: "yes",
    no: "no",
    perMonth: (amount: string) => `${amount}/month`,
    perYear: (amount: string) => `${amount} per year`,
    statusNative: "native",
    statusCommunity: "community",
    statusNone: "none",
    integrationLedeNone: (note: string) => `Not supported — ${note}`,
    integrationLedeNative: (note: string) => `Natively supported — ${note}`,
    integrationLedeCommunity: (note: string) => `Community supported — ${note}`,
    thisPage: (name: string) => `${name} (this page)`,
    notStated: "not stated",
  },

  // --- link labels -------------------------------------------------------
  form: {
    heading: "Request the evaluation pack",
    body: "The comparison spreadsheet, the pricing worksheets, and a re-run of this research when a vendor changes terms. No newsletter, no sequence.",
    emailLabel: "Work email",
    emailPlaceholder: "you@company.com",
    contextLabel: "What are you evaluating?",
    contextPlaceholder: "e.g. replacing our Copilot seats for a team of 12",
    teamLabel: "Team size",
    teamPlaceholder: "Select",
    teamOptions: ["Just me", "2-10", "11-50", "51-200", "200+"],
    submit: "Request the pack",
    sending: "Sending...",
    done: "Thanks - that is in. You will get one email when the pack is ready, and nothing else.",
    privacy: "Stored so we can send you the pack. Not sold, not added to a mailing list.",
    errorFallback: "Something went wrong. Try again.",
  },

  link: {
    review: (name: string) => `${name} review`,
    pricing: (name: string) => `${name} pricing`,
    alternatives: (name: string) => `${name} alternatives`,
    versus: (a: string, b: string) => `${a} vs ${b}`,
    andIntegration: (name: string, integration: string) => `${name} and ${integration}`,
    bestCategory: (name: string) => `Best ${name}`,
    allTools: "All tools",
    methodology: "How we review",
  },
  linkNote: {
    pricing: "Plans, limits and what they cost",
    alternatives: "What else to consider",
    versus: "Head-to-head on the dimensions that decide it",
    allTools: "The full index",
    bestCategory: "Ranked, with a buying guide",
    methodology: "Sources, scoring and what we will not publish",
    fullReview: "The full assessment",
    cheaperOrBetter: "Cheaper or better fits",
  },

  // --- titles and meta descriptions --------------------------------------
  title: {
    toolsIndex: "All tools",
    product: (name: string, year: number) => `${name} review (${year}): pricing and verdict`,
    pricing: (name: string, year: number) => `${name} pricing (${year}): plans and limits`,
    alternatives: (count: number, name: string, year: number) =>
      `${count} ${name} alternatives (${year})`,
    integration: (product: string, integration: string) =>
      `${product} + ${integration}: setup and limits`,
    comparison: (a: string, b: string, year: number) => `${a} vs ${b}: which one? (${year})`,
    useCase: (name: string, year: number) => `Best AI tools for ${name} (${year})`,
    category: (name: string, year: number) => `Best ${name} (${year})`,
    question: (question: string) => question,
  },
  meta: {
    toolsIndex:
      "Every AI coding tool reviewed on this site, with verified pricing, real limits and a score you can trace back to the reasoning behind it.",
    product: (name: string, vendor: string, pros: number, cons: number) =>
      `${name} reviewed against ${vendor}'s own documentation. Verified pricing, real limits, ${pros} strengths, ${cons} weaknesses and a scored verdict.`,
    pricing: (count: number, name: string, unit: string) =>
      `All ${count} ${name} plans with verified monthly and annual prices, per-${unit} billing, and the limits that decide which tier you need.`,
    alternatives: (name: string) =>
      `${name} alternatives compared on verified pricing and scored ratings, with the specific weakness of ${name} that each one addresses.`,
    integration: (name: string, integration: string, status: string, vendor: string) =>
      `Does ${name} work with ${integration}? ${status} support, the setup steps, and the limitations we could confirm from ${vendor} documentation.`,
    comparison: (a: string, b: string, dimensions: number) =>
      `${a} vs ${b} compared across ${dimensions} dimensions with verified pricing, side-by-side specs and a clear recommendation for each kind of team.`,
    useCase: (name: string, count: number) =>
      `${name}: the criteria that decide it, and which of the ${count} tools we cover actually holds up, with verified pricing for each.`,
    category: (count: number, name: string) =>
      `${count} ${name} ranked on verified pricing, real limits and scored criteria — plus a buying guide for picking between the three shapes of tool.`,
  },

  // --- breadcrumbs -------------------------------------------------------
  crumb: {
    compare: "Compare",
    useCases: "Use cases",
    questions: "Questions",
    pricing: "Pricing",
    alternatives: "Alternatives",
  },
};

export type Copy = typeof EN;

const ZH: Copy = {
  h: {
    whatOnSite: "本站收录了什么",
    shortVersion: "每个工具的一句话结论",
    decisions: "按你要做的决定来查",
    howWeWork: "我们怎么做评测",
    index: "全部工具",
    headToHead: "两两对比",
    whatItIs: "它是什么",
    whoFor: "适合谁",
    whoElsewhere: "谁应该看别的产品",
    doesWell: "做得好的地方",
    doesNot: "做不到的地方",
    features: "功能",
    specifications: "规格参数",
    integrations: "集成",
    pricingSummary: "价格概览",
    howScored: "我们如何打分",
    questionsBuyers: "采购前常问的问题",
    howPriced: "计价方式",
    plansSideBySide: "套餐横向对比",
    costsInPractice: "实际花多少钱",
    limitsBeforeCommit: "下单前必须看的限制",
    decision: "你要做的决定",
    whoWins: "逐项对比谁更强",
    pricesPlans: "价格与套餐",
    specsSideBySide: "规格参数对照",
    scores: "评分",
    tryingToDo: "你想解决什么问题",
    judgeOn: "该用什么标准衡量",
    wouldUse: "我们会选哪个",
    categoryCovers: "这个品类包含什么",
    howToChoose: "怎么挑",
    shortAnswer: "简短回答",
    inDetail: "详细说明",
    toolsAppliesTo: "涉及的工具",
    howToSetUp: "怎么配置",
    willNotDo: "它做不到什么",
  },

  chooseIf: (name: string) => `什么情况下选 ${name}`,
  everyWeCover: (name: string) => `我们收录的全部${name}`,
  planSection: (plan: string) => `${plan} 套餐`,
  integrationDoes: (name: string) => `${name} 集成能做什么`,
  integrationFits: (integration: string, product: string) =>
    `${integration} 在 ${product} 里的位置`,
  stayingRight: (name: string) => `什么情况下继续用 ${name} 才对`,
  whyLeave: (name: string) => `你为什么会想离开 ${name}`,
  altsAtGlance: (count: number, name: string) => `${count} 个 ${name} 替代品一览`,
  altsLede: (count: number, name: string) =>
    `我们收录了 ${count} 个与 ${name} 直接竞争的产品，评分标准一致，价格取自厂商公开页面而非销售报价。`,
  altSection: (name: string) => name,

  th: {
    Product: "产品",
    Vendor: "厂商",
    Overall: "总分",
    "Overall score": "总分",
    Value: "性价比",
    "Entry price": "入门价格",
    "Free tier": "免费版",
    Rank: "排名",
    Tool: "工具",
    Why: "理由",
    Plan: "套餐",
    Monthly: "月付",
    Annual: "年付",
    "Billed per": "计费单位",
    "Best for": "最适合",
    Limit: "限制项",
    Limits: "限制",
    Feature: "功能",
    Category: "分类",
    "What it does": "作用",
    Group: "分组",
    Specification: "规格",
    Value_: "取值",
    Integration: "集成",
    Kind: "类型",
    Support: "支持情况",
    "Support level": "支持级别",
    Notes: "说明",
    "Ease of use": "易用性",
    Criterion: "评分维度",
    "Score out of 5": "得分（满分 5）",
    Dimension: "对比维度",
    Winner: "胜出方",
  },

  capProductsCovered: "已收录产品",
  capAllCovered: "全部已收录产品",
  capFeatures: (name: string) => `${name} 功能列表`,
  capSpecs: (name: string) => `${name} 规格参数`,
  capIntegrations: (name: string) => `${name} 集成列表`,
  capAllIntegrations: (name: string) => `${name} 的全部集成`,
  capPlans: (name: string) => `${name} 套餐`,
  capScores: (name: string) => `${name} 评分`,
  capLimits: (plan: string) => `${plan} 的限制`,
  capAlts: (name: string) => `${name} 与其替代品`,
  capVerdictByDimension: "逐项结论",
  capPlanComparison: "套餐对比",
  capScoreComparison: "评分对比",
  capVsSpecs: (a: string, b: string) => `${a} 与 ${b} 规格对照`,
  capToolsFor: (name: string) => `适合${name}的工具`,
  capRanked: (name: string) => `${name}排名`,

  s: {
    homeWhat: (products: number, categories: number, cases: number) =>
      `本站目前收录 ${products} 个产品、${categories} 个品类，以及选型时真正会遇到的 ${cases} ` +
      `个决策场景。每条记录都依据厂商官方文档和公开价格整理，发布前由具名审核人逐页核对。无法核实` +
      `的页面不会发布，无法确认的数字一律标注「未公开」，不做估算。`,
    homeHowWeWork:
      `每一个数字都能追溯到厂商官方文档；每个页面底部都列出资料来源和核实日期；每个页面在上线前` +
      `都由具名审核人签核。此外还有一道自动闸门，会拦下内容过薄的页面，以及实质上只是把另一页换个` +
      `名词的页面。完整流程（包括我们拒绝发布什么）见「评测方法」页。`,
    homeShortItem: (
      name: string,
      tagline: string,
      score: number,
      pro: string,
      con: string,
      price: string,
    ) => `${name} —— ${tagline} 综合评分 ${score} 分（满分 5）。最大优点：${pro}。最大短板：${con}。${price}。`,
    toolsIndexLede:
      `按综合评分排序。每一项都链向完整评测、价格拆解和替代品清单。排名不受厂商付费影响。`,
    toolsIndexItem: (
      name: string,
      vendor: string,
      tagline: string,
      overall: number,
      value: number,
      pro: string,
      con: string,
      entry: string,
      freeTier: boolean,
    ) =>
      `${name}（${vendor}）—— ${tagline} 综合评分 ${overall} 分，性价比 ${value} 分（满分均为 5）。` +
      `最大优点：${pro}。最大短板：${con}。入门价格 ${entry}` +
      `${freeTier ? "，有免费版" : "，无免费版"}。`,
    worthItIf: (line: string) => `适合你，如果：${line}`,
    skipItIf: (line: string) => `别选它，如果：${line}`,
    specsIntro: (vendor: string) =>
      `下表数字取自 ${vendor} 官方文档与公开套餐页面，每一行都能在本页底部的资料来源里找到出处。` +
      `无法确认的数字标注为「未公开」，不做估算。`,
    pricedHow: (name: string, model: string, freeTier: boolean, freeNote: string) =>
      `${name} 采用${model}。` + (freeTier ? `有免费版。${freeNote}`.trim() : "没有免费版。"),
    plansIntro: (count: number) =>
      `官方共公布 ${count} 个档位。下表是厂商自己的套餐矩阵；后面几节逐档说明每个档位实际给你什么，` +
      `以及限制会在哪里卡住你。`,
    planBody: (plan: string, unit: string, price: string, bestFor: string) =>
      `${plan} 按${unit}计费，${price}。这一档面向的是${bestFor}。`,
    entryPriceNote:
      "入门价格指公开档位里最便宜、且披露了月费的那一档。它不等于团队的实际支出——那取决于席位数和" +
      "用量——但它是唯一不需要找销售就能跨厂商比较的数字。",
    whyLeaveRationale: (name: string, overall: number, value: number, rationale: string) =>
      `${name} 的综合评分是 ${overall} 分（满分 5），性价比 ${value} 分。${rationale}`,
    whyLeaveCons: (name: string, cons: string) =>
      `我们记录的短板如下，它们也是唯一值得换掉它的理由：${cons}。如果这些都不是卡住你团队的问题，` +
      `那留着用更划算——每一次迁移都要花掉实打实的时间。`,
    altItem: (
      vendor: string,
      altName: string,
      tagline: string,
      delta: string,
      price: string,
      pro: string,
      con: string,
    ) =>
      `${vendor} 的 ${altName}：${tagline} ${delta} ${price} 一句话概括取舍——它多给你的是：${pro}；` +
      `你要付出的是：${con}。`,
    deltaSame: (name: string, score: number) => `综合评分与 ${name} 持平，同为 ${score} 分（满分 5）。`,
    deltaHigher: (name: string, diff: string, score: number) =>
      `综合评分比 ${name} 高 ${diff} 分，为 ${score} 分（满分 5）。`,
    deltaLower: (name: string, diff: string, score: number) =>
      `综合评分比 ${name} 低 ${diff} 分，为 ${score} 分（满分 5）。`,
    priceNoCompare: "两者中至少有一方没有公布可比的入门价格。",
    priceSame: (name: string) => `入门价格与 ${name} 相同。`,
    priceCheaper: (alt: string, focal: string) => `起步更便宜：${alt}，而 ${focal}。`,
    priceDearer: (alt: string, focal: string) => `起步更贵：${alt}，而 ${focal}。`,
    stayingBody: (productName: string, bestFor: string) =>
      `${productName} 本来就是为${bestFor}设计的。如果这说的就是你的团队，而上面列的短板也没有真的` +
      `卡住你，那换工具换来的只是一场迁移，别的什么都没有。`,
    integrationStatus: (vendor: string, status: string) =>
      status === "native"
        ? `由 ${vendor} 官方开发并维护。`
        : status === "community"
          ? `由社区维护，而非 ${vendor} 官方，因此支持来自插件作者本人。`
          : `${vendor} 没有提供官方支持。`,
    integrationIntro: (productName: string, integration: string, kind: string, note: string) =>
      `${productName} 可以接入 ${integration}，它属于${kind}类工具。${note}`,
    setupIntro: (vendor: string) =>
      `下面的步骤是我们能从 ${vendor} 官方文档里确认的最短路径。凡是取决于你的套餐或工作区设置的地方，` +
      `都明确标出，不做含糊处理。`,
    integrationFits: (
      productName: string,
      model: string,
      score: number,
      integration: string,
      total: number,
    ) =>
      `${productName} 采用${model}，综合评分 ${score} 分（满分 5）。在我们记录的 ${total} 项集成中，` +
      `${integration} 是其中之一。如果这项集成对你是硬性要求，下单前请确认你买的档位——各档位能用到的` +
      `集成并不总是一致。`,
    comparisonPrices: (
      a: string,
      priceA: string,
      b: string,
      priceB: string,
      modelA: string,
      modelB: string,
    ) =>
      `${priceA}。${priceB}。两者的计价模型不同——${a} 是${modelA}，${b} 是${modelB}——所以下面的月费` +
      `并不是全部真相，计费单位和数字本身同样重要。`,
    comparisonSpecsIntro:
      "下表每个数字都来自厂商官方文档。写着「未公开」的单元格意思是我们无法确认，而不是这个能力不存在。",
    comparisonDimension: (dimension: string, winner: string, reasoning: string) =>
      `${dimension} —— ${winner}。${reasoning}`,
    winnerTie: "打平，这一项分不出高下",
    useCaseItem: (name: string, vendor: string, score: number, why: string, price: string) =>
      `${name}（${vendor}，综合 ${score} 分）：${why} ${price}。`,
    categoryItem: (name: string, score: number, tagline: string, price: string) =>
      `${name}（${score} 分）：${tagline} ${price}。`,
    questionItem: (name: string, vendor: string, tagline: string, price: string) =>
      `${name}（${vendor}）：${tagline} ${price}。`,
    priceSummary: (name: string, range: string, freeTier: boolean) =>
      `${name} 的价格从${range}起${freeTier ? "，另有免费版" : ""}`,
    priceUndisclosed: (name: string) => `${name} 未公开价格`,
    notDisclosed: "未公开",
    yes: "有",
    no: "无",
    perMonth: (amount: string) => `${amount}/月`,
    perYear: (amount: string) => `${amount}/年`,
    statusNative: "官方原生",
    statusCommunity: "社区维护",
    statusNone: "不支持",
    integrationLedeNone: (note: string) => `不支持 —— ${note}`,
    integrationLedeNative: (note: string) => `官方原生支持 —— ${note}`,
    integrationLedeCommunity: (note: string) => `社区支持 —— ${note}`,
    thisPage: (name: string) => `${name}（本页）`,
    notStated: "未说明",
  },

  form: {
    heading: "获取评测资料包",
    body: "包含对比表格、价格测算工作表，以及厂商改动条款后我们重跑调研的结果。不发邮件订阅，不做连环跟进。",
    emailLabel: "工作邮箱",
    emailPlaceholder: "you@company.com",
    contextLabel: "你在评估什么？",
    contextPlaceholder: "例如：为一个 12 人团队替换现有的 Copilot 席位",
    teamLabel: "团队规模",
    teamPlaceholder: "请选择",
    teamOptions: ["只有我自己", "2-10 人", "11-50 人", "51-200 人", "200 人以上"],
    submit: "获取资料包",
    sending: "发送中…",
    done: "已收到，谢谢。资料包准备好后我们会发一封邮件，此外不会再打扰你。",
    privacy: "仅用于把资料包发给你。不会出售，也不会加入任何邮件列表。",
    errorFallback: "出了点问题，请重试。",
  },

  link: {
    review: (name: string) => `${name} 评测`,
    pricing: (name: string) => `${name} 价格`,
    alternatives: (name: string) => `${name} 替代品`,
    versus: (a: string, b: string) => `${a} 对比 ${b}`,
    andIntegration: (name: string, integration: string) => `${name} 与 ${integration}`,
    bestCategory: (name: string) => `最好的${name}`,
    allTools: "全部工具",
    methodology: "评测方法",
  },
  linkNote: {
    pricing: "套餐、限制和实际花费",
    alternatives: "还有哪些选择",
    versus: "按决定性的维度逐项对比",
    allTools: "完整索引",
    bestCategory: "带选购指南的排名",
    methodology: "资料来源、打分方式，以及我们不发布什么",
    fullReview: "完整评测",
    cheaperOrBetter: "更便宜或更合适的选择",
  },

  title: {
    toolsIndex: "全部工具",
    product: (name: string, year: number) => `${name} 评测（${year}）：价格与结论`,
    pricing: (name: string, year: number) => `${name} 价格（${year}）：套餐与限制`,
    alternatives: (count: number, name: string, year: number) =>
      `${count} 个 ${name} 替代品（${year}）`,
    integration: (product: string, integration: string) =>
      `${product} 与 ${integration}：配置与限制`,
    comparison: (a: string, b: string, year: number) => `${a} 对比 ${b}：该选哪个（${year}）`,
    useCase: (name: string, year: number) => `${name}最好的 AI 工具（${year}）`,
    category: (name: string, year: number) => `最好的${name}（${year}）`,
    question: (question: string) => question,
  },
  meta: {
    toolsIndex:
      "本站评测的所有 AI 编程工具，价格均已核实、限制如实标注，每个分数都能追溯到背后的判断依据。",
    product: (name: string, vendor: string, pros: number, cons: number) =>
      `${name} 评测，全部依据 ${vendor} 官方文档核实。价格、真实限制、${pros} 项优点、${cons} 项短板，以及带评分的结论。`,
    pricing: (count: number, name: string, unit: string) =>
      `${name} 全部 ${count} 个档位，月付与年付价格均已核实，按${unit}计费，并列出决定你该买哪一档的限制条款。`,
    alternatives: (name: string) =>
      `${name} 的替代品，按已核实的价格和评分对比，并说明每一个分别解决了 ${name} 的哪一项短板。`,
    integration: (name: string, integration: string, status: string, vendor: string) =>
      `${name} 能不能和 ${integration} 一起用？${status}，配置步骤，以及我们能从 ${vendor} 官方文档确认的限制。`,
    comparison: (a: string, b: string, dimensions: number) =>
      `${a} 与 ${b} 在 ${dimensions} 个维度上的对比，价格已核实、规格并列，并针对不同类型的团队给出明确建议。`,
    useCase: (name: string, count: number) =>
      `${name}：决定成败的评判标准，以及我们收录的 ${count} 个工具里哪些真的靠得住，每个都附已核实的价格。`,
    category: (count: number, name: string) =>
      `${count} 个${name}按已核实价格、真实限制和评分标准排名，另附选购指南，帮你在三类形态的工具之间做选择。`,
  },

  crumb: {
    compare: "对比",
    useCases: "使用场景",
    questions: "常见问题",
    pricing: "价格",
    alternatives: "替代品",
  },
};

export const COPY: Record<Locale, Copy> = { en: EN, zh: ZH };

/** Column headers, translated as a group. */
export function headers(copy: Copy, columns: string[]): string[] {
  return columns.map((column) => copy.th[column] ?? column);
}
