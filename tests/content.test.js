/**
 * 使い方ガイド（計算例・FAQ）の内容が、実際の計算ロジック・画面の仕様と一致しているかのテスト
 * 実行: node --test tests/content.test.js
 *
 * ガイドの文章（js/i18n.js の guide.*。各ツールのページ（日本語・英語）にも同じ文がある）に書いた数値を、
 * calc.js / text-count.js / date-calc.js で計算した結果と照合する。文章だけ直して数値がずれる、
 * またはロジックを変えて文章が古くなる、のどちらも検出できる。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const Calc = require('../js/calc.js');
const TC = require('../js/text-count.js');
const DC = require('../js/date-calc.js');
const Loan = require('../js/loan-calc.js');
const Qr = require('../js/qr-content.js');
const Img = require('../js/image-core.js');
const HOLIDAYS = require('../js/holidays-jp.js');
const CAL = DC.createHolidayCalendar(HOLIDAYS);
const I18N = (() => { const g = {}; new Function('self', fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8')).call(g, g); return g.SmartI18n; })();
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
/** ツールのページ（ガイド・FAQ はそのツールのページだけに載せる） */
const TOOL_PAGES = {
  ja: { percent: 'percent/index.html', text: 'text-counter/index.html', days: 'days/index.html', loan: 'loan/index.html', qr: 'qr-code/index.html', pdf: 'image-to-pdf/index.html', compress: 'compress-image/index.html' },
  en: { percent: 'en/percent/index.html', text: 'en/text-counter/index.html', days: 'en/days/index.html', loan: 'en/loan/index.html', qr: 'en/qr-code/index.html', pdf: 'en/image-to-pdf/index.html', compress: 'en/compress-image/index.html' }
};

const ja = (k) => { assert.ok(k in I18N.ja, k); return I18N.ja[k]; };
const en = (k) => { assert.ok(k in I18N.en, k); return I18N.en[k]; };
/** 文中の「−」（全角マイナス記号）を半角に揃えて比較 */
const norm = (s) => s.replace(/−/g, '-');
const has = (k, ...parts) => { for (const p of parts) { assert.ok(norm(ja(k)).includes(p), `${k} (ja) に「${p}」が無い: ${ja(k)}`); assert.ok(norm(en(k)).includes(p), `${k} (en) に「${p}」が無い: ${en(k)}`); } };
const fmt = (n) => Calc.format(n, 'en-US');
const fmtS = (n) => Calc.format(n, 'en-US', { signed: true });
const day = (iso) => DC.parseISODate(iso).value;

test('ガイドの文言キーは日本語・英語の両方にあり、空でない', () => {
  const keys = Object.keys(I18N.ja).filter((k) => k.startsWith('guide.'));
  assert.ok(keys.length > 80, 'ガイドの文言がある');
  for (const k of keys) { assert.ok(I18N.en[k] && I18N.en[k].trim(), 'en: ' + k); assert.ok(I18N.ja[k].trim(), 'ja: ' + k); }
  assert.deepEqual(Object.keys(I18N.en).filter((k) => k.startsWith('guide.')).sort(), keys.sort());
});

test('各ツールのページのガイド本文（JavaScript 無しで表示される文）は i18n.js と同じで、ツールごとに漏れなく載っている', () => {
  const re = /<(\w+) [^>]*?data-i18n(-html)?="(guide\.[^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  for (const lang of ['ja', 'en']) {
    const seen = [];
    for (const [tool, file] of Object.entries(TOOL_PAGES[lang])) {
      const html = read(file);
      for (const m of html.matchAll(re)) {
        assert.ok(m[3].startsWith('guide.' + tool + '.'), `${file}: 他のツールのガイド ${m[3]} が載っている`);
        seen.push(m[3]);
        const expected = I18N[lang][m[3]];
        assert.equal(m[2] ? m[4] : unesc(m[4]), expected, `${file}: ${m[3]}`);
        if (!m[2]) assert.doesNotMatch(expected, /<[a-z]/i, m[3] + ' はタグを含むので data-i18n-html にする');
      }
      // FAQ（よくある質問）がある
      assert.match(html, /<dl class="faq">/, file);
    }
    assert.deepEqual(seen.slice().sort(), Object.keys(I18N[lang]).filter((k) => k.startsWith('guide.')).sort(), lang + ': すべてのガイドのキーがちょうど 1 回ずつ載っている');
  }
  // トップページ（ツール一覧）にはガイドを載せない（ツールのページと重複させない）
  for (const f of ['index.html', 'en/index.html']) assert.doesNotMatch(read(f), /data-i18n(-html)?="guide\./, f);
});

