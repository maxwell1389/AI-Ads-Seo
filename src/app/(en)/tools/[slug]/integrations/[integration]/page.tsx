import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { integrationPages, product, products, routeFor } from "@/lib/store";

interface Props {
  params: Promise<{ slug: string; integration: string }>;
}

/**
 * Enumerated only for integrations that clear the substance bar in
 * `integrationPages`. An integration entry with no setup steps stays in the
 * product record and the spec table, but never becomes a URL.
 */
export function generateStaticParams() {
  return products().flatMap((item) =>
    integrationPages(item).map((integration) => ({
      slug: item.slug,
      integration: integration.slug,
    })),
  );
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, integration } = await params;
  const route = routeFor(`/tools/${slug}/integrations/${integration}`);
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default async function IntegrationPage({ params }: Props) {
  const { slug, integration } = await params;
  const route = routeFor(`/tools/${slug}/integrations/${integration}`);
  const page = route ? composePage(route) : undefined;
  if (!page) notFound();
  return <PageView page={page} product={product(slug)} variant="cta" />;
}
