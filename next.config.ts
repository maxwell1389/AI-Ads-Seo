import type { NextConfig } from "next";

/**
 * Every SEO route is prerendered from the reviewed data layer via
 * `generateStaticParams` with `dynamicParams = false`. There is no runtime
 * database, and a route cannot render a record that has not been approved.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // This repo has a hand-written CLAUDE.md carrying the project's actual rules —
  // never invent a number, never self-approve, never bypass the gate. A
  // generated AGENTS.md would sit beside it as a second, weaker source of
  // truth, so it is switched off rather than maintained.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
