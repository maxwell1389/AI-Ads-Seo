import { describe, expect, it } from "vitest";
import { isIndexableHost, isPlaceholderDomain } from "./text.ts";

describe("isPlaceholderDomain", () => {
  it("flags the reserved documentation host", () => {
    expect(isPlaceholderDomain("https://toolproof.example.com")).toBe(true);
    expect(isPlaceholderDomain("https://example.com")).toBe(true);
  });

  it("passes a real domain", () => {
    expect(isPlaceholderDomain("https://toolproof.com")).toBe(false);
  });
});

/*
 * The failure this prevents: deploying to the free *.vercel.app host while
 * waiting for a real domain, with robots.txt wide open. Google indexes the
 * throwaway host, and moving to the real domain later means duplicate content
 * across two hosts plus a 301 migration to clean up — for a site that has not
 * earned anything on the first one.
 */
describe("isIndexableHost", () => {
  it("allows a normal custom domain", () => {
    expect(isIndexableHost("https://toolproof.com")).toBe(true);
    expect(isIndexableHost("https://www.toolproof.com")).toBe(true);
    expect(isIndexableHost("https://reviews.toolproof.cn")).toBe(true);
  });

  it("blocks the reserved documentation host", () => {
    expect(isIndexableHost("https://toolproof.example.com")).toBe(false);
  });

  it("blocks platform-assigned hosts, which are throwaway by definition", () => {
    expect(isIndexableHost("https://ai-ads-seo.vercel.app")).toBe(false);
    expect(isIndexableHost("https://ai-ads-seo-git-main-x.vercel.app")).toBe(false);
    expect(isIndexableHost("https://something.netlify.app")).toBe(false);
    expect(isIndexableHost("https://something.pages.dev")).toBe(false);
    expect(isIndexableHost("https://something.onrender.com")).toBe(false);
  });

  it("blocks localhost and bare IPs, which can never be crawled usefully", () => {
    expect(isIndexableHost("http://localhost:3000")).toBe(false);
    expect(isIndexableHost("http://127.0.0.1:4173")).toBe(false);
    expect(isIndexableHost("http://192.168.1.20")).toBe(false);
  });

  // A subdomain of a real domain is a legitimate deployment target — plenty of
  // sites live on docs. or blog. — so only the platform hosts themselves block.
  it("does not block a subdomain just because it is not the apex", () => {
    expect(isIndexableHost("https://zh.toolproof.com")).toBe(true);
  });

  it("blocks an empty or unparseable value rather than defaulting to open", () => {
    expect(isIndexableHost("")).toBe(false);
    expect(isIndexableHost("not a url")).toBe(false);
  });
});
