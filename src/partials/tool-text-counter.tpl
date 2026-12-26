<section class="panel tool" id="tool-text-counter" data-tool-panel="text-counter" aria-labelledby="text-tool-title">
  <div class="tool-head">
    <div class="tool-icon tool-icon--text" aria-hidden="true">Aa</div>
    <div>
      <h1 id="text-tool-title" class="tool-title" data-i18n="text.title">文字数カウント</h1>
      <p class="tool-desc" data-i18n="text.desc">文章を入力・貼り付けると、文字数や単語数をリアルタイムで数えます。</p>
    </div>
  </div>
{{promises}}

  <dl class="stats">
    <div class="stat stat--primary">
      <dt data-i18n-html="text.chars">文字数<span class="stat-note">（空白・改行を含む）</span></dt>
      <dd data-count="chars">0</dd>
    </div>
    <div class="stat">
      <dt data-i18n-html="text.charsNoSpace">文字数<span class="stat-note">（空白・改行を除く）</span></dt>
      <dd data-count="charsNoSpace">0</dd>
    </div>
    <div class="stat">
      <dt data-i18n="text.words">単語数</dt>
      <dd data-count="words">0</dd>
    </div>
    <div class="stat">
      <dt data-i18n="text.newlines">改行数</dt>
      <dd data-count="newlines">0</dd>
    </div>
  </dl>

  <div class="field text-field">
    <label for="text-input" data-i18n="text.label">テキスト</label>
    <textarea id="text-input" class="textarea" rows="10" spellcheck="false" autocomplete="off" aria-describedby="text-input-hint" placeholder="ここに文章を入力または貼り付けてください" data-i18n-placeholder="text.placeholder"></textarea>
    <p id="text-input-hint" class="hint" data-i18n="text.hint">入力した文章はこのブラウザ内だけで集計され、保存・送信されません。</p>
  </div>

  <div class="actions">
    <button type="button" class="btn btn-primary" data-text-copy disabled data-i18n="text.copy">テキストをコピー</button>
    <button type="button" class="btn btn-ghost" data-text-clear disabled data-i18n="text.clear">全消去</button>
  </div>
  <p class="text-status" role="status" aria-live="polite" data-text-status></p>
</section>
