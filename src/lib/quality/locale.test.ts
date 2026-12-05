import { describe, expect, it } from "vitest";
import { cjkRatio, localeConsistency } from "./locale.ts";

describe("cjkRatio", () => {
  it("is 1 for text that is entirely Chinese", () => {
    expect(cjkRatio("这个工具在终端里运行，可以直接读写代码仓库")).toBe(1);
  });

  it("is 0 for text that is entirely English", () => {
    expect(cjkRatio("this tool runs in your terminal and edits files")).toBe(0);
  });

  it("counts the share of content tokens that are Chinese", () => {
    // Two of four content tokens are CJK.
    expect(cjkRatio("Claude Code 在终端 运行")).toBeCloseTo(0.5, 5);
  });

  it("is 0 when there are no content tokens at all", () => {
    expect(cjkRatio("")).toBe(0);
    expect(cjkRatio("— … , !")).toBe(0);
  });
});

describe("localeConsistency", () => {
  const zhPage =
    "这个工具在终端里运行，可以直接读写你的代码仓库，支持钩子和子智能体，价格是每席位每月二十美元。";
  // A page whose headings were translated but whose generated sentences were not.
  const halfTranslated =
    "上下文窗口 二十万。 Scores 4.5 higher overall at 4.5 out of 5, against 4.0 for the other tool. " +
    "Entry price is the cheapest published tier with a disclosed monthly figure.";
  const enPage =
    "This tool runs in your terminal and can read and write your repository, with hooks and subagents.";

  it("passes a fully Chinese page checked as zh", () => {
    const result = localeConsistency(zhPage, "zh", 0.6);
    expect(result.ok).toBe(true);
    expect(result.problems).toEqual([]);
  });

  it("fails a page with untranslated English sentences left in it", () => {
    const result = localeConsistency(halfTranslated, "zh", 0.6);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain("zh");
    expect(result.problems[0]).toMatch(/%\)/);
  });

  it("passes a fully English page checked as en", () => {
    expect(localeConsistency(enPage, "en", 0.6).ok).toBe(true);
  });

  it("fails an English page that is mostly Chinese, which means the locale tag is wrong", () => {
    const result = localeConsistency(zhPage, "en", 0.6);
    expect(result.ok).toBe(false);
    expect(result.problems[0]).toContain("en");
  });

  it("tolerates proper nouns and units on a Chinese page", () => {
    const withNames =
      "Claude Code 和 GitHub Copilot 都支持 VS Code，但 Neovim 只有社区插件，JetBrains 是原生支持。" +
      "上下文窗口二十万 token，价格每席位每月二十美元，提供免费试用。";
    expect(localeConsistency(withNames, "zh", 0.6).ok).toBe(true);
  });

  it("reports the measured ratio so the operator can see how far off it is", () => {
    const result = localeConsistency(halfTranslated, "zh", 0.9);
    expect(result.ratio).toBeGreaterThan(0);
    expect(result.ratio).toBeLessThan(0.9);
  });
});
