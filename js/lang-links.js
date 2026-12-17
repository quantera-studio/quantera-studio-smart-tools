/**
 * SMART TOOLS - 言語の切り替えリンク
 *
 * 日本語（/…）と英語（/en/…）は別のページです。ヘッダーの「日本語 / EN」は相手の言語の同じページへの通常のリンクで、
 * JavaScript が無効でもそのまま移動できます。
 * ここでは、リンクで移動する直前にアクセス解析へ「言語を切り替えた」ことを通知するだけです
 * （smart:langchange の byUser: true → js/analytics.js が language_change を送信。同意していない場合は何も送りません）。
 */
(function () {
  'use strict';

  var pageLang = document.documentElement.lang;

  document.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('.lang-switch a') : null;
    if (!link) return;
    // Ctrl / ⌘ / Shift / 中クリック（新しいタブで開くなど）はこのページの言語が変わらないので通知しない
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    // 表示中の言語のリンクは、同じページを読み込み直さない
    if (link.getAttribute('aria-current') === 'page') { e.preventDefault(); return; }
    if (!link.hasAttribute('data-lang-link')) return;
    var next = link.getAttribute('data-lang-link');
    if (next === pageLang) return;
    document.dispatchEvent(new CustomEvent('smart:langchange', {
      detail: { lang: next, previous: pageLang, byUser: true }
    }));
  });

  // 「戻る」でこのページがキャッシュから復元されたときは、解析上の言語をこのページの言語に戻す
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    document.dispatchEvent(new CustomEvent('smart:langchange', {
      detail: { lang: pageLang, byUser: false }
    }));
  });
})();
