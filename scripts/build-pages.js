#!/usr/bin/env node
/**
 * SMART TOOLS - 静的ページの生成（依存ライブラリなし）
 *
 *   node scripts/build-pages.js           … 22ページと sitemap.xml を書き出す
 *   node scripts/build-pages.js --check   … 書き出し済みのページが最新か確認（CI 用・書き込みなし）
 *
 * src/partials/*.tpl（ツール画面・説明・FAQ などの部品）と js/i18n.js（日本語・英語の辞書）、
 * src/site.js（ページごとのタイトル・説明文など）から、次のページを作ります。
 *   日本語: /  /percent/  /text-counter/  /days/  /loan/  /qr-code/  /image-to-pdf/  /compress-image/（-100kb/ -200kb/ -500kb/）
 *   英語  : /en/  /en/percent/  /en/text-counter/  /en/days/  /en/loan/  /en/qr-code/  と画像ツールの英語版
 * data-i18n / data-i18n-html / data-i18n-aria / data-i18n-placeholder の付いた要素は、
 * ビルド時にその言語の文言へ置き換えます（JavaScript が無効でも正しい言語で表示されるように）。
 * 生成したファイルはリポジトリにコミットします。部品や辞書を変えたら、このスクリプトを実行してください。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { ORIGIN, TOOLS, VARIANTS, ALTERNATIVES, LANG_BASE, TEXT } = require('../src/site.js');
const DC = require('../js/date-calc.js');
const Calc = require('../js/calc.js');
const HOLIDAYS = require('../js/holidays-jp.js');

/** 営業日数の表の年。祝日データに収録されている年だけを指定する */
const TABLE_YEAR = 2027;
const DISCOUNT_PRICES = [1000, 3000, 5000, 10000];
const DISCOUNT_RATES = [10, 20, 30, 40, 50];

const ROOT = path.join(__dirname, '..');
const LANGS = ['ja', 'en'];

/* ------------------------------------------------------------------
 * 辞書（js/i18n.js をそのまま読み込む）
 * ------------------------------------------------------------------ */