test('各ページの画面の文言（data-i18n）は、そのページの言語の i18n.js の文言と同じ', () => {
  const re = /<(\w+) [^>]*?data-i18n(-html)?="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g;
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const files = { ja: ['index.html'].concat(Object.values(TOOL_PAGES.ja)), en: ['en/index.html'].concat(Object.values(TOOL_PAGES.en)) };
  for (const lang of ['ja', 'en']) {
    for (const f of files[lang]) {
      const html = read(f);
      let n = 0;
      for (const m of html.matchAll(re)) {
        n++;
        assert.equal(m[2] ? m[4] : unesc(m[4]), I18N[lang][m[3]], `${f}: ${m[3]}`);
      }
      assert.ok(n > 5, f);
      for (const m of html.matchAll(/aria-label="([^"]*)" data-i18n-aria="([^"]+)"/g)) assert.equal(m[1], I18N[lang][m[2]], `${f}: aria ${m[2]}`);
    }
  }
});

/* ---------------- パーセント計算 ---------------- */
test('パーセント計算: 計算例の数値がロジックと一致', () => {
  has('guide.percent.5.0.a', fmt(Calc.percentOf(1000, 20).result));                // 200
  has('guide.percent.5.1.a', fmt(Calc.percentOf(3980, 15).result));                // 597
  const d = Calc.discount(2980, 30);
  has('guide.percent.5.2.a', fmt(d.result), fmt(d.saved));                         // 2,086 / 894
  has('guide.percent.5.3.a', fmt(Calc.percentOf(1000, 110).result));               // 1,100
  const up = Calc.changeRate(800, 1000);
  has('guide.percent.5.4.a', fmtS(up.result) + '%', fmtS(up.diff));                // +25% / +200
  const down = Calc.changeRate(1000, 800);
  has('guide.percent.5.5.a', fmtS(down.result) + '%', fmtS(down.diff));            // -20% / -200
});

test('パーセント計算: FAQ の回答が仕様と一致', () => {
  // ◯%引きの計算
  const d = Calc.discount(2980, 30);
  has('guide.percent.7.0.a', fmt(d.result), fmt(d.saved));
  // 2割引 = 20% 引き（割引率は % の数値で入力）
  assert.equal(Calc.discount(1000, 20).result, 800);
  // 20%引きを2回 = 36%引き
  const once = Calc.discount(10000, 20).result;
  const twice = Calc.discount(once, 20).result;
  assert.equal(once, 8000); assert.equal(twice, 6400);
  has('guide.percent.7.2.a', fmt(once), fmt(twice), fmtS(Calc.changeRate(10000, twice).result) + '%');
  // 増減率と差分、変更前 0 は計算できない
  const c = Calc.changeRate(800, 1000);
  has('guide.percent.7.3.a', fmtS(c.diff), fmtS(c.result) + '%');
  assert.equal(Calc.changeRate(0, 100).error, 'zeroBase');
  // 端数: 円単位に丸めず小数を表示。小数は第6位まで（それより下は四捨五入）、1 未満の小さな値は桁を増やす
  has('guide.percent.7.4.a', fmt(Calc.discount(1980, 33).result));                // 1,326.6
  assert.equal(Calc.format(Calc.percentOf(1, 100 / 3).result, 'en-US'), '0.333333');
  assert.equal(Calc.format(2.0000005, 'en-US'), '2.000001');                        // 第7位を四捨五入
  assert.equal(Calc.format(Calc.percentOf(0.000001, 50).result, 'en-US'), '0.0000005');
  // 負の数・小数、割引の入力範囲、上限
  has('guide.percent.7.5.a', fmt(Calc.percentOf(-200, 15).result));               // -30
  assert.equal(Calc.discount(-1, 10).error, 'negativePrice');
  assert.equal(Calc.discount(100, 100.01).error, 'rateRange');
  assert.equal(Calc.discount(100, -0.01).error, 'rateRange');
  assert.equal(Calc.MAX_ABS, 1e15);                                                  // 1,000兆
  assert.ok(ja('guide.percent.7.5.a').includes('1,000兆'));
  assert.ok(Calc.parseNumber('-12.5').ok && Calc.parseNumber('１，０００').value === 1000);
  // 税込 → 税抜の専用機能は無い（説明どおり）。税抜 → 税込は割合 110%
  has('guide.percent.7.6.a', fmt(Calc.percentOf(1000, 110).result));
});

