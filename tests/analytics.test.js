/**
 * アクセス解析（GA4）と Cookie 同意の静的チェック
 *   - すべてのページで CSP が同じで、外部は Google アナリティクスの宛先だけ
 *   - consent.js / analytics.js が他のスクリプトより先に読み込まれる
 *   - 測定 ID・インラインスクリプトなし・問い合わせ先を勝手に作っていない
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PAGES = ['index.html', 'privacy.html', 'privacy-en.html'];
const csp = (html) => (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];

test('CSP は全ページ同じで、外部は Google アナリティクスだけ', () => {
  const list = PAGES.map((p) => csp(read(p)));
  list.forEach((c) => assert.strictEqual(c, list[0]));
  const d = Object.fromEntries(list[0].split(';').map((x) => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepStrictEqual(d['default-src'], ["'none'"]);
  assert.deepStrictEqual(d['script-src'], ["'self'", 'https://www.googletagmanager.com']);
  assert.deepStrictEqual(d['connect-src'], ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com']);
  assert.deepStrictEqual(d['img-src'], ["'self'", 'https://*.google-analytics.com', 'https://*.googletagmanager.com']);
  assert.deepStrictEqual(d['style-src'], ["'self'"]);
  assert.deepStrictEqual(d['form-action'], ["'none'"]);
  assert.ok(!list[0].includes('unsafe-inline') && !list[0].includes('unsafe-eval'));
});

test('HTML に Google のタグを直接書かず、consent.js → analytics.js を最初に読み込む', () => {
  PAGES.forEach((p) => {
    const html = read(p);
    assert.ok(!/googletagmanager\.com\/gtag/.test(html), p + ': gtag.js は同意後に JS から読み込む');
    const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(srcs.slice(0, 2), ['js/consent.js', 'js/analytics.js'], p);
    // インラインスクリプトは構造化データ（JSON-LD）のみ
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1]);
    inline.forEach((attrs) => assert.match(attrs, /type="application\/ld\+json"/, p));
    assert.match(html, /id="consent-banner"[^>]*hidden/, p + ': バナーは JS で表示する');
    assert.match(html, /data-consent-accept/, p);
    assert.match(html, /data-consent-reject/, p);
    assert.match(html, /data-consent-open hidden/, p);
  });
});

test('測定 ID と、送信する値が固定の一覧であること', () => {
  const js = read('js/analytics.js');
  assert.match(js, /var MEASUREMENT_ID = 'G-1TCVMQ1HCW';/);
  assert.ok(!/\.value\b/.test(js), 'analytics.js は入力欄の値を読まない');
  assert.ok(!/innerText|textContent|innerHTML/.test(js), 'analytics.js は画面の文字を読まない');
  // gtag('config') は 1 か所だけ（ページビューの重複防止）
  assert.strictEqual((js.match(/gtag\('config'/g) || []).length, 1);
  assert.match(js, /allow_google_signals: false/);
  assert.match(js, /ad_storage: 'denied'/);
});

test('各画面からの通知に入力値・結果を含めない', () => {
  ['js/app.js', 'js/text-counter.js', 'js/date-counter.js', 'js/tools-nav.js'].forEach((f) => {
    const js = read(f);
    const calls = [...js.matchAll(/new CustomEvent\('smart:(toolview|tooluse)', \{([\s\S]*?)\}\)\)/g)].map((m) => m[2]);
    assert.ok(calls.length > 0, f);
    calls.forEach((c) => assert.ok(!/\.value\b|values|result|\.view\b|input\.|textContent/.test(c), f + ': ' + c));
  });
});

test('プライバシーポリシー：日英とも運営者表示と問い合わせ先（メールアドレスのみ）があり、未完成の記載がない', () => {
  const ja = read('privacy.html');
  const en = read('privacy-en.html');
  assert.match(ja, /<html lang="ja">/);
  assert.match(en, /<html lang="en">/);
  [ja, en].forEach((h) => {
    // 掲載するメールアドレスは問い合わせ用の 1 つだけ
    const emails = [...new Set(h.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [])];
    assert.deepStrictEqual(emails, ['support@quanteraonline.com']);
    assert.match(h, /<a href="mailto:support@quanteraonline\.com">support@quanteraonline\.com<\/a>/);
    assert.match(h, /<dd>QUANTERA SMART TOOLS<\/dd>/);
    // 電話番号・住所などは掲載しない
    assert.ok(!/tel:|〒|\d{2,4}-\d{2,4}-\d{3,4}/.test(h), '電話番号・住所を掲載しない');
    assert.ok(!/TODO|FIXME|準備中|being prepared|未定|TBD/i.test(h), '未完成の記載が残っていない');
    assert.match(h, /_ga_1TCVMQ1HCW/);
    assert.match(h, /hreflang="ja"/);
    assert.match(h, /hreflang="en"/);
  });
});

test('プライバシーポリシー：日英の制定日が一致する', () => {
  const ja = read('privacy.html').match(/制定日：(\d{4})年(\d{1,2})月(\d{1,2})日/);
  const en = read('privacy-en.html').match(/Effective: ([A-Z][a-z]+) (\d{1,2}), (\d{4})/);
  assert.ok(ja && en);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.deepStrictEqual([+ja[1], +ja[2], +ja[3]], [+en[3], months.indexOf(en[1]) + 1, +en[2]]);
});

test('プライバシーポリシー：保有個人データに関する事項（氏名・住所は求めに応じて回答）を日英に記載', () => {
  const items = {
    'privacy.html': ['利用目的', '保管・管理', '第三者への提供', '運営者の氏名・住所', '遅滞なく回答', '開示等のご請求', '安全管理のために講じた措置', '苦情の申出先'],
    'privacy-en.html': ['Purpose of use', 'Storage and management', 'Provision to third parties', 'Operator’s name and address', 'without delay', 'Requests for disclosure', 'Security measures', 'Complaints']
  };
  for (const [f, words] of Object.entries(items)) {
    const h = read(f);
    const sec = h.slice(h.indexOf('id="personal-data"'), h.indexOf('<h2', h.indexOf('id="personal-data"') + 1));
    assert.ok(sec.length > 100, f + ': 保有個人データの章がある');
    words.forEach((w) => assert.ok(sec.includes(w), f + ': ' + w));
    // 見出し番号が 1 から連番
    const nums = [...h.matchAll(/<h2[^>]*>(\d+)\./g)].map((m) => +m[1]);
    assert.deepStrictEqual(nums, nums.map((_, i) => i + 1), f);
  }
});

test('プライバシーポリシー：日英で構成・リンク・問い合わせ先が一致する', () => {
  const ja = read('privacy.html');
  const en = read('privacy-en.html');
  const article = (h) => h.slice(h.indexOf('<article'), h.indexOf('</article>'));
  const shape = (h) => {
    const a = article(h);
    return {
      h2: [...a.matchAll(/<h2([^>]*)>(\d+)\./g)].map((m) => m[2] + m[1]),
      h3: (a.match(/<h3/g) || []).length,
      dt: (a.match(/<dt>/g) || []).length,
      li: (a.match(/<li>/g) || []).length,
      consent: (a.match(/data-consent-(accept|reject|state)/g) || []).join(),
      // 外部リンクは言語パラメータ（hl）以外が同じ
      links: [...a.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/\?hl=(ja|en)$/, '').replace(/^\.\/(\?lang=en)?$/, './'))
    };
  };
  assert.deepStrictEqual(shape(en), shape(ja));
  const nums = shape(ja).h2.map((x) => parseInt(x, 10));
  assert.deepStrictEqual(nums, nums.map((_, i) => i + 1), '章番号が 1 から連番');
  // 外部リンクは https の公式ページのみ、問い合わせ先は mailto の 1 種類
  const ext = shape(ja).links.filter((l) => /^(https?|mailto):/.test(l));
  assert.deepStrictEqual([...new Set(ext)].sort(), [
    'https://policies.google.com/privacy', 'https://policies.google.com/technologies/partner-sites', 'https://tools.google.com/dlpage/gaoptout', 'mailto:support@quanteraonline.com'
  ]);
});

test('プライバシーポリシー：保存する情報（Cookie・ローカルストレージ）が実装と一致する', () => {
  const key = read('js/consent.js').match(/var KEY = '([^']+)'/)[1];
  const id = read('js/analytics.js').match(/MEASUREMENT_ID = 'G-([A-Z0-9]+)'/)[1];
  ['privacy.html', 'privacy-en.html'].forEach((f) => {
    const h = read(f);
    const sec = h.slice(h.indexOf('id="storage"'), h.indexOf('<h2', h.indexOf('id="storage"') + 1));
    assert.ok(sec.includes('<code>' + key + '</code>'), f + ': ' + key);
    assert.ok(sec.includes('<code>_ga</code>') && sec.includes('<code>_ga_' + id + '</code>'), f);
  });
  // consent.js の再確認期間（365 日）とポリシーの「12 か月」
  assert.match(read('js/consent.js'), /var MAX_AGE_MS = 365 \* 24/);
});
