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

  /** 欄の末尾に書ける単位 */
  var SUFFIXES = {
    percent: /\s*%$/,
    years: /\s*(?:年|years?|yrs?)$/i,
    months: /\s*(?:(?:か|ヶ|カ|ヵ|箇)月|months?|mos?)$/i,
    kb: /\s*(?:KB|ＫＢ)$/i
  };

  /**
   * 単位の付いた入力を数値にする（割合計算とローン計算の共通の解析）。
   * @param {string} raw 入力文字列
   * @param {'percent'|'amount'|'principal'|'years'|'months'|'kb'} kind 欄の意味
   *   percent   : 末尾の「%」を取り除く
   *   amount    : 「¥」「円」を取り除く（「%」は誤り）
   *   principal : amount に加えて「3,000万」「1億2000万」を読む
   *   years     : 末尾の「年」「year(s)」「yr(s)」を取り除く
   *   months    : 末尾の「か月」などと「month(s)」「mo(s)」を取り除く
   *   kb        : 末尾の「KB」を取り除く
   *   欄と合わない単位は、取り除かないので誤りになる
   * @returns parseNumber と同じ形
   */
  function parseInput(raw, kind) {
    if (raw === null || raw === undefined) return { ok: false, error: 'empty' };
    var s = toHalfWidth(String(raw)).replace(/％/g, '%').replace(/￥/g, '¥').trim();
    if (s === '') return { ok: false, error: 'empty' };
    var invalid = { ok: false, error: 'invalid' };

    if (SUFFIXES[kind]) {
      s = s.replace(SUFFIXES[kind], '');
      return s === '' ? invalid : parseNumber(s);
    }

    // 金額: 「¥」か「円」のどちらか一方だけ（符号は「¥」の前後どちらでもよい）
    var yen = /^([+-]?)\s*¥\s*/.exec(s);
    var hasEn = /円$/.test(s);
    if (yen && hasEn) return invalid;
    if (yen) s = yen[1] + s.slice(yen[0].length);
    if (hasEn) s = s.replace(/\s*円$/, '');
    if (s === '') return invalid;
    if (kind !== 'principal' || !/[億万]/.test(s)) return parseNumber(s);

    var NUM = '((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)';
    var m = new RegExp('^(?:' + NUM + '億)?\\s*(?:' + NUM + '万)?\\s*' + NUM + '?$').exec(s);
    if (!m) return invalid;
    var num = function (v) { return v === undefined ? 0 : Number(v.replace(/,/g, '')); };
    var oku = m[1], man = m[2], rest = m[3];
    // 「1億2000」は「1億2000万」の書き忘れと区別できないので、「円」がなければ誤りにする
    if (oku !== undefined && man === undefined && rest !== undefined && !hasEn) return invalid;
    // 下の位があるときは、上の位は整数で、下の位は 1万 未満
    if (oku !== undefined && (man !== undefined || rest !== undefined) && oku.indexOf('.') !== -1) return invalid;
    if (man !== undefined && rest !== undefined && man.indexOf('.') !== -1) return invalid;
    if (oku !== undefined && num(man) >= 10000) return invalid;
    if ((oku !== undefined || man !== undefined) && num(rest) >= 10000) return invalid;
    var n = clean(num(oku) * 1e8 + num(man) * 1e4 + num(rest));
    if (n > MAX_ABS) return { ok: false, error: 'tooLarge' };
    return { ok: true, value: n };
  }

  /**
   * 浮動小数点の誤差（0.1 + 0.2 = 0.30000000000000004 など）を丸める。
   * 倍精度で信頼できる 15 桁に丸めるため、大きな数（1,234,567,890,123.45 など）の桁も失わない。
   */
  function clean(n) {
    var r = Number(n.toPrecision(15));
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

  /**
   * 表示用の数値フォーマット（ロケール別の桁区切り）。
   * 小数は通常最大 6 桁。1 未満の値は有効数字 6 桁が見えるよう桁数を増やす
   * （0.0000005 が 0.000001 や 0 に丸められて見えるのを防ぐ）。1e-15 未満は指数表記。
   */
  function format(n, locale, opts) {
    var digits = 6;
    var abs = Math.abs(n);
    if (abs > 0 && abs < 1e-15) {
      // 極端に小さい値は指数表記（例: 1.5E-20）
      var sci = { notation: 'scientific', maximumSignificantDigits: 6 };
      if (opts && opts.signed) sci.signDisplay = 'exceptZero';
      return new Intl.NumberFormat(locale, sci).format(n);
    }
    if (abs > 0 && abs < 1) {
      digits = Math.min(20, Math.max(6, Math.ceil(-Math.log10(abs)) + 5));
    }
    var options = { maximumFractionDigits: digits };
    if (opts && opts.signed) options.signDisplay = 'exceptZero';
    return new Intl.NumberFormat(locale, options).format(n);
  }

  return {
    MAX_ABS: MAX_ABS,
    parseNumber: parseNumber,
    parseInput: parseInput,
    percentOf: percentOf,
    discount: discount,
    changeRate: changeRate,
    format: format,
    clean: clean
  };
});
