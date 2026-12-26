/**
 * SMART TOOLS - ツールのページの表示通知
 *
 * 各ツールは独立したページ（/percent/ /text-counter/ /days/ /loan/ /qr-code/ と英語版の /en/…）です。
 * ツール切り替えは通常のリンクなので、ここではページを開いたときに
 * 「このツールを表示した」ことをアクセス解析へ 1 回だけ通知します（smart:toolview → tool_view）。
 * トップページ（ツール一覧）では読み込まないため、tool_view は送られません。
 */
(function () {
  'use strict';

  var TOOLS = { 'percent': 1, 'text-counter': 1, 'days': 1, 'loan': 1, 'qr-code': 1 };
  // アクセス解析の tool_view を送らないツール（画像ツール。計測の仕様は変えていない）
  var UNMEASURED = { 'image-to-pdf': 1, 'compress-image': 1 };
  var main = document.querySelector('[data-tool-page]');
  var id = main && main.getAttribute('data-tool-page');
  if (!TOOLS[id] && !UNMEASURED[id]) return;

  // 表示中のツールのリンクを押しても、同じページを読み込み直さない（入力内容を消さない・ページビューを重複させない）
  document.querySelectorAll('[data-tool-link][aria-current="page"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
    });
  });

  if (!TOOLS[id]) return;

  // アクセス解析用の通知（ツール名のみ）
  document.dispatchEvent(new CustomEvent('smart:toolview', { detail: { tool: id } }));
})();
