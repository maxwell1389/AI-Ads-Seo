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
 * eleven route files would duplicate that wiring eleven times and give eleven
 * chances for the two languages to diverge.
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

  const isProductPage = ["product", "pricing", "alternatives", "integration"].includes(
    route.archetype,
  );
  return (
    <PageView
      page={page}
      product={isProductPage ? localizedProduct(route.entities[0]!, "zh") : undefined}
      variant="cta"
    />
  );
}
