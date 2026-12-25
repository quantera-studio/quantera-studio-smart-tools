/**
 * プライバシーポリシーの改定日（公開日に合わせて確定する仕組み）のテスト
 * 実行: node --test tests/policy-date.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { apply, isPending, FILES } = require('../scripts/set-policy-date.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('日英の改定日は、両方とも未確定（日付なし）か、両方とも同じ日付', () => {
  const [ja, en] = FILES.map(read);
  assert.equal(isPending(ja), isPending(en));
  const history = (h) => h.match(/<ul class="policy-history">([\s\S]*?)<\/ul>/)[1];
  const jaDates = [...history(ja).matchAll(/(\d{4})年(\d{1,2})月(\d{1,2})日/g)].map((m) => [+m[1], +m[2], +m[3]].join('-'));
  const enDates = [...history(en).matchAll(/([A-Z][a-z]+ \d{1,2}, \d{4})/g)].map((m) => { const d = new Date(m[1] + ' UTC'); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()].join('-'); });
  assert.deepEqual(jaDates, enDates);
  // 冒頭の日付は、改定履歴で確定している最初（制定）と最後（改定）の日付と一致する
  const headJa = [...ja.match(/<p class="policy-date">.*<\/p>/)[0].matchAll(/(\d{4})年(\d{1,2})月(\d{1,2})日/g)].map((m) => [+m[1], +m[2], +m[3]].join('-'));
  const headEn = [...en.match(/<p class="policy-date">.*<\/p>/)[0].matchAll(/([A-Z][a-z]+ \d{1,2}, \d{4})/g)].map((m) => { const d = new Date(m[1] + ' UTC'); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()].join('-'); });
  const expected = jaDates.length > 1 ? [jaDates[0], jaDates[jaDates.length - 1]] : jaDates;
  assert.deepEqual(headJa, expected);
  assert.deepEqual(headEn, expected);
  // 未確定の間は、公開済みの改定以外の日付を書かない（仮の日付を確定した日付のように見せない）。次の改定が決まったら公開済みの日付を足す
  if (isPending(ja)) assert.deepEqual(jaDates, ['2026-12-17', '2026-12-24', '2026-12-24']);
});

test('2 回目以降の改定でも、前の改定履歴を残したまま冒頭の改定日だけが新しくなる', () => {
  const ja = '<p class="policy-date">制定日：2026年12月17日（改定日：2026年12月24日）</p>\n<li>2026年12月24日：前回</li>\n<li data-policy-revision="pending">この変更の公開日：今回</li>';
  const en = '<p class="policy-date">Effective: December 17, 2026 (revised December 24, 2026)</p>\n<li>December 24, 2026: Last</li>\n<li data-policy-revision="pending">Release date of this change: This</li>';
  assert.equal(apply('privacy.html', ja, '2027-01-05'), '<p class="policy-date">制定日：2026年12月17日（改定日：2027年1月5日）</p>\n<li>2026年12月24日：前回</li>\n<li>2027年1月5日：今回</li>');
  assert.equal(apply('privacy-en.html', en, '2027-01-05'), '<p class="policy-date">Effective: December 17, 2026 (revised January 5, 2027)</p>\n<li>December 24, 2026: Last</li>\n<li>January 5, 2027: This</li>');
});

test('公開日を指定すると、日英とも冒頭と改定履歴の日付が確定する', () => {
  // 確定した後もテストできるよう、未確定の状態のサンプルで確認する
  const sample = {
    'privacy.html': '<p class="policy-date">制定日：2026年12月17日</p>\n<ul>\n  <!-- node scripts/set-policy-date.js -->\n  <li data-policy-revision="pending">この変更の公開日：更新</li>\n</ul>',
    'privacy-en.html': '<p class="policy-date">Effective: December 17, 2026</p>\n<ul>\n  <!-- node scripts/set-policy-date.js -->\n  <li data-policy-revision="pending">Release date of this change: Updated</li>\n</ul>'
  };
  assert.equal(apply('privacy.html', sample['privacy.html'], '2027-01-05'), '<p class="policy-date">制定日：2026年12月17日（改定日：2027年1月5日）</p>\n<ul>\n  <li>2027年1月5日：更新</li>\n</ul>');
  assert.equal(apply('privacy-en.html', sample['privacy-en.html'], '2027-01-05'), '<p class="policy-date">Effective: December 17, 2026 (revised January 5, 2027)</p>\n<ul>\n  <li>January 5, 2027: Updated</li>\n</ul>');
  for (const bad of ['', '2027-02-30', '2027/01/05', '27-1-5']) assert.throws(() => apply('privacy.html', sample['privacy.html'], bad), /YYYY-MM-DD/);
  // 2 回目（未確定の項目がない）は、確定した日付を上書きせずエラーにする
  const done = apply('privacy.html', sample['privacy.html'], '2027-01-05');
  assert.throws(() => apply('privacy.html', done, '2027-02-01'), /未確定/);
  // 実際のページが未確定なら、そのまま適用できる
  for (const f of FILES) if (isPending(read(f))) assert.ok(!isPending(apply(f, read(f), '2027-01-05')), f);
});
