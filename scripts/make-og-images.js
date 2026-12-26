#!/usr/bin/env node
/**
 * SMART TOOLS - SNS 共有用の画像（assets/og-ja.png・og-en.png、1200×630）を作る
 *
 *   node scripts/make-og-images.js   （Playwright の Chromium を使う。ツールの追加や文言の変更をしたときだけ実行）
 *
 * 作った画像はコミットします。通常のビルドやテストではこのスクリプトを使いません。
 */
'use strict';
const path = require('node:path');
const { chromium } = require('playwright');

const TEXT = {
  ja: { tagline: '毎日の小さな作業を、もっと簡単に。', note: '無料・登録不要・ブラウザだけで使える', tools: ['パーセント計算', '文字数カウント', '日付計算', 'ローン計算', 'QRコード作成', '画像→PDF', '画像圧縮'] },
  en: { tagline: 'Make everyday tasks a little easier.', note: 'Free, no sign-up, right in your browser', tools: ['Percentage', 'Character Counter', 'Date Calculator', 'Loan Calculator', 'QR Code', 'Image to PDF', 'Image Compressor'] }
};

const html = (t) => `<!DOCTYPE html><meta charset="utf-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; overflow: hidden; display: flex; flex-direction: column; justify-content: center; padding: 0 80px; color: #e8edff;
    font-family: "Inter", "Segoe UI", "IPAPGothic", sans-serif;
    background: radial-gradient(700px 500px at 0% 0%, rgba(34,211,238,.28), transparent 70%), radial-gradient(700px 500px at 100% 100%, rgba(168,85,247,.34), transparent 70%), #050816; }
  .brand { font-size: 84px; font-weight: 800; letter-spacing: .08em; }
  .brand span { background: linear-gradient(90deg, #22d3ee, #3b82f6, #a855f7); -webkit-background-clip: text; color: transparent; }
  .tagline { margin-top: 24px; font-size: 44px; font-weight: 700; }
  .note { margin-top: 14px; font-size: 28px; color: #aab4d6; }
  ul { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 52px; list-style: none; }
  li { padding: 10px 24px; border: 1px solid rgba(148,170,255,.35); border-radius: 999px; background: rgba(20,28,66,.7); font-size: 26px; font-weight: 700; }
</style><p class="brand">SMART <span>TOOLS</span></p><p class="tagline">${t.tagline}</p><p class="note">${t.note}</p><ul>${t.tools.map((x) => '<li>' + x + '</li>').join('')}</ul>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const lang of Object.keys(TEXT)) {
    await page.setContent(html(TEXT[lang]));
    await page.screenshot({ path: path.join(__dirname, '..', 'assets', 'og-' + lang + '.png') });
  }
  await browser.close();
})();
