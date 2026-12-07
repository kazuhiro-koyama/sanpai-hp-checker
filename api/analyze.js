const { fetchPage, reason } = require("./_lib");
module.exports = async (req, res) => {
  try {
    let u = String(req.query.url || "").trim();
    if (!u) return res.status(400).json({ error: "URLを入力してください" });
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    res.setHeader("Cache-Control", "s-maxage=300");
    res.status(200).json(await fetchPage(u));
  } catch (e) { res.status(400).json({ error: reason(e) }); }
};
