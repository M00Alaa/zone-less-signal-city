// Renders the Signal City hero overview to static posters (shown on phones before the 3D loads,
// and to reduced-motion / no-WebGL visitors). Needs a running static server of dist/ and Playwright.
// Usage: node scripts/make-posters.mjs http://localhost:4377 /path/to/playwright/index.mjs
import { mkdirSync } from 'node:fs';
const [base = 'http://localhost:4377', pw = 'playwright'] = process.argv.slice(2);
const { chromium } = await import(pw);
const out = new URL('../public/images/city/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const lang of ['en', 'ar'])
  for (const theme of ['dark', 'light'])
    for (const [vp, w, h, dpr] of [['d', 1440, 900, 1], ['m', 390, 844, 1.5]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
      await ctx.addInitScript((t) => { localStorage.setItem('zl:intro', '1'); localStorage.setItem('zl:theme', t); }, theme);
      const page = await ctx.newPage();
      await page.goto(`${base}${lang === 'ar' ? '/ar' : '/'}?city=1&nointro`, { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: 'main,.site-header,.site-footer,.c-hud,.c-ctrl,.city-loader{visibility:hidden!important}.city-stage{visibility:visible!important}.city-stage .city-scrim,.city-stage .city-poster{visibility:hidden!important}' });
      await page.waitForFunction(() => document.querySelector('.city-stage')?.classList.contains('is-live') && window.__city?.intro >= 1, null, { timeout: 120000 });
      await page.waitForFunction(() => window.__city.settle < 0.05, null, { timeout: 90000, polling: 300 }).catch(() => {});
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}poster-${lang}-${theme}-${vp}.png` });
      await ctx.close();
      console.log('poster', lang, theme, vp);
    }
await browser.close();
