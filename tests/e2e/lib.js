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
