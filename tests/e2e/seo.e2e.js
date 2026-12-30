/**
 * E2E: sitemap.xml / robots.txt が公開ルートで配信され、8 ページの title・description・canonical・hreflang・OGP・
 * 構造化データが正しく、JavaScript で書き換わらないこと
 * 実行: node tests/e2e/run.js seo.e2e.js   （公開サイト: node tests/e2e/run.js --live seo.e2e.js）
 */
'use strict';
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { BASE_URL, createChecker } = require('./lib');

const C = createChecker('seo');
const check = C.check;
const ROOT = path.join(__dirname, '..', '..');
const SITE = 'https://' + fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim() + '/';
const isLive = new URL(BASE_URL).origin + '/' === SITE;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const base = new URL(BASE_URL);
  const root = base.origin + '/'; // 公開ルート（独自ドメインではサイトのトップと同じ）
  await page.goto(BASE_URL);

  /** ブラウザのページ遷移で取得（実際の閲覧と同じ経路。プロキシ環境でも動く）。リダイレクトの有無も返す */
  async function get(url) {
    const p = await ctx.newPage();
    const r = await p.goto(url);
    const first = r.request().redirectedFrom();
    let origin = r.request();
    while (origin.redirectedFrom()) origin = origin.redirectedFrom();
    const firstRes = first ? await origin.response() : null;
    const out = { status: r.status(), headers: r.headers(), text: await r.text(), url: r.url(), redirected: !!first,
      firstStatus: firstRes ? firstRes.status() : r.status(), firstLocation: firstRes ? firstRes.headers().location : undefined };
    await p.close();
    return out;
  }

  // sitemap.xml
  const sm = await get(root + 'sitemap.xml');
  check('sitemap.xml 200 at site root (no redirect)', sm.status === 200 && !sm.redirected, [sm.status, sm.url]);
  check('sitemap.xml content-type is XML', /xml/.test(sm.headers['content-type'] || ''), sm.headers['content-type']);
  const xml = sm.text;
  check('sitemap.xml matches repository file', xml === fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'));
  const parsed = await page.evaluate((x) => {
    const doc = new DOMParser().parseFromString(x, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return { error: doc.getElementsByTagName('parsererror')[0].textContent };
    const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9';
    const XHTML = 'http://www.w3.org/1999/xhtml';
    const r = doc.documentElement;
    return {
      root: r.localName, ns: r.namespaceURI,
      urls: [...r.children].map((u) => ({
        name: u.localName, ns: u.namespaceURI,
        children: [...u.children].map((c) => (c.namespaceURI === XHTML ? 'xhtml:' : '') + c.localName),
        loc: (u.getElementsByTagNameNS(NS, 'loc')[0] || {}).textContent,
        alts: Object.fromEntries([...u.getElementsByTagNameNS(XHTML, 'link')].map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')]))
      }))
    };
  }, xml);
  check('sitemap.xml parses as XML', !parsed.error, parsed.error);
  check('sitemap.xml root <urlset> in sitemap 0.9 namespace', parsed.root === 'urlset' && parsed.ns === 'http://www.sitemaps.org/schemas/sitemap/0.9');
  // 12 ページ（日本語・英語 × トップ・5ツール）+ プライバシーポリシー日英
  const TOOL_PAGES = ['', 'en/', 'percent/', 'en/percent/', 'text-counter/', 'en/text-counter/', 'days/', 'en/days/', 'loan/', 'en/loan/', 'qr-code/', 'en/qr-code/',
    ...['image-to-pdf', 'compress-image', 'compress-image-100kb', 'compress-image-200kb', 'compress-image-500kb',
    'compress-image-1mb', 'compress-image-2mb', 'compress-image-3mb'].flatMap((t) => [t + '/', 'en/' + t + '/'])];
  const ALTERNATIVES = ['alternatives/ilovepdf/', 'alternatives/tinypng/']; // 日本語のみ（hreflang なし）
  const PAGES = TOOL_PAGES.concat(ALTERNATIVES, ['privacy', 'privacy-en']);
  check('sitemap.xml lists exactly the 32 public pages', parsed.urls && parsed.urls.length === PAGES.length && parsed.urls.every((u, i) => u.name === 'url' && u.loc === SITE + PAGES[i]), parsed.urls && parsed.urls.map((u) => u.loc));
  check('sitemap.xml <url> has <loc>, one <lastmod> and hreflang links only', parsed.urls && parsed.urls.every((u) => u.children[0] === 'loc' && u.children[1] === 'lastmod' && u.children.slice(2).every((c) => c === 'xhtml:link')), parsed.urls);

  // 登録 URL が実際に公開されているページで、canonical・hreflang がサイトマップと一致すること
  const I18N = (() => { const g = {}; new Function('self', fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8')).call(g, g); return g.SmartI18n; })();
  const readHead = (p) => p.evaluate(() => {
    const m = (sel) => { const e = document.querySelectorAll(sel); return e.length === 1 ? e[0].getAttribute(e[0].tagName === 'LINK' ? 'href' : 'content') : (e.length ? 'DUPLICATE' : null); };
    let ld = null;
    try { const e = document.querySelectorAll('script[type="application/ld+json"]'); ld = e.length === 1 ? JSON.parse(e[0].textContent) : 'COUNT ' + e.length; } catch (x) { ld = 'PARSE ERROR'; }
    return {
      lang: document.documentElement.lang, title: document.title, desc: m('meta[name=description]'), canonical: m('link[rel=canonical]'),
      ogT: m('meta[property="og:title"]'), ogD: m('meta[property="og:description"]'), ogU: m('meta[property="og:url"]'), locale: m('meta[property="og:locale"]'),
      card: m('meta[name="twitter:card"]'), twT: m('meta[name="twitter:title"]'), robots: m('meta[name=robots]'),
      alts: Object.fromEntries([...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => [l.hreflang, l.href])),
      ld, h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim())
    };
  });
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const titles = new Set();
  for (const f of PAGES) {
    const u = parsed.urls.find((x) => x.loc === SITE + f) || { alts: {} };
    const pp = await get((isLive ? SITE : root) + f);
    check(`sitemap <loc> /${f} returns 200 without redirect`, pp.status === 200 && !pp.redirected && /text\/html/.test(pp.headers['content-type']), [f, pp.status, pp.url]);
    if (ALTERNATIVES.includes(f)) {
      check(`/${f}: canonical = self, no hreflang`, pp.text.includes(`<link rel="canonical" href="${SITE + f}">`) && !/hreflang=/.test(pp.text) && Object.keys(u.alts).length === 0);
      continue;
    }
    if (f.startsWith('privacy')) {
      check(`${f} canonical matches sitemap URL`, pp.text.includes(`<link rel="canonical" href="${SITE + f}">`));
      continue;
    }
    // SNS・検索エンジンのクローラーは JavaScript を実行しないことがあるので、HTML のままの値と実行後の値の両方を確認
    const np = await noJs.newPage();
    await np.goto((isLive ? SITE : root) + f);
    const h = await readHead(np);
    await np.close();
    const jp = await ctx.newPage();
    await jp.goto((isLive ? SITE : root) + f);
    await jp.waitForLoadState('load');
    const v = await readHead(jp);
    await jp.close();
    const lang = f.startsWith('en/') ? 'en' : 'ja';
    const self = SITE + f;
    const jaUrl = SITE + f.replace(/^en\//, '');
    const enUrl = SITE + (f.startsWith('en/') ? f : 'en/' + f);
    check(`/${f}: canonical = self, og:url = self`, h.canonical === self && h.ogU === self, [h.canonical, h.ogU]);
    check(`/${f}: hreflang ja/en/x-default in HTML match the sitemap`, JSON.stringify(h.alts) === JSON.stringify({ ja: jaUrl, en: enUrl, 'x-default': jaUrl }) && JSON.stringify(u.alts) === JSON.stringify(h.alts), [h.alts, u.alts]);
    check(`/${f}: html lang ${lang}, og:locale`, h.lang === lang && h.locale === (lang === 'ja' ? 'ja_JP' : 'en_US'), [h.lang, h.locale]);
    check(`/${f}: og:title/description = title/description, no QUANTERA`, h.ogT === h.title && h.ogD === h.desc && !/QUANTERA/i.test(h.title + h.desc + h.ogT + h.ogD), h);
    check(`/${f}: Twitter Card (falls back to og)`, h.card === 'summary_large_image' && h.twT === null && h.robots === 'index,follow', h);
    check(`/${f}: JSON-LD parses, url/description match`, h.ld && typeof h.ld === 'object' && (h.ld['@graph'] ? h.ld['@graph'][0].url === self && h.ld['@graph'][0].description === h.desc : h.ld.url === self && h.ld.description === h.desc), h.ld);
    check(`/${f}: one h1`, h.h1.length === 1, h.h1);
    check(`/${f}: JavaScript does not rewrite title / meta / JSON-LD / lang`, JSON.stringify(v) === JSON.stringify(h), [h, v]);
    titles.add(h.title);
  }
  await noJs.close();
  check('28 pages have 28 different titles', titles.size === 28, [...titles]);
  check('hub ja title matches i18n.js', [...titles][0] === I18N.ja['meta.title'], [...titles][0]);

  // ディレクトリの URL は末尾の / へ転送される（GitHub Pages と同じ。ローカルのテストサーバーも同じ動作）
  const noSlash = await get((isLive ? SITE : root) + 'percent');
  check('/percent (no slash) redirects to /percent/', noSlash.redirected && noSlash.url === (isLive ? SITE : root) + 'percent/' && noSlash.status === 200, [noSlash.url, noSlash.status]);

  // robots.txt
  const rb = await get(root + 'robots.txt');
  check('robots.txt 200 at site root (no redirect)', rb.status === 200 && !rb.redirected, [rb.status, rb.url]);
  check('robots.txt is text/plain', /text\/plain/.test(rb.headers['content-type'] || ''), rb.headers['content-type']);
  const robots = rb.text;
  check('robots.txt content', robots.split('\n').filter(Boolean).join('|') === ['User-agent: *', 'Allow: /', 'Sitemap: ' + SITE + 'sitemap.xml'].join('|'), robots);
  check('robots.txt sitemap URL points to sitemap location', robots.includes('Sitemap: ' + SITE + 'sitemap.xml'));

  if (isLive) {
    // 独自ドメイン設定（CNAME）が有効なまま: github.io の URL は独自ドメインへ転送される
    const gh = await get('https://quantera-studio.github.io/quantera-studio-smart-tools/');
    check('github.io URL redirects (301) to custom domain', gh.firstStatus === 301 && gh.firstLocation === SITE && gh.url === SITE && gh.status === 200, [gh.firstStatus, gh.firstLocation, gh.url]);
    const ghp = await get('https://quantera-studio.github.io/quantera-studio-smart-tools/en/days/');
    check('github.io /en/days/ redirects to custom domain', ghp.url === SITE + 'en/days/' && ghp.status === 200, [ghp.url, ghp.status]);
    const ghs = await get('https://quantera-studio.github.io/quantera-studio-smart-tools/sitemap.xml');
    check('github.io sitemap.xml redirects to custom-domain sitemap', ghs.url === SITE + 'sitemap.xml' && ghs.status === 200, [ghs.url, ghs.status]);
  }
  await browser.close();
  C.done();
})();
