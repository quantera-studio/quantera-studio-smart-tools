/**
 * E2E: 使い方ガイド・FAQ（SEO コンテンツ）の表示・見出し構造・日英切り替え・操作
 * 実行: node tests/e2e/run.js content.e2e.js   （公開サイト: node tests/e2e/run.js --live content.e2e.js）
 */
'use strict';
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { BASE_URL: URL, createChecker, watch } = require('./lib');

const C = createChecker('content');
const check = C.check;
const ROOT = path.join(__dirname, '..', '..');
const I18N = (() => { const g = {}; new Function('self', fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8')).call(g, g); return g.SmartI18n; })();
const TOOLS = ['percent', 'text', 'days'];

/** 見出し（h1〜h6）の一覧。visibleOnly なら表示中のものだけ */
const outline = (page, visibleOnly) => page.evaluate((v) => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
  .filter((h) => !v || h.getClientRects().length > 0)
  .map((h) => ({ level: Number(h.tagName[1]), text: h.textContent.trim() })), visibleOnly);
/** 見出しの階層が飛んでいない（h1 の次に h3 など）こと */
const noSkip = (list) => list.every((h, i) => i === 0 ? h.level === 1 : h.level <= list[i - 1].level + 1);

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  /* ---------- JavaScript 無し（検索エンジンが最初に読む HTML） ---------- */
  {
    const ctx = await browser.newContext({ javaScriptEnabled: false, locale: 'ja-JP' });
    const page = await ctx.newPage();
    await page.goto(URL);
    const all = await outline(page, false);
    check('noJS: exactly one h1', all.filter((h) => h.level === 1).length === 1, all);
    check('noJS: heading levels never skip (all headings in DOM order)', noSkip(all), all);
    const vis = await outline(page, true);
    check('noJS: visible headings never skip', noSkip(vis), vis);
    for (const t of TOOLS) {
      const s = await page.evaluate((id) => {
        const sec = document.getElementById('guide-' + id);
        if (!sec) return null;
        return {
          visible: sec.getClientRects().length > 0 && !sec.closest('[hidden]'),
          h2: sec.querySelectorAll('h2').length, h3: [...sec.querySelectorAll('h3')].map((h) => h.textContent),
          steps: sec.querySelectorAll('.guide-steps li').length,
          examples: [...sec.querySelectorAll('.guide-example')].filter((e) => e.querySelector('dt').textContent.trim() && e.querySelector('dd').textContent.trim()).length,
          faq: [...sec.querySelectorAll('.faq .faq-item')].filter((d) => d.querySelector('dt').textContent.trim() && d.querySelector('dd').textContent.trim().length > 20 && d.querySelector('dd').getClientRects().length > 0).length,
          text: sec.textContent.replace(/\s+/g, ' ').length
        };
      }, t);
      check(`noJS: guide-${t} exists and is visible`, s && s.visible, s);
      check(`noJS: guide-${t} has h2 + 3 h3 (使い方 / 例 / よくある質問)`, s && s.h2 === 1 && s.h3.length === 3 && s.h3[0] === '使い方' && s.h3[2] === 'よくある質問', s);
      check(`noJS: guide-${t} has steps, >=4 examples, >=5 FAQ with answers`, s && s.steps >= 3 && s.examples >= 4 && s.faq >= 5, s);
    }
    // FAQ の回答は操作しなくても表示されている（開閉式にしない）
    const faqText = await page.evaluate(() => document.querySelector('#guide-days .faq-item dd').textContent);
    check('noJS: FAQ answers are visible in the HTML', faqText.includes('開始日と終了日の両方を含めて'), faqText);
    check('noJS: no <details> in the guide', (await page.$$('.guide details')).length === 0);
    // 既存カードの見出しは「使い方のポイント」（ガイドの「使い方」と重複しない）
    check('noJS: quick-tip cards renamed', (await page.$$eval('.info-title[data-i18n="about.title"]', (e) => e.map((x) => x.textContent))).every((t) => t === '使い方のポイント'));
    await ctx.close();
  }

  /* ---------- JavaScript 有り：日本語・英語、ツール切り替え、FAQ 操作 ---------- */
  {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    watch(page, errors);
    await page.goto(URL);
    const guideTexts = () => page.$$eval('[data-i18n^="guide."],[data-i18n-html^="guide."]', (e) => e.map((x) => [x.getAttribute('data-i18n') || x.getAttribute('data-i18n-html'), x.hasAttribute('data-i18n-html') ? x.innerHTML : x.textContent]));
    const matches = (pairs, lang) => pairs.filter(([k, v]) => v !== I18N[lang][k]).map(([k]) => k);
    let pairs = await guideTexts();
    check('JS ja: every guide element shows the ja text', pairs.length > 80 && matches(pairs, 'ja').length === 0, matches(pairs, 'ja'));
    for (const tool of ['percent', 'text-counter', 'days']) {
      await page.click(`[data-tool-link=${tool}]`);
      const vis = await page.evaluate(() => ['percent', 'text', 'days'].map((id) => document.getElementById('guide-' + id).getClientRects().length > 0));
      check(`JS: all 3 guides visible while ${tool} is selected`, vis.every(Boolean), vis);
      const o = await outline(page, true);
      check(`JS: visible headings never skip (${tool})`, noSkip(o) && o.filter((h) => h.level === 1).length === 1, o);
    }
    // 英語に切り替え
    await page.click('.lang-btn[data-lang=en]');
    pairs = await guideTexts();
    check('JS en: every guide element switches to English', matches(pairs, 'en').length === 0, matches(pairs, 'en'));
    check('JS en: FAQ in English', (await page.textContent('#guide-text .faq-item dd')) === I18N.en['guide.text.7.0.a']);
    check('JS en: guide heading in English', (await page.textContent('#guide-percent-title')) === I18N.en['guide.percent.0']);
    check('JS en: quick tips heading', (await page.textContent('.info-title[data-i18n="about.title"]:not([hidden])')) === 'Quick tips' || (await page.$$eval('.info-title[data-i18n="about.title"]', (e) => e[0].textContent)) === 'Quick tips');
    check('JS en: no Japanese left in guide headings and steps (examples may quote Japanese)', !(await page.evaluate(() => /[぀-ヿ一-鿿]/.test([...document.querySelectorAll('.guide h2,.guide h3,.guide .guide-steps')].map((e) => e.textContent).join('')))));
    await page.click('.lang-btn[data-lang=ja]');
    pairs = await guideTexts();
    check('JS ja again: guide back to Japanese', matches(pairs, 'ja').length === 0);
    // ガイドを読んだりクリックしたりしても、ツール・URL・タイトルが変わらない
    await page.click('[data-tool-link=days]');
    const before = [page.url(), await page.title()];
    for (const s of await page.$$('.faq-item dt')) await s.click();
    check('clicking guide content keeps tool, URL and title', page.url() === before[0] && (await page.title()) === before[1] && await page.isVisible('#tool-days'));
    // 回帰テスト: 長文（10 万文字）を貼り付けて全選択→削除しても遅くならない
    // （FAQ を閉じた <details> にしていた試作では 8 秒以上かかったため、その再発を検出する）
    await page.click('[data-tool-link=text-counter]');
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate((t) => navigator.clipboard.writeText(t), '長文テスト Long text 😀\n'.repeat(5600));
    await page.focus('#text-input');
    await page.keyboard.press('ControlOrMeta+V');
    await page.waitForFunction(() => document.querySelector('[data-count=newlines]').textContent === '5,600', null, { timeout: 15000 });
    let t0 = Date.now();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await page.waitForFunction(() => document.querySelector('[data-count=chars]').textContent === '0', null, { timeout: 15000 }).catch(() => {});
    const delMs = Date.now() - t0;
    check('100k-char select-all + delete stays fast (< 2s)', delMs < 2000, delMs);
    // 計算機能は従来どおり（ガイドの例と同じ値）
    await page.click('[data-tool-link=percent]');
    await page.click('#tab-discount');
    await page.fill('#discount-price', '2980'); await page.fill('#discount-rate', '30'); await page.press('#discount-rate', 'Enter');
    check('tool result matches guide example (2,980 30% off)', (await page.textContent('#panel-discount [data-out=main]')) === '2,086' && (await page.textContent('#panel-discount [data-out=saved]')) === '894');
    await page.click('[data-tool-link=days]');
    await page.click('#days-tab-business');
    await page.fill('#days-business-start', '2026-12-28'); await page.fill('#days-business-end', '2027-01-08');
    check('tool result matches guide example (year-end 9 business days)', (await page.textContent('#days-panel-business [data-out=main]')) === '9営業日');
    await page.click('[data-tool-link=text-counter]');
    await page.fill('#text-input', 'こんにちは、世界！');
    await page.waitForTimeout(150);
    check('tool result matches guide example (9 characters)', (await page.textContent('[data-count=chars]')) === '9');
    await ctx.close();
  }

  /* ---------- モバイル・画面幅 ---------- */
  {
    const bad = [];
    for (const w of [320, 360, 390, 414, 768, 1024, 1440, 1920]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: 'ja-JP' });
      const page = await ctx.newPage();
      watch(page, errors);
      await page.goto(URL);
      const r = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        wide: [...document.querySelectorAll('.guide *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length
      }));
      if (r.overflow || r.wide) bad.push(w + ':' + JSON.stringify(r));
      await page.click('.lang-btn[data-lang=en]');
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) bad.push(w + ':en');
      await ctx.close();
    }
    check('guide fits every width 320–1920 (ja/en)', bad.length === 0, bad);
    for (const dev of ['iPhone SE', 'Pixel 7']) {
      const ctx = await browser.newContext({ ...devices[dev], locale: 'ja-JP' });
      const page = await ctx.newPage();
      watch(page, errors);
      await page.goto(URL);
      const faqVisible = await page.$$eval('#guide-days .faq-item dd', (e) => e.every((x) => x.getClientRects().length > 0));
      check(`${dev}: FAQ answers visible without tapping`, faqVisible);
      const fs16 = await page.$eval('#guide-days .faq-item dd', (e) => parseFloat(getComputedStyle(e).fontSize));
      check(`${dev}: guide text readable (>= 14px)`, fs16 >= 14, fs16);
      await ctx.close();
    }
  }

  check('no console errors / warnings', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
