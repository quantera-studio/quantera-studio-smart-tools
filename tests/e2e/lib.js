/**
 * E2E テスト共通ヘルパー
 *   BASE_URL  : テスト対象の URL（run.js が設定。未設定ならローカルサーバー）
 *   SHOTS_DIR : スクリーンショットの保存先（tests/e2e/output/）
 */
'use strict';
const path = require('node:path');
const fs = require('node:fs');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8765/';
const SHOTS_DIR = path.join(__dirname, 'output');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

function createChecker(suite) {
  let pass = 0;
  const failures = [];
  return {
    check(name, cond, extra) {
      if (cond) { pass++; if (process.env.VERBOSE) console.log('PASS', name); }
      else { failures.push(name); console.log('FAIL', `[${suite}]`, name, extra !== undefined ? JSON.stringify(extra) : ''); }
    },
    done() {
      console.log(`[${suite}] ${pass} passed, ${failures.length} failed`);
      process.exit(failures.length ? 1 : 0);
    }
  };
}

/** ページのエラー・コンソールエラー・CSP 違反・外部通信を記録 */
function watch(page, errors, requests) {
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  if (requests) page.on('request', (r) => requests.push(r.url()));
}

module.exports = { BASE_URL, SHOTS_DIR, shot: (name) => path.join(SHOTS_DIR, name), createChecker, watch };

/**
 * Google アナリティクスの代わりに計測リクエストを受け取るローカルの HTTPS サーバー（テスト専用）。
 * ブラウザの名前解決で *.google-analytics.com / *.analytics.google.com をこのサーバーに向けるので、
 * ページを離れるときの送信（Playwright の横取りをすり抜けることがある）も含めて記録でき、Google へは届かない。
 * 証明書はテストのたびに openssl で作る自己署名証明書（ブラウザは --ignore-certificate-errors で起動）。
 */
function startFakeGA() {
  const os = require('node:os');
  const https = require('node:https');
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-ga-'));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=www.google-analytics.com'], { stdio: 'ignore' });
  const listeners = [];
  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      const hit = { url: 'https://' + req.headers.host + req.url, body, host: req.headers.host };
      listeners.forEach((fn) => fn(hit));
      res.writeHead(204, { 'Access-Control-Allow-Origin': req.headers.origin || '*', 'Access-Control-Allow-Credentials': 'true' });
      res.end();
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    port: server.address().port,
    onHit: (fn) => listeners.push(fn),
    close: () => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  })));
}

/** 計測ホストをローカルの偽サーバーへ向けてブラウザを起動するオプション（プロキシ環境でも計測ホストだけは直接接続） */
function fakeGALaunchOptions(port) {
  const map = ['*.google-analytics.com', 'google-analytics.com', '*.analytics.google.com', 'analytics.google.com'].map((h) => 'MAP ' + h + ' 127.0.0.1:' + port).join(', ');
  const opts = { args: ['--host-resolver-rules=' + map, '--ignore-certificate-errors'] };
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  if (proxy) opts.proxy = { server: proxy, bypass: '*.google-analytics.com,google-analytics.com,*.analytics.google.com,analytics.google.com,localhost,127.0.0.1' };
  return opts;
}

module.exports.startFakeGA = startFakeGA;
module.exports.fakeGALaunchOptions = fakeGALaunchOptions;
