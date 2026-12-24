/**
 * SMART TOOLS - ページごとの設定（scripts/build-pages.js が読み込む・ビルド専用）
 *
 * - SEO 用のタイトル・説明文・パンくず・トップページのカード文言を日本語・英語で持ちます。
 * - タイトル・説明文にはブランド名「QUANTERA」を入れません（tests/seo.test.js で確認）。
 * - ツール画面そのものの文言は js/i18n.js（実行時にも使う辞書）にあります。
 */
'use strict';

const ORIGIN = 'https://tools.quanteraonline.com';

/** ツールの一覧（並び順 = トップページのカード・ツール切り替えの順） */
const TOOLS = [
  { id: 'percent', slug: 'percent/', icon: '%', iconClass: '', nav: 'nav.percent', desc: 'tool.desc' },
  { id: 'text-counter', slug: 'text-counter/', icon: 'Aa', iconClass: 'tool-link-icon--text', nav: 'nav.text', desc: 'text.desc' },
  { id: 'days', slug: 'days/', icon: '31', iconClass: 'tool-link-icon--days', nav: 'nav.days', desc: 'days.desc' },
  { id: 'loan', slug: 'loan/', icon: { ja: '¥', en: '$' }, iconClass: '', nav: 'nav.loan', desc: 'loan.desc' },
  { id: 'qr-code', slug: 'qr-code/', icon: 'QR', iconClass: 'tool-link-icon--qr', nav: 'nav.qr', desc: 'qr.desc' }
];

/** 言語ごとの URL の先頭（日本語はルート、英語は /en/） */
const LANG_BASE = { ja: '/', en: '/en/' };

const TEXT = {
  ja: {
    langName: '日本語',
    ogLocale: 'ja_JP',
    privacyHref: '/privacy.html',
    homeName: 'ホーム',
    toolsHeading: 'ツールを選ぶ',
    cardCta: '使ってみる',
    noscriptHub: 'ツールの計算には JavaScript を使います。JavaScript が無効でも、上の一覧から各ツールのページへ移動できます。',
    noscriptTool: 'このツールを使うには JavaScript を有効にしてください。',
    pages: {
      hub: {
        title: '無料オンラインツール｜パーセント・文字数・日付・ローン計算・QRコード',
        description: 'パーセント計算、文字数カウント、日付計算（日数・営業日）、ローン計算（返済予定表つき）、QRコード作成が無料で使えるオンラインツール集です。登録不要で、入力した内容はブラウザ内だけで処理します。'
      },
      percent: {
        title: 'パーセント計算（割合・割引・増減率）｜SMART TOOLS',
        description: '「○○の何%」の割合、割引後の価格、増減率（何%増えた・減った）を計算できる無料のパーセント計算ツールです。小数・マイナス・全角数字・カンマ区切りにも対応。登録不要で、入力した数値は保存・送信されません。'
      },
      'text-counter': {
        title: '文字数カウント（空白・改行あり／なし、単語数）｜SMART TOOLS',
        description: '文章の文字数（空白・改行を含む／除く）、単語数、改行数をリアルタイムで数える無料の文字数カウントツールです。絵文字も見た目どおり1文字として数えます。登録不要で、入力した文章は保存・送信されません。'
      },
      days: {
        title: '日付計算・日数計算（期間・あと何日・営業日）｜SMART TOOLS',
        description: '2つの日付の間の日数、指定日まであと何日、経過日数、土日祝を除いた営業日数を計算できる無料の日付計算ツールです。うるう年や日本の祝日（振替休日を含む）にも対応。登録不要で、入力した日付は保存・送信されません。'
      },
      loan: {
        title: 'ローン計算（毎月返済額・利息・返済予定表）｜SMART TOOLS',
        description: '借入金額・年利・返済期間から、毎月の返済額、返済総額、利息総額と返済予定表を計算できる無料のローン計算ツールです。元利均等返済に対応し、計算式と端数処理も表示します。登録不要で、入力した金額は保存・送信されません。'
      },
      'qr-code': {
        title: 'QRコード作成（URL・テキスト・Wi-Fi）｜SMART TOOLS',
        description: 'URL・テキスト・Wi-Fiの接続情報から、QRコードを無料で作成できるツールです。色とサイズを変えて、PNG・SVG形式で保存できます。有効期限はありません。登録不要で、入力した内容やパスワードは保存・送信されません。'
      }
    }
  },
  en: {
    langName: 'EN',
    ogLocale: 'en_US',
    privacyHref: '/privacy-en.html',
    homeName: 'Home',
    toolsHeading: 'Choose a tool',
    cardCta: 'Open',
    noscriptHub: 'The tools use JavaScript for calculations. Even with JavaScript turned off, you can open each tool’s page from the list above.',
    noscriptTool: 'Please enable JavaScript to use this tool.',
    pages: {
      hub: {
        title: 'Free Online Calculators, Counters & QR Code Generator',
        description: 'Free online tools: percentage, date and loan calculators, a character and word counter, and a QR code generator. No sign-up; your input stays in your browser.'
      },
      percent: {
        title: 'Percentage Calculator (Discount & Percent Change) | SMART TOOLS',
        description: 'Free percentage calculator for X% of a number, prices after a discount and percent change. Works with decimals and negatives. Nothing you enter is stored.'
      },
      'text-counter': {
        title: 'Character & Word Counter | SMART TOOLS',
        description: 'Free real-time counter for characters (with and without spaces), words and line breaks. Emoji count as one character. Your text is never stored or sent.'
      },
      days: {
        title: 'Date Calculator & Business Day Counter | SMART TOOLS',
        description: 'Free date calculator: days between dates, days until or since a date, and business days excluding weekends and Japanese holidays. Nothing you enter is stored.'
      },
      loan: {
        title: 'Loan Calculator with Amortization Schedule | SMART TOOLS',
        description: 'Free loan calculator: monthly payment, total interest and a full amortization schedule for fixed-rate loans. Formula included. Nothing you enter is stored.'
      },
      'qr-code': {
        title: 'QR Code Generator (URL, Text & Wi-Fi) | SMART TOOLS',
        description: 'Free QR code generator for URLs, text and Wi-Fi. Change colors and size, then save as PNG or SVG. Codes never expire, and nothing you enter is stored or sent.'
      }
    }
  }
};

module.exports = { ORIGIN, TOOLS, LANG_BASE, TEXT };