test('パーセント計算: 使い方の手順が画面の文言と一致', () => {
  for (const k of ['tab.percent', 'tab.discount', 'tab.change']) assert.ok(ja('guide.percent.3.0').includes('「' + ja(k) + '」'), k);
  for (const k of ['tab.percent', 'tab.discount', 'tab.change']) assert.ok(en('guide.percent.3.0').includes('“' + en(k) + '”'), k);
  assert.ok(ja('guide.percent.3.2').includes('「' + ja('btn.calc') + '」') && en('guide.percent.3.2').includes('“' + en('btn.calc') + '”'));
  assert.ok(ja('guide.percent.3.3').includes('「' + ja('btn.copy') + '」') && en('guide.percent.3.3').includes('“' + en('btn.copy') + '”'));
});

/* ---------------- 文字数カウント ---------------- */
test('文字数カウント: 使用例の数値がロジックと一致', () => {
  assert.equal(TC.count('こんにちは、世界！', 'ja').chars, 9);
  has('guide.text.5.0.a', '9');
  const hw = TC.count('Hello world', 'en');
  assert.deepEqual([hw.chars, hw.charsNoSpace, hw.words], [11, 10, 2]);
  has('guide.text.5.1.a', '11', '10', '2');
  const lines = TC.count('1行目\n2行目\n3行目', 'ja');
  assert.deepEqual([lines.newlines, lines.chars, lines.charsNoSpace], [2, 11, 9]);
  has('guide.text.5.2.a', '2', '11', '9');
  assert.equal(TC.count('👨‍👩‍👧‍👦').chars, 1);
  has('guide.text.5.3.a', '1');
});

test('文字数カウント: FAQ の回答が仕様と一致', () => {
  // 半角・全角スペース、タブ、改行は「含む」で 1 文字ずつ、「除く」では数えない
  const ws = TC.count('a b　c\td\ne', 'ja');
  assert.deepEqual([ws.chars, ws.charsNoSpace], [9, 5]);
  // 絵文字・結合文字・記号は見た目の 1 文字
  assert.equal(TC.count('🇯🇵').chars, 1);
  assert.equal(TC.count('é').chars, 1);
  assert.equal(TC.count('が').chars, 1);
  assert.equal(TC.count('、！').chars, 2);
  // 単語数: 英語は空白・記号区切り、日本語は辞書による分割、URL・メールは 1 単語
  assert.equal(TC.count('Hello, world!', 'en').words, 2);
  if (TC.hasSegmenter) assert.equal(TC.count('今日は晴れ', 'ja').words, 3);
  assert.equal(TC.count('https://example.com/a?b=1', 'en').words, 1);
  assert.equal(TC.count('me@example.com', 'en').words, 1);
  // 画面の項目名と一致
  for (const k of ['text.copy', 'text.clear']) assert.ok(ja('guide.text.3.2').includes('「' + ja(k) + '」') && en('guide.text.3.2').includes('“' + en(k) + '”'), k);
  assert.ok(ja('guide.text.3.1').includes('「' + ja('text.words') + '」') && ja('guide.text.3.1').includes('「' + ja('text.newlines') + '」'));
});

