/**
 * SMART TOOLS - ローン計算機の画面の制御（フォーム・結果・返済予定表）
 *
 * 計算は js/loan-calc.js、数値の読み取りは js/calc.js（割合計算と共通）。
 * 入力値と結果はメモリ上でのみ扱い、保存・送信は一切行いません。
 */
(function () {
  'use strict';

  var Loan = window.SmartLoan;
  var Calc = window.SmartCalc;
  var I18N = window.SmartI18n;
  var form = document.getElementById('loan-form');
  if (!form || !Loan || !Calc) return;

  var lang = document.documentElement.lang === 'en' ? 'en' : 'ja';
  // 日本語版は 1 円未満を切り捨て、英語版は通貨を決めずに 0.01 未満を四捨五入
  var MONEY = lang === 'ja' ? { decimals: 0, rounding: 'floor' } : { decimals: 2, rounding: 'round' };
  var FIELDS = ['principal', 'rate', 'years', 'months'];
  var KINDS = { principal: 'principal', rate: 'percent' }; // 年・か月は数値のみ
  var FIRST_ROWS = 12; // 予定表で最初に表示する回数

  var box = form.querySelector('.result');
  var schedule = document.getElementById('loan-schedule');
  var tbody = schedule.querySelector('tbody');
  var scroller = schedule.querySelector('.schedule-scroll');
  var moreBtn = schedule.querySelector('[data-loan-more]');
  var staleEl = box.querySelector('[data-out="stale"]');
  var result = null;     // 表示中の計算結果
  var expanded = false;  // 予定表を全件表示しているか

  var nf = new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-US', { minimumFractionDigits: MONEY.decimals, maximumFractionDigits: MONEY.decimals });

  function t(key, vars) {
    var s = I18N[lang][key];
    Object.keys(vars || {}).forEach(function (k) { s = s.replace('{' + k + '}', vars[k]); });
    return s;
  }
  function money(n) { return nf.format(n) + t('loan.unit'); }
  function out(name) { return box.querySelector('[data-out="' + name + '"]'); }

  function showErrors(errors) {
    FIELDS.forEach(function (name) {
      var input = form.elements[name];
      var code = errors[name];
      if (code) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      document.getElementById('loan-' + name + '-err').textContent = code ? t(code) : '';
    });
  }

  function readInput() {
    var values = {};
    var errors = {};
    FIELDS.forEach(function (name) {
      var raw = form.elements[name].value;
      // 年・か月は片方だけの入力でもよい（空欄は 0）
      if ((name === 'years' || name === 'months') && raw.trim() === '') { values[name] = 0; return; }
      var parsed = KINDS[name] ? Calc.parseInput(raw, KINDS[name]) : Calc.parseNumber(raw);
      if (parsed.ok) values[name] = parsed.value;
      else errors[name] = name === 'principal' && parsed.error === 'invalid' ? 'loan.err.principalInvalid' : 'err.' + parsed.error;
    });
    if (form.elements.years.value.trim() === '' && form.elements.months.value.trim() === '') errors.years = 'loan.err.termEmpty';
    return { values: values, errors: errors };
  }

  // 借入金額をどう読み取ったかを欄の下に表示する（「万」「億」やけたの間違いに気づけるように）
  var principal = form.elements.principal;
  var readEl = document.getElementById('loan-principal-read');
  var readNf = new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'en-US', { maximumFractionDigits: 2 });
  if (lang === 'ja') principal.setAttribute('inputmode', 'text'); // 数字キーボードでは「万」「億」を打てない
  function showRead() {
    var parsed = Calc.parseInput(principal.value, 'principal');
    readEl.textContent = parsed.ok && parsed.value > 0
      ? t('loan.principalRead', { amount: readNf.format(parsed.value) + t('loan.unit') })
      : t('loan.principalHint');
    readEl.hidden = readEl.textContent === '';
  }

  function renderRows() {
    var rows = expanded ? result.rows : result.rows.slice(0, FIRST_ROWS);
    var frag = document.createDocumentFragment();
    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      var th = document.createElement('th');
      th.scope = 'row';
      th.textContent = String(r.no);
      tr.appendChild(th);
      ['payment', 'principal', 'interest', 'balance'].forEach(function (k) {
        var td = document.createElement('td');
        td.textContent = nf.format(r[k]);
        tr.appendChild(td);
      });
      frag.appendChild(tr);
    });
    tbody.textContent = '';
    tbody.appendChild(frag);
    scroller.classList.toggle('is-expanded', expanded);
    if (!expanded) scroller.scrollTop = 0;
    moreBtn.hidden = result.n <= FIRST_ROWS;
    moreBtn.setAttribute('aria-expanded', String(expanded));
    moreBtn.textContent = expanded ? t('loan.schedule.less', { n: FIRST_ROWS }) : t('loan.schedule.all', { n: result.n });
  }

  function render() {
    var ok = !!result;
    box.classList.toggle('is-ok', ok);
    box.classList.remove('is-stale');
    staleEl.hidden = true;
    out('sub').hidden = !ok;
    schedule.hidden = !ok;
    if (!ok) {
      out('main').textContent = '—';
      out('note').textContent = t('result.placeholder');
      tbody.textContent = '';
      return;
    }
    out('main').textContent = money(result.payment);
    out('note').textContent = result.n === 1 ? t('loan.note.single')
      : result.last === result.payment ? t('loan.note.even', { n: result.n })
        : t('loan.note.last', { n: result.n, last: money(result.last) });
    out('total').textContent = money(result.total);
    out('interest').textContent = money(result.interest);
    renderRows();
  }

  /** 結果が画面の外にあるときだけ、見える位置まで最小限スクロールする（割合計算と同じ動き） */
  function reveal() {
    var r = box.getBoundingClientRect();
    var header = document.querySelector('.site-header');
    var banner = document.getElementById('consent-banner');
    var top = header ? header.getBoundingClientRect().bottom : 0;
    var bottom = window.innerHeight;
    if (banner && !banner.hidden && getComputedStyle(banner).position === 'fixed') bottom = banner.getBoundingClientRect().top;
    if (r.top >= top && r.bottom <= bottom) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault(); // ページ遷移・送信を防ぐ
    var input = readInput();
    var errors = input.errors;
    var calc = null;
    if (!Object.keys(errors).length) {
      calc = Loan.calculate(input.values, MONEY);
      if (!calc.ok) errors[calc.field] = 'loan.err.' + calc.error;
    }
    showErrors(errors);
    expanded = false;
    var first = FIELDS.filter(function (n) { return errors[n]; })[0];
    result = first ? null : calc;
    render();
    if (first) { form.elements[first].focus(); return; }
    reveal();
    // アクセス解析用の通知（ツール名だけ。金額・年利・期間は含めない）
    document.dispatchEvent(new CustomEvent('smart:tooluse', { detail: { tool: 'loan' } }));
  });

  // 入力を変えたら、その欄のエラーを消し、古い結果と予定表が今の入力の結果に見えないようにする
  form.addEventListener('input', function (e) {
    if (e.target === principal) showRead();
    if (e.target.name) {
      e.target.removeAttribute('aria-invalid');
      document.getElementById('loan-' + e.target.name + '-err').textContent = '';
    }
    if (!result) return;
    box.classList.add('is-stale');
    staleEl.textContent = t('result.stale');
    staleEl.hidden = false;
    schedule.hidden = true;
  });

  form.addEventListener('reset', function () {
    result = null;
    expanded = false;
    showErrors({});
    setTimeout(function () { showRead(); render(); principal.focus(); }, 0);
  });

  moreBtn.addEventListener('click', function () {
    expanded = !expanded;
    renderRows();
    if (!expanded) moreBtn.scrollIntoView({ block: 'nearest' });
  });

  showRead();
  render();
})();
