/**
 * The data access layer — the only module that knows records live on disk.
 *
 * Everything above this (routes, sitemap, quality gate) sees typed records and
 * has no idea whether they came from `data/*.json`, Postgres or an API. Swapping
 * the storage engine means rewriting this file and nothing else.
 *
 * Loading is build-time only. These functions read the filesystem, so they must
 * never be imported into a client component.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { blockingIssues, catalogIssues, type CatalogIssue } from "./catalog.ts";
import { DEFAULT_LOCALE, LOCALES, localePrefix, parseLocalePath, type Locale } from "./i18n.ts";
import { isPublishable } from "./quality/review.ts";
import {
  localizeCategory,
  localizeComparison,
  localizeProduct,
  localizeQuestion,
  localizeUseCase,
  recordMissingTranslations,
} from "./translate.ts";
import {
  CategorySchema,
  ComparisonSchema,
  ProductSchema,
  QuestionSchema,
  SiteConfigSchema,
  UseCaseSchema,
  type Category,
  type Comparison,
  type Product,
  type Question,
  type Review,
  type SiteConfig,
  type UseCase,
} from "./schema.ts";
import { slugify } from "./slug.ts";

const DATA_DIR = path.join(process.cwd(), "data");

/**
 * Turn a ZodError into something a reviewer can act on in a build log: the
 * field path and what was wrong with it, one per line.
 */
function formatZodError(file: string, error: z.ZodError): string {
  const lines = error.issues.map((issue) => {
    const at = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    return `    ${at}: ${issue.message}`;
  });
  return `Invalid record ${file}:\n${lines.join("\n")}`;
}

function readJsonFile<T>(relative: string, schema: z.ZodType<T>): T {
  const absolute = path.join(DATA_DIR, relative);
  if (!existsSync(absolute)) {
    throw new Error(`Missing required data file: ${relative}`);
  }
  const result = schema.safeParse(JSON.parse(readFileSync(absolute, "utf8")));
  if (!result.success) throw new Error(formatZodError(relative, result.error));
  return result.data;
}

function readJsonDir<T>(dir: string, schema: z.ZodType<T>): T[] {
  const absolute = path.join(DATA_DIR, dir);
  if (!existsSync(absolute)) return [];

  return readdirSync(absolute)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      const relative = `${dir}/${name}`;
      const result = schema.safeParse(JSON.parse(readFileSync(path.join(absolute, name), "utf8")));
      if (!result.success) throw new Error(formatZodError(relative, result.error));
      return result.data;
    });
}

interface Cache {
  siteConfig: SiteConfig;
  categories: Category[];
  products: Product[];
  comparisons: Comparison[];
  useCases: UseCase[];
  questions: Question[];
}

let cache: Cache | null = null;

/**
 * Load and memoise the catalog.
 *
 * Memoisation is skipped outside production. Records are edited while the dev
 * server is running — that is the whole point of the preview workflow — and a
 * process-lifetime cache would silently serve the pre-edit data, making a
 * freshly added translation look like a 404. Production builds read the disk
 * once per build, where the cache is pure upside.
 */
function load(): Cache {
  const memoise = process.env.NODE_ENV === "production";
  if (memoise && cache) return cache;
  const loaded: Cache = {
    siteConfig: readJsonFile("site.config.json", SiteConfigSchema),
    categories: readJsonDir("categories", CategorySchema),
    products: readJsonDir("products", ProductSchema),
    comparisons: readJsonDir("comparisons", ComparisonSchema),
    useCases: readJsonDir("use-cases", UseCaseSchema),
    questions: readJsonDir("questions", QuestionSchema),
  };

  // Translation coverage is derived from the same records, so it has to be
  // invalidated on the same schedule or the two would disagree about which
  // locale pages exist.
  gapCache.clear();
  if (memoise) cache = loaded;
  return loaded;
}

/** Drop the memo. Used by the CLI tools after they write to `data/`. */
export function resetStoreCache(): void {
  cache = null;
  gapCache.clear();
}

