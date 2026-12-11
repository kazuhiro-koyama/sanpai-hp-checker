// Google PageSpeed Insights(Lighthouse)で、実際の表示速度・品質を測る
// 環境変数 PSI_API_KEY(任意・推奨)。無料のAPIキーで利用上限が広がります。
const { guard, reason } = require("./_lib");
const IDS = { fcp: "first-contentful-paint", lcp: "largest-contentful-paint", tbt: "total-blocking-time", cls: "cumulative-layout-shift", si: "speed-index" };
module.exports = async (req, res) => {
  try {
    let u = String(req.query.url || "").trim();
    if (!/^https?:\/\//i.test(u)) return res.status(400).json({ error: "測定するページのURLがありません" });
    await guard(u);
    const p = new URLSearchParams({ url: u, strategy: "mobile", locale: "ja" });
    ["PERFORMANCE", "ACCESSIBILITY", "BEST_PRACTICES", "SEO"].forEach((c) => p.append("category", c));
    if (process.env.PSI_API_KEY) p.set("key", process.env.PSI_API_KEY);
    const base = process.env.PSI_BASE || "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
    const r = await fetch(base + "?" + p, { signal: AbortSignal.timeout(85000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: r.status === 429 ? "Googleの測定の利用上限に達しました。しばらくしてからお試しください。" : "測定に失敗しました(" + ((j.error && j.error.message) || r.status) + ")" });
    const L = j.lighthouseResult || {}, a = L.audits || {}, c = L.categories || {};
    const sc = (k) => (c[k] && c[k].score != null ? Math.round(c[k].score * 100) : null);
    const metrics = {}; for (const [k, id] of Object.entries(IDS)) if (a[id]) metrics[k] = { display: a[id].displayValue || "", score: a[id].score };
    const issues = [];
    for (const [ck, cat] of Object.entries(c)) for (const ref of cat.auditRefs || []) {
      const au = a[ref.id]; if (!au || au.score == null || au.score >= 0.9 || ref.group === "metrics") continue;
      if (!["binary", "numeric"].includes(au.scoreDisplayMode)) continue;
      issues.push({ id: ref.id, title: au.title, score: au.score, display: au.displayValue || "", cat: ck, weight: ref.weight || 0 });
    }
    issues.sort((x, y) => y.weight - x.weight || x.score - y.score);
    const fm = (j.loadingExperience && j.loadingExperience.metrics) || {}, field = {};
    for (const k of ["LARGEST_CONTENTFUL_PAINT_MS", "INTERACTION_TO_NEXT_PAINT", "CUMULATIVE_LAYOUT_SHIFT_SCORE"]) if (fm[k]) field[k] = fm[k].category;
    res.status(200).json({ scores: { performance: sc("performance"), accessibility: sc("accessibility"), bestPractices: sc("best-practices"), seo: sc("seo") }, metrics, issues: issues.slice(0, 12), field: Object.keys(field).length ? field : null, finalUrl: L.finalUrl || u });
  } catch (e) { res.status(400).json({ error: reason(e) }); }
};