function loadI18n() {
  const sandbox = { self: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8'), sandbox);
  return sandbox.self.SmartI18n;
}
const I18N = loadI18n();

function t(lang, key) {
  const v = I18N[lang][key];
  if (v === undefined) throw new Error('i18n key not found: ' + lang + ' ' + key);
  return v;
}

function partial(name) {
  return fs.readFileSync(path.join(ROOT, 'src/partials', name + '.tpl'), 'utf8').replace(/\n$/, '');
}

const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeText(s).replace(/"/g, '&quot;');
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

function indent(html, spaces) {
  const pad = ' '.repeat(spaces);
  return html.split('\n').map((l) => (l ? pad + l : l)).join('\n');
}

/* ------------------------------------------------------------------
 * ビルド時の翻訳
 * ------------------------------------------------------------------ */

/** 開始タグの直後から、対応する終了タグの位置を探す（同名タグの入れ子に対応） */
function findClose(html, tag, from) {
  const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
  re.lastIndex = from;
  let depth = 1;
  let m;
  while ((m = re.exec(html))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return { start: m.index, end: re.lastIndex };
  }
  throw new Error('closing tag not found: ' + tag);
}

function setAttr(openTag, name, value) {
  const re = new RegExp('\\s' + name + '="[^"]*"');
  const attr = ' ' + name + '="' + escapeAttr(value) + '"';
  return re.test(openTag) ? openTag.replace(re, attr) : openTag.replace(/\s*(\/?)>$/, attr + '$1>');
}

/**
 * html 内の data-i18n* を lang の文言に置き換える。
 * verify=true のときは、部品に書かれた文言（日本語）と辞書が一致しているかも確認する。
 */
function translate(html, lang, verify) {
  const mismatches = [];
  const openRe = /<([a-zA-Z][a-zA-Z0-9]*)\b[^>]*\sdata-i18n(?:-html|-aria|-placeholder)?="[^"]*"[^>]*>/g;
  let out = '';
  let pos = 0;
  let m;
  while ((m = openRe.exec(html))) {
    const tag = m[1];
    let open = m[0];
    const attr = (name) => {
      const a = open.match(new RegExp('\\s' + name + '="([^"]*)"'));
      return a ? a[1] : null;
    };
    const aria = attr('data-i18n-aria');
    if (aria) {
      if (verify && attr('aria-label') !== null && decode(attr('aria-label')) !== t('ja', aria)) mismatches.push(aria);
      open = setAttr(open, 'aria-label', t(lang, aria));
    }
    const ph = attr('data-i18n-placeholder');
    if (ph) {
      if (verify && decode(attr('placeholder') || '') !== t('ja', ph)) mismatches.push(ph);
      open = setAttr(open, 'placeholder', t(lang, ph));
    }
    const textKey = attr('data-i18n');
    const htmlKey = attr('data-i18n-html');
    out += html.slice(pos, m.index) + open;
    pos = m.index + m[0].length;
    if (textKey || htmlKey) {
      const close = findClose(html, tag, pos);
      const inner = html.slice(pos, close.start);
      const value = textKey ? escapeText(t(lang, textKey)) : t(lang, htmlKey);
      if (verify) {
        const expected = textKey ? t('ja', textKey) : t('ja', htmlKey);
        const actual = textKey ? decode(inner) : inner;
        if (actual !== expected) mismatches.push(textKey || htmlKey);
      }
      out += value;
      pos = close.start; // 終了タグ以降は通常どおり処理（中の要素は置き換え済みの文言に含まれる）
      openRe.lastIndex = close.start;
    }
  }
  out += html.slice(pos);
  if (mismatches.length) {
    throw new Error('partials (ja) differ from js/i18n.js for keys: ' + mismatches.join(', '));
  }
  return out;
}

/* ------------------------------------------------------------------
 * URL
 * ------------------------------------------------------------------ */
function pagePath(lang, toolId) {
  const tool = toolId && (TOOLS.find((x) => x.id === toolId) || variantOf(toolId) || alternativeOf(toolId));
  return LANG_BASE[lang] + (tool ? tool.slug : '');
}
const abs = (p) => ORIGIN + p;
function outFile(lang, toolId) {
  return path.join(ROOT, pagePath(lang, toolId).replace(/^\//, ''), 'index.html');
}

/* ------------------------------------------------------------------
 * ページの部品
 * ------------------------------------------------------------------ */
const CSP = "default-src 'none'; script-src 'self' https://www.googletagmanager.com; style-src 'self'; img-src 'self' https://*.google-analytics.com https://*.googletagmanager.com; connect-src https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; form-action 'none'; base-uri 'none'";
// 画像ツールのページは、選んだ画像の表示（blob:）だけを追加で許可する。通信先は他のページと同じ
const IMAGE_TOOLS = ['image-to-pdf', 'compress-image'];
const IMAGE_CSP = CSP.replace("img-src 'self'", "img-src 'self' blob:");

/** ツールのページと、初期値違いのページ（VARIANTS） */
const PAGE_IDS = TOOLS.map((x) => x.id).concat(VARIANTS.map((x) => x.id));
const variantOf = (id) => VARIANTS.find((x) => x.id === id);
const alternativeOf = (id) => ALTERNATIVES.find((x) => x.id === id);
const baseOf = (id) => { const x = variantOf(id) || alternativeOf(id); return x ? x.base : id; };

const KEYWORDS = {
  'image-to-pdf': { ja: '画像 PDF 変換,JPG PDF,PNG PDF,写真をPDFにする,無料', en: 'image to pdf,jpg to pdf,png to pdf,combine images into pdf' },
  'compress-image': { ja: '画像圧縮,写真 容量を小さく,JPG 圧縮,PNG 圧縮,無料', en: 'image compressor,compress jpg,compress png,reduce image size' },
  'compress-image-100kb': { ja: '画像圧縮 100KB,100KB以下,写真 容量を小さく', en: 'compress image to 100kb,reduce photo to 100kb' },
  'compress-image-200kb': { ja: '画像圧縮 200KB,200KB以下,写真 容量を小さく', en: 'compress image to 200kb,reduce photo to 200kb' },
  'compress-image-500kb': { ja: '画像圧縮 500KB,500KB以下,写真 容量を小さく', en: 'compress image to 500kb,reduce photo to 500kb' },
  'compress-image-1mb': { ja: '画像圧縮 1MB,1MB以下,写真 容量を小さく', en: 'compress image to 1mb,reduce photo to 1mb' },
  'compress-image-2mb': { ja: '画像圧縮 2MB,2MB以下,写真 容量を小さく', en: 'compress image to 2mb,reduce photo to 2mb' },
  'compress-image-3mb': { ja: '画像圧縮 3MB,3MB以下,写真 容量を小さく', en: 'compress image to 3mb,reduce photo to 3mb' },
  'alternatives-ilovepdf': { ja: 'iLovePDF 代わり,画像 PDF 変換,JPG PDF,無料' },
  'alternatives-tinypng': { ja: 'TinyPNG 代わり,画像圧縮,PNG 圧縮,無料' },
  hub: { ja: '無料ツール,オンラインツール,パーセント計算,文字数カウント,日付計算,日数計算', en: 'free online tools,percentage calculator,character counter,word counter,date calculator' },
  percent: { ja: 'パーセント計算,割合計算,割引計算,増減率,何パーセント', en: 'percentage calculator,discount calculator,percent change,percent of a number' },
  'text-counter': { ja: '文字数カウント,文字数,単語数,改行数,空白なし', en: 'character counter,word counter,letter count,characters without spaces' },
  days: { ja: '日付計算,日数計算,営業日計算,あと何日,経過日数', en: 'date calculator,days between dates,business day calculator,days until' },
  loan: { ja: 'ローン計算,ローンシミュレーション,元利均等返済,返済予定表,利息計算', en: 'loan calculator,monthly payment,amortization schedule,loan interest' },
  'qr-code': { ja: 'QRコード作成,QRコード生成,Wi-Fi QRコード,QRコード SVG,無料', en: 'qr code generator,wifi qr code,qr code svg,qr code png' }
};

const SCRIPTS = {
  hub: ['consent', 'analytics', 'lang-links'],
  percent: ['consent', 'analytics', 'calc', 'i18n', 'app', 'lang-links', 'tools-nav'],
  'text-counter': ['consent', 'analytics', 'i18n', 'text-count', 'text-counter', 'lang-links', 'tools-nav'],
  days: ['consent', 'analytics', 'i18n', 'holidays-jp', 'date-calc', 'date-counter', 'lang-links', 'tools-nav'],
  loan: ['consent', 'analytics', 'calc', 'i18n', 'loan-calc', 'loan', 'lang-links', 'tools-nav'],
  'qr-code': ['consent', 'analytics', 'i18n', 'vendor/qrcode-generator', 'qr-content', 'qr-code', 'lang-links', 'tools-nav'],
  'image-to-pdf': ['consent', 'analytics', 'i18n', 'image-core', 'image-files', 'image-to-pdf', 'lang-links', 'tools-nav'],
  'compress-image': ['consent', 'analytics', 'calc', 'i18n', 'image-core', 'image-files', 'compress-image', 'lang-links', 'tools-nav']
};

/** 画面の「よくある質問」と同じ内容の構造化データ（FAQPage）。質問と回答は src/partials/guide-*.tpl・preset-*.tpl から取る */
function faqPage(lang, toolId) {
  const variant = variantOf(toolId);
  const alt = alternativeOf(toolId);
  const guide = translate(partial(alt ? alt.partial : variant ? 'preset-' + variant.preset : 'guide-' + toolId), lang, false);
  const list = guide.slice(guide.indexOf('<dl class="faq">'));
  const plain = (s) => decode(s.replace(/<[^>]+>/g, ''));
  const items = [...list.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)];
  return {
    '@type': 'FAQPage',
    mainEntity: items.map((m) => ({ '@type': 'Question', name: plain(m[1]), acceptedAnswer: { '@type': 'Answer', text: plain(m[2]) } }))
  };
}

function jsonLd(lang, toolId) {
  const text = TEXT[lang];
  const page = text.pages[toolId || 'hub'];
  const url = abs(pagePath(lang, toolId));
  const site = { '@type': 'WebSite', name: 'SMART TOOLS', url: abs(LANG_BASE[lang]) };
  let data;
  if (!toolId) {
    data = Object.assign({ '@context': 'https://schema.org' }, site, {
      inLanguage: lang,
      description: page.description
    });
  } else {
    const toolName = alternativeOf(toolId)
      ? alternativeOf(toolId).heading
      : variantOf(toolId)
      ? t(lang, 'preset.' + variantOf(toolId).preset + '.title')
      : t(lang, { percent: 'tool.title', 'text-counter': 'text.title', days: 'days.title', loan: 'loan.title', 'qr-code': 'qr.title', 'image-to-pdf': 'pdf.title', 'compress-image': 'cmp.title' }[toolId]);
    data = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebApplication',
          name: toolName,
          url: url,
          description: page.description,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Any',
          inLanguage: lang,
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
          isPartOf: site
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: text.homeName, item: abs(LANG_BASE[lang]) },
            { '@type': 'ListItem', position: 2, name: toolName, item: url }
          ]
        }
      ]
    };
    data['@graph'].push(faqPage(lang, toolId));
  }
  return JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
}

