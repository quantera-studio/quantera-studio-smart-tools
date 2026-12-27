/**
 * 計算ロジックのテスト（Node.js 標準のテストランナーを使用、外部ライブラリ不要）
 * 実行: node --test tests/
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calc.js');

test('必須ケース: 1000の20% = 200', () => {
  assert.equal(C.percentOf(1000, 20).result, 200);
});

test('必須ケース: 5000の30%引き = 3500', () => {
  const r = C.discount(5000, 30);
  assert.equal(r.ok, true);
  assert.equal(r.result, 3500);
  assert.equal(r.saved, 1500);
});

test('必須ケース: 800→1000 の増加率 = 25%', () => {
  const r = C.changeRate(800, 1000);
  assert.equal(r.result, 25);
  assert.equal(r.direction, 'up');
  assert.equal(r.diff, 200);
});

test('必須ケース: 1000→800 の減少率 = -20%', () => {
  const r = C.changeRate(1000, 800);
  assert.equal(r.result, -20);
  assert.equal(r.direction, 'down');
  assert.equal(r.diff, -200);
});

test('境界値: 0', () => {
  assert.equal(C.percentOf(0, 50).result, 0);
  assert.equal(C.percentOf(1000, 0).result, 0);
  assert.deepEqual(C.discount(0, 30), { ok: true, result: 0, saved: 0 });
  assert.equal(C.discount(5000, 0).result, 5000);
  assert.equal(C.discount(5000, 100).result, 0);
  assert.equal(C.changeRate(500, 0).result, -100);
  assert.equal(C.changeRate(500, 500).direction, 'flat');
  assert.equal(C.changeRate(500, 500).result, 0);
  // 変更前が 0 は計算不可
  assert.deepEqual(C.changeRate(0, 100), { ok: false, field: 'before', error: 'zeroBase' });
});

test('境界値: 負数', () => {
  assert.equal(C.percentOf(-1000, 20).result, -200);
  assert.equal(C.percentOf(1000, -20).result, -200);
  assert.equal(C.discount(-1, 10).error, 'negativePrice');
  assert.equal(C.discount(1000, -0.1).error, 'rateRange');
  assert.equal(C.discount(1000, 100.01).error, 'rateRange');
  // 変更前が負: -100 → -50 は「増えた」ので +50%
  assert.equal(C.changeRate(-100, -50).result, 50);
  assert.equal(C.changeRate(-100, -150).result, -50);
  assert.equal(C.changeRate(-100, 100).result, 200);
});

test('境界値: 小数と浮動小数点誤差', () => {
  assert.equal(C.percentOf(0.1, 30).result, 0.03); // 素の計算だと 0.030000000000000002
  assert.equal(C.percentOf(12.5, 8).result, 1);
  assert.equal(C.percentOf(1000, 0.5).result, 5);
  assert.equal(C.discount(1980, 15).result, 1683);
  assert.equal(C.discount(99.99, 10).result, 89.991);
  assert.equal(C.changeRate(0.1, 0.3).result, 200);
  assert.equal(C.changeRate(3, 1).result, -66.6666666666667);
});

test('入力パース: 未入力・不正値', () => {
  assert.deepEqual(C.parseNumber(''), { ok: false, error: 'empty' });
  assert.deepEqual(C.parseNumber('   '), { ok: false, error: 'empty' });
  assert.deepEqual(C.parseNumber(null), { ok: false, error: 'empty' });
  ['abc', '1e3', '0x10', '1.2.3', '--5', '5-', '.', '-', 'Infinity', 'NaN', '1,00', '12 3', '%']
    .forEach((s) => assert.equal(C.parseNumber(s).error, 'invalid', s));
  assert.equal(C.parseNumber('1e16').error, 'invalid');
  assert.equal(C.parseNumber('10000000000000000').error, 'tooLarge');
});

test('入力パース: 有効な表記', () => {
  const ok = (s, v) => assert.deepEqual(C.parseNumber(s), { ok: true, value: v }, s);
  ok('1000', 1000);
  ok(' 12.5 ', 12.5);
  ok('.5', 0.5);
  ok('5.', 5);
  ok('-20', -20);
  ok('+3', 3);
  ok('-0', 0);
  ok('1,000', 1000);
  ok('1,234,567.89', 1234567.89);
  ok('１０００', 1000);   // 全角
  ok('－２０．５', -20.5); // 全角マイナス・小数点
  ok('1000000000000000', 1e15);
});

test('表示フォーマット', () => {
  assert.equal(C.format(3500, 'ja-JP'), '3,500');
  assert.equal(C.format(25, 'en-US', { signed: true }), '+25');
  assert.equal(C.format(-20, 'en-US', { signed: true }), '-20');
  assert.equal(C.format(0, 'en-US', { signed: true }), '0');
  assert.equal(C.format(1 / 3, 'en-US'), '0.333333');
});

test('大きな数値の桁を失わない（15 桁精度）', () => {
  assert.equal(C.percentOf(123456789012345, 1).result, 1234567890123.45);
  assert.equal(C.format(C.percentOf(123456789012345, 1).result, 'ja-JP'), '1,234,567,890,123.45');
  assert.equal(C.percentOf(999999999999999, 100).result, 999999999999999);
  assert.equal(C.discount(123456789012, 12.5).result, 108024690385.5);
  assert.equal(C.percentOf(1e15, 1e15).result, 1e28);
  // 浮動小数点の誤差は引き続き丸める
  assert.equal(C.clean(0.1 + 0.2), 0.3);
  assert.equal(C.clean(1.1 * 3), 3.3);
});

test('非常に小さな値を 0 や誤った値に丸めて表示しない', () => {
  assert.equal(C.format(C.percentOf(1, 0.0000001).result, 'ja-JP'), '0.000000001');
  assert.equal(C.format(C.percentOf(0.000001, 50).result, 'ja-JP'), '0.0000005');
  assert.equal(C.format(0.0000001, 'en-US', { signed: true }), '+0.0000001');
  assert.equal(C.format(-0.00012345678, 'ja-JP'), '-0.000123457');
  assert.equal(C.format(1e-25, 'en-US'), '1E-25');
  assert.equal(C.format(0.0200000001, 'ja-JP'), '0.02');
  assert.equal(C.format(1 / 3, 'en-US'), '0.333333');
  assert.equal(C.format(0, 'en-US'), '0');
});

test('境界値: 上限ちょうどと超過', () => {
  assert.deepEqual(C.parseNumber('1000000000000000'), { ok: true, value: 1e15 });
  assert.deepEqual(C.parseNumber('-1000000000000000'), { ok: true, value: -1e15 });
  assert.equal(C.parseNumber('1000000000000000.1').error, 'tooLarge');
  assert.equal(C.parseNumber('0.0000000000000000000001').ok, true);
  ['1..2', '1.2.3', '..', '1.', '.'].forEach((s) => assert.equal(C.parseNumber(s).ok, s === '1.', s));
});

test('parseInput: 単位付きの入力（割合・金額・借入金額）', () => {
  const ok = (s, kind, v) => assert.deepEqual(C.parseInput(s, kind), { ok: true, value: v }, kind + ' ' + s);
  ['20%', '20％', '２０％', ' 20 % ', '20'].forEach((s) => ok(s, 'percent', 20));
  ok('1.5%', 'percent', 1.5);
  ok('-5%', 'percent', -5);
  ['¥1000', '￥1000', '1000円', '1,000円', '１，０００円', '¥ 1,000', '1000'].forEach((s) => ok(s, 'amount', 1000));
  ok('-¥500', 'amount', -500);
  ok('¥-500', 'amount', -500);
  ok('3000万', 'principal', 30000000);
  ok('3,000万円', 'principal', 30000000);
  ok('３０００万', 'principal', 30000000);
  ok('¥3,000万', 'principal', 30000000);
  ok('1億2000万', 'principal', 120000000);
  ok('1億2,000万円', 'principal', 120000000);
  ok('1.5億', 'principal', 150000000);
  ok('1.1億', 'principal', 110000000);
  ok('3000万5000円', 'principal', 30005000);
  ok('1億5000円', 'principal', 100005000);
  ok('30,000,000', 'principal', 30000000);
});

test('parseInput: 誤った入力はエラー', () => {
  const bad = (s, kind) => assert.deepEqual(C.parseInput(s, kind), { ok: false, error: 'invalid' }, kind + ' ' + s);
  ['1,0,0', 'abc', '%', '円', '¥', '20%%', '%20', '円1000', '¥1000円', '¥¥1'].forEach((s) => ['percent', 'amount', 'principal'].forEach((k) => bad(s, k)));
  ['20%', '20％'].forEach((s) => { bad(s, 'amount'); bad(s, 'principal'); });
  ['20円', '¥20'].forEach((s) => bad(s, 'percent'));
  bad('3000万', 'amount');
  ['万', '億', '3千万', '1億2000', '1.5億2000万', '1億20000万', '3000万20000', '1,0,0万', '2000万1億', '-3000万', '3000万%'].forEach((s) => bad(s, 'principal'));
  assert.equal(C.parseInput('', 'percent').error, 'empty');
  assert.equal(C.parseInput(null, 'principal').error, 'empty');
  assert.equal(C.parseInput('99999999999億', 'principal').error, 'tooLarge');
});

test('parseInput: 返済期間と目標サイズの単位', () => {
  const ok = (s, kind, v) => assert.deepEqual(C.parseInput(s, kind), { ok: true, value: v }, kind + ' ' + s);
  ['35', '35年', '３５年', '35 年', '35years', '35 Years', '35yr', '35 yrs'].forEach((s) => ok(s, 'years', 35));
  ok('1 year', 'years', 1);
  ['6', '6か月', '6ヶ月', '6カ月', '6ヵ月', '6箇月', '６か月', '6 months', '6mo', '6 mos'].forEach((s) => ok(s, 'months', 6));
  ok('1 month', 'months', 1);
  ['300', '300KB', '300 kb', '３００ＫＢ'].forEach((s) => ok(s, 'kb', 300));
  ok('1,000KB', 'kb', 1000);
  const bad = (s, kind) => assert.deepEqual(C.parseInput(s, kind), { ok: false, error: 'invalid' }, kind + ' ' + s);
  ['6か月', '6 months', '6mo', '35%', '35円', '年', 'years', '35年年', '1年6', '年35'].forEach((s) => bad(s, 'years'));
  ['1年', '1 year', '1yr', '6%', '6月', 'か月', '1年6か月'].forEach((s) => bad(s, 'months'));
  ['1MB', 'KB', '300%', '300年'].forEach((s) => bad(s, 'kb'));
});
