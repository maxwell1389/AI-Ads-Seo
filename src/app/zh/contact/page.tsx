import type { Metadata } from "next";
import { ContactPageContent, contactMetadata } from "@/components/StaticPages";

export const dynamic = "force-static";

export const metadata: Metadata = contactMetadata("zh");

export default function Page() {
  return <ContactPageContent locale="zh" />;
}
