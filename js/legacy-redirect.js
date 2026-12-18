/**
 * SMART TOOLS - 旧 URL からの移動（トップページの <head> で同期的に読み込む）
 *
 * 以前は 1 ページの中でツールと言語を切り替えていたため、次の URL が共有・ブックマークされている可能性があります。
 * 該当する URL で開かれたときだけ、対応する新しいページへ移動します（履歴を増やさない location.replace）。
 *   /#percent        → /percent/        /?lang=en           → /en/
 *   /#text-counter   → /text-counter/   /?lang=en#days      → /en/days/
 *   /#days           → /days/           /#guide-days        → /days/#guide-days
 * 移動するページでは、アクセス解析を開始しません（js/analytics.js が window.SmartRedirecting を確認）。
 */
(function () {
  'use strict';

  var TOOLS = { 'percent': 'percent/', 'text-counter': 'text-counter/', 'days': 'days/' };
  var GUIDES = { 'guide-percent': 'percent/', 'guide-text': 'text-counter/', 'guide-days': 'days/' };

  var hash = location.hash.replace(/^#/, '');
  var params = new URLSearchParams(location.search);
  var langParam = params.get('lang');
  var base = /^\/en\//.test(location.pathname) ? '/en/' : '/';
  if (langParam === 'en') base = '/en/';
  else if (langParam === 'ja') base = '/';

  var path = base;
  var keepHash = hash ? '#' + hash : '';
  if (Object.prototype.hasOwnProperty.call(TOOLS, hash)) {
    path += TOOLS[hash];
    keepHash = '';
  } else if (Object.prototype.hasOwnProperty.call(GUIDES, hash)) {
    path += GUIDES[hash];
  }

  if (langParam === null && path === base) return; // 旧 URL ではない
  params.delete('lang');
  var query = params.toString();

  window.SmartRedirecting = true;
  document.documentElement.className += ' is-redirecting';
  location.replace(path + (query ? '?' + query : '') + keepHash);
})();
