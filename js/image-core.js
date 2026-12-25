/**
 * SMART TOOLS - 画像ツールの共通ロジック（画面に依存しない関数。テスト対象）
 *
 * 画像の形式判定・JPEG の情報と撮影情報の除去・PDF の組み立て・ZIP の組み立て・目標サイズへの調整。
 * 通信や保存は一切行いません。
 */
(function (root) {
  'use strict';

  var LIMITS = {
    fileBytes: 30 * 1000 * 1000,    // 1 枚の上限
    totalBytes: 200 * 1000 * 1000,  // 合計の上限
    files: 50,                      // 枚数の上限
    pixels: 100 * 1000 * 1000,      // 読み込める画素数の上限
    canvasPixels: 16000000          // 描き直すときの上限（iPhone / iPad の上限に合わせる）
  };

  /** 先頭のバイトから形式を判定する（拡張子は信用しない） */
  function sniff(b) {
    function at(i, s) {
      for (var k = 0; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) return false;
      return true;
    }
    if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpeg';
    if (b[0] === 0x89 && at(1, 'PNG')) return 'png';
    if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp';
    if (at(4, 'ftyp') && (at(8, 'hei') || at(8, 'mif1') || at(8, 'msf1') || at(8, 'hev'))) return 'heic';
    return '';
  }

  /** 1KB = 1,000 バイト */
  function formatBytes(n) {
    if (n < 1000) return n + ' B';
    if (n < 1000000) return (n < 10000 ? (n / 1000).toFixed(1) : String(Math.round(n / 1000))) + ' KB';
    return (n / 1000000).toFixed(1) + ' MB';
  }

  /** 面積が上限を超えないように縮小した大きさ */
  function fitPixels(w, h, max) {
    if (w * h <= max) return { width: w, height: h };
    var s = Math.sqrt(max / (w * h));
    return { width: Math.max(1, Math.floor(w * s)), height: Math.max(1, Math.floor(h * s)) };
  }

  /* ---------- JPEG ---------- */

  /** マーカーを順に読み、大きさ・色の数・向き（EXIF）を返す。読めなければ null */
  function jpegInfo(b) {
    var i = 2, orientation = 1;
    while (i + 4 <= b.length) {
      if (b[i] !== 0xFF) return null;
      var m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      var len = (b[i + 2] << 8) | b[i + 3];
      if (m === 0xE1) orientation = exifOrientation(b, i + 4, i + 2 + len) || orientation;
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return {
          precision: b[i + 4],
          height: (b[i + 5] << 8) | b[i + 6],
          width: (b[i + 7] << 8) | b[i + 8],
          components: b[i + 9],
          progressive: m === 0xC2,
          baselineOrProgressive: m <= 0xC2,
          orientation: orientation
        };
      }
      i += 2 + len;
    }
    return null;
  }

  function exifOrientation(b, start, end) {
    if (!(b[start] === 0x45 && b[start + 1] === 0x78 && b[start + 2] === 0x69 && b[start + 3] === 0x66)) return 0;
    var t = start + 6;
    var le = b[t] === 0x49;
    function u16(o) { return le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]; }
    function u32(o) { return le ? u16(o) + u16(o + 2) * 65536 : u16(o) * 65536 + u16(o + 2); }
    var dir = t + u32(t + 4);
    if (dir + 2 > end) return 0;
    var n = u16(dir);
    for (var k = 0; k < n; k++) {
      var e = dir + 2 + k * 12;
      if (e + 12 > end) break;
      if (u16(e) === 0x0112) { var v = u16(e + 8); return v >= 1 && v <= 8 ? v : 0; }
    }
    return 0;
  }

  /** 撮影日時・位置情報などを含む部分（EXIF・XMP・IPTC・コメント）を取り除く。画像データは変えない */
  function stripJpegMetadata(b) {
    var keep = [b.subarray(0, 2)];
    var i = 2;
    while (i + 4 <= b.length && b[i] === 0xFF) {
      var m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xDA) break;
      var next = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
      if (m !== 0xE1 && m !== 0xED && m !== 0xFE) keep.push(b.subarray(i, next));
      i = next;
    }
    keep.push(b.subarray(i, jpegEnd(b, i)));
    return concat(keep);
  }

  /** 画像の終わり（EOI）の位置。後ろに付け足されたデータ（撮影情報を持つ別の画像など）は含めない */
  function jpegEnd(b, i) {
    while (i + 1 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      var m = b[i + 1];
      if (m === 0xD9) return i + 2;
      if (m === 0xFF) i++;
      else if (m === 0x00 || (m >= 0xD0 && m <= 0xD8) || m === 0x01) i += 2;
      else i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return b.length;
  }

  function concat(list) {
    var n = 0, i;
    for (i = 0; i < list.length; i++) n += list[i].length;
    var out = new Uint8Array(n), p = 0;
    for (i = 0; i < list.length; i++) { out.set(list[i], p); p += list[i].length; }
    return out;
  }

  function ascii(s) {
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
    return u;
  }

  /* ---------- PDF ---------- */

  var PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] };
  var MARGINS = { none: 0, small: 18, normal: 36, large: 72 }; // 単位はポイント（72 = 1 インチ）
  var MAX_PAGE = 14400;

  /**
   * 1 ページ分の用紙の大きさと画像の位置。
   * o: { size: 'a4' | 'letter' | 'fit', orientation: 'auto' | 'portrait' | 'landscape', margin: MARGINS のキー }
   * w, h は画像の表示上の大きさ（ピクセル）。
   */
  function layout(w, h, o) {
    var m = MARGINS[o.margin] || 0;
    var pw, ph, iw, ih;
    if (o.size === 'fit') {
      var s = Math.min(1, (MAX_PAGE - 2 * m) / (Math.max(w, h) * 0.75)) * 0.75; // 96dpi として換算
      iw = w * s; ih = h * s;
      pw = iw + 2 * m; ph = ih + 2 * m;
    } else {
      var size = PAGE_SIZES[o.size] || PAGE_SIZES.a4;
      var landscape = o.orientation === 'landscape' || (o.orientation === 'auto' && w > h);
      pw = landscape ? size[1] : size[0];
      ph = landscape ? size[0] : size[1];
      var k = Math.min((pw - 2 * m) / w, (ph - 2 * m) / h);
      iw = w * k; ih = h * k;
    }
    return { pageWidth: pw, pageHeight: ph, x: (pw - iw) / 2, y: (ph - ih) / 2, width: iw, height: ih };
  }

  /** 画像を向き（EXIF 1〜8）どおりに (x, y, w, h) へ置くための変換行列 */
  function matrix(o, x, y, w, h) {
    return {
      1: [w, 0, 0, h, x, y], 2: [-w, 0, 0, h, x + w, y], 3: [-w, 0, 0, -h, x + w, y + h], 4: [w, 0, 0, -h, x, y + h],
      5: [0, -h, -w, 0, x + w, y + h], 6: [0, -h, w, 0, x, y + h], 7: [0, h, w, 0, x, y], 8: [0, h, -w, 0, x + w, y]
    }[o || 1];
  }

  function num(n) { return String(Math.round(n * 1000) / 1000); }

  /**
   * pages: [{ layout, image: { width, height, data: Uint8Array, filter: 'DCTDecode' | 'FlateDecode', gray, predictor }, orientation }]
   * 戻り値は Blob に渡せる配列（大きな画像データを複製しない）。
   */
  function buildPdf(pages) {
    var parts = [], offsets = [], length = 0;
    function push(x) { var u = typeof x === 'string' ? ascii(x) : x; parts.push(u); length += u.length; }
    function obj(id, head, stream) {
      offsets[id] = length;
      push(id + ' 0 obj\n' + head);
      if (stream) { push('\nstream\n'); push(stream); push('\nendstream'); }
      push('\nendobj\n');
    }
    push('%PDF-1.7\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    var kids = pages.map(function (p, i) { return (3 + i * 3) + ' 0 R'; });
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids.join(' ') + '] >>');
    pages.forEach(function (p, i) {
      var id = 3 + i * 3, l = p.layout, img = p.image;
      var content = ascii('q ' + matrix(p.orientation, l.x, l.y, l.width, l.height).map(num).join(' ') + ' cm /Im0 Do Q');
      obj(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(l.pageWidth) + ' ' + num(l.pageHeight) + ']' +
        ' /Resources << /XObject << /Im0 ' + (id + 2) + ' 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>');
      obj(id + 1, '<< /Length ' + content.length + ' >>', content);
      obj(id + 2, '<< /Type /XObject /Subtype /Image /Width ' + img.width + ' /Height ' + img.height +
        ' /ColorSpace /' + (img.gray ? 'DeviceGray' : 'DeviceRGB') + ' /BitsPerComponent 8 /Filter /' + img.filter +
        (img.predictor ? ' /DecodeParms << /Predictor 12 /Colors 3 /Columns ' + img.width + ' >>' : '') +
        ' /Length ' + img.data.length + ' >>', img.data);
    });
    var xref = length, count = 3 + pages.length * 3;
    push('xref\n0 ' + count + '\n0000000000 65535 f \n');
    for (var id = 1; id < count; id++) push(('000000000' + offsets[id]).slice(-10) + ' 00000 n \n');
    push('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return parts;
  }

  /* ---------- ZIP（圧縮済みの画像なので、無圧縮でまとめる） ---------- */

  var crcTable = null;
  function crc32(b) {
    var n, k, c;
    if (!crcTable) {
      crcTable = [];
      for (n = 0; n < 256; n++) {
        c = n;
        for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    c = 0xFFFFFFFF;
    for (n = 0; n < b.length; n++) c = crcTable[(c ^ b[n]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  /** 同じ名前があるときは photo (2).jpg のようにする */
  function uniqueNames(names) {
    var used = {};
    return names.map(function (name) {
      var dot = name.lastIndexOf('.');
      var base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
      var out = name, n = 1;
      while (used[out.toLowerCase()]) out = base + ' (' + (++n) + ')' + ext;
      used[out.toLowerCase()] = true;
      return out;
    });
  }

  function record(fields) {
    var bytes = [];
    fields.forEach(function (f) {
      var v = f[0];
      for (var i = 0; i < f[1]; i++) { bytes.push(v % 256); v = Math.floor(v / 256); }
    });
    return new Uint8Array(bytes);
  }

  /** files: [{ name, data: Uint8Array }] */
  function buildZip(files, date) {
    var d = date || new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var parts = [], central = [], offset = 0;
    var names = uniqueNames(files.map(function (f) { return f.name; }));
    var enc = new TextEncoder();
    files.forEach(function (f, i) {
      var name = enc.encode(names[i]), crc = crc32(f.data), size = f.data.length;
      var common = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [crc, 4], [size, 4], [size, 4], [name.length, 2], [0, 2]];
      var local = record([[0x04034b50, 4]].concat(common));
      parts.push(local, name, f.data);
      central.push(record([[0x02014b50, 4], [20, 2]].concat(common, [[0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]])), name);
      offset += local.length + name.length + size;
    });
    var size = 0;
    central.forEach(function (c) { size += c.length; });
    var end = record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]]);
    return parts.concat(central, [end]);
  }

  /* ---------- 目標サイズへの調整 ---------- */

  var MIN_QUALITY = 30;

  /**
   * 目標のバイト数以下になる、できるだけ高い画質を探す。画質を下げても届かなければ縦横を縮める。
   * encode(quality 1〜100, scale 0〜1) は { size } を持つ結果を返す Promise。
   * adjustable=false（PNG）は画質を変えられないので、縦横だけを縮める。
   */
  function fitToSize(encode, target, adjustable) {
    function search(scale) {
      if (!adjustable) return encode(100, scale).then(function (r) { return { fits: r.size <= target, result: r, quality: null }; });
      return encode(MIN_QUALITY, scale).then(function (low) {
        if (low.size > target) return { fits: false, result: low, quality: MIN_QUALITY };
        var lo = MIN_QUALITY, hi = 95, best = low;
        function step() {
          if (lo >= hi) return { fits: true, result: best, quality: lo };
          var mid = Math.ceil((lo + hi) / 2);
          return encode(mid, scale).then(function (r) {
            if (r.size <= target) { lo = mid; best = r; } else hi = mid - 1;
            return step();
          });
        }
        return step();
      });
    }
    function attempt(scale, tries) {
      return search(scale).then(function (s) {
        if (s.fits || tries >= 12 || scale <= 0.02) return { result: s.result, quality: s.quality, scale: scale, reached: s.fits };
        var factor = Math.min(0.9, Math.sqrt(target / s.result.size) * 0.95);
        return attempt(scale * Math.max(0.2, factor), tries + 1);
      });
    }
    return attempt(1, 0);
  }

  var api = {
    LIMITS: LIMITS, PAGE_SIZES: PAGE_SIZES, MARGINS: MARGINS, sniff: sniff, formatBytes: formatBytes, fitPixels: fitPixels,
    jpegInfo: jpegInfo, stripJpegMetadata: stripJpegMetadata, layout: layout, matrix: matrix, buildPdf: buildPdf,
    crc32: crc32, uniqueNames: uniqueNames, buildZip: buildZip, fitToSize: fitToSize, concat: concat, MIN_QUALITY: MIN_QUALITY
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SmartImage = api;
})(typeof self !== 'undefined' ? self : this);