function head(lang, toolId) {
  const text = TEXT[lang];
  const page = text.pages[toolId || 'hub'];
  const url = abs(pagePath(lang, toolId));
  const other = lang === 'ja' ? 'en' : 'ja';
  const lines = [
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<!-- セキュリティ: 同じサイトのファイルと、Cookie に同意した場合の Google アナリティクス以外は読み込み・通信を禁止（フォーム送信も禁止） -->',
    '<meta http-equiv="Content-Security-Policy" content="' + (IMAGE_TOOLS.indexOf(baseOf(toolId)) >= 0 ? IMAGE_CSP : CSP) + '">',
    '<meta name="referrer" content="no-referrer">'
  ];
  if (!toolId) {
    lines.push('<!-- 旧 URL（/#days・/?lang=en など）を新しいページへ移動。描画・計測の前に実行する -->');
    lines.push('<script src="/js/legacy-redirect.js"></script>');
  }
  lines.push(
    '<title>' + escapeText(page.title) + '</title>',
    '<meta name="description" content="' + escapeAttr(page.description) + '">',
    '<meta name="keywords" content="' + escapeAttr(KEYWORDS[toolId || 'hub'][lang]) + '">',
    '<meta name="theme-color" content="#070b1f">',
    '<meta name="color-scheme" content="dark">',
    '<meta name="robots" content="index,follow">',
    '<link rel="canonical" href="' + url + '">',
    // 日本語だけのページ（比較ページ）には hreflang を付けない
    ...(alternativeOf(toolId) ? [] : LANGS.concat('x-default').map((l) => '<link rel="alternate" hreflang="' + l + '" href="' + abs(pagePath(l === 'x-default' ? 'ja' : l, toolId)) + '">')),
    '',
    '<!-- OGP / SNS 共有 -->',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="SMART TOOLS">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:title" content="' + escapeAttr(page.title) + '">',
    '<meta property="og:description" content="' + escapeAttr(page.description) + '">',
    '<meta property="og:locale" content="' + text.ogLocale + '">',
    ...(alternativeOf(toolId) ? [] : ['<meta property="og:locale:alternate" content="' + TEXT[other].ogLocale + '">']),
    // SNS で共有したときの画像（scripts/make-og-images.js で作成）
    '<meta property="og:image" content="' + abs('/assets/og-' + lang + '.png') + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="' + escapeAttr(text.ogImageAlt) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '',
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">',
    '<link rel="stylesheet" href="/css/style.css">',
    '',
    '<!-- 構造化データ（検索エンジン向け） -->',
    '<script type="application/ld+json">',
    jsonLd(lang, toolId),
    '</script>'
  );
  return indent(lines.join('\n'), 2);
}

