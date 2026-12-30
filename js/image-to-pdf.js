/**
 * SMART TOOLS - 画像→PDF 変換の画面の制御
 *
 * 画像はブラウザ内だけで PDF にまとめます。送信・保存はしません。
 */
(function () {
  'use strict';

  var Img = window.SmartImage;
  var F = window.SmartFiles;
  var root = document.getElementById('tool-image-to-pdf');
  if (!root || !Img || !F) return;
  var t = F.t;
  function el(id) { return document.getElementById(id); }

  var list = root.querySelector('[data-list]');
  var panel = root.querySelector('[data-panel]');
  var create = root.querySelector('[data-create]');
  var clearButton = root.querySelector('[data-clear]');
  var status = root.querySelector('[data-status]');
  var summary = root.querySelector('[data-summary]');
  var size = el('pdf-size');
  var orientation = el('pdf-orientation');
  var margin = el('pdf-margin');
  var items = [];
  var busy = false;
  var dragged = null;

  function button(label, aria, cls, handler) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    b.addEventListener('click', handler);
    return b;
  }

  function move(from, to) {
    if (to < 0 || to >= items.length || from === to) return;
    var item = items.splice(from, 1)[0];
    items.splice(to, 0, item);
    render();
    status.textContent = t('pdf.moved', { name: item.name, n: to + 1 });
  }

  function remove(index) {
    var item = items.splice(index, 1)[0];
    URL.revokeObjectURL(item.url);
    render();
    status.textContent = t('img.removed', { name: item.name });
    var next = list.querySelectorAll('[data-remove]')[Math.min(index, items.length - 1)];
    (next || root.querySelector('[data-file-input]')).focus();
  }

  function card(item, index) {
    var li = document.createElement('li');
    li.className = 'thumb';
    li.draggable = true;
    var img = document.createElement('img');
    img.src = item.url;
    img.alt = '';
    img.draggable = false;
    var page = document.createElement('span');
    page.className = 'thumb-page';
    page.textContent = String(index + 1);
    var name = document.createElement('p');
    name.className = 'thumb-name';
    name.textContent = item.name;
    var meta = document.createElement('p');
    meta.className = 'thumb-meta';
    meta.textContent = item.width + ' × ' + item.height + ' / ' + Img.formatBytes(item.size);
    var actions = document.createElement('div');
    actions.className = 'thumb-actions';
    var prev = button('←', t('pdf.movePrev', { name: item.name }), 'thumb-btn', function () { move(index, index - 1); focusMove(index - 1, 0); });
    var next = button('→', t('pdf.moveNext', { name: item.name }), 'thumb-btn', function () { move(index, index + 1); focusMove(index + 1, 1); });
    prev.disabled = index === 0;
    next.disabled = index === items.length - 1;
    var del = button('×', t('img.remove', { name: item.name }), 'thumb-btn thumb-btn--remove', function () { remove(index); });
    del.setAttribute('data-remove', '');
    actions.append(prev, next, del);
    li.append(img, page, name, meta, actions);
    li.addEventListener('dragstart', function (e) {
      dragged = index;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(index));
    });
    li.addEventListener('dragend', function () { dragged = null; });
    li.addEventListener('dragover', function (e) { if (dragged !== null) { e.preventDefault(); li.classList.add('is-over'); } });
    li.addEventListener('dragleave', function () { li.classList.remove('is-over'); });
    li.addEventListener('drop', function (e) {
      if (dragged === null) return;
      e.preventDefault();
      li.classList.remove('is-over');
      move(dragged, index);
      dragged = null;
    });
    return li;
  }

  /** 並べ替えた後も、同じ画像の矢印ボタンにフォーカスを残す */
  function focusMove(index, which) {
    var li = list.children[index];
    if (!li) return;
    var buttons = li.querySelectorAll('.thumb-btn');
    var b = buttons[which].disabled ? buttons[1 - which] : buttons[which];
    b.focus();
  }

  function render() {
    list.textContent = '';
    items.forEach(function (item, i) { list.appendChild(card(item, i)); });
    panel.hidden = !items.length;
    summary.textContent = items.length ? t('pdf.summary', { n: items.length, size: Img.formatBytes(items.reduce(function (s, i) { return s + i.size; }, 0)) }) : '';
    create.disabled = clearButton.disabled = busy || !items.length;
  }

  var files = F.intake({ root: root, getItems: function () { return items; }, add: function (item) { items.push(item); render(); }, done: render });

  clearButton.addEventListener('click', function () {
    items.forEach(function (i) { URL.revokeObjectURL(i.url); });
    items = [];
    files.clearErrors();
    status.textContent = '';
    render();
  });

  size.addEventListener('change', function () { orientation.disabled = size.value === 'fit'; });
  orientation.disabled = size.value === 'fit';

  /* ---------- PDF の作成 ---------- */

  /** PNG は画質を落とさずに入れる（行ごとの差分をとってから圧縮） */
  function deflate(rgba, width, height) {
    if (typeof CompressionStream !== 'function') return null;
    var row = width * 3;
    var out = new Uint8Array((row + 1) * height);
    var prev = new Uint8Array(row), cur = new Uint8Array(row);
    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        cur[x * 3] = rgba[(y * width + x) * 4];
        cur[x * 3 + 1] = rgba[(y * width + x) * 4 + 1];
        cur[x * 3 + 2] = rgba[(y * width + x) * 4 + 2];
      }
      var at = y * (row + 1);
      out[at] = 2; // Up
      for (var k = 0; k < row; k++) out[at + 1 + k] = (cur[k] - prev[k]) & 255;
      prev.set(cur);
    }
    var stream = new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Response(stream).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  function redraw(item) {
    return F.decode(item.url).then(function (img) {
      var s = Img.fitPixels(item.width, item.height, Img.LIMITS.canvasPixels);
      var c = F.canvas(img, s.width, s.height, '#ffffff'); // 透明な部分は白
      var lossless = item.type === 'png' && typeof CompressionStream === 'function';
      var done = function (data) {
        F.release(c);
        return { image: { width: s.width, height: s.height, data: data, filter: lossless ? 'FlateDecode' : 'DCTDecode', predictor: lossless }, orientation: 1 };
      };
      if (lossless) return deflate(c.getContext('2d').getImageData(0, 0, s.width, s.height).data, s.width, s.height).then(done);
      return F.toBlob(c, 'image/jpeg', 0.92).then(F.read).then(done);
    });
  }

  /** JPEG はそのまま入れる（画質が変わらない）。撮影情報（位置情報など）は取り除く */
  function prepare(item) {
    if (item.type !== 'jpeg') return redraw(item);
    return F.read(item.file).then(function (bytes) {
      var info = Img.jpegInfo(bytes);
      if (!info || info.precision !== 8 || !info.baselineOrProgressive || (info.components !== 3 && info.components !== 1) || !info.width || !info.height) return redraw(item);
      return {
        image: { width: info.width, height: info.height, data: Img.stripJpegMetadata(bytes), filter: 'DCTDecode', gray: info.components === 1 },
        orientation: info.orientation
      };
    });
  }

  create.addEventListener('click', function () {
    if (busy || !items.length) return;
    busy = true;
    render();
    root.setAttribute('aria-busy', 'true');
    var options = { size: size.value, orientation: orientation.value, margin: margin.value };
    var snapshot = items.slice();
    var pages = [];
    snapshot.reduce(function (p, item, i) {
      return p.then(function () {
        status.textContent = t('pdf.creating', { n: i + 1, total: snapshot.length });
        return prepare(item).then(function (r) {
          r.layout = Img.layout(item.width, item.height, options);
          pages.push(r);
        }, function () { throw new Error(item.name); });
      });
    }, Promise.resolve()).then(function () {
      var blob = new Blob(Img.buildPdf(pages), { type: 'application/pdf' });
      F.save(blob, 'images.pdf');
      status.textContent = t('pdf.done', { n: pages.length, size: Img.formatBytes(blob.size) });
      // アクセス解析用の通知（操作の種類だけ。画像・ファイル名・枚数は含めない）
      document.dispatchEvent(new CustomEvent('smart:tooluse', { detail: { tool: 'image-to-pdf', action: 'create_pdf' } }));
    }).catch(function (e) {
      status.textContent = t('pdf.err', { name: e && e.message ? e.message : '' });
    }).then(function () {
      busy = false;
      root.removeAttribute('aria-busy');
      create.disabled = clearButton.disabled = !items.length;
    });
  });

  render();
})();
