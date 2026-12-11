// AI講評(環境変数 ANTHROPIC_API_KEY が必要)
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "AI講評は未設定です(ANTHROPIC_API_KEY)" });
  try {
    const { text = "", done = 0, total = 0, missing = [] } = req.body || {};
    const prompt = `あなたは産業廃棄物処理業のホームページ改善に詳しいコンサルタントです。以下は処理業者のサイトの本文抜粋と機械判定の結果です。排出事業者の目線で講評してください。
形式:
【総評】2〜3文
【強み】2点
【最優先の改善】3点(具体的に)

機械判定:${Number(total)}項目中${Number(done)}項目を確認
未達項目:${[].concat(missing).slice(0, 30).join("、")}
本文:${String(text).slice(0, 5000)}`;
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: process.env.AI_MODEL || "claude-sonnet-5-5", max_tokens: 1000, messages: [{ role: "user", content: prompt }] }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error: "AI呼び出しに失敗しました" });
    res.status(200).json({ text: (j.content || []).map((c) => c.text || "").join("") });
  } catch (e) {
    res.status(500).json({ error: "AI講評の生成に失敗しました" });
  }
};