function header(lang, toolId) {
  const links = LANGS.map((l) => {
    // 比較ページは英語版が無いので、EN は同じツールの英語ページへ
    const alt = alternativeOf(toolId);
    const href = pagePath(l, alt && l !== 'ja' ? alt.base : toolId);
    if (l === lang) return '<a class="lang-btn" href="' + href + '" aria-current="page" lang="' + l + '">' + TEXT[l].langName + '</a>';
    return '<a class="lang-btn" href="' + href + '" lang="' + l + '"' + (alt ? '' : ' hreflang="' + l + '"') + ' data-lang-link="' + l + '">' + TEXT[l].langName + '</a>';
  });
  return [
    '<header class="site-header">',
    '  <div class="container header-inner">',
    '    <a class="brand" href="' + LANG_BASE[lang] + '" aria-label="SMART TOOLS">',
    '      <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">',
    '        <defs>',
    '          <linearGradient id="brandGrad" x1="0" y1="0" x2="1" y2="1">',
    '            <stop offset="0" stop-color="#22d3ee"/>',
    '            <stop offset=".5" stop-color="#3b82f6"/>',
    '            <stop offset="1" stop-color="#a855f7"/>',
    '          </linearGradient>',
    '        </defs>',
    '        <rect x="2" y="2" width="28" height="28" rx="8" fill="none" stroke="url(#brandGrad)" stroke-width="2.5"/>',
    '        <path d="M11 21 L21 11" stroke="url(#brandGrad)" stroke-width="2.5" stroke-linecap="round"/>',
    '        <circle cx="11.5" cy="11.5" r="2.6" fill="#22d3ee"/>',
    '        <circle cx="20.5" cy="20.5" r="2.6" fill="#a855f7"/>',
    '      </svg>',
    '      <span class="brand-name">SMART <span class="brand-accent">TOOLS</span></span>',
    '    </a>',
    '',
    '    <div class="lang-switch" role="group" aria-label="言語" data-i18n-aria="nav.lang">',
    links.map((l) => '      ' + l).join('\n'),
    '    </div>',
    '  </div>',
    '</header>'
  ].join('\n');
}

