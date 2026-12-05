import { describe, expect, it } from "vitest";
import { missingTranslations, term } from "./translate.ts";
import type { ProductLocale } from "./schema.ts";

/**
 * Minimal structural fixture. `missingTranslations` only reads the fields that
 * can carry untranslated text, so it takes a narrow view of a product rather
 * than the whole record — which also keeps this fixture readable.
 */
const product = (zh?: Partial<ProductLocale>) => ({
  pricingModel: "per-seat subscription",
  specs: [
    { label: "Context window", group: "Limits", value: "200k tokens" },
    { label: "Models", group: "Models", value: "v2.1.337" },
  ],
  features: [{ name: "Hooks", category: "Extensibility" }, { name: "Subagents", category: "Extensibility" }],
  integrations: [
    { name: "VS Code", kind: "IDE", setup: ["one", "two", "three"] },
    { name: "Neovim", kind: "IDE" },
  ],
  faq: [{ question: "q1" }, { question: "q2" }],
  pricing: {
    freeTier: true,
    freeTierNote: "Limited to short sessions",
    plans: [
      {
        name: "Pro",
        billingUnit: "seat",
        bestFor: "Solo developers",
        includes: ["Unlimited completions"],
        limits: [{ label: "Context window", value: "200k tokens" }],
      },
    ],
  },
  locales: zh ? { zh: zh as ProductLocale } : {},
});

/** A complete zh block for the fixture above. */
const completeZh: ProductLocale = {
  tagline: "在终端里运行的智能体编程工具",
  overview: "一段足够长的中文说明。".repeat(12),
  bestFor: ["需要跨文件重构的团队", "习惯命令行的人"],
  notFor: ["只在浏览器里写代码的人"],
  pros: ["可以读写整个仓库", "支持钩子", "扩展性强"],
  cons: ["价格偏高", "上手需要时间"],
  pricingVerdict: "一段足够长的中文定价结论说明。".repeat(4),
  ratingRationale: "一段足够长的中文评分理由说明。".repeat(3),
  terms: {
    "Context window": "上下文窗口",
    Limits: "限制",
    Models: "模型",
    seat: "席位",
    "Solo developers": "独立开发者",
    "Unlimited completions": "无限补全",
    "200k tokens": "20 万 token",
    "per-seat subscription": "按席位订阅",
    "Limited to short sessions": "仅限短会话",
    Extensibility: "扩展性",
    IDE: "IDE",
  },
  features: {
    Hooks: { name: "钩子", description: "在每次操作前后运行确定性的 shell 命令。" },
    Subagents: { name: "子智能体", description: "把冗长的工作隔离在独立的上下文窗口里。" },
  },
  integrations: {
    "VS Code": { note: "官方扩展，可直接在编辑器里调用。", setup: ["安装扩展", "登录账号", "选择模型"] },
    Neovim: { note: "无官方支持，需社区插件。" },
  },
  faq: [
    { question: "问题一？", answer: "回答一，足够长以通过校验。".repeat(3) },
    { question: "问题二？", answer: "回答二，足够长以通过校验。".repeat(3) },
  ],
};

