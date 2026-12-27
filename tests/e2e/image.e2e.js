/**
 * E2E: 画像→PDF 変換と画像圧縮（日本語・英語、目標サイズ別ページ）
 * 実行: node tests/e2e/run.js image.e2e.js   （E2E_BROWSER=firefox / webkit で他のブラウザ）
 *
 * 保存した PDF・画像・ZIP を実際に読み直して、ページの大きさ・向き・順番・サイズを確認します。
 * PDF の描画の確認には pdftoppm、ZIP の確認には unzip があれば使います。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const playwright = require('playwright');
const { BASE_URL, shot, createChecker, watch } = require('./lib');
const at = (p) => new globalThis.URL(p, BASE_URL).href;
const origin = new globalThis.URL(BASE_URL).origin;
const C = createChecker('image');
const check = C.check;
const TYPE = process.env.E2E_BROWSER || 'chromium';
const has = (cmd) => { try { execFileSync(cmd, ['-v'], { stdio: 'ignore' }); return true; } catch (e) { return false; } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'image-e2e-'));

/** テスト用の画像を作る（WebP を作れないブラウザがあるので、作成は Chromium で行う） */
async function fixtures() {
  const b = await playwright.chromium.launch();
  const p = await b.newPage();
  const make = async (w, h, type, kind) => Buffer.from(await p.evaluate(([w, h, type, kind]) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (kind === 'noise') {
      const d = g.createImageData(w, h);
      let x = 1;
      for (let i = 0; i < d.data.length; i += 4) { x = (x * 48271) % 2147483647; d.data[i] = x & 255; d.data[i + 1] = (x >> 8) & 255; d.data[i + 2] = (x >> 16) & 255; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0);
    } else if (kind === 'alpha') {
      g.fillStyle = '#00ff00'; g.fillRect(0, 0, w / 2, h);
    } else {
      // 左半分は赤、右半分は青
      g.fillStyle = '#ff0000'; g.fillRect(0, 0, w / 2, h);
      g.fillStyle = '#0000ff'; g.fillRect(w / 2, 0, w / 2, h);
    }
    return c.toDataURL(type, 0.95).split(',')[1];
  }, [w, h, type, kind]), 'base64');
  const jpg = await make(400, 200, 'image/jpeg');
  // 向き 6（時計回りに 90 度回して表示）と、位置情報の代わりの目印を持つ EXIF
  const tiff = Buffer.from([0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff, Buffer.from('GPS-SECRET')]);
  const rotated = Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xFF, 0xE1, 0, body.length + 2]), body, jpg.subarray(2)]);
  const f = (name, mimeType, buffer) => ({ name, mimeType, buffer });
  const out = {
    photo: f('photo.jpg', 'image/jpeg', rotated),
    alpha: f('alpha.png', 'image/png', await make(300, 300, 'image/png', 'alpha')),
    web: f('web.webp', 'image/webp', await make(320, 160, 'image/webp')),
    noise: f('noise.jpg', 'image/jpeg', await make(1600, 1200, 'image/jpeg', 'noise')),
    noisePng: f('noise.png', 'image/png', await make(700, 500, 'image/png', 'noise')),
    text: f('memo.txt', 'text/plain', Buffer.from('hello')),
    fake: f('fake.jpg', 'image/jpeg', Buffer.from('GIF89a not really a jpeg')),
    heic: f('iphone.heic', 'image/heic', Buffer.from('\0\0\0\x18ftypheic\0\0\0\0')),
    broken: f('broken.png', 'image/png', Buffer.from('\x89PNG\r\n\x1a\nbroken', 'latin1'))
  };
  await b.close();
  const big = path.join(tmp, 'huge.jpg');
  fs.writeFileSync(big, Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF]), Buffer.alloc(30 * 1000 * 1000)]));
  out.hugePath = big;
  return out;
}

