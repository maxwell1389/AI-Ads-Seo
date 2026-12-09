/**
 * Page composition — the single source of truth for what a page says.
 *
 * Both the React routes and the quality gate call `composePage`. That is the
 * whole point of this file existing. If the gate measured text assembled by its
 * own logic while the browser rendered text assembled by the route's, the two
 * would drift, and the gate would be certifying a page nobody ever sees.
 *
 * Every `Section` carries the facts it renders. `bodyText` and `facts` are then
 * derived from the sections, never authored separately, so a fact cannot be
 * claimed without being on the page. Image alt text is deliberately excluded
 * from `bodyText`: imagery is not prose, and the thinness check measures prose.
 *
 * Locale handling: composers never branch on language. They are handed a record
 * whose prose is already localised (see `translate.ts`) and a `Copy` bundle of
 * already-localised headings and sentence templates. Facts — prices, sizes,
 * style numbers — render identically in both languages, which is structural:
 * there is no second copy of a number here that could drift from the sheet.
 *
 * Prose in the data layer is plain text with blank lines between paragraphs —
 * not markdown. What the reviewer reads in the JSON is what ships.
 */

import { COPY, headers, type Copy } from "./content-copy.ts";
import { localePrefix, type Locale } from "./i18n.ts";
import type { Category, Price, Product, Source } from "./schema.ts";
import {
  localizedCategories,
  localizedCategory,
  localizedProduct,
  localizedProducts,
  localizedProductsInCategory,
  publishableRoutes,
  siteConfig,
  type Route,
} from "./store.ts";

export interface Table {
  caption?: string;
  head: string[];
  rows: string[][];
}

export interface Section {
  heading: string;
  paragraphs: string[];
  facts: string[];
  table?: Table;
  /** Rendered as a bulleted list rather than paragraphs. */
  bullets?: string[];
}

export interface Breadcrumb {
  name: string;
  path: string;
}

export interface RelatedLink {
  label: string;
  path: string;
  note?: string;
}

export interface PageImage {
  src: string;
  alt: string;
  /** When set, the gallery renders the image as a link (hub thumbnail walls). */
  href?: string;
}

export interface ComposedPage {
  route: Route;
  locale: Locale;
  title: string;
  metaDescription: string;
  h1: string;
  lede?: string;
  sections: Section[];
  breadcrumbs: Breadcrumb[];
  related: RelatedLink[];
  sources: Source[];
  /** Gallery images for the page. Never folded into `bodyText`. */
  images?: PageImage[];
  /** Everything a reader sees on this page, excluding shared site chrome. */
  bodyText: string;
  /** Every distinct fact rendered above. */
  facts: string[];
  /** Last substantive change, from the record's review timestamp. */
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

export function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s*\n\s*/g, " ").trim())
    .filter((block) => block.length > 0);
}

