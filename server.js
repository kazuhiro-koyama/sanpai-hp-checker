// Render等の常駐サーバー用エントリ。外部ライブラリ不要(Node 18+)
const http = require("http");
const fs = require("fs");
const path = require("path");

const routes = {
  "/api/crawl": { h: require("./api/crawl"), limit: 20 }, // 1IPあたり1時間の上限回数
  "/api/analyze": { h: require("./api/analyze"), limit: 40 },
  "/api/ai": { h: require("./api/ai"), limit: 10 },
  "/api/psi": { h: require("./api/psi"), limit: 10 },
  "/api/lead": { h: require("./api/lead"), limit: 5 },
};
const hits = new Map();
function limited(ip, route, max) {
  const k = ip + route, now = Date.now(), h = (hits.get(k) || []).filter((t) => now - t < 3600e3);
  if (h.length >= max) { hits.set(k, h); return true; }
  h.push(now); hits.set(k, h); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

const indexHtml = () => fs.readFileSync(path.join(__dirname, "public", "index.html"));

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader("content-type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); };
  const r = routes[u.pathname];
  if (r) {
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    if (limited(ip, u.pathname, r.limit)) return res.status(429).json({ error: "利用回数の上限に達しました。しばらく時間をおいてお試しください。" });
    req.query = Object.fromEntries(u.searchParams);
    if (u.pathname === "/api/crawl" || u.pathname === "/api/psi") { // 同じサイトを何度も診断して相手に負担をかけない(全利用者合計・1時間6回)
      let h = ""; try { h = new URL(/^https?:/i.test(req.query.url || "") ? req.query.url : "https://" + req.query.url).hostname.replace(/^www\./, ""); } catch {}
      if (h && limited("site:" + h, u.pathname, 6)) return res.status(429).json({ error: "このサイトは短時間に何度も診断されています。しばらく時間をおいてお試しください。" });
    }
    if (req.method === "POST") {
      let b = ""; for await (const c of req) { b += c; if (b.length > 2e5) return res.status(413).json({ error: "too large" }); }
      try { req.body = JSON.parse(b || "{}"); } catch { req.body = {}; }
    }
    try { return await r.h(req, res); } catch (e) { return res.status(500).json({ error: "サーバーエラー" }); }
  }
  if (u.pathname === "/healthz") return res.end("ok");
  if (u.pathname === "/" || u.pathname === "/index.html") {
    res.setHeader("content-type", "text/html; charset=utf-8"); return res.end(indexHtml());
  }
  res.status(404).end("Not found");
}).listen(process.env.PORT || 3000, () => console.log("listening", process.env.PORT || 3000));
