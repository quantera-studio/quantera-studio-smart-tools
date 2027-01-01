# 運用手順書（SMART TOOLS）

公開中のサイト（https://tools.quanteraonline.com/）を安全に更新・運用するための手順です。
ツールの仕様、ページの生成方法、テストの中身、GA4 のイベント仕様は [README](../README.md) にあります。ここでは、それらを使った「作業の流れ」と「確認・復旧・保守」だけをまとめます。

> このリポジトリは公開されているため、この文書は誰でも読めます。アカウント名・認証情報・個人情報は書かないでください。

---

## 1. 公開の仕組み（重要）

| 項目 | 内容 |
| --- | --- |
| 公開元 | Cloudflare Pages。Build command は `node scripts/make-dist.js`、出力先は `dist`（公開するファイルだけが入る） |
| 公開のタイミング | **`main` に変更が入ると Cloudflare Pages が自動で公開**。手動の公開作業はない |
| 独自ドメイン | `tools.quanteraonline.com`（Cloudflare Pages の Custom domains で設定） |
| `quanteraonline.com` / `www` | Cloudflare で `https://tools.quanteraonline.com/` へ 301 転送（パスとクエリはそのまま引き継ぐ） |
| GitHub の役割 | コードの置き場所、プルリクエスト、自動テスト。GitHub Pages は停止済み |
| 自動テスト | `.github/workflows/test.yml`（Pull Request と `main` への push で実行）。**テストが失敗しても公開は止まらない** |
| キャッシュ | 本番の応答は `Cache-Control: max-age=0, must-revalidate`（ブラウザは毎回、更新を確認する） |

このため、**`main` へ直接変更しない**こと、**Pull Request のマージ＝本番公開**と考えることが基本です。更新作業は次の 2 章の流れで行います。

## 2. 更新作業の手順

1. `main` から作業用のブランチを作る（例：`fix/○○`、`feature/○○`）。
2. 変更する。ページ（`index.html`・`en/` など）は生成ファイルなので直接編集しない。`src/partials/*.tpl`・`js/i18n.js`・`src/site.js` を直して `npm run build`（詳細は README「ページを変更するとき」）。
3. テストを実行する（3 章）。
4. Pull Request を作る。説明には「変更内容・影響範囲・テスト結果・未確認事項」を書く。
5. GitHub Actions の `Tests` が成功していることを確認する。
6. 4 章の「公開前の確認」を行い、問題がなければマージする（＝公開）。
7. 5 章の「公開後の確認」を行う。

## 3. テストの実行

初回だけ `npm ci`（必要なら `npx playwright install chromium`）。

| 目的 | コマンド | 目安 |
| --- | --- | --- |
| 計算ロジック・生成ページ・SEO・GA4 仕様の確認 | `npm test` | 数秒 |
| 画面操作（ローカルのサーバー） | `npm run test:e2e` | 約 5〜10 分 |
| 一部だけ | `node tests/e2e/run.js qa.e2e.js` | — |
| 公開中のサイトに対して（読み取りのみ） | `npm run test:e2e:live` | 約 10 分 |

- E2E の GA4 テストは Google のタグを読み込みますが、計測はテスト内で横取りし、GA4 には送りません（README「画面操作テスト（E2E）」）。
- `npm test` は生成ページが最新でないと失敗します。失敗したらまず `npm run build`。

## 4. 本番公開前（マージ前）の確認項目

- [ ] Pull Request の変更ファイルが意図どおり（不要なファイル・秘密情報・個人情報が入っていない）
- [ ] `npm test` と `npm run test:e2e` が成功、GitHub Actions の `Tests` が成功
- [ ] SEO のタイトル・説明文に「QUANTERA」を入れていない（テストでも確認）
- [ ] 日本語・英語の両方を更新した（文言は `js/i18n.js` の `ja` / `en`）
- [ ] GA4 の測定 ID・送信するイベント・同意の仕組みを変えていない（変える場合はプライバシーポリシーも見直す）
- [ ] プライバシーポリシーを改定した場合、改定日が公開日になっている（`node scripts/set-policy-date.js --check`。未確定なら、公開日を指定して `node scripts/set-policy-date.js YYYY-MM-DD` を実行し、日英をまとめて確定してコミットする）
- [ ] CSP（各ページの `<meta http-equiv="Content-Security-Policy">`）を意図せず変えていない
- [ ] スマートフォン幅・PC 幅で表示を確認した（変更が見た目に関わる場合）
- [ ] 実機での確認が必要な変更（表示の大きな変更、Cookie の帯、タッチ操作など）は、実機で確認したか、未確認であることを PR に明記した

## 5. 公開後の確認

