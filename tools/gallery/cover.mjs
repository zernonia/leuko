// 16:10 cover for directory listings: the fight shot with the title on a paper label.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
const root = '/home/claude/gallery/';
const font = (w, s) => `@font-face { font-family: Plate; font-weight: ${w}; font-style: ${s}; src: url(file://${root}node_modules/@fontsource/gelasio/files/gelasio-latin-${w}-${s}.woff2) format('woff2'); }`;
const k = 1600 / 1500;
const html = `<!doctype html><meta charset="utf-8"><style>${font(400, 'normal')}${font(500, 'italic')}
* { box-sizing: border-box; margin: 0; } html, body { width: 1600px; height: 1000px; overflow: hidden; }
body { position: relative; background: #efe4cc; color: #3a2a1e; font-family: Plate, Georgia, serif; }
img { position: absolute; left: ${-300 * k}px; top: ${-90 * k}px; width: ${1920 * k}px; height: ${1080 * k}px; }
body::after { content: ''; position: absolute; inset: 18px; border: 2.5px solid #3a2a1e; }
.label { position: absolute; left: 60px; bottom: 60px; padding: 26px 44px 34px 40px; background: #fbf4e2; border: 2.5px solid #3a2a1e; box-shadow: 10px 12px 0 rgba(58, 42, 30, 0.28); }
h1 { font-weight: 400; font-size: 170px; line-height: 1; letter-spacing: 20px; margin-right: -20px; }
p { font-style: italic; font-weight: 500; font-size: 40px; color: #b5544a; margin-top: 10px; }
</style><body><img src="file://${root}raw/fight.png"><div class="label"><h1>LEUKO</h1><p>A roguelike fought inside your own body.</p></div></body>`;
fs.writeFileSync(root + 'cover/cover.html', html);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const pg = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await pg.goto(`file://${root}cover/cover.html`); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300);
await pg.screenshot({ path: root + 'cover/leuko-cover.png' }); await browser.close();
