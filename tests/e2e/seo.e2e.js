/**
 * E2E: sitemap.xml / robots.txt が公開ルートで配信され、内容が正しいこと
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
    const r = doc.documentElement;
    return {
      root: r.localName, ns: r.namespaceURI,
      urls: [...r.children].map((u) => ({ name: u.localName, ns: u.namespaceURI, children: [...u.children].map((c) => c.localName), loc: (u.getElementsByTagNameNS(NS, 'loc')[0] || {}).textContent }))
    };
  }, xml);
  check('sitemap.xml parses as XML', !parsed.error, parsed.error);
  check('sitemap.xml root <urlset> in sitemap 0.9 namespace', parsed.root === 'urlset' && parsed.ns === 'http://www.sitemaps.org/schemas/sitemap/0.9');
  check('sitemap.xml lists exactly the public page', parsed.urls && parsed.urls.length === 1 && parsed.urls[0].name === 'url' && parsed.urls[0].loc === SITE, parsed.urls);
  check('sitemap.xml <url> has only <loc> (no unfounded lastmod)', parsed.urls && JSON.stringify(parsed.urls[0].children) === '["loc"]', parsed.urls);

  // 登録 URL が実際に公開されているページであること（ローカルでは同じパス / を確認）
  const target = isLive ? SITE : root;
  const pg = await get(target);
  check('sitemap <loc> returns 200 without redirect', pg.status === 200 && !pg.redirected, [target, pg.status, pg.url]);
  check('sitemap <loc> serves the tool page', pg.text.includes('id="tool-percent"') && /text\/html/.test(pg.headers['content-type']));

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
    const ghs = await get('https://quantera-studio.github.io/quantera-studio-smart-tools/sitemap.xml');
    check('github.io sitemap.xml redirects to custom-domain sitemap', ghs.url === SITE + 'sitemap.xml' && ghs.status === 200, [ghs.url, ghs.status]);
  }
  await browser.close();
  C.done();
})();
