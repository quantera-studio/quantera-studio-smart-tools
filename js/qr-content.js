/**
 * SMART TOOLS - QR コードの内容と画像のロジック（DOM に依存しない純粋関数）
 *
 * ブラウザでは window.SmartQr として、Node.js では require() で利用できます。
 * QR コードの生成には js/vendor/qrcode-generator.js（MIT ライセンス）を使います。
 * 入力内容（URL・文章・Wi-Fi のパスワード）は引数で受け取るだけで、保存・送信・ログ出力はしません。
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/qrcode-generator.js'));
  else root.SmartQr = factory(root.qrcode);
})(typeof self !== 'undefined' ? self : this, function (qrcode) {
  'use strict';

  var MAX_BYTES = 2331;       // 誤り訂正レベル M で QR コードに入る最大のバイト数（バージョン 40）
  var QUIET = 4;              // まわりの余白（規格で必要な 4 モジュール）
  var SIZES = [256, 512, 1024];
  var MIN_MODULE_PX = 3;      // 1 マスがこれより小さいと読み取りにくい
  var MIN_CONTRAST = 4.5;     // 前景色と背景色のコントラスト比の目安

  function byteLength(text) { return new TextEncoder().encode(text).length; }

  /** Wi-Fi の QR コードの書式で特別な意味を持つ文字（\ ; , : "）の前に \ を付ける */
  function escapeWifi(s) { return s.replace(/[\\;,:"]/g, '\\$&'); }

  /**
   * Wi-Fi 接続用の文字列を作る（iPhone・Android の標準カメラが対応する形式）。
   * @param {{ssid: string, security: 'WPA'|'WEP'|'nopass', password: string, hidden: boolean}} wifi
   * @returns {{ok: true, text: string} | {ok: false, field: string, error: string}}
   */
  function wifiText(wifi) {
    if (wifi.ssid === '') return { ok: false, field: 'ssid', error: 'ssidEmpty' };
    if (byteLength(wifi.ssid) > 32) return { ok: false, field: 'ssid', error: 'ssidLong' };
    var open = wifi.security === 'nopass';
    if (!open && wifi.password === '') return { ok: false, field: 'password', error: 'passwordEmpty' };
    // WPA のパスワードは 8〜63 文字、または 16 進数 64 桁
    if (wifi.security === 'WPA' && !/^[0-9a-fA-F]{64}$/.test(wifi.password) &&
        (wifi.password.length < 8 || wifi.password.length > 63)) return { ok: false, field: 'password', error: 'passwordLength' };
    return {
      ok: true,
      text: 'WIFI:T:' + wifi.security + ';S:' + escapeWifi(wifi.ssid) + ';' +
        (open ? '' : 'P:' + escapeWifi(wifi.password) + ';') + (wifi.hidden ? 'H:true;' : '') + ';'
    };
  }

  /** @returns {{ok: true, text: string} | {ok: false, field: string, error: string}} */
  function plainText(text) {
    if (text.trim() === '') return { ok: false, field: 'text', error: 'textEmpty' };
    if (byteLength(text) > MAX_BYTES) return { ok: false, field: 'text', error: 'textLong' };
    return { ok: true, text: text };
  }

  /** 文字列 → マスの配列（true = 前景色）。文字コードは UTF-8、誤り訂正レベルは M、大きさは自動 */
  function matrix(text) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    var qr = qrcode(0, 'M');
    qr.addData(text, 'Byte');
    qr.make();
    var n = qr.getModuleCount();
    var rows = [];
    for (var y = 0; y < n; y++) {
      rows.push([]);
      for (var x = 0; x < n; x++) rows[y].push(qr.isDark(y, x));
    }
    return rows;
  }

  /**
   * 画像の寸法。1 マスを整数ピクセルにして（ぼやけ防止）、余りは余白に均等に回す。
   * @returns {{size: number, module: number, offset: number}}
   */
  function layout(count, size) {
    var module = Math.floor(size / (count + QUIET * 2));
    return { size: size, module: module, offset: Math.floor((size - count * module) / 2) };
  }

  /** 横に続くマスをまとめた長方形 [x, y, 幅, 高さ] の一覧（PNG と SVG で同じものを使う） */
  function rects(rows, size) {
    var l = layout(rows.length, size);
    var out = [];
    rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        var start = x;
        while (x + 1 < row.length && row[x + 1]) x++;
        out.push([l.offset + start * l.module, l.offset + y * l.module, (x - start + 1) * l.module, l.module]);
      }
    });
    return out;
  }

  var isColor = function (c) { return /^#[0-9a-fA-F]{6}$/.test(c); };

  /** SVG の文字列。入力内容は画像の模様以外（title・コメントなど）には入れない */
  function svg(rows, opts) {
    if (!isColor(opts.fg) || !isColor(opts.bg)) throw new Error('invalid color');
    var s = opts.size;
    var d = rects(rows, s).map(function (r) { return 'M' + r[0] + ' ' + r[1] + 'h' + r[2] + 'v' + r[3] + 'h-' + r[2] + 'z'; }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges">' +
      '<rect width="' + s + '" height="' + s + '" fill="' + opts.bg + '"/><path fill="' + opts.fg + '" d="' + d + '"/></svg>';
  }

  /** 相対輝度（WCAG） */
  function luminance(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  /**
   * 読み取りにくくなる条件の一覧（画面で注意を表示する）。
   *   'inverted' 前景色が背景色より明るい / 'contrast' 色の差が小さい / 'dense' マスが細かすぎる
   */
  function warnings(rows, opts) {
    var fg = luminance(opts.fg);
    var bg = luminance(opts.bg);
    var out = [];
    if (fg > bg) out.push('inverted');
    if ((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) < MIN_CONTRAST) out.push('contrast');
    if (layout(rows.length, opts.size).module < MIN_MODULE_PX) out.push('dense');
    return out;
  }

  return {
    MAX_BYTES: MAX_BYTES, SIZES: SIZES, QUIET: QUIET,
    wifiText: wifiText, plainText: plainText, matrix: matrix, layout: layout, rects: rects, svg: svg, warnings: warnings
  };
});