/* ---------------- 日数計算 ---------------- */
test('日数計算: 計算例の数値がロジックと一致（包含ルール・うるう年）', () => {
  const b1 = DC.between(day('2026-01-01'), day('2026-01-31'));
  assert.deepEqual([b1.days, b1.inclusive], [30, 31]);
  has('guide.days.5.0.a', '30', '31');
  const b2 = DC.between(day('2026-04-01'), day('2027-03-31'));
  assert.deepEqual([b2.days, b2.inclusive], [364, 365]);
  has('guide.days.5.1.a', '364', '365');
  const leap = DC.between(day('2028-02-01'), day('2028-03-01')).days;
  const normal = DC.between(day('2026-02-01'), day('2026-03-01')).days;
  assert.deepEqual([leap, normal], [29, 28]);
  assert.ok(DC.isLeapYear(2028) && !DC.isLeapYear(2026));
  has('guide.days.5.2.a', '29', '28');
  // あと何日・経過日数（今日を含めない。基準日を 1 日目とすると +1 日目）
  const until = DC.relative(day('2026-12-01'), day('2026-12-25'));
  assert.deepEqual([until.status, until.abs], ['future', 24]);
  has('guide.days.5.3.a', '24');
  const since = DC.relative(day('2026-04-10'), day('2026-04-01'));
  assert.deepEqual([since.status, since.abs], ['past', 9]);
  has('guide.days.5.4.a', '9', '10');
  assert.equal(DC.relative(day('2026-12-01'), day('2026-12-02')).abs, 1);         // 明日は「あと1日」
});

test('日数計算: 営業日の計算例が土日・祝日の処理と一致', () => {
  const may = DC.businessDays(day('2026-05-01'), day('2026-05-31'), CAL);
  assert.deepEqual([may.totalDays, may.weekendDays, may.holidays.length, may.businessDays], [31, 10, 3, 18]);
  assert.deepEqual(may.holidays.map((h) => DC.toISO(h.day)), ['2026-05-04', '2026-05-05', '2026-05-06']);
  assert.equal(may.holidays[2].name[0], '振替休日');
  has('guide.days.5.5.a', '18', '10', '3');
  assert.ok(ja('guide.days.5.5.a').includes('5月4日・5日・6日') && en('guide.days.5.5.a').includes('May 4, 5 and 6'));
  const ny = DC.businessDays(day('2026-12-28'), day('2027-01-08'), CAL);
  assert.equal(ny.businessDays, 9);
  assert.deepEqual(ny.holidays.map((h) => [DC.toISO(h.day), h.name[0]]), [['2027-01-01', '元日']]);
  for (const iso of ['2026-12-29', '2026-12-30', '2026-12-31']) {
    assert.equal(DC.businessDays(day(iso), day(iso), CAL).businessDays, 1, iso + ' は営業日として数える');
  }
  has('guide.days.5.6.a', '9');
});

