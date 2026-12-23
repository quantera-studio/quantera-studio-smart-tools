/**
 * QR コードの内容・画像のロジックのテスト
 * 実行: node --test tests/qr-content.test.js
 * （保存した PNG・SVG を実際に読み取れるかは tests/e2e/qr.e2e.js で確認します）
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Qr = require('../js/qr-content.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const wifi = (o) => Qr.wifiText({ ssid: 'Home', security: 'WPA', password: 'password', hidden: false, ...o });

test('Wi-Fi: 標準の書式（WIFI:T:…;S:…;P:…;;）で作る', () => {
  assert.equal(wifi().text, 'WIFI:T:WPA;S:Home;P:password;;');
  assert.equal(wifi({ hidden: true }).text, 'WIFI:T:WPA;S:Home;P:password;H:true;;');
  assert.equal(wifi({ security: 'WEP', password: 'abcde' }).text, 'WIFI:T:WEP;S:Home;P:abcde;;');
  // パスワードなし: 残っている値があっても入れない
  assert.equal(wifi({ security: 'nopass', password: 'leftover' }).text, 'WIFI:T:nopass;S:Home;;');
});

test('Wi-Fi: 特別な意味を持つ文字 \\ ; , : " を \\ でエスケープし、それ以外は変えない', () => {
  assert.equal(wifi({ ssid: 'a;b,c:d"e\\f', password: '\\;,:"12345' }).text, 'WIFI:T:WPA;S:a\\;b\\,c\\:d\\"e\\\\f;P:\\\\\\;\\,\\:\\"12345;;');
  assert.equal(wifi({ ssid: ' カフェ 1F ', password: ' $& pass ' }).text, 'WIFI:T:WPA;S: カフェ 1F ;P: $& pass ;;');
});

test('Wi-Fi: 入力の検証', () => {
  const err = (o) => { const r = wifi(o); return r.ok ? 'ok' : r.field + ':' + r.error; };
  assert.equal(err({ ssid: '' }), 'ssid:ssidEmpty');
  assert.equal(err({ ssid: 'a'.repeat(32) }), 'ok');
  assert.equal(err({ ssid: 'a'.repeat(33) }), 'ssid:ssidLong');
  assert.equal(err({ ssid: 'あ'.repeat(11) }), 'ssid:ssidLong');            // 33 バイト
  assert.equal(err({ password: '' }), 'password:passwordEmpty');
  assert.equal(err({ password: '1234567' }), 'password:passwordLength');
  assert.equal(err({ password: '1'.repeat(63) }), 'ok');
  assert.equal(err({ password: 'f'.repeat(64) }), 'ok');                    // 16 進数 64 桁
  assert.equal(err({ password: 'z'.repeat(64) }), 'password:passwordLength');
  assert.equal(err({ security: 'nopass', password: '' }), 'ok');
});

test('URL・テキスト: 入力をそのまま使い、空欄と容量超過はエラー', () => {
  assert.deepEqual(Qr.plainText(' https://example.com/?a=1&b=2 '), { ok: true, text: ' https://example.com/?a=1&b=2 ' });
  assert.equal(Qr.plainText(' \n').error, 'textEmpty');
  assert.equal(Qr.plainText('a'.repeat(Qr.MAX_BYTES)).ok, true);
  assert.equal(Qr.plainText('a'.repeat(Qr.MAX_BYTES + 1)).error, 'textLong');
  assert.equal(Qr.plainText('あ'.repeat(777)).ok, true);
  assert.equal(Qr.plainText('あ'.repeat(778)).error, 'textLong');
  assert.equal(Qr.matrix('a'.repeat(Qr.MAX_BYTES)).length, 177, '上限ちょうどはバージョン 40 に収まる');
  assert.throws(() => Qr.matrix('a'.repeat(Qr.MAX_BYTES + 1)));
});

test('マスの配列: 3 つの角に位置検出パターンがある', () => {
  const m = Qr.matrix('test');
  const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111'].join('\n');
  const cut = (x, y) => m.slice(y, y + 7).map((r) => r.slice(x, x + 7).map(Number).join('')).join('\n');
  const n = m.length;
  assert.equal(n, 21);
  assert.deepEqual([cut(0, 0), cut(n - 7, 0), cut(0, n - 7)], [finder, finder, finder]);
});

test('画像の寸法: 1 マスは整数ピクセルで、まわりに 4 マス以上の余白がある', () => {
  for (const size of Qr.SIZES) for (const bytes of [1, 50, 300, 1000, Qr.MAX_BYTES]) {
    const m = Qr.matrix('a'.repeat(bytes));
    const l = Qr.layout(m.length, size);
    assert.ok(Number.isInteger(l.module) && l.module >= 1, `${size} ${bytes}`);
    assert.ok(l.offset >= l.module * Qr.QUIET, `余白 ${size} ${bytes}`);
    const rs = Qr.rects(m, size);
    assert.equal(rs.reduce((s, r) => s + r[2] * r[3], 0), m.flat().filter(Boolean).length * l.module ** 2, '塗る面積');
    assert.ok(rs.every((r) => r[0] >= l.offset && r[0] + r[2] <= size - l.offset + 1 && r[1] + r[3] <= size - l.offset + 1));
  }
});

test('SVG: 大きさ・色を反映し、入力内容や外部参照・スクリプトを含まない', () => {
  const secret = 'SuperSecret-9';
  const svg = Qr.svg(Qr.matrix(wifi({ password: secret }).text), { fg: '#112233', bg: '#ffeedd', size: 512 });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="512" height="512" viewBox="0 0 512 512"/);
  assert.ok(svg.includes('fill="#112233"') && svg.includes('fill="#ffeedd"'));
  assert.ok(!svg.includes(secret) && !svg.includes('Home') && !svg.includes('WIFI'));
  assert.doesNotMatch(svg, /<script|href|<title|<desc|<!--|style=/);
  for (const bad of ['red', '#fff', '"/><script>', 'url(x)']) assert.throws(() => Qr.svg([[true]], { fg: bad, bg: '#ffffff', size: 256 }));
});

test('読み取りにくい配色・細かさを検出する', () => {
  const small = Qr.matrix('a');
  const w = (fg, bg, m = small, size = 512) => Qr.warnings(m, { fg, bg, size });
  assert.deepEqual(w('#000000', '#ffffff'), []);
  assert.deepEqual(w('#ffffff', '#000000'), ['inverted']);
  assert.deepEqual(w('#aaaaaa', '#ffffff'), ['contrast']);
  assert.deepEqual(w('#ffffff', '#ffffff'), ['contrast']);
  assert.deepEqual(w('#000000', '#ffffff', Qr.matrix('a'.repeat(1000)), 256), ['dense']);
  assert.deepEqual(w('#000000', '#ffffff', Qr.matrix('a'.repeat(1000)), 1024), []);
});

test('画面の制御: 入力内容を保存・送信・ログ出力・URL・ファイル名に使わない', () => {
  for (const f of ['js/qr-code.js', 'js/qr-content.js', 'js/loan.js', 'js/loan-calc.js']) {
    const code = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(code, /localStorage|sessionStorage|document\.cookie|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|console\.|location|history\.|innerHTML|eval\(/, f);
  }
  const ui = read('js/qr-code.js');
  assert.equal((ui.match(/\.download = /g) || []).length, 1);
  assert.match(ui, /a\.download = 'qr-code\.' \+ ext;/);
});

test('同梱ライブラリ: 配布元の著作権・ライセンス表記を残し、通信や保存の処理を含まない', () => {
  const lib = read('js/vendor/qrcode-generator.js');
  assert.match(lib, /Copyright \(c\) 2009 Kazuhiko Arase/);
  assert.match(lib, /MIT license/);
  assert.doesNotMatch(lib, /fetch\(|XMLHttpRequest|localStorage|document\.|eval\(|console\./);
  // 配布元（npm の qrcode-generator 2.0.4 の dist/qrcode.js）から変更していない
  const hash = require('node:crypto').createHash('sha256').update(lib).digest('hex');
  assert.equal(hash, '79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c');
});
