/**
 * 日数計算のテスト（Node.js 標準のテストランナーを使用、外部ライブラリ不要）
 * 実行: node --test tests/date-calc.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/date-calc.js');
const HOLIDAYS = require('../js/holidays-jp.js');
const RULES = require('./jp-holiday-rules.js');

const d = (iso) => {
  const r = D.parseISODate(iso);
  assert.equal(r.ok, true, iso);
  return r.value;
};
const cal = D.createHolidayCalendar(HOLIDAYS);

test('同じ日付', () => {
  const r = D.between(d('2026-12-14'), d('2026-12-14'));
  assert.equal(r.days, 0);
  assert.equal(r.inclusive, 1);
  assert.equal(r.swapped, false);
  assert.equal(D.businessDays(d('2026-12-14'), d('2026-12-14'), null).businessDays, 1); // 月曜
  assert.equal(D.businessDays(d('2026-12-13'), d('2026-12-13'), null).businessDays, 0); // 日曜
});

test('1日違い', () => {
  assert.deepEqual([D.between(d('2026-01-01'), d('2026-01-02')).days, D.between(d('2026-01-01'), d('2026-01-02')).inclusive], [1, 2]);
});

test('月をまたぐ（月末の日数の違い）', () => {
  assert.equal(D.between(d('2026-01-31'), d('2026-02-01')).days, 1);
  assert.equal(D.between(d('2026-01-01'), d('2026-01-31')).days, 30);
  assert.equal(D.between(d('2026-01-01'), d('2026-01-31')).inclusive, 31);
  assert.equal(D.between(d('2026-04-30'), d('2026-05-01')).days, 1);
  assert.equal(D.between(d('2026-03-15'), d('2026-04-15')).days, 31);
  assert.equal(D.between(d('2026-04-15'), d('2026-05-15')).days, 30);
});

test('年をまたぐ（年末年始）', () => {
  assert.equal(D.between(d('2026-12-31'), d('2027-01-01')).days, 1);
  assert.equal(D.between(d('2026-12-25'), d('2027-01-05')).days, 11);
  assert.equal(D.between(d('2026-01-01'), d('2027-01-01')).days, 365);
  assert.equal(D.between(d('2024-01-01'), d('2025-01-01')).days, 366);
  assert.equal(D.between(d('1999-12-31'), d('2000-01-01')).days, 1);
});

test('うるう年の2月29日', () => {
  assert.equal(D.parseISODate('2024-02-29').ok, true);
  assert.equal(D.parseISODate('2000-02-29').ok, true);   // 400 で割り切れる → うるう年
  assert.equal(D.between(d('2024-02-28'), d('2024-03-01')).days, 2);
  assert.equal(D.between(d('2024-02-29'), d('2024-03-01')).days, 1);
  assert.equal(D.between(d('2024-02-29'), d('2028-02-29')).days, 1461);
  assert.equal(D.between(d('2024-02-01'), d('2024-03-01')).days, 29);
  assert.equal(D.isLeapYear(2024), true);
});

test('うるう年ではない年の2月', () => {
  assert.deepEqual(D.parseISODate('2026-02-29'), { ok: false, error: 'invalid' });
  assert.deepEqual(D.parseISODate('1900-02-29'), { ok: false, error: 'invalid' }); // 100 で割り切れ 400 で割り切れない
  assert.deepEqual(D.parseISODate('2100-02-29'), { ok: false, error: 'invalid' });
  assert.equal(D.between(d('2026-02-28'), d('2026-03-01')).days, 1);
  assert.equal(D.between(d('2026-02-01'), d('2026-03-01')).days, 28);
  assert.equal(D.daysInMonth(2026, 2), 28);
  assert.equal(D.isLeapYear(1900), false);
});

test('開始日と終了日が逆', () => {
  const r = D.between(d('2026-01-31'), d('2026-01-01'));
  assert.equal(r.swapped, true);
  assert.equal(r.days, 30);
  assert.equal(r.inclusive, 31);
  assert.equal(D.toISO(r.start), '2026-01-01');
  const b = D.businessDays(d('2026-01-31'), d('2026-01-01'), cal);
  assert.equal(b.swapped, true);
  assert.equal(b.businessDays, D.businessDays(d('2026-01-01'), d('2026-01-31'), cal).businessDays);
});

test('営業日数: 土日を含む（祝日なし）', () => {
  // 2026-12-07(月)〜2026-12-20(日): 14 日間、平日 10 日
  const r = D.businessDays(d('2026-12-07'), d('2026-12-20'), null);
  assert.deepEqual([r.totalDays, r.weekendDays, r.businessDays], [14, 4, 10]);
  // 金〜月（両端を含む）: 金・月の 2 営業日
  assert.equal(D.businessDays(d('2026-12-11'), d('2026-12-14'), null).businessDays, 2);
  // 土〜日だけ
  assert.equal(D.businessDays(d('2026-12-12'), d('2026-12-13'), null).businessDays, 0);
  // 1 年分（2026 年）: 平日 261 日
  assert.equal(D.businessDays(d('2026-01-01'), d('2026-12-31'), null).businessDays, 261);
  assert.equal(D.businessDays(d('2026-01-01'), d('2026-12-31'), null).holidaysApplied, false);
});

test('営業日数: 祝日を除外', () => {
  // 2026 年 5 月: 平日 21 日 − 平日の祝日（5/4, 5/5, 5/6 振替）3 日 = 18
  const may = D.businessDays(d('2026-05-01'), d('2026-05-31'), cal);
  assert.equal(may.businessDays, 18);
  assert.deepEqual(may.holidays.map((h) => h.name[0]), ['みどりの日', 'こどもの日', '振替休日']);
  // 5/3（日曜の憲法記念日）は土日側で数え、祝日として二重に引かない
  assert.equal(may.weekendDays, 10);
  // 2026 年 9 月シルバーウィーク: 9/21 敬老の日, 9/22 国民の休日, 9/23 秋分の日
  const sw = D.businessDays(d('2026-09-21'), d('2026-09-25'), cal);
  assert.equal(sw.businessDays, 2);
  // 2026 年全体: 祝日 18 日のうち 5/3（日）以外の 17 日が平日 → 261 − 17 = 244
  const year = D.businessDays(d('2026-01-01'), d('2026-12-31'), cal);
  assert.equal(year.holidays.length, 17);
  assert.equal(year.businessDays, 244);
  assert.equal(year.uncovered, null);
  // 年末年始（12/28〜1/5）: 元日のみ祝日。年末年始休暇は含めない
  const ny = D.businessDays(d('2026-12-28'), d('2027-01-05'), cal);
  assert.deepEqual([ny.businessDays, ny.holidays.length], [6, 1]);
});

test('営業日数: 祝日データの収録範囲外を検出', () => {
  const r = D.businessDays(d('2027-12-01'), d('2028-01-31'), cal);
  assert.ok(r.uncovered && r.uncovered.after);
  assert.equal(D.toISO(r.uncovered.after.from), '2028-01-01');
  assert.equal(D.toISO(r.uncovered.after.to), '2028-01-31');
  assert.equal(r.uncovered.before, null);
  const old = D.businessDays(d('1969-12-01'), d('1970-01-31'), cal);
  assert.equal(D.toISO(old.uncovered.before.to), '1969-12-31');
});

test('今日と目標日が同じ / 過去 / 未来', () => {
  const today = d('2026-12-14');
  assert.deepEqual(D.relative(today, today), { diff: 0, abs: 0, status: 'today' });
  assert.deepEqual(D.relative(today, d('2026-12-15')), { diff: 1, abs: 1, status: 'future' });
  assert.deepEqual(D.relative(today, d('2026-12-31')), { diff: 17, abs: 17, status: 'future' });
  assert.deepEqual(D.relative(today, d('2026-12-13')), { diff: -1, abs: 1, status: 'past' });
  assert.deepEqual(D.relative(today, d('2026-01-01')), { diff: -347, abs: 347, status: 'past' });
});

test('今日の日付は端末のローカル日付（時刻・タイムゾーンで変わらない）', () => {
  // 同じ日の 0:00 と 23:59 は同じ日として扱う
  assert.equal(D.todayFrom(new Date(2026, 11, 14, 0, 0, 0)), d('2026-12-14'));
  assert.equal(D.todayFrom(new Date(2026, 11, 14, 23, 59, 59)), d('2026-12-14'));
  // 3 月の夏時間切替週を含む期間でも 1 日単位（米国 2026-03-08 切替）
  assert.equal(D.between(d('2026-03-07'), d('2026-03-09')).days, 2);
  // 異なるタイムゾーンで実行しても同じ結果になること
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const code = 'const D=require(' + JSON.stringify(path.join(__dirname, '../js/date-calc.js')) + ');' +
    'console.log(JSON.stringify([D.between(D.parseISODate("2026-03-01").value,D.parseISODate("2026-11-30").value).days,' +
    'D.todayFrom(new Date(2026,11,14,23,30)), D.weekday(D.parseISODate("2026-12-14").value)]))';
  const results = ['UTC', 'Asia/Tokyo', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Europe/London']
    .map((tz) => execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: tz } }).toString().trim());
  assert.equal(new Set(results).size, 1, results.join(' | '));
  assert.deepEqual(JSON.parse(results[0]), [274, d('2026-12-14'), 1]);
});

test('入力の検証', () => {
  assert.deepEqual(D.parseISODate(''), { ok: false, error: 'empty' });
  assert.deepEqual(D.parseISODate(null), { ok: false, error: 'empty' });
  ['2026-13-01', '2026-00-10', '2026-04-31', '2026-1-1', '2026/01/01', 'abc', '20260101'].forEach((s) =>
    assert.equal(D.parseISODate(s).error, 'invalid', s));
  assert.equal(D.parseISODate('0999-12-31').error, 'range');
  assert.equal(D.parseISODate('10000-01-01').error, 'range');
  assert.equal(D.parseISODate('1000-01-01').ok, true);
  assert.equal(D.parseISODate('9999-12-31').ok, true);
});

test('通し日番号の変換と曜日（全日付）', () => {
  // 1000〜9999 年のすべての日で 往復変換・Date(UTC) との一致・曜日 を確認
  const first = D.toDayNumber(1000, 1, 1);
  const last = D.toDayNumber(9999, 12, 31);
  const dt = new Date(0);
  for (let n = first; n <= last; n++) {
    const c = D.fromDayNumber(n);
    if (D.toDayNumber(c.y, c.m, c.d) !== n) assert.fail('roundtrip ' + n);
    if (n % 97 === 0) {
      dt.setUTCFullYear(c.y, c.m - 1, c.d);
      if (Math.round(dt.getTime() / 86400000) !== n || dt.getUTCDay() !== D.weekday(n)) assert.fail('utc ' + D.toISO(n));
    }
  }
  assert.equal(D.toISO(0), '1970-01-01');
  assert.equal(D.weekday(d('2026-12-14')), 1); // 月曜
  assert.equal(D.weekday(d('2000-01-01')), 6); // 土曜
});

test('同梱の祝日データが祝日法の規則と全件一致', () => {
  assert.equal(HOLIDAYS.from, '1970-01-01');
  assert.equal(HOLIDAYS.to, '2027-12-31');
  for (let y = 1970; y <= 2027; y++) {
    const expected = [...RULES.holidays(y)].map(([k, n]) => k + ' ' + n).sort();
    const actual = cal.list.filter((h) => D.toISO(h.day).startsWith(y + '-'))
      .map((h) => D.toISO(h.day) + ' ' + h.name[0]).sort();
    assert.deepEqual(actual, expected, String(y));
  }
  // 代表的な日付
  const has = (iso) => cal.list.some((h) => D.toISO(h.day) === iso);
  ['2026-01-12', '2026-03-20', '2026-09-22', '2026-09-23', '2027-03-22', '2019-05-01', '2020-07-24', '2021-08-09']
    .forEach((iso) => assert.ok(has(iso), iso));
  assert.ok(!has('2026-12-23')); // 2019 年以降は 12/23 は祝日ではない
  cal.list.forEach((h) => assert.equal(h.name.length, 2)); // 日本語名・英語名
});
