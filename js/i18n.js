/**
 * SMART TOOLS - 翻訳データ（日本語 / 英語）
 * HTML の data-i18n="キー" を持つ要素のテキストがここの文言に置き換わります。
 * 新しい文言を追加するときは ja と en の両方に同じキーで追加してください。
 */
(function (root) {
  'use strict';

  root.SmartI18n = {
    ja: {
      'meta.title': '割合計算ツール｜SMART TOOLS - 無料オンライン便利ツール',
      'meta.description': '割合・割引・増減率をすぐに計算できる無料オンラインツール。登録不要、入力データは保存されません。スマートフォンにも対応。',

      'meta.title.text': '文字数カウント｜SMART TOOLS - 無料オンライン便利ツール',
      'meta.description.text': '文章の文字数（空白・改行あり/なし）、単語数、改行数をリアルタイムで数える無料ツール。絵文字にも対応。入力した文章は保存・送信されません。',

      'skip': 'メインコンテンツへ移動',
      'nav.lang': '言語',
      'hero.eyebrow': '無料オンライン便利ツール集',
      'hero.title': '毎日の小さな作業を、<br class="br-sp">もっと簡単に。',
      'hero.lead': 'インストール不要・登録不要。ブラウザだけで使えるシンプルなツールを集めました。',

      'nav.tools': 'ツール',
      'nav.percent': '割合計算',
      'nav.text': '文字数カウント',

      'text.title': '文字数カウント',
      'text.desc': '文章を入力・貼り付けると、文字数や単語数をリアルタイムで数えます。',
      'text.chars': '文字数<span class="stat-note">（空白・改行を含む）</span>',
      'text.charsNoSpace': '文字数<span class="stat-note">（空白・改行を除く）</span>',
      'text.words': '単語数',
      'text.newlines': '改行数',
      'text.label': 'テキスト',
      'text.placeholder': 'ここに文章を入力または貼り付けてください',
      'text.hint': '入力した文章はこのブラウザ内だけで集計され、保存・送信されません。',
      'text.copy': 'テキストをコピー',
      'text.clear': '全消去',
      'text.copied': 'テキストをコピーしました',
      'text.copyFailed': 'コピーできませんでした。テキストを選択して手動でコピーしてください。',
      'text.cleared': '入力内容を消去しました',

      'about.text.chars': '<strong>文字数：</strong>絵文字（👨‍👩‍👧‍👦 🇯🇵 など）も見た目どおり 1 文字として数えます。',
      'about.text.space': '<strong>空白を除く：</strong>半角・全角スペース、タブ、改行を除いた文字数です。',
      'about.text.words': '<strong>単語数：</strong>英語は空白・記号区切り、日本語は「今日 / は / 良い / 天気」のように語単位で数えます。',
      'about.text.note': '日本語の単語数はブラウザの辞書による目安で、ブラウザによって多少異なる場合があります。',

      'tool.title': '割合計算ツール',
      'tool.desc': '割合・割引・増減率の3つの計算ができます。',
      'tabs.label': '計算の種類',
      'tab.percent': '割合',
      'tab.discount': '割引',
      'tab.change': '増減率',

      'percent.heading': '割合計算',
      'percent.help': '「Aの B% はいくつ？」を計算します。',
      'percent.value': '数値',
      'percent.rate': '割合',
      'percent.result': '計算結果',

      'discount.heading': '割引計算',
      'discount.help': '元の価格から割引後の価格を計算します。',
      'discount.price': '元の価格',
      'discount.rate': '割引率',
      'discount.result': '割引後の価格',
      'discount.saved': '割引額',

      'change.heading': '増減率計算',
      'change.help': '変更前から変更後へ、何%増えた（減った）かを計算します。',
      'change.before': '変更前',
      'change.after': '変更後',
      'change.result': '増減率',
      'change.diff': '差分',
      'change.up': '増加',
      'change.down': '減少',
      'change.flat': '変化なし',

      'btn.calc': '計算する',
      'btn.reset': 'リセット',
      'btn.copy': '結果をコピー',
      'copied': 'コピーしました',
      'hint.enter': 'Enter キーでも計算できます',
      'result.placeholder': '値を入力して「計算する」を押してください',

      'err.empty': '値を入力してください。',
      'err.invalid': '数値を入力してください（例：1000、12.5）。',
      'err.tooLarge': '数値が大きすぎます（絶対値 1,000兆 以下）。',
      'err.negativePrice': '価格は 0 以上で入力してください。',
      'err.rateRange': '割引率は 0〜100 の範囲で入力してください。',
      'err.zeroBase': '変更前が 0 の場合、増減率は計算できません。',

      'privacy.title': '入力データは保存されません',
      'privacy.body': '計算・集計はすべてお使いのブラウザ内で行われます。入力した数値や文章をサーバーへ送信したり、端末に保存したりすることはありません。',

      'about.title': '使い方',
      'about.percent': '<strong>割合：</strong>1000 の 20% → 200',
      'about.discount': '<strong>割引：</strong>5000 円の 30% 引き → 3500 円',
      'about.change': '<strong>増減率：</strong>800 → 1000 は +25%、1000 → 800 は −20%',
      'about.note': '小数（例：12.5）や負の数（割合・増減率）にも対応しています。全角数字や「1,000」のようなカンマ区切りも入力できます。',

      'footer.tagline': '毎日の小さな作業をもっと簡単にする',
      'footer.copy': '© 2026 SMART TOOLS'
    },

    en: {
      'meta.title': 'Percentage Calculator | SMART TOOLS - Free Online Tools',
      'meta.description': 'Free online calculator for percentages, discounts and percent change. No sign-up, and your input is never stored. Works on mobile.',

      'meta.title.text': 'Character Counter | SMART TOOLS - Free Online Tools',
      'meta.description.text': 'Free real-time counter for characters (with and without spaces), words and line breaks. Emoji-aware. Your text is never stored or sent anywhere.',

      'skip': 'Skip to main content',
      'nav.lang': 'Language',
      'hero.eyebrow': 'Free online everyday tools',
      'hero.title': 'Make everyday tasks<br class="br-sp"> a little easier.',
      'hero.lead': 'No install, no sign-up. Simple tools that run right in your browser.',

      'nav.tools': 'Tools',
      'nav.percent': 'Percentage',
      'nav.text': 'Character Counter',

      'text.title': 'Character Counter',
      'text.desc': 'Type or paste text to count characters and words in real time.',
      'text.chars': 'Characters <span class="stat-note">(with spaces)</span>',
      'text.charsNoSpace': 'Characters <span class="stat-note">(no spaces)</span>',
      'text.words': 'Words',
      'text.newlines': 'Line breaks',
      'text.label': 'Text',
      'text.placeholder': 'Type or paste your text here',
      'text.hint': 'Your text is counted only in this browser and is never stored or sent.',
      'text.copy': 'Copy text',
      'text.clear': 'Clear all',
      'text.copied': 'Text copied',
      'text.copyFailed': 'Could not copy. Please select the text and copy it manually.',
      'text.cleared': 'Text cleared',

      'about.text.chars': '<strong>Characters:</strong> Emoji (👨‍👩‍👧‍👦, 🇯🇵, etc.) count as 1 character, just as they appear.',
      'about.text.space': '<strong>No spaces:</strong> Excludes spaces (incl. full-width), tabs and line breaks.',
      'about.text.words': '<strong>Words:</strong> Split by spaces and punctuation; Japanese is split into words such as “今日 / は / 良い / 天気”.',
      'about.text.note': 'Word counts for Japanese are estimates based on the browser’s dictionary and may vary slightly between browsers.',

      'tool.title': 'Percentage Calculator',
      'tool.desc': 'Calculate percentages, discounts and percent change.',
      'tabs.label': 'Calculation type',
      'tab.percent': 'Percent',
      'tab.discount': 'Discount',
      'tab.change': 'Change',

      'percent.heading': 'Percentage',
      'percent.help': 'Find what B% of A is.',
      'percent.value': 'Number',
      'percent.rate': 'Percentage',
      'percent.result': 'Result',

      'discount.heading': 'Discount',
      'discount.help': 'Find the price after a discount.',
      'discount.price': 'Original price',
      'discount.rate': 'Discount',
      'discount.result': 'Discounted price',
      'discount.saved': 'You save',

      'change.heading': 'Percent change',
      'change.help': 'Find how much a value increased or decreased.',
      'change.before': 'Before',
      'change.after': 'After',
      'change.result': 'Percent change',
      'change.diff': 'Difference',
      'change.up': 'Increase',
      'change.down': 'Decrease',
      'change.flat': 'No change',

      'btn.calc': 'Calculate',
      'btn.reset': 'Reset',
      'btn.copy': 'Copy result',
      'copied': 'Copied',
      'hint.enter': 'You can also press Enter to calculate',
      'result.placeholder': 'Enter values and press “Calculate”',

      'err.empty': 'Please enter a value.',
      'err.invalid': 'Please enter a number (e.g. 1000, 12.5).',
      'err.tooLarge': 'The number is too large (max absolute value: 1 quadrillion).',
      'err.negativePrice': 'Price must be 0 or more.',
      'err.rateRange': 'Discount must be between 0 and 100.',
      'err.zeroBase': 'Percent change cannot be calculated when “Before” is 0.',

      'privacy.title': 'Your input is never stored',
      'privacy.body': 'All calculations and counts run entirely in your browser. Nothing you enter is sent to a server or saved on your device.',

      'about.title': 'How to use',
      'about.percent': '<strong>Percent:</strong> 20% of 1000 → 200',
      'about.discount': '<strong>Discount:</strong> 5000 with 30% off → 3500',
      'about.change': '<strong>Change:</strong> 800 → 1000 is +25%, 1000 → 800 is −20%',
      'about.note': 'Decimals (e.g. 12.5) and negative numbers (for percent and change) are supported. Thousands separators like “1,000” are accepted too.',

      'footer.tagline': 'Making everyday tasks a little easier',
      'footer.copy': '© 2026 SMART TOOLS'
    }
  };
})(typeof self !== 'undefined' ? self : this);
