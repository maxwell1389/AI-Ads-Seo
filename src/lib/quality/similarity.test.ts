import { describe, expect, it } from "vitest";
import { findNearDuplicates, jaccard, normalizeTokens, shingles, templateDominance } from "./similarity.ts";

// Same template, one noun swapped. This is the doorway-page pattern the gate
// exists to catch: 5-gram shingles score it at only ~0.27 and let it through,
// which is why the metric is a stopword-filtered word set instead.
const cloned = (brand: string) =>
  `${brand} is a great choice for teams. ${brand} offers a free trial. ` +
  `Many people ask whether ${brand} is worth the price. In this review of ` +
  `${brand} we cover pricing, features and support.`;

// Two pages that share a topic but actually say different things.
const divergentA =
  "Acme bills per seat at twelve dollars a month, caps context at two hundred " +
  "thousand tokens, and ships a JetBrains plugin but no Neovim support.";

const divergentB =
  "Globex has no seat billing at all: you prepay credits, they never expire, " +
  "and the whole editor is browser based so there is nothing to install.";

describe("normalizeTokens", () => {
  it("lowercases and splits on non-letters", () => {
    expect(normalizeTokens("Hello, World!")).toEqual(["hello", "world"]);
  });

  it("drops stopwords, which are shared by every template and hide real overlap", () => {
    expect(normalizeTokens("the quick brown fox is a very quick animal")).toEqual([
      "quick",
      "brown",
      "fox",
      "quick",
      "animal",
    ]);
  });

  it("keeps digits so prices and limits stay distinguishable", () => {
    expect(normalizeTokens("$20 per month, 200k tokens")).toEqual(["20", "month", "200k", "tokens"]);
  });

  it("returns nothing for punctuation-only input", () => {
    expect(normalizeTokens("— … , !")).toEqual([]);
  });
});

/*
 * CJK coverage. Without a segmenter, Chinese prose arrives as one token per run
 * of characters, so two unrelated sentences share nothing and the near-duplicate
 * check reports 0 for everything — a gate that passes silently rather than one
 * that fails loudly.
 */
describe("normalizeTokens with Chinese", () => {
  it("segments a sentence into words rather than one run of characters", () => {
    const tokens = normalizeTokens("在终端里运行，可以直接读写代码仓库");
    expect(tokens.length).toBeGreaterThan(4);
    expect(tokens).toContain("终端");
    expect(tokens).toContain("仓库");
  });

  it("drops Chinese function words, which every template shares", () => {
    expect(normalizeTokens("这是一个可以直接使用的工具")).not.toContain("这是");
    expect(normalizeTokens("这是一个可以直接使用的工具")).toContain("工具");
  });

  // Negation carries the entire meaning in Chinese — 支持 and 不支持 are
  // opposite facts one character apart. Treating 不 as a function word would
  // make a page that flips a claim look identical to the original.
  it("keeps negation as content, unlike the English stopword list", () => {
    expect(normalizeTokens("不支持 Neovim")).toContain("不");
    expect(normalizeTokens("没有本地部署方案")).toContain("没有");
  });

  it("handles mixed Chinese and Latin text", () => {
    const tokens = normalizeTokens("Claude Code 在终端里运行");
    expect(tokens).toContain("claude");
    expect(tokens).toContain("终端");
  });

  it("keeps digits and units so prices stay distinguishable", () => {
    const tokens = normalizeTokens("每个座位每月 20 美元，上下文 200k token");
    expect(tokens).toContain("20");
    expect(tokens).toContain("200k");
  });
});

describe("findNearDuplicates with Chinese", () => {
  // One mould, one noun swapped — the same doorway-page pattern as the English
  // fixture above, and the reason the CJK path cannot be skipped.
  const zhCloned = (brand: string) =>
    `${brand} 是一款优秀的编程工具，提供免费试用，很多人想知道它是否值得购买，` +
    `本文覆盖它的价格、功能和客户支持情况。`;

  const zhDistinctA =
    "按座位收费，每月二十美元，上下文窗口二十万 token，提供 JetBrains 插件但不支持 Neovim。";
  const zhDistinctB =
    "完全不按座位收费，预付费额度永不过期，编辑器只能跑在浏览器里所以什么都不用装。";

  it("flags two Chinese pages that differ only by a swapped brand name", () => {
    const dupes = findNearDuplicates([
      { id: "/zh/tools/jia", bodyText: zhCloned("甲工具") },
      { id: "/zh/tools/yi", bodyText: zhCloned("乙工具") },
    ]);
    expect(dupes).toHaveLength(1);
    expect(dupes[0]!.similarity).toBeGreaterThan(0.7);
  });

  it("passes Chinese pages that genuinely say different things", () => {
    expect(
      findNearDuplicates([
        { id: "/zh/tools/jia", bodyText: zhDistinctA },
        { id: "/zh/tools/yi", bodyText: zhDistinctB },
      ]),
    ).toEqual([]);
  });

  it("still flags English clones after the CJK branch was added", () => {
    const dupes = findNearDuplicates([
      { id: "/tools/acme", bodyText: cloned("Acme") },
      { id: "/tools/globex", bodyText: cloned("Globex") },
    ]);
    expect(dupes).toHaveLength(1);
  });
});

