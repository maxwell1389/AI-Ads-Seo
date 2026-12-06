#!/usr/bin/env node
/**
 * Local review console.
 *
 *   pnpm admin        then open the URL it prints
 *
 * WHY THIS IS NOT A PAGE IN THE APP
 * The whole system rests on a human approving each page before it ships. If the
 * approval UI were a route in `src/app`, it would deploy to Vercel with the rest
 * of the site and anyone who found it could approve content — which is exactly
 * the guarantee the gate exists to provide. So this lives in `scripts/`, is not
 * part of the Next build, and binds to the loopback interface only. It cannot
 * ship, by construction rather than by convention.
 *
 * It also refuses to start under NODE_ENV=production, and requires a per-run
 * token that it generates itself and embeds in the page it serves. The token is
 * not a substitute for the loopback binding; it stops another local process (or
 * a browser tab pointed at this port by a DNS-rebinding trick) from driving it.
 *
 * Approvals are not written here. This shells out to `scripts/review.ts`, so the
 * UI and the CLI enforce identical rules — including refusing an approval with
 * no reviewer identity. Duplicating that policy in two places is how the two
 * would eventually disagree.
 */

import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.ADMIN_PORT ?? 4173);
const HOST = "127.0.0.1";

if (process.env.NODE_ENV === "production") {
  console.error(
    "Refusing to start the review console under NODE_ENV=production.\n" +
      "It approves content, and must never run anywhere a browser can reach it.",
  );
  process.exit(1);
}

// Drafts must compose, or there is nothing to review. The store ignores this
// flag in production, so it cannot leak into a real build even by accident.
process.env.TOOLPROOF_PREVIEW_DRAFTS = "1";

const TOKEN = randomBytes(24).toString("base64url");

const { buildPacket, allRecordFiles } = await import("../src/lib/review-packet.ts");
const { composePage } = await import("../src/lib/compose.ts");
const { runQualityChecks } = await import("../src/lib/quality/validate.ts");
const {
  catalogReport,
  publishableRoutes,
  resetStoreCache,
  routeFor,
  siteConfig,
} = await import("../src/lib/store.ts");

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

async function gitIdentity(): Promise<{ name: string; email: string }> {
  const read = async (key: string) => {
    try {
      const { stdout } = await execFileAsync("git", ["config", key]);
      return stdout.trim();
    } catch {
      return "";
    }
  };
  return { name: await read("user.name"), email: await read("user.email") };
}

function gateSummary() {
  const config = siteConfig();
  const routes = publishableRoutes();
  const composed = routes
    .map((route) => ({ route, page: composePage(route) }))
    .filter((entry): entry is { route: typeof entry.route; page: NonNullable<typeof entry.page> } =>
      Boolean(entry.page),
    );

  const report = runQualityChecks({
    pages: composed.map(({ route, page }) => ({
      route: { path: route.path, archetype: route.archetype },
      bodyText: page.bodyText,
      facts: page.facts,
      locale: route.locale,
    })),
    thresholds: { ...config.quality },
  });

  return {
    ok: report.ok,
    summary: report.summary,
    failing: report.pages.filter((p) => !p.ok),
    duplicates: report.duplicates,
    dominance: report.dominance.filter((d) => d.sampled),
    integrity: catalogReport(),
    routesByLocale: {
      en: routes.filter((r) => r.locale === "en").length,
      zh: routes.filter((r) => r.locale === "zh").length,
    },
  };
}

async function gaps(): Promise<string> {
  try {
    const { stdout } = await execFileAsync("node", ["scripts/generate.ts", "missing"]);
    return stdout;
  } catch (error) {
    return `无法生成缺口清单：${(error as Error).message}`;
  }
}

function statePayload() {
  resetStoreCache();
  const packets = allRecordFiles().map(buildPacket).filter(Boolean);
  return {
    identity: null as unknown,
    gate: gateSummary(),
    records: packets,
  };
}

