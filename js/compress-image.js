/**
 * SMART TOOLS - 画像圧縮の画面の制御
 *
 * 画像はブラウザ内だけで圧縮します。送信・保存はしません。
 */
(function () {
  'use strict';

  var Img = window.SmartImage;
  var Calc = window.SmartCalc;
  var F = window.SmartFiles;
  var root = document.getElementById('tool-compress-image');
  if (!root || !Img || !F) return;
  var t = F.t;
  function el(id) { return document.getElementById(id); }

  var list = root.querySelector('[data-list]');
  var panel = root.querySelector('[data-panel]');
  var status = root.querySelector('[data-status]');
  var summary = root.querySelector('[data-summary]');
  var zipButton = root.querySelector('[data-zip]');
  var clearButton = root.querySelector('[data-clear]');
  var target = el('cmp-target');
  var custom = el('cmp-custom');
  var customField = root.querySelector('[data-custom]');
  var customError = el('cmp-custom-err');
  var quality = el('cmp-quality');
  var qualityValue = root.querySelector('[data-quality-value]');
  var qualityField = root.querySelector('[data-quality]');
  var format = el('cmp-format');
  var compare = root.querySelector('[data-compare]');
  var before = root.querySelector('[data-compare-before]');
  var after = root.querySelector('[data-compare-after]');
  var frame = root.querySelector('[data-compare-frame]');
  var position = el('cmp-position');
  var zoom = el('cmp-zoom');

  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  var TIMEOUT_MS = 60000; // 1 枚の圧縮をこれ以上待たない
  var items = [];
  var selected = null;
  var run = 0;          // 設定を変えたら増やし、古い圧縮の結果は使わない
  var chain = Promise.resolve();
  var timer = 0;
  var compressed = false; // 圧縮に成功して、まだ通知していない

  // アクセス解析用の通知（操作の種類だけ。画像・ファイル名・大きさは含めない）
  function notify(action, settle) {
    document.dispatchEvent(new CustomEvent('smart:tooluse', { detail: { tool: 'compress-image', action: action, settle: settle } }));
  }

  // このブラウザがキャンバスから WebP を作れるか（Safari は作れない）
  var webp = (function () {
    var c = document.createElement('canvas');
    c.width = c.height = 1;
    return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
  })();
  if (!webp) {
    var option = format.querySelector('option[value="image/webp"]');
    option.disabled = true;
    option.textContent = t('cmp.format.webpNo');
  }

  /* ---------- 設定 ---------- */
  function targetBytes() {
    if (target.value === 'none') return 0;
    if (target.value !== 'custom') return Number(target.value) * 1000;
    var parsed = Calc.parseInput(custom.value, 'kb');
    var n = parsed.ok ? Math.floor(parsed.value) : 0;
    return n >= 10 && n <= 30000 ? n * 1000 : -1;
  }

  function syncFields() {
    customField.hidden = target.value !== 'custom';
    qualityField.hidden = target.value !== 'none';
    var bad = targetBytes() < 0;
    customError.textContent = bad ? t('cmp.err.custom') : '';
    if (bad) custom.setAttribute('aria-invalid', 'true');
    else custom.removeAttribute('aria-invalid');
    qualityValue.textContent = quality.value;
  }

  function settings() {
    return { target: targetBytes(), quality: Number(quality.value), format: format.value };
  }

  /* ---------- 圧縮 ---------- */
  function hasAlpha(img, width, height) {
    var s = Img.fitPixels(width, height, 1000000);
    var c = F.canvas(img, s.width, s.height);
    var d = c.getContext('2d').getImageData(0, 0, s.width, s.height).data;
    F.release(c);
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }

  function outputType(item, img, choice) {
    if (choice !== 'auto') return choice;
    if (item.type === 'jpeg') return 'image/jpeg';
    if (webp) return 'image/webp';
    if (item.alpha === undefined) item.alpha = item.type === 'png' || item.type === 'webp' ? hasAlpha(img, item.width, item.height) : false;
    return item.alpha ? 'image/png' : 'image/jpeg';
  }

  function baseName(name) {
    var dot = name.lastIndexOf('.');
    return (dot > 0 ? name.slice(0, dot) : name).replace(/[\\/:*?"<>|]/g, '_');
  }

  function compressOne(item, o) {
    return F.decode(item.url).then(function (img) {
      var type = outputType(item, img, o.format);
      var full = Img.fitPixels(item.width, item.height, Img.LIMITS.canvasPixels);
      function encode(q, scale) {
        var w = Math.max(1, Math.round(full.width * scale)), h = Math.max(1, Math.round(full.height * scale));
        var c = F.canvas(img, w, h, type === 'image/jpeg' ? '#ffffff' : null);
        return F.toBlob(c, type, q / 100).then(function (blob) {
          F.release(c);
          return { size: blob.size, blob: blob, width: w, height: h };
        });
      }
      var work = o.target
        ? Img.fitToSize(encode, o.target, type !== 'image/png')
        : encode(o.quality, 1).then(function (r) { return { result: r, quality: type === 'image/png' ? null : o.quality, reached: true }; });
      return work.then(function (w) {
        var r = w.result;
        var sameType = type === 'image/' + item.type;
        var fits = !o.target || item.size <= o.target;
        // 小さくならないときは元のファイルを使う。「自動」は形式が変わる場合も同じ。
        // 利用者が別の形式を指定した場合は指定どおり変換し、大きくなったことを表示する
        if (item.size <= r.size && (o.format === 'auto' || (sameType && fits))) {
          return { blob: item.file, size: item.size, width: item.width, height: item.height, kept: true, larger: r.size > item.size, reached: fits, type: 'image/' + item.type };
        }
        return {
          blob: r.blob, size: r.size, width: r.width, height: r.height, quality: w.quality, larger: r.size > item.size,
          reached: w.reached, type: type, resized: r.width !== item.width || r.height !== item.height
        };
      });
    });
  }

  /** 一定時間で終わらなければ失敗にする（次の画像に進めるように） */
  function withTimeout(promise) {
    return new Promise(function (resolve, reject) {
      var id = setTimeout(function () { reject(new Error('timeout')); }, TIMEOUT_MS);
      promise.then(function (v) { clearTimeout(id); resolve(v); }, function (e) { clearTimeout(id); reject(e); });
    });
  }

  function drop(result) { if (result && result.url) URL.revokeObjectURL(result.url); }

  /** 画面の表示を更新する。表示で失敗しても圧縮は続ける */
  function refresh(item) {
    try { update(item); } catch (e) {
      try { update(item); } catch (e2) { item.note.textContent = t('cmp.err.failed'); }
    }
    try { progress(); } catch (e) { /* 次の更新で表示し直す */ }
  }

  function process(item, o, id) {
    chain = chain.then(function () {
      if (id !== run || items.indexOf(item) < 0) return;
      item.busy = true;
      refresh(item);
      return withTimeout(compressOne(item, o)).then(function (r) {
        item.busy = false;
        if (id !== run || items.indexOf(item) < 0) return;
        r.url = URL.createObjectURL(r.blob);
        r.name = r.kept ? item.name : baseName(item.name) + '-min.' + EXT[r.type];
        drop(item.result);
        item.result = r;
        item.error = false;
        compressed = true;
        refresh(item);
        if (selected === item || !selected) select(item);
      }, function (e) {
        item.busy = false;
        if (id !== run) return;
        item.error = e && e.message === 'timeout' ? 'cmp.err.timeout' : 'cmp.err.failed';
        refresh(item);
      });
    }).catch(function () {
      // 想定外のエラーでも列を止めない（止まると後の画像が「順番を待っています」のままになる）
      item.busy = false;
      if (id !== run || items.indexOf(item) < 0) return;
      if (!item.result) item.error = 'cmp.err.failed';
      refresh(item);
    });
  }

  /** 設定が変わったら全部やり直す */
  function recompress() {
    syncFields();
    run++;
    var o = settings();
    items.forEach(function (item) {
      drop(item.result);
      item.result = null;
      item.error = false;
      update(item);
    });
    showCompare();
    if (o.target < 0) { progress(); return; }
    items.forEach(function (item) { process(item, o, run); });
    progress();
  }

  function schedule() {
    syncFields();
    run++; // 進行中の結果は使わない
    clearTimeout(timer);
    timer = setTimeout(recompress, 250);
    zipButton.disabled = true;
  }

  /* ---------- 表示 ---------- */
  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function addRow(item) {
    var li = make('li', 'cmp-item');
    var img = make('img', 'cmp-thumb');
    img.src = item.url;
    img.alt = '';
    var body = make('div', 'cmp-body');
    item.sizes = make('p', 'cmp-sizes');
    item.note = make('p', 'cmp-note');
    body.append(make('p', 'thumb-name', item.name), item.sizes, item.note);
    var actions = make('div', 'cmp-actions');
    item.view = make('button', 'btn-copy', t('cmp.view'));
    item.view.type = 'button';
    item.view.setAttribute('aria-label', t('cmp.viewLabel', { name: item.name }));
    item.view.addEventListener('click', function () {
      select(item);
      compare.scrollIntoView({ block: 'nearest' });
    });
    item.download = make('button', 'btn-copy', t('cmp.download'));
    item.download.type = 'button';
    item.download.setAttribute('aria-label', t('cmp.downloadLabel', { name: item.name }));
    item.download.addEventListener('click', function () {
      if (!item.result) return;
      F.save(item.result.blob, item.result.name);
      notify('download');
    });
    var del = make('button', 'thumb-btn thumb-btn--remove', '×');
    del.type = 'button';
    del.setAttribute('aria-label', t('img.remove', { name: item.name }));
    del.addEventListener('click', function () { remove(item); });
    actions.append(item.view, item.download, del);
    li.append(img, body, actions);
    item.row = li;
    list.appendChild(li);
    update(item);
  }

  function update(item) {
    if (!item.row) return;
    var r = item.result;
    var original = Img.formatBytes(item.size);
    item.view.disabled = item.download.disabled = !r;
    item.row.classList.toggle('is-warn', !!(item.error || (r && (!r.reached || (r.larger && !r.kept)))));
    if (item.error) { item.sizes.textContent = original; item.note.textContent = t(item.error); return; }
    if (!r) { item.sizes.textContent = original; item.note.textContent = item.busy ? t('cmp.working') : t('cmp.waiting'); return; }
    var rate = Math.round((1 - r.size / item.size) * 100);
    item.sizes.textContent = original + ' → ' + Img.formatBytes(r.size) + '（' + (rate >= 0 ? '−' + rate : '+' + -rate) + '%）';
    var notes = [r.width + ' × ' + r.height, EXT[r.type].toUpperCase()];
    if (r.kept) {
      notes.push(t(r.larger ? 'cmp.keptLarger' : 'cmp.kept'));
      if (!r.reached) notes.push(t('cmp.notReached'));
      notes.push(t('cmp.keptExif'));
    } else {
      if (r.quality) notes.push(t('cmp.qualityUsed', { q: r.quality }));
      if (r.resized) notes.push(t('cmp.resized'));
      if (!r.reached) notes.push(t('cmp.notReached'));
      if (r.larger) notes.push(t('cmp.larger'));
    }
    item.note.textContent = notes.join(' / ');
  }

  function progress() {
    var done = items.filter(function (i) { return i.result; });
    var pending = items.length - done.length - items.filter(function (i) { return i.error; }).length;
    zipButton.disabled = pending > 0 || !done.length;
    // まとめて読み込んだ画像がすべて終わったら 1 回だけ（画質を動かしている間は送らない）
    if (compressed && pending === 0 && done.length) { compressed = false; notify('compress', true); }
    clearButton.disabled = !items.length;
    panel.hidden = !items.length;
    if (!items.length) { summary.textContent = ''; status.textContent = ''; return; }
    if (targetBytes() < 0) { status.textContent = ''; return; }
    status.textContent = pending > 0 ? t('cmp.progress', { n: done.length, total: items.length }) : t('cmp.done', { n: done.length });
    var before_ = 0, after_ = 0;
    done.forEach(function (i) { before_ += i.size; after_ += i.result.size; });
    summary.textContent = done.length ? t('cmp.total', { before: Img.formatBytes(before_), after: Img.formatBytes(after_) }) : '';
  }

  /* ---------- 前後の比較 ---------- */
  function select(item) {
    selected = item;
    showCompare();
  }

  function slide() {
    var p = Number(position.value);
    before.style.clipPath = before.style.webkitClipPath = 'inset(0 ' + (100 - p) + '% 0 0)';
    frame.querySelector('.compare-line').style.left = p + '%';
  }

  function showCompare() {
    var item = selected;
    var ready = !!(item && item.result && items.indexOf(item) >= 0);
    compare.hidden = !ready;
    items.forEach(function (i) { if (i.row) i.row.classList.toggle('is-selected', ready && i === item); });
    if (!ready) return;
    before.src = item.url;
    after.src = item.result.url;
    before.alt = t('cmp.beforeAlt', { name: item.name });
    after.alt = t('cmp.afterAlt', { name: item.name });
    frame.style.width = zoom.checked ? item.width + 'px' : '';
    frame.style.maxWidth = zoom.checked ? 'none' : '';
    frame.style.aspectRatio = item.width + ' / ' + item.height;
    compare.querySelector('[data-compare-name]').textContent = item.name;
    slide();
  }
  position.addEventListener('input', slide);
  zoom.addEventListener('change', showCompare);

  function remove(item) {
    var index = items.indexOf(item);
    items.splice(index, 1);
    URL.revokeObjectURL(item.url);
    drop(item.result);
    item.row.remove();
    if (selected === item) selected = items.filter(function (i) { return i.result; })[0] || null;
    showCompare();
    progress();
    status.textContent = t('img.removed', { name: item.name });
    var next = items[Math.min(index, items.length - 1)];
    (next ? next.row.querySelector('.thumb-btn') : root.querySelector('[data-file-input]')).focus();
  }

  var files = F.intake({
    root: root,
    getItems: function () { return items; },
    add: function (item) {
      items.push(item);
      addRow(item);
      panel.hidden = false;
      if (targetBytes() >= 0) process(item, settings(), run);
    },
    done: progress
  });

  clearButton.addEventListener('click', function () {
    run++;
    items.forEach(function (i) { URL.revokeObjectURL(i.url); drop(i.result); });
    items = [];
    selected = null;
    list.textContent = '';
    before.removeAttribute('src');
    after.removeAttribute('src');
    files.clearErrors();
    showCompare();
    progress();
  });

  zipButton.addEventListener('click', function () {
    var done = items.filter(function (i) { return i.result; });
    if (!done.length) return;
    zipButton.disabled = true;
    Promise.all(done.map(function (i) {
      return F.read(i.result.blob).then(function (data) { return { name: i.result.name, data: data }; });
    })).then(function (entries) {
      F.save(new Blob(Img.buildZip(entries), { type: 'application/zip' }), 'images-compressed.zip');
      status.textContent = t('cmp.zipped', { n: entries.length });
      notify('download_zip');
    }).catch(function () {
      status.textContent = t('img.err.failed');
    }).then(function () { zipButton.disabled = false; });
  });

  target.addEventListener('change', recompress);
  format.addEventListener('change', recompress);
  quality.addEventListener('input', schedule);
  custom.addEventListener('input', schedule);

  // 目標サイズ別のページは、初期値だけを変える
  var preset = root.getAttribute('data-preset');
  if (preset) target.value = preset;
  syncFields();
  progress();
})();
