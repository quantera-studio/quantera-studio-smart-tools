<section class="panel tool" id="tool-days" data-tool-panel="days" aria-labelledby="days-tool-title">
  <div class="tool-head">
    <div class="tool-icon tool-icon--days" aria-hidden="true">31</div>
    <div>
      <h1 id="days-tool-title" class="tool-title" data-i18n="days.title">日付計算・日数計算</h1>
      <p class="tool-desc" data-i18n="days.desc">期間の日数・残り日数・経過日数・営業日数を計算します。</p>
    </div>
  </div>
{{promises}}

  <div class="tabs tabs--4" role="tablist" aria-label="日数計算の種類" data-i18n-aria="days.tabs" data-days-tablist>
    <button type="button" class="tab" role="tab" id="days-tab-between" aria-controls="days-panel-between" aria-selected="true" data-i18n="days.tab.between">期間</button>
    <button type="button" class="tab" role="tab" id="days-tab-until" aria-controls="days-panel-until" aria-selected="false" tabindex="-1" data-i18n="days.tab.until">あと何日</button>
    <button type="button" class="tab" role="tab" id="days-tab-since" aria-controls="days-panel-since" aria-selected="false" tabindex="-1" data-i18n="days.tab.since">経過日数</button>
    <button type="button" class="tab" role="tab" id="days-tab-business" aria-controls="days-panel-business" aria-selected="false" tabindex="-1" data-i18n="days.tab.business">営業日</button>
    <span class="tab-indicator" aria-hidden="true"></span>
  </div>

  <div class="tab-panel" role="tabpanel" id="days-panel-between" aria-labelledby="days-tab-between">
    <form class="calc-form" data-days="between" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="days.between.heading">2つの日付の間の日数</h2>
      <p class="form-help" data-i18n="days.between.help">開始日と終了日を選ぶと、その間の日数を計算します。</p>

      <div class="fields">
        <div class="field">
          <div class="label-row">
            <label for="days-between-start" id="days-between-start-label" data-i18n="days.field.start">開始日</label>
            <button type="button" class="date-today-btn" data-set-today="start" aria-describedby="days-between-start-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-between-start" name="start" type="date" aria-describedby="days-between-start-err">
          </div>
          <p class="field-error" id="days-between-start-err" role="alert"></p>
        </div>
        <div class="field">
          <div class="label-row">
            <label for="days-between-end" id="days-between-end-label" data-i18n="days.field.end">終了日</label>
            <button type="button" class="date-today-btn" data-set-today="end" aria-describedby="days-between-end-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-between-end" name="end" type="date" aria-describedby="days-between-end-err">
          </div>
          <p class="field-error" id="days-between-end-err" role="alert"></p>
        </div>
      </div>

      <div class="actions actions--end">
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-out="label" data-i18n="days.result">計算結果</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="days.placeholder">日付を選ぶと自動で計算されます</p>
        <dl class="result-sub result-sub--rows" data-out="sub" hidden></dl>
        <div class="result-warn" data-out="warn" hidden></div>
        <div class="result-notes" data-out="notes" hidden></div>
        <div class="result-holidays" data-out="holidays" hidden></div>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>
  <div class="tab-panel" role="tabpanel" id="days-panel-until" aria-labelledby="days-tab-until" hidden>
    <form class="calc-form" data-days="until" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="days.until.heading">指定日まであと何日？</h2>
      <p class="form-help" data-i18n="days.until.help">目標日を選ぶと、今日から目標日までの残り日数を計算します。</p>

      <div class="fields fields--single">
        <div class="field">
          <div class="label-row">
            <label for="days-until-target" id="days-until-target-label" data-i18n="days.field.target">目標日</label>
            <button type="button" class="date-today-btn" data-set-today="target" aria-describedby="days-until-target-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-until-target" name="target" type="date" aria-describedby="days-until-target-err">
          </div>
          <p class="field-error" id="days-until-target-err" role="alert"></p>
        </div>
      </div>
      <p class="days-today"><span data-i18n="days.today">今日</span>: <time data-days-today></time></p>

      <div class="actions actions--end">
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-out="label" data-i18n="days.result">計算結果</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="days.placeholder">日付を選ぶと自動で計算されます</p>
        <dl class="result-sub result-sub--rows" data-out="sub" hidden></dl>
        <div class="result-warn" data-out="warn" hidden></div>
        <div class="result-notes" data-out="notes" hidden></div>
        <div class="result-holidays" data-out="holidays" hidden></div>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>
  <div class="tab-panel" role="tabpanel" id="days-panel-since" aria-labelledby="days-tab-since" hidden>
    <form class="calc-form" data-days="since" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="days.since.heading">指定日から何日経過した？</h2>
      <p class="form-help" data-i18n="days.since.help">基準日を選ぶと、基準日から今日までの経過日数を計算します。</p>

      <div class="fields fields--single">
        <div class="field">
          <div class="label-row">
            <label for="days-since-base" id="days-since-base-label" data-i18n="days.field.base">基準日</label>
            <button type="button" class="date-today-btn" data-set-today="base" aria-describedby="days-since-base-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-since-base" name="base" type="date" aria-describedby="days-since-base-err">
          </div>
          <p class="field-error" id="days-since-base-err" role="alert"></p>
        </div>
      </div>
      <p class="days-today"><span data-i18n="days.today">今日</span>: <time data-days-today></time></p>

      <div class="actions actions--end">
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-out="label" data-i18n="days.result">計算結果</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="days.placeholder">日付を選ぶと自動で計算されます</p>
        <dl class="result-sub result-sub--rows" data-out="sub" hidden></dl>
        <div class="result-warn" data-out="warn" hidden></div>
        <div class="result-notes" data-out="notes" hidden></div>
        <div class="result-holidays" data-out="holidays" hidden></div>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>
  <div class="tab-panel" role="tabpanel" id="days-panel-business" aria-labelledby="days-tab-business" hidden>
    <form class="calc-form" data-days="business" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="days.business.heading">営業日数</h2>
      <p class="form-help" data-i18n="days.business.help">開始日から終了日まで（両日を含む）の、土曜・日曜を除いた日数を計算します。</p>

      <div class="fields">
        <div class="field">
          <div class="label-row">
            <label for="days-business-start" id="days-business-start-label" data-i18n="days.field.start">開始日</label>
            <button type="button" class="date-today-btn" data-set-today="start" aria-describedby="days-business-start-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-business-start" name="start" type="date" aria-describedby="days-business-start-err">
          </div>
          <p class="field-error" id="days-business-start-err" role="alert"></p>
        </div>
        <div class="field">
          <div class="label-row">
            <label for="days-business-end" id="days-business-end-label" data-i18n="days.field.end">終了日</label>
            <button type="button" class="date-today-btn" data-set-today="end" aria-describedby="days-business-end-label" data-i18n="days.setToday">今日</button>
          </div>
          <div class="input-wrap">
            <input id="days-business-end" name="end" type="date" aria-describedby="days-business-end-err">
          </div>
          <p class="field-error" id="days-business-end-err" role="alert"></p>
        </div>
      </div>
      <div class="option-row">
        <label class="check">
          <input type="checkbox" name="holidays" checked aria-describedby="days-business-holiday-help">
          <span data-i18n="days.business.option">日本の祝日も除外する</span>
        </label>
        <p class="option-help" id="days-business-holiday-help">
          <span data-i18n="days.business.source">祝日データ: 内閣府公表の「国民の祝日」（振替休日・国民の休日を含む）</span>
          <span class="nowrap">（<span data-i18n="days.business.range">収録</span> <span data-holiday-range>1970–2027</span>）</span>
        </p>
      </div>

      <div class="actions actions--end">
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-out="label" data-i18n="days.result">計算結果</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="days.placeholder">日付を選ぶと自動で計算されます</p>
        <dl class="result-sub result-sub--rows" data-out="sub" hidden></dl>
        <div class="result-warn" data-out="warn" hidden></div>
        <div class="result-notes" data-out="notes" hidden></div>
        <div class="result-holidays" data-out="holidays" hidden></div>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>
</section>