test('日数計算: FAQ の回答が仕様と一致', () => {
  // 期間は差（1月1日→1月2日は 1日）と両端を含む日数、営業日は両端を含む
  assert.equal(DC.between(day('2026-01-01'), day('2026-01-02')).days, 1);
  assert.equal(DC.businessDays(day('2026-12-14'), day('2026-12-14'), CAL).businessDays, 1);
  // うるう年の規則と入力範囲
  assert.ok(DC.isLeapYear(2000) && !DC.isLeapYear(2100) && DC.isLeapYear(2024) && !DC.isLeapYear(1900));
  assert.deepEqual([DC.MIN_ISO, DC.MAX_ISO], ['1000-01-01', '9999-12-31']);
  has('guide.days.7.1.a', '2100', '2000');
  // 祝日: 初期設定はオン、振替休日・国民の休日を含む、土日の祝日は二重に数えない、オフなら土日のみ
  assert.match(read('days/index.html'), /<input type="checkbox" name="holidays" checked/);
  assert.match(read('en/days/index.html'), /<input type="checkbox" name="holidays" checked/);
  const names = HOLIDAYS.names.map((n) => n[0]);
  assert.ok(names.includes('振替休日') && names.includes('国民の休日'), '振替休日・国民の休日を収録');
  const silver = DC.businessDays(day('2026-09-21'), day('2026-09-23'), CAL);       // 敬老の日・国民の休日・秋分の日
  assert.deepEqual(silver.holidays.map((h) => h.name[0]), ['敬老の日', '国民の休日', '秋分の日']);
  assert.equal(silver.businessDays, 0);
  const satHoliday = DC.businessDays(day('2026-01-03'), day('2026-01-04'), CAL);   // 土日（祝日なし）
  assert.equal(satHoliday.businessDays, 0);
  const sunHoliday = DC.businessDays(day('2027-04-29'), day('2027-04-29'), CAL);  // 2027-04-29(木) 昭和の日 → 0営業日
  assert.equal(sunHoliday.businessDays, 0);
  const weekendHol = DC.businessDays(day('2026-11-01'), day('2026-11-08'), CAL); // 11/3(火)文化の日
  assert.equal(weekendHol.weekendDays + weekendHol.holidays.length + weekendHol.businessDays, weekendHol.totalDays, '二重に数えない');
  assert.equal(DC.businessDays(day('2026-05-01'), day('2026-05-31'), null).businessDays, 21, 'オフなら土日のみ除外');
  assert.ok(ja('guide.days.7.2.a').includes(ja('days.business.option')) && en('guide.days.7.2.a').includes(en('days.business.option')));
  // 収録範囲 1970〜2027、範囲外は警告して土日のみ
  assert.deepEqual([HOLIDAYS.from, HOLIDAYS.to], ['1970-01-01', '2027-12-31']);
  has('guide.days.7.3.a', '1970', '2027');
  const out = DC.businessDays(day('2028-01-01'), day('2028-01-31'), CAL);
  assert.ok(out.uncovered && out.uncovered.after, '範囲外を検出');
  assert.equal(out.holidays.length, 0);
  // 年末年始休暇や会社の休日は除外しない
  assert.equal(DC.businessDays(day('2027-01-04'), day('2027-01-04'), CAL).businessDays, 1);
  // 使い方の文言が画面と一致
  for (const k of ['days.tab.between', 'days.tab.until', 'days.tab.since', 'days.tab.business']) {
    assert.ok(ja('guide.days.3.0').includes('「' + ja(k) + '」') && en('guide.days.3.0').includes('“' + en(k) + '”'), k);
  }
  assert.ok(ja('guide.days.3.1').includes('「' + ja('days.setToday') + '」') && en('guide.days.3.1').includes('“' + en('days.setToday') + '”'));
});

/* ---------------- ローン計算機 ---------------- */
test('ローン計算: 計算例の数値がロジックと一致（日本語 = 円・切り捨て、英語 = 0.01・四捨五入）', () => {
  const yen = (p, r, y, m) => Loan.calculate({ principal: p, rate: r, years: y, months: m }, { decimals: 0, rounding: 'floor' });
  const cent = (p, r, y, m) => Loan.calculate({ principal: p, rate: r, years: y, months: m }, { decimals: 2, rounding: 'round' });
  const j = (n) => n.toLocaleString('ja-JP') + ' 円';
  const e = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2 });
  const both = (i, a, b, jaVals, enVals) => {
    jaVals(a).forEach((v) => assert.ok(ja(`guide.loan.5.${i}.a`).includes(j(v)), `ja ${i}: ${v}`));
    enVals(b).forEach((v) => assert.ok(en(`guide.loan.5.${i}.a`).includes(e(v)), `en ${i}: ${v}`));
  };
  const pi = (r) => [r.payment, r.interest];
  both(0, yen(3000000, 3, 5, 0), cent(20000, 5, 5, 0), pi, pi);
  both(1, yen(35000000, 1.5, 35, 0), cent(300000, 6, 30, 0), pi, pi);
  both(2, yen(1200000, 0, 1, 0), cent(1200, 0, 1, 0), (r) => [r.payment], (r) => [r.payment]);
  both(3, yen(1000000, 0, 0, 3), cent(1000, 0, 0, 3), (r) => [r.payment, r.last], (r) => [r.payment, r.last]);
  both(4, yen(100000, 12, 0, 1), cent(1000, 12, 0, 1), pi, pi);
});

