<section class="panel tool" id="tool-compress-image" data-tool-panel="compress-image" data-preset="{{preset}}" aria-labelledby="cmp-title">
  <div class="tool-head">
    <div class="tool-icon tool-icon--compress" aria-hidden="true">KB</div>
    <div>
      {{heading}}
      {{lead}}
    </div>
  </div>
  <nav class="preset-links" aria-label="目標サイズ別のページ" data-i18n-aria="cmp.presets">
{{presets}}
  </nav>
{{promises}}
  <div class="drop" data-drop>
    <p class="drop-title" data-i18n="img.drop">ここに画像をドラッグ＆ドロップ</p>
    <label class="btn btn-primary file-btn">
      <span data-i18n="img.choose">画像を選ぶ</span>
      <input type="file" class="file-input" data-file-input multiple accept="image/jpeg,image/png,image/webp">
    </label>
    <p class="hint" data-i18n="img.formats">JPG・PNG・WebP（1 枚 30 MB、合計 200 MB、50 枚まで）</p>
    <p class="hint" data-i18n="img.local">画像はお使いの端末の中だけで処理し、送信しません。</p>
  </div>
  <ul class="file-errors" role="alert" data-file-errors hidden></ul>
  <div class="cmp-settings" role="group" aria-labelledby="cmp-settings-title">
    <h2 class="form-heading" id="cmp-settings-title" data-i18n="cmp.settings">圧縮の設定</h2>
    <div class="fields">
      <div class="field">
        <label for="cmp-target" data-i18n="cmp.target">目標サイズ</label>
        <div class="input-wrap"><select id="cmp-target" class="select">
          <option value="none" selected data-i18n="cmp.target.none">指定しない（画質で調整）</option>
          <option value="100" data-i18n="cmp.target.100">100KB 以下</option>
          <option value="200" data-i18n="cmp.target.200">200KB 以下</option>
          <option value="500" data-i18n="cmp.target.500">500KB 以下</option>
          <option value="1000" data-i18n="cmp.target.1000">1MB 以下</option>
          <option value="2000" data-i18n="cmp.target.2000">2MB 以下</option>
          <option value="3000" data-i18n="cmp.target.3000">3MB 以下</option>
          <option value="custom" data-i18n="cmp.target.custom">数値を指定</option>
        </select></div>
      </div>
      <div class="field">
        <label for="cmp-format" data-i18n="cmp.format">保存する形式</label>
        <div class="input-wrap"><select id="cmp-format" class="select">
          <option value="auto" selected data-i18n="cmp.format.auto">自動（おすすめ）</option>
          <option value="image/jpeg" data-i18n="cmp.format.jpeg">JPG</option>
          <option value="image/webp" data-i18n="cmp.format.webp">WebP</option>
        </select></div>
        <p class="hint" data-i18n="cmp.format.note">「自動」では、PNG などの形式が変わることがあります。</p>
      </div>
      <div class="field" data-custom hidden>
        <label for="cmp-custom" data-i18n="cmp.custom">目標サイズ（KB）</label>
        <div class="input-wrap"><input id="cmp-custom" type="number" inputmode="numeric" min="10" max="30000" step="1" value="300" aria-describedby="cmp-custom-err"></div>
        <p class="field-error" id="cmp-custom-err" role="alert"></p>
      </div>
    </div>
    <div class="quality" data-quality>
      <label for="cmp-quality"><span data-i18n="cmp.quality">画質</span> <output data-quality-value>75</output></label>
      <input id="cmp-quality" class="range" type="range" min="30" max="95" step="1" value="75">
      <p class="hint" data-i18n="cmp.qualityHelp">左ほど軽く、右ほどきれいになります。PNG のまま保存する画像には効きません。</p>
    </div>
  </div>
  <div data-panel hidden>
    <p class="files-summary" data-summary></p>
    <ul class="cmp-list" data-list></ul>
    <div class="actions">
      <button type="button" class="btn btn-primary" data-zip data-i18n="cmp.zip">まとめて ZIP で保存</button>
      <button type="button" class="btn btn-ghost" data-clear data-i18n="img.clear">すべて削除</button>
    </div>
    <div class="compare" data-compare hidden>
      <h2 class="form-heading" data-i18n="cmp.compare">圧縮前後の見た目</h2>
      <p class="form-help" data-compare-name></p>
      <div class="compare-scroll">
        <div class="compare-frame" data-compare-frame>
          <img data-compare-after alt="">
          <img data-compare-before alt="">
          <span class="compare-line" aria-hidden="true"></span>
        </div>
      </div>
      <div class="compare-labels" aria-hidden="true"><span data-i18n="cmp.before">← 圧縮前</span><span data-i18n="cmp.after">圧縮後 →</span></div>
      <label class="compare-slider" for="cmp-position"><span data-i18n="cmp.position">境目の位置</span></label>
      <input id="cmp-position" class="range" type="range" min="0" max="100" value="50">
      <div class="option-row">
        <label class="check"><input type="checkbox" id="cmp-zoom"> <span data-i18n="cmp.zoom">元の大きさで表示（拡大して確認）</span></label>
      </div>
    </div>
  </div>
  <p class="text-status" role="status" aria-live="polite" data-status></p>
</section>
