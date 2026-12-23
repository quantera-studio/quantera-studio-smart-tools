/**
 * ローン計算（元利均等返済）のテスト
 * 実行: node --test tests/loan-calc.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Loan = require('../js/loan-calc.js');

const JPY = { decimals: 0, rounding: 'floor' };   // 日本語版: 1 円未満切り捨て
const CENT = { decimals: 2, rounding: 'round' };  // 英語版: 0.01 未満四捨五入
const calc = (principal, rate, years, months, opts = JPY) => Loan.calculate({ principal, rate, years, months }, opts);
const cents = (n) => Math.round(n * 100);

/** どの条件でも成り立つこと（最小単位の整数にそろえて厳密に比べる） */
function assertConsistent(r, principal, rate, opts, label) {
  const u = (n) => Math.round(n * 10 ** opts.decimals);
  assert.equal(r.ok, true, label);
  assert.equal(r.rows.length, r.n, label + ': 行数 = 回数');
  let balance = u(principal);
  let paid = 0;
  let interest = 0;
  r.rows.forEach((row, i) => {
    assert.equal(row.no, i + 1, label);
    assert.equal(u(row.payment), u(row.principal) + u(row.interest), label + ': 返済額 = 元金 + 利息');
    assert.ok(row.principal >= 0 && row.interest >= 0, label + ': マイナスにならない');
    // 各回の利息 = 前回までの残高 × 月利（端数処理後）。整数だけで計算し直して照合する
    const num = BigInt(balance) * BigInt(Math.round(rate * 1e4));
    const den = 12000000n;
    assert.equal(BigInt(u(row.interest)), opts.rounding === 'floor' ? num / den : (num * 2n + den) / (den * 2n), label + ': 利息 ' + row.no);
    balance -= u(row.principal);
    assert.equal(u(row.balance), balance, label + ': 残高');
    if (i < r.n - 1) assert.equal(row.payment, r.payment, label + ': 最終回以外は一定');
    paid += u(row.payment);
    interest += u(row.interest);
  });
  assert.equal(balance, 0, label + ': 最終残高はちょうど 0');
  assert.equal(u(r.total), paid, label + ': 返済総額 = 返済額の合計');
  assert.equal(u(r.interest), interest, label + ': 利息総額 = 利息の合計');
  assert.equal(paid, u(principal) + interest, label + ': 返済総額 = 借入金額 + 利息総額');
  assert.equal(r.last, r.rows[r.n - 1].payment, label);
}

test('既知の計算例と一致する（毎月の返済額）', () => {
  // 年金現価の公式で手計算できる値。300,000 / 6% / 30 年 = 1,798.65 は広く使われる例
  assert.equal(calc(300000, 6, 30, 0, CENT).payment, 1798.65);
  assert.equal(calc(200000, 5, 30, 0, CENT).payment, 1073.64);
  assert.equal(calc(20000, 5, 5, 0, CENT).payment, 377.42);
  assert.equal(calc(3000000, 3, 5, 0).payment, 53906);
  assert.equal(calc(35000000, 1.5, 35, 0).payment, 107164);
  assert.equal(calc(1000000, 15, 3, 0).payment, 34665);
});

test('浮動小数点で計算した公式の値と、端数処理の単位以内で一致する', () => {
  for (const [p, r, n] of [[3000000, 3, 60], [35000000, 0.5, 420], [500000, 18, 24], [80000000, 2.375, 600], [1234567, 7.1234, 37]]) {
    const m = r / 1200;
    const f = (p * m * (1 + m) ** n) / ((1 + m) ** n - 1);
    assert.equal(calc(p, r, Math.floor(n / 12), n % 12).payment, Math.floor(f), `${p} ${r} ${n}`);
    assert.ok(Math.abs(calc(p, r, Math.floor(n / 12), n % 12, CENT).payment - f) <= 0.00501, `${p} ${r} ${n} cent`);
  }
});

test('年利 0%: 利息は 0、割り切れるときは毎回同じ、割り切れないときは最終回で調整', () => {
  const even = calc(1200000, 0, 1, 0);
  assert.deepEqual([even.payment, even.last, even.total, even.interest], [100000, 100000, 1200000, 0]);
  const odd = calc(1000000, 0, 0, 3);
  assert.deepEqual(odd.rows.map((r) => r.payment), [333333, 333333, 333334]);
  assert.deepEqual([odd.total, odd.interest], [1000000, 0]);
  const cent = calc(1000, 0, 0, 3, CENT);
  assert.deepEqual(cent.rows.map((r) => r.payment), [333.33, 333.33, 333.34]);
  const up = calc(200, 0, 0, 3, CENT);                      // 66.666… は切り上がるので最終回が少なくなる
  assert.deepEqual(up.rows.map((r) => r.payment), [66.67, 66.67, 66.66]);
  assert.deepEqual([up.total, up.interest], [200, 0]);
});

