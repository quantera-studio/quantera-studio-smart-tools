/**
 * SMART TOOLS - アクセス解析（Google アナリティクス）の Cookie 同意
 *
 * - 同意・拒否が選ばれるまでは何も保存せず、アクセス解析も開始しません。
 * - 選択は localStorage に「同意したかどうか・日時」だけを保存します（入力内容は保存しません）。
 * - 保存から 365 日たった場合や、同意の内容（VERSION）を変えた場合はもう一度確認します。
 * - localStorage が使えない環境では、そのページを開いている間だけ選択を覚えます。
 * - 選択を変えると document に `smart:consentchange` を通知します（analytics.js が受け取ります）。
 */
(function () {
  'use strict';

  var KEY = 'smart_tools_consent';
  var VERSION = 1;
  var MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

  var banner = document.getElementById('consent-banner');
  var memory = null; // localStorage が使えないときの代わり
  var opener = null; // 「Cookie 設定」から開いたときのボタン（閉じたらフォーカスを戻す）

  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  /** 保存済みの選択を返す：'granted' | 'denied' | null（未選択・期限切れ・壊れたデータ） */
  function read() {
    var rec = memory;
    var ls = storage();
    if (ls) {
      try {
        var raw = ls.getItem(KEY);
        if (raw) rec = JSON.parse(raw);
      } catch (e) { /* 読めないときは未選択として扱う */ }
    }
    if (!rec || rec.v !== VERSION || typeof rec.analytics !== 'boolean' || typeof rec.ts !== 'number') return null;
    if (Date.now() - rec.ts > MAX_AGE_MS || rec.ts > Date.now() + 60000) return null;
    return rec.analytics ? 'granted' : 'denied';
  }

  function write(granted) {
    var rec = { v: VERSION, analytics: granted, ts: Date.now() };
    memory = rec;
    var ls = storage();
    if (ls) {
      try { ls.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* 保存できなくてもこのページでは有効 */ }
    }
  }

  var state = read();

  /** 画面上の「現在の設定」表示を更新 */
  function renderState() {
    var current = state || 'none';
    document.querySelectorAll('[data-consent-state]').forEach(function (el) {
      el.hidden = el.getAttribute('data-consent-state') !== current;
    });
  }

  function showBanner(fromButton) {
    if (!banner) return;
    banner.hidden = false;
    if (fromButton) {
      opener = fromButton;
      banner.focus();
    }
  }

  function hideBanner() {
    if (!banner) return;
    var hadFocus = banner.contains(document.activeElement);
    banner.hidden = true;
    if (hadFocus) {
      var target = opener && document.contains(opener) && !opener.hidden ? opener : document.getElementById('main');
      if (target) target.focus();
    }
    opener = null;
  }

  function choose(granted) {
    write(granted);
    state = granted ? 'granted' : 'denied';
    renderState();
    hideBanner();
    document.dispatchEvent(new CustomEvent('smart:consentchange', { detail: { analytics: granted } }));
  }

  document.querySelectorAll('[data-consent-accept]').forEach(function (btn) {
    btn.addEventListener('click', function () { choose(true); });
  });
  document.querySelectorAll('[data-consent-reject]').forEach(function (btn) {
    btn.addEventListener('click', function () { choose(false); });
  });
  document.querySelectorAll('[data-consent-open]').forEach(function (btn) {
    btn.hidden = false; // JavaScript が無いときは表示しない
    btn.addEventListener('click', function () { showBanner(btn); });
  });

  renderState();
  if (!state) showBanner(null);

  window.SmartConsent = {
    /** 'granted' | 'denied' | null */
    get: function () { return state; }
  };
})();
