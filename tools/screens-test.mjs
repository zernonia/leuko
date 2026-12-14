// The title and end screens after their animations settle, plus the clip scenes, to catch style collisions.
import { createRequire } from 'module';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
const shots = '/home/claude/leuko-tests/shots/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('http://localhost:4173/'); await page.waitForFunction(() => window.__leuko && document.querySelector('button.primary:not([disabled])'), null, { timeout: 60000 });
await page.waitForTimeout(3500); await page.screenshot({ path: shots + 'mc-menu.png' });
const box = async (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), translate: c.translate, anim: c.animationName }; }, sel);
console.log('title h1', JSON.stringify(await box('.overlay h1')), '\nhero', JSON.stringify(await box('figure.hero')));
await page.evaluate(() => { const g = window.__leuko; g.meta.opening = true; g.start(); g.ui.chapter = null; g.chapterT = 0; });
await page.waitForTimeout(1200); await page.evaluate(() => { window.__leuko.player.hp = 0; }); await page.waitForTimeout(4500);
await page.screenshot({ path: shots + 'mc-dead.png' }); console.log('dead hero', JSON.stringify(await box('.overlay.end figure.hero')));
await page.evaluate(() => { const g = window.__leuko; g.start(); g.ui.chapter = null; g.chapterT = 0; g.floor = 2; g.run.rooms = 14; g.run.queens = 3; g.winT = 0.05; });
await page.waitForTimeout(3600); await page.screenshot({ path: shots + 'mc-falls.png' }); console.log('clip hero', JSON.stringify(await box('.clip img.hero')), '\nclip fallen', JSON.stringify(await box('.clip img.fallen')));
await page.keyboard.press('Escape'); await page.waitForTimeout(3000); await page.screenshot({ path: shots + 'mc-won.png' }); console.log('won hero', JSON.stringify(await box('.overlay.end figure.hero')));
console.log('errors:', errors.length ? errors : 'none'); await browser.close();
