// サイト内の主要ページを巡回して返す
const { fetchPage, reason } = require("./_lib");
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|css|js|xml|ico)(\?|$)/i;
const KEYS = [/company|about|corporate|gaiyo|outline|profile|greeting/i, /service|business|jigyo|work|recycl|waste|haiki|sanpai|item/i,
  /permit|license|kyoka|certif|iso|eco|quality|policy/i, /case|jisseki|result|works|voice/i, /recruit|career|saiyo|job|entry/i,
  /contact|inquiry|toiawase|estimate|mitsumori|price|fee|faq/i, /facility|plant|access|flow|area|news|manifest/i,
  /会社|事業|許可|実績|事例|採用|問い合わせ|問合|見積|料金|施設|処理|取扱|品目|認定|方針|アクセス|流れ|エリア/];
const host = (h) => h.replace(/^www\./, "");
function links(html, base) {
  const out = new Map();
  const re = /<a\s[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html))) {
    try {
      const u = new URL(m[1], base); u.hash = "";
      if (!/^https?:$/.test(u.protocol) || host(u.hostname) !== host(new URL(base).hostname) || SKIP.test(u.pathname + u.search)) continue;
      const key = u.origin + u.pathname.replace(/\/$/, "") + u.search;
      if (key === new URL(base).origin + new URL(base).pathname.replace(/\/$/, "") + new URL(base).search) continue;
      const text = m[2].replace(/<[^>]+>/g, "").trim();
      const score = KEYS.filter((k) => k.test(decodeURI(u.pathname) + " " + text)).length * 10 - u.pathname.split("/").length;
      if (!out.has(key) || out.get(key).score < score) out.set(key, { url: u.href, score });
    } catch {}
  }
  return [...out.values()].sort((a, b) => b.score - a.score).map((x) => x.url);
}
module.exports = async (req, res) => {
  try {
    let u = String(req.query.url || "").trim();
    if (!u) return res.status(400).json({ error: "URLを入力してください" });
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    const maxPages = Math.min(15, Math.max(1, Number(req.query.max) || 12));
    const top = await fetchPage(u);
    const pages = [{ url: top.finalUrl, html: top.html }];
    const queue = links(top.html, top.finalUrl).slice(0, maxPages - 1);
    const deadline = Date.now() + 22000; let skipped = 0;
    const worker = async () => {
      while (queue.length && Date.now() < deadline) {
        const next = queue.shift();
        try { const p = await fetchPage(next, { timeout: 8000, max: 1024 * 1024 }); pages.push({ url: p.finalUrl, html: p.html }); }
        catch { skipped++; }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    res.setHeader("Cache-Control", "s-maxage=300");
    res.status(200).json({ pages, finalUrl: top.finalUrl, skipped });
  } catch (e) { res.status(400).json({ error: reason(e) }); }
};
