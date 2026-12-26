<section class="panel tool" id="tool-percent" data-tool-panel="percent" aria-labelledby="tool-title">
  <div class="tool-head">
    <div class="tool-icon" aria-hidden="true">%</div>
    <div>
      <h1 id="tool-title" class="tool-title" data-i18n="tool.title">パーセント計算（割合計算）</h1>
      <p class="tool-desc" data-i18n="tool.desc">割合・割引・増減率の3つの計算ができます。</p>
    </div>
  </div>
{{promises}}

  <div class="tabs" role="tablist" aria-label="計算の種類" data-i18n-aria="tabs.label">
    <button type="button" class="tab" role="tab" id="tab-percent" aria-controls="panel-percent" aria-selected="true" data-i18n="tab.percent">割合</button>
    <button type="button" class="tab" role="tab" id="tab-discount" aria-controls="panel-discount" aria-selected="false" tabindex="-1" data-i18n="tab.discount">割引</button>
    <button type="button" class="tab" role="tab" id="tab-change" aria-controls="panel-change" aria-selected="false" tabindex="-1" data-i18n="tab.change">増減率</button>
    <span class="tab-indicator" aria-hidden="true"></span>
  </div>

  <!-- ① 割合計算 -->
  <div class="tab-panel" role="tabpanel" id="panel-percent" aria-labelledby="tab-percent">
    <form class="calc-form" data-calc="percent" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="percent.heading">割合計算</h2>
      <p class="form-help" data-i18n="percent.help">「Aの B% はいくつ？」を計算します。</p>

      <div class="fields">
        <div class="field">
          <label for="percent-value" data-i18n="percent.value">数値</label>
          <div class="input-wrap">
            <input id="percent-value" name="value" type="text" inputmode="decimal" placeholder="1000" aria-describedby="percent-value-err">
          </div>
          <p class="field-error" id="percent-value-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="percent-rate" data-i18n="percent.rate">割合</label>
          <div class="input-wrap has-unit">
            <input id="percent-rate" name="rate" type="text" inputmode="decimal" placeholder="20" aria-describedby="percent-rate-err">
            <span class="unit" aria-hidden="true">%</span>
          </div>
          <p class="field-error" id="percent-rate-err" role="alert"></p>
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="btn btn-primary" data-i18n="btn.calc">計算する</button>
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>
      <p class="hint" data-i18n="hint.enter">Enter キーでも計算できます</p>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-i18n="percent.result">計算結果</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="result.placeholder">値を入力して「計算する」を押してください</p>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>

  <!-- ② 割引計算 -->
  <div class="tab-panel" role="tabpanel" id="panel-discount" aria-labelledby="tab-discount" hidden>
    <form class="calc-form" data-calc="discount" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="discount.heading">割引計算</h2>
      <p class="form-help" data-i18n="discount.help">元の価格から割引後の価格を計算します。</p>

      <div class="fields">
        <div class="field">
          <label for="discount-price" data-i18n="discount.price">元の価格</label>
          <div class="input-wrap">
            <input id="discount-price" name="price" type="text" inputmode="decimal" placeholder="5000" aria-describedby="discount-price-err">
          </div>
          <p class="field-error" id="discount-price-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="discount-rate" data-i18n="discount.rate">割引率</label>
          <div class="input-wrap has-unit">
            <input id="discount-rate" name="rate" type="text" inputmode="decimal" placeholder="30" aria-describedby="discount-rate-err">
            <span class="unit" aria-hidden="true">%</span>
          </div>
          <p class="field-error" id="discount-rate-err" role="alert"></p>
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="btn btn-primary" data-i18n="btn.calc">計算する</button>
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>
      <p class="hint" data-i18n="hint.enter">Enter キーでも計算できます</p>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-i18n="discount.result">割引後の価格</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="result.placeholder">値を入力して「計算する」を押してください</p>
        <dl class="result-sub" data-out="sub" hidden>
          <div><dt data-i18n="discount.saved">割引額</dt><dd data-out="saved"></dd></div>
        </dl>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>

  <!-- ③ 増減率計算 -->
  <div class="tab-panel" role="tabpanel" id="panel-change" aria-labelledby="tab-change" hidden>
    <form class="calc-form" data-calc="change" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="change.heading">増減率計算</h2>
      <p class="form-help" data-i18n="change.help">変更前から変更後へ、何%増えた（減った）かを計算します。</p>

      <div class="fields">
        <div class="field">
          <label for="change-before" data-i18n="change.before">変更前</label>
          <div class="input-wrap">
            <input id="change-before" name="before" type="text" inputmode="decimal" placeholder="800" aria-describedby="change-before-err">
          </div>
          <p class="field-error" id="change-before-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="change-after" data-i18n="change.after">変更後</label>
          <div class="input-wrap">
            <input id="change-after" name="after" type="text" inputmode="decimal" placeholder="1000" aria-describedby="change-after-err">
          </div>
          <p class="field-error" id="change-after-err" role="alert"></p>
        </div>
      </div>

      <div class="actions">
        <button type="submit" class="btn btn-primary" data-i18n="btn.calc">計算する</button>
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>
      <p class="hint" data-i18n="hint.enter">Enter キーでも計算できます</p>

      <div class="result" aria-live="polite" aria-atomic="true">
        <p class="result-label" data-i18n="change.result">増減率</p>
        <p class="result-value" data-out="main">—</p>
        <p class="result-formula" data-out="formula" data-i18n="result.placeholder">値を入力して「計算する」を押してください</p>
        <dl class="result-sub" data-out="sub" hidden>
          <div><dt data-i18n="change.diff">差分</dt><dd data-out="diff"></dd></div>
        </dl>
        <button type="button" class="btn-copy" data-copy hidden data-i18n="btn.copy">結果をコピー</button>
      </div>
    </form>
  </div>
</section>