1. Cloudflare のダッシュボードの **Workers & Pages** → このサイトのプロジェクト → **デプロイの一覧**で、マージしたコミットの公開が成功していること。
2. GitHub の **Actions** で、`Tests` が成功していること。
3. https://tools.quanteraonline.com/ を開き、変更したページを表示する（古い表示のときは強制再読み込み：Windows `Ctrl + Shift + R`、Mac `Command + Shift + R`）。
4. 余裕があれば `npm run test:e2e:live` を実行する。
5. 計測に関わる変更をした場合は 7 章の方法で GA4 を確認する。

## 6. 問題が起きたときの復旧

| 症状 | まず行うこと | 復旧方法 |
| --- | --- | --- |
| 公開後に表示や計算がおかしい | 原因の Pull Request を特定する（Cloudflare のデプロイ一覧にコミットが出る） | GitHub の該当 Pull Request の **Revert** ボタンで「元に戻す PR」を作り、テスト成功を確認してマージする（＝元の状態が公開される）。急ぐ場合は、デプロイ一覧で以前の成功したデプロイに **Rollback** してから、Revert も行う。`main` への直接の変更や強制 push はしない |
| 公開（デプロイ）が失敗 | Cloudflare の **Workers & Pages** のデプロイ一覧で、失敗したデプロイのログを確認する | 一時的な障害なら再実行（Retry deployment）。コードが原因なら修正の PR を作る。公開中のサイトは直前に成功した版のまま動く |
| `Tests` が `main` で失敗 | 失敗したテスト名を確認する | 公開は止まらないので、サイトに影響があるかをまず確認する。テストだけの問題なら修正 PR、サイトの不具合なら上の Revert |
| サイトにつながらない | ブラウザで https://tools.quanteraonline.com/ を開き、Cloudflare のデプロイ一覧と https://www.cloudflarestatus.com/ を確認する | Cloudflare Pages の Custom domains と、Cloudflare の DNS の `tools` レコードを確認する。MX・SPF・DKIM・DNSSEC・Google の確認用 TXT は変更しない |
| `quanteraonline.com` が転送されない | `https://quanteraonline.com/` を開いて転送先を確認する | Cloudflare の DNS（`@` / `www` のレコード）と転送ルールを確認する |
| GA4 に計測が出ない | 7 章の手順で、同意したうえで確認する | ブラウザの広告ブロッカーやトラッキング防止で止まることがある。コード側は `npm run test:e2e` の analytics テストで確認できる |

## 7. GA4 の確認方法

1. 自分のブラウザでサイトを開き、Cookie の案内で「同意する」を押す。
2. ツールを 1 回使う（例：割合計算で「計算する」）。
3. GA4 の管理画面で **レポート → リアルタイム** を開き、数分以内に次のイベントが表示されることを確認する：`page_view`、`session_start`、`tool_view`、`tool_use`（スクロールした場合は `scroll`）。
4. 確認後は、フッターの「Cookie 設定」から「同意しない」に戻してよい。
5. 自分のアクセスを集計から外したい場合は、GA4 の「データフィルタ」で内部トラフィックを除外する。

送信するイベントとパラメータの一覧は README「アクセス解析（GA4）と Cookie の同意」を参照。測定 ID や計測の仕様を変えるときは、プライバシーポリシーとテスト（`tests/analytics.test.js`・`tests/e2e/analytics.e2e.js`）も合わせて更新する。

## 8. 定期的な保守

| 時期 | 作業 |
| --- | --- |
| 毎年 2 月ごろ | 翌年の祝日データを更新（README「祝日データの更新」） |
| 3 か月ごと | Playwright・Node.js の更新を検討（`package.json` と `package-lock.json` を一緒に更新し、全テストを確認） |
| 月 1 回 | Google Search Console でエラー（インデックス・モバイル）を確認、GA4 で利用状況を確認 |
| 半年ごと | `npm run test:e2e:live` で公開サイト全体を確認、外部リンク（プライバシーポリシー内の Google のページなど）が有効か確認 |
| 年 1 回 | プライバシーポリシーの内容が実際の計測と一致しているか見直す（同意の内容を変えたら `js/consent.js` の `VERSION` を上げる） |
| 随時 | 使い終わった作業ブランチ・検証用の一時環境（プレビュー用のデプロイなど）を整理する |

## 9. 既知の制約

- CSP はページ内の `<meta>` で指定しています。HSTS・`X-Frame-Options`（`frame-ancestors`）などのヘッダーは設定していません（追加する場合は `_headers` で指定できます）。
- 公開されるのは `dist/` に入るファイルだけです。ただしリポジトリは公開されているため、秘密情報は含めないこと。
- 存在しない URL では `404.html` が表示されます。
- 以前の `github.io` の URL は、GitHub Pages を停止したため開けません（404）。
