import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { comparisons, routeFor } from "@/lib/store";

interface Props {
  params: Promise<{ pair: string }>;
}

export function generateStaticParams() {
  return comparisons().map((item) => ({ pair: item.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pair } = await params;
  const route = routeFor(`/compare/${pair}`);
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default async function ComparisonPage({ params }: Props) {
  const { pair } = await params;
  const route = routeFor(`/compare/${pair}`);
  const page = route ? composePage(route) : undefined;
  if (!page) notFound();
  return <PageView page={page} variant="cta" />;
}
