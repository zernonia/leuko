// The opening, the area pages and the ending: plays each, takes a still of every scene, and checks the keys.
import { createRequire } from 'module';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
const url = process.argv[2] ?? 'http://localhost:4173/';
const shots = '/home/claude/leuko-tests/shots/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const open = async (w = 1280, h = 800) => { const ctx = await browser.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url); await page.waitForFunction(() => window.__leuko && document.querySelector('button.primary:not([disabled])'), null, { timeout: 60000 }); return page; };
const state = (page) => page.evaluate(() => ({ phase: window.__leuko.ui.phase, clip: window.__leuko.ui.clip?.id ?? null, scene: document.querySelector('.clip-scene')?.className.replace('clip-scene scene-', '') ?? null, chapter: !!window.__leuko.ui.chapter, seen: window.__leuko.meta.opening }));

// 1. First Begin plays the opening; stills of each scene; Space moves on; the run starts after the last.
let page = await open();
await page.getByRole('button', { name: 'Begin' }).click();
for (const [name, wait] of [['residents', 3200], ['peace', 3400], ['breach', 5600], ['alarm', 4200]]) {
  await page.waitForTimeout(wait); const s = await state(page); console.log('opening', name, JSON.stringify(s));
  await page.screenshot({ path: `${shots}clip-${name}.png` }); await page.keyboard.press('Space'); await page.waitForTimeout(500);
}
await page.waitForTimeout(900); console.log('after opening:', JSON.stringify(await state(page)));
await page.waitForTimeout(1900); await page.screenshot({ path: `${shots}area-0.png` });
// 2. Area pages for the other areas.
for (const k of [1, 2, 3, 4, 6]) { await page.evaluate((k) => { const g = window.__leuko; g.ui.chapter = null; g.floor = k - 1; g.nextFloor(); }, k); await page.waitForTimeout(2600); await page.screenshot({ path: `${shots}area-${k}.png` }); }
// 3. The ending, by the real route: the win timer runs out.
await page.evaluate(() => { const g = window.__leuko; g.ui.chapter = null; g.chapterT = 0; g.floor = 2; g.run.rooms = 14; g.run.queens = 3; g.winT = 0.05; });
await page.waitForTimeout(700);
for (const [name, wait] of [['falls', 3300], ['fever', 5200], ['memory', 5200]]) {
  await page.waitForTimeout(wait); console.log('ending', name, JSON.stringify(await state(page)), '| end screen under it:', await page.locator('.overlay.end').count());
  await page.screenshot({ path: `${shots}clip-${name}.png` }); await page.keyboard.press('Space'); await page.waitForTimeout(500);
}
await page.waitForTimeout(1200); console.log('after ending:', JSON.stringify(await state(page)), '| end screen:', await page.locator('.overlay.end').count(), await page.locator('.overlay.end h2').first().textContent());
await page.screenshot({ path: `${shots}clip-after-ending.png` });
// 4. Second Begin goes straight in; O replays from the title and comes back to it; Esc skips.
await page.keyboard.press('KeyT'); await page.waitForTimeout(700); await page.keyboard.press('Enter'); await page.waitForTimeout(700); console.log('second Begin:', JSON.stringify(await state(page)));
await page.close();
page = await open(); await page.keyboard.press('KeyO'); await page.waitForTimeout(800); console.log('O on the title:', JSON.stringify(await state(page)));
await page.keyboard.press('Escape'); await page.waitForTimeout(1200); console.log('Esc:', JSON.stringify(await state(page)));
await page.keyboard.press('Enter'); await page.waitForTimeout(900); console.log('Enter after that:', JSON.stringify(await state(page)));
// 5. Left alone, the opening plays through by itself and the run starts.
await page.close(); page = await open(); await page.keyboard.press('Enter'); const t0 = Date.now();
await page.waitForFunction(() => window.__leuko.ui.phase === 'playing', null, { timeout: 40000 }); console.log('untouched opening ran', ((Date.now() - t0) / 1000).toFixed(1), 's, then:', JSON.stringify(await state(page)));
await page.close();
// 6. A narrow window.
page = await open(430, 880); await page.getByRole('button', { name: 'Begin' }).click(); await page.waitForTimeout(3300); await page.screenshot({ path: `${shots}clip-phone.png` });
console.log('errors:', errors.length ? errors : 'none'); await browser.close();