test('1 回払い: 借入金額 + 1 か月分の利息。表示する返済額と最終回・総額が同じ', () => {
  const r = calc(100000, 12, 0, 1);
  assert.deepEqual([r.n, r.payment, r.last, r.total, r.interest], [1, 101000, 101000, 101000, 1000]);
  assert.deepEqual(r.rows, [{ no: 1, payment: 101000, principal: 100000, interest: 1000, balance: 0 }]);
  const floor = calc(99999, 14.6, 0, 1);                    // 利息 1216.65… → 1,216
  assert.deepEqual([floor.payment, floor.interest], [101215, 1216]);
  const zero = calc(5000, 0, 0, 1);
  assert.deepEqual([zero.payment, zero.total, zero.interest], [5000, 5000, 0]);
  for (const o of [JPY, CENT]) for (const rate of [0, 0.0001, 3.3333, 100]) {
    const x = calc(123456, rate, 0, 1, o);
    assert.equal(x.payment, x.rows[0].payment);
    assertConsistent(x, 123456, rate, o, '1回払い ' + rate);
  }
});

test('端数処理: ちょうど割り切れる利息が、浮動小数点の誤差で 1 円・0.01 ずれない', () => {
  // 12,000 × 0.1% ÷ 12 = 1 円ちょうど（0.1 は 2 進数で表せないので、単純な計算では 0.999… になり得る）
  for (let k = 1; k <= 3000; k++) {
    const r = calc(12000 * k, 0.1, 5, 0);
    assert.equal(r.rows[0].interest, k, '12,000 × ' + k);
  }
  // 0.005 ちょうどは切り上げ（四捨五入）: 6 × 1% ÷ 12 = 0.005
  assert.equal(calc(6, 1, 0, 2, CENT).rows[0].interest, 0.01);
});

test('最終回の調整: 切り捨てで最終回が増える・四捨五入で減る場合も残高がちょうど 0', () => {
  const more = calc(35000000, 1.5, 35, 0);
  assert.deepEqual([more.payment, more.last], [107164, 107185]);
  assert.equal(more.total, 107164 * 419 + 107185);
  const less = calc(1000000, 15, 3, 0);
  assert.deepEqual([less.payment, less.last], [34665, 34659]);
});

test('さまざまな条件で、元金の合計 = 借入金額、最終残高 0、合計の一致が成り立つ', () => {
  const rates = [0, 0.0001, 0.1, 0.475, 1, 1.5, 2.9999, 5.25, 9.8, 14.6, 18, 29.2];
  const terms = [1, 2, 3, 11, 12, 13, 59, 120, 360, 420, 600];
  let n = 0;
  for (const [opts, amounts] of [[JPY, [100000, 999999, 3000000, 35000001, 1e12]], [CENT, [1000, 9999.99, 20000.01, 300000, 1e12]]]) {
    for (const p of amounts) for (const r of rates) for (const m of terms) {
      const x = calc(p, r, Math.floor(m / 12), m % 12, opts);
      if (!x.ok) { assert.equal(x.error, 'rounding'); continue; }
      assertConsistent(x, p, r, opts, `${p} ${r}% ${m} ${opts.rounding}`);
      n++;
    }
  }
  assert.ok(n > 1250, '計算できた条件の数: ' + n);
});

test('金額・期間の上限（1兆・50 年）でも桁落ちしない', () => {
  const r = calc(1e12, 1.23, 50, 0, CENT);
  assertConsistent(r, 1e12, 1.23, CENT, '上限');
  assert.equal(r.n, 600);
  assert.ok(Number.isSafeInteger(cents(r.total)));
});

test('端数の影響で意味のない結果になる条件は、誤った返済額を出さずにエラーにする', () => {
  assert.deepEqual(calc(1000, 0, 50, 0), { ok: false, field: 'principal', error: 'rounding' });   // 毎月 1 円・最終回 401 円になる
  assert.deepEqual(calc(1, 0, 1, 0), { ok: false, field: 'principal', error: 'rounding' });       // 毎月 0 円になる
  assert.deepEqual(calc(1, 0, 12, 6, CENT), { ok: false, field: 'principal', error: 'rounding' }); // 途中で完済してしまう
  assert.deepEqual(calc(1e12, 100, 50, 0), { ok: false, field: 'principal', error: 'rounding' });
  assert.equal(calc(600, 0, 50, 0).payment, 1);
});

test('入力の検証: 範囲外・桁数・期間', () => {
  const err = (...a) => { const r = calc(...a); return r.ok ? 'ok' : r.field + ':' + r.error; };
  assert.equal(err(0, 1, 1, 0), 'principal:principalMin');
  assert.equal(err(-100, 1, 1, 0), 'principal:principalMin');
  assert.equal(err(1e12 + 1, 1, 1, 0), 'principal:principalMax');
  assert.equal(err(1000.5, 1, 1, 0), 'principal:principalUnit');
  assert.equal(err(1000.55, 1, 1, 0, CENT), 'ok');
  assert.equal(err(1000.555, 1, 1, 0, CENT), 'principal:principalUnit');
  assert.equal(err(100000, -0.1, 1, 0), 'rate:rateRange');
  assert.equal(err(100000, 100.1, 1, 0), 'rate:rateRange');
  assert.equal(err(100000, 1.23456, 1, 0), 'rate:rateDecimals');
  assert.equal(err(100000, 1.2345, 1, 0), 'ok');
  assert.equal(err(100000, 1, 1.5, 0), 'years:yearsInteger');
  assert.equal(err(100000, 1, -1, 0), 'years:yearsInteger');
  assert.equal(err(100000, 1, 1, 12), 'months:monthsRange');
  assert.equal(err(100000, 1, 0, 0), 'years:termMin');
  assert.equal(err(10000000, 1, 50, 0), 'ok');
  assert.equal(err(100000, 1, 50, 1), 'years:termMax');
});
