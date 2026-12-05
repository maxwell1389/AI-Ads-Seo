import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { product, products, routeFor } from "@/lib/store";

interface Props {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return products().map((item) => ({ slug: item.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const route = routeFor(`/tools/${slug}/alternatives`);
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default async function AlternativesPage({ params }: Props) {
  const { slug } = await params;
  const route = routeFor(`/tools/${slug}/alternatives`);
  const page = route ? composePage(route) : undefined;
  if (!page) notFound();
  return <PageView page={page} product={product(slug)} variant="cta" />;
}