/** アイコンの文字（言語ごとに違うツールは { ja, en }） */
const iconOf = (tool, lang) => (typeof tool.icon === 'string' ? tool.icon : tool.icon[lang]);

/** ツール切り替え（ツールのページ間を移動する通常のリンク） */
function toolNav(lang, current) {
  const items = TOOLS.map((tool) => {
    const iconClass = 'tool-link-icon' + (tool.iconClass ? ' ' + tool.iconClass : '');
    return [
      '<a class="tool-link" href="' + pagePath(lang, tool.id) + '" data-tool-link="' + tool.id + '"' + (tool.id === current ? ' aria-current="page"' : tool.id === baseOf(current) ? ' aria-current="true"' : '') + '>',
      '  <span class="' + iconClass + '" aria-hidden="true">' + iconOf(tool, lang) + '</span>',
      '  <span data-i18n="' + tool.nav + '">' + escapeText(t('ja', tool.nav)) + '</span>',
      '</a>'
    ].join('\n');
  });
  return ['<nav class="tool-nav" aria-label="ツール" data-i18n-aria="nav.tools">', indent(items.join('\n'), 2), '</nav>'].join('\n');
}

function breadcrumb(lang, toolId) {
  const text = TEXT[lang];
  const variant = variantOf(toolId);
  const alt = alternativeOf(toolId);
  const name = alt ? alt.crumb : variant ? t(lang, 'preset.' + variant.preset + '.title') : t(lang, TOOLS.find((x) => x.id === toolId).nav);
  return [
    '<nav class="breadcrumb" aria-label="' + (lang === 'ja' ? 'パンくずリスト' : 'Breadcrumb') + '">',
    '  <ol>',
    '    <li><a href="' + LANG_BASE[lang] + '">' + escapeText(text.homeName) + '</a></li>',
    '    <li><span aria-current="page">' + escapeText(name) + '</span></li>',
    '  </ol>',
    '</nav>'
  ].join('\n');
}

/** トップページのツール一覧（JavaScript なしでも移動できる通常のリンク） */
function toolCards(lang) {
  const text = TEXT[lang];
  const cards = TOOLS.map((tool) => {
    const iconClass = 'tool-link-icon' + (tool.iconClass ? ' ' + tool.iconClass : '');
    return [
      '<li>',
      '  <a class="tool-card panel" href="' + pagePath(lang, tool.id) + '" data-tool-card="' + tool.id + '">',
      '    <span class="' + iconClass + ' tool-card-icon" aria-hidden="true">' + iconOf(tool, lang) + '</span>',
      '    <span class="tool-card-body">',
      '      <span class="tool-card-title">' + escapeText(t(lang, tool.nav)) + '</span>',
      '      <span class="tool-card-desc">' + escapeText(t(lang, tool.desc)) + '</span>',
      '    </span>',
      '    <span class="tool-card-cta" aria-hidden="true">' + escapeText(text.cardCta) + ' →</span>',
      '  </a>',
      '</li>'
    ].join('\n');
  });
  return [
    '<section class="tool-cards" aria-labelledby="tool-cards-title">',
    '  <h2 id="tool-cards-title" class="tool-cards-title">' + escapeText(text.toolsHeading) + '</h2>',
    '  <ul class="tool-card-list">',
    indent(cards.join('\n'), 4),
    '  </ul>',
    '</section>'
  ].join('\n');
}

