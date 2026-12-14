/**
 * SMART TOOLS - 文字数カウントのロジック（DOM に依存しない純粋関数）
 *
 * ブラウザでは window.SmartTextCount として、Node.js では require() で利用できます。
 * 入力文章は引数として受け取り、集計結果を返すだけです（保存・送信はしません）。
 *
 * 「1文字」は見た目の1文字（書記素クラスタ）として数えます。
 *   例: "👨‍👩‍👧‍👦"（家族の絵文字）、"🇯🇵"（国旗）、"👍🏽"（肌の色付き）、
 *       "が"（濁点の結合文字）、"𠮷"（サロゲートペア）はすべて 1 文字。
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.SmartTextCount = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var hasSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';
  var graphemeSegmenter = hasSegmenter ? new Intl.Segmenter('und', { granularity: 'grapheme' }) : null;
  var wordSegmenters = {};

  /** 空白とみなす文字（通常の空白・タブ・改行・全角スペース・ゼロ幅スペース等） */
  var WHITESPACE = /^[\s​⁠]+$/;

  /** 改行コードを \n に統一（Windows の \r\n や古い Mac の \r も 1 改行） */
  function normalizeNewlines(text) {
    return text.replace(/\r\n?/g, '\n');
  }

  /** 書記素（見た目の1文字）の配列に分割 */
  function graphemes(text) {
    if (graphemeSegmenter) {
      var out = [];
      var it = graphemeSegmenter.segment(text)[Symbol.iterator]();
      for (var s = it.next(); !s.done; s = it.next()) out.push(s.value.segment);
      return out;
    }
    // 古いブラウザ向けの代替：コードポイント単位（サロゲートペアは正しく 1 文字）
    return Array.from(text);
  }

  /**
   * URL とメールアドレスは 1 語として数える（記号で細かく分割されるのを防ぐ）。
   * URL に使える ASCII 文字だけを対象にするので、直後の日本語（「〜です」など）は含まない。
   */
  var URL_OR_EMAIL = /(?:https?:\/\/|www\.)[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+|[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;

  /** 単語数（日本語・中国語などの空白で区切らない言語にも対応） */
  function countWords(input, locale) {
    var text = input.replace(URL_OR_EMAIL, ' w ');
    if (hasSegmenter) {
      var key = locale || 'und';
      if (!wordSegmenters[key]) wordSegmenters[key] = new Intl.Segmenter(locale || undefined, { granularity: 'word' });
      var n = 0;
      var it = wordSegmenters[key].segment(text)[Symbol.iterator]();
      for (var s = it.next(); !s.done; s = it.next()) if (s.value.isWordLike) n++;
      return n;
    }
    // 代替：空白区切り
    var m = text.trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  /**
   * 文章を集計する
   * @param {string} input 文章
   * @param {string} [locale] 単語分割に使うロケール（'ja' / 'en' など）
   * @returns {{chars: number, charsNoSpace: number, words: number, newlines: number, lines: number}}
   */
  function count(input, locale) {
    var text = normalizeNewlines(input == null ? '' : String(input));
    var list = graphemes(text);
    var noSpace = 0;
    var newlines = 0;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (g === '\n') newlines++;
      if (!WHITESPACE.test(g)) noSpace++;
    }
    return {
      chars: list.length,
      charsNoSpace: noSpace,
      words: countWords(text, locale),
      newlines: newlines,
      lines: text === '' ? 0 : newlines + 1
    };
  }

  return {
    count: count,
    graphemes: graphemes,
    countWords: countWords,
    normalizeNewlines: normalizeNewlines,
    hasSegmenter: hasSegmenter
  };
});
