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
  { id: 'qr-code', slug: 'qr-code/', icon: 'QR', iconClass: 'tool-link-icon--qr', nav: 'nav.qr', desc: 'qr.desc' },
  { id: 'image-to-pdf', slug: 'image-to-pdf/', icon: 'PDF', iconClass: 'tool-link-icon--pdf', nav: 'nav.pdf', desc: 'pdf.desc' },
  { id: 'compress-image', slug: 'compress-image/', icon: 'KB', iconClass: 'tool-link-icon--compress', nav: 'nav.compress', desc: 'cmp.desc' }
];

/**
 * 同じツールを初期値だけ変えて表示するページ（目標サイズ別の画像圧縮）。
 * ツールの一覧・切り替えには出さず、ツール画面の中のリンクとサイトマップから移動します。
 */
const VARIANTS = [['100kb', '100'], ['200kb', '200'], ['500kb', '500'], ['1mb', '1000'], ['2mb', '2000'], ['3mb', '3000']]
  .map(([size, kb]) => ({ id: 'compress-image-' + size, base: 'compress-image', slug: 'compress-image-' + size + '/', preset: kb }));

/**
 * 「代わりに使える」比較ページ（日本語のみ。英語版は作らないので hreflang も付けない）。
 * トップページやツール切り替えからはリンクせず、サイトマップに載せます。表と FAQ は src/partials/alt-*.tpl。
 */
const ALTERNATIVES = [
  { id: 'alternatives-ilovepdf', base: 'image-to-pdf', slug: 'alternatives/ilovepdf/', partial: 'alt-ilovepdf', crumb: 'iLovePDFの代わりに', heading: 'iLovePDFの代わりに使える、全機能無料の画像→PDF変換' },
  { id: 'alternatives-tinypng', base: 'compress-image', slug: 'alternatives/tinypng/', partial: 'alt-tinypng', crumb: 'TinyPNGの代わりに', heading: 'TinyPNGの代わりに使える、全機能無料の画像圧縮' }
];

/** 言語ごとの URL の先頭（日本語はルート、英語は /en/） */
const LANG_BASE = { ja: '/', en: '/en/' };

