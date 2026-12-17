/**
 * sitemap.xml / robots.txt のテスト
 * 実行: node --test tests/seo.test.js
 * （XML スキーマでの厳密な検証は tests/e2e/seo.e2e.js でブラウザの XML パーサーを使って行います）
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const domain = read('CNAME').trim();          // 独自ドメイン（GitHub Pages の CNAME）
const SITE = 'https://' + domain + '/';

test('CNAME は独自ドメイン 1 行だけ', () => {
  assert.equal(domain, 'tools.quanteraonline.com');
  assert.match(read('CNAME'), /^[a-z0-9.-]+\s*$/);
});

test('sitemap.xml: XML 宣言・名前空間・UTF-8', () => {
  const xml = read('sitemap.xml');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), 'XML 宣言が先頭にある');
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.ok(Buffer.byteLength(xml) < 50 * 1024 * 1024, '50MB 未満');
  assert.equal(xml.charCodeAt(0), 0x3C, 'BOM なし');
});

test('sitemap.xml: 公開中のページ（ツール・プライバシーポリシー日英）を絶対 URL で登録し、根拠のない lastmod 等は無い', () => {
  const xml = read('sitemap.xml');
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, [SITE, SITE + 'privacy.html', SITE + 'privacy-en.html']);
  assert.equal((xml.match(/<url>/g) || []).length, 3);
  assert.doesNotMatch(xml, /<lastmod>|<changefreq>|<priority>/);
  const rest = xml.replace(/<\?xml[^>]*\?>/, '').replace(/<urlset [^>]*>|<\/urlset>|<\/?url>|<\/?loc>/g, '');
  assert.doesNotMatch(rest, /[<>&]/, '想定外の要素や未エスケープ文字が無い');
  // 登録 URL は実在する公開ファイルを指す
  for (const f of ['index.html', 'privacy.html', 'privacy-en.html']) assert.ok(fs.existsSync(path.join(root, f)), f);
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

test('title / meta description: HTML と JavaScript（i18n.js の日本語）が同じ文言', () => {
  const html = read('index.html');
  const I18N = (() => { const g = {}; new Function('self', read('js/i18n.js')).call(g, g); return g.SmartI18n; })();
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]*)">/)[1];
  assert.equal(title, '無料オンラインツール｜パーセント計算・文字数カウント・日付計算');
  assert.equal(desc, 'パーセント計算、文字数カウント、日付計算が無料で使えるオンラインツール集です。インストール不要で、ブラウザから簡単に利用できます。');
  // ページ表示時に JavaScript が上書きする文言も同じであること（ずれると検索結果に古い文言が出る）
  assert.equal(I18N.ja['meta.title'], title);
  assert.equal(I18N.ja['meta.description'], desc);
});

test('OGP / Twitter Card: SNS 共有時の表示が title・description と同じ（HTML のみで判定）', () => {
  const html = read('index.html');
  const meta = (attr, name) => { const m = html.match(new RegExp('<meta ' + attr + '="' + name + '" content="([^"]*)">')); return m && m[1]; };
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(meta('property', 'og:title'), title);
  assert.equal(meta('property', 'og:description'), meta('name', 'description'));
  assert.equal(meta('property', 'og:type'), 'website');
  assert.equal(meta('property', 'og:site_name'), 'SMART TOOLS');
  assert.equal(meta('property', 'og:locale'), 'ja_JP');
  assert.equal(meta('name', 'twitter:card'), 'summary');
  // X（Twitter）は twitter:title / twitter:description が無ければ og:* を使う。置く場合は og と同じであること
  for (const k of ['title', 'description']) {
    const tw = meta('name', 'twitter:' + k);
    if (tw !== null) assert.equal(tw, meta('property', 'og:' + k));
  }
  // OG タグの重複が無い（どちらが使われるか不定になるため）
  for (const k of ['og:title', 'og:description']) assert.equal(html.split('property="' + k + '"').length - 1, 1, k + ' は 1 つだけ');
});

test('JSON-LD（構造化データ）: 構文が正しく、description は SEO 説明文と同じ、その他の項目は従来どおり', () => {
  const html = read('index.html');
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length, 1, 'JSON-LD は 1 つだけ');
  const ld = JSON.parse(blocks[0][1]); // 構文エラーならここで失敗
  const desc = html.match(/<meta name="description" content="([^"]*)">/)[1];
  assert.equal(ld.description, 'パーセント計算、文字数カウント、日付計算が無料で使えるオンラインツール集です。インストール不要で、ブラウザから簡単に利用できます。');
  assert.equal(ld.description, desc, 'meta description と一致');
  assert.equal(ld.description, html.match(/<meta property="og:description" content="([^"]*)">/)[1], 'og:description と一致');
  // description 以外の項目・種類は変更しない（キーの順序も含めて従来どおり）
  const { description, ...rest } = ld;
  assert.deepEqual(rest, {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'SMART TOOLS',
    alternateName: 'SMART TOOLS 割合計算・文字数カウント',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    inLanguage: ['ja', 'en'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
    featureList: ['割合計算 / Percentage calculator', '割引計算 / Discount calculator', '増減率計算 / Percent change', '文字数カウント / Character & word counter', '日数計算・営業日計算 / Date & business day calculator']
  });
  assert.deepEqual(Object.keys(ld), ['@context', '@type', 'name', 'alternateName', 'applicationCategory', 'operatingSystem', 'inLanguage', 'offers', 'featureList', 'description']);
  assert.doesNotMatch(blocks[0][1], /<\/|<!--/, 'script 内に HTML を閉じる文字列が無い');
});
