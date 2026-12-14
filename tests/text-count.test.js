/**
 * 文字数カウントのテスト（Node.js 標準のテストランナーを使用、外部ライブラリ不要）
 * 実行: node --test tests/text-count.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const TC = require('../js/text-count.js');

const pick = (r) => ({ chars: r.chars, charsNoSpace: r.charsNoSpace, words: r.words, newlines: r.newlines });

test('空文字・未入力', () => {
  const zero = { chars: 0, charsNoSpace: 0, words: 0, newlines: 0 };
  assert.deepEqual(pick(TC.count('')), zero);
  assert.deepEqual(pick(TC.count(null)), zero);
  assert.deepEqual(pick(TC.count(undefined)), zero);
  assert.equal(TC.count('').lines, 0);
});

test('英語', () => {
  assert.deepEqual(pick(TC.count('Hello world', 'en')), { chars: 11, charsNoSpace: 10, words: 2, newlines: 0 });
  // 句読点・アポストロフィ・数字
  assert.equal(TC.count("Hello, world! It's 2026.", 'en').words, 4);
  assert.equal(TC.count('The quick brown fox jumps over the lazy dog.', 'en').words, 9);
});

test('日本語', () => {
  const r = TC.count('今日は良い天気です。', 'ja');
  assert.equal(r.chars, 10);
  assert.equal(r.charsNoSpace, 10);
  assert.equal(r.words, 5); // 今日 / は / 良い / 天気 / です
  // 濁点の結合文字（か + ゛）も 1 文字
  assert.equal(TC.count('が').chars, 1);
  // サロゲートペアの漢字
  assert.equal(TC.count('𠮷野家').chars, 3);
});

test('空白（半角・全角・タブ・ゼロ幅）', () => {
  const r = TC.count('a b　c\td​e');
  assert.equal(r.chars, 9);
  assert.equal(r.charsNoSpace, 5);
  assert.deepEqual(pick(TC.count('   ')), { chars: 3, charsNoSpace: 0, words: 0, newlines: 0 });
});

test('改行（LF / CRLF / CR）', () => {
  assert.deepEqual(pick(TC.count('a\nb\nc', 'en')), { chars: 5, charsNoSpace: 3, words: 3, newlines: 2 });
  assert.deepEqual(pick(TC.count('a\r\nb\r\nc', 'en')), { chars: 5, charsNoSpace: 3, words: 3, newlines: 2 });
  assert.equal(TC.count('a\rb').newlines, 1);
  assert.equal(TC.count('\n\n\n').newlines, 3);
  assert.equal(TC.count('\n\n\n').charsNoSpace, 0);
  assert.equal(TC.count('a\nb').lines, 2);
});

test('絵文字', () => {
  const one = ['😀', '👍🏽', '👨‍👩‍👧‍👦', '🇯🇵', '❤️', '1️⃣', '🏳️‍🌈', '🧑🏻‍💻'];
  one.forEach((e) => assert.equal(TC.count(e).chars, 1, e));
  assert.equal(TC.count('👨‍👩‍👧‍👦🇯🇵😀').chars, 3);
  const r = TC.count('Hi 👋 there 🎉', 'en');
  assert.equal(r.chars, 12);
  assert.equal(r.charsNoSpace, 9);
  assert.equal(r.words, 2); // 絵文字は単語に数えない
});

test('特殊文字・記号・HTML のような文字列', () => {
  assert.equal(TC.count('é').chars, 1);          // e + 結合アクセント
  assert.equal(TC.count('©®™€£¥§¶').chars, 8);
  assert.equal(TC.count('①②③ⅠⅡⅢ').chars, 6);
  const html = '<script>alert("x")</script>';
  assert.equal(TC.count(html).chars, html.length); // 文字としてそのまま数えるだけ
  assert.equal(TC.count('\u0000\u0007').chars, 2); // 制御文字
});

test('長文', () => {
  const unit = 'SMART TOOLSは便利です。😀\n';
  const text = unit.repeat(10000);              // 約 19 万文字
  const start = Date.now();
  const r = TC.count(text, 'ja');
  const ms = Date.now() - start;
  assert.equal(r.chars, 19 * 10000);
  assert.equal(r.newlines, 10000);
  assert.equal(r.charsNoSpace, 17 * 10000);
  assert.ok(ms < 2000, 'took ' + ms + 'ms');
});

test('Intl.Segmenter が無い古いブラウザでの代替処理', () => {
  // 別プロセスで Intl.Segmenter を削除してから読み込む
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const code = 'delete Intl.Segmenter;' +
    'const TC = require(' + JSON.stringify(path.join(__dirname, '../js/text-count.js')) + ');' +
    'const r = TC.count("Hello world\\n𠮷野家 😀");' +
    'console.log(JSON.stringify([TC.hasSegmenter, r.chars, r.charsNoSpace, r.words, r.newlines]));';
  const out = JSON.parse(execFileSync(process.execPath, ['-e', code]).toString());
  assert.deepEqual(out, [false, 17, 14, 4, 1]);
});

test('URL・メールアドレスは 1 語として数える', () => {
  assert.equal(TC.count('Visit https://example.com/path?q=1&r=2 now.', 'en').words, 3);
  assert.equal(TC.count('URLはhttps://example.comです', 'ja').words, 4); // URL / は / (URL) / です
  assert.equal(TC.count('mail me at a.b+c@example.co.jp please', 'en').words, 5);
  assert.equal(TC.count('www.example.com', 'en').words, 1);
  // 文字数は URL 置換の影響を受けない
  const url = 'https://example.com/a?b=1';
  assert.equal(TC.count(url).chars, url.length);
});

test('タブ・連続改行・混在テキスト', () => {
  assert.deepEqual(pick(TC.count('a\tb\t\tc', 'en')), { chars: 6, charsNoSpace: 3, words: 3, newlines: 0 });
  assert.deepEqual(pick(TC.count('\n\n\nabc\n\n', 'en')), { chars: 8, charsNoSpace: 3, words: 1, newlines: 5 });
  const mixed = TC.count('今日は Hello 世界！ 2026年', 'ja');
  assert.equal(mixed.chars, 19);
  assert.equal(mixed.charsNoSpace, 16);
});
