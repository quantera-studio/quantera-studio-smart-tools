/**
 * E2E: アクセス解析（GA4）と Cookie の同意
 * 実行: node tests/e2e/run.js analytics.e2e.js
 *
 * - Google のタグ（gtag.js）は本物を読み込みますが、Google アナリティクスへの計測リクエスト
 *   （*.google-analytics.com / *.analytics.google.com）はすべてブラウザ内で横取りし、実際には送信しません。
 * - それ以外の外部ホストへの通信は遮断し、記録して失敗にします。
 * - イベントは「ページが gtag に渡した内容（dataLayer）」と「実際に送られる計測リクエスト」の両方で確認します。
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL: URL, shot, createChecker, watch } = require('./lib');

const C = createChecker('analytics');
const check = C.check;
const ID = 'G-1TCVMQ1HCW';
const KEY = 'smart_tools_consent';
const GA_HOST = /^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com)\//;
const GTM_HOST = /^https:\/\/www\.googletagmanager\.com\//;
const ALLOWED_PARAMS = ['tool_name', 'tool_mode', 'action', 'site_language', 'previous_language'];

// 送信してはいけない値（入力・計算結果）。計測リクエストや dataLayer に含まれていないことを確認する
const TEXT = 'SecretTextZq9 機密の文章です user@example.org';
const VALUE = '4567.89';
const RATE = '12.34';
const RESULTS = ['563.67', '563.68', '4,567.89', '4004.21', '4,004.21'];
const DATES = ['2031-03-17', '2031-05-29', '2031/03/17', '2031年3月17日'];
const SENTINELS = ['SecretTextZq9', '機密', 'user@example.org', 'user%40example.org', VALUE, RATE].concat(RESULTS, DATES);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 計測リクエスト（URL のクエリ + 本文の行）を { en, p } のイベントの配列に分解 */
function parseHits(raw) {
  const events = [];
  raw.forEach(({ url, body }) => {
    const base = Object.fromEntries(new globalThis.URL(url).searchParams);
    const lines = (body || '').split('\n').filter(Boolean);
    if (!lines.length) events.push(base);
    lines.forEach((l) => events.push({ ...base, ...Object.fromEntries(new URLSearchParams(l)) }));
  });
  return events;
}