/**
 * Whether drafts render locally.
 *
 * Reviewing a page you cannot see is not review. This flag lets an operator run
 * `pnpm dev` against unapproved records so they can read the actual page before
 * approving it.
 *
 * It is guarded by NODE_ENV as well as the env var, so it cannot be turned on
 * in a production build by accident or by setting a variable in the Vercel
 * dashboard. Rejected records never render, in either mode — a rejection is a
 * decision, not a pending state.
 */
function previewDrafts(): boolean {
  return (
    process.env.TOOLPROOF_PREVIEW_DRAFTS === "1" && process.env.NODE_ENV !== "production"
  );
}

export function isPreviewingDrafts(): boolean {
  return previewDrafts();
}

/** The one visibility rule, so the route list and the accessors cannot disagree. */
function isVisible(review: Review): boolean {
  return previewDrafts()
    ? review.reviewStatus !== "rejected"
    : isPublishable(review);
}

function publishable<T extends { review: Review }>(records: T[]): T[] {
  return records.filter((record) => isVisible(record.review));
}

export interface ResolvedCta {
  headline: string;
  body: string;
  buttonLabel: string;
  /** Already locale-prefixed. Callers must not add the prefix again. */
  href: string;
}

/**
 * The call to action for a locale, with the prefix already applied.
 *
 * One resolver, because there is more than one place that renders a CTA: the
 * header button on every page and the conversion block on content pages. When
 * those resolved the config independently, the header kept shipping the English
 * button label onto Chinese pages — and the locale-consistency gate could not
 * catch it, because site chrome is deliberately excluded from the measured body
 * text. Deriving both from here removes the possibility of them diverging.
 */
export function ctaFor(locale: Locale): ResolvedCta {
  const config = siteConfig();
  const override = locale === "zh" ? config.locales.zh?.cta : undefined;
  return {
    headline: override?.headline ?? config.cta.headline,
    body: override?.body ?? config.cta.body,
    buttonLabel: override?.buttonLabel ?? config.cta.buttonLabel,
    href: `${localePrefix(locale)}${config.cta.href}`,
  };
}

/**
 * Site configuration.
 *
 * The domain is overridable by `NEXT_PUBLIC_SITE_DOMAIN` so a preview
 * deployment or a domain change does not need a data commit. The committed
 * default is a reserved `.example.com` host: that is deliberate, so a missing
 * override produces obviously-broken canonicals rather than plausible ones
 * pointing at someone else's site.
 */
export function siteConfig(): SiteConfig {
  const config = load().siteConfig;
  const override = process.env.NEXT_PUBLIC_SITE_DOMAIN;
  if (!override) return config;
  return { ...config, domain: override.replace(/\/+$/, "") };
}

// --- all records, review status ignored (for the review and generator tools) --

export function allCategories(): Category[] {
  return load().categories;
}
export function allProducts(): Product[] {
  return load().products;
}
export function allComparisons(): Comparison[] {
  return load().comparisons;
}
export function allUseCases(): UseCase[] {
  return load().useCases;
}
export function allQuestions(): Question[] {
  return load().questions;
}

// --- publishable records only (for routes, sitemap, and anything user-facing) --

export function categories(): Category[] {
  return publishable(load().categories);
}
export function products(): Product[] {
  return publishable(load().products);
}
export function comparisons(): Comparison[] {
  return publishable(load().comparisons);
}
export function useCases(): UseCase[] {
  return publishable(load().useCases);
}
export function questions(): Question[] {
  return publishable(load().questions);
}

export function product(slug: string): Product | undefined {
  return products().find((p) => p.slug === slug);
}
export function category(slug: string): Category | undefined {
  return categories().find((c) => c.slug === slug);
}
export function comparison(slug: string): Comparison | undefined {
  return comparisons().find((c) => c.slug === slug);
}
export function useCase(slug: string): UseCase | undefined {
  return useCases().find((u) => u.slug === slug);
}
export function question(slug: string): Question | undefined {
  return questions().find((q) => q.slug === slug);
}

