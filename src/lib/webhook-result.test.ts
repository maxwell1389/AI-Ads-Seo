import { describe, expect, it } from "vitest";
import { webhookSucceeded } from "./leads.ts";

/*
 * Feishu, DingTalk and Slack all answer HTTP 200 when they *reject* a message —
 * a bad signature, a missing keyword, a revoked token. The real verdict is in
 * the body. Treating 200 as success means a robot that has silently stopped
 * accepting messages still reports every lead as delivered, which is the exact
 * failure mode this module exists to prevent.
 */
describe("webhookSucceeded", () => {
  it("accepts a Feishu success envelope", () => {
    expect(webhookSucceeded("feishu", 200, '{"code":0,"msg":"success"}').ok).toBe(true);
  });

  it("rejects a Feishu 200 carrying an error code", () => {
    const result = webhookSucceeded("feishu", 200, '{"code":19021,"msg":"sign match fail"}');
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("19021");
    expect(result.detail).toContain("sign match fail");
  });

  it("rejects a Feishu keyword mismatch", () => {
    const result = webhookSucceeded("feishu", 200, '{"code":9499,"msg":"Key Words Not In Content"}');
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("Key Words Not In Content");
  });

  it("accepts a DingTalk success envelope", () => {
    expect(webhookSucceeded("dingtalk", 200, '{"errcode":0,"errmsg":"ok"}').ok).toBe(true);
  });

  it("rejects a DingTalk 200 carrying an error", () => {
    const result = webhookSucceeded("dingtalk", 200, '{"errcode":310000,"errmsg":"keywords not in content"}');
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("310000");
  });

  it("accepts a Slack success envelope", () => {
    expect(webhookSucceeded("slack", 200, '{"ok":true}').ok).toBe(true);
  });

  it("rejects a Slack 200 with ok:false", () => {
    const result = webhookSucceeded("slack", 200, '{"ok":false,"error":"invalid_token"}');
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("invalid_token");
  });

  it("accepts a plain-text Slack ok, which legacy incoming webhooks return", () => {
    expect(webhookSucceeded("slack", 200, "ok").ok).toBe(true);
  });

  // A generic JSON endpoint is the operator's own code, which has no agreed
  // envelope. HTTP status is all there is to go on.
  it("falls back to the HTTP status for the json format", () => {
    expect(webhookSucceeded("json", 200, "").ok).toBe(true);
    expect(webhookSucceeded("json", 204, "").ok).toBe(true);
    expect(webhookSucceeded("json", 500, '{"error":"boom"}').ok).toBe(false);
  });

  it("fails on a non-2xx status regardless of body", () => {
    expect(webhookSucceeded("feishu", 500, '{"code":0}').ok).toBe(false);
    expect(webhookSucceeded("feishu", 429, '{"code":0}').ok).toBe(false);
  });

  // An unparseable body on a chat format is not a success we can confirm, and
  // claiming otherwise would hide a changed API or a proxy in the middle.
  it("fails when a chat format returns a body it cannot parse", () => {
    const result = webhookSucceeded("feishu", 200, "<html>gateway error</html>");
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("unparseable");
  });

  it("fails when a chat format returns an empty body", () => {
    expect(webhookSucceeded("dingtalk", 200, "").ok).toBe(false);
  });
});
