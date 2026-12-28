/**
 * E2E: 使い方ガイド・FAQ（SEO コンテンツ）の表示・見出し構造・日英のページ・操作
 * 実行: node tests/e2e/run.js content.e2e.js   （公開サイト: node tests/e2e/run.js --live content.e2e.js）
 *
 * ガイドと FAQ は、それぞれのツールのページ（/percent/ /text-counter/ /days/ /loan/ /qr-code/ と英語の /en/…）に載せる。
 */
'use strict';
const TABLE_GUIDES = ['percent', 'days']; // 早見表の見出しが 1 つ多いガイド
const { chromium, devices } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { BASE_URL, createChecker, watch } = require('./lib');

const C = createChecker('content');
const check = C.check;
const ROOT = path.join(__dirname, '..', '..');
const I18N = (() => { const g = {}; new Function('self', fs.readFileSync(path.join(ROOT, 'js/i18n.js'), 'utf8')).call(g, g); return g.SmartI18n; })();
const at = (p) => new globalThis.URL(p, BASE_URL).href;
// ツールのページ: [ガイドの id, ページのパス]
const TOOLS = [['percent', 'percent/'], ['text', 'text-counter/'], ['days', 'days/'], ['loan', 'loan/'], ['qr', 'qr-code/'], ['pdf', 'image-to-pdf/'], ['compress', 'compress-image/']];
const prefix = (lang) => (lang === 'en' ? 'en/' : '');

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
    for (const lang of ['ja', 'en']) {
      // トップページ: ガイドは載せず、各ツールへのリンクだけ
      await page.goto(at(prefix(lang)));
      const hub = await outline(page, false);
      check(`noJS ${lang} hub: one h1, no skipped levels`, hub.filter((h) => h.level === 1).length === 1 && noSkip(hub), hub);
      check(`noJS ${lang} hub: no guide on the hub`, (await page.$$('.guide')).length === 0);
      for (const [id, p] of TOOLS) {
        await page.goto(at(prefix(lang) + p));
        const all = await outline(page, false);
        check(`noJS ${lang} ${id}: exactly one h1`, all.filter((h) => h.level === 1).length === 1, all);
        check(`noJS ${lang} ${id}: heading levels never skip`, noSkip(all), all);
        const vis = await outline(page, true);
        check(`noJS ${lang} ${id}: visible headings never skip`, noSkip(vis), vis);
        const s = await page.evaluate((gid) => {
          const sec = document.getElementById('guide-' + gid);
          if (!sec) return null;
          return {
            others: ['percent', 'text', 'days', 'loan', 'qr', 'pdf', 'compress'].filter((x) => x !== gid && document.getElementById('guide-' + x)).length,
            visible: sec.getClientRects().length > 0 && !sec.closest('[hidden]'),
            h2: sec.querySelectorAll('h2').length, h3: [...sec.querySelectorAll('h3')].map((h) => h.textContent),
            steps: sec.querySelectorAll('.guide-steps li').length,
            examples: [...sec.querySelectorAll('.guide-example')].filter((e) => e.querySelector('dt').textContent.trim() && e.querySelector('dd').textContent.trim()).length,
            faq: [...sec.querySelectorAll('.faq .faq-item')].filter((d) => d.querySelector('dt').textContent.trim() && d.querySelector('dd').textContent.trim().length > 20 && d.querySelector('dd').getClientRects().length > 0).length
          };
        }, id);
        check(`noJS ${lang} ${id}: guide exists, visible, only this tool's guide`, s && s.visible && s.others === 0, s);
        check(`noJS ${lang} ${id}: guide headings (how to / examples / table / FAQ)`, s && s.h2 === 1 && s.h3.length === (TABLE_GUIDES.includes(id) ? 4 : 3) && s.h3[0] === I18N[lang]['guide.' + id + '.2'] && s.h3[s.h3.length - 1] === I18N[lang]['guide.' + id + '.6'] && (!TABLE_GUIDES.includes(id) || s.h3[2] === I18N[lang]['guide.' + id + '.8']), s);
        check(`noJS ${lang} ${id}: steps, >=4 examples, >=5 FAQ with answers`, s && s.steps >= 3 && s.examples >= 4 && s.faq >= 5, s);
        // 表示文言はそのページの言語（JavaScript なしでも）
        const pairs = await page.$$eval('[data-i18n],[data-i18n-html]', (e) => e.map((x) => [x.getAttribute('data-i18n') || x.getAttribute('data-i18n-html'), x.hasAttribute('data-i18n-html') ? x.innerHTML : x.textContent]));
        const wrong = pairs.filter(([k, v]) => v !== I18N[lang][k]).map(([k]) => k);
        check(`noJS ${lang} ${id}: every text is in ${lang}`, pairs.length > 40 && wrong.length === 0, wrong);
        check(`noJS ${lang} ${id}: quick-tip card title`, (await page.textContent('.info-title[data-i18n="about.title"]')) === I18N[lang]['about.title']);
        check(`noJS ${lang} ${id}: no <details> in the guide`, (await page.$$('.guide details')).length === 0);
      }
    }
    // FAQ の回答は操作しなくても表示されている（開閉式にしない）
    await page.goto(at('days/'));
    const faqText = await page.evaluate(() => document.querySelector('#guide-days .faq-item dd').textContent);
    check('noJS: FAQ answers are visible in the HTML', faqText.includes('開始日と終了日の両方を含めて'), faqText);
    await page.goto(at('en/text-counter/'));
    check('noJS en: FAQ in English', (await page.textContent('#guide-text .faq-item dd')) === I18N.en['guide.text.7.0.a']);
    check('noJS en: no Japanese in guide headings and steps (examples may quote Japanese)', !(await page.evaluate(() => /[぀-ヿ一-鿿]/.test([...document.querySelectorAll('.guide h2,.guide h3,.guide .guide-steps')].map((e) => e.textContent).join('')))));
    await ctx.close();
  }

  /* ---------- JavaScript 有り：FAQ 操作・長文・ガイドの例と同じ結果 ---------- */
  {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    watch(page, errors);
    for (const lang of ['ja', 'en']) {
      for (const [id, p] of TOOLS) {
        await page.goto(at(prefix(lang) + p));
        const pairs = await page.$$eval('[data-i18n^="guide."],[data-i18n-html^="guide."]', (e) => e.map((x) => [x.getAttribute('data-i18n') || x.getAttribute('data-i18n-html'), x.hasAttribute('data-i18n-html') ? x.innerHTML : x.textContent]));
        const wrong = pairs.filter(([k, v]) => v !== I18N[lang][k]).map(([k]) => k);
        check(`JS ${lang} ${id}: guide text unchanged by scripts`, pairs.length > 20 && wrong.length === 0, wrong);
        const o = await outline(page, true);
        check(`JS ${lang} ${id}: visible headings never skip`, noSkip(o) && o.filter((h) => h.level === 1).length === 1, o);
      }
    }
    // ガイドを読んだりクリックしたりしても、URL・タイトルが変わらない
    await page.goto(at('days/'));
    const before = [page.url(), await page.title()];
    for (const s of await page.$$('.faq-item dt')) await s.click();
    check('clicking guide content keeps URL and title', page.url() === before[0] && (await page.title()) === before[1] && await page.isVisible('#tool-days'));
    // 回帰テスト: 長文（10 万文字）を貼り付けて全選択→削除しても遅くならない
    await page.goto(at('text-counter/'));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate((t) => navigator.clipboard.writeText(t), '長文テスト Long text 😀\n'.repeat(5600));
    await page.focus('#text-input');
    await page.keyboard.press('ControlOrMeta+V');
    await page.waitForFunction(() => document.querySelector('[data-count=newlines]').textContent === '5,600', null, { timeout: 15000 });
    const t0 = Date.now();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('Delete');
    await page.waitForFunction(() => document.querySelector('[data-count=chars]').textContent === '0', null, { timeout: 15000 }).catch(() => {});
    const delMs = Date.now() - t0;
    check('100k-char select-all + delete stays fast (< 2s)', delMs < 2000, delMs);
    // 計算機能は従来どおり（ガイドの例と同じ値）
    await page.goto(at('percent/'));
    await page.click('#tab-discount');
    await page.fill('#discount-price', '2980'); await page.fill('#discount-rate', '30'); await page.press('#discount-rate', 'Enter');
    check('tool result matches guide example (2,980 30% off)', (await page.textContent('#panel-discount [data-out=main]')) === '2,086' && (await page.textContent('#panel-discount [data-out=saved]')) === '894');
    await page.goto(at('days/'));
    await page.click('#days-tab-business');
    await page.fill('#days-business-start', '2026-12-28'); await page.fill('#days-business-end', '2027-01-08');
    check('tool result matches guide example (year-end 9 business days)', (await page.textContent('#days-panel-business [data-out=main]')) === '9営業日');
    await page.goto(at('text-counter/'));
    await page.fill('#text-input', 'こんにちは、世界！');
    await page.waitForTimeout(150);
    check('tool result matches guide example (9 characters)', (await page.textContent('[data-count=chars]')) === '9');
    await ctx.close();
  }

  /* ---------- モバイル・画面幅（8 ページ × 280〜1920px） ---------- */
  {
    const bad = [];
    const pages = [''].concat(TOOLS.map((t) => t[1]));
    for (const w of [280, 320, 360, 390, 414, 768, 1024, 1280, 1440, 1920]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: 'ja-JP' });
      const page = await ctx.newPage();
      watch(page, errors);
      for (const lang of ['ja', 'en']) {
        for (const p of pages) {
          await page.goto(at(prefix(lang) + p));
          const r = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            wide: [...document.querySelectorAll('.guide *, .tool-card-list *, .breadcrumb *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).length
          }));
          if (r.overflow || r.wide) bad.push(w + ' /' + prefix(lang) + p + ' ' + JSON.stringify(r));
        }
      }
      await ctx.close();
    }
    check('all tool pages fit every width 280–1920 (ja/en)', bad.length === 0, bad);
    for (const dev of ['iPhone SE', 'Pixel 7']) {
      const ctx = await browser.newContext({ ...devices[dev], locale: 'ja-JP' });
      const page = await ctx.newPage();
      watch(page, errors);
      await page.goto(at('days/'));
      const faqVisible = await page.$$eval('#guide-days .faq-item dd', (e) => e.every((x) => x.getClientRects().length > 0));
      check(`${dev}: FAQ answers visible without tapping`, faqVisible);
      const fs16 = await page.$eval('#guide-days .faq-item dd', (e) => parseFloat(getComputedStyle(e).fontSize));
      check(`${dev}: guide text readable (>= 14px)`, fs16 >= 14, fs16);
      await ctx.close();
    }
  }

  /* ---------- 不具合のご連絡（全ページのフッター） ---------- */
  {
    const pages = ['ja', 'en'].flatMap((lang) => ['', ...TOOLS.map((x) => x[1])].map((p) => [lang, prefix(lang) + p]).concat([[lang, lang === 'en' ? 'privacy-en.html' : 'privacy.html']]));
    const styles = new Set();
    for (const w of [320, 1280]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: 'ja-JP' });
      const page = await ctx.newPage();
      watch(page, errors);
      for (const [lang, p] of pages) {
        await page.goto(at(p));
        // 同意の欄を閉じると、フッターの案内が隠れずに押せる
        const reject = page.locator('#consent-banner [data-consent-reject]');
        if (await reject.isVisible()) await reject.click();
        const link = page.locator('.site-footer .footer-report a');
        await link.scrollIntoViewIfNeeded();
        const r = await link.evaluate((a) => {
          const box = a.closest('.footer-report');
          const b = a.getBoundingClientRect();
          const cs = getComputedStyle(a);
          return {
            href: a.getAttribute('href'), text: a.textContent, label: box.querySelector('span').textContent, note: box.querySelector('p:last-child').textContent,
            onTop: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === a, height: b.height,
            fits: document.documentElement.scrollWidth <= window.innerWidth && [box, ...box.querySelectorAll('*')].every((e) => { const q = e.getBoundingClientRect(); return q.left >= 0 && q.right <= window.innerWidth; }),
            style: [cs.color, cs.fontSize, cs.textDecorationLine].join('|')
          };
        });
        styles.add(r.style);
        check(`report ${w} /${p}: same contact and wording in ${lang}`, r.href === 'mailto:support@quanteraonline.com' && r.text === 'support@quanteraonline.com' && r.label === I18N[lang]['footer.report'] && r.note === I18N[lang]['footer.reportNote'], r);
        check(`report ${w} /${p}: clickable, not covered, fits the width`, r.onTop && r.height >= 32 && r.fits, r);
      }
      await ctx.close();
    }
    check('report: same style on every page', styles.size === 1, [...styles]);
  }

  check('no console errors / warnings', errors.length === 0, errors);
  await browser.close();
  C.done();
})();
