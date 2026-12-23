#!/usr/bin/env node
/**
 * SMART TOOLS - プライバシーポリシーの改定日を確定する（依存ライブラリなし）
 *
 *   node scripts/set-policy-date.js 2027-01-15  … 日本語・英語の改定日をまとめて確定する
 *   node scripts/set-policy-date.js --check     … 改定日が未確定なら終了コード 1（公開前の確認用）
 *
 * 改定日は本番公開日に合わせます。公開日が決まるまでは、改定履歴に日付を書かず
 * data-policy-revision="pending" の印を付けておき、公開の直前にこのスクリプトで日付に置き換えます。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const FILES = {
  'privacy.html': {
    pending: /<li data-policy-revision="pending">[^<：]+：/g,
    head: /(<p class="policy-date">制定日：[^<（]+)(?:（改定日：[^<]*）)?<\/p>/,
    date: (y, m, d) => `${y}年${m}月${d}日`,
    item: (date) => `<li>${date}：`,
    revised: (date) => `（改定日：${date}）`
  },
  'privacy-en.html': {
    pending: /<li data-policy-revision="pending">[^<:]+: /g,
    head: /(<p class="policy-date">Effective: [^<(]+?)(?: \(revised [^<]*\))?<\/p>/,
    date: (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }),
    item: (date) => `<li>${date}: `,
    revised: (date) => ` (revised ${date})`
  }
};

/** 未確定の改定日を日付に置き換えた HTML を返す（未確定の項目がなければエラー） */
function apply(file, html, iso) {
  const f = FILES[file];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const t = m && new Date(iso + 'T00:00:00Z');
  if (!t || isNaN(t) || t.toISOString().slice(0, 10) !== iso) throw new Error('日付は YYYY-MM-DD で指定してください: ' + iso);
  if ((html.match(f.pending) || []).length !== 1 || !f.head.test(html)) throw new Error(file + ': 未確定の改定日が 1 つ見つかりません');
  const date = f.date(+m[1], +m[2], +m[3]);
  return html
    .replace(/ *<!--(?=[^>]*set-policy-date\.js)[^>]*-->\n/, '')
    .replace(f.pending, () => f.item(date))
    .replace(f.head, (all, before) => before + f.revised(date) + '</p>');
}

const isPending = (html) => html.includes('data-policy-revision="pending"');

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const arg = process.argv[2] || '';
  const pages = Object.keys(FILES).map((f) => ({ f, file: path.join(root, f), html: fs.readFileSync(path.join(root, f), 'utf8') }));
  try {
    if (arg === '--check') {
      const pending = pages.filter((p) => isPending(p.html)).map((p) => p.f);
      if (pending.length) throw new Error('改定日が未確定です: ' + pending.join(', ') + '\n公開日を指定して実行してください: node scripts/set-policy-date.js YYYY-MM-DD');
      console.log('改定日は確定しています。');
    } else {
      // 両方の置き換えが成功してから書き込む（片方だけ変わるのを防ぐ）
      pages.map((p) => [p, apply(p.f, p.html, arg)]).forEach(([p, html]) => { fs.writeFileSync(p.file, html); console.log('updated ' + p.f); });
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { apply, isPending, FILES: Object.keys(FILES) };
