import { describe, expect, it } from "vitest";
import { describeLead, formatOf, parseLead, webhookBody } from "./leads.ts";

const lead = {
  email: "li.na@beta-ltd.com",
  context: "评估终端智能体用于跨仓库重构",
  teamSize: "2-10",
  source: "/zh/tools/cursor",
  locale: "zh",
  receivedAt: "2026-12-05T15:19:11.998Z",
};

describe("parseLead", () => {
  it("accepts a well-formed submission", () => {
    expect(parseLead({ email: "a@b.co", locale: "zh" })).toMatchObject({
      email: "a@b.co",
      locale: "zh",
    });
  });

  it("rejects a missing or malformed email", () => {
    expect(parseLead({})).toBeNull();
    expect(parseLead({ email: "not-an-email" })).toBeNull();
    expect(parseLead({ email: "a@b" })).toBeNull();
  });

  it("rejects a non-object body", () => {
    expect(parseLead(null)).toBeNull();
    expect(parseLead("email=a@b.co")).toBeNull();
  });

  // The locale lands in whatever downstream system consumes leads, so a
  // client-supplied string is not worth trusting on its own.
  it("drops a locale that is not one of ours", () => {
    expect(parseLead({ email: "a@b.co", locale: "<script>alert(1)</script>" })!.locale).toBe("");
    expect(parseLead({ email: "a@b.co", locale: "klingon" })!.locale).toBe("");
  });

  it("truncates free-text fields rather than forwarding them unbounded", () => {
    const parsed = parseLead({ email: "a@b.co", context: "x".repeat(5000) })!;
    expect(parsed.context).toHaveLength(500);
  });
});

describe("formatOf", () => {
  it("recognises each supported destination", () => {
    expect(formatOf("feishu")).toBe("feishu");
    expect(formatOf("dingtalk")).toBe("dingtalk");
    expect(formatOf("slack")).toBe("slack");
    expect(formatOf("json")).toBe("json");
  });

  it("defaults to json when unset or unrecognised", () => {
    expect(formatOf(undefined)).toBe("json");
    expect(formatOf("")).toBe("json");
    expect(formatOf("teams")).toBe("json");
  });

  it("ignores case and surrounding whitespace", () => {
    expect(formatOf("  FeiShu ")).toBe("feishu");
  });
});

describe("webhookBody", () => {
  it("sends the raw record as json, for Zapier, Make or a CRM endpoint", () => {
    expect(JSON.parse(webhookBody("json", lead))).toEqual(lead);
  });

  it("wraps in the envelope Slack expects", () => {
    const body = JSON.parse(webhookBody("slack", lead));
    expect(Object.keys(body)).toEqual(["text"]);
    expect(body.text).toContain("li.na@beta-ltd.com");
  });

  it("wraps in the envelope Feishu expects", () => {
    const body = JSON.parse(webhookBody("feishu", lead));
    expect(Object.keys(body)).toEqual(["msg_type", "content"]);
    expect(body.msg_type).toBe("text");
    expect(body.content.text).toContain("li.na@beta-ltd.com");
  });

  it("wraps in the envelope DingTalk expects", () => {
    const body = JSON.parse(webhookBody("dingtalk", lead));
    expect(Object.keys(body)).toEqual(["msgtype", "text"]);
    expect(body.msgtype).toBe("text");
    expect(body.text.content).toContain("li.na@beta-ltd.com");
  });

  it("includes the locale, which is what you segment leads by", () => {
    expect(JSON.parse(webhookBody("feishu", lead)).content.text).toContain("zh");
  });
});

describe("describeLead", () => {
  it("omits optional fields the visitor left blank instead of printing empty labels", () => {
    const text = describeLead({ ...lead, context: "", teamSize: "" });
    expect(text).not.toContain("团队规模");
    expect(text).not.toContain("需求");
    expect(text).toContain("li.na@beta-ltd.com");
  });

  it("labels an absent locale rather than printing nothing", () => {
    expect(describeLead({ ...lead, locale: "" })).toContain("unspecified");
  });
});
