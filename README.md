# SMART TOOLS

> 毎日の小さな作業をもっと簡単にする、無料オンライン便利ツール集
> *Free online tools that make everyday tasks a little easier.*

現在、次の 5 つのツールを搭載しています。ツールごとに独立したページで、トップページ（ツール一覧）や画面上部のリンクから移動できます。

| ページ | 日本語 | 英語 |
| --- | --- | --- |
| トップページ（ツール一覧） | `/` | `/en/` |
| 割合計算 | `/percent/` | `/en/percent/` |
| 文字数カウント | `/text-counter/` | `/en/text-counter/` |
| 日数計算 | `/days/` | `/en/days/` |
| ローン計算機 | `/loan/` | `/en/loan/` |
| QRコード作成 | `/qr-code/` | `/en/qr-code/` |
| 画像→PDF 変換 | `/image-to-pdf/` | `/en/image-to-pdf/` |
| 画像圧縮 | `/compress-image/`（`-100kb/` `-200kb/` `-500kb/` `-1mb/` `-2mb/` `-3mb/`） | `/en/compress-image/`（同じく 6 ページ） |

### 割合計算ツール（`/percent/`）

| 機能 | 例 |
| --- | --- |
| ① 割合計算 | 1000 の 20% → **200** |
| ② 割引計算 | 5000 の 30% 引き → **3,500**（割引額 1,500） |
| ③ 増減率計算 | 800 → 1000 → **+25%** ／ 1000 → 800 → **−20%** |

### 文字数カウント（`/text-counter/`）

文章を入力・貼り付けると、リアルタイムで次の 4 つを数えます。

| 項目 | 「今日は良い天気です。」の場合 |
| --- | --- |
| 文字数（空白・改行を含む） | 10 |
| 文字数（空白・改行を除く） | 10 |
| 単語数 | 5（今日 / は / 良い / 天気 / です） |
| 改行数 | 0 |

- 絵文字は見た目どおり 1 文字として数えます（👨‍👩‍👧‍👦・🇯🇵・👍🏽 などもそれぞれ 1 文字）。
- 全角スペース・タブも「空白」として扱います。Windows の改行（CRLF）も 1 改行です。
- ワンクリックでコピー・全消去ができます。
- 日本語の単語数はブラウザ内蔵の辞書（`Intl.Segmenter`）による目安で、ブラウザによって多少異なる場合があります。

### ローン計算機（`/loan/`）

借入金額・年利・返済期間（最長 50 年）から、元利均等返済の毎月の返済額・返済総額・利息総額と返済予定表を計算します。

- 毎月の返済額 = 借入金額 × 月利 × (1 + 月利)^回数 ÷ ((1 + 月利)^回数 − 1)。月利は年利 ÷ 12。年利 0% は借入金額 ÷ 回数。
- 端数処理：日本語版は 1 円未満を切り捨て、英語版は通貨を決めずに 0.01 未満を四捨五入。差は最終回で調整し、残高をちょうど 0 にします。
- 金額は最小単位の整数（BigInt）で計算するので、浮動小数点の誤差で 1 円ずれることはありません。
- 端数の影響で意味のない結果になる条件（少額 × 長期間など）は、返済額を出さずにエラーにします。
- 元金均等返済・ボーナス払い・繰上返済・手数料・日割り計算には対応していません。結果は目安で、金融機関の実際の返済額とは異なる場合があります（画面にも表示）。

### QRコード作成（`/qr-code/`）

URL・テキスト、または Wi-Fi の接続情報から QRコードを作り、色とサイズを変えて PNG・SVG で保存できます。

