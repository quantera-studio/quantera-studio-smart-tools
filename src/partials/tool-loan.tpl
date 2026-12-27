<section class="panel tool" id="tool-loan" data-tool-panel="loan" aria-labelledby="loan-title">
  <div class="tool-head">
    <div class="tool-icon" aria-hidden="true" data-i18n="loan.icon">¥</div>
    <div>
      <h1 id="loan-title" class="tool-title" data-i18n="loan.title">ローン計算機</h1>
      <p class="tool-desc" data-i18n="loan.desc">毎月の返済額・返済総額・利息総額と、返済予定表を計算します。</p>
    </div>
  </div>
{{promises}}

  <form class="calc-form" id="loan-form" novalidate autocomplete="off">
    <h2 class="form-heading" data-i18n="loan.heading">返済額を計算（元利均等返済）</h2>
    <p class="form-help" data-i18n="loan.help">毎月の返済額が一定の「元利均等返済」で計算します。</p>

    <div class="fields">
        <div class="field">
          <label for="loan-principal" data-i18n="loan.principal">借入金額</label>
          <div class="input-wrap has-unit">
            <input id="loan-principal" name="principal" type="text" inputmode="decimal" placeholder="3000000" aria-describedby="loan-principal-read loan-principal-err">
            <span class="unit" aria-hidden="true" data-i18n="loan.unitLabel">円</span>
          </div>
          <p class="hint field-read" id="loan-principal-read" data-i18n="loan.principalHint">「3000万」「1億2000万」のような入力もできます。</p>
          <p class="field-error" id="loan-principal-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="loan-rate" data-i18n="loan.rate">年利</label>
          <div class="input-wrap has-unit">
            <input id="loan-rate" name="rate" type="text" inputmode="decimal" placeholder="1.5" aria-describedby="loan-rate-err">
            <span class="unit" aria-hidden="true">%</span>
          </div>
          <p class="field-error" id="loan-rate-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="loan-years" data-i18n="loan.years">返済期間（年）</label>
          <div class="input-wrap has-unit">
            <input id="loan-years" name="years" type="text" inputmode="numeric" placeholder="5" aria-describedby="loan-years-err loan-term-hint">
            <span class="unit" aria-hidden="true" data-i18n="loan.yearsUnit">年</span>
          </div>
          <p class="field-error" id="loan-years-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="loan-months" data-i18n="loan.months">返済期間（か月）</label>
          <div class="input-wrap has-unit">
            <input id="loan-months" name="months" type="text" inputmode="numeric" placeholder="0" aria-describedby="loan-months-err loan-term-hint">
            <span class="unit" aria-hidden="true" data-i18n="loan.monthsUnit">か月</span>
          </div>
          <p class="field-error" id="loan-months-err" role="alert"></p>
        </div>
    </div>
    <p class="hint field-hint" id="loan-term-hint" data-i18n="loan.termHint">最長 50 年。1年6か月なら「1」年「6」か月、1回払いなら「1」か月と入力します。</p>

    <div class="actions">
      <button type="submit" class="btn btn-primary" data-i18n="btn.calc">計算する</button>
      <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
    </div>

    <div class="result" aria-live="polite" aria-atomic="true">
      <p class="result-label" data-i18n="loan.result">毎月の返済額</p>
      <p class="result-value" data-out="main">—</p>
      <p class="result-formula" data-out="note" data-i18n="result.placeholder">値を入力して「計算する」を押してください</p>
      <dl class="result-sub result-sub--wrap" data-out="sub" hidden>
        <div><dt data-i18n="loan.total">返済総額</dt><dd data-out="total"></dd></div>
        <div><dt data-i18n="loan.interest">利息総額</dt><dd data-out="interest"></dd></div>
      </dl>
      <p class="result-stale" data-out="stale" hidden></p>
      <p class="result-estimate" data-i18n="loan.estimate">この結果は目安です。金融機関の実際の返済額とは異なる場合があります。</p>
    </div>
  </form>

  <div class="schedule" id="loan-schedule" hidden>
    <div class="schedule-head">
      <h2 class="form-heading" id="loan-schedule-title" data-i18n="loan.schedule.title">返済予定表</h2>
      <p class="schedule-unit" data-i18n="loan.schedule.unit">単位：円</p>
    </div>
    <div class="schedule-scroll" role="region" aria-labelledby="loan-schedule-title" tabindex="0">
      <table class="schedule-table">
        <thead>
          <tr>
            <th scope="col" data-i18n="loan.schedule.no">回</th>
            <th scope="col" data-i18n="loan.schedule.payment">返済額</th>
            <th scope="col" data-i18n="loan.schedule.principal">元金</th>
            <th scope="col" data-i18n="loan.schedule.interest">利息</th>
            <th scope="col" data-i18n="loan.schedule.balance">残高</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
    <button type="button" class="btn btn-ghost schedule-more" data-loan-more aria-expanded="false" hidden></button>
  </div>

  <section class="method" aria-labelledby="loan-method-title">
    <h2 class="form-heading" id="loan-method-title" data-i18n="loan.method.title">計算方法と前提条件</h2>
    <p class="method-formula" data-i18n-html="loan.method.formula">毎月の返済額 = 借入金額 × 月利 × (1 + 月利)<sup>回数</sup> ÷ ((1 + 月利)<sup>回数</sup> − 1)</p>
    <ul class="method-list">
      <li data-i18n="loan.method.1">月利は「年利 ÷ 12」です。日割り計算はしません。年利 0% のときは「借入金額 ÷ 回数」です。</li>
      <li data-i18n="loan.method.2">毎回の利息は「前回までの残高 × 月利」、元金は「返済額 − 利息」です。</li>
      <li data-i18n="loan.method.3">毎月の返済額と利息は、1 円未満を切り捨てます。</li>
      <li data-i18n="loan.method.4">端数の差は最終回で調整し、残高がちょうど 0 円になるようにします。</li>
      <li data-i18n="loan.method.5">借入から 1 か月後に 1 回目を返済し、年利は最後まで変わらないものとします。</li>
      <li data-i18n="loan.method.6">手数料・保証料・保険料・税金、ボーナス払い、繰上返済は含みません。</li>
    </ul>
    <p class="notice" data-i18n="loan.method.note">利息の日割りや端数処理の方法は金融機関ごとに違うため、実際の返済額と異なる場合があります。契約の前に、金融機関が示す返済予定表を必ず確認してください。</p>
  </section>
</section>
