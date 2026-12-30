/**
 * E2E: アクセス解析（GA4）と Cookie の同意
 * 実行: node tests/e2e/run.js analytics.e2e.js
 *
 * - Google のタグ（gtag.js）は本物を読み込みますが、Google アナリティクスへの計測リクエスト
 *   （*.google-analytics.com / *.analytics.google.com）はすべてブラウザ内で横取りし、実際には送信しません。
 * - それ以外の外部ホストへの通信は遮断し、記録して失敗にします。
 * - ページを離れるときの送信（ビーコン）は横取りをすり抜けることがあるため、計測ホストはブラウザの名前解決で
 *   ローカルの偽サーバー（lib.js の startFakeGA）に向け、そこで受け取った分も記録します（Google へは届きません）。
 * - イベントは「ページが gtag に渡した内容（dataLayer）」と「実際に送られる計測リクエスト」の両方で確認します。
 * - 各ツールは独立したページです。ページを開くたびにページビュー 1 回・ツールのページなら tool_view 1 回、
 *   トップページ（ツール一覧）では tool_view なし、言語の切り替え（別のページへ移動）では language_change 1 回。
 */
'use strict';
const { chromium, devices } = require('playwright');
const { BASE_URL, shot, createChecker, watch, startFakeGA, fakeGALaunchOptions } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const URL = at('');
const PAGE = { percent: at('percent/'), 'text-counter': at('text-counter/'), days: at('days/'), loan: at('loan/'), 'qr-code': at('qr-code/') };
const PAGE_EN = { hub: at('en/'), percent: at('en/percent/'), 'text-counter': at('en/text-counter/'), days: at('en/days/'), loan: at('en/loan/'), 'qr-code': at('en/qr-code/') };
// 計測してよいページの URL（page_location はこのどれか。入力値やクエリを含まない）
const SITE_URLS = [URL, PAGE.percent, PAGE['text-counter'], PAGE.days, PAGE_EN.hub, PAGE_EN.percent, PAGE_EN['text-counter'], PAGE_EN.days, PAGE.loan, PAGE['qr-code'], PAGE_EN.loan, PAGE_EN['qr-code'], at('privacy'), at('privacy-en')]
  .map((u) => u.replace(/^https?:\/\/[^/]+/, ''));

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
  // GA の計測ホストはブラウザの名前解決でローカルの偽サーバーへ向ける（横取りをすり抜けた送信も Google に届かない）
  const fake = await startFakeGA();
  const browser = await chromium.launch(fakeGALaunchOptions(fake.port));
  const origin = new globalThis.URL(URL).origin;
  const unrouted = [];
  const routedAll = new Set(); // 横取りした GA リクエスト（テスト中に消さない記録）
  const fakeAll = new Set();   // 偽サーバーが受け取った GA リクエスト
  const fakeHosts = new Set();
  let current = null;          // 今のテストの記録先
  fake.onHit((hit) => {
    fakeAll.add(hit.url);
    fakeHosts.add(hit.host.replace(/:\d+$/, ''));
    if (current) { current.google.push(hit.url); current.raw.push({ url: hit.url, body: hit.body, beacon: true }); }
  });
  const withLang = (l, path = '') => at((l === 'en' ? 'en/' : '') + path);

  /** 計測を横取りするコンテキスト。raw: 計測リクエスト / blocked: 想定外の外部通信 / google: Google への全リクエスト */
  async function setup(opts = {}) {
    const ctx = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', permissions: ['clipboard-read', 'clipboard-write'], ...(opts.ctx || {}) });
    const rec = { raw: [], blocked: [], google: [], errors: [] };
    current = rec;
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
      setTimeout(() => { if (!routedAll.has(r.url()) && !fakeAll.has(r.url())) unrouted.push(r.url().slice(0, 100)); }, 1500);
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
      if (current === rec) current = null;
    };
    /** リンクで別のページへ移動（通常のページ遷移。離れるページの未送信分は偽サーバーで受け取る） */
    rec.go = async (sel, url) => { await Promise.all([page.waitForURL(url), page.click(sel)]); await page.waitForLoadState('load'); };
    /** ページの URL ごとのイベント数（page_view・tool_view が各ページ 1 回か確認する） */
    rec.byPage = (name) => rec.events(name).reduce((m, e) => { const k = new globalThis.URL(e.dl).pathname; m[k] = (m[k] || 0) + 1; return m; }, {});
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

  /** 3つのツールのページをリンクで移動しながらひと通り使い、言語も切り替える（入力値は上の SENTINELS） */
  async function useAllTools(page, lang = 'ja') {
    const pages = lang === 'en' ? PAGE_EN : PAGE;
    const go = async (sel, url) => { await Promise.all([page.waitForURL(url), page.click(sel)]); };
    if (page.url() !== pages.percent) await go('[data-tool-link=percent], [data-tool-card=percent]', pages.percent);
    await page.fill('#percent-value', VALUE);
    await page.fill('#percent-rate', RATE);
    await page.press('#percent-rate', 'Enter');
    await go('[data-tool-link=text-counter]', pages['text-counter']);
    await page.fill('#text-input', TEXT);
    await page.click('[data-text-copy]');
    await go('[data-tool-link=days]', pages.days);
    await page.fill('#days-between-start', DATES[0]);
    await page.fill('#days-between-end', DATES[1]);
    const other = lang === 'en' ? 'ja' : 'en';
    await go(`.lang-switch a[hreflang=${other}]`, (other === 'en' ? PAGE_EN : PAGE).days);
    await go(`.lang-switch a[hreflang=${lang}]`, pages.days);
    await sleep(1500);
  }

  // ------------------------------------------------------------------
  // 1. 未選択：バナーを表示し、Google への通信・Cookie・保存は一切なし（日本語・英語）
  // ------------------------------------------------------------------
  for (const lang of ['ja', 'en']) {
    const { ctx, page, rec } = await setup();
    await page.goto(withLang(lang));  // トップページ（ツール一覧）
    const banner = page.locator('#consent-banner');
    check(`none ${lang}: banner visible`, await banner.isVisible());
    const text = await banner.innerText();
    check(`none ${lang}: banner text in ${lang}`, lang === 'ja' ? /同意する/.test(text) && /同意しない/.test(text) && /Google アナリティクス/.test(text) : /Accept/.test(text) && /Decline/.test(text) && /Google Analytics/.test(text), text);
    check(`none ${lang}: banner says input is not sent`, lang === 'ja' ? /送信しません/.test(text) : /never sent/.test(text));
    // 「同意する」「同意しない」は同じ見た目・同じ大きさ
    const styles = await page.$$eval('#consent-banner .consent-btn', (els) => els.map((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return [s.backgroundColor, s.color, s.borderColor, s.fontWeight, Math.round(r.height)].join('|'); }));
    check(`none ${lang}: accept/reject equal prominence`, styles.length === 2 && styles[0] === styles[1], styles);
    const policyHref = await page.getAttribute('#consent-banner .consent-link', 'href');
    check(`none ${lang}: policy link in ${lang}`, policyHref === (lang === 'en' ? '/privacy-en' : '/privacy'), policyHref);
    check(`none ${lang}: footer cookie settings button visible`, await page.locator('.site-footer [data-consent-open]').isVisible());
    check(`none ${lang}: footer privacy link`, (await page.getAttribute('.site-footer [data-privacy-link]', 'href')) === (lang === 'en' ? '/privacy-en' : '/privacy'));
    await useAllTools(page, lang);
    check(`none ${lang}: banner still shown on every page until chosen`, await page.locator('#consent-banner').isVisible());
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
    await page.goto(PAGE.percent);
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
    await page.goto(URL);
    check('deny: banner hidden on the hub too', await page.locator('#consent-banner').isHidden());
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
  // 3. 同意する（日本語・割合計算のページ）：タグ・ID・イベント・重複防止・入力値を送らないこと
  //    → 文字数カウント・日数計算のページへ移動（ページごとにページビュー 1 回・tool_view 1 回）
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(PAGE.percent);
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

    // 表示中のツールのリンク：読み込み直さず、tool_view も増えない
    await page.click('[data-tool-link=percent]');
    await page.click('[data-tool-link=percent]');
    ev = await layerEvents(page);
    check('grant: current tool link -> no reload, no extra tool_view', page.url() === PAGE.percent && ev.filter((e) => e.name === 'tool_view').length === 1 && (await layerCalls(page, 'config')).length === 1, ev);

    // 言語の切り替え（英語のページへのリンク）：移動の直前に language_change を1回。
    // ここでは送信内容を同じページで確かめるため、テスト側で移動だけを止める（ページのスクリプトの後に実行される window のリスナー）
    await page.evaluate(() => { window.__stopNav = (e) => { if (e.target.closest('.lang-switch a')) e.preventDefault(); }; window.addEventListener('click', window.__stopNav); });
    await page.click('.lang-switch a[hreflang=en]');
    await page.click('.lang-switch a[hreflang=en]');
    await page.click('.lang-switch a[lang=ja]'); // 表示中の言語のリンクでは送らない
    ev = await layerEvents(page);
    const lc = ev.filter((e) => e.name === 'language_change');
    check('grant: language_change once (repeat / current-language click do not resend)', lc.length === 1, ev);
    check('grant: language_change params', lc[0] && JSON.stringify(lc[0].params) === JSON.stringify({ previous_language: 'ja', site_language: 'en' }), lc);
    check('grant: language_change hit sent', await rec.waitFor((h) => h.some((e) => e.en === 'language_change' && e['ep.previous_language'] === 'ja' && e['ep.site_language'] === 'en')));
    check('grant: still one config on this page (our code adds no page_view)', (await layerCalls(page, 'config')).length === 1);

    // 文字数カウントのページへ移動：このページでページビュー1回・tool_view 1回
    await rec.go('[data-tool-link=text-counter]', PAGE['text-counter']);
    check('text page: config once on the new page', (await layerCalls(page, 'config')).length === 1 && (await layerCalls(page, 'config'))[0][1].site_language === 'ja');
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
    check('text page: tool_view once', ev.filter((e) => e.name === 'tool_view').length === 1 && ev.filter((e) => e.name === 'tool_view' && e.params.tool_name === 'text_counter').length === 1, ev);
    check('text page: input -> 1 tool_use(input)', tu('input') === 1, ev);
    check('text page: copy -> 1 tool_use(copy)', tu('copy') === 1, ev);
    check('text page: clear -> 1 tool_use(clear)', tu('clear') === 1, ev);
    // クリア後にもう一度入力し始めたら、もう1回「入力」
    await sleep(1100);
    await page.click('#text-input');
    await page.keyboard.type('Secr', { delay: 20 });
    ev = await layerEvents(page);
    check('text page: typing again after clear -> 2nd tool_use(input)', tu('input') === 2, ev);

    // 日数計算のページへ移動：入力のたびに自動計算されても、落ち着いてから1回だけ
    await rec.go('[data-tool-link=days]', PAGE.days);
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
    check('days page: not sent while still typing', !ev.some((e) => e.name === 'tool_use' && e.params.tool_name === 'days'), ev);
    await sleep(1000);
    ev = await layerEvents(page);
    check('days page: 1 tool_use(between) after settle', ev.filter((e) => e.name === 'tool_use' && e.params.tool_name === 'days').length === 1 && ev.some((e) => e.params.tool_mode === 'between'), ev);
    check('days page: tool_view once', ev.filter((e) => e.name === 'tool_view').length === 1, ev);
    // 入力が不完全（計算できない）なら送らない
    await page.click('#days-tab-until').catch(() => {});
    await page.fill('#days-until-target', '').catch(() => {});
    await sleep(1200);
    ev = await layerEvents(page);
    check('days page: incomplete input -> no extra tool_use', ev.filter((e) => e.name === 'tool_use' && e.params.tool_name === 'days').length === 1, ev);

    // すべて送り終わるのを待ってから、3ページ分の送信内容を確認
    await rec.waitFor(() => false, 7000);
    const hits = rec.hits();
    check('grant: exactly 1 page_view per page (3 pages)', JSON.stringify(rec.byPage('page_view')) === JSON.stringify({ '/percent/': 1, '/text-counter/': 1, '/days/': 1 }), rec.byPage('page_view'));
    check('grant: exactly 1 tool_view per page', JSON.stringify(rec.byPage('tool_view')) === JSON.stringify({ '/percent/': 1, '/text-counter/': 1, '/days/': 1 }) && rec.events('tool_view').map((e) => e['ep.tool_name']).join() === 'percent,text_counter,days', rec.events('tool_view').map((e) => [e.dl, e['ep.tool_name']]));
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
    check('grant: custom events all reached GA', ours.filter((e) => e.en === 'tool_view').length === 3 && ours.filter((e) => e.en === 'tool_use').length === 7 && ours.filter((e) => e.en === 'language_change').length === 1,
      ours.map((e) => [e.en, e['ep.tool_name'], e['ep.tool_mode'] || e['ep.action'] || '']));
    check('grant: page_location is one of the site pages (no query, no input)', hits.every((e) => !e.dl || SITE_URLS.includes(new globalThis.URL(e.dl).pathname + new globalThis.URL(e.dl).search)), [...new Set(hits.map((e) => e.dl))]);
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
    let before = rec.raw.length;
    await page.click('#consent-banner [data-consent-reject]');
    check('withdraw: focus returned to opener', await page.evaluate(() => document.activeElement && document.activeElement.hasAttribute('data-consent-open')));
    check('withdraw: stored as declined', (await stored(page)).analytics === false);
    check('withdraw: GA cookies deleted', (await gaCookies(ctx)).length === 0, await gaCookies(ctx));
    check('withdraw: ga-disable flag set', await page.evaluate((id) => window['ga-disable-' + id] === true, ID));
    await page.click('#days-tab-between');
    await page.fill('#days-between-start', DATES[0]); await page.fill('#days-between-end', '2031-06-01');
    await sleep(7000);
    check('withdraw: no hits after withdrawal (same page)', rec.raw.length === before, parseHits(rec.raw.slice(before)).map((e) => e.en));
    check('withdraw: no GA cookies recreated', (await gaCookies(ctx)).length === 0, await gaCookies(ctx));

    // --------------------------------------------------------------
    // 5. 同じページで再同意：ページビューは重複しない
    // --------------------------------------------------------------
    await opener.click();
    check('regrant: banner shows declined state', await page.locator('#consent-banner [data-consent-state=denied]').isVisible());
    await page.click('#consent-banner [data-consent-accept]');
    check('regrant: config not called again', (await layerCalls(page, 'config')).length === 1);
    check('regrant: gtag.js not loaded twice', (await page.$$('script[src*="googletagmanager"]')).length === 1);
    await page.fill('#days-between-end', '2031-06-02');
    check('regrant: events sent again', await rec.waitFor(() => parseHits(rec.raw.slice(before)).some((e) => e.en === 'tool_use')));
    await rec.waitFor(() => false, 3000);
    check('regrant: no new page_view hit', parseHits(rec.raw.slice(before)).every((e) => e.en !== 'page_view'), parseHits(rec.raw.slice(before)).map((e) => [e.en, e.dl]));
    const leaked2 = SENTINELS.filter((s) => JSON.stringify(rec.raw).includes(s) || decodeURIComponent(JSON.stringify(rec.raw)).includes(s));
    check('regrant: still no input in hits', leaked2.length === 0, leaked2);

    // 撤回したまま別のページへ移動・言語を切り替えても、どのページからも送信しない
    await opener.click();
    await page.click('#consent-banner [data-consent-reject]');
    before = rec.raw.length;
    await useAllTools(page);
    await page.goto(URL);
    await Promise.all([page.waitForURL(PAGE_EN.hub), page.click('.lang-switch a[hreflang=en]')]);
    await sleep(7000);
    check('withdraw: no hits on any page after withdrawal (incl. language switch)', rec.raw.length === before, parseHits(rec.raw.slice(before)).map((e) => [e.en, e.dl]));
    check('withdraw: gtag not loaded on later pages', await page.evaluate(() => typeof window.gtag === 'undefined' && !document.querySelector('script[src*="googletagmanager"]')));
    check('withdraw: no GA cookies on later pages', (await gaCookies(ctx)).length === 0, await gaCookies(ctx));
    check('regrant/withdraw: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 6. 英語のページで同意・再読み込み後は自動で計測（ページビュー1回）→ 日本語のページへ切り替え
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(PAGE_EN.days);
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
    // 日本語のページへ切り替え（別のページへの移動）：移動前に language_change、移動先でページビュー1回・tool_view 1回
    rec.raw.length = 0;
    await rec.go('.lang-switch a[hreflang=ja]', PAGE.days);
    check('lang switch: new page is ja, config site_language ja', (await page.getAttribute('html', 'lang')) === 'ja' && (await layerCalls(page, 'config'))[0][1].site_language === 'ja');
    await rec.waitFor(() => false, 8000);
    const lc = rec.events('language_change');
    check('lang switch: language_change sent once from the English page (beacon when leaving)', lc.length === 1 && lc[0]['ep.previous_language'] === 'en' && lc[0]['ep.site_language'] === 'ja' && new globalThis.URL(lc[0].dl).pathname === '/en/days/', lc);
    check('lang switch: 1 page_view on the Japanese page', JSON.stringify(rec.byPage('page_view')) === JSON.stringify({ '/days/': 1 }), rec.byPage('page_view'));
    check('lang switch: 1 tool_view(days, ja) on the Japanese page', rec.events('tool_view').length === 1 && rec.events('tool_view')[0]['ep.site_language'] === 'ja' && rec.events('tool_view')[0]['ep.tool_name'] === 'days', rec.events('tool_view'));
    check('lang switch: no errors', rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 6b. トップページ（ツール一覧）：tool_view は送らない。カードからツールのページへ
  // ------------------------------------------------------------------
  {
    const { ctx, page, rec } = await setup();
    await page.goto(URL);
    check('hub: no Google request before consent', rec.google.length === 0, rec.google);
    await page.click('#consent-banner [data-consent-accept]');
    check('hub: page_view sent', await rec.waitFor((h) => h.some((e) => e.en === 'page_view')));
    await rec.waitFor(() => false, 6000);
    check('hub: no tool_view on the hub', rec.events('tool_view').length === 0 && !(await layerEvents(page)).some((e) => e.name === 'tool_view'), rec.events('tool_view'));
    // 英語のトップページへ
    await rec.go('.lang-switch a[hreflang=en]', PAGE_EN.hub);
    await rec.waitFor(() => false, 6000);
    const lc = rec.events('language_change');
    check('hub: language_change once (ja -> en)', lc.length === 1 && lc[0]['ep.previous_language'] === 'ja' && lc[0]['ep.site_language'] === 'en', lc);
    check('hub: still no tool_view after moving to /en/', rec.events('tool_view').length === 0, rec.events('tool_view'));
    // カードから割合計算（英語）のページへ
    await rec.go('[data-tool-card=percent]', PAGE_EN.percent);
    check('hub -> tool: tool_view(percent, en) once', await rec.waitFor((h) => h.filter((e) => e.en === 'tool_view').length === 1 && h.some((e) => e.en === 'tool_view' && e['ep.tool_name'] === 'percent' && e['ep.site_language'] === 'en')));
    await rec.waitFor(() => false, 5000);
    check('hub -> tool: one page_view per page', JSON.stringify(rec.byPage('page_view')) === JSON.stringify({ '/': 1, '/en/': 1, '/en/percent/': 1 }), rec.byPage('page_view'));
    check('hub -> tool: tool_view total 1', rec.events('tool_view').length === 1, rec.events('tool_view'));
    check('hub: no errors', rec.errors.length === 0 && rec.blocked.length === 0, [rec.errors, rec.blocked]);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 6c. 旧 URL（/?lang=en#days・/#text-counter）：移動元のトップページでは計測せず、移動先で1回だけ
  // ------------------------------------------------------------------
  {
    const grantedInit = `localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(JSON.stringify({ v: 1, analytics: true, ts: Date.now() }))});`;
    for (const [from, to, path, tool] of [['?lang=en#days', PAGE_EN.days, '/en/days/', 'days'], ['#text-counter', PAGE['text-counter'], '/text-counter/', 'text_counter']]) {
      const { ctx, page, rec } = await setup({ init: grantedInit });
      await page.goto(at(from));
      await page.waitForURL(to);
      await rec.waitFor(() => false, 6000);
      check(`legacy ${from}: page_view only on ${path} (none for the redirecting hub)`, JSON.stringify(rec.byPage('page_view')) === JSON.stringify({ [path]: 1 }), rec.byPage('page_view'));
      check(`legacy ${from}: tool_view once`, rec.events('tool_view').length === 1 && rec.events('tool_view')[0]['ep.tool_name'] === tool, rec.events('tool_view'));
      check(`legacy ${from}: no errors`, rec.errors.length === 0, rec.errors);
      await rec.close();
    }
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
  for (const [lang, path, other] of [['ja', 'privacy', '/privacy-en'], ['en', 'privacy-en', '/privacy']]) {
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
    check(`policy ${lang}: hreflang alternates`, (await page.$$eval('link[rel=alternate][hreflang]', (e) => e.map((x) => x.hreflang).sort().join())) === 'en,ja,x-default');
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
    check(`policy ${lang}: back link`, back === (lang === 'en' ? '/en/' : '/'), back);
    check(`policy ${lang}: no unexpected external requests`, rec.blocked.length === 0, rec.blocked);
    check(`policy ${lang}: no errors`, rec.errors.length === 0, rec.errors);
    await rec.close();
  }

  // ------------------------------------------------------------------
  // 9b. ローン計算機・QR コード：選択前・拒否後は送信なし。同意後もツール名・種類・操作だけで、
  //     金額・URL・Wi-Fi のネットワーク名とパスワードはどこにも（計測・dataLayer・URL・保存領域）含まれない
  // ------------------------------------------------------------------
  {
    const LOAN = ['7654321', '13.57', '7,654,321'];
    const QR = ['https://secret.example/path?token=Zx81', 'secret.example', 'Zx81', 'MySecretSsid', 'P@ssw0rd;Zq77', 'Zq77', 'WIFI:T'];
    /** 両方のツールをひと通り使う（保存ボタンも押す） */
    const useNewTools = async (page, pages) => {
      await page.goto(pages.loan);
      await page.fill('#loan-principal', LOAN[0]);
      await page.fill('#loan-rate', LOAN[1]);
      await page.fill('#loan-years', '3');
      await page.press('#loan-years', 'Enter');
      const payment = (await page.textContent('#loan-form [data-out=main]')).replace(/[^\d,.]/g, '');
      const loanEvents = await layerEvents(page);
      await sleep(300);
      await page.goto(pages['qr-code']);
      await page.fill('#qr-text', QR[0]);
      await page.click('#qr-panel-text button[type=submit]');
      const names = [];
      for (const ext of ['png', 'svg']) {
        const [d] = await Promise.all([page.waitForEvent('download'), page.click(`[data-qr-save=${ext}]`)]);
        names.push(d.suggestedFilename());
      }
      await page.click('#qr-tab-wifi');
      await page.fill('#qr-ssid', QR[3]);
      await page.fill('#qr-password', QR[4]);
      await page.click('[data-qr-toggle]');
      await page.click('#qr-panel-wifi button[type=submit]');
      for (const ext of ['png', 'svg']) {
        const [d] = await Promise.all([page.waitForEvent('download'), page.click(`[data-qr-save=${ext}]`)]);
        names.push(d.suggestedFilename());
      }
      return { payment, names, loanEvents, qrEvents: await layerEvents(page) };
    };
    for (const lang of ['ja', 'en']) {
      const pages = lang === 'en' ? PAGE_EN : PAGE;
      const { ctx, page, rec } = await setup({ ctx: { acceptDownloads: true } });
      const logs = [];
      page.on('console', (m) => logs.push(m.text()));
      await useNewTools(page, pages);
      await sleep(1200);
      check(`new tools ${lang}: zero external requests before choosing`, rec.google.length === 0 && rec.blocked.length === 0, [rec.google, rec.blocked]);
      check(`new tools ${lang}: nothing stored, no cookies before choosing`, (await page.evaluate(() => localStorage.length + sessionStorage.length)) === 0 && (await ctx.cookies()).length === 0);
      await page.click('#consent-banner [data-consent-reject]');
      await useNewTools(page, pages);
      await sleep(1200);
      check(`new tools ${lang}: zero external requests after declining`, rec.google.length === 0 && rec.blocked.length === 0, [rec.google, rec.blocked]);
      await page.click('.site-footer [data-consent-open]');
      await page.click('#consent-banner [data-consent-accept]');
      rec.raw.length = 0;
      const r = await useNewTools(page, pages);
      // 不具合の連絡先を押しても、計測イベントは増えない（下の「許可したイベントだけ」で確認）。
      // 画面を動かすと GA4 の拡張計測「スクロール」が別に送られるので、動かさずに押す
      await page.$eval('.footer-report a', (a) => a.click());
      await rec.waitFor(() => false, 7000);
      const params = (evs, name) => evs.filter((e) => e.name === name).map((e) => e.params);
      check(`new tools ${lang}: loan tool_view + 1 tool_use with the tool name only`, JSON.stringify([params(r.loanEvents, 'tool_view'), params(r.loanEvents, 'tool_use')]) === JSON.stringify([[{ tool_name: 'loan', site_language: lang }], [{ tool_name: 'loan', site_language: lang }]]), r.loanEvents);
      const use = params(r.qrEvents, 'tool_use').map((p) => [p.tool_name, p.tool_mode, p.action || 'create'].join('/'));
      check(`new tools ${lang}: QR events carry the type and action only`, JSON.stringify(use) === JSON.stringify(['qr_code/text/create', 'qr_code/text/download_png', 'qr_code/text/download_svg', 'qr_code/wifi/create', 'qr_code/wifi/download_png', 'qr_code/wifi/download_svg']) && params(r.qrEvents, 'tool_view').length === 1, r.qrEvents);
      check(`new tools ${lang}: hits received for both tools`, rec.events('tool_use').some((e) => e['ep.tool_name'] === 'loan') && rec.events('tool_use').some((e) => e['ep.tool_name'] === 'qr_code' && e['ep.tool_mode'] === 'wifi' && e['ep.action'] === 'download_png'), rec.hits().map((e) => [e.en, e['ep.tool_name']]));
      const custom = [...new Set(rec.hits().flatMap((e) => Object.keys(e).filter((k) => /^epn?\./.test(k)).map((k) => k.replace(/^epn?\./, ''))))];
      check(`new tools ${lang}: only allowed params, no automatic form / download events`, custom.every((k) => ALLOWED_PARAMS.includes(k)) && rec.hits().every((e) => ['page_view', 'tool_view', 'tool_use', 'user_engagement'].includes(e.en)), [custom, rec.hits().map((e) => e.en)]);
      const state = await page.evaluate(() => JSON.stringify({ url: location.href, title: document.title, layer: Array.from(window.dataLayer || [], (a) => Array.from(a || [])), local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie, history: history.state }));
      const everything = [JSON.stringify(rec.raw), JSON.stringify(rec.google), state, JSON.stringify(logs), r.names.join()].join('\n');
      const decoded = (() => { try { return decodeURIComponent(everything); } catch (e) { return everything; } })();
      const leaked = LOAN.concat(QR, r.payment).filter((v) => everything.includes(v) || decoded.includes(v) || everything.includes(encodeURIComponent(v)));
      check(`new tools ${lang}: no amounts, URL, SSID or password in hits, dataLayer, URL, storage, logs or file names`, r.payment.length > 4 && leaked.length === 0, leaked);
      check(`new tools ${lang}: fixed file names`, r.names.join() === 'qr-code.png,qr-code.svg,qr-code.png,qr-code.svg', r.names);
      check(`new tools ${lang}: no unexpected external requests / errors`, rec.blocked.length === 0 && rec.errors.length === 0, [rec.blocked, rec.errors]);
      await rec.close();
    }
  }

  // ------------------------------------------------------------------
  // 9c. 画像圧縮・画像→PDF：同意した場合だけ、ツール名と操作だけを送る（画像・ファイル名は送らない）
  // ------------------------------------------------------------------
  {
    const NAME = 'SecretPhotoQq7';
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64');
    const file = { name: NAME + '.png', mimeType: 'image/png', buffer: png };
    const useImageTools = async (page, prefix) => {
      await page.goto(withLang(prefix, 'compress-image-100kb/'));
      await page.setInputFiles('[data-file-input]', [file]);
      await page.waitForFunction(() => !document.querySelector('[data-zip]').disabled);
      await sleep(1300);
      for (const sel of ['.cmp-actions .btn-copy >> nth=1', '[data-zip]']) await Promise.all([page.waitForEvent('download'), page.click(sel)]);
      const compress = await layerEvents(page);
      await sleep(300);
      await page.goto(withLang(prefix, 'image-to-pdf/'));
      await page.setInputFiles('[data-file-input]', [file]);
      await page.waitForSelector('.thumb');
      await Promise.all([page.waitForEvent('download'), page.click('[data-create]')]);
      await sleep(300);
      return { compress, pdf: await layerEvents(page) };
    };
    for (const lang of ['ja', 'en']) {
      const { ctx, page, rec } = await setup({ ctx: { acceptDownloads: true } });
      await useImageTools(page, lang);
      check(`image tools ${lang}: zero external requests before choosing`, rec.google.length === 0, rec.google);
      await page.click('#consent-banner [data-consent-reject]');
      await useImageTools(page, lang);
      check(`image tools ${lang}: zero external requests after declining`, rec.google.length === 0, rec.google);
      await page.click('.site-footer [data-consent-open]');
      await page.click('#consent-banner [data-consent-accept]');
      rec.raw.length = 0;
      const r = await useImageTools(page, lang);
      await rec.waitFor(() => false, 3000);
      const list = (evs) => evs.filter((e) => e.name === 'tool_view' || e.name === 'tool_use').map((e) => [e.name, e.params.tool_name, e.params.action || '', e.params.site_language].join('/'));
      check(`image tools ${lang}: compress events`, JSON.stringify(list(r.compress)) === JSON.stringify([`tool_view/compress_image//${lang}`, `tool_use/compress_image/compress/${lang}`, `tool_use/compress_image/download/${lang}`, `tool_use/compress_image/download_zip/${lang}`]), list(r.compress));
      check(`image tools ${lang}: pdf events`, JSON.stringify(list(r.pdf)) === JSON.stringify([`tool_view/image_to_pdf//${lang}`, `tool_use/image_to_pdf/create_pdf/${lang}`]), list(r.pdf));
      check(`image tools ${lang}: hits received for both tools`, ['compress_image', 'image_to_pdf'].every((t) => rec.events('tool_use').some((e) => e['ep.tool_name'] === t)), rec.hits().map((e) => [e.en, e['ep.tool_name']]));
      const everything = [JSON.stringify(rec.raw), JSON.stringify(rec.google), JSON.stringify(await layerEvents(page))].join('\n');
      check(`image tools ${lang}: no file name in hits or events`, !everything.includes(NAME));
      const custom = [...new Set(rec.hits().flatMap((e) => Object.keys(e).filter((k) => /^epn?\./.test(k)).map((k) => k.replace(/^epn?\./, ''))))];
      check(`image tools ${lang}: only allowed params`, custom.every((k) => ALLOWED_PARAMS.includes(k)), custom);
      check(`image tools ${lang}: no unexpected external requests / errors`, rec.blocked.length === 0 && rec.errors.length === 0, [rec.blocked, rec.errors]);
      await rec.close();
    }
  }

  // ------------------------------------------------------------------
  // 10. スマートフォン：はみ出し・押しやすさ
  // ------------------------------------------------------------------
  for (const [name, path] of [['index', ''], ['index en', 'en/'], ['percent', 'percent/'], ['text en', 'en/text-counter/'], ['days', 'days/'], ['loan', 'loan/'], ['loan en', 'en/loan/'], ['qr', 'qr-code/'], ['qr en', 'en/qr-code/'], ['policy', 'privacy.html'], ['policy en', 'privacy-en.html']]) {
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
  check('every Google Analytics request was intercepted or received by the local fake server (none could reach Google)', unrouted.length === 0, unrouted);
  check('beacons sent when leaving a page reached the local fake server (GA hosts resolved locally)', fakeAll.size > 0 && [...fakeHosts].every((h) => /(^|\.)google-analytics\.com$|(^|\.)analytics\.google\.com$/.test(h)), [...fakeHosts]);
  await browser.close();
  fake.close();
  C.done();
})().catch((e) => { console.error(e); process.exit(1); });