- 生成から保存まですべてブラウザ内で行います。入力内容と Wi-Fi のパスワードは、保存・送信・ログ出力・URL への付加をせず、アクセス解析にもファイル名（`qr-code.png` / `qr-code.svg` 固定）にも含めません。
- Wi-Fi の QRコードにはパスワードがそのまま入るため、入力欄の前とプレビューの下で注意を表示します。
- 文字コードは UTF-8、誤り訂正レベルは M、余白は 4 マス以上です。読み取りにくい配色・細かさのときは警告します。
- 生成には [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4（MIT ライセンス）を `js/vendor/qrcode-generator.js` に同梱しています。外部からは読み込みません。更新するときは npm の `dist/qrcode.js` に置き換え、`tests/qr-content.test.js` のハッシュも更新してください。
- 「QRコード」は株式会社デンソーウェーブの登録商標です。

### 画像→PDF 変換（`/image-to-pdf/`）・画像圧縮（`/compress-image/`）

- どちらも JPG・PNG・WebP が対象で、処理はすべてブラウザ内です（1 枚 30 MB、合計 200 MB、50 枚まで）。外部ライブラリは使っていません（PDF と ZIP は `js/image-core.js` で作成）。
- 目標サイズ別のページは `src/site.js` の `VARIANTS` で増やします（タイトル・説明文は `TEXT.*.pages`、見出しと本文は `js/i18n.js` と `src/partials/preset-*.tpl`）。
- 「代わりに使える」比較ページ（`/alternatives/ilovepdf/`・`/alternatives/tinypng/`）は日本語のみです。`src/site.js` の `ALTERNATIVES` と `src/partials/alt-*.tpl` で作り、hreflang は付けず、サイトマップに載せ、関係するツールの本体ページ（`/image-to-pdf/`・`/compress-image/`）の「あわせて使えるページ」からリンクします（トップページからはリンクしません。文言は `src/site.js` の `related`）。相手側の条件は 2026年12月時点の情報なので、定期的に公式サイトで確認してください。
- ツール画面の「全機能無料・送信しない・回数制限なし」の表示は `src/partials/promises-*.tpl`、トップページの 1 行は `js/i18n.js` の `hero.free` です。有料プランや制限を追加する場合は、これらの表示と比較ページも直してください。「広告なし」とは書かない方針です。
- この 2 つのツールは `tool_view`・`tool_use` を送りません（同意した場合のページビューのみ）。
- 画像ツールのページだけ、CSP の `img-src` に `blob:`（選んだ画像の表示用）を追加しています。

### 日数計算（`/days/`）

| 機能 | 例 |
| --- | --- |
| 期間 | 2026/1/1 → 2026/1/31 → 差 **30日**（開始日・終了日を両方含むと **31日**） |
| あと何日 | 今日が 12/14 で目標日が 12/31 → **あと17日**（今日なら「今日です」、過ぎていれば「○日経過」） |
| 経過日数 | 基準日 12/1、今日 12/14 → **13日経過**（基準日を1日目とすると今日は14日目） |
| 営業日 | 2026/5/1〜5/31（両日を含む）→ **18営業日**（土日 10日・平日の祝日 3日を除外） |

- 日付はカレンダーから選択でき、入力すると自動で計算されます。「今日」ボタンで今日の日付を入れられます。
- 開始日が終了日より後でも、入れ替えて計算し、その旨を表示します。
- **計算方法：** 日付は年月日だけを整数（1970-01-01 からの通し日数）に変換して計算します。`Date` の時刻・タイムゾーンを経由しないため、時差・夏時間による 1 日のずれは起きません。うるう年（2/29、1900 年や 2100 年は平年）も正しく扱います。「今日」はお使いの端末の日付で、日付が変わると自動で更新されます。
- **祝日データ：** 内閣府が公表している「国民の祝日」（振替休日・国民の休日を含む）を `js/holidays-jp.js` に同梱しています（1970〜2027 年）。外部への通信はありません。データは [holiday_jp](https://github.com/holiday-jp/holiday_jp) から生成し、祝日法の規則から独立に計算した結果と全件照合しています（`tests/jp-holiday-rules.js`）。
- 収録範囲外（1969 年以前・2028 年以降）を含む期間では、**その期間の祝日は除外していない** ことを画面に表示します。祝日除外をオフにした場合も同様に表示します。
- 年末年始休暇や会社独自の休日は除外しません。

### 以前の URL からの移動

以前は 1 ページ（`/`）の中でツールと言語を切り替えていました。現在はツール・言語ごとに別のページなので、`#percent` などでツールを切り替える仕組みはありません。以前の URL で開くと、トップページ（`/`・`/en/`）で読み込む `js/legacy-redirect.js` が対応する新しいページへ移動します。

| 以前の URL | 移動先 |
| --- | --- |
| `/#percent`・`/#text-counter`・`/#days` | `/percent/`・`/text-counter/`・`/days/` |
| `/#guide-percent`・`/#guide-text`・`/#guide-days` | 各ツールのページの同じ見出し（例：`/days/#guide-days`） |
| `/?lang=en`（`#…` との組み合わせを含む） | `/en/` 以下の同じページ（例：`/?lang=en#days` → `/en/days/`） |
| `/?lang=ja` | `/` 以下の同じページ |

- `location.replace` で移動するので、履歴は増えません（「戻る」で以前の URL に戻りません）。`lang` 以外のクエリはそのまま引き継ぎます。
- 移動するページではアクセス解析を開始しません。page_view と tool_view は移動先のページで 1 回ずつだけ送ります。
- 移動は JavaScript で行います（`#…` の部分はサーバーに送られず、GitHub Pages ではサーバー側の 301 リダイレクトも設定できないため）。JavaScript が無効の場合はトップページがそのまま表示され、各ツールへのリンクから移動できます。

## 特長

- 日本語 / 英語は別のページ（`/…` と `/en/…`）。ヘッダーの「日本語 / EN」は相手の言語の同じページへの通常のリンクです。ブラウザの言語設定による自動切り替えはしません。言語を切り替えると別のページを開くため、入力中の内容は引き継がれません
- 入力チェック（未入力・数値以外・割引率 0〜100 の範囲外・変更前が 0 など）
- 小数・負の数・全角数字・「1,000」のようなカンマ区切りに対応
- Enter キーで計算、リセットボタン、結果のコピー（割合計算）
- リアルタイム集計、コピー、全消去（文字数カウント）
- スマートフォン / PC 両対応
- キーボード操作・スクリーンリーダーに配慮（ラベル、エラーの読み上げ、タブの矢印キー操作、動きを減らす設定への対応）
- **入力データを保存・送信しません**（入力した文章・数値・日付や計算結果は、Cookie・localStorage・サーバー送信のいずれにも使いません。計算・集計はブラウザ内だけで完結）
- アクセス解析（Google アナリティクス 4）は **Cookie に同意した場合だけ** 読み込みます（詳しくは下の「アクセス解析（GA4）と Cookie の同意」）
- 外部ライブラリ不要（HTML / CSS / JavaScript のみ）
- 全ページのフッターに「不具合のご連絡」（メールのリンクのみ。フォームなし）。連絡先はプライバシーポリシーと同じで、`src/partials/footer.tpl`・`privacy.html`・`privacy-en.html` に書いています

## アクセス解析（GA4）と Cookie の同意

- 測定 ID：`G-1TCVMQ1HCW`（`js/analytics.js`）
- 初めて開いたときに「同意する / 同意しない」のバナーを表示します。**同意するまで Google のタグ（gtag.js）は読み込まず、Google への通信も Cookie もありません。**
- 選択は localStorage の `smart_tools_consent` に `{ v: 1, analytics: true/false, ts: 日時 }` だけを保存します。365 日たつか、同意の内容を変えて `js/consent.js` の `VERSION` を上げると、もう一度確認します。
- フッターの「Cookie 設定」やプライバシーポリシーのページから、いつでも変更・撤回できます。撤回すると送信を止め、`_ga` / `_ga_1TCVMQ1HCW` の Cookie を削除します。
- 送信するイベント（値は `js/analytics.js` 内の固定の一覧から選ぶだけで、入力内容・計算結果は送りません）

| イベント | いつ | パラメータ |
| --- | --- | --- |
| `page_view` | 12 ページとプライバシーポリシーのそれぞれで、同意後（または同意済みで開いたとき）に 1 回。gtag の config による自動送信で、撤回後に再同意しても同じページでは再送しない。以前の URL から移動する途中のページでは送らない | GA 標準 |
| `tool_view` | ツールのページ（`/percent/` など 10 ページ）を開いたときに 1 回。トップページ（`/`・`/en/`）とプライバシーポリシーでは送らない | `tool_name`（`percent` / `text_counter` / `days` / `loan` / `qr_code`）、`site_language` |
| `tool_use` | 計算が成功したとき・文字数カウントの入力開始 / コピー / クリア・QRコードの作成と保存（同じ操作は 1 秒以内なら 1 回。日数計算は入力が落ち着いてから 1 回） | `tool_name`、`tool_mode`（`percent` / `discount` / `change` / `between` / `until` / `since` / `business` / `text` / `wifi`）、`action`（`input` / `copy` / `clear` / `download_png` / `download_svg`）、`site_language` |
| `language_change` | ヘッダーの言語のリンクを押して、もう一方の言語のページへ移動する直前に 1 回。送信は移動元のページを離れるときにまとめて行われる。移動先では、そのページの page_view・tool_view を通常どおり送る。新しいタブで開いた場合・表示中の言語のリンクでは送らない | `site_language`（切替後）、`previous_language` |

- 各ツールの画面は `smart:toolview`（`js/tools-nav.js`）/ `smart:tooluse` / `smart:langchange`（`js/lang-links.js`）を document に通知するだけで、GA4 のことは知りません。新しいツールを追加したら `js/analytics.js` の `TOOL_NAMES`（必要なら `MODES`）にも追加してください。
- 「戻る」でキャッシュから復元されたページでは、解析上の言語をそのページの言語に戻します（`js/lang-links.js`）。
- GA4 の管理画面の推奨設定：データストリームの拡張計測で「ブラウザの履歴イベントに基づくページの変更」をオフ（現在はページ内で URL を書き換えませんが、ページビューの重複を確実に防ぐため）、「フォームの操作」もオフ（フォーム名・欄の名前が送られるため）。カスタムディメンション（イベントスコープ）に `tool_name` / `tool_mode` / `action` / `site_language` / `previous_language` を登録するとレポートで使えます。

## ファイル構成

```
smart-tools/
├── index.html          … トップページ（ツール一覧・日本語）※ scripts/build-pages.js で生成
├── percent/ text-counter/ days/ loan/ qr-code/ image-to-pdf/ compress-image*/ … 各ツールのページ（日本語）※ 生成
├── en/                 … 英語のページ（/en/ と /en/percent/ など）※ 生成
├── src/partials/*.tpl  … ページの部品（ツール画面・説明・使い方ガイド・FAQ など。日本語で記述）
├── src/site.js         … ページごとのタイトル・説明文・トップページのカードの文言（日本語 / 英語）
├── scripts/build-pages.js … 12 ページと sitemap.xml を生成（依存ライブラリなし）
├── scripts/set-policy-date.js … プライバシーポリシーの改定日を公開日に合わせて確定（日英まとめて）
├── css/style.css       … デザイン
├── js/calc.js          … 計算ロジック（画面に依存しない関数。テスト対象）
├── js/i18n.js          … 日本語 / 英語の文言
├── js/app.js           … 割合計算の画面の動き
├── js/text-count.js    … 文字数カウントのロジック（画面に依存しない関数。テスト対象）
├── js/text-counter.js  … 文字数カウントの画面の動き
├── js/date-calc.js     … 日数計算のロジック（画面に依存しない関数。テスト対象）
├── js/date-counter.js  … 日数計算の画面の動き
├── js/loan-calc.js     … ローン計算のロジック（画面に依存しない関数。テスト対象）
├── js/loan.js          … ローン計算機の画面の動き
├── js/qr-content.js    … QRコードの内容・画像のロジック（画面に依存しない関数。テスト対象）
├── js/qr-code.js       … QRコード作成の画面の動き
├── js/image-core.js ほか image-*.js・compress-image.js … 画像ツール（image-core.js は画面に依存しない関数。テスト対象）
├── js/vendor/qrcode-generator.js … QRコード生成ライブラリ（MIT・同梱）
├── js/holidays-jp.js   … 日本の祝日データ（自動生成）
├── js/tools-nav.js     … ツールのページを開いたことの通知（アクセス解析の tool_view 用）
├── js/lang-links.js    … 言語のリンクで移動する直前の通知（アクセス解析の language_change 用）
├── js/legacy-redirect.js … 旧 URL（/#days・/?lang=en など）から新しいページへの移動
├── js/consent.js       … アクセス解析の Cookie 同意（バナー・同意の保存・変更）
├── js/analytics.js     … アクセス解析（GA4）。同意した場合のみ Google のタグを読み込む
├── privacy.html        … プライバシーポリシー（日本語）
├── privacy-en.html     … プライバシーポリシー（英語）
├── assets/favicon.svg  … ファビコン
├── tests/calc.test.js  … 割合計算のテスト
├── tests/text-count.test.js … 文字数カウントのテスト
├── tests/date-calc.test.js  … 日数計算・祝日データのテスト
├── tests/seo.test.js        … 12 ページの title・description・canonical・hreflang・構造化データ・sitemap の静的チェック（生成済みページが最新かも確認）
├── tests/content.test.js    … 使い方ガイド・FAQ・画面の文言が i18n.js と一致すること、計算例の数値の照合
├── tests/analytics.test.js  … アクセス解析・同意まわりの静的チェック（CSP・読み込み順・測定 ID・ページごとのスクリプト）
├── tests/loan-calc.test.js  … ローン計算のテスト（年利 0%・1 回払い・端数処理・最終回の調整）
├── tests/qr-content.test.js … QRコードの内容・画像のテスト
├── tests/policy-date.test.js … プライバシーポリシーの改定日の確認
├── tests/jp-holiday-rules.js … テスト用：祝日法の規則から祝日を算出（照合用）
├── tests/e2e/          … 実ブラウザ（Playwright）による画面操作テスト
├── package.json        … テスト用コマンドの定義（サイトの公開には不要）
├── robots.txt          … 検索エンジン向け設定（サイトマップの場所も記載）
├── sitemap.xml         … XML サイトマップ（Google Search Console に送信する）※ 生成
├── CNAME               … 独自ドメイン（tools.quanteraonline.com）の設定。削除・変更しないこと
└── .nojekyll           … GitHub Pages にファイルをそのまま公開させるための空ファイル
```

## 手元で動かす

ページ内のリンク・読み込みは `/css/style.css` のようにサイトのルートからのパスなので、ファイルを直接開くのではなく、簡易サーバーで表示してください（例：`npm run test:e2e` のテスト用サーバー、または `npx http-server` など）。

### ページを変更するとき

`index.html` や `en/` などのページは生成したファイルです。直接編集せず、`src/partials/*.tpl`（日本語の部品）・`js/i18n.js`（日本語 / 英語の文言）・`src/site.js`（タイトル・説明文）を変更してから、次を実行してください。部品の日本語と `js/i18n.js` の日本語が違う場合はエラーになります。

```bash
npm run build
```

（`npm test` は、生成済みのページが最新でないと失敗します。）

テストを実行する場合は [Node.js](https://nodejs.org/)（18 以上）をインストールして、このフォルダで次を実行します。

```bash
npm test
```

（`npm test` は `node --test tests/calc.test.js tests/text-count.test.js tests/date-calc.test.js tests/seo.test.js tests/content.test.js tests/analytics.test.js tests/loan-calc.test.js tests/qr-content.test.js tests/policy-date.test.js` と同じです。）

### 画面操作テスト（E2E）

実際のブラウザ（Chromium）で画面を操作して確認するテストです。初回のみ `npm ci` で Playwright を入れてください。`package.json` と `package-lock.json` で固定したバージョン（現在 1.66.0）が入ります。ブラウザ本体が無い場合は `npx playwright install chromium` も必要です。Playwright を更新するときは、両方のファイルを一緒に更新し、全テストが通ることを確認してください。

```bash
npm run test:e2e
```

- テスト用の簡易サーバー（`http://localhost:8765/`）を自動で起動し、`tests/e2e/` のテストを順に実行します。
  - `percent.e2e.js` / `text.e2e.js` / `days.e2e.js` … 各ツールの基本動作
  - `seo.e2e.js` … `sitemap.xml`・`robots.txt` が公開ルートに置かれ、8 ページの title・description・canonical・hreflang・OGP・構造化データが正しく、JavaScript で書き換わらないこと
  - `content.e2e.js` … 使い方ガイド・FAQ の見出し構造、JavaScript 無しでの表示、日英のページ、8 ページ × 画面幅 280〜1920px、長文入力時の速度
  - `qa.e2e.js` … 総合テスト（境界値・連続操作・ページ間の移動・JavaScript 無しでのトップページからの移動・旧 URL の移動・画面幅/ズーム/スマホ・戻る/進む・キーボード操作・XSS・Cookie 未同意のとき外部通信や Cookie・保存が無いこと・コンソールエラーが無いこと）
  - `analytics.e2e.js` … アクセス解析と Cookie 同意（同意前は Google への通信・Cookie なし、同意しない場合も同様、同意後のタグ・測定 ID・イベント・重複防止、入力値や計算結果を送らないこと、撤回・再同意、日英、プライバシーポリシー）。ページごとのページビュー・tool_view の回数、ページ移動をまたぐ language_change、トップページで tool_view を送らないこと、旧 URL からの移動で二重計測しないことも確認します。Google のタグは本物を読み込みますが、計測リクエストはテスト内で横取りするか、ブラウザの名前解決でローカルの偽サーバーに向けて受け取り（ページを離れるときの送信を含む）、Google には送信しません（偽サーバーの証明書を作るため `openssl` を使います）
- 一部だけ実行: `node tests/e2e/run.js qa.e2e.js`
- 公開中のサイト（https://tools.quanteraonline.com/）に対して実行（読み取りのみ・設定は変更しません）: `npm run test:e2e:live`
- スクリーンショットは `tests/e2e/output/` に保存されます（Git には含めません）。
- 日付は「2026年12月14日・東京」に固定して実行するので、いつ実行しても同じ結果になります。

### 既知の制限

- 割合計算は JavaScript の数値（倍精度）で計算するため、有効数字はおよそ 15 桁です。それを超える桁は丸められます。
- 表示は小数第 6 位までを基本とし、1 未満の小さな値は桁数を自動で増やして 0 にならないよう表示します（1e-15 未満は指数表記）。

---

## GitHub Pages で公開する手順（初心者向け）

> 公開済みのサイトを更新するときの流れ（作業ブランチ → Pull Request → マージで自動公開）、公開前後の確認、問題が起きたときの戻し方、GA4 の確認方法、定期的な保守は [運用手順書（docs/OPERATIONS.md）](docs/OPERATIONS.md) にまとめています。この章は最初に公開するときの説明です。

GitHub Pages を使うと、無料でこのサイトをインターネットに公開できます。
ここではコマンドを使わず、ブラウザだけで公開する方法を説明します。

### 1. GitHub アカウントを作る

1. <https://github.com> を開き、右上の **Sign up** をクリックします。
2. メールアドレス・パスワード・ユーザー名を入力して登録します。
   ユーザー名は公開 URL の一部になります（例：`https://ユーザー名.github.io/...`）。

### 2. リポジトリ（ファイルの置き場所）を作る

1. ログイン後、右上の **＋** → **New repository** をクリックします。
2. **Repository name** に `smart-tools` と入力します（好きな名前で OK。URL の一部になります）。
3. **Public**（公開）を選びます。※無料プランで GitHub Pages を使うには Public が必要です。
4. 他の項目はそのままで、**Create repository** をクリックします。

### 3. ファイルをアップロードする

1. 作成したリポジトリの画面で **uploading an existing file** というリンクをクリックします。
   （見つからない場合は **Add file** → **Upload files**）
2. この `smart-tools` フォルダの **中身** をすべて選んで、画面にドラッグ＆ドロップします。
   - `index.html` がリポジトリの一番上の階層に来るようにしてください（フォルダごと入れて `smart-tools/index.html` にならないよう注意）。
   - `css` `js` `assets` `percent` `text-counter` `days` `loan` `qr-code` `image-to-pdf` `compress-image` `compress-image-100kb` `compress-image-200kb` `compress-image-500kb` `compress-image-1mb` `compress-image-2mb` `compress-image-3mb` `alternatives` `en` のフォルダもそのままドラッグすれば中身ごとアップロードされます（ツールのページはこれらのフォルダの中にあります。`src` `scripts` `tests` はページ生成・テスト用で、公開には不要です）。
   - `.nojekyll` は「隠しファイル」なので見えない場合があります。
     Mac は Finder で `Command + Shift + .`、Windows はエクスプローラーの「表示」→「隠しファイル」で表示できます。
     アップロードできなくてもこのサイトは動作します。
3. 下の **Commit changes** をクリックします。

### 4. GitHub Pages を有効にする

1. リポジトリ画面の上部メニューから **Settings**（歯車アイコン）をクリックします。
2. 左のメニューから **Pages** をクリックします。
3. **Build and deployment** の **Source** を **Deploy from a branch** にします。
4. **Branch** で `main`、フォルダは `/ (root)` を選び、**Save** をクリックします。

### 5. 公開されたサイトを確認する

1. 1〜2 分ほど待ってから、同じ **Pages** 画面を再読み込みします。
2. 上部に **Your site is live at https://ユーザー名.github.io/smart-tools/** と表示されたら公開完了です。
3. URL をクリックしてサイトが表示されれば成功です 🎉

### 6. 内容を更新するとき

ファイルを修正したら、手順 3 と同じように **Add file** → **Upload files** で上書きアップロードし、**Commit changes** します。数分後にサイトへ反映されます。
（反映されないときはブラウザのキャッシュが原因のことがあります。`Ctrl + Shift + R`／Mac は `Command + Shift + R` で再読み込みしてください。）

### （上級者向け）git コマンドで公開する場合

```bash
cd smart-tools
git init
git add .
git commit -m "Initial release of SMART TOOLS"
git branch -M main
git remote add origin https://github.com/ユーザー名/smart-tools.git
git push -u origin main
```

その後、手順 4 の GitHub Pages 設定を行います。

### 公開後にやるとよいこと（任意・SEO）

各ページの canonical・hreflang・og:url と `sitemap.xml` は、`src/site.js` の `ORIGIN`（現在は `https://tools.quanteraonline.com`）をもとに `npm run build` で生成しています。公開する URL を変える場合は `ORIGIN` と `robots.txt` のサイトマップの場所を変更して、`npm run build` を実行してください（ページを直接編集しない）。

さらに [Google Search Console](https://search.google.com/search-console) にサイトを登録すると、検索結果に表示されやすくなります。

---

## 使い方ガイド・FAQ（SEO コンテンツ）

- 各ツールのページの下にある「使い方・計算例・よくある質問」は、`src/partials/guide-*.tpl`（日本語の部品）と `js/i18n.js` の `guide.*`（日本語・英語）に同じ文章があります。文章を直すときは両方を同じ内容にして `npm run build` を実行してください。日本語・英語のページには生成時に文章が入るので、JavaScript 無しでも表示されます（部品と `js/i18n.js` の日本語が違うと生成がエラーになり、`tests/content.test.js` も一致を確認します）。
- 計算例や FAQ に書いた数値は、`tests/content.test.js` が実際の計算ロジックで再計算して照合します。仕様を変えたら文章も更新してください。
- FAQ は開閉式（`<details>`）にせず、常に表示しています。閉じた `<details>` があると、長文を入力したときの全選択・削除が極端に遅くなることを確認したためです。

## Cloudflare Pages への移行の準備

公開先を Cloudflare Pages に移すためのファイルです。切り替えるまで、公開は GitHub Pages（`main` をそのまま配信）のままです。

- Build command は `node scripts/make-dist.js`、Build output directory は `dist`、環境変数 `SKIP_DEPENDENCY_INSTALL=1`。`dist/` には公開するファイルだけが入ります（新しい公開フォルダは `src/site.js` から自動で含まれます。それ以外の公開ファイルを増やすときは `scripts/make-dist.js` に足してください）。
- `_headers` は仮の URL（`*.pages.dev`）を検索結果に載せないための設定です。現在の仮の URL は `smart-tools-ebw.pages.dev` です。プロジェクトを作り直して URL が変わったら直してください。
- `404.html` は存在しない URL の表示です（GitHub Pages でも使われます）。
- プライバシーポリシーの URL は `/privacy`・`/privacy-en` です（以前の `.html` 付きの URL でも開けます）。

## サイトマップと Google Search Console

- SNS 共有用の画像は `assets/og-ja.png`・`og-en.png`（`node scripts/make-og-images.js` で作り直せます）。構造化データの FAQPage は、各ツールのページの「よくある質問」から自動で作ります。
- `sitemap.xml` は `npm run build` で生成します（直接編集しない）。登録しているのは 32 ページです：日本語・英語の 28 ページ（トップ、7 つのツール、画像圧縮の目標サイズ別 6 ページと、それぞれの `/en/` 版。もう一方の言語のページを `xhtml:link` で記載）、日本語のみの比較 2 ページと、プライバシーポリシー `privacy.html`・`privacy-en.html`。以前の URL（`/#days`・`/?lang=en` など）は登録しません。
- `lastmod`（最終更新日）は、ページのタイトル・説明文・本文（`<main>`）が変わったときだけ、`npm run build` した日（日本時間）に変わります。記録は `src/lastmod.json` です（手で直さない）。`privacy.html` などを直接編集したあとも `npm run build` を実行してください。
- Search Console では「サイトマップ」に `https://tools.quanteraonline.com/sitemap.xml` を送信します。

## 新しいツールを追加するには（開発者向け）

- 計算処理は `js/calc.js` に「入力 → 結果」の関数として追加し、`tests/` にテストを追加します。
- 画面の文言は `js/i18n.js` の `ja` と `en` の両方に同じキーで追加し、`src/partials/*.tpl` 側で `data-i18n="キー"`（タグを含む場合は `data-i18n-html`、aria-label は `data-i18n-aria`、placeholder は `data-i18n-placeholder`）を指定します。英語のページの文言は `npm run build` のときに入ります。
- 割合計算に計算の種類を足す場合は、`src/partials/tool-percent.tpl` に `<form data-calc="種類">` を追加し、`js/app.js` の `CALCS` に定義を追加すると、バリデーション・Enter キー・リセット・結果表示が共通の仕組みで動きます。
- 新しいツールを追加する場合は、`src/site.js` の `TOOLS` と各言語のページのタイトル・説明文（`TEXT.ja/en.pages`）、`src/partials/` にツール画面・説明・ガイドの部品を追加し、`scripts/build-pages.js` の `SCRIPTS` でそのページに読み込むスクリプトを指定して `npm run build` を実行します。あわせて `js/tools-nav.js` の `TOOLS` と `js/analytics.js` の `TOOL_NAMES` にも追加し、`tests/` のページ一覧も更新してください。言語はページごとに決まっているので（`<html lang>`）、文言を JS で設定する場合は `document.documentElement.lang` の言語を使ってください。

## 祝日データの更新（毎年 2 月ごろ）

翌年の春分の日・秋分の日は、毎年 2 月ごろに官報で公表されます。公表後に次の手順で `js/holidays-jp.js` を更新してください。

1. 内閣府「[国民の祝日について](https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html)」で新しい年の祝日を確認する。
2. `js/holidays-jp.js` の `to` を新しい年の 12 月 31 日にし、`years` に新しい年の行を追加する（形式は `'MMDD:名前番号'` をスペース区切り）。
3. 祝日法の改正（祝日の新設・移動）があった場合は、`tests/jp-holiday-rules.js` も同じように修正する。
4. `tests/date-calc.test.js` の収録範囲（`HOLIDAYS.to` の確認と、照合する年の上限）と、この README の「1970〜2027 年」「2028 年以降」を新しい年に直す。
5. 日数計算のページの「月別営業日数」の表の年を変える場合は、`scripts/build-pages.js` の `TABLE_YEAR` と `js/i18n.js` の `guide.days.8` を直して `npm run build` する。
6. `npm test` を実行し、同梱データと規則の照合テストを含めて合格することを確認する。
7. 作業用ブランチで Pull Request を作り、確認してからマージする。

### 2028 年分を追加するとき

- 2028 年の祝日は、2027 年 2 月ごろの公表後に追加します。**公式発表の前に、推測で追加しないでください。**
- 追加する行は `2028: '0101:0 ...'` の形です。番号は同じファイルの `names` の順番（0 始まり）です。
- 画面の「収録範囲外」の表示は `to` の値から自動で決まります。

## ライセンス

© 2026 SMART TOOLS
