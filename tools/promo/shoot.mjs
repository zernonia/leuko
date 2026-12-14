// The Leuko trailer, scene by scene. `node shoot.mjs` films everything; `node shoot.mjs stills` saves only key frames; a scene name films that one.
import { launch, open, film, root, FPS } from './lib.mjs';
import fs from 'fs';
const arg = process.argv.slice(2); const stillsMode = arg.includes('stills'); const only = arg.filter((a) => a !== 'stills');
const want = (name) => !only.length || only.includes(name);
const browser = await launch();
const run = async (page, n) => { for (let i = 0; i < n; i++) { await page.clock.runFor(i % 3 === 2 ? 34 : 33); await page.evaluate((ms) => { window.__anims(ms); window.__steer?.(); }, 1000 / FPS); } };
// Start a run and let the title screen finish fading before anything is staged, so no shot opens on its ghost.
const clearMenu = async (page) => { await page.evaluate(() => { const g = window.__leuko; g.start(); g.ui.chapter = null; g.chapterT = 0; }); await run(page, 45); };
const shoot = (page, name, secs, stills, each) => film(page, name, secs, { each, stills: stillsMode ? stills : undefined });

// Staging: put a chosen squad in a chosen room, with a steady hand on the stick.
const STAGE = (o) => { const g = window.__leuko; g.meta.stage = o.stage ?? 3; g.settings.zoom = o.zoom ?? 1.25; g.start(); g.ui.chapter = null; g.chapterT = 0; g.floor = o.floor; g.buildFloor(); g.ui.chapter = null; g.chapterT = 0;
  for (const m of g.squad.splice(0)) { m.sprite.destroy(); m.shadow.destroy(); } for (const id of o.squad) g.addMember(id);
  g.squad.forEach((m, i) => { m.tier = o.tier ?? 1 + (i % 2); });
  if (o.evolved) { for (const id of ['lobes', 'giant', 'affinity', 'crit', 'oxidants', 'interferon']) g.taken[id] = 1; g.mods.pellets = 1; g.checkEvolutions(); }
  g.stats.maxHp = o.hp ?? 15; g.player.hp = g.stats.maxHp - 1; g.antigens = o.antigens ?? 37; g.level = o.level ?? 4; g.kills = o.kills ?? 86;
  if (o.horde) { let n = 0; while (!g.rooms.some((r) => r.horde) && n++ < 40) { g.buildFloor(); g.ui.chapter = null; g.chapterT = 0; } }
  const pick = o.horde ? g.rooms.find((r) => r.horde) : o.boss ? g.rooms.find((r) => r.type === 'boss') : g.rooms.filter((r) => r.type === 'combat' && r !== g.room && !r.horde && !r.defend).sort((a, b) => b.depth - a.depth)[o.nth ?? 0];
  g.enterRoom(pick, ['n', 'e', 's', 'w'].find((k) => pick.doors[{ n: 's', e: 'w', s: 'n', w: 'e' }[k]]) ?? 'n');
  let a = o.a0 ?? 0.6; const leash = o.leash ?? 170; const keepHp = o.keepHp ?? 0.7; let sx = 0, sy = 0;
  window.__steer = () => { a += o.turn ?? 0.03; const p = g.player; let x = Math.cos(a), y = Math.sin(a) * 0.85; const d = Math.hypot(p.x, p.y);
    if (d > leash) { x = x * 0.3 - (p.x / d) * 0.9; y = y * 0.3 - (p.y / d) * 0.9; }
    sx += (x - sx) * 0.2; sy += (y - sy) * 0.2; g.autoDir = { x: sx * (o.pace ?? 0.7), y: sy * (o.pace ?? 0.7) };
    p.hp = Math.max(p.hp, g.stats.maxHp * keepHp); g.ui.toast = ''; g.toastT = 0; g.notes.length = 0;
    if (o.keep) for (const e of g.enemies) if (!e.ai) e.hp = Math.max(e.hp, e.maxHp * o.keep); };
  for (let i = 0; i < 60 * (o.pre ?? 3); i++) { window.__steer(); if (o.keepPre) for (const e of g.enemies) e.hp = e.maxHp; if (g.ui.phase === 'mutate') g.ui.phase = 'playing'; g.step(1 / 60); g.render(1 / 60); }
  g.ui.stamp = { text: '', n: g.ui.stamp?.n ?? 0 }; g.syncUi(); return { room: g.layout.name, enemies: g.enemies.length, hordeLeft: g.horde ? +g.horde.t.toFixed(1) : null }; };

// 0. Cold open: a horde room in the red zone with everything evolved.
if (want('horde')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 4, squad: ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper'], tier: 3, evolved: true, stage: 5, level: 15, antigens: 188, kills: 942, hp: 26, pre: Number(process.env.PRE ?? 23.4), keepPre: true, horde: true, leash: 200, pace: 0.8, turn: 0.035, keepHp: 0.65 }));
  await run(page, 20);
  await shoot(page, 'horde', 5.4, [3, 45, 90, 112, 125, 150], async (i) => { if (i === 2) await page.evaluate(() => window.__cap('Brotato meets The Binding of Isaac.', 'Inside your own body')); });
  await page.context().close(); }

