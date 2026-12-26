/**
 * E2E: 日数計算（実ブラウザ操作）。実行: node tests/e2e/run.js
 */
'use strict';
const { chromium, devices } = require('playwright');
const NOW = new Date('2026-12-14T23:59:30+09:00'); // 東京時間 2026-12-14(月) 23:59:30
const { BASE_URL, shot, createChecker } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const URL = at('days/');          // 日数計算のページ（日本語）
const URL_EN = at('en/days/');    // 英語
const C = createChecker('days');
const check = C.check;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.clock.install({ time: NOW });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => requests.push(r.url()));
  // トップページ（ツール一覧）のカードから移動
  await page.goto(at(''));
  await Promise.all([page.waitForURL(URL), page.click('[data-tool-card=days]')]);
  await page.waitForLoadState('networkidle');
  const reqAfterLoad = requests.length;

  const P = (mode) => `#days-panel-${mode}`;
  const main = (m) => page.textContent(`${P(m)} [data-out="main"]`);
  const formula = (m) => page.textContent(`${P(m)} [data-out="formula"]`);
  const sub = (m) => page.textContent(`${P(m)} [data-out="sub"]`);
  const notes = (m) => page.textContent(`${P(m)} [data-out="notes"]`);
  const warn = (m) => page.textContent(`${P(m)} [data-out="warn"]`);
  const err = (id) => page.textContent(`#${id}-err`);
  const set = async (id, v) => { await page.fill('#' + id, v); };

  // --- ツール切り替え ---
  check('7 nav links', (await page.$$('[data-tool-link]')).length === 7);
  check('days link current', (await page.getAttribute('[data-tool-link=days]', 'aria-current')) === 'page');
  check('days tool visible (only this tool)', await page.isVisible('#tool-days') && (await page.$$('#tool-percent, #tool-text-counter')).length === 0);
  check('title ja', (await page.title()) === '日付計算・日数計算（期間・あと何日・営業日）｜SMART TOOLS', await page.title());
  check('info panel days', await page.isVisible('[data-tool-info=days]') && (await page.$$('[data-tool-info=percent]')).length === 0);
  check('holiday data loaded on this page', (await page.$$eval('script[src]', (e) => e.map((x) => x.getAttribute('src')))).includes('/js/holidays-jp.js'));
  check('placeholder before input', (await main('between')) === '—' && (await formula('between')).includes('自動で計算'));
  check('no error before touching', (await err('days-between-start')) === '');

  // --- A. 期間 ---
  await set('days-between-start', '2026-12-14');
  await set('days-between-end', '2026-12-14');
  check('A same date 0日', (await main('between')) === '0日', await main('between'));
  check('A same date inclusive 1日', (await sub('between')).includes('両方含む1日'), await sub('between'));
  await set('days-between-end', '2026-12-15');
  check('A 1 day', (await main('between')) === '1日' && (await sub('between')).includes('2日'));
  await set('days-between-start', '2026-01-01'); await set('days-between-end', '2026-01-31');
  check('A Jan 1-31 = 30 / 31', (await main('between')) === '30日' && (await sub('between')).includes('両方含む31日'), await sub('between'));
  check('A formula with weekdays', (await formula('between')) === '2026年1月1日(木) → 2026年1月31日(土)', await formula('between'));
  check('A weeks', (await sub('between')).includes('4週と2日'), await sub('between'));
  await set('days-between-start', '2026-01-31'); await set('days-between-end', '2026-03-01');
  check('A month crossing (non-leap Feb)', (await main('between')) === '29日', await main('between'));
  await set('days-between-start', '2024-01-31'); await set('days-between-end', '2024-03-01');
  check('A month crossing (leap Feb)', (await main('between')) === '30日', await main('between'));
  await set('days-between-start', '2024-02-29'); await set('days-between-end', '2025-02-28');
  check('A from Feb 29', (await main('between')) === '365日', await main('between'));
  await set('days-between-start', '2026-12-31'); await set('days-between-end', '2027-01-01');
  check('A year crossing', (await main('between')) === '1日');
  await set('days-between-start', '2026-01-01'); await set('days-between-end', '2026-01-08');
  check('A exactly 1 week', (await sub('between')).includes('ちょうど1週'), await sub('between'));
  await set('days-between-start', '2026-01-31'); await set('days-between-end', '2026-01-01');
  check('A reversed -> 30日', (await main('between')) === '30日');
  check('A reversed note', (await notes('between')).includes('入れ替えて'), await notes('between'));
  check('A reversed formula ordered', (await formula('between')).startsWith('2026年1月1日'), await formula('between'));

  // コピー
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click(`${P('between')} [data-copy]`);
  await page.waitForTimeout(50);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check('A copy text', clip.includes('日数の差（開始日を含まない）: 30日') && clip.includes('2026年1月1日(木) → 2026年1月31日(土)') && clip.includes('両方含む: 31日'), clip);
  check('A copy feedback', (await page.textContent(`${P('between')} [data-copy]`)) === 'コピーしました');

  // 今日ボタン
  await page.click(`${P('between')} [data-set-today=end]`);
  check('today button fills date', (await page.inputValue('#days-between-end')) === '2026-12-14', await page.inputValue('#days-between-end'));

  // 未入力エラー（入力して消す）
  await page.fill('#days-between-end', '');
  await page.dispatchEvent('#days-between-end', 'change');
  check('A empty error', (await err('days-between-end')) === '日付を選択してください。', await err('days-between-end'));
  check('A empty -> placeholder result', (await main('between')) === '—');
  check('A aria-invalid', (await page.getAttribute('#days-between-end', 'aria-invalid')) === 'true');

  // 不正な日付: ① 範囲外の年をキー入力 → エラー表示・結果クリア
  await page.fill('#days-between-start', '2026-01-01');
  await page.click('#days-between-end');
  await page.keyboard.type('20260229');
  await page.dispatchEvent('#days-between-end', 'change');
  const typed = await page.inputValue('#days-between-end');
  check('A out-of-range year error', typed !== '' && (await err('days-between-end')).includes('1000年1月1日〜9999年12月31日'), [typed, await err('days-between-end')]);
  check('A out-of-range -> no result', (await main('between')) === '—');
  // ② 存在しない日付（2026-02-29）は日付欄に保持されない
  const kept = await page.evaluate(() => { const i = document.getElementById('days-between-end'); i.value = '2026-02-29'; return i.value; });
  check('A 2026-02-29 cannot be set', kept === '');

  // リセット
  await page.click(`${P('between')} button[type=reset]`);
  await page.waitForTimeout(50);
  check('A reset clears inputs', (await page.inputValue('#days-between-start')) === '' && (await page.inputValue('#days-between-end')) === '');
  check('A reset clears result & errors', (await main('between')) === '—' && (await err('days-between-end')) === '');
  check('A reset focus', await page.evaluate(() => document.activeElement.id) === 'days-between-start');

  // --- サブタブのキーボード操作 ---
  await page.focus('#days-tab-between');
  await page.keyboard.press('ArrowRight');
  check('tab ArrowRight -> until', await page.isVisible(P('until')) && !(await page.isVisible(P('between'))));

  // --- B. あと何日 ---
  check('B today shown', (await page.textContent(`${P('until')} [data-days-today]`)) === '2026年12月14日(月)');
  await set('days-until-target', '2026-12-14');
  check('B today -> 今日です', (await main('until')) === '今日です', await main('until'));
  await set('days-until-target', '2026-12-15');
  check('B tomorrow -> あと1日', (await main('until')) === 'あと1日');
  await set('days-until-target', '2026-12-31');
  check('B future -> あと17日', (await main('until')) === 'あと17日');
  await set('days-until-target', '2027-01-01');
  check('B next year -> あと18日', (await main('until')) === 'あと18日');
  await set('days-until-target', '2026-12-01');
  check('B past -> 13日経過', (await main('until')) === '13日経過', await main('until'));
  check('B past note', (await notes('until')).includes('過ぎています'));

  // 日付の変わり目（23:59:30 → 翌日）で自動更新
  await set('days-until-target', '2026-12-31');
  await page.clock.runFor(90 * 1000);
  check('B midnight rollover -> あと16日', (await main('until')) === 'あと16日', await main('until'));
  check('B today label updated', (await page.textContent(`${P('until')} [data-days-today]`)) === '2026年12月15日(火)');

  // --- C. 経過日数（今日 = 2026-12-15） ---
  await page.click('#days-tab-since');
  await set('days-since-base', '2026-12-01');
  check('C past -> 14日経過', (await main('since')) === '14日経過', await main('since'));
  check('C ordinal 15日目', (await sub('since')).includes('今日は15日目'), await sub('since'));
  await set('days-since-base', '2026-12-15');
  check('C today', (await main('since')) === '今日が基準日です' && (await sub('since')).includes('今日は1日目'));
  await set('days-since-base', '2026-12-25');
  check('C future -> あと10日', (await main('since')) === 'あと10日', await main('since'));
  check('C future note', (await notes('since')).includes('未来の日付'));
  await set('days-since-base', '2024-02-29');
  check('C leap day base', (await main('since')) === '1,020日経過', await main('since'));

  // --- D. 営業日 ---
  await page.click('#days-tab-business');
  check('D holidays checked by default', await page.isChecked(`${P('business')} input[name=holidays]`));
  check('D data range shown', (await page.textContent(`${P('business')} [data-holiday-range]`)) === '1970–2027');
  await set('days-business-start', '2026-12-07'); await set('days-business-end', '2026-12-20');
  check('D weekends only (no holidays) = 10', (await main('business')) === '10営業日', await main('business'));
  check('D rows', (await sub('business')).includes('期間の日数（両端を含む）14日') && (await sub('business')).includes('土曜・日曜4日'), await sub('business'));
  await set('days-business-start', '2026-05-01'); await set('days-business-end', '2026-05-31');
  check('D May 2026 with holidays = 18', (await main('business')) === '18営業日', await main('business'));
  check('D holiday rows', (await sub('business')).includes('祝日（平日分）3日'));
  await page.click(`${P('business')} summary`);
  const list = await page.$$eval(`${P('business')} [data-out=holidays] li`, (e) => e.map((x) => x.textContent));
  check('D holiday list', list.length === 3 && list[0].includes('みどりの日') && list[2].includes('振替休日'), list);
  await page.uncheck(`${P('business')} input[name=holidays]`);
  check('D unchecked = 21', (await main('business')) === '21営業日', await main('business'));
  check('D unchecked warning', (await warn('business')).includes('祝日は除外していません'), await warn('business'));
  await page.check(`${P('business')} input[name=holidays]`);
  check('D warning gone', !(await page.isVisible(`${P('business')} [data-out=warn]`)));
  await set('days-business-start', '2026-12-28'); await set('days-business-end', '2027-01-05');
  check('D year end = 6', (await main('business')) === '6営業日', await main('business'));
  await set('days-business-start', '2027-12-01'); await set('days-business-end', '2028-01-31');
  check('D uncovered warning', (await warn('business')).includes('収録範囲外') && (await warn('business')).includes('2028年1月1日'), await warn('business'));
  await set('days-business-start', '2026-12-13'); await set('days-business-end', '2026-12-13');
  check('D single Sunday = 0', (await main('business')) === '0営業日');
  await set('days-business-start', '2026-12-31'); await set('days-business-end', '2026-12-01');
  check('D reversed', (await main('business')) === '23営業日' && (await notes('business')).includes('入れ替えて'), await main('business'));
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.click(`${P('business')} [data-copy]`);
  await page.waitForTimeout(50);
  check('D copy', (await page.evaluate(() => navigator.clipboard.readText())).includes('営業日数（開始日・終了日を含む）: 23営業日'));
  await page.click(`${P('business')} button[type=reset]`);
  await page.waitForTimeout(50);
  check('D reset (checkbox back to checked)', (await page.inputValue('#days-business-start')) === '' && await page.isChecked(`${P('business')} input[name=holidays]`) && (await main('business')) === '—');

  // --- 保存・通信なし（ページ内の操作） ---
  const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
  check('no storage', storage[0] === 0 && storage[1] === 0 && storage[2] === '', storage);
  check('no network after load', requests.length === reqAfterLoad, requests.slice(reqAfterLoad));

  // --- 英語のページへ移動 ---
  await Promise.all([page.waitForURL(URL_EN), page.click('.lang-switch a[hreflang=en]')]);
  check('EN title', (await page.title()) === 'Date Calculator & Business Day Counter | SMART TOOLS', await page.title());
  check('EN heading', (await page.textContent('#days-tool-title')) === 'Date Calculator');
  check('EN nav', (await page.textContent('[data-tool-link=days]')).includes('Days'));
  check('EN tabs', (await page.textContent('#days-tab-business')) === 'Business');
  check('EN placeholder before input', (await formula('between')) === 'Pick dates and the result updates automatically', await formula('between'));
  await page.click('#days-tab-business');
  await set('days-business-start', '2026-05-01'); await set('days-business-end', '2026-05-31');
  check('EN business result', (await main('business')) === '18 business days', await main('business'));
  check('EN date format', (await formula('business')) === 'Fri, May 1, 2026 → Sun, May 31, 2026', await formula('business'));
  check('EN holiday names', (await page.textContent(`${P('business')} [data-out=holidays]`)).includes('Greenery Day'));
  await page.click('#days-tab-between');
  await set('days-between-start', '2026-01-01'); await set('days-between-end', '2026-01-02');
  check('EN singular day', (await main('between')) === '1 day', await main('between'));
  await set('days-between-end', '2026-01-31');
  check('EN plural + inclusive', (await main('between')) === '30 days' && (await sub('between')).includes('31 days'), await sub('between'));
  await page.click('#days-tab-until');
  await set('days-until-target', '2026-12-31');
  check('EN until', (await main('until')) === '16 days to go', await main('until'));
  await page.fill('#days-until-target', '');
  await page.dispatchEvent('#days-until-target', 'change');
  check('EN error', (await err('days-until-target')) === 'Please select a date.', await err('days-until-target'));
  await page.screenshot({ path: shot('days-desktop-en.png'), fullPage: true });
  await Promise.all([page.waitForURL(URL), page.click('.lang-switch a[hreflang=ja]')]);
  check('back to JA page', (await page.textContent('#days-tool-title')) === '日付計算・日数計算' && (await formula('between')).includes('自動で計算'));

  // --- 他のツールのページも動くこと ---
  await Promise.all([page.waitForURL(at('percent/')), page.click('[data-tool-link=percent]')]);
  await page.fill('#percent-value', '1000'); await page.fill('#percent-rate', '20'); await page.press('#percent-rate', 'Enter');
  check('percent still works', (await page.textContent('#panel-percent [data-out="main"]')) === '200');
  await page.click('#tab-change');
  check('percent tabs still work', await page.isVisible('#panel-change'));
  await Promise.all([page.waitForURL(at('text-counter/')), page.click('[data-tool-link=text-counter]')]);
  await page.fill('#text-input', 'Hello 👋');
  await page.waitForTimeout(50);
  check('text counter still works', (await page.textContent('[data-count=chars]')) === '7');
  await Promise.all([page.waitForURL(URL), page.click('[data-tool-link=days]')]);
  check('days page again', await page.isVisible('#tool-days'));

  // --- 直リンク & 別タイムゾーン ---
  const ctxLA = await browser.newContext({ locale: 'en-US', timezoneId: 'America/Los_Angeles' });
  await ctxLA.clock.install({ time: new Date('2026-12-14T07:30:00Z') }); // LA では 12/13 23:30
  const pLA = await ctxLA.newPage();
  await pLA.goto(at('?lang=en#days'));
  await pLA.waitForURL(URL_EN);
  check('old URL ?lang=en#days -> /en/days/', await pLA.isVisible('#tool-days') && pLA.url() === URL_EN, pLA.url());
  check('LA today = Dec 13', (await pLA.textContent('#days-panel-until [data-days-today]')) === 'Sun, Dec 13, 2026', await pLA.textContent('#days-panel-until [data-days-today]'));
  await pLA.click('#days-tab-between');
  await pLA.fill('#days-between-start', '2026-03-01'); await pLA.fill('#days-between-end', '2026-11-30'); // DST をまたぐ
  check('LA across DST = 274', (await pLA.textContent('#days-panel-between [data-out="main"]')) === '274 days');

  // --- スマートフォン ---
  for (const dev of ['iPhone 13', 'iPhone SE']) {
    const mctx = await browser.newContext({ ...devices[dev], locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
    await mctx.clock.install({ time: NOW });
    const mp = await mctx.newPage();
    mp.on('pageerror', (e) => errors.push(dev + ' ' + e.message));
    await mp.goto(URL);
    await mp.click('#days-tab-business');
    await mp.fill('#days-business-start', '2026-05-01');
    await mp.fill('#days-business-end', '2026-05-31');
    check(dev + ' calc', (await mp.textContent('#days-panel-business [data-out="main"]')) === '18営業日');
    check(dev + ' no horizontal overflow', !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
    const tabsOk = await mp.$$eval('#tool-days [role=tab], .tool-link', (e) => e.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().height >= 44));
    check(dev + ' tabs/nav fit and >=44px', tabsOk);
    const inputH = await mp.$eval('#days-business-start', (e) => e.getBoundingClientRect().height);
    check(dev + ' date input height', inputH >= 44, inputH);
    if (dev === 'iPhone 13') {
      await mp.evaluate(() => window.scrollTo(0, 0));
      await mp.screenshot({ path: shot('days-mobile-ja.png'), fullPage: true });
    }
  }

  // デスクトップ（日本語）のスクリーンショット
  const dctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 1280, height: 1000 } });
  await dctx.clock.install({ time: NOW });
  const dp = await dctx.newPage();
  await dp.goto(URL);
  await dp.fill('#days-between-start', '2026-01-01'); await dp.fill('#days-between-end', '2026-01-31');
  await dp.waitForTimeout(600);
  await dp.screenshot({ path: shot('days-desktop-ja.png'), fullPage: true });
  await dp.click('#days-tab-business');
  await dp.fill('#days-business-start', '2027-12-01'); await dp.fill('#days-business-end', '2028-01-31');
  await dp.waitForTimeout(600);
  await (await dp.$('#tool-days')).screenshot({ path: shot('days-business-ja.png') });

  check('no console/page errors', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
