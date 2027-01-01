/** Cloudflare Pages に公開するフォルダ（scripts/make-dist.js）と 404 ページのテスト */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeDist } = require('../scripts/make-dist.js');

const root = path.join(__dirname, '..');

test('公開フォルダ: サイトマップの全ページと参照ファイルがそろい、開発用のファイルは入らない', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
  try {
    makeDist(out);
    const has = (p) => fs.existsSync(path.join(out, p));
    // Cloudflare Pages と同じく、/name は name.html、/dir/ は dir/index.html を返す
    const resolves = (u) => (u.endsWith('/') ? has(u + 'index.html') : has(u) || has(u + '.html'));
    const xml = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>https:\/\/tools\.quanteraonline\.com(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= 32);
    for (const u of locs) {
      assert.ok(resolves(u), u);
      const file = u.endsWith('/') ? u + 'index.html' : u + '.html';
      const html = fs.readFileSync(path.join(out, file), 'utf8');
      for (const m of html.matchAll(/(?:href|src)="([^"#?:]+)(?:[#?][^"]*)?"/g)) {
        const ref = m[1].startsWith('/') ? m[1] : path.posix.join(u.endsWith('/') ? u : path.posix.dirname(u), m[1]);
        assert.ok(resolves(ref), u + ' → ' + m[1]);
      }
    }
    // 検索エンジン・計測・配信の設定に必要なファイルは、中身を変えずに入る
    for (const p of ['404.html', '_headers', 'robots.txt', 'sitemap.xml', 'js/analytics.js']) {
      assert.deepEqual(fs.readFileSync(path.join(out, p)), fs.readFileSync(path.join(__dirname, '..', p)), p);
    }
    // IndexNow の確認用ファイル: 中身はファイル名と同じ文字列だけ（改行・空白なし）
    const key = 'ed204055930d424e999b7de5401d1609';
    assert.equal(fs.readFileSync(path.join(out, key + '.txt'), 'utf8'), key);
    for (const p of ['README.md', 'docs', 'src', 'scripts', 'tests', 'package.json', 'package-lock.json', '.github', 'node_modules']) assert.ok(!has(p), p);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('404 ページ: noindex、スクリプトなし、/ から始まる参照、日英の戻り先', () => {
  const html = fs.readFileSync(path.join(root, '404.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /<script/);
  for (const m of html.matchAll(/(?:href|src)="([^"#]+)"/g)) assert.ok(m[1].startsWith('/'), m[1]);
  assert.ok(html.includes('href="/"') && html.includes('href="/en/"'));
});
