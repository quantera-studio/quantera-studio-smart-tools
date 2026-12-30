/**
 * SMART TOOLS - アクセス解析（Google アナリティクス 4）
 *
 * - Cookie の利用に同意した場合だけ Google のタグ（gtag.js）を読み込みます。
 *   同意前・拒否時は Google への通信も Cookie の保存も一切行いません。
 * - 送信するのは「どのツールを使ったか」「表示言語」などの一般的な情報だけです。
 *   入力した文章・数値・日付・計算結果、画像やファイル名は送信しません（イベントの値はすべてこのファイル内の固定値）。
 * - 各ツールの画面は次のイベントを document に通知するだけで、GA4 のことは知りません。
 *     smart:toolview  { tool }                        … ツールを表示した
 *     smart:tooluse   { tool, mode?, action?, settle? } … 計算・操作が成功した
 *     smart:langchange { lang, previous, byUser }     … 言語を切り替えた（js/lang-links.js）
 */
(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-1TCVMQ1HCW';
  var DISABLE_KEY = 'ga-disable-' + MEASUREMENT_ID;
  var THROTTLE_MS = 1000; // 同じ操作の連続送信をまとめる間隔

  // 送信してよい値の一覧（これ以外の値は送らない）
  var TOOL_NAMES = { 'percent': 'percent', 'text-counter': 'text_counter', 'days': 'days', 'loan': 'loan', 'qr-code': 'qr_code', 'image-to-pdf': 'image_to_pdf', 'compress-image': 'compress_image' };
  var MODES = { percent: 1, discount: 1, change: 1, between: 1, until: 1, since: 1, business: 1, text: 1, wifi: 1 };
  var ACTIONS = { input: 1, copy: 1, clear: 1, download_png: 1, download_svg: 1, compress: 1, download: 1, download_zip: 1, create_pdf: 1 };
  var LANGS = { ja: 1, en: 1 };

  var lang = LANGS[document.documentElement.lang] ? document.documentElement.lang : 'ja';
  var currentTool = null; // 表示中のツール
  var sentTool = null;    // 最後に tool_view を送ったツール
  var loaded = false;     // gtag.js を読み込んだか（1ページで1回だけ）
  var active = false;     // 今送信してよいか（同意済み）
  var lastSent = {};      // tool_use の連続送信防止
  var timers = {};

  function gtag() { window.dataLayer.push(arguments); }

  function send(name, params) {
    if (!active) return;
    params.site_language = lang;
    gtag('event', name, params);
  }

  function sendToolView() {
    if (!active || !currentTool || sentTool === currentTool) return;
    sentTool = currentTool;
    send('tool_view', { tool_name: TOOL_NAMES[currentTool] });
  }

  /** 同意したとき：初回だけタグを読み込み、ページビューは config の1回だけにする */
  function start() {
    active = true;
    if (!loaded) {
      loaded = true;
      window[DISABLE_KEY] = false;
      window.dataLayer = window.dataLayer || [];
      window.gtag = gtag;
      gtag('consent', 'default', {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
      gtag('js', new Date());
      gtag('config', MEASUREMENT_ID, {
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        site_language: lang
      });
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
      document.head.appendChild(s);
    } else {
      // 同じページで「拒否 → 同意」に戻したとき（config を呼び直さないのでページビューは重複しない）
      window[DISABLE_KEY] = false;
      gtag('consent', 'update', { analytics_storage: 'granted' });
    }
    sendToolView();
  }

  /** 拒否・撤回したとき：送信を止め、GA の Cookie を削除する */
  function stop() {
    active = false;
    Object.keys(timers).forEach(function (k) { clearTimeout(timers[k]); });
    timers = {};
    if (loaded) {
      window[DISABLE_KEY] = true;
      gtag('consent', 'update', { analytics_storage: 'denied' });
      sentTool = null;
    }
    deleteCookies();
  }

  /** _ga / _ga_XXXX / _gid / _gat を、このホストと親ドメインの両方から削除 */
  function deleteCookies() {
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return /^_ga(_|$)|^_gid$|^_gat/.test(n); });
    if (!names.length) return;
    var parts = location.hostname.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) domains.push('; domain=.' + parts.slice(i).join('.'));
    names.forEach(function (n) {
      domains.forEach(function (d) {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    });
  }

  document.addEventListener('smart:toolview', function (e) {
    var tool = e.detail && e.detail.tool;
    if (!TOOL_NAMES[tool]) return;
    currentTool = tool;
    sendToolView();
  });

  document.addEventListener('smart:tooluse', function (e) {
    var d = e.detail || {};
    if (!active || !TOOL_NAMES[d.tool]) return;
    var params = { tool_name: TOOL_NAMES[d.tool] };
    if (MODES[d.mode]) params.tool_mode = d.mode;
    if (ACTIONS[d.action]) params.action = d.action;
    var key = [params.tool_name, params.tool_mode, params.action].join('|');

    if (d.settle) {
      // 入力のたびに自動計算するツールは、操作が落ち着いてから1回だけ送る
      clearTimeout(timers[key]);
      timers[key] = setTimeout(function () {
        delete timers[key];
        send('tool_use', params);
      }, THROTTLE_MS);
      return;
    }
    var now = Date.now();
    if (lastSent[key] && now - lastSent[key] < THROTTLE_MS) return;
    lastSent[key] = now;
    send('tool_use', params);
  });

  document.addEventListener('smart:langchange', function (e) {
    var d = e.detail || {};
    if (!LANGS[d.lang]) return;
    var previous = lang;
    lang = d.lang;
    if (d.byUser && previous !== lang) {
      send('language_change', { previous_language: previous });
    }
  });

  document.addEventListener('smart:consentchange', function (e) {
    if (e.detail && e.detail.analytics) start();
    else stop();
  });

  // 他のスクリプトが言語と表示中のツールを決めた後（defer の実行後）に開始する
  document.addEventListener('DOMContentLoaded', function () {
    // 旧 URL から新しいページへ移動している最中は計測しない（移動先のページで1回だけ計測する）
    if (window.SmartRedirecting) return;
    var initial = window.SmartConsent ? window.SmartConsent.get() : null;
    if (initial === 'granted') start();
    else if (initial === 'denied') deleteCookies();
  });
})();
