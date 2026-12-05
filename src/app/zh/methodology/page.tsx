import type { Metadata } from "next";
import { MethodologyPageContent, methodologyMetadata } from "@/components/StaticPages";

export const dynamic = "force-static";

export const metadata: Metadata = methodologyMetadata("zh");

export default function Page() {
  return <MethodologyPageContent locale="zh" />;
}
