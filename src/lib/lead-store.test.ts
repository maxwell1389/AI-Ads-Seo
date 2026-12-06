import { describe, expect, it } from "vitest";
import { feishuFields, leadRow, resolveStore, storeProblems } from "./lead-store.ts";

const lead = {
  email: "wang@startup.cn",
  context: "想给 8 人团队选一个终端智能体",
  teamSize: "2-10",
  source: "/zh/tools/claude-code",
  locale: "zh",
  receivedAt: "2026-12-05T15:26:46.207Z",
};

describe("resolveStore", () => {
  it("is off unless configured, so nothing is silently half-wired", () => {
    expect(resolveStore({})).toBe("none");
    expect(resolveStore({ LEAD_STORE: "" })).toBe("none");
  });

  it("recognises each backend", () => {
    expect(resolveStore({ LEAD_STORE: "feishu-bitable" })).toBe("feishu-bitable");
    expect(resolveStore({ LEAD_STORE: "postgres" })).toBe("postgres");
  });

  it("rejects an unknown backend rather than defaulting to one", () => {
    // Defaulting would write leads somewhere the operator did not ask for.
    expect(resolveStore({ LEAD_STORE: "mysql" })).toBe("unknown");
    expect(resolveStore({ LEAD_STORE: "googlesheets" })).toBe("unknown");
  });

  it("ignores case and whitespace", () => {
    expect(resolveStore({ LEAD_STORE: "  Postgres " })).toBe("postgres");
  });
});

describe("storeProblems", () => {
  it("is empty when nothing is configured", () => {
    expect(storeProblems({})).toEqual([]);
  });

  it("names the unknown backend", () => {
    expect(storeProblems({ LEAD_STORE: "mysql" })).toEqual([
      'LEAD_STORE "mysql" is not supported; use feishu-bitable or postgres',
    ]);
  });

  it("lists every missing Feishu credential at once", () => {
    const problems = storeProblems({ LEAD_STORE: "feishu-bitable" });
    expect(problems).toEqual([
      "LEAD_FEISHU_APP_ID is required for feishu-bitable",
      "LEAD_FEISHU_APP_SECRET is required for feishu-bitable",
      "LEAD_FEISHU_APP_TOKEN is required for feishu-bitable",
      "LEAD_FEISHU_TABLE_ID is required for feishu-bitable",
    ]);
  });

  it("is satisfied by a complete Feishu configuration", () => {
    expect(
      storeProblems({
        LEAD_STORE: "feishu-bitable",
        LEAD_FEISHU_APP_ID: "cli_x",
        LEAD_FEISHU_APP_SECRET: "s",
        LEAD_FEISHU_APP_TOKEN: "bascnX",
        LEAD_FEISHU_TABLE_ID: "tblY",
      }),
    ).toEqual([]);
  });

  it("requires a connection string for postgres", () => {
    expect(storeProblems({ LEAD_STORE: "postgres" })).toEqual([
      "DATABASE_URL is required for postgres",
    ]);
  });

  it("treats a whitespace-only credential as missing", () => {
    expect(
      storeProblems({
        LEAD_STORE: "postgres",
        DATABASE_URL: "   ",
      }),
    ).toEqual(["DATABASE_URL is required for postgres"]);
  });
});

describe("feishuFields", () => {
  it("maps a lead onto the documented Bitable columns", () => {
    expect(feishuFields(lead)).toEqual({
      邮箱: "wang@startup.cn",
      语言: "zh",
      来源页面: "/zh/tools/claude-code",
      团队规模: "2-10",
      需求: "想给 8 人团队选一个终端智能体",
      收到时间: "2026-12-05T15:26:46.207Z",
    });
  });

  it("sends a placeholder rather than an empty string for absent optional fields", () => {
    // Bitable rejects an empty string in some field types and, worse, an empty
    // cell is indistinguishable from "not collected" when filtering later.
    const fields = feishuFields({ ...lead, teamSize: "", context: "" });
    expect(fields["团队规模"]).toBe("—");
    expect(fields["需求"]).toBe("—");
  });

  it("labels an unstated locale rather than leaving it blank", () => {
    expect(feishuFields({ ...lead, locale: "" })["语言"]).toBe("未知");
  });
});

describe("leadRow", () => {
  it("returns columns and values in a stable order for the insert", () => {
    const row = leadRow(lead);
    expect(row.columns).toEqual([
      "email",
      "locale",
      "source",
      "team_size",
      "context",
      "received_at",
    ]);
    expect(row.values).toEqual([
      "wang@startup.cn",
      "zh",
      "/zh/tools/claude-code",
      "2-10",
      "想给 8 人团队选一个终端智能体",
      "2026-12-05T15:26:46.207Z",
    ]);
  });

  it("normalises blank optional fields to null so the column stays queryable", () => {
    const row = leadRow({ ...lead, teamSize: "", context: "", locale: "" });
    expect(row.values).toEqual([
      "wang@startup.cn",
      null,
      "/zh/tools/claude-code",
      null,
      null,
      "2026-12-05T15:26:46.207Z",
    ]);
  });
});