/** Products in a category, best-rated first. */
export function productsInCategory(categorySlug: string): Product[] {
  return products()
    .filter((p) => p.category === categorySlug)
    .sort((a, b) => b.rating.overall - a.rating.overall);
}

/** Every integration on a product, with the route slug it would use. */
export function productIntegrations(product: Product) {
  return product.integrations.map((integration) => ({
    ...integration,
    slug: slugify(integration.name),
  }));
}

/**
 * Integrations substantial enough to warrant their own page.
 *
 * The bar is "has at least three concrete setup steps". An integration entry
 * without them still belongs in the product record — it belongs in the spec
 * table on the hub page — it just does not get a URL of its own. Gating the
 * route here rather than letting the page be built and rejected later keeps the
 * sitemap, the nav and the quality gate in agreement.
 */
export function integrationPages(product: Product) {
  return productIntegrations(product).filter(
    (integration) => (integration.setup?.length ?? 0) >= 3,
  );
}

export function integrationPage(product: Product, integrationSlug: string) {
  return integrationPages(product).find((i) => i.slug === integrationSlug);
}

// --- routes ----------------------------------------------------------------

export type Archetype =
  | "home"
  | "tools-index"
  | "product"
  | "pricing"
  | "alternatives"
  | "integration"
  | "comparison"
  | "use-case"
  | "category"
  | "question";

export interface Route {
  path: string;
  locale: Locale;
  archetype: Archetype;
  /** Product slugs this page is about. Drives breadcrumbs and internal links. */
  entities: string[];
  /** 0–1. Higher ranks first in the sitemap. */
  priority: number;
}

// --- localised records -----------------------------------------------------

/*
 * Localisation happens here, at the read boundary, rather than inside the
 * composers. A composer receives a product whose prose is already in the
 * target language and never branches on locale, which is what keeps one
 * composition path serving both languages instead of two that can diverge.
 *
 * The filter matters as much as the swap. For a non-default locale these
 * accessors return ONLY records that are fully translated — never a record
 * with its English prose left in place. Falling back to English would produce
 * a page tagged `zh` whose product names, taglines and verdicts are English,
 * which is worse than not having the page: it reads as machine-sloppy and the
 * locale-consistency gate exists precisely to stop it. Dropping the record
 * instead means a partially translated catalog publishes the pages it can and
 * omits the rest, so translation can be rolled out one record at a time.
 */

function filePath(kind: string, slug: string): string {
  return `data/${kind}/${slug}.json`;
}

/** Untranslated strings per record file, for one locale. Memoised per load. */
const gapCache = new Map<Locale, Map<string, string[]>>();

function gapsByFile(locale: Locale): Map<string, string[]> {
  const cached = gapCache.get(locale);
  if (cached) return cached;

  const map = new Map<string, string[]>();
  if (locale === DEFAULT_LOCALE) {
    gapCache.set(locale, map);
    return map;
  }

  const collect = (file: string, missing: string[]) => {
    if (missing.length > 0) map.set(file, missing);
  };

  for (const item of allProducts()) {
    collect(filePath("products", item.slug), recordMissingTranslations({ kind: "product", value: item }, locale));
  }
  for (const item of allComparisons()) {
    collect(filePath("comparisons", item.slug), recordMissingTranslations({ kind: "comparison", value: item }, locale));
  }
  for (const item of allUseCases()) {
    collect(filePath("use-cases", item.slug), recordMissingTranslations({ kind: "useCase", value: item }, locale));
  }
  for (const item of allCategories()) {
    collect(filePath("categories", item.slug), recordMissingTranslations({ kind: "other", value: item }, locale));
  }
  for (const item of allQuestions()) {
    collect(filePath("questions", item.slug), recordMissingTranslations({ kind: "other", value: item }, locale));
  }

  gapCache.set(locale, map);
  return map;
}

