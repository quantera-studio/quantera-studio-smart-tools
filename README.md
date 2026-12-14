# SMART TOOLS

> 毎日の小さな作業をもっと簡単にする、無料オンライン便利ツール集
> *Free online tools that make everyday tasks a little easier.*

現在、次の 2 つのツールを搭載しています。画面上部のボタンで切り替えられます。

### 割合計算ツール（`#percent`）

| 機能 | 例 |
| --- | --- |
| ① 割合計算 | 1000 の 20% → **200** |
| ② 割引計算 | 5000 の 30% 引き → **3,500**（割引額 1,500） |
| ③ 増減率計算 | 800 → 1000 → **+25%** ／ 1000 → 800 → **−20%** |

### 文字数カウント（`#text-counter`）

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

URL の末尾に `#text-counter` を付けると、最初から文字数カウントを開けます（例：`…/smart-tools/?lang=en#text-counter`）。

## 特長

- 日本語 / 英語の切り替え（ブラウザの言語で自動判定、`?lang=en` で英語を直接表示）
- 入力チェック（未入力・数値以外・割引率 0〜100 の範囲外・変更前が 0 など）
- 小数・負の数・全角数字・「1,000」のようなカンマ区切りに対応
- Enter キーで計算、リセットボタン、結果のコピー（割合計算）
- リアルタイム集計、コピー、全消去（文字数カウント）
- スマートフォン / PC 両対応
- キーボード操作・スクリーンリーダーに配慮（ラベル、エラーの読み上げ、タブの矢印キー操作、動きを減らす設定への対応）
- **入力データを保存しません**（Cookie・localStorage・サーバー送信なし。計算・集計はブラウザ内だけで完結）
- 外部ライブラリ不要（HTML / CSS / JavaScript のみ）

## ファイル構成

```
smart-tools/
├── index.html          … ページ本体（SEO 用 meta / 構造化データを含む）
├── css/style.css       … デザイン
├── js/calc.js          … 計算ロジック（画面に依存しない関数。テスト対象）
├── js/i18n.js          … 日本語 / 英語の文言
├── js/app.js           … 割合計算の画面の動き・言語切替
├── js/text-count.js    … 文字数カウントのロジック（画面に依存しない関数。テスト対象）
├── js/text-counter.js  … 文字数カウントの画面の動き
├── js/tools-nav.js     … ツールの切り替え
├── assets/favicon.svg  … ファビコン
├── tests/calc.test.js  … 割合計算のテスト
├── tests/text-count.test.js … 文字数カウントのテスト
├── robots.txt          … 検索エンジン向け設定
└── .nojekyll           … GitHub Pages にファイルをそのまま公開させるための空ファイル
```

## 手元で動かす

`index.html` をダブルクリックしてブラウザで開くだけで動きます。

テストを実行する場合は [Node.js](https://nodejs.org/)（18 以上）をインストールして、このフォルダで次を実行します。

```bash
node --test tests/calc.test.js tests/text-count.test.js
```

---

## GitHub Pages で公開する手順（初心者向け）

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
   - `css` `js` `assets` `tests` のフォルダもそのままドラッグすれば中身ごとアップロードされます。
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

公開 URL が決まったら、`index.html` の `<head>` 内に次の行を追加すると検索エンジンに正しい URL が伝わります（`ユーザー名` は自分のものに置き換え）。

```html
<link rel="canonical" href="https://ユーザー名.github.io/smart-tools/">
<meta property="og:url" content="https://ユーザー名.github.io/smart-tools/">
```

さらに [Google Search Console](https://search.google.com/search-console) にサイトを登録すると、検索結果に表示されやすくなります。

---

## 新しいツールを追加するには（開発者向け）

- 計算処理は `js/calc.js` に「入力 → 結果」の関数として追加し、`tests/` にテストを追加します。
- 画面の文言は `js/i18n.js` の `ja` と `en` の両方に同じキーで追加し、HTML 側で `data-i18n="キー"` を指定します。
- 割合計算に計算の種類を足す場合は、`<form data-calc="種類">` を追加し、`js/app.js` の `CALCS` に定義を追加すると、バリデーション・Enter キー・リセット・結果表示が共通の仕組みで動きます。
- 新しいツールを追加する場合は、`index.html` に `data-tool-panel="ID"` のセクションと `data-tool-link="ID"` の切り替えボタンを追加し、`js/tools-nav.js` の `TOOLS` に 1 行追加します。言語が切り替わると `smart:langchange` イベントが発生するので、文言を JS で設定する場合はこれを受け取って更新してください。

## ライセンス

© 2026 SMART TOOLS
