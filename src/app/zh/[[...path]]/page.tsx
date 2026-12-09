import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { localizedProduct, publishableRoutes, routeFor } from "@/lib/store";

/**
 * The entire Chinese route tree in one file.
 *
 * Every `/zh/...` page is composed by the same `composePage` that builds the
 * English one, differing only in the `locale` carried by its `Route`. Mirroring
 * every route file would duplicate that wiring once per route and give each
 * copy its own chance to diverge from the other language.
 *
 * `/zh/methodology` and `/zh/contact` have their own route files, which take
 * precedence over this catch-all — they are hand-authored pages, not composed
 * from records, so they are not in `publishableRoutes`.
 */
interface Props {
  params: Promise<{ path?: string[] }>;
}

function routePathFor(segments: string[] | undefined): string {
  if (!segments || segments.length === 0) return "/zh";
  return `/zh/${segments.join("/")}`;
}

export function generateStaticParams() {
  return publishableRoutes()
    .filter((route) => route.locale === "zh")
    .map((route) => ({
      path: route.path === "/zh" ? [] : route.path.replace(/^\/zh\//, "").split("/"),
    }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path } = await params;
  const route = routeFor(routePathFor(path));
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default async function ZhPage({ params }: Props) {
  const { path } = await params;
  const route = routeFor(routePathFor(path));
  const page = route ? composePage(route) : undefined;
  if (!route || !page) notFound();

  /*
   * Only the style archetype is about a single record, so only it carries a
   * product down to PageView (for the Product/Offer JSON-LD). `localizedProduct`
   * returns the translated record, or undefined when the style is not fully
   * translated — in which case there is no route here in the first place.
   * Home, styles-index and category pages list records; they need none.
   */
  const product =
    route.archetype === "style" ? localizedProduct(route.entities[0]!, "zh") : undefined;
  return <PageView page={page} product={product} />;
}
