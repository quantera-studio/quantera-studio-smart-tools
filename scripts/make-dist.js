/**
 * Cloudflare Pages で公開するファイルだけを dist/ にコピーする（Build command: node scripts/make-dist.js）。
 * README・docs・src・scripts・tests・package.json などは公開しない。依存パッケージは不要。
 * 出力先は引数で変えられる（テスト用）。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { TOOLS, VARIANTS, ALTERNATIVES, LANG_BASE } = require('../src/site.js');

const ROOT = path.join(__dirname, '..');
const top = (slug) => slug.split('/')[0];
const PUBLIC = [...new Set([
  'index.html', 'privacy.html', 'privacy-en.html', '404.html', 'robots.txt', 'sitemap.xml', '_headers',
  'ed204055930d424e999b7de5401d1609.txt', // IndexNow の確認用ファイル（検索エンジンへの更新通知）
  'assets', 'css', 'js',
  ...TOOLS.concat(VARIANTS, ALTERNATIVES).map((x) => top(x.slug)),
  ...Object.values(LANG_BASE).map((base) => top(base.slice(1))).filter(Boolean)
])];

function makeDist(out) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const name of PUBLIC) fs.cpSync(path.join(ROOT, name), path.join(out, name), { recursive: true });
}

if (require.main === module) {
  const out = path.resolve(ROOT, process.argv[2] || 'dist');
  // リポジトリ自体やその上のフォルダは消さない
  if ((ROOT + path.sep).startsWith(out + path.sep)) throw new Error('出力先が不正です: ' + out);
  makeDist(out);
  console.log('公開用のファイルをコピーしました: ' + out);
}

module.exports = { PUBLIC, makeDist };
