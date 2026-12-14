/**
 * SMART TOOLS - 文字数カウントの画面制御
 *
 * セキュリティ / プライバシー:
 *   - 入力文章は textarea の中にだけ存在し、innerHTML には一切渡しません（XSS 対策）。
 *   - 保存（localStorage / Cookie 等）・外部送信は行いません。
 */
(function () {
  'use strict';

  var TC = window.SmartTextCount;
  var I18N = window.SmartI18n;
  var LOCALES = { ja: 'ja-JP', en: 'en-US' };

  var root = document.getElementById('tool-text-counter');
  if (!root || !TC) return;

  var input = root.querySelector('#text-input');
  var copyBtn = root.querySelector('[data-text-copy]');
  var clearBtn = root.querySelector('[data-text-clear]');
  var statusEl = root.querySelector('[data-text-status]');
  var outputs = {};
  root.querySelectorAll('[data-count]').forEach(function (el) {
    outputs[el.getAttribute('data-count')] = el;
  });

  var statusTimer = null;
  var pending = null; // 長文用の集計タイマー

  function lang() {
    var l = document.documentElement.lang;
    return I18N[l] ? l : 'ja';
  }

  function t(key) {
    return I18N[lang()][key] || I18N.ja[key] || key;
  }

  /** 集計して表示（数値は textContent で表示） */
  function update() {
    clearTimeout(pending);
    pending = null;
    var result = TC.count(input.value, lang());
    var nf = new Intl.NumberFormat(LOCALES[lang()]);
    Object.keys(outputs).forEach(function (key) {
      outputs[key].textContent = nf.format(result[key]);
    });
    var empty = input.value === '';
    copyBtn.disabled = empty;
    clearBtn.disabled = empty;
  }

  /**
   * 入力時の集計。通常の長さは即時に集計し、
   * 長文（2万文字以上）は入力が落ち着いてからまとめて集計して入力の遅延を防ぐ。
   */
  var LONG_TEXT = 20000;
  var DEBOUNCE_MS = 100;
  function scheduleUpdate() {
    clearTimeout(pending);
    if (input.value.length < LONG_TEXT) {
      update();
    } else {
      pending = setTimeout(update, DEBOUNCE_MS);
    }
  }

  function announce(key) {
    statusEl.textContent = t(key);
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { statusEl.textContent = ''; }, 2000);
  }

  function copyText() {
    var text = input.value;
    if (!text) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        function () { announce('text.copied'); },
        function () { legacyCopy(); }
      );
    } else {
      legacyCopy();
    }
  }

  /** Clipboard API が使えない環境向けの代替（テキストを選択してコピー） */
  function legacyCopy() {
    input.focus();
    input.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    announce(ok ? 'text.copied' : 'text.copyFailed');
  }

  function clearText() {
    input.value = '';
    update();
    announce('text.cleared');
    input.focus();
  }

  function applyLanguage() {
    input.placeholder = t('text.placeholder');
    statusEl.textContent = '';
    update(); // 数値の桁区切り・単語分割をその言語に合わせ直す
  }

  input.addEventListener('input', scheduleUpdate);
  copyBtn.addEventListener('click', copyText);
  clearBtn.addEventListener('click', clearText);
  document.addEventListener('smart:langchange', applyLanguage);

  applyLanguage();
})();
