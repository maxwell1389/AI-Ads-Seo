import type { Metadata } from "next";
import { MethodologyPageContent, methodologyMetadata } from "@/components/StaticPages";

export const dynamic = "force-static";

export const metadata: Metadata = methodologyMetadata("en");

export default function Page() {
  return <MethodologyPageContent locale="en" />;
}