test('ローン計算: 計算式・前提条件・実際の返済額と異なる場合があることを、日英の画面に常に表示する', () => {
  for (const [lang, words] of [['ja', ['元利均等返済', '月利は「年利 ÷ 12」', '1 円未満を切り捨て', '最終回で調整', '手数料', '実際の返済額と異なる場合があります', 'この結果は目安です']],
    ['en', ['equal monthly payments', 'annual rate ÷ 12', 'nearest 0.01', 'final payment absorbs rounding', 'Fees', 'actual payments may not match', 'This is an estimate']]]) {
    const html = read(TOOL_PAGES[lang].loan);
    const tool = html.slice(html.indexOf('id="tool-loan"'), html.indexOf('class="info-grid"'));
    words.forEach((w) => assert.ok(tool.includes(w), lang + ': ' + w));
    assert.match(tool, /class="method-formula"[^>]*>[^\n]*<sup>/);
    assert.doesNotMatch(tool.match(/<section class="method"[^>]*>/)[0], /hidden/);
  }
  assert.equal(Loan.MAX_MONTHS, 600);
  assert.equal(Loan.MAX_PRINCIPAL, 1e12);
});

/* ---------------- QR コード ---------------- */
test('QR コード: 文字数の目安・商標・Wi-Fi パスワードの注意が仕様と一致', () => {
  assert.ok(Qr.plainText('a'.repeat(2300)).ok && !Qr.plainText('a'.repeat(2400)).ok);
  assert.ok(Qr.plainText('あ'.repeat(770)).ok && !Qr.plainText('あ'.repeat(780)).ok);
  has('guide.qr.7.4.a', '2,300');
  assert.ok(ja('guide.qr.7.4.a').includes('770') && ja('qr.err.textLong').includes('770'));
  for (const k of ['qr.tab.text', 'qr.tab.wifi']) assert.ok(ja('guide.qr.3.0').includes('「' + ja(k) + '」') && en('guide.qr.3.0').includes('“' + en(k) + '”'), k);
  assert.ok(ja('guide.qr.3.1').includes('「' + ja('qr.create') + '」') && en('guide.qr.3.1').includes('“' + en('qr.create') + '”'));
  for (const k of ['qr.savePng', 'qr.saveSvg']) assert.ok(ja('guide.qr.3.3').includes('「' + ja(k) + '」') && en('guide.qr.3.3').includes('“' + en(k) + '”'), k);
  for (const [lang, word, tm] of [['ja', 'パスワードがそのまま入ります', '登録商標'], ['en', 'will contain your Wi-Fi password', 'registered trademark']]) {
    const html = read(TOOL_PAGES[lang].qr);
    const panel = html.slice(html.indexOf('id="qr-panel-wifi"'), html.indexOf('class="qr-design"'));
    assert.ok(panel.includes(word), lang + ': Wi-Fi の入力欄の前に注意がある');
    assert.ok(panel.indexOf(word) < panel.indexOf('id="qr-password"'));
    assert.ok(html.includes(tm), lang);
  }
});

test('プライバシーポリシー: 5 つのツールと Wi-Fi 情報の扱いを日英に記載', () => {
  const sec = (f, id) => { const h = read(f); const a = h.indexOf('id="' + id + '"'); return h.slice(a, h.indexOf('<h2', a + 1)); };
  for (const w of ['パーセント計算', '文字数カウント', '日付計算', 'ローン計算', 'QRコード作成', 'Wi-Fi の接続情報', 'パスワードがそのまま含まれる']) assert.ok(sec('privacy.html', 'input').includes(w), w);
  for (const w of ['percentage calculator', 'character counter', 'date calculator', 'loan calculator', 'QR code generator', 'Wi-Fi details', 'password in readable form']) assert.ok(sec('privacy-en.html', 'input').includes(w), w);
  assert.ok(sec('privacy.html', 'analytics').includes('Wi-Fi の接続情報') && sec('privacy-en.html', 'analytics').includes('Wi-Fi details'));
});

