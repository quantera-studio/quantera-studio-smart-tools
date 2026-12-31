/**
 * SEO のテスト（28 ページ・sitemap.xml・robots.txt）
 * 実行: node --test tests/seo.test.js
 * （XML スキーマでの厳密な検証やブラウザでの表示は tests/e2e/seo.e2e.js で行います）
 *
 * ページ: 日本語 /  /percent/  /text-counter/  /days/  /loan/  /qr-code/   英語 /en/  /en/percent/  /en/text-counter/  /en/days/  /en/loan/  /en/qr-code/
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const domain = read('CNAME').trim();          // 独自ドメイン（GitHub Pages の CNAME）
const SITE = 'https://' + domain + '/';

const TOOLS = ['percent', 'text-counter', 'days', 'loan', 'qr-code', 'image-to-pdf', 'compress-image',
  'compress-image-100kb', 'compress-image-200kb', 'compress-image-500kb',
  'compress-image-1mb', 'compress-image-2mb', 'compress-image-3mb']; // 後ろの 6 つは画像圧縮の目標サイズ別ページ
const ALTERNATIVES = ['alternatives/ilovepdf/', 'alternatives/tinypng/']; // 日本語のみの比較ページ
const PAGES = [];
for (const lang of ['ja', 'en']) {
  for (const tool of [null].concat(TOOLS)) {
    const p = (lang === 'en' ? 'en/' : '') + (tool ? tool + '/' : '');
    PAGES.push({ lang, tool, path: '/' + p, file: p + 'index.html', url: SITE + p });
  }
}
const pageOf = (lang, tool) => PAGES.find((p) => p.lang === lang && p.tool === tool);

const meta = (html, attr, name) => {
  const all = [...html.matchAll(new RegExp('<meta ' + attr + '="' + name.replace(/[.:]/g, '\\$&') + '" content="([^"]*)">', 'g'))];
  return all.length === 1 ? all[0][1] : (all.length ? 'DUPLICATE' : null);
};
const title = (html) => html.match(/<title>([^<]*)<\/title>/)[1];
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('CNAME は独自ドメイン 1 行だけ', () => {
  assert.equal(domain, 'tools.quanteraonline.com');
  assert.match(read('CNAME'), /^[a-z0-9.-]+\s*$/);
});

test('生成したページ・sitemap.xml は最新（node scripts/build-pages.js --check）', () => {
  const out = execFileSync(process.execPath, [path.join(root, 'scripts/build-pages.js'), '--check'], { encoding: 'utf8' });
  assert.match(out, /up to date/);
});

test('28 ページすべてが存在し、言語（html lang）が URL と一致', () => {
  assert.equal(PAGES.length, 28);
  for (const p of PAGES) {
    const html = read(p.file);
    assert.match(html, new RegExp('<html lang="' + p.lang + '">'), p.file);
    assert.ok(html.startsWith('<!DOCTYPE html>'), p.file);
  }
});

test('title / description: ページごとに固有で、ブランド名「QUANTERA」を含まず、適切な長さ', () => {
  const titles = new Set();
  const descs = new Set();
  for (const p of PAGES) {
    const html = read(p.file);
    const t = unesc(title(html));
    const d = unesc(meta(html, 'name', 'description'));
    assert.ok(d, p.file + ': description');
    assert.doesNotMatch(t + d, /QUANTERA/i, p.file);
    titles.add(t); descs.add(d);
    if (p.lang === 'ja') {
      assert.ok(d.length >= 80 && d.length <= 120, `${p.file}: description ${d.length} 文字（80〜120）`);
      assert.ok(t.length <= 40, `${p.file}: title ${t.length} 文字`);
    } else {
      assert.ok(d.length >= 110 && d.length <= 160, `${p.file}: description ${d.length} chars（110〜160）`);
      assert.ok(t.length <= 80, `${p.file}: title ${t.length} chars`);
    }
    if (p.tool) assert.match(t, /SMART TOOLS$/, p.file + ': ツールのページはサイト名で終わる');
  }
  assert.equal(titles.size, 28, 'title が重複していない');
  assert.equal(descs.size, 28, 'description が重複していない');
  // トップページのタイトル（5 つのツールを表す）
  assert.equal(title(read('index.html')), '無料オンラインツール｜画像圧縮・PDF変換・計算・文字数・QRコード');
  assert.equal(unesc(title(read('en/index.html'))), 'Free Online Tools: Image Compressor, Image to PDF & Calculators');
});

test('ツールのページの title にツールの主なキーワードが入っている', () => {
  const kw = {
    'ja image-to-pdf': ['PDF', 'JPG', 'PNG'],
    'ja compress-image': ['画像圧縮'],
    'ja compress-image-1mb': ['1MB', '圧縮'],
    'ja compress-image-3mb': ['3MB', '圧縮'],
    'en compress-image-2mb': ['Compress Image to 2MB'],
    'ja compress-image-100kb': ['100KB', '圧縮'],
    'en image-to-pdf': ['Image to PDF'],
    'en compress-image': ['Image Compressor'],
    'en compress-image-500kb': ['Compress Image to 500KB'],
    'ja percent': ['パーセント計算', '割合', '割引', '増減率'],
    'ja text-counter': ['文字数カウント', '単語数'],
    'ja days': ['日付計算', '日数計算', '営業日'],
    'ja loan': ['ローン計算', '返済額', '利息', '返済予定表'],
    'ja qr-code': ['QRコード', 'URL', 'Wi-Fi'],
    'en loan': ['Loan Calculator', 'Amortization Schedule'],
    'en qr-code': ['QR Code Generator', 'Wi-Fi'],
    'en percent': ['Percentage Calculator', 'Discount', 'Percent Change'],
    'en text-counter': ['Character', 'Word Counter'],
    'en days': ['Date Calculator', 'Business Day']
  };
  for (const [k, words] of Object.entries(kw)) {
    const [lang, tool] = k.split(' ');
    const t = unesc(title(read(pageOf(lang, tool).file)));
    for (const w of words) assert.ok(t.includes(w), `${k}: 「${w}」 in ${t}`);
  }
});

test('canonical は自分自身、hreflang（ja / en / x-default）は日英で相互に対応', () => {
  for (const p of PAGES) {
    const html = read(p.file);
    const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]);
    assert.deepEqual(canon, [p.url], p.file + ': canonical');
    const alts = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(alts, { ja: pageOf('ja', p.tool).url, en: pageOf('en', p.tool).url, 'x-default': pageOf('ja', p.tool).url }, p.file);
    // 相手のページからも自分が指されている
    const other = read(pageOf(p.lang === 'ja' ? 'en' : 'ja', p.tool).file);
    assert.ok(other.includes('hreflang="' + p.lang + '" href="' + p.url + '"'), p.file + ': 相互リンク');
  }
});

test('OGP / Twitter Card: title・description・URL・言語がページと一致し、重複が無い', () => {
  for (const p of PAGES) {
    const html = read(p.file);
    assert.equal(meta(html, 'property', 'og:title'), title(html), p.file);
    assert.equal(meta(html, 'property', 'og:description'), meta(html, 'name', 'description'), p.file);
    assert.equal(meta(html, 'property', 'og:url'), p.url, p.file);
    assert.equal(meta(html, 'property', 'og:type'), 'website');
    assert.equal(meta(html, 'property', 'og:site_name'), 'SMART TOOLS');
    assert.equal(meta(html, 'property', 'og:locale'), p.lang === 'ja' ? 'ja_JP' : 'en_US', p.file);
    assert.equal(meta(html, 'property', 'og:locale:alternate'), p.lang === 'ja' ? 'en_US' : 'ja_JP', p.file);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image', p.file);
    assert.equal(meta(html, 'property', 'og:image'), 'https://tools.quanteraonline.com/assets/og-' + p.lang + '.png', p.file);
    assert.equal(meta(html, 'name', 'robots'), 'index,follow');
    for (const k of ['title', 'description']) {
      const tw = meta(html, 'name', 'twitter:' + k);
      if (tw !== null) assert.equal(tw, meta(html, 'property', 'og:' + k));
    }
  }
});

test('JSON-LD（構造化データ）: 構文が正しく、ページの内容と一致（ツールは WebApplication + BreadcrumbList+ FAQPage、トップは WebSite）', () => {
  for (const p of PAGES) {
    const html = read(p.file);
    const blocks = jsonLd(html);
    assert.equal(blocks.length, 1, p.file + ': JSON-LD は 1 つ');
    const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
    assert.doesNotMatch(raw, /<\/|<!--/, 'script 内に HTML を閉じる文字列が無い');
    // ブランド名は入れない（URL のドメイン quanteraonline.com は除く）
    assert.doesNotMatch(raw.replace(/https:\/\/tools\.quanteraonline\.com\//g, ''), /QUANTERA/i, p.file);
    const ld = blocks[0];
    assert.equal(ld['@context'], 'https://schema.org');
    const desc = unesc(meta(html, 'name', 'description'));
    if (!p.tool) {
      assert.equal(ld['@type'], 'WebSite');
      assert.equal(ld.name, 'SMART TOOLS');
      assert.equal(ld.url, p.url);
      assert.equal(ld.inLanguage, p.lang);
      assert.equal(ld.description, desc);
      continue;
    }
    const app = ld['@graph'].find((x) => x['@type'] === 'WebApplication');
    const bc = ld['@graph'].find((x) => x['@type'] === 'BreadcrumbList');
    const faq = ld['@graph'].find((x) => x['@type'] === 'FAQPage');
    {
      // FAQPage は画面の「よくある質問」と同じ内容
      const shown = [...html.slice(html.indexOf('<dl class="faq">')).matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)]
        .map((m) => [unesc(m[1].replace(/<[^>]+>/g, '')), unesc(m[2].replace(/<[^>]+>/g, ''))]);
      assert.ok(shown.length >= 3 && shown.length <= 7, p.file);
      if (/[km]b\//.test(p.file)) assert.ok(shown.length <= 5, p.file);
      assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), shown, p.file);
    }
    assert.equal(ld['@graph'].length, 3);
    assert.equal(app.url, p.url);
    assert.equal(app.description, desc);
    assert.equal(app.inLanguage, p.lang);
    assert.equal(app.applicationCategory, 'UtilitiesApplication');
    assert.deepEqual(app.offers, { '@type': 'Offer', price: '0', priceCurrency: 'JPY' });
    assert.deepEqual(app.isPartOf, { '@type': 'WebSite', name: 'SMART TOOLS', url: pageOf(p.lang, null).url });
    // 構造化データの名前は画面の見出し（h1）と同じ
    const h1 = html.match(/<h1[^>]*>([^<]*)<\/h1>/)[1];
    assert.equal(app.name, unesc(h1), p.file);
    assert.deepEqual(bc.itemListElement.map((x) => [x.position, x.item]), [[1, pageOf(p.lang, null).url], [2, p.url]]);
    assert.equal(bc.itemListElement[1].name, app.name);
    // 画面のパンくずリストと同じ
    const crumbs = [...html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)[0].matchAll(/<li>(?:<a href="([^"]+)">([^<]+)<\/a>|<span aria-current="page">([^<]+)<\/span>)<\/li>/g)];
    assert.equal(crumbs.length, 2);
    assert.equal(SITE.replace(/\/$/, '') + crumbs[0][1], pageOf(p.lang, null).url);
    assert.equal(crumbs[0][2], bc.itemListElement[0].name);
  }
});

test('h1 は各ページに 1 つ', () => {
  for (const p of PAGES) assert.equal((read(p.file).match(/<h1\b/g) || []).length, 1, p.file);
});

test('リンク・読み込みは絶対パス（/…）で、/en/ 以下でも正しく読み込める', () => {
  for (const p of PAGES) {
    const html = read(p.file);
    const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    for (const r of refs) assert.match(r, /^(\/|#|https:\/\/tools\.quanteraonline\.com\/|mailto:)/, p.file + ': ' + r);
    assert.match(html, /<link rel="stylesheet" href="\/css\/style\.css">/);
    assert.match(html, /<link rel="icon" href="\/assets\/favicon\.svg"/);
  }
});

test('sitemap.xml: XML 宣言・名前空間・UTF-8', () => {
  const xml = read('sitemap.xml');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), 'XML 宣言が先頭にある');
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/);
  assert.ok(Buffer.byteLength(xml) < 50 * 1024 * 1024, '50MB 未満');
  assert.equal(xml.charCodeAt(0), 0x3C, 'BOM なし');
});

test('sitemap.xml: 28 ページ + プライバシーポリシー日英の 32 URL を絶対 URL で登録し、hreflang はページと一致。lastmod は src/lastmod.json の日付', () => {
  const xml = read('sitemap.xml');
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  const expected = [];
  for (const tool of [null].concat(TOOLS)) for (const lang of ['ja', 'en']) expected.push(pageOf(lang, tool).url);
  expected.push(...ALTERNATIVES.map((a) => SITE + a), SITE + 'privacy', SITE + 'privacy-en');
  assert.deepEqual(locs, expected);
  assert.equal((xml.match(/<url>/g) || []).length, 32);
  assert.doesNotMatch(xml, /<changefreq>|<priority>/);
  // 全 URL に 1 つずつ lastmod（YYYY-MM-DD の実在する日付）があり、記録と一致する
  const dates = JSON.parse(read('src/lastmod.json'));
  const entries = [...xml.matchAll(/<loc>https:\/\/tools\.quanteraonline\.com([^<]*)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)];
  assert.equal(entries.length, 32);
  for (const [, url, date] of entries) {
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/, url);
    assert.equal(new Date(date + 'T00:00:00Z').toISOString().slice(0, 10), date, url);
    assert.equal(date, dates[url].date, url);
  }
  for (const block of xml.split('<url>').slice(1)) {
    const loc = block.match(/<loc>([^<]*)<\/loc>/)[1];
    const p = PAGES.find((x) => x.url === loc);
    const alts = Object.fromEntries([...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)].map((m) => [m[1], m[2]]));
    if (!p) { assert.deepEqual(alts, {}); continue; }
    const html = read(p.file);
    const pageAlts = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(alts, pageAlts, loc);
  }
  const rest = xml.replace(/<\?xml[^>]*\?>/, '').replace(/<urlset [^>]*>|<\/urlset>|<\/?url>|<\/?loc>|<lastmod>[\d-]+<\/lastmod>|<xhtml:link [^>]*\/>/g, '');
  assert.doesNotMatch(rest, /[<>&]/, '想定外の要素や未エスケープ文字が無い');
  for (const f of PAGES.map((p) => p.file).concat('privacy.html', 'privacy-en.html')) assert.ok(fs.existsSync(path.join(root, f)), f);
});

test('robots.txt: 指定どおりの内容で、サイトマップは同じ独自ドメインの絶対 URL', () => {
  const lines = read('robots.txt').split('\n').filter((l) => l.trim() !== '');
  assert.deepEqual(lines, ['User-agent: *', 'Allow: /', 'Sitemap: ' + SITE + 'sitemap.xml']);
  assert.doesNotMatch(read('robots.txt'), /Disallow/);
});

test('sitemap.xml / robots.txt は公開ルートにあり、Jekyll に除外されない', () => {
  assert.ok(fs.existsSync(path.join(root, '.nojekyll')), '.nojekyll によりファイルがそのまま公開される');
  for (const f of ['sitemap.xml', 'robots.txt']) assert.ok(fs.statSync(path.join(root, f)).isFile());
});

test('ページの部品（src/partials）は .tpl で、HTML ページとして公開・索引されない', () => {
  const files = fs.readdirSync(path.join(root, 'src/partials'));
  assert.ok(files.length >= 18);
  for (const f of files) assert.match(f, /\.tpl$/, f);
});

test('プライバシーポリシーの「戻る」リンクとロゴは、その言語のトップページ', () => {
  assert.match(read('privacy.html'), /<p class="policy-back"><a href="\/">ツールのページへ戻る<\/a><\/p>/);
  assert.match(read('privacy-en.html'), /<p class="policy-back"><a href="\/en\/">Back to the tools<\/a><\/p>/);
  assert.match(read('privacy.html'), /<a class="brand" href="\/" /);
  assert.match(read('privacy-en.html'), /<a class="brand" href="\/en\/" /);
});

test('SNS 共有用の画像は 1200×630 の PNG で、プライバシーポリシーにも OGP と x-default がある', () => {
  for (const lang of ['ja', 'en']) {
    const png = fs.readFileSync(path.join(__dirname, '..', 'assets', 'og-' + lang + '.png'));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    const html = read(lang === 'ja' ? 'privacy.html' : 'privacy-en.html');
    assert.equal(meta(html, 'property', 'og:image'), 'https://tools.quanteraonline.com/assets/og-' + lang + '.png');
    assert.equal(unesc(meta(html, 'property', 'og:title')), unesc(html.match(/<title>([^<]*)/)[1]));
    assert.equal(meta(html, 'property', 'og:description'), meta(html, 'name', 'description'));
    assert.match(html, /hreflang="x-default" href="https:\/\/tools\.quanteraonline\.com\/privacy"/);
  }
});

test('目標サイズ別ページ: そのサイズが最初から選ばれる値を持ち、サイズ別のリンクは 6 ページ分', () => {
  const presets = { '100kb': '100', '200kb': '200', '500kb': '500', '1mb': '1000', '2mb': '2000', '3mb': '3000' };
  for (const lang of ['ja', 'en']) {
    for (const [size, value] of Object.entries(presets)) {
      const html = read(pageOf(lang, 'compress-image-' + size).file);
      assert.match(html, new RegExp('data-preset="' + value + '"'), lang + size);
      assert.match(html, new RegExp('<option value="' + value + '"'), lang + size);
      assert.equal([...html.matchAll(/class="preset-link"/g)].length, 7);
    }
  }
});

test('比較ページ（日本語のみ）: タイトル・canonical・hreflang なし・sitemap・h1・ツール本体・FAQ', () => {
  const xml = read('sitemap.xml');
  const titles = new Set(PAGES.map((p) => title(read(p.file))));
  for (const [dir, tool, limit] of [['alternatives/ilovepdf/', 'image-to-pdf', '2時間以内'], ['alternatives/tinypng/', 'compress-image', '最大20枚、1枚5MBまで']]) {
    const html = read(dir + 'index.html');
    const t = unesc(title(html));
    const d = unesc(meta(html, 'name', 'description'));
    assert.ok(t.length <= 45 && /全機能無料/.test(t) && /SMART TOOLS$/.test(t) && !titles.has(t), t); // 指定の見出しをそのままタイトルにするので上限は 45
    assert.ok(d.length >= 80 && d.length <= 120, dir + d.length);
    assert.doesNotMatch(t + d, /QUANTERA/i);
    assert.ok(html.includes('<html lang="ja">') && html.includes('<link rel="canonical" href="' + SITE + dir + '">'), dir);
    assert.doesNotMatch(html, /hreflang=/, dir);
    assert.ok(xml.includes('<loc>' + SITE + dir + '</loc>'), dir);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, dir);
    assert.ok(html.includes('data-tool-panel="' + tool + '"') && html.includes('class="promises"') && html.includes('data-file-input'), dir);
    for (const s of ['1枚30MB・合計200MB・50枚', 'すべての機能が無料。有料プランはありません', '有料プランがあります', limit, '2026年12月時点の情報']) assert.ok(html.includes(s), dir + s);
    assert.doesNotMatch(html, /<img[^>]+(ilovepdf|tinypng)/i, dir);
    const graph = jsonLd(html)[0]['@graph'];
    assert.equal(graph.find((x) => x['@type'] === 'FAQPage').mainEntity.length, 3, dir);
    // トップページからはリンクしない。関係するツールの本体ページ（日本語）からだけリンクする
    for (const other of ['index.html', 'en/index.html', 'en/' + tool + '/index.html']) assert.ok(!read(other).includes('/alternatives/'), other);
    assert.ok(read(tool + '/index.html').includes('href="/' + dir + '"'), tool + ' -> ' + dir);
  }
});

test('3 つの約束: すべてのツールのページに日英で表示し、画像ツールはファイル、他は入力内容について書く', () => {
  const words = { ja: ['ファイルをサーバーに送信しません', '入力内容を送信しません', '1日の回数制限なし', 'すべての機能が無料・登録不要'], en: ['Files never leave your device', 'Your input is never sent', 'No daily limits', 'All features free, no sign-up'] };
  for (const p of PAGES.filter((x) => x.tool)) {
    const list = (read(p.file).match(/<ul class="promises"[\s\S]*?<\/ul>/) || [''])[0];
    const image = /compress-image|image-to-pdf/.test(p.tool);
    const [files, input, nolimit, free] = words[p.lang];
    assert.deepEqual([...list.matchAll(/<li[^>]*>([^<]*)<\/li>/g)].map((m) => m[1]), [free, image ? files : input, nolimit], p.file);
    assert.doesNotMatch(read(p.file), /機内モード|airplane mode/i, p.file);
  }
});

test('無料の表示: トップページの 1 行、追加したサイズ別ページの「無料」、「広告なし」とは書かない', () => {
  assert.ok(read('index.html').includes('data-i18n="hero.free">すべての機能が無料。有料プランはありません</p>'));
  assert.ok(read('en/index.html').includes('data-i18n="hero.free">Every feature is free. There is no paid plan.</p>'));
  for (const size of ['1mb', '2mb', '3mb']) {
    for (const [lang, word] of [['ja', /無料/], ['en', /free/i]]) {
      const html = read(pageOf(lang, 'compress-image-' + size).file);
      assert.match(title(html) + meta(html, 'name', 'description'), word, lang + size);
    }
  }
  for (const file of PAGES.map((p) => p.file).concat(ALTERNATIVES.map((a) => a + 'index.html'))) {
    assert.doesNotMatch(read(file), /広告なし|広告は表示|ad-free|no ads/i, file);
  }
});

test('内部リンク: サイトマップの全ページに、ほかのページからのリンクがある', () => {
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(SITE.length - 1));
  const fileOf = (p) => (p.endsWith('/') ? p + 'index.html' : p + '.html').slice(1);
  const linked = new Set();
  for (const p of locs) {
    for (const m of read(fileOf(p)).matchAll(/<a\b[^>]*\shref="([^"#?]+)/g)) if (m[1] !== p) linked.add(m[1]);
  }
  assert.deepEqual(locs.filter((p) => !linked.has(p)), []);
});
