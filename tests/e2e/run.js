/**
 * E2E テストの一括実行
 *   npm run test:e2e        … このフォルダのファイルをローカルサーバー（http://localhost:8765/）で配信してテスト
 *   npm run test:e2e:live   … 公開サイト（GitHub Pages・https://tools.quanteraonline.com/）をテスト（読み取りのみ。公開設定は変更しない）
 *   BASE_URL=... node tests/e2e/run.js  … 任意の URL をテスト
 *
 * 前提: Playwright と Chromium（npm install 後に npx playwright install chromium）
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const LIVE_URL = 'https://tools.quanteraonline.com/'; // 独自ドメイン（CNAME）。github.io の URL はここへ転送される
const ROOT = path.join(__dirname, '..', '..');
const SUITES = ['percent.e2e.js', 'text.e2e.js', 'days.e2e.js', 'qa.e2e.js', 'seo.e2e.js', 'content.e2e.js', 'analytics.e2e.js', 'loan.e2e.js', 'qr.e2e.js', 'image.e2e.js'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml' };

function startServer(port) {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.normalize(path.join(ROOT, urlPath));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      // GitHub Pages と同じく、ディレクトリの URL は末尾に / を付けた URL へ転送する
      if (!urlPath.endsWith('/')) { res.writeHead(301, { Location: urlPath + '/' + new URL(req.url, 'http://x').search }); return res.end(); }
      file = path.join(file, 'index.html');
    } else if (!path.extname(file) && fs.existsSync(file + '.html')) {
      file += '.html'; // GitHub Pages・Cloudflare Pages と同じく /privacy は privacy.html
    }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

(async () => {
  const live = process.argv.includes('--live');
  let base = process.env.BASE_URL || (live ? LIVE_URL : null);
  let server = null;
  if (!base) {
    server = await startServer(8765);
    base = 'http://localhost:8765/';
  }
  console.log('E2E target:', base);
  const only = process.argv.filter((a) => a.endsWith('.e2e.js'));
  let failed = 0;
  for (const suite of only.length ? only : SUITES) {
    // 同じプロセスのローカルサーバーが応答できるよう、非同期で子プロセスを実行
    const code = await new Promise((resolve) => {
      spawn(process.execPath, [path.join(__dirname, suite)], { stdio: 'inherit', env: { ...process.env, BASE_URL: base } })
        .on('exit', resolve);
    });
    if (code !== 0) failed++;
  }
  if (server) server.close();
  console.log(failed ? `\n${failed} suite(s) failed` : '\nAll E2E suites passed');
  process.exit(failed ? 1 : 0);
})();
