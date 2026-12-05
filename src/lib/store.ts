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
import { isPublishable } from "./quality/review.ts";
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

function load(): Cache {
  if (cache) return cache;
  cache = {
    siteConfig: readJsonFile("site.config.json", SiteConfigSchema),
    categories: readJsonDir("categories", CategorySchema),
    products: readJsonDir("products", ProductSchema),
    comparisons: readJsonDir("comparisons", ComparisonSchema),
    useCases: readJsonDir("use-cases", UseCaseSchema),
    questions: readJsonDir("questions", QuestionSchema),
  };
  return cache;
}

/** Drop the memo. Used by the CLI tools after they write to `data/`. */
export function resetStoreCache(): void {
  cache = null;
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

function publishable<T extends { review: Review }>(records: T[]): T[] {
  if (!previewDrafts()) {
    return records.filter((record) => isPublishable(record.review));
  }
  return records.filter((record) => record.review.reviewStatus !== "rejected");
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
  archetype: Archetype;
  /** Product slugs this page is about. Drives breadcrumbs and internal links. */
  entities: string[];
  /** 0–1. Higher ranks first in the sitemap. */
  priority: number;
}

/**
 * Every publishable route on the site.
 *
 * This single list is the contract between the routes (`generateStaticParams`),
 * the sitemap, and the quality gate. Deriving all three from one source is what
 * makes it impossible for the sitemap to advertise a page the gate rejected, or
 * for a page to be built that never gets checked.
 */
export function publishableRoutes(): Route[] {
  const routes: Route[] = [
    { path: "/", archetype: "home", entities: [], priority: 1.0 },
    { path: "/tools", archetype: "tools-index", entities: [], priority: 0.9 },
  ];

  for (const item of products()) {
    routes.push({ path: `/tools/${item.slug}`, archetype: "product", entities: [item.slug], priority: 0.9 });
    routes.push({ path: `/tools/${item.slug}/pricing`, archetype: "pricing", entities: [item.slug], priority: 0.8 });
    routes.push({
      path: `/tools/${item.slug}/alternatives`,
      archetype: "alternatives",
      entities: [item.slug],
      priority: 0.7,
    });
    for (const integration of integrationPages(item)) {
      routes.push({
        path: `/tools/${item.slug}/integrations/${integration.slug}`,
        archetype: "integration",
        entities: [item.slug],
        priority: 0.5,
      });
    }
  }

  for (const item of comparisons()) {
    routes.push({ path: `/compare/${item.slug}`, archetype: "comparison", entities: [...item.products], priority: 0.8 });
  }
  for (const item of useCases()) {
    routes.push({
      path: `/use-cases/${item.slug}`,
      archetype: "use-case",
      entities: item.picks.map((p) => p.product),
      priority: 0.7,
    });
  }
  for (const item of categories()) {
    routes.push({ path: `/best/${item.slug}`, archetype: "category", entities: [], priority: 0.8 });
  }
  for (const item of questions()) {
    routes.push({
      path: `/questions/${item.slug}`,
      archetype: "question",
      entities: item.products,
      priority: 0.6,
    });
  }

  return routes;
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
