// サイト内の主要ページを巡回して返す(トップ → 内部リンク → さらにその先、sitemap.xmlも利用)
const { fetchPage, reason } = require("./_lib");
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|css|js|xml|ico)(\?|$)/i;
const KEYS = [/company|about|corporate|gaiyo|outline|profile|greeting/i, /service|business|jigyo|work|recycl|waste|haiki|sanpai|item|industrial/i,
  /permit|license|kyoka|certif|iso|eco|quality|policy/i, /case|jisseki|result|works|voice/i, /recruit|career|saiyo|job|entry/i,
  /contact|inquiry|toiawase|estimate|mitsumori|price|fee|faq/i, /facility|plant|access|flow|area|news|manifest|vehicle/i,
  /会社|事業|許可|実績|事例|採用|問い合わせ|問合|見積|料金|施設|処理|取扱|品目|認定|方針|アクセス|流れ|エリア/];
const host = (h) => h.replace(/^www\./, "");
const norm = (u) => u.origin + u.pathname.replace(/\/$/, "") + u.search;
const rate = (u, text = "") => KEYS.filter((k) => k.test(decodeURI(u.pathname) + " " + text)).length * 10 - u.pathname.split("/").length;

function extractLinks(html, base) {
  const b = new URL(base), out = [];
  const re = /<a\s[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html))) {
    try {
      const u = new URL(m[1], base); u.hash = "";
      if (!/^https?:$/.test(u.protocol) || host(u.hostname) !== host(b.hostname) || SKIP.test(u.pathname + u.search)) continue;
      out.push({ url: u.href, key: norm(u), score: rate(u, m[2].replace(/<[^>]+>/g, "").trim()) });
    } catch {}
  }
  return out;
}

// ---- robots.txt(サイト側の「巡回しないでほしい場所」)に従う ----
function parseRobots(txt) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (let line of txt.split(/\r?\n/)) {
    line = line.replace(/#.*/, "").trim(); const i = line.indexOf(":"); if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
    if (k === "user-agent") { if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); lastWasAgent = true; }
    else if ((k === "allow" || k === "disallow") && cur) { cur.rules.push({ allow: k === "allow", path: v }); lastWasAgent = false; }
    else lastWasAgent = false;
  }
  const g = groups.find((x) => x.agents.includes("sanpaihpchecker")) || groups.find((x) => x.agents.includes("*"));
  return g ? g.rules : [];
}
function allowed(rules, u) {
  const target = u.pathname + u.search; let best = null;
  for (const r of rules) {
    if (!r.path) continue;
    const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(target) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}
async function loadRules(origin) {
  try { const r = await fetchPage(origin + "/robots.txt", { timeout: 5000, max: 200000 }); return parseRobots(r.html); } catch { return []; }
}
// 診断に不要なscript/styleを除いて転送量を減らす
const slim = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "").slice(0, 400000);

module.exports = async (req, res) => {
  try {
    let u = String(req.query.url || "").trim();
    if (!u) return res.status(400).json({ error: "URLを入力してください" });
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    const maxPages = Math.min(50, Math.max(1, Number(req.query.max) || 30));
    const deadline = Date.now() + (maxPages > 30 ? 50000 : 35000);
    const top = await fetchPage(u);
    const rules = await loadRules(new URL(top.finalUrl).origin);
    if (!allowed(rules, new URL(top.finalUrl))) return res.status(403).json({ error: "このサイトはrobots.txtで自動取得を禁止しているため、診断できません。" });
    let blocked = 0;
    const pages = [{ url: top.finalUrl, html: slim(top.html) }];
    const seen = new Set([norm(new URL(top.finalUrl))]);
    const cand = [];
    const add = (list) => list.forEach((l) => { if (seen.has(l.key)) return; seen.add(l.key); if (allowed(rules, new URL(l.url))) cand.push(l); else blocked++; });
    add(extractLinks(top.html, top.finalUrl));
    // sitemap.xml(あれば)からも候補を追加
    try {
      const sm = await fetchPage(new URL("/sitemap.xml", top.finalUrl).href, { timeout: 5000, max: 500000 });
      const b = new URL(top.finalUrl);
      add([...sm.html.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].slice(0, 300).map((m) => { try { const x = new URL(m[1]); return { url: x.href, key: norm(x), score: rate(x) - 5, ok: host(x.hostname) === host(b.hostname) && !SKIP.test(x.pathname) }; } catch { return null; } }).filter((x) => x && x.ok));
    } catch {}
    let skipped = 0, taken = 1;
    const worker = async () => {
      while (taken < maxPages && cand.length && Date.now() < deadline) {
        cand.sort((a, b) => b.score - a.score);
        const next = cand.shift(); taken++;
        try {
          const p = await fetchPage(next.url, { timeout: 8000, max: 1024 * 1024 });
          pages.push({ url: p.finalUrl, html: slim(p.html) });
          add(extractLinks(p.html, p.finalUrl));
        } catch { skipped++; taken--; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    res.setHeader("Cache-Control", "s-maxage=300");
    res.status(200).json({ pages, finalUrl: top.finalUrl, skipped, blocked, limited: cand.length > 0 });
  } catch (e) { res.status(400).json({ error: reason(e) }); }
};
