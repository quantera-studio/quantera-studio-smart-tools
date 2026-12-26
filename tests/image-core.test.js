/**
 * 画像ツールのロジック（js/image-core.js）のテスト
 * 実行: node --test tests/image-core.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Img = require('../js/image-core.js');

const bytes = (...a) => new Uint8Array(a.flat());
const str = (s) => [...s].map((c) => c.charCodeAt(0));

test('形式は先頭のバイトで判定する', () => {
  assert.equal(Img.sniff(bytes(0xFF, 0xD8, 0xFF, 0xE0)), 'jpeg');
  assert.equal(Img.sniff(bytes(0x89, str('PNG'))), 'png');
  assert.equal(Img.sniff(bytes(str('RIFF'), 0, 0, 0, 0, str('WEBP'))), 'webp');
  assert.equal(Img.sniff(bytes(0, 0, 0, 24, str('ftypheic'))), 'heic');
  for (const s of ['GIF89a', '%PDF-1.7', 'hello']) assert.equal(Img.sniff(bytes(str(s))), '');
});

// 向き 6 の EXIF を持つ 3 色・40×20 の JPEG の見出し
const exif = [str('Exif'), 0, 0, str('MM'), 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0].flat();
const jpeg = bytes(0xFF, 0xD8, 0xFF, 0xE1, 0, exif.length + 2, exif, 0xFF, 0xFE, 0, 4, str('hi'),
  0xFF, 0xC0, 0, 17, 8, 0, 20, 0, 40, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xFF, 0xDA, 0, 2, 9, 9, 0xFF, 0xD9);

test('JPEG: 大きさ・向きを読み、撮影情報とコメントを取り除いても画像部分は変わらない', () => {
  const info = Img.jpegInfo(jpeg);
  assert.deepEqual([info.width, info.height, info.components, info.orientation], [40, 20, 3, 6]);
  const out = Img.stripJpegMetadata(jpeg);
  assert.ok(!Buffer.from(out).includes('Exif') && !Buffer.from(out).includes('hi'));
  assert.equal(Img.jpegInfo(out).orientation, 1);
  const tail = (b) => Buffer.from(b).subarray(Buffer.from(b).indexOf(Buffer.from([0xFF, 0xC0])));
  assert.deepEqual(tail(out), tail(jpeg));
  // 画像の終わりより後ろに付け足されたデータは捨てる
  assert.deepEqual(Buffer.from(Img.stripJpegMetadata(Img.concat([jpeg, bytes(str('GPS-TRAILER'))]))), Buffer.from(out));
});

test('用紙と余白: A4・レター・画像に合わせる、向き', () => {
  const a = Img.layout(2000, 1000, { size: 'a4', orientation: 'portrait', margin: 'none' });
  assert.deepEqual([a.pageWidth, a.pageHeight, a.width, a.x], [595.28, 841.89, 595.28, 0]);
  const l = Img.layout(2000, 1000, { size: 'letter', orientation: 'auto', margin: 'normal' });
  assert.deepEqual([l.pageWidth, l.pageHeight, l.x, l.width], [792, 612, 36, 720]);
  const f = Img.layout(400, 200, { size: 'fit', orientation: 'portrait', margin: 'small' });
  assert.deepEqual([f.pageWidth, f.pageHeight, f.width, f.height], [336, 186, 300, 150]);
  const big = Img.layout(40000, 100, { size: 'fit', margin: 'large' });
  assert.ok(big.pageWidth <= 14400.001);
});

test('向き 1〜8 の行列は、画像を指定の枠いっぱいに置き、左上の点が正しい角へ移る', () => {
  const corner = { 1: [10, 70], 2: [110, 70], 3: [110, 20], 4: [10, 20], 5: [10, 70], 6: [110, 70], 7: [110, 20], 8: [10, 20] };
  for (let o = 1; o <= 8; o++) {
    const [a, b, c, d, e, f] = Img.matrix(o, 10, 20, 100, 50);
    const at = (u, v) => [a * u + c * v + e, b * u + d * v + f];
    const pts = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
    assert.deepEqual([Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))], [10, 110, 20, 70], 'o=' + o);
    assert.deepEqual(at(0, 1), corner[o], 'o=' + o);
  }
});

test('PDF: ページ数と相互参照表の位置が正しい', () => {
  const page = { layout: Img.layout(10, 10, { size: 'a4', margin: 'none' }), image: { width: 1, height: 1, data: bytes(1, 2, 3), filter: 'DCTDecode' }, orientation: 1 };
  const pdf = Buffer.concat(Img.buildPdf([page, page])).toString('latin1');
  assert.match(pdf, /^%PDF-1\.7\n/);
  assert.match(pdf, /\/Count 2 /);
  assert.ok(pdf.endsWith('%%EOF\n'));
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n /g)].forEach((m, i) => assert.ok(pdf.slice(Number(m[1])).startsWith((i + 1) + ' 0 obj')));
});

test('ZIP: CRC と、同じ名前の付け替え', () => {
  assert.equal(Img.crc32(bytes(str('123456789'))), 0xCBF43926);
  assert.deepEqual(Img.uniqueNames(['a.jpg', 'A.jpg', 'a.jpg', 'b']), ['a.jpg', 'A (2).jpg', 'a (3).jpg', 'b']);
  const zip = Buffer.concat(Img.buildZip([{ name: '写真.jpg', data: bytes(1, 2) }], new Date(2026, 0, 2)));
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 1);
});

test('目標サイズ: 画質を優先して調整し、届かなければ縮小する', async () => {
  const enc = (base) => async (q, s) => ({ size: Math.round(base * s * s * q / 100), q, s });
  const a = await Img.fitToSize(enc(1000), 500, true);
  assert.deepEqual([a.reached, a.scale, a.quality, a.result.size], [true, 1, 50, 500]);
  const b = await Img.fitToSize(enc(10000), 500, true);
  assert.ok(b.reached && b.scale < 1 && b.result.size <= 500, JSON.stringify(b));
  const c = await Img.fitToSize(async () => ({ size: 9999 }), 100, true);
  assert.equal(c.reached, false);
  const png = await Img.fitToSize(enc(1000), 400, false);
  assert.ok(png.reached && png.quality === null && png.result.size <= 400);
});
