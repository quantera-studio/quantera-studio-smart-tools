/**
 * E2E: 文字数カウント（実ブラウザ操作）。実行: node tests/e2e/run.js
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL, shot, createChecker } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const URL = at('text-counter/');         // 文字数カウントのページ（日本語）
const URL_EN = at('en/text-counter/');   // 英語
const C = createChecker('text');
const check = C.check;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ja-JP', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));

  // --- 割合計算のページからツール切り替えのリンクで移動 ---
  await page.goto(at('percent/'));
  check('percent page: percent link current', (await page.getAttribute('[data-tool-link=percent]', 'aria-current')) === 'page');
  check('tool links are real page links', (await page.getAttribute('[data-tool-link=text-counter]', 'href')) === '/text-counter/');
  await Promise.all([page.waitForURL(URL), page.click('[data-tool-link=text-counter]')]);
  await page.waitForLoadState('networkidle');
  const reqAfterLoad = requests.length;

  const stat = (k) => page.textContent(`[data-count="${k}"]`);
  const stats = async () => ({
    chars: await stat('chars'), charsNoSpace: await stat('charsNoSpace'),
    words: await stat('words'), newlines: await stat('newlines')
  });
  const nextFrame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  check('text tool visible (only this tool on the page)', await page.isVisible('#tool-text-counter') && (await page.$$('#tool-percent, #tool-days')).length === 0);
  check('text link aria-current', (await page.getAttribute('[data-tool-link=text-counter]', 'aria-current')) === 'page');
  check('title ja text', (await page.title()) === '文字数カウント（空白・改行あり／なし、単語数）｜SMART TOOLS', await page.title());
  check('info panel for text', await page.isVisible('[data-tool-info=text-counter]') && (await page.$$('[data-tool-info=percent], [data-tool-info=days]')).length === 0);
  check('guide for text only', await page.isVisible('#guide-text') && (await page.$$('#guide-percent, #guide-days')).length === 0);
  check('breadcrumb', (await page.innerText('.breadcrumb')).replace(/\s+/g, ' ').includes('ホーム') && (await page.getAttribute('.breadcrumb a', 'href')) === '/');

  // --- 初期状態 ---
  check('initial zeros', JSON.stringify(await stats()) === JSON.stringify({ chars: '0', charsNoSpace: '0', words: '0', newlines: '0' }));
  check('buttons disabled when empty', await page.isDisabled('[data-text-copy]') && await page.isDisabled('[data-text-clear]'));

  // --- リアルタイム（1文字ずつ入力） ---
  await page.click('#text-input');
  await page.keyboard.type('Hello world');
  await nextFrame();
  let s = await stats();
  check('realtime typing en', s.chars === '11' && s.charsNoSpace === '10' && s.words === '2' && s.newlines === '0', s);
  check('buttons enabled', !(await page.isDisabled('[data-text-copy]')));

  // --- 日本語 ---
  await page.fill('#text-input', '今日は良い天気です。');
  await nextFrame();
  s = await stats();
  check('japanese', s.chars === '10' && s.charsNoSpace === '10' && s.words === '5', s);

  // --- 空白・改行（Enter キー） ---
  await page.fill('#text-input', '');
  await page.click('#text-input');
  await page.keyboard.type('a b');
  await page.keyboard.press('Enter');
  await page.keyboard.type('　c');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await nextFrame();
  s = await stats();
  check('spaces and newlines', s.chars === '8' && s.charsNoSpace === '3' && s.newlines === '3' && s.words === '3', s);

  // --- 絵文字・特殊文字 ---
  await page.fill('#text-input', '👨‍👩‍👧‍👦🇯🇵👍🏽❤️é𠮷');
  await nextFrame();
  s = await stats();
  check('emoji & special = 6', s.chars === '6' && s.charsNoSpace === '6', s);

  // --- XSS ---
  const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  await page.fill('#text-input', payload);
  await nextFrame();
  await page.waitForTimeout(200);
  check('no XSS execution', (await page.evaluate(() => window.__xss)) === undefined);
  check('no injected elements', (await page.$$('#tool-text-counter img, #tool-text-counter script')).length === 0);
  check('xss chars counted literally', (await stat('chars')) === String([...payload].length), await stat('chars'));

  // --- 長文（貼り付け） ---
  const longText = 'SMART TOOLSは便利です。😀\n'.repeat(10000);
  await page.evaluate((t) => navigator.clipboard.writeText(t), longText);
  await page.fill('#text-input', '');
  await page.focus('#text-input');
  const t0 = Date.now();
  await page.keyboard.press('Control+V');
  await page.waitForFunction(() => document.querySelector('[data-count=newlines]').textContent === '10,000', null, { timeout: 5000 });
  const elapsed = Date.now() - t0;
  s = await stats();
  check('long paste counts', s.chars === '190,000' && s.charsNoSpace === '170,000' && s.newlines === '10,000', s);
  check('long paste fast (<2s)', elapsed < 2000, elapsed);

  // --- コピー ---
  await page.fill('#text-input', 'コピー test 😀\n2行目');
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click('[data-text-copy]');
  await page.waitForTimeout(100);
  check('clipboard has text', (await page.evaluate(() => navigator.clipboard.readText())) === 'コピー test 😀\n2行目');
  check('copy status ja', (await page.textContent('[data-text-status]')) === 'テキストをコピーしました');

  // --- 全消去 ---
  await page.click('[data-text-clear]');
  check('cleared value', (await page.inputValue('#text-input')) === '');
  s = await stats();
  check('cleared stats', s.chars === '0' && s.words === '0' && s.newlines === '0', s);
  check('clear status', (await page.textContent('[data-text-status]')) === '入力内容を消去しました');
  check('focus back to textarea', await page.evaluate(() => document.activeElement.id) === 'text-input');
  check('buttons disabled after clear', await page.isDisabled('[data-text-clear]'));

  // --- 保存・通信していないこと（入力中） ---
  await page.fill('#text-input', 'Hello world 1234567');
  await nextFrame();
  let storage = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check('no storage', storage[0] === 0 && storage[1] === 0 && storage[2] === '', storage);
  check('no network after load', requests.length === reqAfterLoad, requests.slice(reqAfterLoad));

  // --- 言語切替（英語のページへ移動） ---
  await Promise.all([page.waitForURL(URL_EN), page.click('.lang-switch a[hreflang=en]')]);
  check('en heading', (await page.textContent('#text-tool-title')) === 'Character & Word Counter');
  check('en nav', (await page.textContent('[data-tool-link=text-counter]')).includes('Character Counter'));
  check('en nav links stay in English', (await page.getAttribute('[data-tool-link=days]', 'href')) === '/en/days/');
  check('en labels', (await page.textContent('.stat--primary dt')) === 'Characters (with spaces)');
  check('en placeholder', (await page.getAttribute('#text-input', 'placeholder')) === 'Type or paste your text here');
  check('en title for text tool', (await page.title()) === 'Character & Word Counter | SMART TOOLS', await page.title());
  check('en meta desc text', (await page.getAttribute('meta[name=description]', 'content')).startsWith('Free real-time'));
  check('input is not carried to the other page (not saved anywhere)', (await page.inputValue('#text-input')) === '');
  await page.fill('#text-input', 'Hello world 1234567');
  await page.click('[data-text-copy]');
  await page.waitForTimeout(100);
  check('en copy status', (await page.textContent('[data-text-status]')) === 'Text copied');
  check('en number format', (await stat('chars')) === '19');
  await page.screenshot({ path: shot('text-desktop-en.png'), fullPage: true });
  await Promise.all([page.waitForURL(URL), page.click('.lang-switch a[hreflang=ja]')]);
  check('back to ja', (await page.textContent('#text-tool-title')) === '文字数カウント' && (await page.title()).startsWith('文字数カウント'));

  // --- 割合計算へ移動 → 戻る ---
  await Promise.all([page.waitForURL(at('percent/')), page.click('[data-tool-link=percent]')]);
  await page.fill('#percent-value', '1000');
  await page.fill('#percent-rate', '20');
  await page.press('#percent-rate', 'Enter');
  check('percent still works', (await page.textContent('#panel-percent [data-out="main"]')) === '200');
  await page.goBack();
  await page.waitForURL(URL);
  check('back -> text page', await page.isVisible('#tool-text-counter') && (await page.title()).startsWith('文字数カウント'));
  storage = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check('still no storage', storage[0] === 0 && storage[1] === 0 && storage[2] === '', storage);

  // --- 英語のページを直接開く・旧 URL ---
  const p2 = await ctx.newPage();
  await p2.goto(URL_EN);
  check('direct /en/text-counter/', await p2.isVisible('#tool-text-counter') && (await p2.title()).startsWith('Character'));
  check('direct link no scroll', (await p2.evaluate(() => window.scrollY)) === 0);
  const p3 = await ctx.newPage();
  await p3.goto(at('?lang=en#text-counter'));
  await p3.waitForURL(URL_EN);
  check('old URL ?lang=en#text-counter -> /en/text-counter/', p3.url() === URL_EN, p3.url());
  await p3.goto(at('#text-counter'));
  await p3.waitForURL(URL);
  check('old URL #text-counter -> /text-counter/', p3.url() === URL, p3.url());

  // --- キーボード操作（ツール切り替えのリンクで移動） ---
  const p4 = await ctx.newPage();
  await p4.goto(at('percent/'));
  await p4.focus('[data-tool-link=percent]');
  await p4.keyboard.press('Tab');
  await Promise.all([p4.waitForURL(URL), p4.keyboard.press('Enter')]);
  check('keyboard activates nav', await p4.isVisible('#tool-text-counter'));

  // --- スマートフォン ---
  const mctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'ja-JP' });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => errors.push('mobile ' + e.message));
  await mp.goto(URL);
  await mp.fill('#text-input', '今日は良い天気です。\nHello 👋');
  await mp.waitForTimeout(100);
  check('mobile counts', (await mp.textContent('[data-count=chars]')) === '18', await mp.textContent('[data-count=chars]'));
  check('mobile no horizontal overflow', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
  const cols = await mp.evaluate(() => getComputedStyle(document.querySelector('.stats')).gridTemplateColumns.split(' ').length);
  check('mobile stats 2 columns', cols === 2, cols);
  const tapOk = await mp.evaluate(() => [...document.querySelectorAll('.tool-link, [data-text-copy], [data-text-clear]')].every((e) => e.getBoundingClientRect().height >= 44));
  check('mobile tap targets >= 44px', tapOk);
  await mp.screenshot({ path: shot('text-mobile-ja.png'), fullPage: true });

  // デスクトップ日本語のスクリーンショット
  const dp = await ctx.newPage();
  await dp.setViewportSize({ width: 1280, height: 900 });
  await dp.goto(URL);
  await dp.fill('#text-input', '今日は良い天気です。\nSMART TOOLS で文字数をカウント 👨‍👩‍👧‍👦🇯🇵');
  await dp.waitForTimeout(400);
  await dp.screenshot({ path: shot('text-desktop-ja.png') });

  check('no console/page errors', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