/** 月ごとの営業日数の表（土日と祝日を除く。祝日データと日数計算の関数から作る） */
function businessDayTable(lang) {
  const ja = lang === 'ja';
  const cal = DC.createHolidayCalendar(HOLIDAYS);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const sum = { business: 0, weekend: 0, holidays: 0 };
  const rows = months.map((name, i) => {
    const r = DC.businessDays(DC.toDayNumber(TABLE_YEAR, i + 1, 1), DC.toDayNumber(TABLE_YEAR, i + 1, DC.daysInMonth(TABLE_YEAR, i + 1)), cal);
    sum.business += r.businessDays; sum.weekend += r.weekendDays; sum.holidays += r.holidays.length;
    const list = r.holidays.map((h) => {
      const d = Number(DC.toISO(h.day).slice(8));
      return ja ? d + '日 ' + h.name[0] : name + ' ' + d + ' ' + h.name[1];
    });
    return '<tr><th scope="row">' + (ja ? (i + 1) + '月' : name) + '</th><td>' + r.businessDays + '</td><td>' + r.weekendDays + '</td><td>' + (escapeText(list.join(ja ? '、' : ', ')) || '—') + '</td></tr>';
  });
  const head = ja ? ['月', '営業日数', '土日', '平日の祝日'] : ['Month', 'Business days', 'Weekend days', 'Weekday holidays'];
  return [
    '<table class="alt-table biz-table">',
    '  <thead><tr>' + head.map((h) => '<th scope="col">' + h + '</th>').join('') + '</tr></thead>',
    '  <tbody>',
    ...rows.map((r) => '    ' + r),
    '    <tr><th scope="row">' + (ja ? '合計' : 'Total') + '</th><td>' + sum.business + '</td><td>' + sum.weekend + '</td><td>' + (ja ? sum.holidays + '日' : sum.holidays + ' days') + '</td></tr>',
    '  </tbody>',
    '</table>'
  ].join('\n');
}

/** 割引早見表（割引後の価格。計算は「割引」タブと同じ関数） */
function discountTable(lang) {
  const n = (v) => Calc.format(v, lang === 'ja' ? 'ja-JP' : 'en-US');
  return [
    '<table class="alt-table calc-table">',
    '  <thead><tr><th scope="col">' + (lang === 'ja' ? '割引率' : 'Off') + '</th>' + DISCOUNT_PRICES.map((p) => '<th scope="col">' + n(p) + '</th>').join('') + '</tr></thead>',
    '  <tbody>',
    ...DISCOUNT_RATES.map((r) => '    <tr><th scope="row">' + r + '%</th>' + DISCOUNT_PRICES.map((p) => '<td>' + n(Calc.discount(p, r).result) + '</td>').join('') + '</tr>'),
    '  </tbody>',
    '</table>'
  ].join('\n');
}

/** ガイドの表の差し込み */
const guidePartial = (lang, name) => partial(name)
  .replace('{{businessDayTable}}', () => indent(businessDayTable(lang), 2))
  .replace('{{discountTable}}', () => indent(discountTable(lang), 2));

/** 画像圧縮の画面（見出し・説明・初期値・目標サイズ別ページへのリンク）を組み立てる */
function toolPartial(lang, toolId) {
  const base = baseOf(toolId);
  const promises = partial(IMAGE_TOOLS.indexOf(base) >= 0 ? 'promises-files' : 'promises-input');
  let html = base === 'compress-image' ? compressPartial(lang, toolId) : partial('tool-' + base);
  html = html.replace('{{promises}}', () => promises);
  // 比較ページは、ツール画面の見出しをそのページの見出しにする（h1 は 1 つ）
  const alt = alternativeOf(toolId);
  if (alt) html = html.replace(/(<h1\b[^>]*?) data-i18n="[^"]*">[\s\S]*?<\/h1>/, (all, open) => open + '>' + escapeText(alt.heading) + '</h1>');
  return html;
}

function compressPartial(lang, toolId) {
  const variant = variantOf(toolId);
  const h = variant ? 'preset.' + variant.preset + '.title' : 'cmp.title';
  const d = variant ? 'preset.' + variant.preset + '.lead' : 'cmp.desc';
  const links = [null].concat(VARIANTS).map((v) => {
    const id = v ? v.id : 'compress-image';
    const key = v ? 'cmp.target.' + v.preset : 'nav.compress';
    return '    <a class="preset-link" href="' + pagePath(lang, id) + '"' + (id === toolId ? ' aria-current="page"' : '') + ' data-i18n="' + key + '">' + escapeText(t('ja', key)) + '</a>';
  });
  return partial('tool-compress-image')
    .replace('{{heading}}', '<h1 id="cmp-title" class="tool-title" data-i18n="' + h + '">' + escapeText(t('ja', h)) + '</h1>')
    .replace('{{lead}}', '<p class="tool-desc" data-i18n="' + d + '">' + escapeText(t('ja', d)) + '</p>')
    .replace('{{preset}}', variant ? variant.preset : '')
    .replace('{{presets}}', links.join('\n'));
}

