/**
 * SMART TOOLS - 日数計算の画面制御
 *
 * - 入力が変わるたびに自動で再計算します（計算ボタン不要）。
 * - 結果は textContent / createElement のみで表示します（innerHTML は使いません）。
 * - 入力値の保存・外部送信は行いません。祝日データは同梱ファイル（js/holidays-jp.js）のみを使います。
 * - 「今日」は端末の日付（年月日のみ）を使い、日付が変わったら自動で更新します。
 */
(function () {
  'use strict';

  var DC = window.SmartDateCalc;
  var I18N = window.SmartI18n;
  var LOCALES = { ja: 'ja-JP', en: 'en-US' };

  var root = document.getElementById('tool-days');
  if (!root || !DC) return;

  var calendar = window.SmartHolidaysJP ? DC.createHolidayCalendar(window.SmartHolidaysJP) : null;
  var today = DC.todayFrom();

  /* ------------------------------------------------------------------
   * 共通ヘルパー
   * ------------------------------------------------------------------ */
  function lang() {
    var l = document.documentElement.lang;
    return I18N[l] ? l : 'ja';
  }

  function t(key, n) {
    var s = I18N[lang()][key] || I18N.ja[key] || key;
    return n === undefined ? s : s.replace('{n}', new Intl.NumberFormat(LOCALES[lang()]).format(n));
  }

  /** "{n}日" / "1 day" / "2 days" のように単位付きで表示 */
  function days(n) {
    return t(n === 1 ? 'days.unit.one' : 'days.unit.other', n);
  }

  /** 通し日番号 → 「2026年1月1日(木)」/「Thu, Jan 1, 2026」 */
  function formatDate(n) {
    var c = DC.fromDayNumber(n);
    var d = new Date(0);
    d.setUTCFullYear(c.y, c.m - 1, c.d); // UTC で扱うのでタイムゾーンの影響を受けない
    return new Intl.DateTimeFormat(LOCALES[lang()], {
      year: 'numeric', month: lang() === 'ja' ? 'long' : 'short', day: 'numeric',
      weekday: 'short', timeZone: 'UTC'
    }).format(d);
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* ------------------------------------------------------------------
   * 各計算の定義
   *   fields : 日付入力欄の name
   *   view   : 検証済みの日付から表示内容を作る
   *     { label, main, formula, rows: [[見出し, 値]], notes: [文], warn: [文], holidays?: [] }
   * ------------------------------------------------------------------ */
  var MODES = {
    between: {
      fields: ['start', 'end'],
      view: function (v) {
        var r = DC.between(v.start, v.end);
        var notes = [t('days.between.note')];
        if (r.swapped) notes.unshift(t('days.note.swapped'));
        return {
          label: t('days.between.result'),
          main: days(r.days),
          formula: formatDate(r.start) + ' → ' + formatDate(r.end),
          rows: [
            [t('days.between.inclusive'), days(r.inclusive)],
            [t('days.between.weeks'), r.weekRemainder === 0
              ? t(r.weeks === 1 ? 'days.weeks.exact.one' : 'days.weeks.exact.other', r.weeks)
              : t(r.weeks === 1 ? 'days.weeks.one' : 'days.weeks.other', r.weeks).replace('{d}', days(r.weekRemainder))]
          ],
          notes: notes
        };
      }
    },

    until: {
      fields: ['target'],
      view: function (v) {
        var r = DC.relative(today, v.target);
        var main = r.status === 'future' ? t('days.until.future', r.abs).replace('{days}', days(r.abs))
          : r.status === 'today' ? t('days.until.today')
          : t('days.until.past').replace('{days}', days(r.abs));
        return {
          label: t('days.until.result'),
          main: main,
          tone: r.status,
          formula: t('days.today') + ' ' + formatDate(today) + ' → ' + formatDate(v.target),
          rows: [],
          notes: [t('days.until.note.' + r.status)]
        };
      }
    },

    since: {
      fields: ['base'],
      view: function (v) {
        var r = DC.relative(today, v.base);
        var main, rows = [];
        if (r.status === 'past') {
          main = t('days.since.past').replace('{days}', days(r.abs));
          rows.push([t('days.since.ordinal'), t('days.since.nth', r.abs + 1)]);
        } else if (r.status === 'today') {
          main = t('days.since.today');
          rows.push([t('days.since.ordinal'), t('days.since.nth', 1)]);
        } else {
          main = t('days.since.future').replace('{days}', days(r.abs));
        }
        return {
          label: t('days.since.result'),
          main: main,
          tone: r.status === 'future' ? 'future' : 'past',
          formula: formatDate(v.base) + ' → ' + t('days.today') + ' ' + formatDate(today),
          rows: rows,
          notes: [t('days.since.note.' + r.status)]
        };
      }
    },

    business: {
      fields: ['start', 'end'],
      view: function (v, form) {
        var useHolidays = form.elements.holidays.checked && !!calendar;
        var r = DC.businessDays(v.start, v.end, useHolidays ? calendar : null);
        var notes = [t('days.business.note')];
        var warn = [];
        if (r.swapped) notes.unshift(t('days.note.swapped'));

        if (!form.elements.holidays.checked) {
          warn.push(t('days.business.noHolidays'));
        } else if (!calendar) {
          warn.push(t('days.business.noData'));
        } else if (r.uncovered) {
          [r.uncovered.before, r.uncovered.after].forEach(function (p) {
            if (p) warn.push(t('days.business.uncovered').replace('{from}', formatDate(p.from)).replace('{to}', formatDate(p.to)));
          });
        }

        var rows = [
          [t('days.business.total'), days(r.totalDays)],
          [t('days.business.weekend'), days(r.weekendDays)]
        ];
        if (useHolidays) rows.push([t('days.business.holidays'), days(r.holidays.length)]);

        return {
          label: t('days.business.result'),
          main: t(r.businessDays === 1 ? 'days.business.one' : 'days.business.other', r.businessDays),
          formula: formatDate(r.start) + ' → ' + formatDate(r.end),
          rows: rows,
          notes: notes,
          warn: warn,
          holidays: useHolidays ? r.holidays : null
        };
      }
    }
  };

  /* ------------------------------------------------------------------
   * フォーム
   * ------------------------------------------------------------------ */
  var states = [];

  function setupForm(form) {
    var mode = MODES[form.getAttribute('data-days')];
    var state = { form: form, mode: mode, touched: {}, view: null };

    form.addEventListener('submit', function (e) {
      e.preventDefault(); // Enter キーでページ遷移しない。未入力も含めてエラーを表示
      mode.fields.forEach(function (n) { state.touched[n] = true; });
      renderByUser(state, true);
    });

    // 入力・変更のたびに自動計算
    form.addEventListener('input', function () { renderByUser(state); });
    form.addEventListener('change', function (e) {
      if (e.target.name) state.touched[e.target.name] = true;
      renderByUser(state);
    });
    form.addEventListener('focusout', function (e) {
      if (e.target.type === 'date' && e.target.value) state.touched[e.target.name] = true;
    });

    form.addEventListener('reset', function () {
      state.touched = {};
      setTimeout(function () {
        render(state);
        form.querySelector('input[type="date"]').focus();
      }, 0);
    });

    // 「今日」ボタン
    form.querySelectorAll('[data-set-today]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = form.elements[btn.getAttribute('data-set-today')];
        input.value = DC.toISO(today);
        state.touched[input.name] = true;
        renderByUser(state);
      });
    });

    var copyBtn = form.querySelector('[data-copy]');
    copyBtn.addEventListener('click', function () { copyResult(state, copyBtn); });

    states.push(state);
    render(state);
  }

  /** 1 つの入力欄を検証 */
  function readField(input) {
    if (input.validity && input.validity.badInput) return { ok: false, error: 'invalid' };
    return DC.parseISODate(input.value);
  }

  /**
   * 利用者の操作による再計算。計算できたらアクセス解析用に通知する（計算の種類だけ。日付・結果は含めない）。
   * 入力のたびに計算されるので、analytics.js 側で操作が落ち着いてから1回だけ送る（settle）。
   */
  function renderByUser(state, focusError) {
    render(state, focusError);
    if (state.view) {
      document.dispatchEvent(new CustomEvent('smart:tooluse', {
        detail: { tool: 'days', mode: state.form.getAttribute('data-days'), settle: true }
      }));
    }
  }

  function render(state, focusError) {
    var form = state.form;
    var values = {};
    var allOk = true;
    var firstError = null;

    state.mode.fields.forEach(function (name) {
      var input = form.elements[name];
      var errEl = document.getElementById(input.getAttribute('aria-describedby').split(' ')[0]);
      var r = readField(input);
      // 未入力は「触った後」だけエラー表示。不正な日付・範囲外はすぐに表示
      var showError = !r.ok && (r.error !== 'empty' || state.touched[name]);
      if (r.ok) values[name] = r.value;
      else allOk = false;
      if (showError) {
        input.setAttribute('aria-invalid', 'true');
        errEl.textContent = t('days.err.' + r.error);
        if (!firstError) firstError = input;
      } else {
        input.removeAttribute('aria-invalid');
        errEl.textContent = '';
      }
    });

    state.view = allOk ? state.mode.view(values, form) : null;
    renderResult(state);
    if (focusError && firstError) firstError.focus();
  }

  function renderResult(state) {
    var box = state.form.querySelector('.result');
    var v = state.view;
    var out = function (k) { return box.querySelector('[data-out="' + k + '"]'); };
    var copyBtn = box.querySelector('[data-copy]');

    box.classList.remove('is-ok', 'tone-past', 'tone-future', 'tone-today');
    ['sub', 'notes', 'warn', 'holidays'].forEach(function (k) {
      out(k).textContent = '';
      out(k).hidden = true;
    });

    if (!v) {
      out('label').textContent = t('days.result');
      out('main').textContent = '—';
      out('formula').textContent = t('days.placeholder');
      copyBtn.hidden = true;
      return;
    }

    box.classList.add('is-ok');
    if (v.tone) box.classList.add('tone-' + v.tone);
    out('label').textContent = v.label;
    out('main').textContent = v.main;
    out('formula').textContent = v.formula;

    if (v.rows.length) {
      v.rows.forEach(function (row) {
        var div = el('div');
        div.appendChild(el('dt', '', row[0]));
        div.appendChild(el('dd', '', row[1]));
        out('sub').appendChild(div);
      });
      out('sub').hidden = false;
    }
    if (v.warn && v.warn.length) {
      v.warn.forEach(function (w) { out('warn').appendChild(el('p', '', w)); });
      out('warn').hidden = false;
    }
    v.notes.forEach(function (n) { out('notes').appendChild(el('p', '', n)); });
    out('notes').hidden = false;

    if (v.holidays && v.holidays.length) {
      var details = el('details');
      details.appendChild(el('summary', '', t('days.business.list', v.holidays.length)));
      var ul = el('ul');
      var LIMIT = 100;
      v.holidays.slice(0, LIMIT).forEach(function (h) {
        ul.appendChild(el('li', '', formatDate(h.day) + '  ' + h.name[lang() === 'ja' ? 0 : 1]));
      });
      if (v.holidays.length > LIMIT) ul.appendChild(el('li', 'more', t('days.business.more', v.holidays.length - LIMIT)));
      details.appendChild(ul);
      out('holidays').appendChild(details);
      out('holidays').hidden = false;
    }

    copyBtn.hidden = false;
    copyBtn.textContent = t('btn.copy');

    var main = out('main');
    main.classList.remove('pop');
    void main.offsetWidth;
    main.classList.add('pop');
  }

  /** コピー用のテキスト（見出し: 結果 / 日付 / 補足） */
  function copyText(v) {
    var lines = [v.label + ': ' + v.main, v.formula];
    v.rows.forEach(function (r) { lines.push(r[0] + ': ' + r[1]); });
    (v.warn || []).forEach(function (w) { lines.push(w); });
    return lines.join('\n');
  }

  function copyResult(state, btn) {
    if (!state.view) return;
    var done = function (ok) {
      btn.textContent = t(ok ? 'copied' : 'days.copyFailed');
      setTimeout(function () { btn.textContent = t('btn.copy'); }, 1500);
    };
    var text = copyText(state.view);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  /* ------------------------------------------------------------------
   * サブタブ（WAI-ARIA Tabs パターン。このツール内だけで完結）
   * ------------------------------------------------------------------ */
  function setupTabs() {
    var tablist = root.querySelector('[data-days-tablist]');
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
   * 今日の表示と日付の変わり目
   * ------------------------------------------------------------------ */
  function renderToday() {
    root.querySelectorAll('[data-days-today]').forEach(function (e) {
      e.textContent = formatDate(today);
      e.setAttribute('datetime', DC.toISO(today));
    });
  }

  function refreshToday() {
    var now = DC.todayFrom();
    if (now !== today) {
      today = now;
      renderToday();
      states.forEach(function (s) { render(s); });
    }
  }

  function applyLanguage() {
    renderToday();
    states.forEach(function (s) { render(s); });
  }

  /* ------------------------------------------------------------------
   * 初期化
   * ------------------------------------------------------------------ */
  root.querySelectorAll('input[type="date"]').forEach(function (input) {
    input.min = DC.MIN_ISO;
    input.max = DC.MAX_ISO;
  });
  if (calendar) {
    root.querySelectorAll('[data-holiday-range]').forEach(function (e) {
      e.textContent = DC.toISO(calendar.from).slice(0, 4) + '–' + DC.toISO(calendar.to).slice(0, 4);
    });
  }
  setupTabs();
  root.querySelectorAll('form[data-days]').forEach(setupForm);
  renderToday();

  document.addEventListener('smart:langchange', applyLanguage);
  document.addEventListener('visibilitychange', refreshToday);
  window.addEventListener('focus', refreshToday);
  setInterval(refreshToday, 60 * 1000);
})();