/**
 * Whether a record is visible in a locale: approved (or a draft, under the
 * local preview flag) AND fully translated for that locale.
 *
 * Goes through `isVisible` rather than calling `isPublishable` directly so the
 * preview flag keeps working — the two filters have to agree, or the review
 * tooling and the route list disagree about what exists.
 */
function publishableIn(kind: string, slug: string, review: Review, locale: Locale): boolean {
  if (!isVisible(review)) return false;
  if (locale === DEFAULT_LOCALE) return true;
  return (gapsByFile(locale).get(filePath(kind, slug))?.length ?? 0) === 0;
}

/** Every untranslated string that blocks a record from having a locale page. */
export function recordGaps(locale: Locale): Array<{ path: string; missing: string[] }> {
  return [...gapsByFile(locale).entries()].map(([path, missing]) => ({ path, missing }));
}

export function localizedProducts(locale: Locale): Product[] {
  return products()
    .filter((item) => publishableIn("products", item.slug, item.review, locale))
    .map((item) => localizeProduct(item, locale));
}

export function localizedProduct(slug: string, locale: Locale): Product | undefined {
  return localizedProducts(locale).find((item) => item.slug === slug);
}

export function localizedComparisons(locale: Locale): Comparison[] {
  return comparisons()
    .filter((item) => publishableIn("comparisons", item.slug, item.review, locale))
    .map((item) => localizeComparison(item, locale));
}

export function localizedComparison(slug: string, locale: Locale): Comparison | undefined {
  return localizedComparisons(locale).find((item) => item.slug === slug);
}

export function localizedUseCases(locale: Locale): UseCase[] {
  return useCases()
    .filter((item) => publishableIn("use-cases", item.slug, item.review, locale))
    .map((item) => localizeUseCase(item, locale));
}

export function localizedUseCase(slug: string, locale: Locale): UseCase | undefined {
  return localizedUseCases(locale).find((item) => item.slug === slug);
}

export function localizedCategories(locale: Locale): Category[] {
  return categories()
    .filter((item) => publishableIn("categories", item.slug, item.review, locale))
    .map((item) => localizeCategory(item, locale));
}

export function localizedCategory(slug: string, locale: Locale): Category | undefined {
  return localizedCategories(locale).find((item) => item.slug === slug);
}

export function localizedQuestions(locale: Locale): Question[] {
  return questions()
    .filter((item) => publishableIn("questions", item.slug, item.review, locale))
    .map((item) => localizeQuestion(item, locale));
}

export function localizedQuestion(slug: string, locale: Locale): Question | undefined {
  return localizedQuestions(locale).find((item) => item.slug === slug);
}

/** Products in a category for a locale, best-rated first. */
export function localizedProductsInCategory(categorySlug: string, locale: Locale): Product[] {
  return localizedProducts(locale)
    .filter((item) => item.category === categorySlug)
    .sort((a, b) => b.rating.overall - a.rating.overall);
}

/**
 * Every publishable route on the site, across all locales.
 *
 * This single list is the contract between the routes (`generateStaticParams`),
 * the sitemap, and the quality gate. Deriving all three from one source is what
 * makes it impossible for the sitemap to advertise a page the gate rejected, or
 * for a page to be built that never gets checked.
 *
 * A non-default-locale route exists only when the backing record is both
 * approved and fully translated. A half-translated record produces no page
 * rather than a half-translated one.
 */
export function publishableRoutes(): Route[] {
  return LOCALES.flatMap((locale) => routesForLocale(locale));
}

