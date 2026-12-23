/**
 * SMART TOOLS - ローン計算のロジック（元利均等返済・DOM に依存しない純粋関数）
 *
 * ブラウザでは window.SmartLoan として、Node.js では require() で利用できます。
 *
 * 金額は「最小単位の整数」（円、または 0.01）で扱い、BigInt で計算します。
 * 浮動小数点の誤差で 1 円・0.01 ずれることがなく、端数処理が必ず説明どおりになります。
 *
 *   月利 r = 年利 ÷ 12、返済回数 n
 *   毎月の返済額 = 借入金額 × r × (1 + r)^n ÷ ((1 + r)^n − 1)   （年利 0% は 借入金額 ÷ n）
 *   各回の利息   = 前回までの残高 × r
 *   最終回       = 残高 + その回の利息（端数の累積をここで調整し、残高をちょうど 0 にする）
 *
 * 端数処理: 'floor' = 切り捨て（日本語版・1 円未満）、'round' = 四捨五入（英語版・0.01 未満）
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SmartLoan = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_PRINCIPAL = 1e12;  // 借入金額の上限（1兆）
  var MAX_RATE = 100;        // 年利の上限（%）
  var RATE_DECIMALS = 4;     // 年利の小数の桁数
  var MAX_MONTHS = 600;      // 返済期間の上限（50年）

  /** 正の整数どうしの割り算（切り捨て / 四捨五入） */
  function divide(num, den, rounding) {
    return rounding === 'floor' ? num / den : (num * BigInt(2) + den) / (den * BigInt(2));
  }

  /** 小数の桁数が digits 以内か（0.1 などの誤差を避けるため丸めた値と比べる） */
  function fits(n, digits) {
    return Number(n.toFixed(digits)) === n;
  }

  /**
   * 返済額と返済予定表を計算する。
   * @param {{principal: number, rate: number, years: number, months: number}} input
   * @param {{decimals: number, rounding: 'floor'|'round'}} opts 金額の小数の桁数（円は 0）と端数処理
   * @returns {{ok: true, n, payment, last, total, interest, rows: Array<{no, payment, principal, interest, balance}>}
   *          | {ok: false, field: string, error: string}}
   */
  function calculate(input, opts) {
    var fail = function (field, error) { return { ok: false, field: field, error: error }; };

    if (!(input.principal > 0)) return fail('principal', 'principalMin');
    if (input.principal > MAX_PRINCIPAL) return fail('principal', 'principalMax');
    if (!fits(input.principal, opts.decimals)) return fail('principal', 'principalUnit');
    if (!(input.rate >= 0 && input.rate <= MAX_RATE)) return fail('rate', 'rateRange');
    if (!fits(input.rate, RATE_DECIMALS)) return fail('rate', 'rateDecimals');
    if (!Number.isInteger(input.years) || input.years < 0) return fail('years', 'yearsInteger');
    if (!Number.isInteger(input.months) || input.months < 0 || input.months > 11) return fail('months', 'monthsRange');
    var n = input.years * 12 + input.months;
    if (n < 1) return fail('years', 'termMin');
    if (n > MAX_MONTHS) return fail('years', 'termMax');

    var scale = Math.pow(10, opts.decimals);
    var P = BigInt(Math.round(input.principal * scale));
    // 月利 = R / D（年利 % を 10^RATE_DECIMALS 倍した整数 ÷ (100 × 12 × 10^RATE_DECIMALS)）
    var R = BigInt(Math.round(input.rate * Math.pow(10, RATE_DECIMALS)));
    var D = BigInt(1200 * Math.pow(10, RATE_DECIMALS));
    var ZERO = BigInt(0);

    var payment;
    if (R === ZERO) {
      payment = divide(P, BigInt(n), opts.rounding);
    } else {
      var grown = BigInt(1);
      var base = BigInt(1);
      for (var i = 0; i < n; i++) { grown *= D + R; base *= D; }
      payment = divide(P * R * grown, D * (grown - base), opts.rounding);
    }

    var toNumber = function (v) { return Number(v) / scale; };
    var rows = [];
    var balance = P;
    var total = ZERO;
    var last = ZERO;
    for (var k = 1; k <= n; k++) {
      var interest = divide(balance * R, D, opts.rounding);
      var pay = k === n ? balance + interest : payment;
      // 端数処理した返済額では途中で完済してしまう（借入金額が少なすぎるなど）
      if (k < n && pay >= balance + interest) return fail('principal', 'rounding');
      balance -= pay - interest;
      total += pay;
      last = pay;
      rows.push({
        no: k, payment: toNumber(pay), principal: toNumber(pay - interest),
        interest: toNumber(interest), balance: toNumber(balance)
      });
    }
    // 端数が最終回に集まりすぎる（最終回が通常の 2 倍を超える。高い年利 × 長い期間など）結果は、返済額として意味がないので出さない
    if (last > payment * BigInt(2)) return fail('principal', 'rounding');

    return { ok: true, n: n, payment: toNumber(n === 1 ? last : payment), last: toNumber(last), total: toNumber(total), interest: toNumber(total - P), rows: rows };
  }

  return { calculate: calculate, MAX_PRINCIPAL: MAX_PRINCIPAL, MAX_RATE: MAX_RATE, RATE_DECIMALS: RATE_DECIMALS, MAX_MONTHS: MAX_MONTHS };
});
