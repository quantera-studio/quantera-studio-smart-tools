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
  const PAGES = ['', 'privacy.html', 'privacy-en.html'];
  check('sitemap.xml lists exactly the public pages', parsed.urls && parsed.urls.length === PAGES.length && parsed.urls.every((u, i) => u.name === 'url' && u.loc === SITE + PAGES[i]), parsed.urls);
  check('sitemap.xml <url> has only <loc> (no unfounded lastmod)', parsed.urls && parsed.urls.every((u) => JSON.stringify(u.children) === '["loc"]'), parsed.urls);

  // 登録 URL が実際に公開されているページであること（ローカルでは同じパス / を確認）
  const target = isLive ? SITE : root;
  const pg = await get(target);
  check('sitemap <loc> returns 200 without redirect', pg.status === 200 && !pg.redirected, [target, pg.status, pg.url]);
  check('sitemap <loc> serves the tool page', pg.text.includes('id="tool-percent"') && /text\/html/.test(pg.headers['content-type']));
  // プライバシーポリシー（日英）も公開され、canonical が sitemap の URL と一致
  for (const f of PAGES.slice(1)) {
    const pp = await get((isLive ? SITE : root) + f);
    check(`sitemap <loc> ${f} returns 200 without redirect`, pp.status === 200 && !pp.redirected && /text\/html/.test(pp.headers['content-type']), [f, pp.status, pp.url]);
    check(`${f} canonical matches sitemap URL`, pp.text.includes(`<link rel="canonical" href="${SITE + f}">`));
  }

  // robots.txt
  const rb = await get(root + 'robots.txt');
  check('robots.txt 200 at site root (no redirect)', rb.status === 200 && !rb.redirected, [rb.status, rb.url]);
  check('robots.txt is text/plain', /text\/plain/.test(rb.headers['content-type'] || ''), rb.headers['content-type']);
  const robots = rb.text;
  check('robots.txt content', robots.split('\n').filter(Boolean).join('|') === ['User-agent: *', 'Allow: /', 'Sitemap: ' + SITE + 'sitemap.xml'].join('|'), robots);
  check('robots.txt sitemap URL points to sitemap location', robots.includes('Sitemap: ' + SITE + 'sitemap.xml'));

  // SNS 共有時の表示（OGP）: SNS のクローラーは JavaScript を実行しないので HTML の値を確認し、
  // JavaScript 実行後も日本語トップは同じ値、個別ツール・英語版は従来どおり i18n.js の値になることを確認
  {
    const I18N = (() => { const g = {}; new Function('self', fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8')).call(g, g); return g.SmartI18n; })();
    const NEW_T = '無料オンラインツール｜パーセント計算・文字数カウント・日付計算';
    const NEW_D = 'パーセント計算、文字数カウント、日付計算が無料で使えるオンラインツール集です。インストール不要で、ブラウザから簡単に利用できます。';
    const read = (p) => p.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name=description]').content,
      ogT: document.querySelector('meta[property="og:title"]').content,
      ogD: document.querySelector('meta[property="og:description"]').content,
      locale: document.querySelector('meta[property="og:locale"]').content,
      card: document.querySelector('meta[name="twitter:card"]').content,
      twT: (document.querySelector('meta[name="twitter:title"]') || {}).content || null
    }));
    const noJs = await browser.newContext({ javaScriptEnabled: false });
    const np = await noJs.newPage();
    await np.goto(BASE_URL);
    const h = await read(np);
    check('OG (no JS / SNS crawler) og:title', h.ogT === NEW_T, h.ogT);
    check('OG (no JS / SNS crawler) og:description', h.ogD === NEW_D, h.ogD);
    check('OG (no JS) matches title & description', h.ogT === h.title && h.ogD === h.desc);
    check('Twitter Card summary, falls back to og (no conflicting twitter:title)', h.card === 'summary' && h.twT === null, h);
    await noJs.close();

    const cases = [
      ['ja top', '', 'ja', 'meta.title', 'meta.description', 'ja_JP'],
      ['ja #percent', '#percent', 'ja', 'meta.title', 'meta.description', 'ja_JP'],
      ['ja #text-counter', '#text-counter', 'ja', 'meta.title.text', 'meta.description.text', 'ja_JP'],
      ['ja #days', '#days', 'ja', 'meta.title.days', 'meta.description.days', 'ja_JP'],
      ['en top', '', 'en', 'meta.title', 'meta.description', 'en_US'],
      ['en #text-counter', '#text-counter', 'en', 'meta.title.text', 'meta.description.text', 'en_US'],
      ['en #days', '#days', 'en', 'meta.title.days', 'meta.description.days', 'en_US']
    ];
    for (const [name, hash, lang, tk, dk, loc] of cases) {
      const jp = await ctx.newPage();
      await jp.goto(BASE_URL + '?lang=' + lang + hash); // 言語を明示（ブラウザの言語設定に左右されないように）
      const v = await read(jp);
      check('OG with JS ' + name, v.ogT === I18N[lang][tk] && v.ogD === I18N[lang][dk] && v.title === v.ogT && v.desc === v.ogD && v.locale === loc, v);
      await jp.close();
    }
    const jaCtx = await browser.newContext({ locale: 'ja-JP' }); // 日本語ブラウザで URL パラメーター無しで開いた場合
    const jap = await jaCtx.newPage();
    await jap.goto(BASE_URL);
    const jv = await read(jap);
    check('OG with JS ja browser, no ?lang', jv.ogT === NEW_T && jv.ogD === NEW_D && jv.title === NEW_T && jv.locale === 'ja_JP', jv);
    await jaCtx.close();
    // JSON-LD: ブラウザ上でも正しく解析でき、JavaScript 実行後も書き換わらない（日本語・英語・各ツールで同じ）
    const ldHtml = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    let ldOk = true;
    for (const u of ['?lang=ja', '?lang=en', '?lang=ja#text-counter', '?lang=ja#days']) {
      const lp = await ctx.newPage();
      await lp.goto(BASE_URL + u);
      const ld = await lp.evaluate(() => { const e = document.querySelectorAll('script[type="application/ld+json"]'); try { return e.length === 1 ? JSON.parse(e[0].textContent) : null; } catch (x) { return null; } });
      if (!ld || JSON.stringify(ld) !== JSON.stringify(ldHtml) || ld.description !== NEW_D) ldOk = false;
      await lp.close();
    }
    check('JSON-LD parses in browser, description = SEO text, not rewritten by JS', ldOk);
    check('JSON-LD served HTML has same description as meta/og', ldHtml.description === h.desc && ldHtml.description === h.ogD && ldHtml['@type'] === 'WebApplication');
    check('i18n ja top = new OG text', I18N.ja['meta.title'] === NEW_T && I18N.ja['meta.description'] === NEW_D);
    check('individual tools / English unchanged', I18N.ja['meta.title.text'].startsWith('文字数カウント｜') && I18N.ja['meta.title.days'].startsWith('日数計算・営業日計算｜') && I18N.en['meta.title'].startsWith('Percentage Calculator'));
  }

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
