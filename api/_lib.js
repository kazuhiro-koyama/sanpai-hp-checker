// URLを受け取り、ページHTMLを安全に取得して返す(Vercel Serverless Function)
const dns = require("dns").promises;
const net = require("net");
const TEST = process.env.ALLOW_PRIVATE === "1"; // ローカルテスト専用

function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:");
}
async function guard(u) {
  const url = new URL(u);
  if (!/^https?:$/.test(url.protocol)) throw new Error("http/https のURLのみ対応しています");
  if (TEST) return url;
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("このURLは取得できません");
  const addrs = await dns.lookup(url.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error("このURLは取得できません");
  return url;
}
function decode(buf, ct) {
  let cs = (/charset=([\w-]+)/i.exec(ct || "") || [])[1];
  if (!cs) cs = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(Buffer.from(buf.slice(0, 3000)).toString("latin1")) || [])[1];
  try { return new TextDecoder(cs || "utf-8").decode(buf); } catch { return new TextDecoder("utf-8").decode(buf); }
}

async function fetchPage(u, { timeout = 10000, max = 2 * 1024 * 1024 } = {}) {
  const t0 = Date.now();
  let url = await guard(u), r;
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, {
      redirect: "manual", signal: AbortSignal.timeout(timeout),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SanpaiHPChecker/1.0)", "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", "Accept-Language": "ja,en;q=0.8" },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      url = await guard(new URL(r.headers.get("location"), url).href); continue;
    }
    break;
  }
  if (!r.ok) throw new Error(`相手サイトが応答しませんでした(${r.status})`);
  if (!/html|xml|text/i.test(r.headers.get("content-type") || "text/html")) throw new Error("HTMLではありません");
  const chunks = []; let size = 0;
  for await (const c of r.body) { size += c.length; if (size > max) break; chunks.push(c); }
  const hd = {}; for (const k of ["strict-transport-security", "content-security-policy", "x-frame-options", "x-content-type-options", "content-encoding", "cache-control"]) { const v = r.headers.get(k); if (v) hd[k] = v.slice(0, 200); }
  return { html: decode(Buffer.concat(chunks), r.headers.get("content-type")), finalUrl: url.href, ms: Date.now() - t0, bytes: size, headers: hd };
}
const reason = (e) => (e && e.message ? e.message : "取得に失敗しました") + (e && e.cause && (e.cause.code || e.cause.message) ? `(${e.cause.code || e.cause.message})` : "");
module.exports = { fetchPage, reason, guard };