function previewPayload(file: string) {
  resetStoreCache();
  const packet = buildPacket(file);
  if (!packet) return null;

  // Which routes does this record feed? Derive it the same way review.ts does,
  // so the console and the CLI cannot show different page sets.
  const kind = packet.kind;
  const slug = packet.file.split("/").pop()!.replace(/\.json$/, "");
  const routes = publishableRoutes().filter((route) => {
    switch (kind) {
      case "products":
        return route.entities.includes(slug) || route.path.includes(`/tools/${slug}`);
      case "comparisons":
        return route.path.endsWith(`/compare/${slug}`);
      case "use-cases":
        return route.path.endsWith(`/use-cases/${slug}`);
      case "categories":
        return route.path.endsWith(`/best/${slug}`);
      case "questions":
        return route.path.endsWith(`/questions/${slug}`);
      default:
        return false;
    }
  });

  const config = siteConfig();
  const pages = routes.map((route) => {
    const page = composePage(route);
    if (!page) return null;
    const override = config.quality.overrides?.[route.archetype] ?? {};
    const check = runQualityChecks({
      pages: [
        {
          route: { path: route.path, archetype: route.archetype },
          bodyText: page.bodyText,
          facts: page.facts,
          locale: route.locale,
        },
      ],
      thresholds: { ...config.quality },
    });
    const result = check.pages[0]!;
    return {
      path: route.path,
      locale: route.locale,
      archetype: route.archetype,
      title: page.title,
      metaDescription: page.metaDescription,
      h1: page.h1,
      lede: page.lede,
      sections: page.sections,
      sources: page.sources,
      related: page.related,
      words: result.words,
      facts: result.facts,
      ok: result.ok,
      problems: result.problems,
      updatedAt: page.updatedAt,
    };
  }).filter(Boolean);

  return { packet, pages };
}

async function decide(file: string, action: "approve" | "reject", by: string, note: string) {
  const args = ["scripts/review.ts", action, file, "--by", by];
  if (note) args.push("--note", note);
  try {
    const { stdout, stderr } = await execFileAsync("node", args, { maxBuffer: 32 * 1024 * 1024 });
    return { ok: true, output: stdout + stderr };
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string; message: string };
    // review.ts exits non-zero when the gate rejects the approval. That is a
    // result to show the reviewer, not a crash.
    return { ok: false, output: (e.stdout ?? "") + (e.stderr ?? "") || e.message };
  }
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

function json(response: import("node:http").ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  response.end(payload);
}

async function readBody(request: import("node:http").IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error("body too large");
  }
  return raw ? JSON.parse(raw) : {};
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${HOST}:${PORT}`);

  if (url.pathname === "/" && request.method === "GET") {
    const html = renderUi(TOKEN);
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": Buffer.byteLength(html),
      "Cache-Control": "no-store",
    });
    response.end(html);
    return;
  }

  if (!url.pathname.startsWith("/api/")) {
    response.writeHead(404).end("not found");
    return;
  }

  if (request.headers["x-admin-token"] !== TOKEN) {
    json(response, 403, { error: "missing or wrong token" });
    return;
  }

  try {
    if (url.pathname === "/api/state" && request.method === "GET") {
      const payload = statePayload();
      payload.identity = await gitIdentity();
      json(response, 200, payload);
      return;
    }

    if (url.pathname === "/api/preview" && request.method === "GET") {
      const file = url.searchParams.get("file") ?? "";
      const payload = previewPayload(file);
      if (!payload) json(response, 404, { error: `no such record: ${file}` });
      else json(response, 200, payload);
      return;
    }

    if (url.pathname === "/api/gaps" && request.method === "GET") {
      json(response, 200, { text: await gaps() });
      return;
    }

    if ((url.pathname === "/api/approve" || url.pathname === "/api/reject") && request.method === "POST") {
      const body = (await readBody(request)) as { file?: string; by?: string; note?: string };
      if (!body.file || !body.by?.trim()) {
        json(response, 400, { error: "file and by are required" });
        return;
      }
      const action = url.pathname === "/api/approve" ? "approve" : "reject";
      const result = await decide(body.file, action, body.by.trim(), body.note ?? "");
      json(response, 200, result);
      return;
    }

    json(response, 404, { error: "unknown endpoint" });
  } catch (error) {
    json(response, 500, { error: (error as Error).message });
  }
});

server.listen(PORT, HOST, async () => {
  const identity = await gitIdentity();
  console.log("");
  console.log("  审核控制台已启动（仅本机可访问）");
  console.log(`  →  http://${HOST}:${PORT}`);
  console.log("");
  console.log(`  批准将署名：${identity.email || "(未设置 git user.email — 批准会被拒绝)"}`);
  console.log("  Ctrl+C 停止。这个服务不会、也不能部署到线上。");
  console.log("");
});

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