/** 関係の深いツールへのリンク（画像ツールの本体ページだけ） */
function relatedLinks(lang, toolId) {
  const lines = TEXT[lang].related[toolId];
  if (!lines) return [];
  const link = (all, id, label) => '<a href="' + pagePath(lang, id) + '">' + escapeText(label) + '</a>';
  return [
    '  <nav class="panel guide-section related" aria-labelledby="related-title">',
    '    <h2 class="guide-title" id="related-title">' + escapeText(TEXT[lang].related.heading) + '</h2>',
    '    <ul>',
    ...lines.map((line) => '      <li>' + escapeText(line).replace(/\{([a-z-]+)\|([^}]+)\}/g, link) + '</li>'),
    '    </ul>',
    '  </nav>'
  ];
}

function mainContent(lang, toolId) {
  if (!toolId) {
    return [
      '<main id="main" class="container" tabindex="-1" data-page="hub">',
      '  <section class="hero" aria-labelledby="hero-title">',
      '    <p class="eyebrow" data-i18n="hero.eyebrow">' + escapeText(t('ja', 'hero.eyebrow')) + '</p>',
      '    <h1 id="hero-title" class="hero-title" data-i18n-html="hero.title">' + t('ja', 'hero.title') + '</h1>',
      '    <p class="hero-free" data-i18n="hero.free">' + escapeText(t('ja', 'hero.free')) + '</p>',
      '    <p class="hero-lead" data-i18n="hero.lead">' + escapeText(t('ja', 'hero.lead')) + '</p>',
      '  </section>',
      '',
      indent(toolCards(lang), 2),
      '',
      '  <section class="info-grid info-grid--single">',
      indent(partial('info-privacy'), 4),
      '  </section>',
      '</main>'
    ].join('\n');
  }
  return [
    '<main id="main" class="container" tabindex="-1" data-tool-page="' + baseOf(toolId) + '">',
    indent(breadcrumb(lang, toolId), 2),
    '',
    '  <!-- ツール切り替え（各ツールのページへ移動） -->',
    indent(toolNav(lang, toolId), 2),
    '',
    indent(toolPartial(lang, toolId), 2),
    '',
    ...(alternativeOf(toolId) ? ['  <div class="guide">', indent(partial(alternativeOf(toolId).partial), 4), '  </div>', ''] : []),
    '  <section class="info-grid">',
    indent(partial('info-' + baseOf(toolId)), 4),
    indent(partial(IMAGE_TOOLS.indexOf(baseOf(toolId)) >= 0 ? 'info-privacy-image' : 'info-privacy'), 4),
    '  </section>',
    ...(alternativeOf(toolId) ? [] : [
      '  <!-- 使い方ガイド・よくある質問（文言は js/i18n.js の guide.* と同じ内容） -->',
      '  <div class="guide">',
      indent(guidePartial(lang, variantOf(toolId) ? 'preset-' + variantOf(toolId).preset : 'guide-' + toolId), 4),
      '  </div>'
    ]),
    ...relatedLinks(lang, toolId),
    '</main>'
  ].join('\n');
}

function buildPage(lang, toolId) {
  const text = TEXT[lang];
  let body = [
    '<a class="skip-link" href="#main" data-i18n="skip">' + escapeText(t('ja', 'skip')) + '</a>',
    '',
    '<div class="bg" aria-hidden="true">',
    '  <div class="bg-grid"></div>',
    '  <div class="bg-glow bg-glow--cyan"></div>',
    '  <div class="bg-glow bg-glow--purple"></div>',
    '</div>',
    '',
    header(lang, toolId),
    '',
    '<!-- Cookie の同意（アクセス解析）。同意するまで Google アナリティクスは読み込みません（js/consent.js） -->',
    partial('consent'),
    '',
    mainContent(lang, toolId),
    '',
    partial('footer')
  ].join('\n').replace(/\{\{privacyHref\}\}/g, text.privacyHref);

  // 部品に書かれた日本語が辞書と一致することを確認しながら、表示言語の文言に置き換える
  body = translate(body, lang, true);

  const scripts = SCRIPTS[baseOf(toolId) || 'hub'].map((s) => '<script src="/js/' + s + '.js" defer></script>');
  const html = [
    '<!DOCTYPE html>',
    '<!-- このファイルは scripts/build-pages.js で生成しています。直接編集せず、src/ を変更して再生成してください。 -->',
    '<html lang="' + lang + '">',
    '<head>',
    head(lang, toolId),
    '</head>',
    '<body>',
    indent(body, 2),
    '',
    '  <noscript><p class="noscript">' + escapeText(toolId ? text.noscriptTool : text.noscriptHub) + '</p></noscript>',
    '',
    '  <!-- consent / analytics は他より先に読み込み、表示中のツールの通知を受け取る -->',
    indent(scripts.join('\n'), 2),
    '</body>',
    '</html>',
    ''
  ].join('\n');
  return html;
}