// 1. The hook: the game's own opening. "We come in peace." (Probably.) Then one crosses the wall.
if (want('hook')) { const page = await open(browser);
  await page.evaluate(() => window.__leuko.watchOpening()); await run(page, 16); await page.keyboard.press('Space'); await run(page, 17);
  await shoot(page, 'hook', 9.3, [8, 58, 100, 150, 215, 270], async (i) => { if (i === 111) await page.keyboard.press('Space'); });
  await page.context().close(); }

// 2. The title.
if (want('title')) { const page = await open(browser);
  await page.evaluate(() => window.__card(`<div><small>A natural history of the immune response</small><h1>${'LEUKO'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1><p class="tag" style="animation-delay:0.55s">A roguelike fought inside your own body.</p></div>`));
  await shoot(page, 'title', 2.1, [10, 40, 60]); await page.context().close(); }

// 3. Throat: one white blood cell and a small squad.
if (want('throat')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 0, squad: ['neutrophil', 'macrophage', 'bcell'], level: 2, antigens: 14, kills: 23, nth: 1, pre: 2.2, stage: 3 }));
  await shoot(page, 'throat', 4.6, [15, 70, 125], async (i) => { if (i === 4) await page.evaluate(() => window.__cap('You are one white blood cell.')); if (i === 70) await page.evaluate(() => window.__cap('Your squad fights on its own.', 'You pick where to stand')); });
  await page.context().close(); }

// 4. Bloodstream: a full squad in a swarm.
if (want('blood')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 2, squad: ['neutrophil', 'macrophage', 'bcell', 'eosinophil', 'neutrophil', 'nk'], level: 7, antigens: 61, kills: 318, hp: 18, pre: 3.5, stage: 3 }));
  await shoot(page, 'blood', 4.5, [20, 75, 125], async (i) => { if (i === 4) await page.evaluate(() => window.__cap('Raise a squad of six.', 'Clone them up to tier III')); });
  await page.context().close(); }

// 5. Mutate, then evolve: the cards come up, one is taken, a cell changes.
if (want('evolve')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 3, squad: ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper'], tier: 3, level: 11, antigens: 120, kills: 640, hp: 22, pre: 2.5, stage: 3, zoom: 1.55, leash: 110, pace: 0.5 }));
  await shoot(page, 'evolve', 5.4, [12, 60, 82, 100, 130, 155], async (i) => {
    if (i === 3) await page.evaluate(() => window.__cap('Pick a mutation every level.'));
    if (i === 20) await page.evaluate(() => { const g = window.__leuko; g.pending = 1; g.openMutations(); });
    if (i === 80) await page.evaluate(() => { const g = window.__leuko; const k = Math.max(0, g.ui.mutations.findIndex((m) => /now$/.test(m.evolves))); g.pickMutation(k); window.__cap('The right one makes a cell evolve.'); });
  }); await page.context().close(); }

// 6. The red zone: the brain, with everything evolved.
if (want('brain')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 6, squad: ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper'], tier: 3, evolved: true, stage: 5, level: 17, antigens: 240, kills: 1204, hp: 27, pre: 3.5, keep: 0.35 }));
  await shoot(page, 'brain', 4.5, [20, 70, 120], async (i) => { if (i === 4) await page.evaluate(() => window.__cap('Seven areas, from the throat to the brain.')); });
  await page.context().close(); }

// 7. A queen: her banner, then the fight.
if (want('queen')) { const page = await open(browser);
  await clearMenu(page); console.log(await page.evaluate(STAGE, { floor: 6, squad: ['neutrophil', 'macrophage', 'bcell', 'nk', 'eosinophil', 'helper'], tier: 3, evolved: true, stage: 5, level: 18, antigens: 310, kills: 1422, hp: 27, pre: 0, boss: true, leash: 240, pace: 0.85, turn: 0.04, keepHp: 0.6 }));
  let n = 0; while (!(await page.evaluate(() => !!window.__leuko.ui.versus)) && n++ < 400) await run(page, 2);
  console.log('banner after', n * 2, 'frames');
  await shoot(page, 'queen-banner', 2.7, [10, 45, 78]);
  n = 0; while ((await page.evaluate(() => !!window.__leuko.ui.versus)) && n++ < 200) await run(page, 2);
  await run(page, 50);
  await shoot(page, 'queen-fight', 4.6, [15, 70, 130], async (i) => { if (i === 4) await page.evaluate(() => window.__cap('A queen ends every area.', 'The last ones fight in three forms')); });
  await page.context().close(); }

// 8. The end card.
if (want('end')) { const page = await open(browser);
  await page.evaluate(() => { const g = window.__leuko; const q = ['strep', 'pneumo', 'staph', 'entero', 'klebq', 'coliq', 'meningo'];
    document.getElementById('promo-card').classList.add('end');
    window.__card(`<div><img class="you" src="${g.ui.portraits.player}"><h1>${'LEUKO'.split('').map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</h1><p class="play">Play free in your browser</p><p class="url">opengame.io/g/5xybxhm89v</p><div class="queens">${q.map((id, i) => `<img style="--i:${i}" src="${g.ui.portraits[id]}">`).join('')}</div><p class="credit">Inspired by Brotato and The Binding of Isaac · Built with Claude · Sound by ElevenLabs</p></div>`);
    document.getElementById('promo-card').classList.add('end'); });
  await shoot(page, 'end', 4.8, [30, 70, 130]); await page.context().close(); }
await browser.close();
