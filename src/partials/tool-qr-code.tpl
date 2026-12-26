<section class="panel tool" id="tool-qr-code" data-tool-panel="qr-code" aria-labelledby="qr-title">
  <div class="tool-head">
    <div class="tool-icon tool-icon--qr" aria-hidden="true">QR</div>
    <div>
      <h1 id="qr-title" class="tool-title" data-i18n="qr.title">QRコード作成</h1>
      <p class="tool-desc" data-i18n="qr.desc">URL・テキスト・Wi-Fi 情報から QRコードを作り、PNG・SVG で保存できます。</p>
    </div>
  </div>
{{promises}}

  <div class="tabs tabs--2" role="tablist" aria-label="QRコードの内容" data-i18n-aria="qr.tabs">
    <button type="button" class="tab" role="tab" id="qr-tab-text" aria-controls="qr-panel-text" aria-selected="true" data-i18n="qr.tab.text">URL・テキスト</button>
    <button type="button" class="tab" role="tab" id="qr-tab-wifi" aria-controls="qr-panel-wifi" aria-selected="false" tabindex="-1" data-i18n="qr.tab.wifi">Wi-Fi</button>
    <span class="tab-indicator" aria-hidden="true"></span>
  </div>

  <!-- ① URL・テキスト -->
  <div class="tab-panel" role="tabpanel" id="qr-panel-text" aria-labelledby="qr-tab-text">
    <form data-qr="text" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="qr.text.heading">URL・テキストから作成</h2>
      <p class="form-help" id="qr-text-help" data-i18n="qr.text.help">読み取ると、URL はリンクとして、それ以外は文章として表示されます。</p>
      <div class="field qr-text-field">
        <label for="qr-text" data-i18n="qr.text.label">URL またはテキスト</label>
        <textarea id="qr-text" class="textarea textarea--short" rows="3" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="qr-text-err qr-text-help" placeholder="https://example.com/" data-i18n-placeholder="qr.text.placeholder"></textarea>
        <p class="field-error" id="qr-text-err" role="alert"></p>
      </div>
      <div class="actions">
        <button type="submit" class="btn btn-primary" data-i18n="qr.create">QRコードを作成</button>
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>
    </form>
  </div>

  <!-- ② Wi-Fi（入力内容は保存・送信しない。js/qr-code.js） -->
  <div class="tab-panel" role="tabpanel" id="qr-panel-wifi" aria-labelledby="qr-tab-wifi" hidden>
    <form data-qr="wifi" novalidate autocomplete="off">
      <h2 class="form-heading" data-i18n="qr.wifi.heading">Wi-Fi 情報から作成</h2>
      <p class="form-help" data-i18n="qr.wifi.help">読み取ると、パスワードを入力せずに Wi-Fi へ接続できます。</p>
      <p class="notice notice--warn" id="qr-wifi-warn" data-i18n-html="qr.wifi.warn"><strong>この QRコードには Wi-Fi のパスワードがそのまま入ります。</strong>読み取った人は誰でもパスワードを見られます。画像の公開や、知らない人への共有は避けてください。</p>
      <div class="fields">
        <div class="field">
          <label for="qr-ssid" data-i18n="qr.wifi.ssid">ネットワーク名（SSID）</label>
          <div class="input-wrap"><input id="qr-ssid" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="qr-ssid-err"></div>
          <p class="field-error" id="qr-ssid-err" role="alert"></p>
        </div>
        <div class="field">
          <label for="qr-security" data-i18n="qr.wifi.security">暗号化の種類</label>
          <div class="input-wrap"><select id="qr-security" class="select">
            <option value="WPA" selected data-i18n="qr.wifi.wpa">WPA / WPA2 / WPA3</option>
            <option value="WEP" data-i18n="qr.wifi.wep">WEP（古い方式）</option>
            <option value="nopass" data-i18n="qr.wifi.none">なし（パスワード不要）</option>
          </select></div>
        </div>
        <div class="field" data-qr-password>
          <label for="qr-password" data-i18n="qr.wifi.password">パスワード</label>
          <div class="input-wrap has-toggle">
            <input id="qr-password" type="password" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="qr-password-err qr-wifi-warn">
            <button type="button" class="input-toggle" data-qr-toggle aria-pressed="false" aria-label="パスワードを表示" data-i18n-aria="qr.wifi.showLabel" data-i18n="qr.wifi.show">表示</button>
          </div>
          <p class="field-error" id="qr-password-err" role="alert"></p>
        </div>
      </div>
      <div class="option-row">
        <label class="check"><input type="checkbox" id="qr-hidden"> <span data-i18n="qr.wifi.hidden">非公開（ステルス）のネットワーク</span></label>
      </div>
      <div class="actions">
        <button type="submit" class="btn btn-primary" data-i18n="qr.create">QRコードを作成</button>
        <button type="reset" class="btn btn-ghost" data-i18n="btn.reset">リセット</button>
      </div>
      <p class="hint" data-i18n="qr.wifi.private">入力したネットワーク名とパスワードは、このブラウザの中だけで使います。保存も送信もしません。</p>
    </form>
  </div>

  <div class="qr-design" role="group" aria-labelledby="qr-design-title">
    <h2 class="form-heading" id="qr-design-title" data-i18n="qr.design">色とサイズ</h2>
    <div class="fields fields--3">
      <div class="field">
        <label for="qr-fg" data-i18n="qr.fg">コードの色</label>
        <input class="color-input" id="qr-fg" type="color" value="#000000">
      </div>
      <div class="field">
        <label for="qr-bg" data-i18n="qr.bg">背景の色</label>
        <input class="color-input" id="qr-bg" type="color" value="#ffffff">
      </div>
      <div class="field">
        <label for="qr-size" data-i18n="qr.size">画像サイズ</label>
        <div class="input-wrap"><select id="qr-size" class="select">
          <option value="256" data-i18n="qr.size.256">小（256 × 256 px）</option>
          <option value="512" selected data-i18n="qr.size.512">中（512 × 512 px）</option>
          <option value="1024" data-i18n="qr.size.1024">大（1024 × 1024 px）</option>
        </select></div>
      </div>
    </div>
    <button type="button" class="btn-copy" data-qr-colors-reset data-i18n="qr.colorsReset">色を元に戻す</button>
  </div>

  <div class="result qr-result">
    <p class="result-label" data-i18n="qr.result">プレビュー</p>
    <div class="qr-preview" data-qr-preview hidden></div>
    <div aria-live="polite">
      <p class="result-formula" data-qr-note data-i18n="qr.placeholder">内容を入力して「QRコードを作成」を押してください</p>
      <div class="result-warn" data-qr-warn hidden></div>
      <p class="notice notice--warn" data-qr-secret hidden data-i18n="qr.secret">この画像には Wi-Fi のパスワードが含まれています。保存した画像の扱いに注意してください。</p>
    </div>
    <div class="actions qr-downloads" data-qr-downloads hidden>
      <button type="button" class="btn btn-primary" data-qr-save="png" data-i18n="qr.savePng">PNG で保存</button>
      <button type="button" class="btn btn-ghost" data-qr-save="svg" data-i18n="qr.saveSvg">SVG で保存</button>
    </div>
    <p class="text-status" role="status" aria-live="polite" data-qr-status></p>
  </div>
</section>
