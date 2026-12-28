<section class="panel guide-section" id="guide-days" aria-labelledby="guide-days-title">
  <h2 class="guide-title" id="guide-days-title" data-i18n="guide.days.0">日数計算（日付計算）の使い方と計算例</h2>
  <p class="guide-lead" data-i18n="guide.days.1">「2つの日付の間は何日？」「締め切りまであと何日？」「記念日から何日目？」「土日祝を除くと何営業日？」を、日付を選ぶだけで計算できます。</p>
  <h3 class="guide-heading" data-i18n="guide.days.2">使い方</h3>
  <ol class="guide-steps">
    <li data-i18n="guide.days.3.0">上のタブで「期間」「あと何日」「経過日数」「営業日」から、計算したい種類を選びます。</li>
    <li data-i18n="guide.days.3.1">カレンダーから日付を選ぶか、直接入力します。「今日」ボタンを押すと今日の日付が入ります。</li>
    <li data-i18n="guide.days.3.2">日付を選ぶと、自動で計算されます（計算ボタンを押す必要はありません）。</li>
    <li data-i18n="guide.days.3.3">「営業日」では、「日本の祝日も除外する」のオン・オフを切り替えられます。</li>
  </ol>
  <h3 class="guide-heading" data-i18n="guide.days.4">計算例</h3>
  <dl class="guide-examples">
    <div class="guide-example">
      <dt data-i18n="guide.days.5.0.q">2026年1月1日〜2026年1月31日</dt>
      <dd data-i18n-html="guide.days.5.0.a">日数の差 <strong>30日</strong>／開始日・終了日を両方含むと <strong>31日</strong></dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.1.q">2026年4月1日〜2027年3月31日（1年度）</dt>
      <dd data-i18n-html="guide.days.5.1.a">日数の差 <strong>364日</strong>／両方含むと <strong>365日</strong></dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.2.q">2028年2月1日〜2028年3月1日（うるう年）</dt>
      <dd data-i18n-html="guide.days.5.2.a">日数の差 <strong>29日</strong>（2月29日がある年なので、2026年の同じ期間の 28日より 1日多くなります）</dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.3.q">今日が12月1日、目標日が12月25日</dt>
      <dd data-i18n-html="guide.days.5.3.a"><strong>あと24日</strong>（今日は数えません）</dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.4.q">基準日が4月1日、今日が4月10日</dt>
      <dd data-i18n-html="guide.days.5.4.a"><strong>9日経過</strong>（基準日を1日目とすると、今日は10日目）</dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.5.q">2026年5月1日〜2026年5月31日の営業日（祝日も除外）</dt>
      <dd data-i18n-html="guide.days.5.5.a"><strong>18営業日</strong>（31日から土日の 10日と、平日の祝日 3日〔5月4日・5日・6日〕を除く）</dd>
    </div>
    <div class="guide-example">
      <dt data-i18n="guide.days.5.6.q">2026年12月28日〜2027年1月8日の営業日（祝日も除外）</dt>
      <dd data-i18n-html="guide.days.5.6.a"><strong>9営業日</strong>（祝日は元日だけ。12月29日〜31日は平日として数えます）</dd>
    </div>
  </dl>
  <h3 class="guide-heading" data-i18n="guide.days.8">2027年の営業日数（月別）</h3>
  <p class="alt-note" data-i18n="guide.days.9">土曜・日曜と、内閣府が公表している祝日（振替休日・国民の休日を含む）を除いた日数です。年末年始やお盆などの会社の休みは引いていません。</p>
{{businessDayTable}}
  <h3 class="guide-heading" data-i18n="guide.days.6">よくある質問</h3>
  <dl class="faq">
    <div class="faq-item">
      <dt data-i18n="guide.days.7.0.q">開始日や今日は日数に含まれますか？</dt>
      <dd data-i18n="guide.days.7.0.a">計算の種類によって異なります。「期間」は、終了日から開始日を引いた「日数の差」（1月1日→1月2日は 1日）と、両方の日を含めた日数の両方を表示します。「あと何日」「経過日数」は今日を含めずに数えます（明日が目標日なら「あと1日」）。「営業日」は、開始日と終了日の両方を含めて数えます。</dd>
    </div>
    <div class="faq-item">
      <dt data-i18n="guide.days.7.1.q">うるう年は計算に反映されますか？</dt>
      <dd data-i18n="guide.days.7.1.a">反映されます。4年に1度の2月29日に加えて、100で割り切れる年は平年、400で割り切れる年はうるう年という規則（2100年は平年、2000年はうるう年）にも従って計算します。入力できる日付は 1000年1月1日〜9999年12月31日です。</dd>
    </div>
    <div class="faq-item">
      <dt data-i18n="guide.days.7.2.q">営業日の計算で、祝日や振替休日は除外されますか？</dt>
      <dd data-i18n="guide.days.7.2.a">「日本の祝日も除外する」をオンにすると（初期設定はオン）、内閣府が公表している国民の祝日を、振替休日と国民の休日も含めて除外します。土日と重なった祝日は二重に数えません。オフにすると、土曜・日曜だけを除外します。</dd>
    </div>
    <div class="faq-item">
      <dt data-i18n="guide.days.7.3.q">2028年以降の祝日にも対応していますか？</dt>
      <dd data-i18n="guide.days.7.3.a">現在収録している祝日データは 1970年〜2027年です。春分の日と秋分の日は前年の2月に正式に決まるため、まだ公表されていない年は収録していません。収録範囲外の期間が含まれる場合は画面に注意を表示し、その期間は土曜・日曜だけを除外して計算します。</dd>
    </div>
    <div class="faq-item">
      <dt data-i18n="guide.days.7.4.q">年末年始の休みや会社の休日も除外できますか？</dt>
      <dd data-i18n="guide.days.7.4.a">できません。除外するのは土曜・日曜と国民の祝日だけです。12月29日〜31日や1月2日・3日のように法律上の祝日ではない休業日は営業日として数えるため、会社の休日に合わせたい場合は、その日数を結果から差し引いてください。</dd>
    </div>
    <div class="faq-item">
      <dt data-i18n="guide.days.7.5.q">時差や夏時間で計算がずれることはありますか？</dt>
      <dd data-i18n="guide.days.7.5.a">ありません。時刻を使わず年月日だけで計算するため、どの地域で使っても結果は同じです。なお「あと何日」「経過日数」の「今日」は、お使いの端末の日付です。</dd>
    </div>
  </dl>
</section>