/* ---------------- 不具合のご連絡（フッター） ---------------- */
test('不具合のご連絡: 全 32 ページのフッターに、ポリシーと同じ連絡先・その言語の同じ文言で 1 か所だけ載せる', () => {
  const policyMail = read('privacy.html').match(/<dl class="policy-contact">[\s\S]*?href="(mailto:[^"]+)"/)[1];
  const variants = (l) => ['100kb', '200kb', '500kb', '1mb', '2mb', '3mb'].map((n) => l + 'compress-image-' + n + '/index.html');
  const alternatives = ['alternatives/ilovepdf/index.html', 'alternatives/tinypng/index.html'];
  const pages = { ja: ['index.html', 'privacy.html', ...Object.values(TOOL_PAGES.ja), ...variants(''), ...alternatives], en: ['en/index.html', 'privacy-en.html', ...Object.values(TOOL_PAGES.en), ...variants('en/')] };
  for (const lang of ['ja', 'en']) {
    assert.equal(pages[lang].length, lang === 'ja' ? 17 : 15);
    for (const f of pages[lang]) {
      const html = read(f);
      const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
      assert.equal((html.match(/class="footer-report"/g) || []).length, 1, f);
      const block = footer.match(/<div class="footer-report">([\s\S]*?)<\/div>/)[1];
      // 件名・本文などのパラメータは付けない（利用者の情報を自動で入れない）
      assert.deepEqual([...block.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), [policyMail], f);
      assert.equal(block.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
        [I18N[lang]['footer.report'], policyMail.replace('mailto:', ''), I18N[lang]['footer.reportNote']].join(' '), f);
      assert.doesNotMatch(block, /<(form|input|textarea|script)/, f);
    }
  }
});

/* ---------------- 画像ツール ---------------- */
test('画像ツール: 案内の上限・単位が実装と一致し、ポリシーにも記載', () => {
  assert.deepEqual([Img.LIMITS.fileBytes, Img.LIMITS.totalBytes, Img.LIMITS.files, Img.LIMITS.canvasPixels], [30e6, 200e6, 50, 16e6]);
  for (const s of [ja('img.formats'), en('img.formats')]) for (const w of ['30 MB', '200 MB', '50']) assert.ok(s.includes(w), s);
  assert.equal(Img.formatBytes(100000), '100 KB');
  assert.ok(ja('about.compress.1').includes('1,000 バイト') && en('about.compress.1').includes('1,000 bytes'));
  for (const [f, words] of [['privacy.html', ['画像のPDF変換', '画像圧縮', 'ファイル名']], ['privacy-en.html', ['image to PDF converter', 'image compressor', 'file names']]]) {
    const h = read(f);
    const a = h.indexOf('id="input"');
    for (const w of words) assert.ok(h.slice(a, h.indexOf('<h2', a + 1)).includes(w), f + ': ' + w);
  }
});

test('早見表: 2027年の月別営業日数が日数計算と一致する（日本語・英語）', () => {
  const cells = (html) => [...html.match(/<table class="alt-table biz-table">[\s\S]*?<\/table>/)[0].matchAll(/<tr><th scope="row">[^<]+<\/th><td>(\d+)<\/td>/g)].map((m) => Number(m[1]));
  const expected = [];
  for (let m = 1; m <= 12; m++) expected.push(DC.businessDays(DC.toDayNumber(2027, m, 1), DC.toDayNumber(2027, m, DC.daysInMonth(2027, m)), CAL).businessDays);
  expected.push(DC.businessDays(day('2027-01-01'), day('2027-12-31'), CAL).businessDays);
  for (const f of ['days/index.html', 'en/days/index.html']) assert.deepEqual(cells(read(f)), expected, f);
});

test('早見表: 割引後の価格が割引計算と一致する（日本語・英語）', () => {
  for (const f of ['percent/index.html', 'en/percent/index.html']) {
    const table = read(f).match(/<table class="alt-table calc-table">[\s\S]*?<\/table>/)[0];
    const rows = [...table.matchAll(/<tr><th scope="row">(\d+)%<\/th>(.*?)<\/tr>/g)];
    assert.equal(rows.length, 5, f);
    for (const [, rate, tds] of rows) {
      assert.deepEqual([...tds.matchAll(/<td>([^<]+)<\/td>/g)].map((m) => m[1]), [1000, 3000, 5000, 10000].map((p) => fmt(Calc.discount(p, Number(rate)).result)), f + ' ' + rate);
    }
  }
});
