import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageView } from "@/components/PageView";
import { composePage } from "@/lib/compose";
import { buildMetadata } from "@/lib/seo/metadata";
import { questions, routeFor } from "@/lib/store";

interface Props {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return questions().map((item) => ({ slug: item.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const route = routeFor(`/questions/${slug}`);
  const page = route ? composePage(route) : undefined;
  return page ? buildMetadata(page) : {};
}

export default async function QuestionPage({ params }: Props) {
  const { slug } = await params;
  const route = routeFor(`/questions/${slug}`);
  const page = route ? composePage(route) : undefined;
  if (!page) notFound();
  return <PageView page={page} variant="cta" />;
}