describe("shingles", () => {
  it("returns the token set when k is 1", () => {
    expect([...shingles("alpha beta alpha", 1)]).toEqual(["alpha", "beta"]);
  });

  it("joins k consecutive tokens with a space", () => {
    expect([...shingles("alpha beta gamma delta", 2)]).toEqual([
      "alpha beta",
      "beta gamma",
      "gamma delta",
    ]);
  });

  it("returns an empty set when there are fewer tokens than k", () => {
    expect(shingles("one two", 5).size).toBe(0);
  });
});

describe("jaccard", () => {
  it("is 1 for identical sets", () => {
    expect(jaccard(new Set(["a"]), new Set(["a"]))).toBe(1);
  });

  it("is 0 for disjoint sets", () => {
    expect(jaccard(new Set(["a"]), new Set(["b"]))).toBe(0);
  });

  it("is intersection over union", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "c"]))).toBeCloseTo(1 / 3);
  });

  // Empties are a thinness failure, not a duplication failure. Returning 0
  // keeps the two checks independent.
  it("is 0 when either side is empty", () => {
    expect(jaccard(new Set(), new Set())).toBe(0);
    expect(jaccard(new Set(), new Set(["a"]))).toBe(0);
  });
});

describe("findNearDuplicates", () => {
  it("flags two pages that differ only by a swapped brand name", () => {
    const dupes = findNearDuplicates([
      { id: "/tools/acme", bodyText: cloned("Acme") },
      { id: "/tools/globex", bodyText: cloned("Globex") },
    ]);
    expect(dupes).toHaveLength(1);
    expect(dupes[0]).toMatchObject({ a: "/tools/acme", b: "/tools/globex" });
    expect(dupes[0]!.similarity).toBeGreaterThan(0.85);
  });

  it("passes pages whose bodies genuinely diverge", () => {
    expect(
      findNearDuplicates([
        { id: "/tools/acme", bodyText: divergentA },
        { id: "/tools/globex", bodyText: divergentB },
      ]),
    ).toEqual([]);
  });

  it("never compares a page with itself", () => {
    expect(findNearDuplicates([{ id: "/x", bodyText: cloned("X") }])).toEqual([]);
  });

  it("reports each unordered pair once, worst first", () => {
    const dupes = findNearDuplicates([
      { id: "a", bodyText: cloned("Alpha") },
      { id: "b", bodyText: cloned("Beta") },
      { id: "c", bodyText: cloned("Gamma") },
    ]);
    expect(dupes).toHaveLength(3);
    const ids = dupes.map((d) => `${d.a}|${d.b}`).sort();
    expect(ids).toEqual(["a|b", "a|c", "b|c"]);
    const sims = dupes.map((d) => d.similarity);
    expect(sims).toEqual([...sims].sort((x, y) => y - x));
  });

  it("honours a caller-supplied threshold", () => {
    const pages = [
      { id: "a", bodyText: cloned("Alpha") },
      { id: "b", bodyText: cloned("Beta") },
    ];
    expect(findNearDuplicates(pages, { threshold: 0.99 })).toEqual([]);
    expect(findNearDuplicates(pages, { threshold: 0.1 })).toHaveLength(1);
  });

  it("ignores pages that are empty after normalisation", () => {
    expect(
      findNearDuplicates([
        { id: "a", bodyText: "" },
        { id: "b", bodyText: "" },
      ]),
    ).toEqual([]);
  });
});

describe("templateDominance", () => {
  it("reports a high template share for pages built from one mould", () => {
    const r = templateDominance(
      ["Alpha", "Beta", "Gamma", "Delta"].map((b, i) => ({ id: `p${i}`, bodyText: cloned(b) })),
    );
    for (const page of r.pages) {
      expect(page.templateRatio).toBeGreaterThan(0.9);
    }
    expect(r.ok).toBe(false);
  });

  it("reports a low template share for pages that say different things", () => {
    const r = templateDominance([
      { id: "a", bodyText: divergentA },
      { id: "b", bodyText: divergentB },
      { id: "c", bodyText: "Uptime guarantees, SOC 2 reports and a status page are what procurement asks about." },
    ]);
    expect(r.ok).toBe(true);
    for (const page of r.pages) {
      expect(page.templateRatio).toBeLessThan(0.5);
    }
  });

  it("needs at least three pages before a shared word means anything", () => {
    const r = templateDominance([
      { id: "a", bodyText: cloned("Alpha") },
      { id: "b", bodyText: cloned("Beta") },
    ]);
    expect(r.ok).toBe(true);
    expect(r.pages).toHaveLength(2);
  });
});
