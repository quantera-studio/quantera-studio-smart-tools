/**
 * E2E: QR コード作成（日本語 /qr-code/・英語 /en/qr-code/）
 * 実行: node tests/e2e/run.js qr.e2e.js   （E2E_BROWSER=firefox / webkit で他のブラウザ）
 *
 * 「PNG で保存」「SVG で保存」で実際にダウンロードしたファイルを画像として描画し、
 * QR コードのデコーダー（jsQR・テスト専用）で読み取った結果が、入力と完全に一致することを確認します。
 */
'use strict';
const fs = require('node:fs');
const playwright = require('playwright');
const jsQR = require('jsqr');
const { BASE_URL, shot, createChecker, watch } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const origin = new globalThis.URL(BASE_URL).origin;
const C = createChecker('qr');
const check = C.check;

const T = {
  ja: { url: at('qr-code/'), title: 'QRコード作成', warn: 'パスワードがそのまま入ります', secret: 'パスワードが含まれています', stale: '入力が変更されました', empty: '入力してください', inverted: '背景より明るい', contrast: '色の差が小さい', dense: 'マスが細かく' },
  en: { url: at('en/qr-code/'), title: 'QR Code Generator', warn: 'will contain your Wi-Fi password', secret: 'contains your Wi-Fi password', stale: 'content changed', empty: 'Please enter', inverted: 'lighter than the background', contrast: 'too similar', dense: 'squares are tiny' }
};