const TEXT = {
  ja: {
    langName: '日本語',
    // 関係の深いツールへの案内（{…} はリンク先のページ ID とリンクの文字）
    related: {
      heading: 'あわせて使えるページ',
      'compress-image': [
        '複数の画像を 1 つのファイルで提出したいときは、{image-to-pdf|画像→PDF変換}でまとめられます。',
        '料金や扱える枚数の違いは、{alternatives-tinypng|TinyPNG と比べた表}で確認できます。'
      ],
      'image-to-pdf': [
        'PDF を小さくしたいときは、JPG の写真を先に{compress-image|画像圧縮}で軽くしてから、PDF にしてください。',
        'ファイルの扱いの違いは、{alternatives-ilovepdf|iLovePDF と比べた表}で確認できます。'
      ]
    },
    ogLocale: 'ja_JP',
    ogImageAlt: 'SMART TOOLS：無料で使えるオンラインツール集',
    privacyHref: '/privacy',
    homeName: 'ホーム',
    toolsHeading: 'ツールを選ぶ',
    cardCta: '使ってみる',
    noscriptHub: 'ツールの計算には JavaScript を使います。JavaScript が無効でも、上の一覧から各ツールのページへ移動できます。',
    noscriptTool: 'このツールを使うには JavaScript を有効にしてください。',
    pages: {
      hub: {
        title: '無料オンラインツール｜画像圧縮・PDF変換・計算・文字数・QRコード',
        description: '画像圧縮、画像のPDF変換、パーセント計算、文字数カウント、日付計算、ローン計算、QRコード作成が無料で使えるオンラインツール集です。登録不要で、入力した内容や画像はブラウザ内だけで処理します。'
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
      },
      'image-to-pdf': {
        title: '画像→PDF変換（JPG・PNG・WebP対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を、並べ替えて1つのPDFにまとめられる無料ツールです。A4・レター・画像サイズ、向きと余白を選べます。登録不要で、画像はブラウザ内だけで処理し、サーバーには送信されません。'
      },
      'compress-image': {
        title: '画像圧縮（JPG・PNG・WebP）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を、画質や目標サイズを指定して軽くできる無料の画像圧縮ツールです。圧縮前後を比べて、ZIPでまとめて保存できます。登録不要で、画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-100kb': {
        title: '画像を100KB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を100KB以下に自動で圧縮できる無料ツールです。圧縮前後の見た目を比べて、1枚ずつまたはZIPでまとめて保存できます。登録不要で、画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-200kb': {
        title: '画像を200KB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を200KB以下に自動で圧縮できる無料ツールです。圧縮前後の見た目を比べて、1枚ずつまたはZIPでまとめて保存できます。登録不要で、画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-500kb': {
        title: '画像を500KB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を500KB以下に自動で圧縮できる無料ツールです。圧縮前後の見た目を比べて、1枚ずつまたはZIPでまとめて保存できます。登録不要で、画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-1mb': {
        title: '画像を1MB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を1MB以下に圧縮する無料ツールです。申し込みや本人確認の書類をアップロードするときなど、ファイルサイズに上限がある場面で使えます。画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-2mb': {
        title: '画像を2MB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を2MB以下に圧縮する無料ツールです。応募フォームに写真を添付するときや、書類の画像を提出するときに使えます。圧縮前後を比べられ、画像はブラウザ内だけで処理し、送信されません。'
      },
      'compress-image-3mb': {
        title: '画像を3MB以下に圧縮（JPG・PNG対応）｜SMART TOOLS',
        description: 'JPG・PNG・WebPの画像を3MB以下に圧縮する無料ツールです。スマートフォンで撮った大きな写真を、メールに添付したりフォームから送ったりするときに使えます。画像はブラウザ内だけで処理し、送信されません。'
      },
      'alternatives-ilovepdf': {
        title: 'iLovePDFの代わりに使える、全機能無料の画像→PDF変換｜SMART TOOLS',
        description: 'iLovePDFの代わりに使える、全機能無料の画像→PDF変換です。JPG・PNG・WebPをブラウザ内で1つのPDFにまとめ、画像はサーバーに送りません。登録不要・1日の回数制限なしで、このページですぐに使えます。'
      },
      'alternatives-tinypng': {
        title: 'TinyPNGの代わりに使える、全機能無料の画像圧縮｜SMART TOOLS',
        description: 'TinyPNGの代わりに使える、全機能無料の画像圧縮です。JPG・PNG・WebPをブラウザ内で圧縮し、画像はサーバーに送りません。登録不要・1日の回数制限なしで、1枚30MB・50枚まで、このページですぐに使えます。'
      }
    }
  },
  en: {
    langName: 'EN',
    related: {
      heading: 'Related tools',
      'compress-image': ['Need to send several images as one file? Combine them with {image-to-pdf|Image to PDF}.'],
      'image-to-pdf': ['To get a smaller PDF, shrink your JPG photos with the {compress-image|image compressor} first.']
    },
    ogLocale: 'en_US',
    ogImageAlt: 'SMART TOOLS: free online tools',
    privacyHref: '/privacy-en',
    homeName: 'Home',
    toolsHeading: 'Choose a tool',
    cardCta: 'Open',
    noscriptHub: 'The tools use JavaScript for calculations. Even with JavaScript turned off, you can open each tool’s page from the list above.',
    noscriptTool: 'Please enable JavaScript to use this tool.',
    pages: {
      hub: {
        title: 'Free Online Tools: Image Compressor, Image to PDF & Calculators',
        description: 'Free online tools: image compressor, image to PDF, calculators, character counter and QR code generator. No sign-up; your files stay in your browser.'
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
      },
      'image-to-pdf': {
        title: 'Image to PDF Converter (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free image to PDF converter for JPG, PNG and WebP. Reorder pages, pick A4, Letter or image size, and set margins. Images never leave your browser.'
      },
      'compress-image': {
        title: 'Image Compressor (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free image compressor for JPG, PNG and WebP. Set quality or a target size, compare before and after, and save as ZIP. Images never leave your browser.'
      },
      'compress-image-100kb': {
        title: 'Compress Image to 100KB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to compress JPG, PNG and WebP images to 100 KB or less. Compare before and after, save one or all as ZIP. Images never leave your browser.'
      },
      'compress-image-200kb': {
        title: 'Compress Image to 200KB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to compress JPG, PNG and WebP images to 200 KB or less. Compare before and after, save one or all as ZIP. Images never leave your browser.'
      },
      'compress-image-500kb': {
        title: 'Compress Image to 500KB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to compress JPG, PNG and WebP images to 500 KB or less. Compare before and after, save one or all as ZIP. Images never leave your browser.'
      },
      'compress-image-1mb': {
        title: 'Compress Image to 1MB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to compress JPG, PNG and WebP images to 1 MB or less, for uploading application or ID documents. Images never leave your browser.'
      },
      'compress-image-2mb': {
        title: 'Compress Image to 2MB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to compress images to 2 MB or less, for adding photos to application forms or submitting document images. Nothing leaves your browser.'
      },
      'compress-image-3mb': {
        title: 'Compress Image to 3MB (JPG, PNG, WebP) | SMART TOOLS',
        description: 'Free tool to shrink large phone photos to 3 MB or less, for email attachments and online forms. Compression happens entirely in your browser.'
      }
    }
  }
};

module.exports = { ORIGIN, TOOLS, VARIANTS, ALTERNATIVES, LANG_BASE, TEXT };
