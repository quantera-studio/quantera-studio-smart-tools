/**
 * SMART TOOLS - 計算ロジック（DOM に依存しない純粋関数）
 *
 * ブラウザでは window.SmartCalc として、Node.js では require() で利用できます。
 * すべての関数は入力を保存せず、引数から結果を返すだけです。
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.SmartCalc = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** 扱う数値の絶対値の上限（浮動小数点の精度を保てる範囲） */
  var MAX_ABS = 1e15;

  /** 全角数字・記号を半角に変換する */
  function toHalfWidth(str) {
    return str
      .replace(/[０-９．，＋－]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      })
      .replace(/[−ー―‐]/g, '-'); // さまざまなマイナス記号
  }

  /**
   * 文字列を数値に変換し、検証結果を返す。
   * @param {string} raw 入力文字列
   * @returns {{ok: true, value: number} | {ok: false, error: string}}
   *   error: 'empty' | 'invalid' | 'tooLarge'
   */
  function parseNumber(raw) {
    if (raw === null || raw === undefined) return { ok: false, error: 'empty' };
    var s = toHalfWidth(String(raw)).trim();
    if (s === '') return { ok: false, error: 'empty' };

    // 「1,000」のような3桁区切りカンマを許可
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) s = s.replace(/,/g, '');

    // 整数・小数（.5 や 5. も可）のみ許可。指数表記や 0x などは不可
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return { ok: false, error: 'invalid' };

    var n = Number(s);
    if (!isFinite(n)) return { ok: false, error: 'invalid' };
    if (Math.abs(n) > MAX_ABS) return { ok: false, error: 'tooLarge' };
    return { ok: true, value: n === 0 ? 0 : n }; // -0 を 0 に正規化
  }

  /** 浮動小数点の誤差（0.1 + 0.2 = 0.30000000000000004 など）を丸める */
  function clean(n) {
    var r = Number(n.toPrecision(12));
    return r === 0 ? 0 : r;
  }

  /** ① 割合計算: value の rate% */
  function percentOf(value, rate) {
    return { result: clean((value * rate) / 100) };
  }

  /**
   * ② 割引計算: price を rate% 引き
   * @returns {{ok: true, result: number, saved: number} | {ok: false, error: string}}
   */
  function discount(price, rate) {
    if (price < 0) return { ok: false, field: 'price', error: 'negativePrice' };
    if (rate < 0 || rate > 100) return { ok: false, field: 'rate', error: 'rateRange' };
    var saved = clean((price * rate) / 100);
    return { ok: true, result: clean(price - saved), saved: saved };
  }

  /**
   * ③ 増減率計算: before → after の増減率（%）
   * 変更前が負数の場合も「増えたらプラス」になるよう絶対値で割る。
   */
  function changeRate(before, after) {
    if (before === 0) return { ok: false, field: 'before', error: 'zeroBase' };
    var diff = clean(after - before);
    var rate = clean(((after - before) / Math.abs(before)) * 100);
    var direction = rate > 0 ? 'up' : rate < 0 ? 'down' : 'flat';
    return { ok: true, result: rate, diff: diff, direction: direction };
  }

  /** 表示用の数値フォーマット（ロケール別の桁区切り、小数は最大6桁） */
  function format(n, locale, opts) {
    var options = { maximumFractionDigits: 6 };
    if (opts && opts.signed) options.signDisplay = 'exceptZero';
    return new Intl.NumberFormat(locale, options).format(n);
  }

  return {
    MAX_ABS: MAX_ABS,
    parseNumber: parseNumber,
    percentOf: percentOf,
    discount: discount,
    changeRate: changeRate,
    format: format,
    clean: clean
  };
});