describe("missingTranslations", () => {
  it("reports nothing for the default locale", () => {
    expect(missingTranslations(product(), "en")).toEqual([]);
  });

  it("reports the whole record when there is no zh block at all", () => {
    const missing = missingTranslations(product(), "zh");
    expect(missing).toEqual(["no zh locale block on this record"]);
  });

  it("reports nothing when every translatable string is covered", () => {
    expect(missingTranslations(product(completeZh), "zh")).toEqual([]);
  });

  it("names a spec label that was not translated", () => {
    const zh = { ...completeZh, terms: { ...completeZh.terms } };
    delete zh.terms["Context window"];
    const missing = missingTranslations(product(zh), "zh");
    expect(missing).toContain("spec label: Context window");
    // The same string is also a plan limit label, and one entry covers both.
    expect(missing).toContain("plan limit label (Pro): Context window");
  });

  it("names a spec group that was not translated", () => {
    const zh = { ...completeZh, terms: { ...completeZh.terms } };
    delete zh.terms["Limits"];
    expect(missingTranslations(product(zh), "zh")).toContain("spec group: Limits");
  });

  it("names a billing unit and a plan inclusion that were not translated", () => {
    const zh = { ...completeZh, terms: { ...completeZh.terms } };
    delete zh.terms["seat"];
    delete zh.terms["Unlimited completions"];
    const missing = missingTranslations(product(zh), "zh");
    expect(missing).toContain("plan billing unit (Pro): seat");
    expect(missing).toContain("plan includes (Pro): Unlimited completions");
  });

  it("names a feature whose translation is absent", () => {
    const zh = { ...completeZh, features: { Hooks: completeZh.features["Hooks"]! } };
    expect(missingTranslations(product(zh), "zh")).toContain("feature: Subagents");
  });

  it("names an integration whose translation is absent", () => {
    const zh = { ...completeZh, integrations: { Neovim: completeZh.integrations["Neovim"]! } };
    expect(missingTranslations(product(zh), "zh")).toContain("integration: VS Code");
  });

  // An integration only gets its own page when it has setup steps, so a
  // translation without them means the English page exists and the Chinese one
  // would 404 — a broken internal link on every Chinese page that points at it.
  it("requires setup steps for an integration that has them in English", () => {
    const zh = {
      ...completeZh,
      integrations: {
        ...completeZh.integrations,
        "VS Code": { note: "官方扩展，可直接在编辑器里调用。" },
      },
    };
    expect(missingTranslations(product(zh), "zh")).toContain("integration setup steps: VS Code");
  });

  it("does not require setup steps for an integration that has none in English", () => {
    expect(missingTranslations(product(completeZh), "zh").some((m) => m.includes("Neovim"))).toBe(
      false,
    );
  });

  it("reports a FAQ count mismatch rather than silently misaligning answers", () => {
    const zh = { ...completeZh, faq: completeZh.faq.slice(0, 1) };
    expect(missingTranslations(product(zh), "zh")).toContain("faq: 1 translated, 2 in English");
  });

  // These fields reach the page through `term()` and fall back to English when
  // absent, so they would quietly sink the CJK ratio without appearing on any
  // checklist.
  it("names prose-valued fields that are not in the term map", () => {
    const zh = { ...completeZh, terms: { ...completeZh.terms } };
    delete zh.terms["per-seat subscription"];
    delete zh.terms["Limited to short sessions"];
    delete zh.terms["Extensibility"];
    const missing = missingTranslations(product(zh), "zh");
    expect(missing).toContain("pricing model: per-seat subscription");
    expect(missing).toContain("free tier note: Limited to short sessions");
    expect(missing).toContain("feature category: Extensibility");
  });

  it("requires a translation for a spec value that is English prose", () => {
    const zh = { ...completeZh, terms: { ...completeZh.terms } };
    delete zh.terms["200k tokens"];
    const missing = missingTranslations(product(zh), "zh");
    expect(missing).toContain("spec value (Context window): 200k tokens");
  });

  // The checker and `localizeProduct` have to agree about what reaches the
  // page. localizeProduct renders freeTierNote whenever it exists, so the
  // checker must require it whenever it exists — gating the requirement on
  // `freeTier` let a record report "translation complete" while shipping an
  // untranslated note, which is the one failure this checklist exists to stop.
  it("requires the free tier note even when there is no free tier", () => {
    const withoutFreeTier = (zh: ProductLocale) => ({
      ...product(zh),
      pricing: { ...product(zh).pricing, freeTier: false },
    });

    // Covered: no gap, and turning the free tier off does not create one.
    expect(missingTranslations(withoutFreeTier(completeZh), "zh")).toEqual([]);

    // Uncovered: still reported, because localizeProduct renders the note
    // whether or not a free tier exists.
    const incomplete = { ...completeZh, terms: { ...completeZh.terms } };
    delete incomplete.terms["Limited to short sessions"];
    expect(missingTranslations(withoutFreeTier(incomplete), "zh")).toContain(
      "free tier note: Limited to short sessions",
    );
  });

  // Version strings and bare numbers are not prose. Demanding a translation
  // for them would bury the real gaps in noise.
  it("does not require a translation for a value with no English words in it", () => {
    expect(missingTranslations(product(completeZh), "zh")).toEqual([]);
  });
});

describe("term", () => {
  it("returns the translation when present", () => {
    expect(term(completeZh, "Context window")).toBe("上下文窗口");
  });

  it("falls back to the English string when absent, rather than rendering blank", () => {
    expect(term(completeZh, "Nonexistent")).toBe("Nonexistent");
  });

  it("falls back to English when there is no locale block", () => {
    expect(term(undefined, "Context window")).toBe("Context window");
  });

  it("treats an empty translation as missing", () => {
    expect(term({ ...completeZh, terms: { ...completeZh.terms, Models: "" } }, "Models")).toBe(
      "Models",
    );
  });
});
