/**
 * SMART TOOLS - 画面の制御（言語切替・タブ・フォーム・結果表示）
 *
 * 入力値はメモリ上でのみ扱い、localStorage / Cookie / サーバー送信は一切行いません。
 */
(function () {
  'use strict';

  var Calc = window.SmartCalc;
  var I18N = window.SmartI18n;
  var LOCALES = { ja: 'ja-JP', en: 'en-US' };

  var lang = detectLanguage();

  /* ------------------------------------------------------------------
   * 言語
   * ------------------------------------------------------------------ */

  /** URL の ?lang= → ブラウザの言語設定 の順で決定（保存はしない） */
  function detectLanguage() {
    var param = new URLSearchParams(location.search).get('lang');
    if (param && I18N[param]) return param;
    var langs = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < langs.length; i++) {
      if (/^ja\b/i.test(langs[i])) return 'ja';
      if (/^en\b/i.test(langs[i])) return 'en';
    }
    return 'ja';
  }

  function t(key) {
    var dict = I18N[lang] || I18N.ja;
    return dict[key] !== undefined ? dict[key] : I18N.ja[key] || key;
  }

  function fmt(n, opts) {
    return Calc.format(n, LOCALES[lang], opts);
  }

  function setMeta(selector, value) {
    var el = document.querySelector(selector);
    if (el) el.setAttribute('content', value);
  }

  function applyLanguage(next, updateUrl) {
    lang = I18N[next] ? next : 'ja';
    document.documentElement.lang = lang;

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    // 翻訳ファイル内の固定文言のみ（ユーザー入力は含まない）を HTML として挿入
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });

    document.title = t('meta.title');
    setMeta('meta[name="description"]', t('meta.description'));
    setMeta('meta[property="og:title"]', t('meta.title'));
    setMeta('meta[property="og:description"]', t('meta.description'));
    setMeta('meta[property="og:locale"]', lang === 'ja' ? 'ja_JP' : 'en_US');

    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang') === lang));
    });

    // プライバシーポリシーへのリンクを表示言語のページに合わせる
    document.querySelectorAll('[data-privacy-link]').forEach(function (el) {
      el.setAttribute('href', lang === 'en' ? 'privacy-en.html' : 'privacy.html');
    });

    if (updateUrl && window.history && history.replaceState) {
      var url = new URL(location.href);
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
    }

    forms.forEach(renderForm);

    // 他のツール（文字数カウント等）に言語変更を通知
    // byUser: 言語ボタンで切り替えたとき true（アクセス解析の language_change に使用）
    document.dispatchEvent(new CustomEvent('smart:langchange', { detail: { lang: lang, byUser: !!updateUrl } }));
  }

  /* ------------------------------------------------------------------
   * 各計算の定義
   *   fields : 入力欄の name
   *   run    : 数値を受け取り {ok, ...} を返す
   *   view   : 結果を表示用テキストに変換
   * ------------------------------------------------------------------ */
  var CALCS = {
    percent: {
      fields: ['value', 'rate'],
      run: function (v) {
        var r = Calc.percentOf(v.value, v.rate);
        return { ok: true, result: r.result };
      },
      view: function (v, r) {
        var main = fmt(r.result);
        var formula = lang === 'ja'
          ? fmt(v.value) + ' の ' + fmt(v.rate) + '% = ' + main
          : fmt(v.rate) + '% of ' + fmt(v.value) + ' = ' + main;
        return { main: main, formula: formula };
      }
    },
    discount: {
      fields: ['price', 'rate'],
      run: function (v) { return Calc.discount(v.price, v.rate); },
      view: function (v, r) {
        var main = fmt(r.result);
        var formula = lang === 'ja'
          ? fmt(v.price) + ' の ' + fmt(v.rate) + '% 引き = ' + main
          : fmt(v.price) + ' − ' + fmt(v.rate) + '% = ' + main;
        return { main: main, formula: formula, sub: { saved: fmt(r.saved) } };
      }
    },
    change: {
      fields: ['before', 'after'],
      run: function (v) { return Calc.changeRate(v.before, v.after); },
      view: function (v, r) {
        var main = fmt(r.result, { signed: true }) + '%';
        var label = t('change.' + r.direction);
        var formula = fmt(v.before) + ' → ' + fmt(v.after) +
          (lang === 'ja' ? '（' + label + '）' : ' (' + label + ')');
        return {
          main: main,
          formula: formula,
          tone: r.direction,
          sub: { diff: fmt(r.diff, { signed: true }) }
        };
      }
    }
  };

  /* ------------------------------------------------------------------
   * フォーム
   * ------------------------------------------------------------------ */
  var forms = [];

  function setupForm(formEl) {
    var type = formEl.getAttribute('data-calc');
    var def = CALCS[type];
    var state = {
      el: formEl,
      def: def,
      status: 'idle',   // idle | ok
      values: null,
      result: null,
      stale: false,     // 計算後に入力が変更された（結果が入力と一致しない）
      errors: {}        // { fieldName: errorCode }
    };

    // 「入力が変更されました」の注記（結果欄に 1 つ追加）
    var resultBox = formEl.querySelector('.result');
    var staleNote = document.createElement('p');
    staleNote.className = 'result-stale';
    staleNote.setAttribute('data-out', 'stale');
    staleNote.hidden = true;
    resultBox.insertBefore(staleNote, resultBox.querySelector('[data-copy]'));

    formEl.addEventListener('submit', function (e) {
      e.preventDefault(); // ページ遷移・送信を防ぐ（Enter キーでもここに来る）
      calculate(state);
    });

    formEl.addEventListener('reset', function () {
      state.status = 'idle';
      state.values = null;
      state.result = null;
      state.stale = false;
      state.errors = {};
      // reset イベント後に入力欄がクリアされるので次のタイミングで描画
      setTimeout(function () {
        renderForm(state);
        formEl.querySelector('input').focus();
      }, 0);
    });

    // 入力し直したらその欄のエラーを消す
    formEl.addEventListener('input', function (e) {
      var name = e.target.name;
      if (name && state.errors[name]) {
        delete state.errors[name];
        renderErrors(state);
      }
      // 計算済みの結果があれば「入力が変更された」状態にする
      if (state.status === 'ok' && !state.stale) {
        state.stale = true;
        renderForm(state, true);
      }
    });

    var copyBtn = formEl.querySelector('[data-copy]');
    copyBtn.addEventListener('click', function () { copyResult(state, copyBtn); });

    forms.push(state);
  }

  function calculate(state) {
    var def = state.def;
    var values = {};
    var errors = {};

    def.fields.forEach(function (name) {
      var parsed = Calc.parseNumber(state.el.elements[name].value);
      if (parsed.ok) values[name] = parsed.value;
      else errors[name] = parsed.error;
    });

    var result = null;
    if (Object.keys(errors).length === 0) {
      result = def.run(values);
      if (!result.ok) errors[result.field] = result.error;
    }

    state.errors = errors;
    if (Object.keys(errors).length > 0) {
      state.status = 'idle';
      state.values = null;
      state.result = null;
      renderForm(state);
      var first = def.fields.filter(function (n) { return errors[n]; })[0];
      state.el.elements[first].focus();
      return;
    }

    state.status = 'ok';
    state.values = values;
    state.result = result;
    state.stale = false;
    renderForm(state);
    // アクセス解析用の通知（計算の種類だけ。入力値・結果は含めない）
    document.dispatchEvent(new CustomEvent('smart:tooluse', { detail: { tool: 'percent', mode: state.el.getAttribute('data-calc') } }));
  }

  function renderErrors(state) {
    state.def.fields.forEach(function (name) {
      var input = state.el.elements[name];
      var errEl = document.getElementById(input.getAttribute('aria-describedby'));
      var code = state.errors[name];
      if (code) {
        input.setAttribute('aria-invalid', 'true');
        errEl.textContent = t('err.' + code);
      } else {
        input.removeAttribute('aria-invalid');
        errEl.textContent = '';
      }
    });
  }

  function renderForm(state, quiet) {
    var el = state.el;
    var box = el.querySelector('.result');
    var mainEl = box.querySelector('[data-out="main"]');
    var formulaEl = box.querySelector('[data-out="formula"]');
    var subEl = box.querySelector('[data-out="sub"]');
    var copyBtn = box.querySelector('[data-copy]');
    var staleEl = box.querySelector('[data-out="stale"]');

    renderErrors(state);
    box.classList.remove('is-ok', 'is-stale', 'tone-up', 'tone-down', 'tone-flat');
    staleEl.hidden = true;

    if (state.status !== 'ok') {
      mainEl.textContent = '—';
      formulaEl.textContent = t('result.placeholder');
      if (subEl) subEl.hidden = true;
      copyBtn.hidden = true;
      return;
    }

    var v = state.def.view(state.values, state.result);
    mainEl.textContent = v.main;
    formulaEl.textContent = v.formula;
    box.classList.add('is-ok');
    if (v.tone) box.classList.add('tone-' + v.tone);

    if (subEl && v.sub) {
      Object.keys(v.sub).forEach(function (k) {
        subEl.querySelector('[data-out="' + k + '"]').textContent = v.sub[k];
      });
      subEl.hidden = false;
    }

    copyBtn.hidden = false;
    copyBtn.textContent = t('btn.copy');

    if (state.stale) {
      // 古い結果をそのままコピーしないよう、コピーボタンを隠して注記を表示
      box.classList.add('is-stale');
      staleEl.textContent = t('result.stale');
      staleEl.hidden = false;
      copyBtn.hidden = true;
    }
    if (quiet) return;

    // 結果更新のアニメーション
    mainEl.classList.remove('pop');
    void mainEl.offsetWidth;
    mainEl.classList.add('pop');
  }

  function copyResult(state, btn) {
    if (state.status !== 'ok') return;
    var text = state.def.view(state.values, state.result).main;
    var done = function (ok) {
      btn.textContent = t(ok ? 'copied' : 'copyFailed');
      clearTimeout(btn._smartTimer);
      btn._smartTimer = setTimeout(function () { btn.textContent = t('btn.copy'); }, 1500);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  /* ------------------------------------------------------------------
   * タブ（WAI-ARIA Tabs パターン：矢印キー / Home / End 対応）
   * ------------------------------------------------------------------ */
  function setupTabs() {
    var tablist = document.querySelector('[role="tablist"]');
    var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));

    function select(index, focus) {
      tabs.forEach(function (tab, i) {
        var selected = i === index;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
      });
      tablist.style.setProperty('--tab-index', index);
      if (focus) tabs[index].focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(i, false); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next !== null) {
          e.preventDefault();
          select(next, true);
        }
      });
    });
  }

  /* ------------------------------------------------------------------
   * 初期化
   * ------------------------------------------------------------------ */
  document.querySelectorAll('form[data-calc]').forEach(setupForm);
  setupTabs();
  document.querySelectorAll('.lang-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyLanguage(btn.getAttribute('data-lang'), true);
    });
  });
  applyLanguage(lang, false);
})();
