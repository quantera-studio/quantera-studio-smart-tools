/**
 * E2E: 文字数カウント（実ブラウザ操作）。実行: node tests/e2e/run.js
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL: URL, shot, createChecker } = require('./lib');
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

  await page.goto(URL);
  await page.waitForLoadState('networkidle');
  const reqAfterLoad = requests.length;

  const stat = (k) => page.textContent(`[data-count="${k}"]`);
  const stats = async () => ({
    chars: await stat('chars'), charsNoSpace: await stat('charsNoSpace'),
    words: await stat('words'), newlines: await stat('newlines')
  });
  const nextFrame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  // --- 切り替え ---
  check('default shows percent', await page.isVisible('#tool-percent') && !(await page.isVisible('#tool-text-counter')));
  check('percent link current', (await page.getAttribute('[data-tool-link=percent]', 'aria-current')) === 'page');
  await page.click('[data-tool-link=text-counter]');
  check('text tool visible', await page.isVisible('#tool-text-counter') && !(await page.isVisible('#tool-percent')));
  check('url hash #text-counter', page.url().endsWith('#text-counter'), page.url());
  check('text link aria-current', (await page.getAttribute('[data-tool-link=text-counter]', 'aria-current')) === 'page');
  check('title ja text', (await page.title()).startsWith('文字数カウント'), await page.title());
  check('info panel switched', await page.isVisible('[data-tool-info=text-counter]') && !(await page.isVisible('[data-tool-info=percent]')));
  check('scroll not jumped', (await page.evaluate(() => window.scrollY)) === 0);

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

  // --- 言語切替 ---
  await page.fill('#text-input', 'Hello world 1234567');
  await nextFrame();
  await page.click('.lang-btn[data-lang=en]');
  check('en heading', (await page.textContent('#text-tool-title')) === 'Character Counter');
  check('en nav', (await page.textContent('[data-tool-link=text-counter]')).includes('Character Counter'));
  check('en labels', (await page.textContent('[data-count=chars]', { strict: false })) && (await page.textContent('.stat--primary dt')) === 'Characters (with spaces)');
  check('en placeholder', (await page.getAttribute('#text-input', 'placeholder')) === 'Type or paste your text here');
  check('en title for text tool', (await page.title()).startsWith('Character Counter'), await page.title());
  check('en meta desc text', (await page.getAttribute('meta[name=description]', 'content')).startsWith('Free real-time'));
  check('text kept on lang switch', (await page.inputValue('#text-input')) === 'Hello world 1234567');
  check('url keeps hash + lang', page.url().includes('lang=en') && page.url().endsWith('#text-counter'), page.url());
  await page.click('[data-text-copy]');
  await page.waitForTimeout(100);
  check('en copy status', (await page.textContent('[data-text-status]')) === 'Text copied');
  await page.screenshot({ path: shot('text-desktop-en.png'), fullPage: true });
  await page.click('.lang-btn[data-lang=ja]');
  check('back to ja', (await page.textContent('#text-tool-title')) === '文字数カウント' && (await page.title()).startsWith('文字数カウント'));

  // --- 戻るボタン / 割合計算に戻る ---
  await page.goBack();
  await page.waitForTimeout(100);
  check('back -> percent', await page.isVisible('#tool-percent') && !(await page.isVisible('#tool-text-counter')));
  check('title back to percent', (await page.title()) === '無料オンラインツール｜パーセント計算・文字数カウント・日付計算', await page.title());
  await page.fill('#percent-value', '1000');
  await page.fill('#percent-rate', '20');
  await page.press('#percent-rate', 'Enter');
  check('percent still works', (await page.textContent('#panel-percent [data-out="main"]')) === '200');
  await page.click('[data-tool-link=text-counter]');
  check('text kept across tool switch (memory only)', (await page.inputValue('#text-input')) === 'Hello world 1234567');
  await page.click('[data-tool-link=percent]');
  check('percent result kept', (await page.textContent('#panel-percent [data-out="main"]')) === '200');

  // --- 保存・通信していないこと ---
  const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check('no storage', storage[0] === 0 && storage[1] === 0 && storage[2] === '', storage);
  check('no network after load', requests.length === reqAfterLoad, requests.slice(reqAfterLoad));

  // --- 直接 #text-counter で開く ---
  const p2 = await ctx.newPage();
  await p2.goto(URL + '?lang=en#text-counter');
  check('direct link opens text tool', await p2.isVisible('#tool-text-counter') && (await p2.title()).startsWith('Character Counter'));
  check('direct link no scroll', (await p2.evaluate(() => window.scrollY)) === 0);
  const p3 = await ctx.newPage();
  await p3.goto(URL + '#unknown');
  check('unknown hash falls back to percent', await p3.isVisible('#tool-percent'));

  // --- キーボード操作 ---
  const p4 = await ctx.newPage();
  await p4.goto(URL);
  await p4.focus('[data-tool-link=percent]');
  await p4.keyboard.press('Tab');
  await p4.keyboard.press('Enter');
  check('keyboard activates nav', await p4.isVisible('#tool-text-counter'));

  // --- スマートフォン ---
  const mctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'ja-JP' });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => errors.push('mobile ' + e.message));
  await mp.goto(URL + '#text-counter');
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
  await dp.goto(URL + '#text-counter');
  await dp.fill('#text-input', '今日は良い天気です。\nSMART TOOLS で文字数をカウント 👨‍👩‍👧‍👦🇯🇵');
  await dp.waitForTimeout(400);
  await dp.screenshot({ path: shot('text-desktop-ja.png') });

  check('no console/page errors', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
