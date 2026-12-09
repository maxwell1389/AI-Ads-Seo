import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { routeFor } from "@/lib/store";

export const dynamic = "force-static";

export function generateMetadata(): Metadata {
  const route = routeFor("/styles");
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default function StylesIndexPage() {
  const route = routeFor("/styles");
  const page = route ? composePage(route) : undefined;
  if (!page) notFound();
  return <PageView page={page} />;
}
