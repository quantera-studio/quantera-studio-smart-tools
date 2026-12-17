/**
 * SMART TOOLS - ツールの切り替え
 *
 * URL のハッシュ（#percent / #text-counter / #days）で表示するツールを決めます。
 * ページ遷移なしで切り替わり、ブラウザの「戻る」や URL 共有にも対応します。
 * 新しいツールを追加するときは TOOLS に1行追加し、HTML に
 *   data-tool-panel / data-tool-link / data-tool-info を付けた要素を追加してください。
 */
(function () {
  'use strict';

  var I18N = window.SmartI18n;

  var TOOLS = {
    'percent': { title: 'meta.title', description: 'meta.description' },
    'text-counter': { title: 'meta.title.text', description: 'meta.description.text' },
    'days': { title: 'meta.title.days', description: 'meta.description.days' }
  };
  var DEFAULT_TOOL = 'percent';

  var links = document.querySelectorAll('[data-tool-link]');
  var panels = document.querySelectorAll('[data-tool-panel]');
  var infos = document.querySelectorAll('[data-tool-info]');

  function t(key) {
    var l = I18N[document.documentElement.lang] ? document.documentElement.lang : 'ja';
    return I18N[l][key] || I18N.ja[key] || key;
  }

  function currentTool() {
    var id = location.hash.replace(/^#/, '');
    return Object.prototype.hasOwnProperty.call(TOOLS, id) ? id : DEFAULT_TOOL;
  }

  function setMeta(selector, value) {
    var el = document.querySelector(selector);
    if (el) el.setAttribute('content', value);
  }

  /** タイトル・説明文を表示中のツールと言語に合わせる（SEO / 共有用） */
  function updateMeta() {
    var tool = TOOLS[currentTool()];
    document.title = t(tool.title);
    setMeta('meta[name="description"]', t(tool.description));
    setMeta('meta[property="og:title"]', t(tool.title));
    setMeta('meta[property="og:description"]', t(tool.description));
  }

  function show(id) {
    panels.forEach(function (el) { el.hidden = el.getAttribute('data-tool-panel') !== id; });
    infos.forEach(function (el) { el.hidden = el.getAttribute('data-tool-info') !== id; });
    links.forEach(function (el) {
      if (el.getAttribute('data-tool-link') === id) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    updateMeta();
    // アクセス解析用の通知（ツール名のみ）
    document.dispatchEvent(new CustomEvent('smart:toolview', { detail: { tool: id } }));
  }

  links.forEach(function (link) {
    link.addEventListener('click', function (e) {
      // Ctrl / ⌘ / Shift / 中クリックは「新しいタブで開く」などブラウザ標準の動作に任せる
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var id = link.getAttribute('data-tool-link');
      e.preventDefault(); // アンカーへのスクロールを防ぐ
      if (id !== currentTool()) {
        var url = new URL(location.href);
        url.hash = id;
        history.pushState(null, '', url);
      }
      show(id);
    });
  });

  window.addEventListener('popstate', function () { show(currentTool()); });
  window.addEventListener('hashchange', function () { show(currentTool()); });
  document.addEventListener('smart:langchange', updateMeta);

  show(currentTool());
})();