function routesForLocale(locale: Locale): Route[] {
  const prefix = localePrefix(locale);

  /*
   * The home route needs care: naive concatenation gives "/zh/" for the
   * prefixed locale and "/" for the default one. A trailing slash would not
   * match the URL a browser actually requests, so the page would 404 while the
   * sitemap and canonical advertised a path nothing serves.
   */
  const at = (path: string, archetype: Archetype, entities: string[], priority: number): Route => ({
    path: path === "/" ? prefix || "/" : `${prefix}${path}`,
    locale,
    archetype,
    entities,
    priority,
  });

  /*
   * The localised accessors already apply both gates — approved review AND
   * complete translation — so this function only has to enumerate. That is the
   * point of filtering at the read boundary: there is no second place here
   * where the two conditions could be applied inconsistently.
   */
  const productsForLocale = localizedProducts(locale);
  const comparisonsForLocale = localizedComparisons(locale);
  const useCasesForLocale = localizedUseCases(locale);
  const categoriesForLocale = localizedCategories(locale);
  const questionsForLocale = localizedQuestions(locale);

  /*
   * The default locale always gets a home page and an index, even with an empty
   * catalog. They will fail the thinness check, which is the point: the build
   * refuses to ship an empty site. Suppressing the routes instead would let a
   * catalog with nothing approved deploy "successfully" as a 404 homepage.
   *
   * A non-default locale is the opposite case. Its hub pages exist only to list
   * translated records, so with none translated there is nothing to list and no
   * page to serve — emitting routes here would produce the half-translated page
   * the locale-consistency check exists to block.
   */
  if (locale !== DEFAULT_LOCALE && productsForLocale.length === 0) return [];

  const routes: Route[] = [
    at("/", "home", [], 1.0),
    at("/tools", "tools-index", [], 0.9),
  ];

  for (const item of productsForLocale) {
    routes.push(at(`/tools/${item.slug}`, "product", [item.slug], 0.9));
    routes.push(at(`/tools/${item.slug}/pricing`, "pricing", [item.slug], 0.8));
    routes.push(at(`/tools/${item.slug}/alternatives`, "alternatives", [item.slug], 0.7));
    for (const integration of integrationPages(item)) {
      routes.push(
        at(`/tools/${item.slug}/integrations/${integration.slug}`, "integration", [item.slug], 0.5),
      );
    }
  }

  for (const item of comparisonsForLocale) {
    routes.push(at(`/compare/${item.slug}`, "comparison", [...item.products], 0.8));
  }
  for (const item of useCasesForLocale) {
    routes.push(at(`/use-cases/${item.slug}`, "use-case", item.picks.map((p) => p.product), 0.7));
  }
  for (const item of categoriesForLocale) {
    routes.push(at(`/best/${item.slug}`, "category", [], 0.8));
  }
  for (const item of questionsForLocale) {
    routes.push(at(`/questions/${item.slug}`, "question", item.products, 0.6));
  }

  return routes;
}

/** The same page in every locale it exists in. Drives hreflang alternates. */
export function alternatesFor(path: string): Array<{ locale: Locale; path: string }> {
  const { path: bare } = parseLocalePath(path);
  return publishableRoutes()
    .filter((route) => parseLocalePath(route.path).path === bare)
    .map((route) => ({ locale: route.locale, path: route.path }));
}

/**
 * Look a route up by path.
 *
 * Routes resolve themselves through this rather than constructing a `Route`
 * literal, so the archetype and entity list a page sees are always the ones the
 * sitemap and the quality gate used. Constructing them separately is how a page
 * ends up checked as one archetype and rendered as another.
 */
export function routeFor(path: string): Route | undefined {
  return publishableRoutes().find((route) => route.path === path);
}

/** Integrity of the whole catalog, reviewed records and drafts alike. */
export function catalogReport(): CatalogIssue[] {
  return catalogIssues({
    products: load().products,
    comparisons: load().comparisons,
    useCases: load().useCases,
    questions: load().questions,
    categories: load().categories,
  });
}

/** Throws with every blocking problem listed, so the build fails loudly. */
export function assertCatalogIsValid(): void {
  const blocking = blockingIssues(catalogReport());
  if (blocking.length > 0) {
    throw new Error(
      `Catalog has ${blocking.length} integrity error(s):\n${blocking
        .map((i) => `  - ${i.message}`)
        .join("\n")}`,
    );
  }
}
