// 相談の受付:Slack/Discord等のWebhook、またはメール(Resend)に通知します。保存はしません。
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = req.body || {};
  if (b.hp) return res.status(200).json({ ok: true }); // 自動投稿(ボット)対策
  const company = clean(b.company, 100), name = clean(b.name, 60), email = clean(b.email, 120), tel = clean(b.tel, 30);
  const message = String(b.message || "").replace(/\u0000/g, "").slice(0, 2000);
  if (!company || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "会社名・ご担当者名・メールアドレスを正しく入力してください。" });
  if (!b.consent) return res.status(400).json({ error: "個人情報の取扱いへの同意が必要です。" });
  const pk = (Array.isArray(b.packages) ? b.packages : []).slice(0, 10).map((x) => clean(x, 60));
  const sm = b.summary || {}, list = (a) => (Array.isArray(a) ? a : []).slice(0, 10).map((x) => clean(x, 60)).join("、") || "なし";
  const text = ["【診断サイトからのご相談】", `会社名:${company}`, `ご担当者:${name}`, `メール:${email}`, `電話:${tel || "(未記入)"}`,
    `診断したサイト:${clean(sm.url, 200) || "(不明)"}`, `診断結果:${clean(sm.status, 20)}(${Number(sm.done) || 0}/${Number(sm.total) || 0}項目を確認)`,
    `優先して直す点:${list(sm.top)}`, `Webで要対応:${list(sm.webNg)}`, `ご希望の内容:${pk.join("、") || "(未選択)"}`, `ご相談内容:${message || "(未記入)"}`].join("\n");
  let sent = false;
  if (process.env.LEAD_WEBHOOK_URL) {
    try { const r = await fetch(process.env.LEAD_WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(10000) }); if (r.ok) sent = true; } catch {}
  }
  const key = process.env.RESEND_API_KEY, to = process.env.LEAD_TO_EMAIL, from = process.env.LEAD_FROM_EMAIL;
  if (key && to && from) {
    const mail = (body) => fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    try {
      const r = await mail({ from, to: [to], subject: `【診断サイト】ご相談:${company}`, text, reply_to: email });
      if (r.ok) { sent = true; if (process.env.AUTO_REPLY === "1") await mail({ from, to: [email], subject: "ご相談を受け付けました", text: `${name} 様\n\nご相談ありがとうございます。内容を確認のうえ、担当者よりご連絡いたします。\n\n【お送りいただいた内容】\n${pk.join("、") || "(未選択)"}\n${message}\n\n※このメールは自動送信です。` }).catch(() => {}); }
    } catch {}
  }
  if (!sent) return res.status(503).json({ error: "ただいま受付できません。お手数ですが、お電話またはメールで直接ご連絡ください。" });
  res.status(200).json({ ok: true });
};