function renderUi(token: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>审核控制台 · Toolproof</title>
<style>
  :root {
    --paper:#fbfaf8; --raised:#fff; --ink:#16181a; --soft:#42474d; --muted:#6b7178;
    --rule:#e2ded6; --accent:#0f5c4e; --accent-soft:#e6f0ed; --warn:#8a5a00; --warn-soft:#fbf1dc;
    --bad:#a12622; --bad-soft:#fbeceb;
  }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--paper); color:var(--ink);
    font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; }
  header { position:sticky; top:0; z-index:5; background:var(--raised); border-bottom:1px solid var(--rule);
    padding:12px 20px; display:flex; align-items:center; gap:16px; flex-wrap:wrap; }
  header h1 { font-size:16px; margin:0; font-weight:650; }
  .pill { font-size:12px; padding:2px 9px; border-radius:999px; border:1px solid var(--rule); color:var(--muted); }
  .pill.ok { background:var(--accent-soft); border-color:transparent; color:var(--accent); }
  .pill.bad { background:var(--bad-soft); border-color:transparent; color:var(--bad); }
  .pill.warn { background:var(--warn-soft); border-color:transparent; color:var(--warn); }
  .who { margin-left:auto; font-size:12px; color:var(--muted); }
  main { display:grid; grid-template-columns:290px 1fr; gap:0; min-height:calc(100vh - 53px); }
  aside { border-right:1px solid var(--rule); background:var(--raised); overflow-y:auto; max-height:calc(100vh - 53px); }
  .rec { padding:11px 16px; border-bottom:1px solid var(--rule); cursor:pointer; display:flex; gap:9px; align-items:flex-start; }
  .rec:hover { background:var(--accent-soft); }
  .rec.sel { background:var(--accent-soft); box-shadow:inset 3px 0 0 var(--accent); }
  .rec .nm { font-weight:600; font-size:13.5px; line-height:1.35; }
  .rec .kd { font-size:11px; color:var(--muted); font-family:ui-monospace,Menlo,monospace; }
  .dot { width:8px; height:8px; border-radius:50%; margin-top:6px; flex:none; }
  .dot.draft { background:var(--warn); } .dot.approved { background:var(--accent); } .dot.rejected { background:var(--bad); }
  section#body { padding:20px 26px 80px; overflow-x:hidden; }
  .tabs { display:flex; gap:4px; border-bottom:1px solid var(--rule); margin-bottom:18px; flex-wrap:wrap; }
  .tab { padding:8px 14px; cursor:pointer; border:none; background:none; font:inherit; font-size:13.5px;
    color:var(--muted); border-bottom:2px solid transparent; }
  .tab.on { color:var(--accent); border-bottom-color:var(--accent); font-weight:600; }
  h2 { font-size:17px; margin:26px 0 9px; } h2:first-child { margin-top:0; }
  h3 { font-size:14px; margin:20px 0 7px; color:var(--soft); }
  table { border-collapse:collapse; width:100%; font-size:13px; margin:8px 0 4px; }
  th,td { text-align:left; padding:6px 9px; border-bottom:1px solid var(--rule); vertical-align:top; }
  th { font-size:11px; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); white-space:nowrap; }
  code { font-family:ui-monospace,Menlo,monospace; font-size:12.5px; background:#f2efe9; padding:1px 5px; border-radius:3px; }
  .box { border:1px solid var(--rule); border-radius:7px; background:var(--raised); padding:14px 16px; margin:12px 0; }
  .box.bad { border-color:#e6c9c7; background:var(--bad-soft); }
  .box.warn { border-color:#ecdcb8; background:var(--warn-soft); }
  .box.ok { border-color:#c6ddd5; background:var(--accent-soft); }
  ul { margin:7px 0; padding-left:20px; } li { margin:3px 0; }
  .src { font-size:12.5px; margin:3px 0; } .src a { color:var(--accent); }
  .bar { position:fixed; bottom:0; left:290px; right:0; background:var(--raised);
    border-top:1px solid var(--rule); padding:11px 26px; display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
  button.act { font:inherit; font-size:13.5px; padding:8px 17px; border-radius:6px; border:1px solid var(--rule);
    background:var(--raised); cursor:pointer; font-weight:550; }
  button.act.go { background:var(--accent); border-color:var(--accent); color:#fff; }
  button.act.no { background:var(--raised); border-color:#d9b3b1; color:var(--bad); }
  button.act:disabled { opacity:.5; cursor:not-allowed; }
  input[type=text] { font:inherit; font-size:13px; padding:7px 10px; border:1px solid var(--rule);
    border-radius:6px; flex:1; min-width:220px; background:var(--paper); }
  pre { background:#f4f2ed; border:1px solid var(--rule); border-radius:6px; padding:12px;
    overflow-x:auto; font-size:12px; line-height:1.5; white-space:pre-wrap; }
  .pv { border:1px solid var(--rule); border-radius:7px; background:var(--raised); padding:16px 18px; margin:14px 0; }
  .pv h4 { margin:0 0 4px; font-size:15px; } .pv .meta { font-size:12px; color:var(--muted); margin-bottom:10px; }
  .pv p { color:var(--soft); margin:8px 0; }
  .empty { color:var(--muted); padding:60px 20px; text-align:center; }
  .lang { font-size:11px; border:1px solid var(--rule); border-radius:4px; padding:1px 6px; color:var(--muted); }
</style>
</head>
<body>
<header>
  <h1>审核控制台</h1>
  <span class="pill" id="gate">闸门 …</span>
  <span class="pill" id="routes">路由 …</span>
  <span class="pill warn">仅本机 · 不会部署</span>
  <span class="who" id="who"></span>
</header>
<main>
  <aside id="list"><div class="empty">加载中…</div></aside>
  <section id="body"><div class="empty">从左侧选一条记录</div></section>
</main>
<div class="bar" id="bar" style="display:none">
  <button class="act go" id="approve">批准并发布</button>
  <button class="act no" id="reject">退回</button>
  <input type="text" id="note" placeholder="备注（退回时必填，会写进记录供下次修改参考）">
  <span class="pill" id="busy" style="display:none">处理中…</span>
</div>
<script>
const TOKEN = ${JSON.stringify(token)};
const H = { "Content-Type": "application/json", "x-admin-token": TOKEN };
let STATE = null, CURRENT = null, TAB = "packet";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function api(path, opts) {
  const r = await fetch(path, { ...opts, headers: { ...H, ...(opts?.headers || {}) } });
  return r.json();
}

function statusDot(s) {
  return '<span class="dot ' + esc(s) + '"></span>';
}

async function loadState() {
  STATE = await api("/api/state");
  const g = STATE.gate;
  document.getElementById("gate").textContent =
    "闸门 " + (g.ok ? "PASS" : "FAIL") + " · " + g.summary.passed + "/" + g.summary.total + " 页";
  document.getElementById("gate").className = "pill " + (g.ok ? "ok" : "bad");
  document.getElementById("routes").textContent =
    "路由 " + (g.routesByLocale.en + g.routesByLocale.zh) +
    "（英 " + g.routesByLocale.en + " / 中 " + g.routesByLocale.zh + "）";
  document.getElementById("who").textContent =
    "批准将署名：" + (STATE.identity.email || "未设置 git user.email");

  const counts = { draft: 0, approved: 0, rejected: 0 };
  STATE.records.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });

  document.getElementById("list").innerHTML =
    '<div style="padding:11px 16px;font-size:12px;color:var(--muted);border-bottom:1px solid var(--rule)">' +
    '待审 ' + counts.draft + ' · 已批准 ' + counts.approved + ' · 已退回 ' + counts.rejected + '</div>' +
    STATE.records.map((r) =>
      '<div class="rec' + (CURRENT === r.file ? " sel" : "") + '" data-f="' + esc(r.file) + '">' +
      statusDot(r.status) +
      '<div><div class="nm">' + esc(r.name) + '</div><div class="kd">' + esc(r.kind) + '</div></div></div>'
    ).join("") +
    '<div class="rec" data-f="__gaps__">' + statusDot("draft") +
    '<div><div class="nm">下一步该生成什么</div><div class="kd">gap list</div></div></div>' +
    '<div class="rec" data-f="__gate__">' + statusDot(g.ok ? "approved" : "rejected") +
    '<div><div class="nm">闸门详情</div><div class="kd">quality gate</div></div></div>';

  document.querySelectorAll(".rec").forEach((el) =>
    el.onclick = () => select(el.dataset.f));
}

async function select(file) {
  CURRENT = file;
  document.querySelectorAll(".rec").forEach((el) =>
    el.classList.toggle("sel", el.dataset.f === file));
  const body = document.getElementById("body");
  const bar = document.getElementById("bar");

  if (file === "__gaps__") {
    bar.style.display = "none";
    body.innerHTML = '<h2>下一步该生成什么</h2><div class="box">按「每份投入产出多少页」排序。</div><pre>加载中…</pre>';
    const g = await api("/api/gaps");
    body.querySelector("pre").textContent = g.text;
    return;
  }
  if (file === "__gate__") {
    bar.style.display = "none";
    const g = STATE.gate;
    body.innerHTML = '<h2>闸门详情</h2>' +
      '<div class="box ' + (g.ok ? "ok" : "bad") + '">' +
      (g.ok ? "全部通过。" : "存在未通过项，构建会被阻止。") +
      " 共 " + g.summary.total + " 页，通过 " + g.summary.passed +
      "，失败 " + g.summary.failed + "，近重复对 " + g.summary.duplicatePairs + "。</div>" +
      "<h3>完整性</h3>" + (g.integrity.length
        ? "<ul>" + g.integrity.map((i) => "<li>" + (i.level === "error" ? "✗ " : "! ") + esc(i.message) + "</li>").join("") + "</ul>"
        : "<p>无问题。</p>") +
      "<h3>模板主导度（按 语言:类型 分组）</h3><table><tr><th>类型</th><th>最高占比</th><th>上限</th><th>最相似页</th></tr>" +
      g.dominance.map((d) => "<tr><td>" + esc(d.archetype) + "</td><td>" +
        (d.worst * 100).toFixed(1) + "%</td><td>" + (d.threshold * 100).toFixed(0) + "%</td><td><code>" +
        esc(d.worstPath) + "</code></td></tr>").join("") + "</table>" +
      (g.failing.length ? "<h3>未通过的页面</h3><ul>" + g.failing.map((p) =>
        "<li><code>" + esc(p.path) + "</code> — " + esc(p.problems.join("；")) + "</li>").join("") + "</ul>" : "");
    return;
  }

  bar.style.display = "flex";
  body.innerHTML = '<div class="empty">加载中…</div>';
  const data = await api("/api/preview?file=" + encodeURIComponent(file));
  if (data.error) { body.innerHTML = '<div class="box bad">' + esc(data.error) + "</div>"; return; }
  render(data);
}

function render(data) {
  const p = data.packet;
  const bar = document.getElementById("bar");
  const approved = p.status === "approved";
  document.getElementById("approve").disabled = approved;
  document.getElementById("approve").textContent = approved ? "已批准" : "批准并发布";
  document.getElementById("reject").disabled = false;

  const tabs = [["packet", "数字清单"], ["pages", "页面预览 (" + data.pages.length + ")"], ["note", "研究者备注"]];
  document.getElementById("body").innerHTML =
    "<h2>" + esc(p.name) + '</h2><div style="font-size:12.5px;color:var(--muted);margin-bottom:14px">' +
    "<code>" + esc(p.file) + "</code> · " + esc(p.kind) + " · <b>" + esc(p.status) + "</b>" +
    (p.reviewedBy ? " · 由 " + esc(p.reviewedBy) + " 于 " + esc(p.reviewedAt) : "") + "</div>" +
    '<div class="tabs">' + tabs.map(([k, l]) =>
      '<button class="tab' + (TAB === k ? " on" : "") + '" data-t="' + k + '">' + l + "</button>").join("") + "</div>" +
    '<div id="pane"></div>';

  document.querySelectorAll(".tab").forEach((el) =>
    el.onclick = () => { TAB = el.dataset.t; render(data); });

  const pane = document.getElementById("pane");
  if (TAB === "packet") pane.innerHTML = packetView(p);
  else if (TAB === "note") pane.innerHTML = noteView(p);
  else pane.innerHTML = pagesView(data.pages);
}

function packetView(p) {
  if (!p.claims.length) {
    return '<div class="box">这条记录不含可发布的数字（对比页与场景页的数字都来自产品记录，' +
      "由页面表格直接渲染，因此不存在第二份会过期的副本）。</div>" + sourcesView(p);
  }
  return '<div class="box warn"><b>核对这些数字，不用重读散文。</b> ' +
    "带 ⬅︎ 的是具体数值，是「过期或编造的数字」在页面上的样子；" +
    "<code>not disclosed</code> 的行天生安全——什么都没声称。</div>" +
    "<table><tr><th>位置</th><th>值</th></tr>" +
    p.claims.map((c) => "<tr><td>" + esc(c.where) + "</td><td><code>" + esc(c.value) + "</code>" +
      (c.value === "not disclosed" ? "" : " ⬅︎") + "</td></tr>").join("") + "</table>" +
    sourcesView(p);
}

function sourcesView(p) {
  if (!p.sources.length) return "";
  return "<h3>声称的来源</h3><p style='font-size:12.5px;color:var(--muted)'>" +
    "打开支撑 ⬅︎ 数字的那几条。如果来源已经不再支持记录里的说法，那是记录错了，不是来源错了。</p>" +
    p.sources.map((s) => '<div class="src">· <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' +
      esc(s.title) + "</a> <span style='color:var(--muted)'>核实于 " + esc(s.accessedAt) + "</span></div>").join("");
}

function noteView(p) {
  if (!p.reviewNote) return '<div class="box">没有备注。</div>';
  return '<div class="box warn"><b>起草者标记的「未能核实项」。</b> ' +
    "这是整份记录里信息密度最高的部分：写它的人在当时就记下了自己没把握的地方。</div>" +
    "<pre>" + esc(p.reviewNote) + "</pre>";
}

function pagesView(pages) {
  if (!pages.length) {
    return '<div class="box warn">这条记录目前不产生任何页面。' +
      "原因通常是：未批准（正式构建里草稿一律 404），或中文译文不完整（则不生成中文页）。</div>";
  }
  return pages.map((pg) =>
    '<div class="pv"><h4>' + esc(pg.h1) + ' <span class="lang">' + esc(pg.locale) + "</span></h4>" +
    '<div class="meta"><code>' + esc(pg.path) + "</code> · " + esc(pg.archetype) + " · " +
    (pg.ok ? "✓ " : "✗ ") + pg.words + " 词 / " + pg.facts + " 个独立事实</div>" +
    (pg.problems.length ? '<div class="box bad">' + pg.problems.map(esc).join("<br>") + "</div>" : "") +
    '<div class="meta">标题：' + esc(pg.title) + "<br>描述：" + esc(pg.metaDescription) + "</div>" +
    pg.sections.map((s) =>
      "<h3>" + esc(s.heading) + "</h3>" +
      s.paragraphs.map((x) => "<p>" + esc(x) + "</p>").join("") +
      (s.bullets ? "<ul>" + s.bullets.map((b) => "<li>" + esc(b) + "</li>").join("") + "</ul>" : "") +
      (s.table ? "<table><tr>" + s.table.head.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr>" +
        s.table.rows.map((r) => "<tr>" + r.map((c) => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("") +
        "</table>" : "")
    ).join("") +
    (pg.sources.length ? "<h3>资料来源（" + pg.sources.length + "）</h3>" +
      pg.sources.slice(0, 8).map((s) => '<div class="src">· <a href="' + esc(s.url) +
        '" target="_blank" rel="noopener">' + esc(s.title) + "</a></div>").join("") : "") +
    "</div>").join("");
}

document.getElementById("approve").onclick = () => act("approve");
document.getElementById("reject").onclick = () => act("reject");

async function act(kind) {
  const note = document.getElementById("note").value.trim();
  if (kind === "reject" && !note) { alert("退回必须填备注，说明要改什么。"); return; }
  if (kind === "approve" && !confirm(
    "批准 " + CURRENT + " ？\\n\\n批准后这些页面会进入构建并可被 Google 收录，" +
    "页面上会显示「已由人工审核者核对」。\\n请确认你已经核对过数字清单。")) return;

  const busy = document.getElementById("busy");
  busy.style.display = "inline";
  document.getElementById("approve").disabled = true;
  document.getElementById("reject").disabled = true;

  const r = await api("/api/" + kind, {
    method: "POST",
    body: JSON.stringify({ file: CURRENT, by: STATE.identity.email, note }),
  });

  busy.style.display = "none";
  if (!r.ok || /FAIL/.test(r.output)) {
    alert((r.ok ? "已写入，但闸门未通过：\\n\\n" : "失败：\\n\\n") + r.output.slice(-2500));
  }
  document.getElementById("note").value = "";
  await loadState();
  await select(CURRENT);
}

loadState();
</script>
</body>
</html>`;
}
