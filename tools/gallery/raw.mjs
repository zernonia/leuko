// Raw material for the gallery plates: game shots at 1920x1080 plus the screen positions of things to label.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
const url = process.argv[2];
const out = '/home/claude/gallery/raw/';
const meta = {};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (dpr) => { const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: dpr });
  await page.goto(url); await page.waitForFunction(() => window.__leuko && document.querySelector('button.primary:not([disabled])'), null, { timeout: 60000 });
  await page.evaluate(() => { const m = window.__leuko.meta; m.unlocked = 5; m.stage = 3; });
  await page.getByRole('button', { name: 'Begin' }).click(); await page.keyboard.press('Space');
  await page.waitForFunction(() => !window.__leuko.ui.chapter, null, { timeout: 20000 }); await page.waitForTimeout(400); return page; };
const page = await open(1);
const fight = async (name, floor, squad, evolved, secs, opts = {}) => {
  const pts = await page.evaluate(([floor, squad, evolved, secs, opts]) => { const g = window.__leuko; g.app.ticker.stop(); g.meta.stage = opts.stage ?? 3; g.settings.zoom = opts.zoom ?? 1.25; g.start(); g.ui.chapter = null; g.floor = floor; g.buildFloor(); g.ui.chapter = null;
    for (const m of g.squad.splice(0)) { m.sprite.destroy(); m.shadow.destroy(); } for (const id of squad) g.addMember(id);
    g.squad.forEach((m, i) => { m.tier = evolved ? 3 : 1 + (i % 2); }); if (evolved) { for (const id of ['lobes', 'giant', 'affinity', 'crit', 'oxidants', 'interferon']) g.taken[id] = 1; g.mods.pellets = 1; g.checkEvolutions(); }
    g.stats.maxHp = opts.hp ?? 15; g.antigens = opts.antigens ?? 37; g.level = opts.level ?? 4; g.kills = opts.kills ?? 86;
    const pick = g.rooms.filter((r) => r.type === 'combat' && r !== g.room && !r.horde && !r.defend).sort((a, b) => b.depth - a.depth)[opts.nth ?? 0];
    g.enterRoom(pick, ['n', 'e', 's', 'w'].find((k) => pick.doors[{ n: 's', e: 'w', s: 'n', w: 'e' }[k]]) ?? 'n');
    let a = opts.a0 ?? 0.6; const keep = opts.keep ?? 0.5;
    // Walk to the middle of the room first, so the picture is of the fight and not of a doorway.
    for (let i = 0; i < 60 * secs; i++) { a += 0.018; const p = g.player; const home = Math.hypot(p.x, p.y) > 150 ? { x: -p.x, y: -p.y } : { x: Math.cos(a), y: Math.sin(a) }; const hl = Math.hypot(home.x, home.y) || 1; g.autoDir = { x: (home.x / hl) * 0.6, y: (home.y / hl) * 0.6 }; g.player.hp = opts.showHp ?? 11;
      for (const e of g.enemies) if (!e.ai) e.hp = Math.max(e.hp, e.maxHp * keep); if (g.ui.phase === 'mutate') g.ui.phase = 'playing'; g.step(1 / 60); g.render(1 / 60); }
    g.ui.stamp = { text: '', n: g.ui.stamp?.n ?? 0 }; g.ui.toast = ''; g.syncUi(); g.app.renderer.render(g.app.stage);
    const at = (o) => { const q = g.world.toGlobal({ x: o.x, y: o.y }); return [Math.round(q.x), Math.round(q.y)]; };
    const p = g.player; const far = [...g.squad].sort((m, n) => Math.hypot(n.x - p.x, n.y - p.y) - Math.hypot(m.x - p.x, m.y - p.y));
    const germs = g.enemies.filter((e) => !e.dead).map((e) => ({ id: e.def.id, elite: !!e.elite, at: at(e) })).filter((e) => e.at[0] > 60 && e.at[0] < 1860 && e.at[1] > 90 && e.at[1] < 1000);
    return { room: g.layout.name, player: at(p), squad: g.squad.map((m) => ({ id: m.def.id, evolved: m.evolved, at: at(m) })), germs: germs.slice(0, 14), shots: g.bullets.slice(0, 4).map(at) }; }, [floor, squad, evolved, secs, opts]);
  await page.evaluate(() => window.__leuko.app.ticker.start()); await page.waitForTimeout(260); await page.evaluate(() => window.__leuko.app.ticker.stop());
  await page.waitForTimeout(1700); await page.screenshot({ path: out + name + '.png' }); meta[name] = pts;
};
await fight('fight', 2, ['neutrophil', 'macrophage', 'bcell', 'eosinophil', 'neutrophil'], false, 8, { level: 7, antigens: 61, kills: 318, hp: 18 });
await fight('throat', 0, ['neutrophil', 'macrophage'], false, 8, { level: 2, antigens: 14, kills: 23, nth: 1 });
await fight('lungs', 1, ['neutrophil', 'macrophage', 'bcell'], false, 8, { level: 4, antigens: 33, kills: 121 });
await fight('blood', 2, ['neutrophil', 'macrophage', 'bcell', 'eosinophil'], false, 8, { level: 7, antigens: 61, kills: 318, hp: 18, nth: 1 });
await fight('brain', 6, ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper'], true, 7, { stage: 5, level: 17, antigens: 240, kills: 1204, hp: 27, showHp: 19, keep: 0.8 });
// The lymph node, in real time.
await page.evaluate(() => { const g = window.__leuko; g.app.ticker.start(); g.meta.stage = 3; g.start(); g.ui.chapter = null; g.floor = 1; g.buildFloor(); });
await page.keyboard.press('Space'); await page.waitForFunction(() => !window.__leuko.ui.chapter, null, { timeout: 20000 });
await page.evaluate(() => { const g = window.__leuko; for (const id of ['macrophage', 'bcell', 'neutrophil']) g.addMember(id); g.squad[0].tier = 2; g.antigens = 86; g.level = 5; const r = g.rooms.find((r) => r.type === 'shop'); g.enterRoom(r, 'n'); g.player.x = 0; g.player.y = 0; });
await page.waitForTimeout(1800); await page.mouse.move(5, 540); await page.waitForTimeout(400); await page.screenshot({ path: out + 'shop.png' });
meta.shop = await page.evaluate(() => { const r = document.querySelector('.overlay .panel').getBoundingClientRect(); return { panel: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], offers: window.__leuko.ui.offers.map((o) => o.name) }; });
await page.close();
// The squad close up, before and after evolving, at double resolution.
const p2 = await open(2);
const near = async (name, evolve) => { const pts = await p2.evaluate((evolve) => { const g = window.__leuko; g.app.ticker.stop(); if (!evolve) { g.start(); g.ui.chapter = null; for (const m of g.squad.splice(0)) { m.sprite.destroy(); m.shadow.destroy(); }
      for (const id of ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper']) g.addMember(id); for (const m of g.squad) m.tier = 3; for (const e of g.enemies) e.dead = true; g.queue = []; g.settings.zoom = 2; }
    else { for (const id of ['lobes', 'giant', 'affinity', 'crit', 'oxidants', 'interferon']) g.taken[id] = 1; g.checkEvolutions(); g.ui.stamp = { text: '', n: 0 }; g.ui.toast = ''; }
    for (let i = 0; i < 160; i++) { g.autoDir = { x: 0, y: 0 }; for (const e of g.enemies) e.dead = true; g.teles.length = 0; g.queue = []; g.step(1 / 60); g.render(1 / 60); } g.ui.toast = ''; g.syncUi(); g.app.renderer.render(g.app.stage);
    const at = (o) => { const q = g.world.toGlobal({ x: o.x, y: o.y }); return [Math.round(q.x), Math.round(q.y)]; };
    return { player: at(g.player), squad: g.squad.map((m) => ({ id: m.def.id, at: at(m) })) }; }, evolve);
  await p2.waitForTimeout(1500); const c = pts.player; const clip = { x: c[0] - 330, y: c[1] - 250, width: 660, height: 500 };
  await p2.screenshot({ path: out + name + '.png', clip }); meta[name] = { clip, ...pts }; };
await near('squad-before', false); await near('squad-after', true);
fs.writeFileSync(out + 'meta.json', JSON.stringify(meta, null, 1));
console.log(JSON.stringify(meta).slice(0, 3000));
await browser.close();
