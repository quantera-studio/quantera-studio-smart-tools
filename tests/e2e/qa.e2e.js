/**
 * E2E: 総合動作テスト・品質検証（境界値・連続操作・機能の組み合わせ・UI・セキュリティ）
 * 実行: node tests/e2e/run.js qa.e2e.js   （公開サイト: node tests/e2e/run.js --live qa.e2e.js）
 *
 * 期待値は画面とは独立に Node.js 側で js/*.js を直接呼んで算出し、画面の表示と照合します。
 * 乱数はシード固定（再現可能）。
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL: URL, shot, createChecker, watch } = require('./lib');
const Calc = require('../../js/calc.js');
const TC = require('../../js/text-count.js');
const DC = require('../../js/date-calc.js');
const HOL = DC.createHolidayCalendar(require('../../js/holidays-jp.js'));

const C = createChecker('qa');
const check = C.check;
const NOW = new Date('2026-12-14T12:00:00+09:00'); // 2026-12-14(月) 東京

/** シード付き乱数（mulberry32） */
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fmt = (n, lang, o) => Calc.format(n, lang === 'en' ? 'en-US' : 'ja-JP', o);

(async () => {
  const browser = await chromium.launch();
  const origin = new globalThis.URL(URL).origin;
  const errors = [];
  const requests = [];

  async function newPage(opts = {}) {
    const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', permissions: ['clipboard-read', 'clipboard-write'], ...opts });
    await ctx.clock.install({ time: NOW });
    // 権限を要求する API が呼ばれたら記録する
    await ctx.addInitScript(() => {
      window.__permissionCalls = [];
      const rec = (name) => () => { window.__permissionCalls.push(name); return Promise.reject(new Error('blocked by test')); };
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition = () => window.__permissionCalls.push('geolocation');
      if (window.Notification) window.Notification.requestPermission = rec('notification');
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = rec('media');
    });
    const page = await ctx.newPage();
    watch(page, errors, requests);
    return { ctx, page };
  }

  /* ==================================================================
   * 1. 割合計算
   * ================================================================== */
  {
    const { ctx, page } = await newPage();
    await page.goto(URL);
    const main = (p) => page.textContent(`#panel-${p} [data-out="main"]`);
    const formula = (p) => page.textContent(`#panel-${p} [data-out="formula"]`);
    const err = (id) => page.textContent(`#${id}-err`);
    const calc = async (v, r) => {
      await page.fill('#percent-value', v); await page.fill('#percent-rate', r); await page.press('#percent-rate', 'Enter');
      return main('percent');
    };

    // 正の整数・小数・ゼロ
    check('P int', (await calc('250', '40')) === '100');
    check('P decimal', (await calc('12.5', '8')) === '1');
    check('P decimal 2', (await calc('0.1', '30')) === '0.03');
    check('P zero value', (await calc('0', '50')) === '0');
    check('P zero rate', (await calc('1000', '0')) === '0');
    // 非常に大きな数（上限 1,000 兆）
    check('P large precise (B1)', (await calc('123456789012345', '1')) === '1,234,567,890,123.45', await main('percent'));
    check('P max x max', (await calc('1000000000000000', '1000000000000000')) === '10,000,000,000,000,000,000,000,000,000');
    await calc('1000000000000001', '10');
    check('P over max -> error', (await err('percent-value')).includes('大きすぎ'), await err('percent-value'));
    check('P over max -> no result', (await main('percent')) === '—');
    // 非常に小さな小数
    check('P tiny (B2)', (await calc('1', '0.0000001')) === '0.000000001', await main('percent'));
    check('P tiny formula shows input', (await formula('percent')) === '1 の 0.0000001% = 0.000000001', await formula('percent'));
    check('P tiny half (B3)', (await calc('0.000001', '50')) === '0.0000005', await main('percent'));
    check('P extremely tiny -> scientific', (await calc('0.0000000000000000000001', '1')) === '1E-24', await main('percent'));
    // マイナス
    check('P negative value', (await calc('-200', '15')) === '-30');
    check('P negative rate', (await calc('200', '-15')) === '-30');
    check('P negative both', (await calc('-200', '-15')) === '30');
    // 空欄・文字・小数点複数
    await page.fill('#percent-value', ''); await page.fill('#percent-rate', ''); await page.press('#percent-rate', 'Enter');
    check('P blank both errors', (await err('percent-value')).includes('入力') && (await err('percent-rate')).includes('入力'));
    check('P blank focus first', await page.evaluate(() => document.activeElement.id) === 'percent-value');
    for (const bad of ['abc', '12a', '1.2.3', '1..2', '--1', '1e5', '0x1F', '５％', '1 000', '<b>1</b>']) {
      await calc(bad, '10');
      check('P reject ' + bad, (await err('percent-value')).includes('数値を入力') && (await main('percent')) === '—', [bad, await err('percent-value')]);
    }
    check('P fullwidth ok', (await calc('１，０００', '２０')) === '200');
    // 丸め
    check('P rounding 1/3', (await calc('1', '33.3333333333')) === '0.333333', await main('percent'));
    check('P rounding no float noise', (await calc('1.1', '300')) === '3.3');
    // 連続して値を変更（シード固定の無作為入力 40 回）
    const r = rng(20261214);
    let mismatch = [];
    for (let i = 0; i < 40; i++) {
      const v = ((r() - 0.3) * 10 ** Math.floor(r() * 8)).toFixed(Math.floor(r() * 4));
      const rate = ((r() - 0.2) * 200).toFixed(Math.floor(r() * 3));
      const shown = await calc(v, rate);
      const expected = fmt(Calc.percentOf(Calc.parseNumber(v).value, Calc.parseNumber(rate).value).result, 'ja');
      if (shown !== expected) mismatch.push([v, rate, shown, expected]);
    }
    check('P 40 random consecutive calcs match logic', mismatch.length === 0, mismatch);
    // 計算後に入力を変更 → 「入力が変更されました」（F3）
    await calc('1000', '20');
    await page.focus('#percent-value');
    await page.keyboard.press('End');
    await page.keyboard.type('0'); // 1000 → 10000
    check('P stale after edit (F3)', await page.$eval('#panel-percent .result', (e) => e.classList.contains('is-stale')));
    check('P stale note', (await page.textContent('#panel-percent [data-out=stale]')).includes('入力が変更されました'));
    check('P stale hides copy', !(await page.isVisible('#panel-percent [data-copy]')));
    await page.click('.lang-btn[data-lang=en]');
    check('P stale note EN', (await page.textContent('#panel-percent [data-out=stale]')).startsWith('Inputs changed'));
    await page.click('.lang-btn[data-lang=ja]');
    await page.press('#percent-value', 'Enter');
    check('P recalc clears stale', (await main('percent')) === '2,000' && !(await page.isVisible('#panel-percent [data-out=stale]')), await main('percent'));
    // 連続クリック・連打
    for (let i = 0; i < 15; i++) await page.click('#panel-percent button[type=submit]');
    check('P rapid submit stable', (await main('percent')) === '2,000');
    // 割引の境界
    await page.click('#tab-discount');
    const disc = async (p, rate) => { await page.fill('#discount-price', p); await page.fill('#discount-rate', rate); await page.press('#discount-rate', 'Enter'); return main('discount'); };
    check('D 100% -> 0', (await disc('5000', '100')) === '0');
    check('D 0% -> same', (await disc('5000', '0')) === '5,000');
    check('D price 0', (await disc('0', '30')) === '0');
    await disc('5000', '100.0001');
    check('D rate > 100 error', (await err('discount-rate')).includes('0〜100'));
    await disc('5000', '-0.0001');
    check('D rate < 0 error', (await err('discount-rate')).includes('0〜100'));
    await disc('-0.01', '10');
    check('D negative price error', (await err('discount-price')).includes('0 以上'));
    check('D decimal', (await disc('1980', '12.5')) === '1,732.5');
    // 0 で割るケース（増減率の変更前 0）
    await page.click('#tab-change');
    const chg = async (a, b) => { await page.fill('#change-before', a); await page.fill('#change-after', b); await page.press('#change-after', 'Enter'); return main('change'); };
    await chg('0', '100');
    check('C divide by zero error', (await err('change-before')).includes('0 の場合'));
    await chg('0', '0');
    check('C 0 -> 0 error', (await err('change-before')).includes('0 の場合'));
    check('C -0 treated as 0', (await chg('-0', '5'), (await err('change-before')).includes('0 の場合')));
    check('C to zero = -100%', (await chg('500', '0')) === '-100%');
    check('C tiny diff shown (B2)', (await chg('0.0000001', '0.0000002'), (await page.textContent('#panel-change [data-out=diff]')) === '+0.0000001'));
    check('C negative base', (await chg('-100', '-50')) === '+50%');
    check('C flat', (await chg('3.3', '3.3')) === '0%');
    // コピー（成功・失敗）
    await page.click('#tab-percent');
    await calc('1000', '20');
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.click('#panel-percent [data-copy]');
    await page.waitForTimeout(50);
    check('P copy text', (await page.evaluate(() => navigator.clipboard.readText())) === '200');
    for (let i = 0; i < 10; i++) await page.click('#panel-percent [data-copy]');
    check('P copy rapid clicks label', (await page.textContent('#panel-percent [data-copy]')) === 'コピーしました');
    await page.waitForTimeout(1800);
    check('P copy label restores', (await page.textContent('#panel-percent [data-copy]')) === '結果をコピー');
    await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
    await page.click('#panel-percent [data-copy]');
    await page.waitForTimeout(50);
    check('P copy failure feedback (F5)', (await page.textContent('#panel-percent [data-copy]')) === 'コピーできませんでした');
    // リセット
    await page.click('#panel-percent button[type=reset]');
    await page.waitForFunction(() => document.querySelector('#panel-percent [data-out=main]').textContent === '—', null, { timeout: 3000 }).catch(() => {});
    check('P reset', (await page.inputValue('#percent-value')) === '' && (await main('percent')) === '—' && (await err('percent-value')) === '', [await page.inputValue('#percent-value'), await main('percent'), await err('percent-value')]);
    // Escape は何も壊さない
    await calc('10', '10');
    await page.press('#percent-value', 'Escape');
    check('P Escape keeps state', (await page.inputValue('#percent-value')) === '10' && (await main('percent')) === '1');
    await ctx.close();
  }

  /* ==================================================================
   * 2. 文字数カウント
   * ================================================================== */
  {
    const { ctx, page } = await newPage();
    await page.goto(URL + '#text-counter');
    const stats = () => page.$$eval('[data-count]', (e) => Object.fromEntries(e.map((x) => [x.dataset.count, x.textContent])));
    const settle = () => page.evaluate(() => new Promise((r) => setTimeout(r, 150)));
    const expect = (text, lang = 'ja') => {
      const r = TC.count(text, lang);
      const f = (n) => n.toLocaleString('en-US');
      return { chars: f(r.chars), charsNoSpace: f(r.charsNoSpace), words: f(r.words), newlines: f(r.newlines) };
    };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const cases = {
      'ja only': '吾輩は猫である。名前はまだ無い。',
      'en only': 'The quick brown fox jumps over the lazy dog.',
      'mixed': '今日は Hello 世界！ 2026年12月',
      'half/full spaces': 'a b　c  d　　e',
      'newlines': 'line1\nline2\n\n\nline5\n',
      'tabs': 'col1\tcol2\t\tcol4',
      'emoji': '😀👍🏽👨‍👩‍👧‍👦🇯🇵❤️1️⃣🏳️‍🌈',
      'combining & special': 'é が 가 क्षि 𠮷 ​   ©®™ ①',
      'URL': 'Visit https://example.com/path?q=1&r=2 and mail me@example.com',
      'HTML-like': '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>&lt;b&gt;',
    };
    for (const [name, text] of Object.entries(cases)) {
      await page.fill('#text-input', text);
      await settle();
      const s = await stats();
      check('T ' + name, same(s, expect(text)), [s, expect(text)]);
    }
    check('T URL counted as 1 word each (F6)', (await stats()).words !== undefined && TC.count(cases.URL, 'ja').words === 5);
    check('T no XSS', (await page.evaluate(() => window.__xss)) === undefined && (await page.$$('#tool-text-counter img, #tool-text-counter script')).length === 0);
    // 非常に長い文章（約 100 万文字）
    const big = ('長文テスト Long text 😀\n').repeat(50000);
    await page.evaluate((t) => navigator.clipboard.writeText(t), big);
    await page.fill('#text-input', '');
    await page.focus('#text-input');
    let t0 = Date.now();
    await page.keyboard.press('Control+V');
    await page.waitForFunction((n) => document.querySelector('[data-count=newlines]').textContent === n, '50,000', { timeout: 15000 });
    const pasteMs = Date.now() - t0;
    check('T 1M chars paste counted', same(await stats(), expect(big)), await stats());
    check('T 1M chars paste < 3s', pasteMs < 3000, pasteMs);
    // 連続貼り付け（3 回）
    const chunk = 'あいう abc 😀\n';
    await page.evaluate((t) => navigator.clipboard.writeText(t), chunk);
    await page.fill('#text-input', '');
    await page.focus('#text-input');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Control+V');
    await settle();
    check('T 3 consecutive pastes', same(await stats(), expect(chunk.repeat(3))), await stats());
    // 一部削除（末尾 5 文字を Backspace）
    for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
    await settle();
    const afterDel = await page.inputValue('#text-input');
    check('T partial delete updates', same(await stats(), expect(afterDel)), [afterDel.length, await stats()]);
    // 範囲選択して削除
    await page.evaluate(() => { const t = document.getElementById('text-input'); t.setSelectionRange(0, 4); });
    await page.keyboard.press('Delete');
    await settle();
    check('T selection delete updates', same(await stats(), expect(await page.inputValue('#text-input'))));
    // 全文削除（全選択 + Delete）
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await settle();
    check('T select-all delete -> zeros', same(await stats(), { chars: '0', charsNoSpace: '0', words: '0', newlines: '0' }));
    check('T buttons disabled when empty', await page.isDisabled('[data-text-copy]') && await page.isDisabled('[data-text-clear]'));
    // 入力中の言語切替
    await page.focus('#text-input');
    await page.keyboard.type('Hello 世界 ');
    await page.click('.lang-btn[data-lang=en]');
    await page.focus('#text-input');
    await page.keyboard.press('End');
    await page.keyboard.type('more words');
    await settle();
    const typed = await page.inputValue('#text-input');
    check('T lang switch mid-typing keeps text', typed === 'Hello 世界 more words', typed);
    check('T lang switch counts (en)', same(await stats(), expect(typed, 'en')), await stats());
    check('T labels EN', (await page.textContent('.stat--primary dt')) === 'Characters (with spaces)');
    await page.click('.lang-btn[data-lang=ja]');
    // コピー
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.click('[data-text-copy]');
    await page.waitForTimeout(50);
    check('T copy exact text', (await page.evaluate(() => navigator.clipboard.readText())) === typed);
    // 全消去（連打）
    await page.click('[data-text-clear]');
    check('T clear', (await page.inputValue('#text-input')) === '' && (await stats()).chars === '0');
    check('T clear disabled after', await page.isDisabled('[data-text-clear]'));
    // Escape は何も壊さない
    await page.fill('#text-input', 'abc');
    await page.press('#text-input', 'Escape');
    await settle();
    check('T Escape keeps text', (await page.inputValue('#text-input')) === 'abc' && (await stats()).chars === '3');
    await ctx.close();
  }

  /* ==================================================================
   * 3. 日数計算
   * ================================================================== */
  {
    const { ctx, page } = await newPage();
    await page.goto(URL + '#days');
    const main = (m) => page.textContent(`#days-panel-${m} [data-out="main"]`);
    const sub = (m) => page.textContent(`#days-panel-${m} [data-out="sub"]`);
    const d = (iso) => DC.parseISODate(iso).value;
    const between = async (a, b) => { await page.fill('#days-between-start', a); await page.fill('#days-between-end', b); return main('between'); };
    const unit = (n) => n.toLocaleString('en-US') + '日';

    // 境界
    const B = [['2026-12-14', '2026-12-14', 0], ['2026-12-14', '2026-12-15', 1], ['2026-01-31', '2026-02-01', 1], ['2026-02-28', '2026-03-01', 1],
      ['2024-02-28', '2024-03-01', 2], ['2024-02-29', '2024-03-01', 1], ['2026-12-31', '2027-01-01', 1], ['2023-01-01', '2024-01-01', 365],
      ['2024-01-01', '2025-01-01', 366], ['1900-02-28', '1900-03-01', 1], ['2000-02-28', '2000-03-01', 2], ['2020-01-01', '2026-12-14', 2539]];
    for (const [a, b, n] of B) check(`DA ${a}→${b} = ${n}`, (await between(a, b)) === unit(n), await main('between'));
    // 長期間
    check('DA 1000-01-01 → 9999-12-31', (await between('1000-01-01', '9999-12-31')) === unit(d('9999-12-31') - d('1000-01-01')), await main('between'));
    // 何度も入れ替え
    let swapOk = true;
    for (let i = 0; i < 10; i++) {
      const [a, b] = i % 2 ? ['2026-03-31', '2026-01-01'] : ['2026-01-01', '2026-03-31'];
      if ((await between(a, b)) !== '89日') swapOk = false;
      const swappedNote = (await page.textContent('#days-panel-between [data-out=notes]')).includes('入れ替えて');
      if (swappedNote !== (i % 2 === 1)) swapOk = false;
    }
    check('DA swap 10 times', swapOk);
    // 片方だけ空欄 → 結果なし、エラーは触った欄のみ
    await page.fill('#days-between-end', '');
    await page.dispatchEvent('#days-between-end', 'change');
    check('DA one blank -> no result', (await main('between')) === '—');
    check('DA one blank -> only that error', (await page.textContent('#days-between-end-err')) !== '' && (await page.textContent('#days-between-start-err')) === '');
    // 入力途中で変更（片方入力 → もう片方入力 → 最初を変更）
    await page.click('#days-panel-between button[type=reset]');
    await page.fill('#days-between-start', '2026-05-01');
    check('DA mid-input no result yet', (await main('between')) === '—' && (await page.textContent('#days-between-end-err')) === '');
    await page.fill('#days-between-end', '2026-05-31');
    await page.fill('#days-between-start', '2026-05-11');
    check('DA mid-input change', (await main('between')) === '20日');
    // 連続変更（シード固定の無作為日付 40 回）
    const r = rng(42);
    const iso = (n) => DC.toISO(n);
    let mism = [];
    for (let i = 0; i < 40; i++) {
      const a = d('1990-01-01') + Math.floor(r() * 20000);
      const b = d('1990-01-01') + Math.floor(r() * 20000);
      const shown = await between(iso(a), iso(b));
      if (shown !== unit(Math.abs(b - a))) mism.push([iso(a), iso(b), shown]);
    }
    check('DA 40 random consecutive changes match logic', mism.length === 0, mism);

    // あと何日・経過日数（今日 = 2026-12-14）
    await page.click('#days-tab-until');
    await page.fill('#days-until-target', '2026-12-14');
    check('DB today', (await main('until')) === '今日です');
    await page.fill('#days-until-target', '2030-01-01');
    check('DB far future', (await main('until')) === 'あと' + unit(d('2030-01-01') - d('2026-12-14')));
    await page.fill('#days-until-target', '1000-01-01');
    check('DB far past', (await main('until')) === unit(d('2026-12-14') - d('1000-01-01')) + '経過');
    await page.click('#days-tab-since');
    await page.fill('#days-since-base', '2026-12-14');
    check('DC today', (await main('since')) === '今日が基準日です');
    await page.fill('#days-since-base', '2026-12-13');
    check('DC yesterday = 1日経過 / 2日目', (await main('since')) === '1日経過' && (await sub('since')).includes('今日は2日目'));
    await page.fill('#days-since-base', '2026-12-15');
    check('DC tomorrow = あと1日', (await main('since')) === 'あと1日');

    // 営業日
    await page.click('#days-tab-business');
    const biz = async (a, b) => { await page.fill('#days-business-start', a); await page.fill('#days-business-end', b); return main('business'); };
    const bizExpect = (a, b, h) => DC.businessDays(d(a), d(b), h ? HOL : null).businessDays + '営業日';
    const BZ = [
      ['Sat→Sun', '2026-12-12', '2026-12-13', 0], ['Fri→Mon', '2026-12-11', '2026-12-14', 2], ['Mon→Fri', '2026-12-14', '2026-12-18', 5],
      ['single Mon (inclusive)', '2026-12-14', '2026-12-14', 1], ['single Sat', '2026-12-12', '2026-12-12', 0],
      ['two weeks', '2026-12-07', '2026-12-20', 10],
      ['start & end on holidays', '2026-05-04', '2026-05-06', 0], ['start on holiday', '2026-11-03', '2026-11-06', 3],
      ['end on holiday', '2026-11-20', '2026-11-23', 1], ['GW', '2026-04-27', '2026-05-08', 6],
      ['year crossing', '2026-12-28', '2027-01-08', 9], ['full 2027', '2027-01-01', '2027-12-31', null]
    ];
    for (const [name, a, b, n] of BZ) {
      const shown = await biz(a, b);
      const exp = bizExpect(a, b, true);
      check('DD ' + name, shown === exp && (n === null || shown === n + '営業日'), [shown, exp]);
    }
    // 包含の確認: 期間の日数（両端を含む）= 終了 − 開始 + 1、営業日 + 土日 + 祝日 = 期間
    await biz('2026-05-01', '2026-05-31');
    const s = await sub('business');
    check('DD inclusive arithmetic', s.includes('期間の日数（両端を含む）31日') && s.includes('土曜・日曜10日') && s.includes('祝日（平日分）3日') && (await main('business')) === '18営業日', s);
    // 祝日 ON/OFF を繰り返す
    let toggleOk = true;
    for (let i = 0; i < 6; i++) {
      await page.click('#days-panel-business input[name=holidays]');
      const on = await page.isChecked('#days-panel-business input[name=holidays]');
      if ((await main('business')) !== (on ? '18営業日' : '21営業日')) toggleOk = false;
      if ((await page.isVisible('#days-panel-business [data-out=warn]')) === on) toggleOk = false;
    }
    check('DD holiday toggle x6', toggleOk);
    // 収録範囲の前後両方にかかる長期間
    await biz('1000-01-01', '9999-12-31');
    const warn = await page.textContent('#days-panel-business [data-out=warn]');
    check('DD whole range warns before & after', warn.includes('1000年1月1日') && warn.includes('1969年12月31日') && warn.includes('2028年1月1日') && warn.includes('9999年12月31日'), warn);
    check('DD whole range value', (await main('business')) === bizExpect('1000-01-01', '9999-12-31', true).replace(/^(\d+)/, (m) => Number(m).toLocaleString('en-US')));
    // コピー・リセット
    await biz('2026-12-11', '2026-12-14');
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.click('#days-panel-business [data-copy]');
    await page.waitForTimeout(50);
    check('DD copy', (await page.evaluate(() => navigator.clipboard.readText())).startsWith('営業日数（開始日・終了日を含む）: 2営業日'));
    await page.click('#days-panel-business button[type=reset]');
    await page.waitForFunction(() => document.querySelector('#days-panel-business [data-out=main]').textContent === '—', null, { timeout: 3000 }).catch(() => {});
    check('DD reset', (await page.inputValue('#days-business-end')) === '' && (await main('business')) === '—', [await page.inputValue('#days-business-end'), await main('business')]);
    // Enter（1 欄のフォームは送信扱い → ページ遷移せずエラー表示）
    await page.click('#days-tab-until');
    await page.fill('#days-until-target', '');
    await page.press('#days-until-target', 'Enter');
    check('DB Enter on empty shows error, no navigation', (await page.textContent('#days-until-target-err')) !== '' && page.url().endsWith('#days'));
    await page.press('#days-until-target', 'Escape');
    check('DB Escape harmless', page.url().endsWith('#days'));
    await ctx.close();
  }

  /* ==================================================================
   * 4. 複数機能の組み合わせ
   * ================================================================== */
  {
    const { ctx, page } = await newPage();
    await page.goto(URL);
    // 1. 割合計算
    await page.fill('#percent-value', '1000'); await page.fill('#percent-rate', '20'); await page.press('#percent-rate', 'Enter');
    await page.click('#tab-discount');
    await page.fill('#discount-price', '5000'); await page.fill('#discount-rate', '30'); await page.press('#discount-rate', 'Enter');
    // 2-3. 文字数カウントに切り替えて長文を貼り付け
    await page.click('[data-tool-link=text-counter]');
    const long = '文字数のテストです。Test 😀\n'.repeat(3000);
    await page.evaluate((t) => navigator.clipboard.writeText(t), long);
    await page.focus('#text-input');
    await page.keyboard.press('Control+V');
    await page.waitForFunction(() => document.querySelector('[data-count=newlines]').textContent === '3,000');
    check('X text count after paste', (await page.textContent('[data-count=chars]')) === TC.count(long).chars.toLocaleString('en-US'));
    // 4-5. 日数計算に切り替えて日付を複数回変更
    await page.click('[data-tool-link=days]');
    for (const [a, b] of [['2026-01-01', '2026-01-31'], ['2026-02-01', '2026-02-28'], ['2026-03-01', '2026-12-31']]) {
      await page.fill('#days-between-start', a); await page.fill('#days-between-end', b);
    }
    check('X days result', (await page.textContent('#days-panel-between [data-out=main]')) === '305日');
    // 6-7. 割合計算に戻る → 最初の入力・結果が残っている
    await page.click('[data-tool-link=percent]');
    check('X percent discount tab kept', await page.isVisible('#panel-discount'));
    check('X discount result kept', (await page.textContent('#panel-discount [data-out=main]')) === '3,500' && (await page.inputValue('#discount-price')) === '5000');
    await page.click('#tab-percent');
    check('X percent result kept', (await page.textContent('#panel-percent [data-out=main]')) === '200' && (await page.inputValue('#percent-value')) === '1000');
    // 何度も切り替え＋言語切替
    const tools = ['text-counter', 'days', 'percent'];
    let ok = true;
    for (let i = 0; i < 30; i++) {
      const tool = tools[i % 3];
      await page.click(`[data-tool-link=${tool}]`);
      if (i % 7 === 0) await page.click(`.lang-btn[data-lang=${i % 2 ? 'ja' : 'en'}]`);
      const visible = await page.$$eval('[data-tool-panel]', (e) => e.filter((x) => !x.hidden).map((x) => x.dataset.toolPanel));
      if (visible.length !== 1 || visible[0] !== tool) ok = false;
    }
    check('X 30 switches: exactly one panel visible', ok);
    const lang = await page.getAttribute('html', 'lang');
    const expectedTitle = { ja: '無料オンラインツール｜パーセント計算', en: 'Percentage Calculator' }[lang];
    check('X title follows tool & language', (await page.title()).startsWith(expectedTitle), [lang, await page.title()]);
    check('X values intact after switching', (await page.inputValue('#percent-value')) === '1000' && (await page.textContent('[data-count=newlines]')) === '3,000' && (await page.inputValue('#days-between-end')) === '2026-12-31');
    check('X results re-rendered in current language', (await page.textContent('#panel-discount [data-out=main]')) === '3,500');
    // 入力中に機能を切り替え
    await page.click('[data-tool-link=text-counter]');
    await page.focus('#text-input');
    await page.keyboard.type('途中');
    await page.click('[data-tool-link=days]');
    await page.click('[data-tool-link=text-counter]');
    check('X typing then switch keeps text', (await page.inputValue('#text-input')).endsWith('途中'));
    await ctx.close();
  }

  /* ==================================================================
   * 5. UI・操作性
   * ================================================================== */
  {
    const { ctx, page } = await newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(URL);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    // 画面幅を連続変更
    const bad = [];
    for (const tool of ['percent', 'text-counter', 'days']) {
      await page.click(`[data-tool-link=${tool}]`);
      for (let w = 1920; w >= 320; w -= 80) {
        await page.setViewportSize({ width: w, height: 800 });
        if (await overflow()) bad.push(tool + '@' + w);
      }
    }
    check('U resize 1920→320 no horizontal overflow', bad.length === 0, bad);
    // 拡大・縮小: ブラウザのズーム Z% は「CSS ビューポート幅 = 画面幅 / Z、devicePixelRatio = Z」と等価なので、その条件で再現する
    const zoomBad = [];
    for (const z of [0.5, 0.67, 1.25, 1.5, 2, 3, 4]) {
      const zc = await browser.newContext({ viewport: { width: Math.round(1280 / z), height: Math.round(800 / z) }, deviceScaleFactor: z, locale: 'ja-JP' });
      const zp = await zc.newPage();
      watch(zp, errors, requests);
      await zp.goto(URL);
      for (const tool of ['percent', 'text-counter', 'days']) {
        await zp.click(`[data-tool-link=${tool}]`);
        if (await zp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) zoomBad.push(tool + '@' + z);
      }
      await zc.close();
    }
    check('U zoom 50%-400% (1280px screen) no overflow', zoomBad.length === 0, zoomBad);
    await page.setViewportSize({ width: 1280, height: 900 });
    // スクロールで最下部
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    check('U footer reachable', await page.isVisible('.site-footer') && (await page.evaluate(() => window.scrollY + window.innerHeight >= document.body.scrollHeight - 2)));
    check('U header sticky while scrolled', (await page.evaluate(() => document.querySelector('.site-header').getBoundingClientRect().top)) === 0);
    // 戻る・進む
    await page.goto(URL);
    await page.click('[data-tool-link=text-counter]');
    await page.click('[data-tool-link=days]');
    await page.goBack();
    check('U back -> text', await page.isVisible('#tool-text-counter'));
    await page.goBack();
    check('U back -> percent', await page.isVisible('#tool-percent'));
    await page.goForward();
    await page.goForward();
    check('U forward -> days', await page.isVisible('#tool-days') && page.url().endsWith('#days'));
    // 再読み込み（ツールと言語は URL で維持、入力内容は残さない）
    await page.click('.lang-btn[data-lang=en]');
    await page.fill('#days-between-start', '2026-01-01');
    await page.reload();
    check('U reload keeps tool & lang', await page.isVisible('#tool-days') && (await page.getAttribute('html', 'lang')) === 'en');
    check('U reload does not restore inputs', (await page.inputValue('#days-between-start')) === '');
    await page.click('.lang-btn[data-lang=ja]');
    // Ctrl/⌘ クリックで新しいタブ（F4）
    const [popup] = await Promise.all([
      ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null),
      page.click('[data-tool-link=percent]', { modifiers: ['ControlOrMeta'] })
    ]);
    check('U ctrl+click opens new tab (F4)', !!popup);
    check('U ctrl+click keeps current tool', await page.isVisible('#tool-days'));
    if (popup) {
      await popup.waitForLoadState();
      check('U new tab shows percent', popup.url().endsWith('#percent') && await popup.isVisible('#tool-percent'));
      await popup.close();
    }
    // ナビの連打
    for (let i = 0; i < 20; i++) await page.click('[data-tool-link=' + ['percent', 'days'][i % 2] + ']');
    check('U nav rapid clicks', await page.isVisible('#tool-days') && !(await page.isVisible('#tool-percent')));
    // キーボード: スキップリンク → Tab 移動 → Enter
    await page.goto(URL);
    await page.keyboard.press('Tab');
    check('U first Tab = skip link', await page.evaluate(() => document.activeElement.classList.contains('skip-link')));
    await page.keyboard.press('Enter');
    check('U skip link moves focus to main', await page.evaluate(() => document.activeElement.id === 'main' || location.hash === '#main' || document.activeElement.closest('main') !== null));
    await page.goto(URL);
    const order = [];
    for (let i = 0; i < 13; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => { const a = document.activeElement; return a.id || a.getAttribute('data-lang') || a.getAttribute('data-tool-link') || a.className; }));
    }
    // 未選択のときは Cookie 同意の欄（同意する / 同意しない / プライバシーポリシー）がヘッダーの次に入る
    const expectedStart = ['skip-link', 'brand', 'ja', 'en', 'btn consent-btn', 'btn consent-btn', 'consent-link', 'percent', 'text-counter', 'days', 'tab-percent', 'percent-value', 'percent-rate'];
    check('U Tab order', expectedStart.every((x, i) => order[i] === x), order);
    const hiddenFocus = await page.evaluate(() => [...document.querySelectorAll('[hidden] input, [hidden] button, [hidden] textarea')].some((e) => e === document.activeElement));
    check('U hidden panels never focused', !hiddenFocus);
    await page.focus('[data-tool-link=days]');
    await page.keyboard.press('Enter');
    check('U Enter on nav link', await page.isVisible('#tool-days'));
    const focusVisible = await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow !== 'none');
    check('U focus indicator visible', focusVisible);
    await page.screenshot({ path: shot('qa-desktop.png') });
    await ctx.close();

    // スマートフォン・タブレット
    for (const dev of ['iPhone SE', 'iPhone 13', 'Pixel 7', 'iPad Mini']) {
      const c = await browser.newContext({ ...devices[dev], locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
      const p = await c.newPage();
      watch(p, errors, requests);
      await p.goto(URL);
      let devOk = true;
      for (const tool of ['percent', 'text-counter', 'days']) {
        await p.tap(`[data-tool-link=${tool}]`);
        if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) devOk = false;
      }
      await p.tap('#days-tab-business');
      await p.fill('#days-business-start', '2026-05-01'); await p.fill('#days-business-end', '2026-05-31');
      check(`U ${dev} no overflow & calc`, devOk && (await p.textContent('#days-panel-business [data-out=main]')) === '18営業日');
      // チェックボックスはラベル全体がタップ対象なのでラベルの高さで判定
      const small = await p.$$eval('button:not([hidden]), a.tool-link, input', (e) => e.filter((x) => x.offsetParent).map((x) => (x.type === 'checkbox' && x.closest('label')) || x).filter((x) => x.getBoundingClientRect().height < 32).map((x) => x.outerHTML.slice(0, 60)));
      check(`U ${dev} tap targets >= 32px`, small.length === 0, small);
      if (dev === 'iPhone SE') await p.screenshot({ path: shot('qa-iphone-se.png'), fullPage: true });
      await c.close();
    }
  }

  /* ==================================================================
   * 6. セキュリティ・通信
   * ================================================================== */
  {
    requests.length = 0;
    const { ctx, page } = await newPage();
    await page.goto(URL + '#<img src=x onerror=window.__xss=1>');
    check('S hash injection ignored', (await page.evaluate(() => window.__xss)) === undefined && await page.isVisible('#tool-percent'));
    await page.goto(URL + '?lang=<script>window.__xss=1</script>');
    check('S lang param injection ignored', (await page.evaluate(() => window.__xss)) === undefined && (await page.getAttribute('html', 'lang')) === 'ja');
    await page.goto(URL);
    const payloads = ['<img src=x onerror=window.__xss=1>', '"><svg onload=window.__xss=1>', "javascript:window.__xss=1", '{{constructor.constructor("window.__xss=1")()}}'];
    for (const pl of payloads) {
      await page.fill('#percent-value', pl); await page.fill('#percent-rate', '1'); await page.press('#percent-rate', 'Enter');
      await page.click('[data-tool-link=text-counter]'); await page.fill('#text-input', pl);
      await page.click('[data-tool-link=percent]');
    }
    await page.waitForTimeout(200);
    check('S XSS payloads not executed', (await page.evaluate(() => window.__xss)) === undefined);
    check('S no injected elements', (await page.$$('main img, main svg[onload], main script')).length === 0);
    // CSP が有効（外部通信を試みても拒否される）
    const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
    // 外部への通信は Google アナリティクス（Cookie に同意した場合のみ読み込む）の宛先だけ許可
    const connectSrc = ((csp || '').match(/connect-src ([^;]*)/) || [])[1] || '';
    check('S CSP present', !!csp && connectSrc.trim() === 'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com', csp);
    const fetchBlocked = await page.evaluate(() => fetch('https://example.com/?leak=1').then(() => false, () => true));
    check('S CSP blocks outgoing fetch', fetchBlocked);
    const imgBlocked = await page.evaluate(() => new Promise((res) => { const i = new Image(); i.onload = () => res(false); i.onerror = () => res(true); i.src = 'https://example.com/x.png'; }));
    check('S CSP blocks external image beacon', imgBlocked);
    errors.splice(0, errors.length, ...errors.filter((e) => !/example\.com/.test(e))); // 上記の意図的な違反は除外
    // 全機能を使った後でも保存なし
    await page.click('[data-tool-link=days]');
    await page.fill('#days-between-start', '2026-01-01'); await page.fill('#days-between-end', '2026-01-31');
    const store = await page.evaluate(async () => [localStorage.length, sessionStorage.length, document.cookie,
      (await (indexedDB.databases ? indexedDB.databases() : Promise.resolve([]))).length, (await caches.keys()).length,
      navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0]);
    check('S no storage / cookies / IndexedDB / caches / service worker', JSON.stringify(store) === JSON.stringify([0, 0, '', 0, 0, 0]), store);
    // 通信は同じオリジンの静的ファイルのみ
    const external = requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.includes('example.com'));
    check('S only same-origin requests', external.length === 0, external);
    const scripts = await page.$$eval('script[src]', (e) => e.map((x) => x.src));
    check('S all scripts same-origin', scripts.every((s) => s.startsWith(origin)) && scripts.length === 11, scripts);
    check('S no permission APIs called', (await page.evaluate(() => window.__permissionCalls)).length === 0);
    check('S no inline event handlers in DOM', (await page.$$eval('*', (e) => e.filter((x) => [...x.attributes].some((a) => /^on/i.test(a.name))).length)) === 0);
    await ctx.close();
  }

  check('no console errors / warnings / CSP violations', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
