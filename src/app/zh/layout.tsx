import type { Metadata } from "next";
import { RootShell } from "@/components/RootShell";
import { siteConfig } from "@/lib/store";

const config = siteConfig();

export const metadata: Metadata = {
  metadataBase: new URL(config.domain),
  title: {
    default: `${config.name} — ${config.tagline}`,
    template: `%s | ${config.name}`,
  },
  description: config.description,
  applicationName: config.name,
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  },
  formatDetection: { telephone: false, address: false, email: false },
};

export default function ChineseLayout({ children }: { children: React.ReactNode }) {
  return <RootShell locale="zh">{children}</RootShell>;
}