const pdfInfo = (file) => {
  const s = execFileSync('pdfinfo', ['-f', '1', '-l', '99', file]).toString();
  return [...s.matchAll(/Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]);
};
/** PDF の 1 ページを描画し、指定した割合の位置の色を返す */
function pixels(file, page, points) {
  const out = path.join(tmp, 'r');
  execFileSync('pdftoppm', ['-r', '36', '-f', String(page), '-l', String(page), '-singlefile', file, out]);
  const b = fs.readFileSync(out + '.ppm');
  const m = b.subarray(0, 32).toString('latin1').match(/^P6\s+(\d+)\s+(\d+)\s+255\s/);
  const w = +m[1], h = +m[2], start = m[0].length;
  return points.map(([x, y]) => {
    const o = start + (Math.floor(y * h) * w + Math.floor(x * w)) * 3;
    const [r, g, bl] = [b[o], b[o + 1], b[o + 2]];
    return r > 200 && g > 200 && bl > 200 ? 'white' : r > 180 && g < 80 ? 'red' : bl > 180 && r < 80 ? 'blue' : g > 180 && r < 80 ? 'green' : [r, g, bl].join(',');
  });
}

async function download(page, selector) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const file = path.join(tmp, d.suggestedFilename());
  await d.saveAs(file);
  return { name: d.suggestedFilename(), file, data: fs.readFileSync(file) };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  const F = await fixtures();
  const browser = await playwright[TYPE].launch();

  async function open(url, errors, requests, viewport) {
    const ctx = await browser.newContext({ viewport: viewport || { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    watch(page, errors, requests);
    await page.goto(url);
    await page.click('#consent-banner [data-consent-reject]');
    return { ctx, page };
  }
  const names = (page) => page.$$eval('#tool-image-to-pdf .thumb-name', (l) => l.map((e) => e.textContent));
  const errorsText = (page) => page.$$eval('[data-file-errors] li', (l) => l.map((e) => e.textContent));

  for (const lang of ['ja', 'en']) {
    const prefix = lang === 'en' ? 'en/' : '';
    const errors = [];
    const requests = [];

    /* ---------- 画像→PDF ---------- */
    let { ctx, page } = await open(at(prefix + 'image-to-pdf/'), errors, requests);
    check(`${lang} pdf: panel hidden before files are chosen`, await page.isHidden('#tool-image-to-pdf [data-panel]'));
    await page.setInputFiles('[data-file-input]', [F.photo, F.alpha, F.web]);
    await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 3);
    await page.waitForFunction(() => [...document.querySelectorAll('.thumb img')].every((i) => i.complete && i.naturalWidth > 0));
    check(`${lang} pdf: 3 thumbnails in the chosen order`, String(await names(page)) === 'photo.jpg,alpha.png,web.webp', await names(page));
    check(`${lang} pdf: rotated photo is shown upright (200 × 400)`, (await page.textContent('.thumb-meta')).startsWith('200 × 400'), await page.textContent('.thumb-meta'));

    await page.click('.thumb:nth-child(3) .thumb-btn >> nth=0');
    check(`${lang} pdf: arrow button moves a page earlier`, String(await names(page)) === 'photo.jpg,web.webp,alpha.png', await names(page));
    check(`${lang} pdf: focus stays on the moved page`, await page.evaluate(() => document.activeElement.closest('.thumb') === document.querySelectorAll('.thumb')[1]));
    await page.dragAndDrop('.thumb:nth-child(3)', '.thumb:nth-child(1)');
    check(`${lang} pdf: drag and drop reorders`, String(await names(page)) === 'alpha.png,photo.jpg,web.webp', await names(page));

    // ファイルを欄にドロップ
    const dt = await page.evaluateHandle((b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const d = new DataTransfer();
      d.items.add(new File([bytes], 'dropped.png', { type: 'image/png' }));
      return d;
    }, F.alpha.buffer.toString('base64'));
    await page.dispatchEvent('[data-drop]', 'drop', { dataTransfer: dt });
    await page.waitForFunction(() => document.querySelectorAll('.thumb').length === 4);
    check(`${lang} pdf: dropped file is added`, (await names(page))[3] === 'dropped.png');
    await page.click('.thumb:nth-child(4) [data-remove]');
    check(`${lang} pdf: remove button deletes one page`, (await names(page)).length === 3);

    await page.setInputFiles('[data-file-input]', [F.text, F.fake, F.heic, F.broken]);
    await page.waitForFunction(() => document.querySelectorAll('[data-file-errors] li').length === 4);
    let msg = await errorsText(page);
    check(`${lang} pdf: unsupported / HEIC / broken files get clear errors`, ['memo.txt', 'fake.jpg', 'iphone.heic', 'broken.png'].every((n, i) => msg[i].startsWith(n)) && msg[2].includes('HEIC') && msg[0].includes(lang === 'ja' ? '対応していない形式' : 'unsupported'), msg);
    check(`${lang} pdf: error area is announced and visible`, await page.isVisible('[data-file-errors][role=alert]'));
    await page.setInputFiles('[data-file-input]', F.hugePath);
    await page.waitForFunction(() => /huge\.jpg/.test(document.querySelector('[data-file-errors]').textContent));
    msg = await errorsText(page);
    check(`${lang} pdf: too large file is refused with the limit`, msg.length === 1 && msg[0].includes('30') && (await names(page)).length === 3, msg);

    // A4 縦・余白小（順番: alpha, photo, web）
    let pdf = await download(page, '[data-create]');
    check(`${lang} pdf: saved as images.pdf`, pdf.name === 'images.pdf' && pdf.data.subarray(0, 8).toString() === '%PDF-1.7');
    check(`${lang} pdf: camera data is removed from the JPEG`, !pdf.data.includes('GPS-SECRET') && !pdf.data.includes('Exif'));
    check(`${lang} pdf: status says it is done`, /3/.test(await page.textContent('#tool-image-to-pdf [data-status]')));
    const rendering = has('pdfinfo') && has('pdftoppm');
    if (rendering) {
      check(`${lang} pdf: 3 A4 portrait pages`, JSON.stringify(pdfInfo(pdf.file)) === JSON.stringify([[595, 842], [595, 842], [595, 842]]), pdfInfo(pdf.file));
      const p1 = pixels(pdf.file, 1, [[0.25, 0.5], [0.75, 0.5]]);
      check(`${lang} pdf: PNG transparency becomes white`, String(p1) === 'green,white', p1);
      // 向き 6: 左が赤の画像は、上が赤で表示される
      const p2 = pixels(pdf.file, 2, [[0.5, 0.2], [0.5, 0.8]]);
      check(`${lang} pdf: photo orientation is applied`, String(p2) === 'red,blue', p2);
      const p3 = pixels(pdf.file, 3, [[0.25, 0.5], [0.75, 0.5]]);
      check(`${lang} pdf: WebP page renders`, String(p3) === 'red,blue', p3);
    } else console.log('[image] pdfinfo / pdftoppm not found: page rendering not checked');

    await page.selectOption('#pdf-size', 'letter');
    await page.selectOption('#pdf-orientation', 'landscape');
    pdf = await download(page, '[data-create]');
    if (rendering) check(`${lang} pdf: Letter landscape`, pdfInfo(pdf.file).every((s) => String(s) === '792,612'), pdfInfo(pdf.file));
    await page.selectOption('#pdf-orientation', 'auto');
    pdf = await download(page, '[data-create]');
    if (rendering) check(`${lang} pdf: match each image`, JSON.stringify(pdfInfo(pdf.file)) === JSON.stringify([[612, 792], [612, 792], [792, 612]]), pdfInfo(pdf.file));
    await page.selectOption('#pdf-size', 'fit');
    await page.selectOption('#pdf-margin', 'none');
    check(`${lang} pdf: orientation is disabled for "fit to image"`, await page.isDisabled('#pdf-orientation'));
    pdf = await download(page, '[data-create]');
    if (rendering) check(`${lang} pdf: page matches the image`, JSON.stringify(pdfInfo(pdf.file)) === JSON.stringify([[225, 225], [150, 300], [240, 120]]), pdfInfo(pdf.file));
    // WebKit では撮影機能が挿入するスタイルが CSP の記録に残るため、画面の撮影は Chromium だけ
    if (TYPE === 'chromium') await page.screenshot({ path: shot(`image-pdf-${lang}-${TYPE}.png`), fullPage: true });
    await page.click('#tool-image-to-pdf [data-clear]');
    check(`${lang} pdf: remove all`, (await names(page)).length === 0 && await page.isHidden('#tool-image-to-pdf [data-panel]'));
    await ctx.close();

    /* ---------- 画像圧縮 ---------- */
    ({ ctx, page } = await open(at(prefix + 'compress-image/'), errors, requests));
    const webp = await page.evaluate(() => document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'));
    check(`${lang} compress: WebP option matches browser support`, await page.$eval('#cmp-format option[value="image/webp"]', (o) => o.disabled) === !webp);
    check(`${lang} compress: note that the format may change is shown`, (await page.textContent('[data-i18n="cmp.format.note"]')).includes(lang === 'ja' ? '形式が変わることがあります' : 'may change the format') && await page.isVisible('[data-i18n="cmp.format.note"]'));
    const finished = () => page.waitForFunction(() => { const z = document.querySelector('[data-zip]'); return z && !z.disabled; }, null, { timeout: 90000 });
    const sizes = () => page.$$eval('.cmp-sizes', (l) => l.map((e) => e.textContent));
    await page.setInputFiles('[data-file-input]', [F.noise, F.noisePng, F.alpha]);
    await finished();
    const q75 = await download(page, '.cmp-item:nth-child(1) .cmp-actions .btn-copy >> nth=1');
    check(`${lang} compress: one file downloads as -min.jpg`, q75.name === 'noise-min.jpg' && q75.data[0] === 0xFF && q75.data.length < F.noise.buffer.length, [q75.name, q75.data.length]);
    await page.fill('#cmp-quality', '40');
    await page.waitForFunction(() => /40/.test((document.querySelector('.cmp-note') || {}).textContent || ''), null, { timeout: 60000 });
    await finished();
    const q40 = await download(page, '.cmp-item:nth-child(1) .cmp-actions .btn-copy >> nth=1');
    check(`${lang} compress: lower quality makes a smaller file`, q40.data.length < q75.data.length, [q40.data.length, q75.data.length]);

    for (const kb of [500, 200, 100]) {
      await page.selectOption('#cmp-target', String(kb));
      await finished();
      const got = [];
      for (let i = 1; i <= 3; i++) got.push((await download(page, `.cmp-item:nth-child(${i}) .cmp-actions .btn-copy >> nth=1`)).data.length);
      check(`${lang} compress: every file is ${kb} KB or less`, got.every((n) => n <= kb * 1000), got);
      check(`${lang} compress: ${kb} KB target is not needlessly small`, got[0] > kb * 1000 * 0.6, got);
    }
    check(`${lang} compress: quality slider is hidden with a target size`, await page.isHidden('[data-quality]'));
    check(`${lang} compress: before → after sizes are shown`, (await sizes()).every((s) => s.includes('→')), await sizes());

    // 前後の比較
    await page.click('.cmp-item:nth-child(1) .cmp-actions .btn-copy >> nth=0');
    await page.waitForFunction(() => [...document.querySelectorAll('.compare-frame img')].every((i) => i.complete && i.naturalWidth > 0));
    check(`${lang} compress: before / after comparison is shown`, await page.isVisible('[data-compare]'));
    await page.fill('#cmp-position', '20');
    check(`${lang} compress: divider moves`, /80%/.test(await page.$eval('[data-compare-before]', (e) => e.style.clipPath)));
    await page.check('#cmp-zoom');
    check(`${lang} compress: original-size view`, await page.$eval('[data-compare-frame]', (e) => e.getBoundingClientRect().width) === 1600);
    check(`${lang} compress: zoom does not widen the page`, await overflow(page) <= 0, await overflow(page));
    await page.uncheck('#cmp-zoom');

    const zip = await download(page, '[data-zip]');
    check(`${lang} compress: ZIP is saved`, zip.name === 'images-compressed.zip' && zip.data.readUInt32LE(0) === 0x04034b50);
    if (has('unzip')) {
      const list = execFileSync('unzip', ['-Z1', zip.file]).toString().trim().split('\n');
      let ok = true;
      try { execFileSync('unzip', ['-tq', zip.file]); } catch (e) { ok = false; }
      check(`${lang} compress: ZIP passes the integrity test and holds 3 files`, ok && list.length === 3 && list.every((n) => /-min\.|alpha\.png/.test(n)), list);
    }

    await page.selectOption('#cmp-target', 'custom');
    await page.fill('#cmp-custom', '5');
    check(`${lang} compress: invalid custom size shows an error`, (await page.textContent('#cmp-custom-err')).length > 0 && await page.isDisabled('[data-zip]'));
    await page.fill('#cmp-custom', '50');
    await finished();
    const c50 = await download(page, '.cmp-item:nth-child(1) .cmp-actions .btn-copy >> nth=1');
    check(`${lang} compress: custom 50 KB`, c50.data.length <= 50000, c50.data.length);
    await page.fill('#cmp-custom', '60 KB');
    await finished();
    check(`${lang} compress: custom size may include the unit`, (await page.textContent('#cmp-custom-err')) === '' && (await download(page, '.cmp-item:nth-child(1) .cmp-actions .btn-copy >> nth=1')).data.length <= 60000, await page.textContent('#cmp-custom-err'));

    await page.setInputFiles('[data-file-input]', [F.text, F.heic]);
    await page.waitForFunction(() => document.querySelectorAll('[data-file-errors] li').length === 2);
    check(`${lang} compress: unsupported files get errors and the list is kept`, await page.$$eval('.cmp-item', (l) => l.length) === 3);
    if (TYPE === 'chromium') await page.screenshot({ path: shot(`image-compress-${lang}-${TYPE}.png`), fullPage: true });
    await page.click('.cmp-item:nth-child(1) .thumb-btn--remove');
    check(`${lang} compress: remove one`, await page.$$eval('.cmp-item', (l) => l.length) === 2);
    await page.click('#tool-compress-image [data-clear]');
    check(`${lang} compress: remove all`, await page.isHidden('#tool-compress-image [data-panel]'));
    await ctx.close();

    /* ---------- 圧縮すると大きくなる場合 ---------- */
    ({ ctx, page } = await open(at(prefix + 'compress-image/'), errors, requests));
    // 1px ごとの市松模様: PNG はとても小さいが、JPG にすると大きくなる
    const tiny = Buffer.from((await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 800; c.height = 600;
      const g = c.getContext('2d'); const d = g.createImageData(800, 600);
      for (let i = 0; i < d.data.length; i += 4) { const v = ((i / 4) % 800 + Math.floor(i / 3200)) % 2 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1];
    })), 'base64');
    const note = () => page.textContent('.cmp-note');
    const done = () => page.waitForFunction(() => !document.querySelector('[data-zip]').disabled, null, { timeout: 60000 });
    await page.setInputFiles('[data-file-input]', [{ name: 'tiny.png', mimeType: 'image/png', buffer: tiny }]);
    await done();
    const kept = await download(page, '.cmp-actions .btn-copy >> nth=1');
    check(`${lang} larger: automatic keeps the original file and says so`, kept.name === 'tiny.png' && kept.data.equals(tiny) && (await note()).includes(lang === 'ja' ? '大きくなるため、元のファイルのまま' : 'would make it larger'), [kept.name, kept.data.length, await note()]);
    const exif = lang === 'ja' ? '位置情報など）が含まれる場合は、そのまま残ります' : 'any location or camera data stays';
    check(`${lang} larger: the kept result says camera data remains`, (await note()).includes(exif), await note());
    await page.selectOption('#cmp-format', 'image/jpeg');
    await done();
    check(`${lang} larger: a recompressed result has no camera-data warning`, !(await note()).includes(exif), await note());
    const forced = await download(page, '.cmp-actions .btn-copy >> nth=1');
    check(`${lang} larger: a chosen format is converted with a warning`, forced.name === 'tiny-min.jpg' && forced.data[0] === 0xFF && forced.data.length > tiny.length && (await note()).includes(lang === 'ja' ? '元のファイルより大きくなりました' : 'larger than the original'), [forced.name, forced.data.length, tiny.length, await note()]);
    await ctx.close();

    /* ---------- 圧縮が終わらない場合は時間切れを表示する ---------- */
    ({ ctx, page } = await open(at(prefix + 'compress-image-100kb/'), errors, requests));
    await page.clock.install();
    await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = function () {}; });
    await page.setInputFiles('[data-file-input]', [F.noise]);
    await page.waitForFunction(() => /圧縮しています|Compressing/.test(document.querySelector('.cmp-note')?.textContent || ''));
    await page.clock.fastForward(61000);
    await page.waitForFunction(() => /時間内|in time/.test(document.querySelector('.cmp-note').textContent), null, { timeout: 10000 }).catch(() => {});
    check(`${lang} timeout: an error replaces “compressing”`, /時間内|in time/.test(await page.textContent('.cmp-note')), await page.textContent('.cmp-note'));
    await ctx.close();

    /* ---------- 画面の更新でエラーが起きても、後の画像は圧縮する ---------- */
    const faults = [];
    ({ ctx, page } = await open(at(prefix + 'compress-image/'), faults, requests));
    // 1 枚目の大きさの表示が、追加と圧縮開始のあと（圧縮の完了時から）失敗し続けるようにする
    await page.evaluate((size) => {
      const original = window.SmartImage.formatBytes;
      let calls = 0;
      window.SmartImage.formatBytes = (n) => { if (n === size && ++calls > 2) throw new Error('injected'); return original(n); };
    }, F.noise.buffer.length);
    await page.setInputFiles('[data-file-input]', [F.noise, F.alpha]);
    await page.waitForFunction(() => /→/.test(document.querySelectorAll('.cmp-sizes')[1]?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
    const rows = await page.$$eval('.cmp-item', (l) => l.map((e) => e.querySelector('.cmp-sizes').textContent + ' | ' + e.querySelector('.cmp-note').textContent));
    check(`${lang} fault: the next image is still compressed`, rows[1].includes('→'), rows);
    check(`${lang} fault: the failed row does not stay “compressing”`, !/圧縮しています|順番を待って|Compressing|Waiting/.test(rows[0]), rows);
    await ctx.close();

    /* ---------- 目標サイズ別ページ ---------- */
    for (const [size, kb] of [['100kb', '100'], ['200kb', '200'], ['500kb', '500'], ['1mb', '1000'], ['2mb', '2000'], ['3mb', '3000']]) {
      ({ ctx, page } = await open(at(prefix + `compress-image-${size}/`), errors, requests));
      check(`${lang} ${size} page: preset is selected`, await page.inputValue('#cmp-target') === kb);
      check(`${lang} ${size} page: heading and current link`, (await page.textContent('h1')).includes(size.toUpperCase().replace('MB', lang === 'en' ? ' MB' : 'MB').replace('KB', lang === 'en' ? ' KB' : 'KB')) && (await page.textContent('.preset-link[aria-current=page]')).includes(size.toUpperCase().replace('MB', lang === 'en' ? ' MB' : 'MB').replace('KB', lang === 'en' ? ' KB' : 'KB')));
      await page.setInputFiles('[data-file-input]', [F.noise]);
      await page.waitForFunction(() => !document.querySelector('[data-zip]').disabled, null, { timeout: 90000 });
      const d = await download(page, '.cmp-actions .btn-copy >> nth=1');
      check(`${lang} ${size} page: output is within ${size}`, d.data.length <= +kb * 1000, d.data.length);
      const other = await page.getAttribute(`a.lang-btn[lang="${lang === 'ja' ? 'en' : 'ja'}"]`, 'href');
      check(`${lang} ${size} page: language link goes to the same page`, other === (lang === 'ja' ? '/en' : '') + `/compress-image-${size}/`, other);
      await ctx.close();
    }

    /* ---------- 画面の幅（スマートフォン・iPad） ---------- */
    for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [820, 1180], [1024, 768]]) {
      for (const tool of ['image-to-pdf', 'compress-image']) {
        ({ ctx, page } = await open(at(prefix + tool + '/'), errors, requests, { width: w, height: h }));
        await page.setInputFiles('[data-file-input]', [F.photo, F.alpha, { ...F.web, name: 'a-very-long-file-name-'.repeat(6) + '.webp' }]);
        await page.waitForFunction(() => document.querySelectorAll('.thumb, .cmp-item').length === 3);
        if (tool === 'compress-image') {
          await page.waitForFunction(() => !document.querySelector('[data-zip]').disabled, null, { timeout: 60000 });
          await page.waitForSelector('[data-compare]:not([hidden])');
        }
        check(`${lang} ${tool} ${w}px: no horizontal scroll`, await overflow(page) <= 0, await overflow(page));
        const small = await page.$$eval('.thumb-btn, .cmp-actions button, .preset-link, .tool select, .tool-link', (l) => l.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 39).map((e) => e.className + ' ' + Math.round(e.getBoundingClientRect().height)));
        check(`${lang} ${tool} ${w}px: tap targets are at least 40px`, small.length === 0, small);
        if (TYPE === 'chromium' && (w === 390 || w === 820)) await page.screenshot({ path: shot(`image-${tool}-${lang}-${w}-${TYPE}.png`), fullPage: true });
        await ctx.close();
      }
    }

    check(`${lang}: no page errors / console errors / CSP violations`, errors.length === 0, errors);
    const external = requests.filter((u) => !u.startsWith(origin) && !u.startsWith('blob:') && !u.startsWith('data:'));
    check(`${lang}: no external requests`, external.length === 0, external);
  }

  /* ---------- 比較ページ（日本語のみ） ---------- */
  for (const [dir, tool] of [['alternatives/ilovepdf/', 'image-to-pdf'], ['alternatives/tinypng/', 'compress-image']]) {
    const errors = [];
    const requests = [];
    for (const width of [1280, 390, 320]) {
      const { ctx, page } = await open(at(dir), errors, requests, { width, height: 800 });
      check(`${dir} ${width}px: 3 promises above the file area`, await page.$$eval('.promises li', (l) => l.length) === 3
        && await page.evaluate(() => document.querySelector('.promises').getBoundingClientRect().bottom <= document.querySelector('[data-drop]').getBoundingClientRect().top));
      await page.setInputFiles('[data-file-input]', [F.photo, F.alpha]);
      await page.waitForFunction(() => document.querySelectorAll('.thumb, .cmp-item').length === 2);
      if (tool === 'compress-image') await page.waitForFunction(() => !document.querySelector('[data-zip]').disabled, null, { timeout: 60000 });
      const d = await download(page, tool === 'compress-image' ? '[data-zip]' : '[data-create]');
      check(`${dir} ${width}px: the tool works on this page`, d.data.length > 100 && d.name === (tool === 'compress-image' ? 'images-compressed.zip' : 'images.pdf'), d.name);
      check(`${dir} ${width}px: no horizontal scroll`, await overflow(page) <= 0, await overflow(page));
      if (TYPE === 'chromium' && width !== 320) await page.screenshot({ path: shot(`alt-${tool}-${width}.png`), fullPage: true });
      await ctx.close();
    }
    check(`${dir}: no errors`, errors.length === 0, errors);
    check(`${dir}: no external requests`, requests.every((u) => u.startsWith(origin) || u.startsWith('blob:') || u.startsWith('data:')), requests);
  }

  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  C.done();
})();