(async () => {
  // 念のため GA の計測ホストはブラウザの名前解決でも無効にする（横取りをすり抜けた送信も Google に届かない）
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP *.google-analytics.com 127.0.0.1:9, MAP google-analytics.com 127.0.0.1:9, MAP *.analytics.google.com 127.0.0.1:9'] });
  const origin = new globalThis.URL(URL).origin;
  const unrouted = [];
  const routedAll = new Set(); // 横取りした GA リクエスト（テスト中に消さない記録）
  const withLang = (l, path = '') => new globalThis.URL(path + (l ? '?lang=' + l : ''), URL).href;

  /** 計測を横取りするコンテキスト。raw: 計測リクエスト / blocked: 想定外の外部通信 / google: Google への全リクエスト */
  async function setup(opts = {}) {
    const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', permissions: ['clipboard-read', 'clipboard-write'], ...(opts.ctx || {}) });
    const rec = { raw: [], blocked: [], google: [], errors: [] };
    await ctx.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:')) return route.continue();
      if (GA_HOST.test(u)) {
        rec.google.push(u);
        rec.raw.push({ url: u, body: route.request().postData() || '' });
        routedAll.add(u);
        return route.fulfill({ status: 204, body: '' });
      }
      if (GTM_HOST.test(u)) { rec.google.push(u); return route.continue(); }
      rec.blocked.push(u);
      return route.abort();
    });
    if (opts.init) await ctx.addInitScript(opts.init);
    // ブラウザが出した GA 宛てのリクエストがすべて横取りされたかを確認（すり抜けたものは unrouted に記録）
    ctx.on('request', (r) => {
      if (!GA_HOST.test(r.url())) return;
      setTimeout(() => { if (!routedAll.has(r.url())) unrouted.push(r.url().slice(0, 100)); }, 1000);
    });
    const page = await ctx.newPage();
    watch(page, rec.errors);
    rec.hits = () => parseHits(rec.raw);
    // 閉じるときの送信（ページを離れるときのビーコン）は横取りをすり抜けることがあるので、閉じる前に GA の送信を止める
    // 再読み込みも同様（フラグは再読み込み後のページには残らないので、読み込み後の計測は通常どおり確認できる）
    rec.reload = async () => {
      await page.evaluate((id) => { window['ga-disable-' + id] = true; }, ID).catch(() => {});
      await page.reload();
    };
    rec.close = async () => {
      for (const pg of ctx.pages()) {
        await pg.evaluate((id) => { window['ga-disable-' + id] = true; }, ID).catch(() => {});
        // ページを離れるときの送信を、横取りが有効なうちに済ませる
        await pg.goto('about:blank').catch(() => {});
      }
      await sleep(300);
      await ctx.close();
    };
    rec.events = (name) => rec.hits().filter((e) => e.en === name);
    /** GA はイベントをまとめて少し遅れて送るので、条件を満たすまで待つ */
    rec.waitFor = async (pred, ms = 12000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (pred(rec.hits())) return true; await sleep(200); }
      return pred(rec.hits());
    };
    return { ctx, page, rec };
  }

  /** ページが gtag に渡したイベント（dataLayer） */
  const layerEvents = (page) => page.evaluate(() => (window.dataLayer || [])
    .filter((a) => a && a[0] === 'event').map((a) => ({ name: a[1], params: JSON.parse(JSON.stringify(a[2] || {})) })));
  const layerCalls = (page, cmd) => page.evaluate((c) => (window.dataLayer || [])
    .filter((a) => a && a[0] === c).map((a) => [a[1], JSON.parse(JSON.stringify(a[2] || {}))]), cmd);
  const gaCookies = async (ctx) => (await ctx.cookies()).filter((c) => /^_ga/.test(c.name)).map((c) => c.name).sort();
  const stored = (page) => page.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'error'; } }, KEY);

  /** 3つのツールをひと通り使う（入力値は上の SENTINELS） */
  async function useAllTools(page) {
    await page.click('[data-tool-link=percent]');
    await page.fill('#percent-value', VALUE);
    await page.fill('#percent-rate', RATE);
    await page.press('#percent-rate', 'Enter');
    await page.click('[data-tool-link=text-counter]');
    await page.fill('#text-input', TEXT);
    await page.click('[data-text-copy]');
    await page.click('[data-tool-link=days]');
    await page.fill('#days-between-start', DATES[0]);
    await page.fill('#days-between-end', DATES[1]);
    await sleep(1500);
  }

  // ------------------------------------------------------------------
  // 1. 未選択：バナーを表示し、Google への通信・Cookie・保存は一切なし（日本語・英語）
  // ------------------------------------------------------------------
  for (const lang of ['ja', 'en']) {
    const { ctx, page, rec } = await setup();
    await page.goto(withLang(lang));
    const banner = page.locator('#consent-banner');
    check(`none ${lang}: banner visible`, await banner.isVisible());
    const text = await banner.innerText();
    check(`none ${lang}: banner text in ${lang}`, lang === 'ja' ? /同意する/.test(text) && /同意しない/.test(text) && /Google アナリティクス/.test(text) : /Accept/.test(text) && /Decline/.test(text) && /Google Analytics/.test(text), text);
    check(`none ${lang}: banner says input is not sent`, lang === 'ja' ? /送信しません/.test(text) : /never sent/.test(text));
    // 「同意する」「同意しない」は同じ見た目・同じ大きさ
    const styles = await page.$$eval('#consent-banner .consent-btn', (els) => els.map((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return [s.backgroundColor, s.color, s.borderColor, s.fontWeight, Math.round(r.height)].join('|'); }));
    check(`none ${lang}: accept/reject equal prominence`, styles.length === 2 && styles[0] === styles[1], styles);
    const policyHref = await page.getAttribute('#consent-banner .consent-link', 'href');
    check(`none ${lang}: policy link in ${lang}`, policyHref === (lang === 'en' ? 'privacy-en.html' : 'privacy.html'), policyHref);
    check(`none ${lang}: footer cookie settings button visible`, await page.locator('.site-footer [data-consent-open]').isVisible());
    check(`none ${lang}: footer privacy link`, (await page.getAttribute('.site-footer [data-privacy-link]', 'href')) === (lang === 'en' ? 'privacy-en.html' : 'privacy.html'));
    await useAllTools(page);
    await sleep(1500);
    check(`none ${lang}: no gtag / dataLayer`, await page.evaluate(() => typeof window.gtag === 'undefined' && typeof window.dataLayer === 'undefined'));
    check(`none ${lang}: no gtag script element`, (await page.$$('script[src*="googletagmanager"]')).length === 0);
    check(`none ${lang}: zero Google requests`, rec.google.length === 0, rec.google);
    check(`none ${lang}: zero other external requests`, rec.blocked.length === 0, rec.blocked);
    check(`none ${lang}: no cookies`, (await ctx.cookies()).length === 0 && (await page.evaluate(() => document.cookie)) === '');
    check(`none ${lang}: nothing stored`, (await page.evaluate(() => localStorage.length + sessionStorage.length)) === 0);
    check(`none ${lang}: no errors`, rec.errors.length === 0, rec.errors);
    if (lang === 'ja') await page.screenshot({ path: shot('analytics-banner-ja.png') });
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 2. 同意しない（キーボードで操作）：保存され、再読み込み後も通信なし
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(withLang('ja'));
    await page.focus('#consent-banner [data-consent-reject]');
    await page.keyboard.press('Enter');
    check('deny: banner hidden', await page.locator('#consent-banner').isHidden());
    check('deny: focus moved to main', await page.evaluate(() => document.activeElement && document.activeElement.id === 'main'));
    const rec1 = await stored(page);
    check('deny: choice stored', rec1 && rec1.v === 1 && rec1.analytics === false && typeof rec1.ts === 'number', rec1);
    check('deny: only the consent record is stored', (await page.evaluate(() => Object.keys(localStorage))).join() === KEY);
    await useAllTools(page);
    await rec.reload();
    check('deny: banner hidden after reload', await page.locator('#consent-banner').isHidden());
    await useAllTools(page);
    await sleep(1500);
    check('deny: no gtag', await page.evaluate(() => typeof window.gtag === 'undefined'));
    check('deny: zero Google requests', rec.google.length === 0, rec.google);
    check('deny: zero other external requests', rec.blocked.length === 0, rec.blocked);
    check('deny: no cookies', (await ctx.cookies()).length === 0);
    check('deny: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 3. 同意する（日本語）：タグ・ID・イベント・重複防止・入力値を送らないこと
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(withLang('ja'));
    check('grant: no Google request before clicking', rec.google.length === 0, rec.google);
    await page.click('#consent-banner [data-consent-accept]');
    check('grant: banner hidden', await page.locator('#consent-banner').isHidden());
    const r = await stored(page);
    check('grant: choice stored', r && r.v === 1 && r.analytics === true, r);
    await page.waitForFunction(() => window.google_tag_manager !== undefined, null, { timeout: 15000 }).catch(() => {});
    const tags = await page.$$eval('script[src*="googletagmanager"]', (e) => e.map((x) => x.src));
    check('grant: gtag.js loaded once with correct ID', tags.length === 1 && tags[0] === 'https://www.googletagmanager.com/gtag/js?id=' + ID, tags);
    check('grant: gtag.js actually loaded', await page.evaluate((id) => !!(window.google_tag_manager && window.google_tag_manager[id]), ID));
    const configs = await layerCalls(page, 'config');
    check('grant: config called exactly once with ID', configs.length === 1 && configs[0][0] === ID, configs);
    check('grant: google signals / ad personalization off', configs[0] && configs[0][1].allow_google_signals === false && configs[0][1].allow_ad_personalization_signals === false, configs);
    const consents = await layerCalls(page, 'consent');
    check('grant: consent default (analytics granted, ads denied)', consents.length === 1 && consents[0][0] === 'default' && consents[0][1].analytics_storage === 'granted' && consents[0][1].ad_storage === 'denied' && consents[0][1].ad_user_data === 'denied' && consents[0][1].ad_personalization === 'denied', consents);

    check('grant: page_view hit sent', await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    check('grant: tool_view(percent) hit sent', await rec.waitFor((h) => h.some((e) => e.en === 'tool_view' && e['ep.tool_name'] === 'percent')));
    check('grant: hits use tid ' + ID, rec.hits().every((e) => e.tid === ID), rec.hits().map((e) => e.tid));
    check('grant: hits say ad storage denied (gcs=G101)', rec.hits().every((e) => e.gcs === 'G101'), rec.hits().map((e) => e.gcs));
    check('grant: GA cookies set after consent', (await gaCookies(ctx)).join() === ['_ga', '_ga_' + ID.slice(2)].join(), await gaCookies(ctx));

    // 割合計算：成功で1回。連続で計算しても1回。入力エラーでは送らない
    await page.fill('#percent-value', VALUE);
    await page.fill('#percent-rate', RATE);
    await page.press('#percent-rate', 'Enter');
    await page.press('#percent-rate', 'Enter');
    await page.press('#percent-rate', 'Enter');
    let ev = await layerEvents(page);
    check('grant: percent calc -> 1 tool_use (rapid repeat throttled)', ev.filter((e) => e.name === 'tool_use').length === 1, ev);
    check('grant: percent tool_use params', JSON.stringify(ev.find((e) => e.name === 'tool_use').params) === JSON.stringify({ tool_name: 'percent', tool_mode: 'percent', site_language: 'ja' }), ev);
    await sleep(1100);
    await page.fill('#percent-value', '');
    await page.press('#percent-rate', 'Enter');
    await page.fill('#percent-value', 'abc');
    await page.press('#percent-rate', 'Enter');
    ev = await layerEvents(page);
    check('grant: validation error -> no tool_use', ev.filter((e) => e.name === 'tool_use').length === 1, ev);
    await page.click('#tab-discount');
    await page.fill('#discount-price', VALUE);
    await page.fill('#discount-rate', RATE);
    await page.press('#discount-rate', 'Enter');
    ev = await layerEvents(page);
    check('grant: discount tool_use with mode', ev.some((e) => e.name === 'tool_use' && e.params.tool_mode === 'discount'), ev);

    // ツール切替：同じツールのクリックでは送らない。別のツールで1回
    await page.click('[data-tool-link=percent]');
    await page.click('[data-tool-link=percent]');
    ev = await layerEvents(page);
    check('grant: same tool click -> no extra tool_view', ev.filter((e) => e.name === 'tool_view').length === 1, ev);
    await page.click('[data-tool-link=text-counter]');
    await page.click('[data-tool-link=text-counter]');
    // 文字数カウント：入力し始めで1回、コピー、クリア
    await page.click('#text-input');
    await page.keyboard.type('Secr', { delay: 20 });
    await page.fill('#text-input', TEXT);
    await page.click('[data-text-copy]');
    await page.waitForTimeout(200);
    await page.click('[data-text-clear]');
    ev = await layerEvents(page);
    const tu = (a) => ev.filter((e) => e.name === 'tool_use' && e.params.tool_name === 'text_counter' && e.params.action === a).length;
    check('grant: text tool_view once', ev.filter((e) => e.name === 'tool_view' && e.params.tool_name === 'text_counter').length === 1, ev);
    check('grant: text input -> 1 tool_use(input)', tu('input') === 1, ev);
    check('grant: text copy -> 1 tool_use(copy)', tu('copy') === 1, ev);
    check('grant: text clear -> 1 tool_use(clear)', tu('clear') === 1, ev);
    // クリア後にもう一度入力し始めたら、もう1回「入力」
    await sleep(1100);
    await page.click('#text-input');
    await page.keyboard.type('Secr', { delay: 20 });
    ev = await layerEvents(page);
    check('grant: typing again after clear -> 2nd tool_use(input)', tu('input') === 2, ev);

    // 日数計算：入力のたびに自動計算されても、落ち着いてから1回だけ
    await page.click('[data-tool-link=days]');
    // 連続した入力（ブラウザ内でまとめて実行し、テスト環境の速度に左右されないようにする）
    await page.evaluate((d) => {
      const start = document.getElementById('days-between-start');
      const end = document.getElementById('days-between-end');
      const set = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
      ['2031-03-10', '2031-03-11', '2031-03-12', d[0]].forEach((v) => set(start, v));
      set(end, d[1]);
      start.closest('form').querySelector('[data-set-today]').click();
      set(start, d[0]);
    }, DATES);
    await sleep(500);
    ev = await layerEvents(page);
    check('grant: days not sent while still typing', !ev.some((e) => e.name === 'tool_use' && e.params.tool_name === 'days'), ev);
    await sleep(1000);
    ev = await layerEvents(page);
    check('grant: days -> 1 tool_use(between) after settle', ev.filter((e) => e.name === 'tool_use' && e.params.tool_name === 'days').length === 1 && ev.some((e) => e.params.tool_mode === 'between'), ev);
    // 入力が不完全（計算できない）なら送らない
    await page.click('#days-tab-until').catch(() => {});
    await page.fill('#days-until-target', '').catch(() => {});
    await sleep(1200);
    ev = await layerEvents(page);
    check('grant: incomplete days input -> no extra tool_use', ev.filter((e) => e.name === 'tool_use' && e.params.tool_name === 'days').length === 1, ev);

    // 言語の切替：変わったときに1回だけ。同じ言語のクリックでは送らない
    const pageViewsBeforeLang = (await rec.waitFor(() => false, 6000), rec.events('page_view').length);
    check('grant: exactly 1 page_view hit after tool switches (no duplicates)', pageViewsBeforeLang === 1, rec.events('page_view').map((e) => e.dl));
    await page.click('.lang-btn[data-lang=en]');
    await page.click('.lang-btn[data-lang=en]');
    ev = await layerEvents(page);
    const lc = ev.filter((e) => e.name === 'language_change');
    check('grant: language_change once', lc.length === 1, ev);
    check('grant: language_change params', lc[0] && JSON.stringify(lc[0].params) === JSON.stringify({ previous_language: 'ja', site_language: 'en' }), lc);
    await page.click('.lang-btn[data-lang=ja]');
    ev = await layerEvents(page);
    check('grant: switch back -> second language_change', ev.filter((e) => e.name === 'language_change').length === 2 && ev.filter((e) => e.name === 'language_change')[1].params.previous_language === 'en', ev);
    check('grant: still one config (our code adds no page_view)', (await layerCalls(page, 'config')).length === 1);

    // すべて送り終わるのを待ってから、内容を確認
    check('grant: language_change hit sent', await rec.waitFor((h) => h.filter((e) => e.en === 'language_change').length === 2));
    await rec.waitFor(() => false, 7000); // 履歴変更によるページビュー（GA 側の設定）が届くのを待つ
    const hits = rec.hits();
    const all = JSON.stringify(rec.raw) + JSON.stringify(await page.evaluate(() => JSON.stringify(Array.from(window.dataLayer || [], (a) => Array.from(a || [])))));
    const decoded = (() => { try { return decodeURIComponent(all); } catch (e) { return all; } })();
    const leaked = SENTINELS.filter((s) => all.includes(s) || decoded.includes(s));
    check('grant: no input / numbers / dates / results / email in any hit or dataLayer', leaked.length === 0, leaked);
    const ours = hits.filter((e) => ['tool_view', 'tool_use', 'language_change'].includes(e.en));
    const custom = [...new Set(ours.flatMap((e) => Object.keys(e).filter((k) => /^epn?\./.test(k)).map((k) => k.replace(/^epn?\./, ''))))];
    check('grant: our events carry only allowed params', custom.every((k) => ALLOWED_PARAMS.includes(k)), custom);
    // GA の拡張計測（管理画面の設定）が自動で付けるパラメータ。入力値が含まれないことは上の SENTINELS で確認済み
    const autoParams = [...new Set(hits.filter((e) => !ours.includes(e)).flatMap((e) => Object.keys(e).filter((k) => /^epn?\./.test(k))))];
    check('grant: no automatic event params (e.g. form_id)', autoParams.length === 0, autoParams);
    check('grant: custom events all reached GA', ours.filter((e) => e.en === 'tool_view').length === 3 && ours.filter((e) => e.en === 'tool_use').length === 7 && ours.filter((e) => e.en === 'language_change').length === 2,
      ours.map((e) => [e.en, e['ep.tool_name'], e['ep.tool_mode'] || e['ep.action'] || '']));
    check('grant: page_location has no input (only ?lang)', hits.every((e) => !e.dl || /^https?:\/\/[^/]+\/(\?lang=(ja|en))?$/.test(e.dl)), [...new Set(hits.map((e) => e.dl))]);
    // GA 管理画面の拡張計測（ブラウザの履歴イベントに基づくページの変更）が有効なら、?lang= の書き換えでページビューが追加される
    check('grant: exactly 1 page_view after tool and language switches', rec.events('page_view').length === 1, rec.events('page_view').map((e) => e.dl));
    // GA4 管理画面で「フォームの操作」をオフにしたので form_start / form_submit は送られない
    const otherEvents = [...new Set(hits.map((e) => e.en))].filter((n) => !['page_view', 'tool_view', 'tool_use', 'language_change', 'user_engagement'].includes(n));
    check('grant: no other automatic events (form interactions OFF)', otherEvents.length === 0, otherEvents);
    check('grant: no external request except Google Analytics', rec.blocked.length === 0, rec.blocked);
    check('grant: no errors / CSP violations', rec.errors.length === 0, rec.errors);

    // --------------------------------------------------------------
    // 4. 同意の撤回（フッターの「Cookie 設定」）：Cookie 削除・以後送信なし
    // --------------------------------------------------------------
    const opener = page.locator('.site-footer [data-consent-open]');
    await opener.click();
    check('withdraw: banner reopened', await page.locator('#consent-banner').isVisible());
    check('withdraw: focus moved into banner', await page.evaluate(() => document.activeElement && document.activeElement.id === 'consent-banner'));
    check('withdraw: current state shown', await page.locator('#consent-banner [data-consent-state=granted]').isVisible());
    const before = rec.raw.length;
    await page.click('#consent-banner [data-consent-reject]');
    check('withdraw: focus returned to opener', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-consent-open')));
    check('withdraw: stored as declined', (await stored(page)).analytics === false);
    check('withdraw: GA cookies deleted', (await gaCookies(ctx)).length === 0, await gaCookies(ctx));
    check('withdraw: ga-disable flag set', await page.evaluate((id) => window['ga-disable-' + id] === true, ID));
    await page.click('[data-tool-link=percent]');
    await page.click('#tab-percent');
    await page.fill('#percent-value', VALUE); await page.fill('#percent-rate', RATE); await page.press('#percent-rate', 'Enter');
    await page.click('[data-tool-link=text-counter]');
    await page.fill('#text-input', TEXT);
    await page.click('.lang-btn[data-lang=en]');
    await sleep(7000);
    check('withdraw: no hits after withdrawal', rec.raw.length === before, rec.hits().slice(before).map((e) => e.en));
    check('withdraw: no GA cookies recreated', (await gaCookies(ctx)).length === 0, await gaCookies(ctx));

    // --------------------------------------------------------------
    // 5. 同じページで再同意：ページビューは重複しない
    // --------------------------------------------------------------
    await opener.click();
    check('regrant: banner shows declined state', await page.locator('#consent-banner [data-consent-state=denied]').isVisible());
    await page.click('#consent-banner [data-consent-accept]');
    check('regrant: config not called again', (await layerCalls(page, 'config')).length === 1);
    check('regrant: gtag.js not loaded twice', (await page.$$('script[src*="googletagmanager"]')).length === 1);
    await page.fill('#text-input', '');
    await page.fill('#text-input', TEXT);
    check('regrant: events sent again', await rec.waitFor((h) => h.slice(0).filter((e) => e.en === 'tool_use').length > 7));
    await rec.waitFor(() => false, 3000);
    check('regrant: no new page_view hit', rec.hits().slice(before).every((e) => e.en !== 'page_view'), rec.hits().slice(before).map((e) => e.en));
    const leaked2 = SENTINELS.filter((s) => JSON.stringify(rec.raw).includes(s) || decodeURIComponent(JSON.stringify(rec.raw)).includes(s));
    check('regrant: still no input in hits', leaked2.length === 0, leaked2);
    check('regrant: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 6. 英語ページで同意・再読み込み後は自動で計測（ページビュー1回）
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(withLang('en') + '#days');
    await page.click('#consent-banner [data-consent-accept]');
    check('en: tool_view(days) in en', await rec.waitFor((h) => h.some((e) => e.en === 'tool_view' && e['ep.tool_name'] === 'days' && e['ep.site_language'] === 'en')));
    check('en: config site_language en', (await layerCalls(page, 'config'))[0][1].site_language === 'en');
    rec.raw.length = 0;
    await rec.reload();
    check('reload: banner stays hidden', await page.locator('#consent-banner').isHidden());
    check('reload: gtag loaded without clicking', await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    check('reload: config once', (await layerCalls(page, 'config')).length === 1);
    await rec.waitFor(() => false, 5000);
    check('reload: exactly 1 page_view', rec.events('page_view').length === 1, rec.events('page_view').length);
    check('reload: tool_view once', rec.events('tool_view').length === 1, rec.events('tool_view'));
    // 参考：言語を1回切り替えたとき（URL の ?lang= が変わる）。追加のページビューは GA 管理画面の拡張計測によるもの
    await page.click('.lang-btn[data-lang=ja]');
    await rec.waitFor(() => false, 8000);
    check('lang switch: our code adds no page_view (config once)', (await layerCalls(page, 'config')).length === 1);
    // GA4 管理画面で「ブラウザの履歴イベントに基づくページの変更」をオフにしたので、言語を切り替えてもページビューは 1 回のまま
    check('lang switch: page_view not duplicated (GA history-based page changes OFF)', rec.events('page_view').length === 1, rec.events('page_view').map((e) => e.dl));
    check('lang switch: language_change hit sent', rec.events('language_change').length === 1, rec.events('language_change'));
    check('reload: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 7. 期限切れ・壊れた記録・別バージョン：もう一度確認し、計測しない
  // ------------------------------------------------------------------
  for (const [name, value] of [
    ['expired (400 days)', JSON.stringify({ v: 1, analytics: true, ts: Date.now() - 400 * 86400000 })],
    ['broken JSON', '{not json'],
    ['other version', JSON.stringify({ v: 99, analytics: true, ts: Date.now() })],
    ['future timestamp', JSON.stringify({ v: 1, analytics: true, ts: Date.now() + 30 * 86400000 })]
  ]) {
    const { ctx, page, rec } = await setup({ init: `try { localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(value)}); } catch (e) {}` });
    await page.goto(withLang('ja'));
    await sleep(800);
    check(`${name}: banner shown again`, await page.locator('#consent-banner').isVisible());
    check(`${name}: no Google request`, rec.google.length === 0, rec.google);
    check(`${name}: no errors`, rec.errors.length === 0, rec.errors);
    await rec.close();
  }
  {
    // 365 日以内なら同意は有効
    const { ctx, page, rec } = await setup({ init: `localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify({ v: 1, analytics: true, ts: Date.now() - 300 * 86400000 }))});` });
    await page.goto(withLang('ja'));
    check('300 days: still valid -> measuring', await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    check('300 days: banner hidden', await page.locator('#consent-banner').isHidden());
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 8. localStorage が使えない環境：選択はそのページの間だけ有効、毎回確認
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup({ init: "Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { throw new DOMException('blocked', 'SecurityError'); } });" });
    await page.goto(withLang('ja'));
    check('no storage: banner shown', await page.locator('#consent-banner').isVisible());
    check('no storage: no Google request before consent', rec.google.length === 0);
    await page.click('#consent-banner [data-consent-accept]');
    check('no storage: accept works for this page', await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    check('no storage: banner hidden', await page.locator('#consent-banner').isHidden());
    rec.google.length = 0;
    await rec.reload();
    await sleep(1500);
    check('no storage: asked again after reload', await page.locator('#consent-banner').isVisible());
    check('no storage: not measuring after reload', rec.google.length === 0 && (await page.evaluate(() => typeof window.gtag)) === 'undefined', rec.google);
    check('no storage: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 9. プライバシーポリシー（日本語・英語）
  // ------------------------------------------------------------------
  for (const [lang, path, other] of [['ja', 'privacy.html', 'privacy-en.html'], ['en', 'privacy-en.html', 'privacy.html']]) {
    const { ctx, page, rec } = await setup();
    const res = await page.goto(new globalThis.URL(path, URL).href);
    check(`policy ${lang}: 200`, res.status() === 200);
    check(`policy ${lang}: html lang`, (await page.getAttribute('html', 'lang')) === lang);
    const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content');
    const idxCsp = await (async () => { const p2 = await ctx.newPage(); await p2.goto(URL); const c = await p2.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content'); await p2.close(); return c; })();
    check(`policy ${lang}: same CSP as index`, csp === idxCsp, csp);
    const h = await page.$$eval('h1, h2, h3', (els) => els.map((e) => +e.tagName[1]));
    check(`policy ${lang}: one h1 first, no skipped levels`, h[0] === 1 && h.filter((x) => x === 1).length === 1 && h.every((x, i) => i === 0 || x <= h[i - 1] + 1), h);
    const body = await page.innerText('main');
    const must = lang === 'ja'
      ? ['Google アナリティクス', '_ga_1TCVMQ1HCW', '送信しない情報', '同意しない', 'smart_tools_consent', '12 か月', 'お問い合わせ', '運営者', 'QUANTERA SMART TOOLS', 'support@quanteraonline.com', '運営者の氏名・住所', '遅滞なく回答', '苦情の申出先']
      : ['Google Analytics', '_ga_1TCVMQ1HCW', 'never sent', 'Decline', 'smart_tools_consent', '12 months', 'Contact', 'Operator', 'QUANTERA SMART TOOLS', 'support@quanteraonline.com', 'Operator’s name and address', 'without delay', 'Complaints'];
    const missing = must.filter((m) => !body.includes(m));
    check(`policy ${lang}: key content present`, missing.length === 0, missing);
    const emails = [...new Set((await page.content()).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [])];
    check(`policy ${lang}: only the contact email is listed`, emails.join() === 'support@quanteraonline.com', emails);
    check(`policy ${lang}: contact is a mailto link`, (await page.getAttribute('.policy-contact a', 'href')) === 'mailto:support@quanteraonline.com');
    check(`policy ${lang}: no unfinished text`, !/TODO|準備中|being prepared|TBD/i.test(await page.content()));
    check(`policy ${lang}: hreflang alternates`, (await page.$$eval('link[rel=alternate][hreflang]', (e) => e.map((x) => x.hreflang).sort().join())) === 'en,ja');
    check(`policy ${lang}: language link`, (await page.getAttribute(`.lang-switch a[href="${other}"]`, 'href')) === other);
    check(`policy ${lang}: state "not chosen" shown`, await page.locator('main [data-consent-state=none]').isVisible());
    check(`policy ${lang}: banner shown`, await page.locator('#consent-banner').isVisible());
    // ポリシーのページの操作でも同意を変更できる
    await page.click('main [data-consent-reject]');
    check(`policy ${lang}: reject from page`, (await stored(page)).analytics === false && await page.locator('main [data-consent-state=denied]').isVisible() && await page.locator('#consent-banner').isHidden());
    check(`policy ${lang}: no Google request when declined`, rec.google.length === 0, rec.google);
    await page.click('main [data-consent-accept]');
    check(`policy ${lang}: accept from page`, (await stored(page)).analytics === true && await page.locator('main [data-consent-state=granted]').isVisible());
    check(`policy ${lang}: page_view sent after accept`, await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    await page.click('main [data-consent-reject]');
    check(`policy ${lang}: withdraw deletes cookies`, (await gaCookies(ctx)).length === 0);
    // 戻るリンク
    const back = await page.getAttribute('.policy-back a', 'href');
    check(`policy ${lang}: back link`, back === (lang === 'en' ? './?lang=en' : './'), back);
    check(`policy ${lang}: no unexpected external requests`, rec.blocked.length === 0, rec.blocked);
    check(`policy ${lang}: no errors`, rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 10. スマートフォン：はみ出し・押しやすさ
  // ------------------------------------------------------------------
  for (const [name, path] of [['index', '?lang=ja'], ['index en', '?lang=en'], ['policy', 'privacy.html'], ['policy en', 'privacy-en.html']]) {
    const { ctx, page, rec } = await setup({ ctx: { ...devices['iPhone SE'] } });
    await page.goto(new globalThis.URL(path, URL).href);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`mobile ${name}: no horizontal overflow`, overflow <= 0, overflow);
    const small = await page.$$eval('#consent-banner button, #consent-banner a, .site-footer a, .site-footer button', (els) => els.filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.height < 32).length);
    check(`mobile ${name}: consent controls >= 32px`, small === 0, small);
    if (name === 'index') await page.screenshot({ path: shot('analytics-banner-mobile.png') });
    await rec.close();
  }

  await sleep(1500);
  check('every Google Analytics request was intercepted (none could reach Google)', unrouted.length === 0, unrouted);
  await browser.close();
  C.done();
})().catch((e) => { console.error(e); process.exit(1); });
