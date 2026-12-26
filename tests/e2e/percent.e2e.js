/**
 * E2E: 割合計算（実ブラウザ操作）。実行: node tests/e2e/run.js
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL, shot, createChecker } = require('./lib');
const URL = new globalThis.URL('percent/', BASE_URL).href;          // 割合計算のページ（日本語）
const URL_EN = new globalThis.URL('en/percent/', BASE_URL).href;    // 英語
const C = createChecker('percent');
const check = C.check;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ja-JP' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', (r) => errors.push('reqfail ' + r.url()));

  await page.goto(URL);
  const main = (p) => page.textContent(`#panel-${p} [data-out="main"]`);
  const formula = (p) => page.textContent(`#panel-${p} [data-out="formula"]`);
  const err = (id) => page.textContent(`#${id}-err`);

  // ① 割合: Enter キーで計算
  await page.fill('#percent-value', '1000');
  await page.fill('#percent-rate', '20');
  await page.press('#percent-rate', 'Enter');
  check('1000の20% = 200 (Enter)', (await main('percent')) === '200', await main('percent'));
  check('formula ja', (await formula('percent')) === '1,000 の 20% = 200', await formula('percent'));
  check('no navigation on submit', page.url() === URL, page.url());

  // ② 割引: タブ切り替え
  await page.click('#tab-discount');
  check('discount panel visible', await page.isVisible('#panel-discount'));
  check('percent panel hidden', !(await page.isVisible('#panel-percent')));
  await page.fill('#discount-price', '5000');
  await page.fill('#discount-rate', '30');
  await page.click('#panel-discount button[type=submit]');
  check('5000の30%引き = 3500', (await main('discount')) === '3,500', await main('discount'));
  check('saved 1500', (await page.textContent('#panel-discount [data-out="saved"]')) === '1,500');

  // ③ 増減率
  await page.click('#tab-change');
  await page.fill('#change-before', '800');
  await page.fill('#change-after', '1000');
  await page.press('#change-after', 'Enter');
  check('800→1000 = +25%', (await main('change')) === '+25%', await main('change'));
  check('tone up', await page.$eval('#panel-change .result', (e) => e.classList.contains('tone-up')));
  await page.fill('#change-before', '1000');
  await page.fill('#change-after', '800');
  await page.press('#change-before', 'Enter');
  check('1000→800 = -20%', (await main('change')) === '-20%', await main('change'));
  check('formula decrease', (await formula('change')).includes('減少'), await formula('change'));
  await page.screenshot({ path: shot('desktop-ja.png'), fullPage: true });

  // 境界: 変更前 0
  await page.fill('#change-before', '0');
  await page.press('#change-before', 'Enter');
  check('before=0 error', (await err('change-before')).includes('0 の場合'), await err('change-before'));
  check('aria-invalid set', (await page.getAttribute('#change-before', 'aria-invalid')) === 'true');
  check('result cleared on error', (await main('change')) === '—');
  check('focus moved to invalid', await page.evaluate(() => document.activeElement.id) === 'change-before');
  await page.type('#change-before', '5');
  check('error cleared on input', (await err('change-before')) === '');

  // 未入力 / 不正値
  await page.click('#panel-change button[type=reset]');
  await page.waitForTimeout(50);
  check('reset clears inputs', (await page.inputValue('#change-before')) === '' && (await page.inputValue('#change-after')) === '');
  check('reset clears result', (await main('change')) === '—');
  await page.press('#change-before', 'Enter');
  check('empty error both', (await err('change-before')).includes('入力してください') && (await err('change-after')).includes('入力してください'));
  await page.fill('#change-before', 'abc');
  await page.fill('#change-after', '10');
  await page.press('#change-after', 'Enter');
  check('invalid error', (await err('change-before')).includes('数値を入力'), await err('change-before'));

  // 割引の範囲外・負数
  await page.click('#tab-discount');
  await page.fill('#discount-price', '-100');
  await page.fill('#discount-rate', '10');
  await page.press('#discount-rate', 'Enter');
  check('negative price error', (await err('discount-price')).includes('0 以上'), await err('discount-price'));
  await page.fill('#discount-price', '100');
  await page.fill('#discount-rate', '150');
  await page.press('#discount-rate', 'Enter');
  check('rate>100 error', (await err('discount-rate')).includes('0〜100'), await err('discount-rate'));
  // 小数・全角・カンマ
  await page.fill('#discount-price', '１，９８０');
  await page.fill('#discount-rate', '12.5');
  await page.press('#discount-rate', 'Enter');
  check('fullwidth + decimal discount', (await main('discount')) === '1,732.5', await main('discount'));

  // 小数の割合
  await page.click('#tab-percent');
  await page.fill('#percent-value', '0.1');
  await page.fill('#percent-rate', '30');
  await page.press('#percent-rate', 'Enter');
  check('0.1の30% = 0.03 (no float noise)', (await main('percent')) === '0.03', await main('percent'));
  await page.fill('#percent-value', '-50');
  await page.fill('#percent-rate', '10');
  await page.press('#percent-rate', 'Enter');
  check('negative percent', (await main('percent')) === '-5', await main('percent'));

  // タブのキーボード操作
  await page.focus('#tab-percent');
  await page.keyboard.press('ArrowRight');
  check('ArrowRight moves tab', await page.evaluate(() => document.activeElement.id) === 'tab-discount' && await page.isVisible('#panel-discount'));
  await page.keyboard.press('End');
  check('End -> last tab', await page.evaluate(() => document.activeElement.id) === 'tab-change');
  await page.keyboard.press('ArrowRight');
  check('wrap to first', await page.evaluate(() => document.activeElement.id) === 'tab-percent');

  // 英語のページへ移動（言語の切り替えは通常のリンク。URL は /en/percent/）
  await Promise.all([page.waitForURL(URL_EN), page.click('.lang-switch a[hreflang=en]')]);
  check('html lang=en', (await page.getAttribute('html', 'lang')) === 'en');
  check('title en', (await page.title()) === 'Percentage Calculator (Discount & Percent Change) | SMART TOOLS', await page.title());
  check('heading en', (await page.textContent('#tool-title')) === 'Percentage Calculator');
  check('tab en', (await page.textContent('#tab-change')) === 'Change');
  check('formula placeholder en', (await formula('percent')) === 'Enter values and press “Calculate”', await formula('percent'));
  check('EN link is current', (await page.getAttribute('.lang-switch a[lang=en]', 'aria-current')) === 'page');
  check('meta desc en', (await page.getAttribute('meta[name=description]', 'content')).startsWith('Free percentage calculator'));
  await page.fill('#percent-value', '-50');
  await page.fill('#percent-rate', '10');
  await page.press('#percent-rate', 'Enter');
  check('formula en', (await formula('percent')) === '10% of -50 = -5', await formula('percent'));
  await page.click('#tab-discount');
  await page.fill('#discount-rate', '');
  await page.press('#discount-rate', 'Enter');
  check('error en', (await err('discount-rate')) === 'Please enter a value.', await err('discount-rate'));
  await page.screenshot({ path: shot('desktop-en.png'), fullPage: true });
  // 表示中の言語のリンクを押しても読み込み直さない（入力が消えない）
  await page.click('.lang-switch a[lang=en]');
  check('current language link keeps the page', (await err('discount-rate')) === 'Please enter a value.' && page.url() === URL_EN);
  await Promise.all([page.waitForURL(URL), page.click('.lang-switch a[hreflang=ja]')]);
  check('back to ja page', (await page.getAttribute('html', 'lang')) === 'ja' && (await page.textContent('#tool-title')) === 'パーセント計算（割合計算）');
  await page.click('#tab-discount');
  await page.press('#discount-rate', 'Enter');
  check('error ja', (await err('discount-rate')) === '値を入力してください。', await err('discount-rate'));

  // データを保存していないこと
  const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check('no storage/cookies', storage[0] === 0 && storage[1] === 0 && storage[2] === '', storage);

  // 英語のページを直接開く
  const p2 = await ctx.newPage();
  await p2.goto(URL_EN);
  check('/en/percent/ initial', (await p2.textContent('#tab-percent')) === 'Percent');
  // ブラウザの言語設定で自動的に切り替えない（日本語のページは日本語のまま）
  const ctxEn = await browser.newContext({ locale: 'en-US' });
  const p3 = await ctxEn.newPage();
  await p3.goto(URL);
  check('no auto-detect: ja page stays ja for en-US browser', (await p3.getAttribute('html', 'lang')) === 'ja' && (await p3.textContent('#tab-percent')) === '割合');

  // スマートフォン
  const mctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'ja-JP' });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => errors.push('mobile ' + e.message));
  await mp.goto(URL);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check('mobile no horizontal overflow', !overflow);
  await mp.fill('#percent-value', '1000');
  await mp.fill('#percent-rate', '20');
  await mp.press('#percent-rate', 'Enter');
  check('mobile calc', (await mp.textContent('#panel-percent [data-out="main"]')) === '200');
  await mp.screenshot({ path: shot('mobile-ja.png'), fullPage: true });

  check('no console/page errors', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
