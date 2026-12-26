/**
 * SMART TOOLS - 画像ツールの共通の画面処理（ファイルの受け取り・確認・読み込み・保存）
 *
 * 画像はこのページのメモリ上だけで扱います。送信もブラウザへの保存もしません。
 */
(function () {
  'use strict';

  var Img = window.SmartImage;
  var I18N = window.SmartI18n;
  var lang = document.documentElement.lang === 'en' ? 'en' : 'ja';

  function t(key, vars) {
    var s = I18N[lang][key];
    Object.keys(vars || {}).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }

  function read(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(new Uint8Array(r.result)); };
      r.onerror = reject;
      r.readAsArrayBuffer(blob);
    });
  }

  /** 画像を読み込む（スマートフォンの写真の向きも反映される） */
  function decode(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { if (img.naturalWidth) resolve(img); else reject(new Error('empty')); };
      img.onerror = function () { reject(new Error('decode')); };
      img.src = url;
    });
  }

  function canvas(img, width, height, background) {
    var c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    var g = c.getContext('2d');
    if (!g) throw new Error('canvas');
    if (background) { g.fillStyle = background; g.fillRect(0, 0, width, height); }
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, width, height);
    return c;
  }

  /** 使い終わったキャンバスのメモリをすぐ空ける（iPhone / iPad の上限対策） */
  function release(c) { c.width = c.height = 0; }

  function toBlob(c, type, quality) {
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('encode')); }, type, quality);
    });
  }

  function save(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  /** ファイル 1 つを確認して読み込む。問題があれば { error: 文言 } */
  function load(file) {
    var name = file.name || 'image';
    if (file.size > Img.LIMITS.fileBytes) {
      return Promise.resolve({ error: t('img.err.tooBig', { name: name, size: Img.formatBytes(file.size), max: Img.formatBytes(Img.LIMITS.fileBytes) }) });
    }
    return read(file.slice(0, 16)).then(function (head) {
      var type = Img.sniff(head);
      if (type === 'heic') return { error: t('img.err.heic', { name: name }) };
      if (!type) return { error: t('img.err.type', { name: name }) };
      var url = URL.createObjectURL(file);
      return decode(url).then(function (img) {
        var w = img.naturalWidth, h = img.naturalHeight;
        if (w * h > Img.LIMITS.pixels) {
          URL.revokeObjectURL(url);
          return { error: t('img.err.pixels', { name: name, width: w, height: h }) };
        }
        return { item: { file: file, name: name, type: type, size: file.size, url: url, width: w, height: h } };
      }, function () {
        URL.revokeObjectURL(url);
        return { error: t('img.err.broken', { name: name }) };
      });
    }, function () { return { error: t('img.err.broken', { name: name }) }; });
  }

  /**
   * ドロップ欄とファイル選択の共通処理。
   * o: { root, getItems(), add(item), done() }。上限を超えた分や読めないファイルは理由を表示する。
   */
  function intake(o) {
    var zone = o.root.querySelector('[data-drop]');
    var input = o.root.querySelector('[data-file-input]');
    var errors = o.root.querySelector('[data-file-errors]');
    var status = o.root.querySelector('[data-status]');
    var queue = Promise.resolve();

    function showErrors(list) {
      errors.textContent = '';
      list.forEach(function (m) {
        var li = document.createElement('li');
        li.textContent = m;
        errors.appendChild(li);
      });
      errors.hidden = !list.length;
    }

    function receive(files) {
      var list = Array.prototype.slice.call(files);
      if (!list.length) return;
      queue = queue.then(function () {
        var messages = [];
        showErrors([]);
        status.textContent = t('img.loading');
        return list.reduce(function (p, file) {
          return p.then(function () {
            var items = o.getItems();
            var total = items.reduce(function (s, i) { return s + i.size; }, 0);
            if (items.length >= Img.LIMITS.files) { messages.push(t('img.err.count', { name: file.name, max: Img.LIMITS.files })); return; }
            if (total + file.size > Img.LIMITS.totalBytes) { messages.push(t('img.err.total', { name: file.name, max: Img.formatBytes(Img.LIMITS.totalBytes) })); return; }
            return load(file).then(function (r) {
              if (r.error) messages.push(r.error);
              else o.add(r.item);
            });
          });
        }, Promise.resolve()).then(function () {
          status.textContent = '';
          showErrors(messages);
          o.done();
        });
      }).catch(function () { status.textContent = ''; showErrors([t('img.err.failed')]); });
    }

    input.addEventListener('change', function () { receive(input.files); input.value = ''; });

    function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0; }
    // 欄の外に落としても、画像がブラウザで開いて作業が消えないようにする
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      zone.classList.remove('is-over');
      if (o.root.contains(e.target)) receive(e.dataTransfer.files);
    });
    o.root.addEventListener('dragover', function (e) { if (hasFiles(e)) zone.classList.add('is-over'); });
    o.root.addEventListener('dragleave', function (e) { if (!o.root.contains(e.relatedTarget)) zone.classList.remove('is-over'); });

    return { clearErrors: function () { showErrors([]); } };
  }

  window.SmartFiles = { t: t, read: read, decode: decode, canvas: canvas, release: release, toBlob: toBlob, save: save, intake: intake };
})();