/** Amounts render as written when whole, to two decimals otherwise. */
function amountText(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/**
 * The price cell for one record. The unit and basis strings come from the
 * record untouched — they are the sheet's own words, and translating an enum
 * on the way to the page is how two languages end up quoting different terms.
 */
function priceLine(price: Price, copy: Copy): string {
  return copy.s.priceLine(amountText(price.amount), price.currency, price.unit, price.basis);
}

/** Cheapest to dearest across a set of styles, as one display string. */
function priceRange(prices: Price[], copy: Copy): string {
  if (prices.length === 0) return copy.s.notStated;
  const sorted = [...prices].sort((a, b) => a.amount - b.amount);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  return copy.s.priceRange(
    amountText(first.amount),
    amountText(last.amount),
    first.currency,
    first.unit,
  );
}

/** Alphabetically sorted union of size runs, joined for display. */
function sizeUnion(styles: Product[]): string {
  const sizes = new Set<string>();
  for (const p of styles) for (const size of p.sizes) sizes.add(size);
  return sizes.size === 0 ? "" : [...sizes].sort().join(", ");
}

/** Distinct MOQ notes, in catalog order. */
function moqNotes(styles: Product[]): string {
  const notes = new Set(styles.map((p) => p.moqNote));
  return [...notes].join(" / ");
}

/** Colourways that actually have a photograph attached. */
function photographedColorways(p: Product): string[] {
  return [...new Set(p.photos.map((photo) => photo.colorway).filter((c): c is string => Boolean(c)))];
}

function section(
  heading: string,
  parts: { paragraphs?: string[]; bullets?: string[]; facts?: string[]; table?: Table },
): Section {
  return {
    heading,
    paragraphs: parts.paragraphs ?? [],
    bullets: parts.bullets,
    facts: parts.facts ?? [],
    table: parts.table,
  };
}

/**
 * Facts are locale-neutral: the same data underpins both language versions.
 * These strings exist for the gate's fact floor and for machine consumption;
 * the reader-visible rendering of every one of them lives in the table cell
 * or paragraph that cites the same record value.
 */
function catalogFacts(styles: Product[], categories: number): string[] {
  const facts = [
    `Styles published: ${styles.length}`,
    `Categories published: ${categories}`,
  ];
  if (styles.length > 0) {
    const prices = styles.map((p) => p.price);
    facts.push(`Price range: ${amountText(Math.min(...prices.map((x) => x.amount)))}–${amountText(Math.max(...prices.map((x) => x.amount)))} ${prices[0]!.currency} ${prices[0]!.unit} (basis: ${prices[0]!.basis})`);
    const sizes = sizeUnion(styles);
    if (sizes) facts.push(`Size run union: ${sizes}`);
    const moq = moqNotes(styles);
    if (moq) facts.push(`Minimum order: ${moq}`);
  }
  return facts;
}

function styleRowFacts(p: Product): string[] {
  const category = p.category ?? "none";
  const facts = [
    `Style ${p.slug}: ${p.name}`,
    `Style ${p.slug} style number: ${p.styleNo ?? "not stated"}`,
    `Style ${p.slug} category: ${category}`,
    `Style ${p.slug} sizes: ${p.sizes.join(", ")}`,
    `Style ${p.slug} colours: ${p.colors.join(", ")}`,
    `Style ${p.slug} price: ${amountText(p.price.amount)} ${p.price.currency} ${p.price.unit} (${p.price.basis})`,
    `Style ${p.slug} MOQ: ${p.moqNote}`,
  ];
  const photographed = photographedColorways(p);
  if (photographed.length > 0) {
    facts.push(`Style ${p.slug} colourways photographed: ${photographed.length}`);
  }
  return facts;
}

const HOME_POLICY_FACTS = [
  "Site source: every price figure comes from the seller's own current price sheet",
  "Site policy: a named human reviewer signs off every page before publication",
  "Site policy: unstated facts are marked not stated and never estimated",
  "Site policy: every page carries the date its figures were last checked",
  "Site policy: photographs show the seller's own garments",
];

/** The category's display name, falling back to its slug — never to a guess. */
function categoryName(product: Product, locale: Locale, copy: Copy): string {
  if (!product.category) return copy.s.noCategory;
  const entry = localizedCategory(product.category, locale);
  return entry ? entry.name : product.category;
}

function crumbHome(prefix: string, copy: Copy): Breadcrumb {
  return { name: copy.crumb.home, path: prefix || "/" };
}

// ---------------------------------------------------------------------------
// Archetype composers
// ---------------------------------------------------------------------------

/**
 * The home page. Its lead sections are pure `Copy` prose, so with a zero-record
 * catalog the page still carries enough real prose to be worth reading — which
 * is the point: the empty state explains the process honestly rather than
 * apologising in forty words. The thinness gate still fails an empty catalog on
 * facts, which is by design.
 */
/**
 * One linked thumbnail per style, for the hub pages' gallery wall.
 *
 * First photo only, and the link carries the navigation: a reader landing on
 * the index sees the range at a glance and clicks through to the style page.
 * Images never enter bodyText, so this adds no measured words.
 */
function styleThumbnails(styles: Product[], prefix: string): PageImage[] {
  return styles.flatMap((style) =>
    style.photos.slice(0, 1).map((photo) => ({
      src: photo.src,
      alt: photo.alt,
      href: `${prefix}/styles/${style.slug}`,
    })),
  );
}

function composeHome(route: Route, copy: Copy): ComposedPage {
  const config = siteConfig();
  const locale: Locale = route.locale;
  const prefix = localePrefix(locale);
  const styles = localizedProducts(locale);
  const categories = localizedCategories(locale);

  const hasStyles = styles.length > 0;

  return {
    route,
    locale,
    title: copy.title.home(config.name),
    metaDescription: copy.meta.home,
    h1: copy.homeH1,
    lede: copy.s.homeLede(config.name),
    sections: [
      section(copy.h.whoWeAre, {
        paragraphs: [copy.s.homeWhoWeAre],
        facts: [`Seller: ${config.name}`],
      }),

      section(copy.h.howChecked, {
        paragraphs: [copy.s.homeHowChecked],
        facts: HOME_POLICY_FACTS,
      }),

      section(copy.h.whatBuyerGets, {
        paragraphs: [copy.s.homeWhatBuyerGets],
      }),

      section(copy.h.catalogSummary, {
        paragraphs: [
          hasStyles
            ? copy.s.homeSummary(
                styles.length,
                categories.length,
                priceRange(styles.map((p) => p.price), copy),
                sizeUnion(styles) || copy.s.notStated,
                moqNotes(styles) || copy.s.notStated,
              )
            : copy.s.homeEmpty(styles.length, categories.length),
        ],
        facts: catalogFacts(styles, categories.length),
        table: {
          caption: copy.cap.homeSummary,
          head: headers(copy, ["Style no", "Sizes", "Colour count", "Price"]),
          rows: styles.map((p) => [
            p.styleNo ?? copy.s.notStated,
            p.sizes.join(", "),
            String(p.colors.length),
            priceLine(p.price, copy),
          ]),
        },
      }),
    ],
    images: styleThumbnails(styles, prefix),
    breadcrumbs: [crumbHome(prefix, copy)],
    related: [
      {
        label: copy.link.allStyles,
        path: `${prefix}/styles`,
        note: copy.linkNote.allStyles,
      },
      ...categories.map((c) => ({
        label: copy.link.categoryPage(c.name),
        path: `${prefix}/categories/${c.slug}`,
        note: copy.linkNote.categoryPage,
      })),
    ],
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeStylesIndex(route: Route, copy: Copy): ComposedPage {
  const locale: Locale = route.locale;
  const prefix = localePrefix(locale);
  const styles = localizedProducts(locale);
  const categories = localizedCategories(locale);

  const grouped = new Set(categories.map((c) => c.slug));
  const ungrouped = styles.filter((p) => !p.category || !grouped.has(p.category)).length;

  const tableFacts = styles.flatMap(styleRowFacts);
  const countFacts = [`Styles listed: ${styles.length}`, `Categories listed: ${categories.length}`];

  return {
    route,
    locale,
    title: copy.title.stylesIndex,
    metaDescription: copy.meta.stylesIndex,
    h1: copy.title.stylesIndex,
    lede: copy.s.stylesIndexLede,
    sections: [
      section(copy.h.aboutIndex, {
        paragraphs: [copy.s.stylesIndexIntroA, copy.s.stylesIndexIntroB],
        facts: [HOME_POLICY_FACTS[0]!, HOME_POLICY_FACTS[1]!],
      }),

      section(copy.h.stylesTable, {
        paragraphs: [
          styles.length > 0
            ? copy.s.stylesIndexSummary(styles.length, categories.length)
            : copy.s.stylesIndexEmpty,
        ],
        facts: [...countFacts, ...tableFacts],
        table: {
          caption: copy.cap.indexStyles,
          head: headers(copy, ["Style no", "Category", "Sizes", "Colours", "Price"]),
          rows: styles.map((p) => [
            p.styleNo ?? copy.s.noStyleNo,
            categoryName(p, locale, copy),
            p.sizes.join(", "),
            p.colors.join(", "),
            priceLine(p.price, copy),
          ]),
        },
      }),

      section(copy.h.byCategory, {
        paragraphs: [
          ...categories.map((c) =>
            copy.s.categoryGroup(c.name, localizedProductsInCategory(c.slug, locale).length),
          ),
          ...(ungrouped > 0 ? [copy.s.ungroupedNote(ungrouped)] : []),
        ],
        facts: categories.flatMap((c) => [
          `Category ${c.slug}: ${localizedProductsInCategory(c.slug, locale).length} styles`,
        ]),
      }),
    ],
    images: styleThumbnails(styles, prefix),
    breadcrumbs: [
      crumbHome(prefix, copy),
      { name: copy.crumb.styles, path: `${prefix}/styles` },
    ],
    related: styles.map((p) => ({
      label: copy.link.stylePage(p.name),
      path: `${prefix}/styles/${p.slug}`,
      note: p.tagline,
    })),
    sources: [],
    bodyText: "",
    facts: [],
  };
}

function composeStyle(p: Product, route: Route, copy: Copy): ComposedPage {
  const locale: Locale = route.locale;
  const prefix = localePrefix(locale);
  const year = new Date().getFullYear();

  const styleCategory = p.category ? localizedCategory(p.category, locale) : undefined;
  const photographed = photographedColorways(p);

  const sections: Section[] = [
    ...(p.design ? [section(copy.h.theDesign, { paragraphs: paragraphs(p.design) })] : []),

    ...(p.features.length > 0
      ? [
          section(copy.h.designDetails, {
            bullets: p.features,
            facts: p.features.map((feature) => `${p.name} design detail: ${feature}`),
          }),
        ]
      : []),

    section(copy.h.atAGlance, {
      paragraphs: [copy.s.glanceIntro],
      facts: styleRowFacts(p),
      table: {
        caption: copy.cap.atGlance(p.name),
        head: headers(copy, ["Detail", "Value"]),
        rows: [
          [copy.th["Style no"]!, p.styleNo ?? copy.s.noStyleNo],
          [copy.th.Category!, styleCategory ? styleCategory.name : (p.category ?? copy.s.noCategory)],
          [copy.th.Sizes!, p.sizes.join(", ")],
          [copy.th.Colours!, p.colors.join(", ")],
          [copy.th.Price!, priceLine(p.price, copy)],
          [copy.th.MOQ!, p.moqNote],
        ],
      },
    }),

    ...(photographed.length > 0
      ? [
          section(copy.h.colourways, {
            paragraphs: [copy.s.colourwayIntro(photographed.length, p.colors.length)],
            bullets: photographed,
            facts: photographed.map((colorway) => `${p.name} colourway photographed: ${colorway}`),
          }),
        ]
      : []),

    ...(p.faq.length > 0
      ? [
          section(copy.h.questionsBuyers, {
            paragraphs: [copy.s.faqIntro],
            bullets: p.faq.flatMap((entry) => [`${entry.question} ${entry.answer}`]),
            facts: p.faq.map((entry) => `${entry.question} ${entry.answer}`),
          }),
        ]
      : []),
  ];

  return {
    route,
    locale,
    title: copy.title.style(p.name, year),
    metaDescription: copy.meta.style(p.name),
    h1: p.name,
    lede: p.tagline,
    sections,
    breadcrumbs: [
      crumbHome(prefix, copy),
      { name: copy.crumb.styles, path: `${prefix}/styles` },
      { name: p.name, path: `${prefix}/styles/${p.slug}` },
    ],
    related: [
      ...(styleCategory
        ? [
            {
              label: copy.link.categoryPage(styleCategory.name),
              path: `${prefix}/categories/${styleCategory.slug}`,
              note: copy.linkNote.categoryPage,
            },
          ]
        : []),
      {
        label: copy.link.allStyles,
        path: `${prefix}/styles`,
        note: copy.linkNote.allStyles,
      },
    ],
    sources: p.sources,
    images: p.photos.map((photo) => ({ src: photo.src, alt: photo.alt })),
    bodyText: "",
    facts: [],
    updatedAt: p.review.reviewedAt,
  };
}

function composeCategoryPage(entry: Category, route: Route, copy: Copy): ComposedPage {
  const locale: Locale = route.locale;
  const prefix = localePrefix(locale);
  const year = new Date().getFullYear();

  const inCategory = localizedProductsInCategory(entry.slug, locale);
  const hasStyles = inCategory.length > 0;

  const bodyFacts = [
    `Category: ${entry.slug}`,
    `Styles in ${entry.slug}: ${inCategory.length}`,
  ];
  if (hasStyles) {
    const prices = inCategory.map((p) => p.price);
    bodyFacts.push(
      `Price range in ${entry.slug}: ${amountText(Math.min(...prices.map((x) => x.amount)))}–${amountText(Math.max(...prices.map((x) => x.amount)))} ${prices[0]!.currency} ${prices[0]!.unit} (${prices[0]!.basis})`,
    );
    const sizes = sizeUnion(inCategory);
    if (sizes) bodyFacts.push(`Size run union in ${entry.slug}: ${sizes}`);
  }

  const sections: Section[] = [
    section(copy.h.categoryCovers, {
      paragraphs: paragraphs(entry.description),
      facts: [bodyFacts[0]!, bodyFacts[1]!],
    }),
    section(copy.h.howToChoose, {
      paragraphs: paragraphs(entry.buyingGuide),
    }),
    section(copy.h.stylesInCategory, {
      paragraphs: [
        hasStyles
          ? copy.s.categorySummary(
              inCategory.length,
              priceRange(inCategory.map((p) => p.price), copy),
              sizeUnion(inCategory) || copy.s.notStated,
            )
          : copy.s.categoryNoStyles,
      ],
      facts: [...bodyFacts.slice(2), ...inCategory.flatMap((p) => styleRowFacts(p))],
      table: {
        caption: copy.cap.categoryStyles(entry.name),
        head: headers(copy, ["Style no", "Sizes", "Colours", "Price"]),
        rows: inCategory.map((p) => [
          p.styleNo ?? copy.s.noStyleNo,
          p.sizes.join(", "),
          p.colors.join(", "),
          priceLine(p.price, copy),
        ]),
      },
    }),
  ];

  return {
    route,
    locale,
    title: copy.title.category(entry.name, year),
    metaDescription: copy.meta.category(entry.name),
    h1: entry.name,
    lede: copy.s.categoryLede(entry.name),
    sections,
    images: styleThumbnails(inCategory, prefix),
    breadcrumbs: [
      crumbHome(prefix, copy),
      { name: entry.name, path: route.path },
    ],
    related: inCategory.map((p) => ({
      label: copy.link.stylePage(p.name),
      path: `${prefix}/styles/${p.slug}`,
      note: p.tagline,
    })),
    sources: entry.sources,
    bodyText: "",
    facts: [],
    updatedAt: entry.review.reviewedAt,
  };
}

// ---------------------------------------------------------------------------
// Dispatcher
// ---------------------------------------------------------------------------

/**
 * Flatten the page into measured text and its fact list.
 *
 * `images` is intentionally NOT read here: alt text belongs to the gallery, and
 * counting it as prose would let a thin page look thick by shipping more
 * photos. The gate measures what the reader actually reads.
 */
function finalize(
  page: Omit<ComposedPage, "bodyText" | "facts">,
  extraFacts: string[],
): ComposedPage {
  const parts: Array<string | undefined> = [page.h1, page.lede];
  const collected: string[] = [];

  for (const part of page.sections) {
    parts.push(part.heading, ...part.paragraphs);
    if (part.bullets) parts.push(...part.bullets);
    if (part.table) {
      parts.push(part.table.caption ?? "", ...part.table.head, ...part.table.rows.flat());
    }
    collected.push(...part.facts);
  }

  return {
    ...page,
    facts: [...collected, ...extraFacts],
    bodyText: parts
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join("\n"),
  };
}

/**
 * Compose the page for a route, in the route's locale.
 *
 * Returns `undefined` when the route's backing record is not publishable or not
 * translated. Callers turn that into a 404, which is the correct outcome: an
 * unapproved or half-translated page must not render at all.
 */
export function composePage(route: Route): ComposedPage | undefined {
  const locale = route.locale;
  const copy = COPY[locale];
  const [slug] = route.entities;

  switch (route.archetype) {
    case "home":
      return finalize(composeHome(route, copy), []);
    case "styles-index":
      return finalize(composeStylesIndex(route, copy), []);
    case "style": {
      const p = slug ? localizedProduct(slug, locale) : undefined;
      return p ? finalize(composeStyle(p, route, copy), []) : undefined;
    }
    case "category": {
      const entry = slug ? localizedCategory(slug, locale) : undefined;
      return entry ? finalize(composeCategoryPage(entry, route, copy), []) : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * Every publishable route that actually composes, with its page.
 *
 * This is what the quality gate iterates and what the sitemap emits. Because
 * both come from here, a route can never be advertised in the sitemap without
 * having been through the gate.
 */
export function composedRoutes(): Array<{ route: Route; page: ComposedPage }> {
  const out: Array<{ route: Route; page: ComposedPage }> = [];
  for (const route of publishableRoutes()) {
    const page = composePage(route);
    if (page) out.push({ route, page });
  }
  return out;
}
