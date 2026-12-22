# 産廃HPチェッカー(Render版)

URLを入れるだけで、サイト内の主要ページ(最大12ページ)を巡回して100点満点で診断します。

## 公開手順(Render・無料プラン)
1. GitHubで新しいリポジトリを作り、このフォルダの中身をすべてアップロード
2. https://render.com でアカウント作成 → New → Web Service → そのリポジトリを選択
3. 設定:Runtime=Node / Build Command=`npm install` / Start Command=`npm start` / Instance Type=Free
   (リポジトリ直下の render.yaml を使う「Blueprint」でも可)
4. AI講評を使う場合のみ、Environment に `ANTHROPIC_API_KEY` を追加
5. Deploy 完了後に表示される `https://〇〇.onrender.com` が診断サイトのURL

## Web診断の「表示速度を測る」(任意の設定)
Googleの PageSpeed Insights を使います。APIキーなしでも動きますが、利用回数がすぐ上限になります。
無料のAPIキー(Google Cloudで発行)を、Renderの Environment に `PSI_API_KEY` として登録すると、安定して使えます。

## ご相談フォームの受付先(必須:どちらか)
診断結果の画面の「改善のご相談」から届いた内容の通知先です。サーバーには保存しません。
- Slack/Discordなど:`LEAD_WEBHOOK_URL`(Incoming Webhook のURL)
- メール(Resend):`RESEND_API_KEY`、`LEAD_FROM_EMAIL`(送信元・Resendで認証済み)、`LEAD_TO_EMAIL`(通知を受け取るアドレス)
- 相談者への自動返信:`AUTO_REPLY=1`
どれも未設定だと、相談の送信は「受付できません」と表示されます。

## 仕様
- 利用回数の制限:1IPあたり1時間に 診断20回 / AI講評10回(server.js 冒頭で変更可)
- 社内ネットワーク宛てのURLは取得しない対策入り
- 無料プランは一定時間アクセスがないと停止し、次の最初のアクセスは起動待ちで遅くなります

## ローカルで試す
`npm start` → http://localhost:3000

## 公開前に検討すること
- 商用利用の可否は、Renderの最新の利用規約で確認してください
- JavaScriptで描画されるサイトは、本文が取れず低得点になる場合があります
- 診断対象サイトの利用規約・robots.txtへの配慮