/*
 * sitemap.xml の lastmod（ページを最後に変えた日）。
 * src/lastmod.json に、ページごとの本文などの要約値と日付を記録する。
 * 本文・タイトル・説明が変わったページだけ、ビルドした日（日本時間）に更新する。
 */
const LASTMOD_FILE = path.join(ROOT, 'src', 'lastmod.json');

/** 日付を変えるかどうかを決める部分（ヘッダー・フッター・Cookie の案内の変更は含めない） */
function significant(html) {
  return [/<title>[\s\S]*?<\/title>/, /<meta name="description"[^>]*>/, /<main\b[\s\S]*<\/main>/]
    .map((re) => (html.match(re) || [''])[0]).join('\n');
}

function lastmods(entries, stored, today) {
  const out = {};
  for (const { path: url, html } of entries) {
    const hash = crypto.createHash('sha256').update(significant(html)).digest('hex').slice(0, 16);
    const prev = stored[url];
    out[url] = { date: prev && prev.hash === hash ? prev.date : today, hash };
  }
  return out;
}

const todayInJapan = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());

/** sitemap.xml（22ページ + プライバシーポリシー2ページ。各ページの言語版も記載） */
function sitemap(dates) {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
  ];
  const urlLines = (p) => ['    <loc>' + abs(p) + '</loc>', '    <lastmod>' + dates[p].date + '</lastmod>'];
  [null].concat(PAGE_IDS).forEach((toolId) => {
    LANGS.forEach((lang) => {
      lines.push('  <url>', ...urlLines(pagePath(lang, toolId)));
      LANGS.concat('x-default').forEach((alt) => {
        const target = alt === 'x-default' ? 'ja' : alt;
        lines.push('    <xhtml:link rel="alternate" hreflang="' + alt + '" href="' + abs(pagePath(target, toolId)) + '"/>');
      });
      lines.push('  </url>');
    });
  });
  ALTERNATIVES.forEach((x) => lines.push('  <url>', ...urlLines(pagePath('ja', x.id)), '  </url>'));
  ['/privacy', '/privacy-en'].forEach((p) => lines.push('  <url>', ...urlLines(p), '  </url>'));
  lines.push('</urlset>', '');
  return lines.join('\n');
}

function allPages() {
  const pages = [];
  LANGS.forEach((lang) => {
    [null].concat(PAGE_IDS).forEach((toolId) => {
      pages.push({ lang, toolId, file: outFile(lang, toolId), path: pagePath(lang, toolId), html: buildPage(lang, toolId) });
    });
  });
  ALTERNATIVES.forEach((x) => pages.push({ lang: 'ja', toolId: x.id, file: outFile('ja', x.id), path: pagePath('ja', x.id), html: buildPage('ja', x.id) }));
  // プライバシーポリシーは手書きの HTML
  const policies = ['/privacy', '/privacy-en'].map((p) => ({ path: p, html: fs.readFileSync(path.join(ROOT, p.slice(1) + '.html'), 'utf8') }));
  const stored = fs.existsSync(LASTMOD_FILE) ? JSON.parse(fs.readFileSync(LASTMOD_FILE, 'utf8')) : {};
  const dates = lastmods(pages.concat(policies), stored, todayInJapan());
  pages.push({ file: LASTMOD_FILE, html: JSON.stringify(dates, null, 2) + '\n' });
  pages.push({ file: path.join(ROOT, 'sitemap.xml'), html: sitemap(dates) });
  return pages;
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const stale = [];
  allPages().forEach((p) => {
    const rel = path.relative(ROOT, p.file);
    const current = fs.existsSync(p.file) ? fs.readFileSync(p.file, 'utf8') : null;
    if (current === p.html) return;
    if (check) { stale.push(rel); return; }
    fs.mkdirSync(path.dirname(p.file), { recursive: true });
    fs.writeFileSync(p.file, p.html);
    console.log('wrote ' + rel);
  });
  if (check) {
    if (stale.length) {
      console.error('Generated pages are out of date: ' + stale.join(', ') + '\nRun: node scripts/build-pages.js');
      process.exit(1);
    }
    console.log('Generated pages are up to date.');
  }
}

module.exports = { allPages, pagePath, translate, CSP, IMAGE_CSP, TOOLS, VARIANTS, ALTERNATIVES, TEXT, ORIGIN, LANG_BASE };
