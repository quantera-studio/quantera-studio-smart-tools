<section class="panel tool" id="tool-image-to-pdf" data-tool-panel="image-to-pdf" aria-labelledby="pdf-title">
  <div class="tool-head">
    <div class="tool-icon tool-icon--pdf" aria-hidden="true">PDF</div>
    <div>
      <h1 id="pdf-title" class="tool-title" data-i18n="pdf.title">画像→PDF 変換</h1>
      <p class="tool-desc" data-i18n="pdf.desc">JPG・PNG・WebP の画像を並べ替えて、1 つの PDF にまとめます。</p>
    </div>
  </div>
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
  <div data-panel hidden>
    <h2 class="form-heading" data-i18n="pdf.order">ページの順番</h2>
    <p class="form-help" data-i18n="pdf.orderHelp">矢印のボタンか、ドラッグで並べ替えます。</p>
    <p class="files-summary" data-summary></p>
    <ul class="thumbs" data-list></ul>
    <div class="fields fields--3">
      <div class="field">
        <label for="pdf-size" data-i18n="pdf.size">用紙サイズ</label>
        <div class="input-wrap"><select id="pdf-size" class="select">
          <option value="a4" selected data-i18n="pdf.size.a4">A4</option>
          <option value="letter" data-i18n="pdf.size.letter">レター</option>
          <option value="fit" data-i18n="pdf.size.fit">画像に合わせる</option>
        </select></div>
      </div>
      <div class="field">
        <label for="pdf-orientation" data-i18n="pdf.orientation">向き</label>
        <div class="input-wrap"><select id="pdf-orientation" class="select">
          <option value="portrait" selected data-i18n="pdf.portrait">縦</option>
          <option value="landscape" data-i18n="pdf.landscape">横</option>
          <option value="auto" data-i18n="pdf.auto">画像ごとに自動</option>
        </select></div>
      </div>
      <div class="field">
        <label for="pdf-margin" data-i18n="pdf.margin">余白</label>
        <div class="input-wrap"><select id="pdf-margin" class="select">
          <option value="none" data-i18n="pdf.margin.none">なし</option>
          <option value="small" selected data-i18n="pdf.margin.small">小（約 6mm）</option>
          <option value="normal" data-i18n="pdf.margin.normal">中（約 13mm）</option>
          <option value="large" data-i18n="pdf.margin.large">大（約 25mm）</option>
        </select></div>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" data-create data-i18n="pdf.create">PDF を作成して保存</button>
      <button type="button" class="btn btn-ghost" data-clear data-i18n="img.clear">すべて削除</button>
    </div>
  </div>
  <p class="text-status" role="status" aria-live="polite" data-status></p>
</section>