(async () => {
  const browser = await playwright[process.env.E2E_BROWSER || 'chromium'].launch();
  const decoder = await (await browser.newContext()).newPage(); // 保存した画像を描画するための白紙のページ

  /** 画像ファイルを描画してデコードする。width を指定すると拡大・縮小して描く */
  async function decode(buffer, mime, width) {
    const img = await decoder.evaluate(async ([src, w]) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      const size = w || i.naturalWidth;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      g.drawImage(i, 0, 0, size, size);
      const d = g.getImageData(0, 0, size, size).data;
      let s = '';
      for (let k = 0; k < d.length; k += 32768) s += String.fromCharCode.apply(null, d.subarray(k, k + 32768));
      const at = (x, y) => Array.from(d.slice((y * size + x) * 4, (y * size + x) * 4 + 4));
      return { b64: btoa(s), size, natural: [i.naturalWidth, i.naturalHeight], corner: at(0, 0) };
    }, [`data:${mime};base64,` + buffer.toString('base64'), width]);
    const r = jsQR(new Uint8ClampedArray(Buffer.from(img.b64, 'base64')), img.size, img.size);
    // jsQR の文字列は使わず、読み取ったバイト列を UTF-8 として解釈する（文字コードの推測に左右されない）
    return { text: r ? Buffer.from(r.binaryData).toString('utf8') : null, natural: img.natural, corner: img.corner };
  }

  for (const lang of ['ja', 'en']) {
    const L = T[lang];
    const errors = [];
    const requests = [];
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: lang === 'ja' ? 'ja-JP' : 'en-US', acceptDownloads: true });
    const page = await ctx.newPage();
    watch(page, errors, requests);
    await page.goto(L.url);
    await page.click('#consent-banner [data-consent-reject]');
    const save = async (ext) => {
      const [d] = await Promise.all([page.waitForEvent('download'), page.click(`[data-qr-save=${ext}]`)]);
      return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) };
    };
    const note = () => page.textContent('[data-qr-note]');
    const warning = () => page.textContent('[data-qr-warn]');
    const makeText = async (text) => { await page.fill('#qr-text', text); await page.click('#qr-panel-text button[type=submit]'); };
    const setColor = (id, v) => page.$eval('#' + id, (e, c) => { e.value = c; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    /** PNG と SVG の両方を保存して読み取り、期待どおりか確認する */
    async function readable(name, expected, size) {
      const png = await save('png');
      const svg = await save('svg');
      check(`${lang}: ${name}: file names are fixed`, png.name === 'qr-code.png' && svg.name === 'qr-code.svg', [png.name, svg.name]);
      check(`${lang}: ${name}: real PNG and SVG files`, png.data.subarray(1, 4).toString() === 'PNG' && svg.data.toString().startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
      const p = await decode(png.data, 'image/png');
      const s = await decode(svg.data, 'image/svg+xml');
      check(`${lang}: ${name}: PNG decodes to the exact input`, p.text === expected && p.natural.join() === [size, size].join(), [p.text && p.text.slice(0, 80), p.natural]);
      check(`${lang}: ${name}: SVG decodes to the exact input`, s.text === expected && s.natural.join() === [size, size].join(), [s.text && s.text.slice(0, 80), s.natural]);
      return { png, svg, p, s };
    }

    // 初期表示
    check(`${lang}: h1 and language`, (await page.textContent('h1')) === L.title && (await page.getAttribute('html', 'lang')) === lang);
    check(`${lang}: no preview or download buttons yet`, await page.isHidden('[data-qr-preview]') && await page.isHidden('[data-qr-downloads]'));

    // URL・テキスト（日本語・絵文字・記号・改行）
    const url = 'https://example.com/path/?q=a%20b&lang=ja#top';
    await makeText(url);
    check(`${lang}: preview shown with an accessible name that does not reveal the content`, await page.isVisible('[data-qr-preview] svg') && await page.$eval('[data-qr-preview] svg', (e) => e.getAttribute('role') === 'img' && e.getAttribute('aria-label').length > 5 && !e.outerHTML.includes('example')));
    check(`${lang}: no password note for text`, await page.isHidden('[data-qr-secret]'));
    await readable('URL', url, 512);
    const text = '日本語テスト 🎌👨‍👩‍👧‍👦\n2行目 "quote" <b>&amp;\\;:, é ñ 漢字𠮷';
    await makeText(text);
    await readable('Japanese, emoji, symbols, line break', text, 512);
    check(`${lang}: no HTML injection`, (await page.$$('#tool-qr-code b')).length === 0);

    // サイズ・色：プレビューと保存する画像の両方に反映
    await page.selectOption('#qr-size', '1024');
    await setColor('qr-fg', '#0b3d91'); await setColor('qr-bg', '#fff4d6');
    const big = await readable('1024px, custom colors', text, 1024);
    check(`${lang}: colors are applied to PNG, SVG and preview`, big.p.corner.join() === '255,244,214,255' && big.svg.data.includes('#0b3d91') && big.svg.data.includes('#fff4d6') && (await page.getAttribute('[data-qr-preview] svg path', 'fill')) === '#0b3d91', big.p.corner);
    const small = await decode(big.svg.data, 'image/svg+xml', 300);
    const large = await decode(big.svg.data, 'image/svg+xml', 1800);
    check(`${lang}: SVG still decodes when scaled down and up`, small.text === text && large.text === text);
    await page.selectOption('#qr-size', '256');
    await makeText(url);
    await readable('256px', url, 256);

    // 読み取りにくい配色の警告と、色のリセット
    await setColor('qr-fg', '#ffffff'); await setColor('qr-bg', '#000000');
    check(`${lang}: inverted colors warning`, (await warning()).includes(L.inverted), await warning());
    await setColor('qr-fg', '#cccccc'); await setColor('qr-bg', '#ffffff');
    check(`${lang}: low contrast warning`, (await warning()).includes(L.contrast), await warning());
    await page.click('[data-qr-colors-reset]');
    check(`${lang}: reset colors`, (await page.inputValue('#qr-fg')) === '#000000' && (await page.inputValue('#qr-bg')) === '#ffffff' && await page.isHidden('[data-qr-warn]'));

    // 上限いっぱいの内容：細かすぎる警告を出し、大きいサイズなら読み取れる。超過はエラー
    const max = 'A1b2-'.repeat(467).slice(0, 2331);
    await makeText(max);
    check(`${lang}: dense warning at 256px`, (await warning()).includes(L.dense), await warning());
    await page.selectOption('#qr-size', '1024');
    check(`${lang}: no warning at 1024px`, await page.isHidden('[data-qr-warn]'));
    await readable('maximum length', max, 1024);
    await makeText(max + 'x');
    check(`${lang}: too long -> error, no code to save`, (await page.textContent('#qr-text-err')).length > 10 && await page.isHidden('[data-qr-downloads]') && await page.isHidden('[data-qr-preview]'));
    await makeText('  ');
    check(`${lang}: empty -> error and focus`, (await page.textContent('#qr-text-err')).includes(L.empty) && await page.evaluate(() => document.activeElement.id === 'qr-text' && document.activeElement.getAttribute('aria-invalid') === 'true'));

    // 内容を変えたら古い QR コードは保存できない
    await makeText(url);
    await page.fill('#qr-text', url + '2');
    check(`${lang}: editing removes the old code`, (await note()).includes(L.stale) && await page.isHidden('[data-qr-downloads]') && await page.isHidden('[data-qr-preview]'), await note());

    // Wi-Fi：警告・伏せ字・表示切り替え・エスケープ
    await page.selectOption('#qr-size', '512');
    await page.focus('#qr-tab-text');
    await page.keyboard.press('ArrowRight');
    check(`${lang}: arrow key switches to the Wi-Fi tab`, await page.isVisible('#qr-panel-wifi') && await page.isHidden('#qr-panel-text') && await page.evaluate(() => document.activeElement.id === 'qr-tab-wifi'));
    check(`${lang}: password warning is visible before typing`, (await page.textContent('#qr-wifi-warn')).includes(L.warn) && await page.isVisible('#qr-wifi-warn'));
    check(`${lang}: password is masked, not autofilled, linked to the warning`, await page.$eval('#qr-password', (e) => e.type === 'password' && e.autocomplete === 'off' && !e.name && e.getAttribute('aria-describedby').includes('qr-wifi-warn')));
    await page.fill('#qr-ssid', 'Café;"家" \\1F'); await page.fill('#qr-password', 'p@ss;w,o:r"d\\1');
    await page.click('[data-qr-toggle]');
    check(`${lang}: show password`, (await page.getAttribute('#qr-password', 'type')) === 'text' && (await page.getAttribute('[data-qr-toggle]', 'aria-pressed')) === 'true');
    await page.click('[data-qr-toggle]');
    check(`${lang}: hide password again`, (await page.getAttribute('#qr-password', 'type')) === 'password');
    await page.check('#qr-hidden');
    await page.press('#qr-password', 'Enter');
    const wifi = 'WIFI:T:WPA;S:Café\\;\\"家\\" \\\\1F;P:p@ss\\;w\\,o\\:r\\"d\\\\1;H:true;;';
    check(`${lang}: note that the image contains the password`, await page.isVisible('[data-qr-secret]') && (await page.textContent('[data-qr-secret]')).includes(L.secret));
    const w = await readable('Wi-Fi with special characters', wifi, 512);
    check(`${lang}: SSID / password are not in the SVG source or the page HTML`, !/p@ss|Café/.test(w.svg.data.toString()) && !/p@ss/.test(await page.content()));
    await page.selectOption('#qr-security', 'nopass');
    check(`${lang}: open network hides and clears the password`, await page.isHidden('#qr-password') && (await page.inputValue('#qr-password')) === '' && await page.isHidden('[data-qr-downloads]'));
    await page.fill('#qr-ssid', 'Free Wi-Fi'); await page.uncheck('#qr-hidden');
    await page.click('#qr-panel-wifi button[type=submit]');
    await readable('open Wi-Fi', 'WIFI:T:nopass;S:Free Wi-Fi;;', 512);
    check(`${lang}: no password note for an open network`, await page.isHidden('[data-qr-secret]'));
    await page.selectOption('#qr-security', 'WPA');
    await page.fill('#qr-ssid', ''); await page.click('#qr-panel-wifi button[type=submit]');
    check(`${lang}: missing SSID`, (await page.textContent('#qr-ssid-err')).includes(L.empty) && await page.evaluate(() => document.activeElement.id === 'qr-ssid'));
    await page.fill('#qr-ssid', 'x'); await page.fill('#qr-password', 'short'); await page.click('#qr-panel-wifi button[type=submit]');
    check(`${lang}: short password`, /8/.test(await page.textContent('#qr-password-err')) && await page.isHidden('[data-qr-preview]'));
    await page.click('#qr-panel-wifi button[type=reset]');
    await page.waitForTimeout(100);
    check(`${lang}: reset clears SSID and password`, (await page.inputValue('#qr-ssid')) === '' && (await page.inputValue('#qr-password')) === '' && (await page.textContent('#qr-password-err')) === '');

    // タブを切り替えると、もう一方の内容の QR コードは残らない
    await page.fill('#qr-ssid', 'Home'); await page.fill('#qr-password', 'password1'); await page.press('#qr-password', 'Enter');
    await page.setViewportSize({ width: 390, height: 844 });
    if (!process.env.E2E_BROWSER) await page.screenshot({ path: shot(`qr-${lang}-mobile.png`), fullPage: true }); // WebKit では撮影機能が挿入するスタイルが CSP の記録に残るため、既定の Chromium だけで撮る
    const bad = [];
    for (const width of [1280, 1024, 860, 768, 641, 640, 414, 390, 360, 320, 280]) {
      await page.setViewportSize({ width, height: 800 });
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) bad.push(width);
    }
    check(`${lang}: no horizontal overflow`, bad.length === 0, bad);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.click('#qr-tab-text');
    check(`${lang}: switching tabs removes the code`, await page.isHidden('[data-qr-preview]') && await page.isHidden('[data-qr-downloads]') && await page.isHidden('[data-qr-secret]'));

    // 保存・URL・外部通信
    check(`${lang}: URL unchanged, nothing stored`, page.url() === L.url && (await page.evaluate(() => Object.keys(localStorage).join() + sessionStorage.length + document.cookie)) === 'smart_tools_consent0');
    await page.goto(L.url);
    check(`${lang}: nothing is kept after reopening`, (await page.inputValue('#qr-text')) === '' && (await page.inputValue('#qr-ssid')) === '' && (await page.inputValue('#qr-password')) === '');
    check(`${lang}: no external requests`, requests.every((u) => u.startsWith(origin) || u.startsWith('blob:' + origin) || u.startsWith('data:')), requests.filter((u) => !u.startsWith(origin)));
    check(`${lang}: no errors / CSP violations`, errors.length === 0, errors);
    await ctx.close();
  }
  await browser.close();
  C.done();
})().catch((e) => { console.error(e); process.exit(1); });
