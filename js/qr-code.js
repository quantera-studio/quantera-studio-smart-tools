/**
 * SMART TOOLS - QR コード生成の画面の制御（タブ・フォーム・プレビュー・保存）
 *
 * 入力内容（Wi-Fi のパスワードを含む）はこのページのメモリ上でのみ扱います。
 * 保存（localStorage・Cookie）、送信、ログ出力、URL への付加は行わず、
 * 保存するファイル名も固定（qr-code.png / qr-code.svg）で、入力内容を含めません。
 */
(function () {
  'use strict';

  var Qr = window.SmartQr;
  var I18N = window.SmartI18n;
  var root = document.getElementById('tool-qr-code');
  if (!root || !Qr) return;

  var lang = document.documentElement.lang === 'en' ? 'en' : 'ja';
  function t(key) { return I18N[lang][key]; }
  function el(id) { return document.getElementById(id); }

  var box = root.querySelector('.result');
  var preview = root.querySelector('[data-qr-preview]');
  var note = root.querySelector('[data-qr-note]');
  var warn = root.querySelector('[data-qr-warn]');
  var downloads = root.querySelector('[data-qr-downloads]');
  var status = root.querySelector('[data-qr-status]');
  var secret = root.querySelector('[data-qr-secret]');
  var fg = el('qr-fg');
  var bg = el('qr-bg');
  var size = el('qr-size');
  var password = el('qr-password');
  var toggle = root.querySelector('[data-qr-toggle]');
  var security = el('qr-security');
  var current = null; // 表示中の QR コード { mode, rows }

  function options() { return { fg: fg.value, bg: bg.value, size: Number(size.value) }; }

  /* ---------- 表示 ---------- */
  function clear(message) {
    current = null;
    preview.textContent = '';
    preview.hidden = true;
    box.classList.remove('is-ok');
    note.textContent = message;
    warn.textContent = '';
    warn.hidden = true;
    downloads.hidden = true;
    secret.hidden = true;
    status.textContent = '';
  }

  function draw() {
    if (!current) return;
    var o = options();
    var svg = new DOMParser().parseFromString(Qr.svg(current.rows, o), 'image/svg+xml').documentElement;
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t('qr.preview.' + current.mode)); // 入力内容は読み上げ名に含めない
    preview.textContent = '';
    preview.appendChild(document.importNode(svg, true));
    preview.hidden = false;
    box.classList.add('is-ok');
    note.textContent = t('qr.ready');
    downloads.hidden = false;
    secret.hidden = !current.secret;
    warn.textContent = '';
    Qr.warnings(current.rows, o).forEach(function (code) {
      var p = document.createElement('p');
      p.textContent = t('qr.warn.' + code);
      warn.appendChild(p);
    });
    warn.hidden = !warn.childNodes.length;
  }

  function reveal() {
    var r = box.getBoundingClientRect();
    var header = document.querySelector('.site-header');
    var banner = el('consent-banner');
    var top = header ? header.getBoundingClientRect().bottom : 0;
    var bottom = window.innerHeight;
    if (banner && !banner.hidden && getComputedStyle(banner).position === 'fixed') bottom = banner.getBoundingClientRect().top;
    if (r.top >= top && r.bottom <= bottom) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  /* ---------- フォーム ---------- */
  function setError(id, message) {
    var input = el(id);
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    el(id + '-err').textContent = message || '';
  }

  /** アクセス解析用の通知（種類と操作だけ。入力内容は含めない） */
  function notify(mode, action) {
    document.dispatchEvent(new CustomEvent('smart:tooluse', { detail: { tool: 'qr-code', mode: mode, action: action } }));
  }

  function setupForm(mode, read) {
    var form = root.querySelector('form[data-qr="' + mode + '"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault(); // ページ遷移・送信を防ぐ
      form.querySelectorAll('[aria-invalid]').forEach(function (i) { setError(i.id, ''); });
      var content = read();
      if (!content.ok) {
        clear(t('qr.placeholder'));
        setError('qr-' + content.field, t('qr.err.' + content.error));
        el('qr-' + content.field).focus();
        return;
      }
      current = { mode: mode, secret: mode === 'wifi' && security.value !== 'nopass', rows: Qr.matrix(content.text) };
      status.textContent = '';
      draw();
      reveal();
      notify(mode);
    });
    // 内容を変えたら古い QR コードを消す（今の入力と違うコードを保存しないように）
    form.addEventListener('input', function (e) {
      if (e.target.getAttribute('aria-invalid')) setError(e.target.id, '');
      if (current && current.mode === mode) clear(t('qr.stale'));
    });
    form.addEventListener('reset', function () {
      form.querySelectorAll('[aria-invalid]').forEach(function (i) { setError(i.id, ''); });
      clear(t('qr.placeholder'));
      setTimeout(function () {
        if (mode === 'wifi') { showPassword(false); syncSecurity(); }
        form.querySelector('input, textarea').focus();
      }, 0);
    });
  }

  function showPassword(show) {
    password.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
  }
  toggle.addEventListener('click', function () { showPassword(password.type === 'password'); });

  /** 「なし」ではパスワード欄を使わない */
  function syncSecurity() {
    var open = security.value === 'nopass';
    root.querySelector('[data-qr-password]').hidden = open;
    if (open) { password.value = ''; setError('qr-password', ''); }
  }
  security.addEventListener('change', syncSecurity);

  setupForm('text', function () { return Qr.plainText(el('qr-text').value); });
  setupForm('wifi', function () {
    return Qr.wifiText({ ssid: el('qr-ssid').value, security: security.value, password: password.value, hidden: el('qr-hidden').checked });
  });
  [fg, bg, size].forEach(function (i) { i.addEventListener('input', draw); });
  root.querySelector('[data-qr-colors-reset]').addEventListener('click', function () {
    fg.value = fg.defaultValue;
    bg.value = bg.defaultValue;
    draw();
  });

  /* ---------- 保存（ブラウザ内で画像を作り、端末にダウンロードする） ---------- */
  function save(blob, ext) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'qr-code.' + ext;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    status.textContent = t('qr.saved');
    notify(current.mode, 'download_' + ext);
  }
  root.querySelector('[data-qr-save="svg"]').addEventListener('click', function () {
    if (current) save(new Blob([Qr.svg(current.rows, options())], { type: 'image/svg+xml' }), 'svg');
  });
  root.querySelector('[data-qr-save="png"]').addEventListener('click', function () {
    if (!current) return;
    var o = options();
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = o.size;
    var c = canvas.getContext('2d');
    c.fillStyle = o.bg;
    c.fillRect(0, 0, o.size, o.size);
    c.fillStyle = o.fg;
    Qr.rects(current.rows, o.size).forEach(function (r) { c.fillRect(r[0], r[1], r[2], r[3]); });
    canvas.toBlob(function (blob) {
      if (blob && current) save(blob, 'png');
      else status.textContent = t('qr.saveFailed');
    }, 'image/png');
  });

  /* ---------- タブ（矢印キー / Home / End 対応） ---------- */
  var tablist = root.querySelector('[role="tablist"]');
  var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
  function select(index, focus) {
    tabs.forEach(function (tab, i) {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      el(tab.getAttribute('aria-controls')).hidden = i !== index;
    });
    tablist.style.setProperty('--tab-index', index);
    if (focus) tabs[index].focus();
    // もう一方のタブで作った QR コードは残さない（どちらの内容か分からなくなるため）
    clear(t('qr.placeholder'));
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { if (tab.getAttribute('aria-selected') !== 'true') select(i, false); });
    tab.addEventListener('keydown', function (e) {
      var next = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      if (next !== i) select(next, true);
    });
  });

  syncSecurity();
  clear(t('qr.placeholder'));
})();
