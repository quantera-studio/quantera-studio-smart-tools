/**
 * E2E: ローン計算機（日本語 /loan/・英語 /en/loan/）
 * 実行: node tests/e2e/run.js loan.e2e.js   （E2E_BROWSER=firefox / webkit で他のブラウザ）
 */
'use strict';
const playwright = require('playwright');
const { BASE_URL, shot, createChecker, watch } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const origin = new globalThis.URL(BASE_URL).origin;
const C = createChecker('loan');
const check = C.check;

const T = {
  ja: { url: at('loan/'), title: 'ローン計算機', unit: ' 円', empty: '値を入力してください。', invalid: '数値を入力してください', term: '返済期間を入力してください。', stale: '入力が変更されました', all: '全 60 回を表示', less: '最初の 12 回だけ表示', estimate: '実際の返済額とは異なる場合があります' },
  en: { url: at('en/loan/'), title: 'Loan Calculator', unit: '', empty: 'Please enter a value.', invalid: 'Please enter a number', term: 'Please enter the loan term.', stale: 'Inputs changed', all: 'Show all 60 payments', less: 'Show the first 12 only', estimate: 'may differ' }
};

(async () => {
  const browser = await playwright[process.env.E2E_BROWSER || 'chromium'].launch();
  for (const lang of ['ja', 'en']) {
    const L = T[lang];
    const errors = [];
    const requests = [];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: lang === 'ja' ? 'ja-JP' : 'en-US' });
    const page = await ctx.newPage();
    watch(page, errors, requests);
    await page.goto(L.url);
    await page.click('#consent-banner [data-consent-reject]');
    const out = (n) => page.textContent(`#loan-form [data-out=${n}]`);
    const calc = async (p, r, y, m) => {
      await page.fill('#loan-principal', p); await page.fill('#loan-rate', r); await page.fill('#loan-years', y); await page.fill('#loan-months', m);
      await page.click('#loan-form button[type=submit]');
    };
    const rows = () => page.$$eval('.schedule-table tbody tr', (e) => e.map((r) => [...r.children].map((c) => c.textContent)));
    const err = (n) => page.textContent(`#loan-${n}-err`);

    // 初期表示
    check(`${lang}: h1 and language`, (await page.textContent('h1')) === L.title && (await page.getAttribute('html', 'lang')) === lang);
    check(`${lang}: no result or schedule yet`, (await out('main')) === '—' && await page.isHidden('#loan-schedule'));
    check(`${lang}: formula, assumptions and estimate note visible before calculating`, await page.isVisible('.method-formula') && (await page.$$('.method-list li')).length === 6 && await page.isVisible('.method .notice') && (await page.textContent('.result-estimate')).includes(L.estimate));
    check(`${lang}: nav link is current`, (await page.getAttribute('[data-tool-link=loan]', 'aria-current')) === 'page');

    // 計算
    await calc('3,000,000', '3', '5', '');
    const exp = lang === 'ja' ? ['53,906 円', '3,234,333 円', '234,333 円', '53,879'] : ['53,906.07', '3,234,364.29', '234,364.29', '53,906.16'];
    check(`${lang}: payment / total / interest`, JSON.stringify([await out('main'), await out('total'), await out('interest')]) === JSON.stringify(exp.slice(0, 3)), [await out('main'), await out('total'), await out('interest')]);
    check(`${lang}: final payment is explained`, (await out('note')).includes(exp[3]) && (await out('note')).includes('60'), await out('note'));
    let r = await rows();
    check(`${lang}: schedule shows the first 12`, r.length === 12 && r[0][0] === '1' && (await page.textContent('[data-loan-more]')) === L.all && (await page.getAttribute('[data-loan-more]', 'aria-expanded')) === 'false', r.length);
    await page.click('[data-loan-more]');
    r = await rows();
    const num = (s) => Math.round(Number(s.replace(/,/g, '')) * 100);
    check(`${lang}: full schedule: 60 rows, last payment, balance 0`, r.length === 60 && r[59][1] === exp[3] && num(r[59][4]) === 0 && (await page.getAttribute('[data-loan-more]', 'aria-expanded')) === 'true', r[59]);
    check(`${lang}: schedule adds up (principal = amount, interest and total as shown)`, r.reduce((s, x) => s + num(x[2]), 0) === 300000000 && r.reduce((s, x) => s + num(x[3]), 0) === num(exp[2].replace(' 円', '')) && r.reduce((s, x) => s + num(x[1]), 0) === num(exp[1].replace(' 円', '')));
    await page.click('[data-loan-more]');
    check(`${lang}: collapse again`, (await rows()).length === 12 && (await page.textContent('[data-loan-more]')) === L.all);

    // 入力を変えたら古い結果だと分かり、予定表は隠れる
    await page.fill('#loan-rate', '4');
    check(`${lang}: stale result is marked, schedule hidden`, (await out('stale')).includes(L.stale) && await page.isHidden('#loan-schedule') && await page.evaluate(() => document.querySelector('#loan-form .result').classList.contains('is-stale')));

    // 年利 0%・1 回払い・全角数字
    await calc('1000000', '0', '0', '3');
    r = await rows();
    check(`${lang}: 0% with rounding on the last payment`, r.length === 3 && await page.isHidden('[data-loan-more]') && JSON.stringify(r.map((x) => x[1])) === JSON.stringify(lang === 'ja' ? ['333,333', '333,333', '333,334'] : ['333,333.33', '333,333.33', '333,333.34']) && num(await out('interest').then((s) => s.replace(' 円', ''))) === 0, r);
    await calc('100000', '12', '', '1');
    check(`${lang}: single payment`, num((await out('main')).replace(' 円', '')) === 10100000 && (await rows()).length === 1 && (await out('note')).length > 10);
    await calc('１，２００，０００', '０', '１', '０');
    check(`${lang}: full-width digits, equal payments`, num((await out('main')).replace(' 円', '')) === 10000000);

    // エラー：最初の欄にフォーカスし、結果を消す
    await page.fill('#loan-principal', ''); await page.fill('#loan-rate', 'abc'); await page.fill('#loan-years', ''); await page.fill('#loan-months', '');
    await page.press('#loan-months', 'Enter');
    check(`${lang}: errors for empty / invalid / missing term`, (await err('principal')) === L.empty && (await err('rate')).includes(L.invalid) && (await err('years')) === L.term, [await err('principal'), await err('rate'), await err('years')]);
    check(`${lang}: focus on the first error, aria-invalid set, result cleared`, await page.evaluate(() => document.activeElement.id === 'loan-principal' && document.activeElement.getAttribute('aria-invalid') === 'true') && (await out('main')) === '—' && await page.isHidden('#loan-schedule'));
    for (const [args, field] of [[['0', '1', '1', ''], 'principal'], [['1000', '101', '1', ''], 'rate'], [['1000', '-1', '1', ''], 'rate'], [['1000', '1', '1.5', ''], 'years'], [['1000', '1', '51', ''], 'years'], [['1000', '1', '1', '12'], 'months'], [['1000', '0', '50', ''], 'principal'], [['1000.555', '1', '1', ''], 'principal']]) {
      await calc(...args);
      const shown = {};
      for (const n of ['principal', 'rate', 'years', 'months']) shown[n] = await err(n);
      check(`${lang}: error on ${field} for ${args.join('/')}`, shown[field].length > 5 && !/undefined/.test(shown[field]) && Object.keys(shown).filter((n) => shown[n]).length === 1 && (await out('main')) === '—', shown);
    }

    // HTML を入力しても実行・挿入されない
    // 単位付きの入力と、読み取った金額の表示
    await calc(lang === 'ja' ? '3,000万円' : '30,000,000', '１％', '35', '');
    check(`${lang}: amount with units is read and shown`, (await page.textContent('#loan-principal-read')).includes('30,000,000') && (await out('main')).startsWith(lang === 'ja' ? '84,685' : '84,685.'), [await page.textContent('#loan-principal-read'), await out('main')]);
    // 返済期間は単位を付けても読み、欄と合わない単位はエラー
    await calc('30000000', '1', lang === 'ja' ? '３５年' : '35 years', lang === 'ja' ? '0か月' : '0 months');
    check(`${lang}: term with units is read`, (await out('main')).startsWith('84,685') && (await err('years')) === '' && (await err('months')) === '', [await out('main'), await err('years'), await err('months')]);
    await calc('30000000', '1', lang === 'ja' ? '6か月' : '6 months', '');
    check(`${lang}: a month unit in the years field is an error`, (await err('years')).includes(L.invalid) && (await out('main')) === '—', await err('years'));
    await calc('30000000', '1', '', lang === 'ja' ? '1年' : '1 year');
    check(`${lang}: a year unit in the months field is an error`, (await err('months')).includes(L.invalid) && (await out('main')) === '—', await err('months'));
    await calc('<img src=x onerror=window.__xss=1>', '1', '1', '');
    check(`${lang}: no HTML injection`, (await page.evaluate(() => window.__xss)) === undefined && (await page.$$('#tool-loan img')).length === 0);

    // リセット
    await calc('3000000', '3', '5', '');
    await page.click('#loan-form button[type=reset]');
    await page.waitForTimeout(100);
    check(`${lang}: reset clears everything and focuses the first field`, (await page.inputValue('#loan-principal')) === '' && (await out('main')) === '—' && await page.isHidden('#loan-schedule') && await page.evaluate(() => document.activeElement.id === 'loan-principal'));

    // キーボードだけで計算し、予定表の枠をフォーカスして全件表示する
    await page.keyboard.type('3000000'); await page.keyboard.press('Tab');
    await page.keyboard.type('3'); await page.keyboard.press('Tab');
    await page.keyboard.type('5'); await page.keyboard.press('Enter');
    check(`${lang}: keyboard-only calculation`, (await out('main')) === exp[0]);
    await page.focus('.schedule-scroll');
    check(`${lang}: schedule region is focusable and named`, await page.evaluate(() => { const e = document.activeElement; return e.getAttribute('role') === 'region' && !!document.getElementById(e.getAttribute('aria-labelledby')).textContent; }));
    await page.focus('[data-loan-more]');
    await page.keyboard.press('Enter');
    check(`${lang}: Enter expands the schedule`, (await rows()).length === 60 && (await page.textContent('[data-loan-more]')) === L.less);

    // 画面幅：最も桁数の多い結果でもページが横にはみ出さない（表は枠の中でスクロール）
    await calc('1000000000000', '9.8765', '50', '');
    await page.click('[data-loan-more]');
    const bad = [];
    for (const w of [1280, 1024, 860, 768, 641, 640, 414, 390, 360, 320, 280]) {
      await page.setViewportSize({ width: w, height: 800 });
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) bad.push(w);
    }
    check(`${lang}: no horizontal overflow with the longest numbers`, bad.length === 0, bad);
    await page.setViewportSize({ width: 390, height: 844 });
    await calc('35000000', '1.5', '35', '');
    if (!process.env.E2E_BROWSER) await page.screenshot({ path: shot(`loan-${lang}-mobile.png`), fullPage: true }); // WebKit では撮影機能が挿入するスタイルが CSP の記録に残るため、既定の Chromium だけで撮る

    // 再読み込みで入力は残らない・外部通信なし
    await page.goto(L.url);
    check(`${lang}: nothing is kept after reopening`, (await page.inputValue('#loan-principal')) === '' && (await page.evaluate(() => Object.keys(localStorage).join())) === 'smart_tools_consent');
    check(`${lang}: no external requests`, requests.every((u) => u.startsWith(origin) || u.startsWith('data:')), requests.filter((u) => !u.startsWith(origin)));
    check(`${lang}: no errors / CSP violations`, errors.length === 0, errors);
    await ctx.close();
  }
  await browser.close();
  C.done();
})().catch((e) => { console.error(e); process.exit(1); });
