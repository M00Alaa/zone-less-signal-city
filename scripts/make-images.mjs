// Regenerates og-image-v2.png / og-image-v2.jpg and the favicon PNG set with headless Chromium (Playwright).
// Usage: node scripts/make-images.mjs   (run `npm i -D playwright && npx playwright install chromium` first)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(new URL('scripts/og-image.html', root).href);
await page.evaluate(() => document.fonts.ready);
const ogPng = fileURLToPath(new URL('public/og-image-v2.png', root));
await page.screenshot({ path: ogPng });
// JPEG is produced from the same PNG by a follow-up step (PIL/quality 90) in the portfolio workflow.

const svg = readFileSync(new URL('public/favicon.svg', root), 'utf8');
for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512], ['favicon-32.png', 32], ['favicon-16.png', 16], ['favicon-48.png', 48]]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await p.screenshot({ path: fileURLToPath(new URL(`public/${name}`, root)), omitBackground: true });
  await p.close();
}
await browser.close();
console.log('images generated');
