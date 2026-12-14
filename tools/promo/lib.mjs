// Filming Leuko frame by frame: the page's clock is stepped 1/30 s at a time and CSS animations are moved by hand,
// so every frame is exact however long the screenshot takes.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
export const FPS = 30;
export const root = '/home/claude/promo/';
export async function launch() { return chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); }
export async function open(browser, url = 'http://localhost:4173/') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.errors = errors;
  await page.goto(url); await page.waitForFunction(() => window.__leuko && document.querySelector('button.primary:not([disabled])'), null, { timeout: 60000 });
  await page.addStyleTag({ content: PROMO_CSS });
  await page.evaluate(() => {
    const g = window.__leuko; g.meta.opening = true; g.meta.unlocked = 5; g.meta.stage = 3; g.settings.muted = true;
    // CSS animations and transitions, moved by hand: a new one starts at zero, the rest move on by one frame.
    const seen = new WeakSet();
    window.__anims = (ms) => { for (const a of document.getAnimations()) { try {
      if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; continue; }
      if (a.playState === 'finished') continue;
      const end = a.effect?.getComputedTiming().endTime; const t = (a.currentTime ?? 0) + ms;
      if (Number.isFinite(end) && t >= end) a.finish(); else a.currentTime = t;
    } catch {} } };
    const cap = document.createElement('div'); cap.id = 'promo-cap'; document.body.appendChild(cap);
    window.__cap = (text, small) => { cap.innerHTML = text ? `<div class="pc" data-k="${Math.random()}"><b>${text}</b>${small ? `<i>${small}</i>` : ''}</div>` : ''; };
    const card = document.createElement('div'); card.id = 'promo-card'; document.body.appendChild(card);
    window.__card = (html) => { card.innerHTML = html ?? ''; card.className = html ? 'on' : ''; };
  });
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 2000));
  return page;
}
/** Film `secs` seconds into scenes/<name>.mp4. `each(i, t)` runs in Node before every frame; `steer` names a steering routine in the page. */
export async function film(page, name, secs, { each, limit, stills } = {}) {
  const dir = `${root}frames/${name}/`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const n = Math.round(secs * FPS); const t0 = Date.now(); let k = 0;
  for (let i = 0; i < n; i++) {
    if (each) await each(i, i / FPS);
    await page.clock.runFor(i % 3 === 2 ? 34 : 33);
    await page.evaluate((ms) => { window.__anims(ms); window.__steer?.(); }, 1000 / FPS);
    if (stills && !stills.includes(i)) continue; // key frames only: everything still runs, only chosen frames are saved
    await page.screenshot({ path: `${dir}${String(stills ? i : k).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 }); k++;
    if (limit && k >= limit) break;
  }
  console.log(name, k, 'frames in', ((Date.now() - t0) / 1000).toFixed(1), 's', page.errors.length ? page.errors.slice(0, 2) : '');
  return dir;
}
export const PROMO_CSS = `
.clip-foot { display: none !important; }
.clip { padding: 26px 22px 20px !important; grid-template-rows: 1fr !important; }
.clip-scene { width: min(1060px, 100%) !important; }
.clip-stage { max-height: 68vh !important; }
.clip-words h2 { font-size: 50px !important; }
.clip-words p { font-size: 21px !important; }
.clip-words small { font-size: 13px !important; }
.clip-words { min-height: 118px !important; }
#promo-cap { position: fixed; left: 0; right: 0; bottom: 84px; z-index: 90; display: grid; justify-items: center; pointer-events: none; }
#promo-cap .pc { display: grid; justify-items: center; gap: 2px; padding: 8px 28px 11px; background: #fbf4e2; border: 2.5px solid #3a2a1e; box-shadow: 6px 7px 0 rgba(58, 42, 30, 0.3); font-family: Georgia, 'Times New Roman', serif; color: #3a2a1e; animation: pc-in 0.35s cubic-bezier(0.2, 1.3, 0.4, 1) both; }
#promo-cap b { font-weight: 400; font-size: 34px; line-height: 1.1; white-space: nowrap; }
#promo-cap i { font-size: 20px; color: #b5544a; white-space: nowrap; }
@keyframes pc-in { from { opacity: 0; transform: translateY(18px) scale(0.94); } }
#promo-card { position: fixed; inset: 0; z-index: 95; display: none; place-items: center; background: #efe4cc; color: #3a2a1e; font-family: Georgia, 'Times New Roman', serif; text-align: center; }
#promo-card.on { display: grid; }
#promo-card::before { content: ''; position: absolute; inset: 16px; border: 2.5px solid #3a2a1e; outline: 1px solid #3a2a1e; outline-offset: 6px; }

.toast { display: none !important; }
#promo-card small { display: block; font-size: 15px; letter-spacing: 7px; text-transform: uppercase; opacity: 0.8; animation: pc-rise 0.5s 0.15s both; }
#promo-card h1 { font-weight: 400; font-size: 200px; line-height: 1; letter-spacing: 30px; margin: 6px -30px 2px 0; }
#promo-card h1 span { display: inline-block; animation: pc-drop 0.55s calc(0.1s + var(--i) * 0.08s) cubic-bezier(0.2, 1.4, 0.4, 1) both; }
#promo-card .tag { font-style: italic; font-size: 40px; color: #b5544a; animation: pc-rise 0.5s 0.75s both; }
#promo-card .you { display: block; width: 150px; height: 150px; margin: 0 auto 4px; animation: pc-roll 0.9s 0.1s cubic-bezier(0.2, 0.8, 0.3, 1) both, pc-bob 2.4s 1s ease-in-out infinite; }
#promo-card.end h1 { font-size: 150px; letter-spacing: 22px; margin-right: -22px; }
#promo-card .play { font-size: 46px; margin-top: 10px; animation: pc-rise 0.5s 0.8s both; }
#promo-card .url { display: inline-block; margin-top: 14px; padding: 8px 26px 11px; font-size: 38px; background: #3a2a1e; color: #fbf4e2; letter-spacing: 1px; animation: pc-in 0.45s 1.25s cubic-bezier(0.2, 1.3, 0.4, 1) both; }
#promo-card .credit { margin-top: 24px; font-size: 22px; font-style: italic; opacity: 0.85; animation: pc-rise 0.5s 1.7s both; }
#promo-card .queens { display: flex; justify-content: center; gap: 22px; margin-top: 22px; }
#promo-card .queens img { width: 74px; height: 74px; object-fit: contain; animation: pc-in 0.4s calc(1.9s + var(--i) * 0.07s) both, pc-bob 2s calc(2.4s + var(--i) * 0.2s) ease-in-out infinite; }
@keyframes pc-rise { from { opacity: 0; transform: translateY(14px); } }
@keyframes pc-drop { from { opacity: 0; transform: translateY(-70px) rotate(-8deg); } }
@keyframes pc-roll { from { opacity: 0; transform: translateX(-260px) rotate(-320deg); } }
@keyframes pc-bob { 50% { transform: translateY(-7px) rotate(3deg); } }
`;
