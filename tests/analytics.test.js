/**
 * アクセス解析（GA4）と Cookie 同意の静的チェック
 *   - すべてのページで CSP が同じで、外部は Google アナリティクスの宛先だけ
 *   - consent.js / analytics.js が他のスクリプトより先に読み込まれる
 *   - 測定 ID・インラインスクリプトなし・問い合わせ先を勝手に作っていない
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SITE_PAGES = ['index.html', 'percent/index.html', 'text-counter/index.html', 'days/index.html', 'loan/index.html', 'qr-code/index.html',
  'en/index.html', 'en/percent/index.html', 'en/text-counter/index.html', 'en/days/index.html', 'en/loan/index.html', 'en/qr-code/index.html']
  .concat(...['', 'en/'].map((l) => ['image-to-pdf', 'compress-image', 'compress-image-100kb', 'compress-image-200kb', 'compress-image-500kb',
    'compress-image-1mb', 'compress-image-2mb', 'compress-image-3mb'].map((t) => l + t + '/index.html')))
  .concat('alternatives/ilovepdf/index.html', 'alternatives/tinypng/index.html');
const isImagePage = (p) => /(^|\/)(image-to-pdf|compress-image(-\d+[km]b)?|alternatives\/[a-z]+)\//.test(p);
const PAGES = SITE_PAGES.concat(['privacy.html', 'privacy-en.html']);
const deferred = (html) => [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map((m) => m[1].replace(/^\//, ''));
const csp = (html) => (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];

test('CSP は全ページ同じ（画像ツールは img-src に blob: だけを追加）で、外部は Google アナリティクスだけ', () => {
  const list = PAGES.filter((p) => !isImagePage(p)).map((p) => csp(read(p)));
  list.forEach((c) => assert.strictEqual(c, list[0]));
  const images = PAGES.filter(isImagePage);
  assert.strictEqual(images.length, 18);
  images.forEach((p) => assert.strictEqual(csp(read(p)), list[0].replace("img-src 'self'", "img-src 'self' blob:"), p));
  const d = Object.fromEntries(list[0].split(';').map((x) => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.deepStrictEqual(d['default-src'], ["'none'"]);
  assert.deepStrictEqual(d['script-src'], ["'self'", 'https://www.googletagmanager.com']);
  assert.deepStrictEqual(d['connect-src'], ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com']);
  assert.deepStrictEqual(d['img-src'], ["'self'", 'https://*.google-analytics.com', 'https://*.googletagmanager.com']);
  assert.deepStrictEqual(d['style-src'], ["'self'"]);
  assert.deepStrictEqual(d['form-action'], ["'none'"]);
  assert.ok(!list[0].includes('unsafe-inline') && !list[0].includes('unsafe-eval'));
});

test('HTML に Google のタグを直接書かず、consent.js → analytics.js を最初に読み込む', () => {
  PAGES.forEach((p) => {
    const html = read(p);
    assert.ok(!/googletagmanager\.com\/gtag/.test(html), p + ': gtag.js は同意後に JS から読み込む');
    const srcs = deferred(html);
    assert.deepStrictEqual(srcs.slice(0, 2), ['js/consent.js', 'js/analytics.js'], p);
    // defer なしのスクリプトは、トップページの旧 URL の移動（js/legacy-redirect.js）だけ
    const sync = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
    assert.deepStrictEqual(sync, /^(en\/)?index\.html$/.test(p) ? ['/js/legacy-redirect.js'] : [], p);
    // インラインスクリプトは構造化データ（JSON-LD）のみ
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1]);
    inline.forEach((attrs) => assert.match(attrs, /type="application\/ld\+json"/, p));
    assert.match(html, /id="consent-banner"[^>]*hidden/, p + ': バナーは JS で表示する');
    assert.match(html, /data-consent-accept/, p);
    assert.match(html, /data-consent-reject/, p);
    assert.match(html, /data-consent-open hidden/, p);
  });
});

test('測定 ID と、送信する値が固定の一覧であること', () => {
  const js = read('js/analytics.js');
  assert.match(js, /var MEASUREMENT_ID = 'G-1TCVMQ1HCW';/);
  assert.ok(!/\.value\b/.test(js), 'analytics.js は入力欄の値を読まない');
  assert.ok(!/innerText|textContent|innerHTML/.test(js), 'analytics.js は画面の文字を読まない');
  // gtag('config') は 1 か所だけ（ページビューの重複防止）
  assert.strictEqual((js.match(/gtag\('config'/g) || []).length, 1);
  assert.match(js, /allow_google_signals: false/);
  assert.match(js, /ad_storage: 'denied'/);
});

test('ページごとの読み込み：ツールのページは tools-nav.js（tool_view を 1 回通知）を読み込み、トップページは読み込まない', () => {
  const expected = {
    hub: ['js/consent.js', 'js/analytics.js', 'js/lang-links.js'],
    percent: ['js/consent.js', 'js/analytics.js', 'js/calc.js', 'js/i18n.js', 'js/app.js', 'js/lang-links.js', 'js/tools-nav.js'],
    'text-counter': ['js/consent.js', 'js/analytics.js', 'js/i18n.js', 'js/text-count.js', 'js/text-counter.js', 'js/lang-links.js', 'js/tools-nav.js'],
    days: ['js/consent.js', 'js/analytics.js', 'js/i18n.js', 'js/holidays-jp.js', 'js/date-calc.js', 'js/date-counter.js', 'js/lang-links.js', 'js/tools-nav.js'],
    loan: ['js/consent.js', 'js/analytics.js', 'js/calc.js', 'js/i18n.js', 'js/loan-calc.js', 'js/loan.js', 'js/lang-links.js', 'js/tools-nav.js'],
    'qr-code': ['js/consent.js', 'js/analytics.js', 'js/i18n.js', 'js/vendor/qrcode-generator.js', 'js/qr-content.js', 'js/qr-code.js', 'js/lang-links.js', 'js/tools-nav.js'],
    'image-to-pdf': ['js/consent.js', 'js/analytics.js', 'js/i18n.js', 'js/image-core.js', 'js/image-files.js', 'js/image-to-pdf.js', 'js/lang-links.js', 'js/tools-nav.js'],
    'compress-image': ['js/consent.js', 'js/analytics.js', 'js/calc.js', 'js/i18n.js', 'js/image-core.js', 'js/image-files.js', 'js/compress-image.js', 'js/lang-links.js', 'js/tools-nav.js']
  };
  SITE_PAGES.forEach((p) => {
    const html = read(p);
    const alternative = { 'alternatives/ilovepdf/index.html': 'image-to-pdf', 'alternatives/tinypng/index.html': 'compress-image' }[p];
    if (alternative) {
      assert.deepStrictEqual(deferred(html), expected[alternative], p);
      assert.match(html, new RegExp('<main [^>]*data-tool-page="' + alternative + '"'), p);
      assert.ok(html.includes('<a class="lang-btn" href="/en/' + alternative + '/" lang="en"'), p);
      return;
    }
    const m = p.match(/^(?:en\/)?(?:([a-z0-9-]+)\/)?index\.html$/);
    const kind = (m[1] || 'hub').replace(/-\d+[km]b$/, ''); // 目標サイズ別ページは画像圧縮と同じ構成
    assert.deepStrictEqual(deferred(html), expected[kind], p);
    if (kind === 'hub') assert.doesNotMatch(html, /data-tool-page=/, p);
    else assert.match(html, new RegExp('<main [^>]*data-tool-page="' + kind + '"'), p);
    // 言語の切り替えは相手の言語の同じページへの通常のリンク（JavaScript なしでも移動できる）
    const other = p.startsWith('en/') ? p.replace(/^en\//, '') : 'en/' + p;
    const href = '/' + other.replace(/index\.html$/, '');
    assert.ok(html.includes('<a class="lang-btn" href="' + href + '" lang="' + (p.startsWith('en/') ? 'ja' : 'en') + '"'), p + ' -> ' + href);
  });
  // tools-nav.js は smart:toolview をページを開いたときの 1 か所だけで通知する
  assert.strictEqual((read('js/tools-nav.js').match(/new CustomEvent\('smart:toolview'/g) || []).length, 1);
  // 言語の切り替えの通知は lang-links.js だけ（byUser: true は 1 か所）
  assert.strictEqual((read('js/lang-links.js').match(/byUser: true \}/g) || []).length, 1);
  ['js/app.js', 'js/tools-nav.js', 'js/text-counter.js', 'js/date-counter.js', 'js/loan.js', 'js/qr-code.js'].forEach((f) => assert.doesNotMatch(read(f), /byUser: true|smart:langchange', \{/, f));
  // 旧 URL から移動中のページでは計測を始めない
  assert.match(read('js/analytics.js'), /if \(window\.SmartRedirecting\) return;/);
  assert.match(read('js/legacy-redirect.js'), /window\.SmartRedirecting = true;[\s\S]*location\.replace\(/);
});

test('画像ツール：通信・保存の処理が無く、アクセス解析へはツール名と操作の種類だけを渡す', () => {
  ['js/image-core.js', 'js/image-files.js', 'js/image-to-pdf.js', 'js/compress-image.js'].forEach((f) => {
    const js = read(f);
    assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|document\.cookie|console\./, f);
    for (const m of js.matchAll(/new CustomEvent\('smart:[a-z]+', \{([\s\S]*?)\}\)\)/g)) {
      assert.match(m[1].trim(), /^detail: \{ tool: '(compress-image|image-to-pdf)', action: (action, settle: settle|'create_pdf') \}$/, f);
    }
  });
});

test('各画面からの通知に入力値・結果を含めない', () => {
  ['js/app.js', 'js/text-counter.js', 'js/date-counter.js', 'js/loan.js', 'js/qr-code.js', 'js/tools-nav.js', 'js/lang-links.js'].forEach((f) => {
    const js = read(f);
    const calls = [...js.matchAll(/new CustomEvent\('smart:(toolview|tooluse|langchange)', \{([\s\S]*?)\}\)\)/g)].map((m) => m[2]);
    assert.ok(calls.length > 0, f);
    calls.forEach((c) => assert.ok(!/\.value\b|values|result|\.view\b|input\.|textContent/.test(c), f + ': ' + c));
  });
});

test('プライバシーポリシー：日英とも運営者表示と問い合わせ先（メールアドレスのみ）があり、未完成の記載がない', () => {
  const ja = read('privacy.html');
  const en = read('privacy-en.html');
  assert.match(ja, /<html lang="ja">/);
  assert.match(en, /<html lang="en">/);
  [ja, en].forEach((h) => {
    // 掲載するメールアドレスは問い合わせ用の 1 つだけ
    const emails = [...new Set(h.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) || [])];
    assert.deepStrictEqual(emails, ['support@quanteraonline.com']);
    assert.match(h, /<a href="mailto:support@quanteraonline\.com">support@quanteraonline\.com<\/a>/);
    assert.match(h, /<dd>QUANTERA SMART TOOLS<\/dd>/);
    // 電話番号・住所などは掲載しない
    assert.ok(!/tel:|〒|\d{2,4}-\d{2,4}-\d{3,4}/.test(h), '電話番号・住所を掲載しない');
    assert.ok(!/TODO|FIXME|準備中|being prepared|未定|TBD/i.test(h), '未完成の記載が残っていない');
    assert.match(h, /_ga_1TCVMQ1HCW/);
    assert.match(h, /hreflang="ja"/);
    assert.match(h, /hreflang="en"/);
  });
});

test('プライバシーポリシー：日英の制定日が一致する', () => {
  const ja = read('privacy.html').match(/制定日：(\d{4})年(\d{1,2})月(\d{1,2})日/);
  const en = read('privacy-en.html').match(/Effective: ([A-Z][a-z]+) (\d{1,2}), (\d{4})/);
  assert.ok(ja && en);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.deepStrictEqual([+ja[1], +ja[2], +ja[3]], [+en[3], months.indexOf(en[1]) + 1, +en[2]]);
  // 改定履歴の最初の日付（制定）も同じ
  assert.ok(read('privacy.html').includes(`<li>${ja[1]}年${ja[2]}月${ja[3]}日：制定</li>`));
  assert.ok(read('privacy-en.html').includes(`<li>${en[1]} ${en[2]}, ${en[3]}: Established</li>`));
});

test('プライバシーポリシー：お問い合わせ情報・開示等の請求（氏名・住所は求めに応じて回答）を日英に記載', () => {
  const section = (h, id) => { const a = h.indexOf('id="' + id + '"'); assert.ok(a > 0, id); return h.slice(a, h.indexOf('<h2', a + 1)); };
  const items = {
    'privacy.html': {
      'personal-data': ['利用目的', '受信の経路と保管場所', 'Cloudflare Email Routing', 'Gmail', '保存期間', '第三者への提供'],
      'rights': ['開示', '訂正', '削除', '運営者の氏名・住所', '遅滞なく回答', '安全管理のために講じた措置', '苦情の申出先']
    },
    'privacy-en.html': {
      'personal-data': ['Purpose of use', 'How emails are received and where they are kept', 'Cloudflare Email Routing', 'Gmail', 'Retention period', 'Provision to third parties'],
      'rights': ['disclosure', 'correction', 'deletion', 'Operator’s name and address', 'without delay', 'Security measures', 'Complaints']
    }
  };
  for (const [f, secs] of Object.entries(items)) {
    const h = read(f);
    for (const [id, words] of Object.entries(secs)) words.forEach((w) => assert.ok(section(h, id).includes(w), f + ' #' + id + ': ' + w));
    // 実態どおりの記述（Cloudflare Pages のアクセス情報、利用している外部サービス 4 つ、日本国外、GA4 は同意後のみ、広告なし・無料）
    assert.ok(/Cloudflare Pages[\s\S]*IP/.test(section(h, 'services')), f + ': Cloudflare Pages のアクセス情報');
    assert.ok(/米国|United States/.test(section(h, 'services')), f + ': 日本国外での取り扱い');
    assert.ok(/同意した場合にのみ読み込みます|loaded only if you accept/.test(section(h, 'analytics')), f + ': GA4 は同意後のみ');
    ['Cloudflare Pages', 'Google', 'Cloudflare Email Routing', 'Gmail'].forEach((w) => assert.ok(section(h, 'services').includes(w), f + ': services ' + w));
    assert.strictEqual((section(h, 'services').match(/<tr><th scope="row">/g) || []).length, 4, f + ': 外部サービスは 4 つ');
    const intro = h.slice(h.indexOf('class="policy-date"'), h.indexOf('<h2'));
    assert.ok(/広告は掲載していません|shows no advertising/.test(intro) && /無料|free/.test(intro), f + ': ads');
    // 保存期間を「削除します」などと約束しない（定めていない）
    assert.ok(/保存期間は定めていません|have not set a fixed retention period/.test(section(h, 'personal-data')), f + ': retention');
    // 見出し番号が 1 から連番
    const nums = [...h.matchAll(/<h2[^>]*>(\d+)\./g)].map((m) => +m[1]);
    assert.deepStrictEqual(nums, nums.map((_, i) => i + 1), f);
  }
});

test('プライバシーポリシー：お問い合わせ情報の利用目的（3 つ）が日英で一致する', () => {
  const purpose = (f, label) => read(f).match(new RegExp('<dt>' + label + '</dt><dd>([^<]+)</dd>'))[1];
  const ja = purpose('privacy.html', '利用目的');
  const en = purpose('privacy-en.html', 'Purpose of use');
  // 同じ順番で 3 つ。どちらも「これだけに使う」と限定する
  assert.deepStrictEqual(ja.replace(/のみ$/, '').split('、'), ['お問い合わせへの回答', '不具合の調査と修正', '個人情報に関するご請求への対応']);
  assert.deepStrictEqual(en.replace(/^Only /, '').split(/, (?:and )?/), ['to answer your inquiry', 'to investigate and fix problems', 'to handle requests about your personal information']);
  assert.match(ja, /のみ$/);
  assert.match(en, /^Only /);
});

test('プライバシーポリシー：日英で構成・リンク・問い合わせ先が一致する', () => {
  const ja = read('privacy.html');
  const en = read('privacy-en.html');
  const article = (h) => h.slice(h.indexOf('<article'), h.indexOf('</article>'));
  const shape = (h) => {
    const a = article(h);
    return {
      h2: [...a.matchAll(/<h2([^>]*)>(\d+)\./g)].map((m) => m[2] + m[1]),
      h3: (a.match(/<h3/g) || []).length,
      dt: (a.match(/<dt>/g) || []).length,
      li: (a.match(/<li>/g) || []).length,
      consent: (a.match(/data-consent-(accept|reject|state)/g) || []).join(),
      // 外部リンクは言語パラメータ（hl）以外が同じ
      links: [...a.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/\?hl=(ja|en)$/, '').replace(/^\/(en\/)?$/, '/'))
    };
  };
  assert.deepStrictEqual(shape(en), shape(ja));
  const nums = shape(ja).h2.map((x) => parseInt(x, 10));
  assert.deepStrictEqual(nums, nums.map((_, i) => i + 1), '章番号が 1 から連番');
  // 外部リンクは https の公式ページのみ、問い合わせ先は mailto の 1 種類
  const ext = shape(ja).links.filter((l) => /^(https?|mailto):/.test(l));
  assert.deepStrictEqual([...new Set(ext)].sort(), [
    'https://policies.google.com/privacy', 'https://policies.google.com/technologies/partner-sites', 'https://tools.google.com/dlpage/gaoptout', 'https://www.cloudflare.com/privacypolicy/', 'mailto:support@quanteraonline.com'
  ]);
});

test('プライバシーポリシー：保存する情報（Cookie・ローカルストレージ）が実装と一致する', () => {
  const key = read('js/consent.js').match(/var KEY = '([^']+)'/)[1];
  const id = read('js/analytics.js').match(/MEASUREMENT_ID = 'G-([A-Z0-9]+)'/)[1];
  ['privacy.html', 'privacy-en.html'].forEach((f) => {
    const h = read(f);
    const sec = h.slice(h.indexOf('id="storage"'), h.indexOf('<h2', h.indexOf('id="storage"') + 1));
    assert.ok(sec.includes('<code>' + key + '</code>'), f + ': ' + key);
    assert.ok(sec.includes('<code>_ga</code>') && sec.includes('<code>_ga_' + id + '</code>'), f);
    // GA の Cookie は訪問のたびに延長される（最後の利用から最長 2 年）
    assert.strictEqual((sec.match(/最後の利用から最長 2 年|Up to 2 years from your last visit/g) || []).length, 2, f + ': GA Cookie の期間');
    // 冒頭：サイト名・URL・運営者名
    const intro = h.slice(h.indexOf('class="policy-date"'), h.indexOf('<h2'));
    ['SMART TOOLS', 'https://<wbr>tools.quanteraonline.com/', 'QUANTERA SMART TOOLS'].forEach((w) => assert.ok(intro.includes(w), f + ': 冒頭 ' + w));
  });
  // consent.js の再確認期間（365 日）とポリシーの「12 か月」
  assert.match(read('js/consent.js'), /var MAX_AGE_MS = 365 \* 24/);
});

test('プライバシーポリシー：表の列名・第三者提供の対象・安全管理措置・GA の設定が実装と一致する', () => {
  const js = read('js/analytics.js');
  // 「Google シグナルと広告のパーソナライズは使用していません」の根拠
  assert.match(js, /allow_google_signals: false/);
  assert.match(js, /allow_ad_personalization_signals: false/);
  assert.match(js, /ad_personalization: 'denied'/);
  // 3 列では英語の見出し・単語が途中で改行される幅があるため、600px 以下は縦並びにする
  assert.match(read('css/style.css'), /@media \(max-width: 600px\) \{\n  \.policy-table thead/);
  const section = (h, id) => { const a = h.indexOf('id="' + id + '"'); return h.slice(a, h.indexOf('<h2', a + 1)); };
  [['privacy.html', 'お問い合わせの情報は、', /HTTPS|コンテンツセキュリティポリシー/], ['privacy-en.html', 'provide inquiry information to third parties', /HTTPS|Content Security Policy/]].forEach(([f, thirdParty, notSecurity]) => {
    const h = read(f);
    // スマートフォンの縦並び表示で列名を出すため、各セルに列見出しと同じ data-label がある
    for (const t of h.match(/<table class="policy-table">[\s\S]*?<\/table>/g)) {
      const cols = [...t.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1]);
      for (const row of t.match(/<tr><th scope="row">[\s\S]*?<\/tr>/g)) {
        assert.deepStrictEqual([...row.matchAll(/<td data-label="([^"]+)">/g)].map((m) => m[1]), cols.slice(1), f + ': data-label');
      }
    }
    // 第三者提供の記述はお問い合わせ情報についてのもの（GA4 への送信は 2 章で同意に基づき説明）
    assert.ok(section(h, 'personal-data').includes(thirdParty), f + ': 第三者提供の対象');
    // 安全管理措置には、個人情報の保護に直接関係しないサイトの配信設定を挙げない
    const rights = section(h, 'rights');
    const measures = rights.slice(rights.indexOf('安全管理のために講じた措置') + 1 || rights.indexOf('Security measures'));
    assert.ok(!notSecurity.test(measures.slice(0, measures.indexOf('</dd>'))), f + ': 安全管理措置');
  });
});

test('画像ツールの通知: ツール名と操作は送信してよい値の一覧にある', () => {
  const js = read('js/analytics.js');
  assert.match(js, /'image-to-pdf': 'image_to_pdf', 'compress-image': 'compress_image'/);
  const actions = [...read('js/compress-image.js').matchAll(/notify\('([a-z_]+)'/g)].map((m) => m[1]).concat('create_pdf');
  assert.deepStrictEqual(actions.sort(), ['compress', 'create_pdf', 'download', 'download_zip']);
  for (const a of actions) assert.ok(new RegExp('var ACTIONS = \\{[^}]*\\b' + a + ': 1').test(js), a);
});
