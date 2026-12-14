// Compose the gallery plates: game shots with a headline, a line of explanation and labels on leader lines.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/home/claude/.npm-global/lib/node_modules/');
const { chromium } = require('playwright');
const root = '/home/claude/gallery/';
const meta = JSON.parse(fs.readFileSync(root + 'raw/meta.json', 'utf8'));
const raw = (n) => `file://${root}raw/${n}.png`;
const old = (n) => `file:///home/claude/leuko/media/raw/${n}.png`;
const font = (w, s) => `@font-face { font-family: Plate; font-weight: ${w}; font-style: ${s}; src: url(file://${root}node_modules/@fontsource/gelasio/files/gelasio-latin-${w}-${s}.woff2) format('woff2'); }`;
const css = `
${[400, 500, 600, 700].flatMap((w) => ['normal', 'italic'].map((s) => font(w, s))).join('\n')}
* { box-sizing: border-box; margin: 0; }
html, body { width: 1920px; height: 1080px; overflow: hidden; }
body { --ink: #3a2a1e; --paper: #efe4cc; --light: #fbf4e2; --red: #b5544a; --ochre: #c9973a; position: relative; background: var(--paper); color: var(--ink); font: 400 34px/1.36 Plate, Georgia, serif; }
body::before { content: ''; position: absolute; inset: 26px; border: 2.5px solid var(--ink); pointer-events: none; z-index: 5; }
body::after { content: ''; position: absolute; inset: 37px; border: 1px solid var(--ink); pointer-events: none; z-index: 5; }
.fig { position: absolute; left: 86px; top: 74px; font-size: 19px; letter-spacing: 7px; text-transform: uppercase; opacity: 0.8; }
.copy { position: absolute; left: 86px; top: 150px; width: 560px; }
h1 { font-weight: 500; font-size: 82px; line-height: 1.02; letter-spacing: -0.5px; margin-bottom: 30px; }
h1 em { font-style: italic; color: var(--red); }
.copy p { margin-bottom: 22px; }
.copy p.small { font-size: 27px; opacity: 0.85; }
ul.points { list-style: none; padding: 0; margin-top: 8px; font-size: 29px; }
ul.points li { display: grid; grid-template-columns: 26px 1fr; align-items: baseline; margin-bottom: 14px; }
ul.points li::before { content: ''; width: 11px; height: 11px; border-radius: 50%; background: var(--red); transform: translateY(-3px); }
.shot { position: absolute; overflow: hidden; border: 2.5px solid var(--ink); background: var(--light); box-shadow: 12px 14px 0 rgba(58, 42, 30, 0.26); }
.shot img { position: absolute; display: block; }
.shot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.call line { stroke: var(--ink); stroke-width: 2.2; }
.call circle { fill: none; stroke: var(--ink); stroke-width: 2.4; }
.call text { font: italic 500 27px Plate, Georgia, serif; fill: var(--ink); paint-order: stroke; stroke: var(--light); stroke-width: 9px; stroke-linejoin: round; }
.tag { position: absolute; padding: 6px 14px 7px; font-size: 19px; letter-spacing: 4px; text-transform: uppercase; background: var(--ink); color: var(--light); z-index: 3; }
.cap { position: absolute; left: 0; right: 0; bottom: 0; padding: 12px 20px 14px; background: var(--light); border-top: 2.5px solid var(--ink); font-size: 25px; line-height: 1.25; z-index: 2; }
.cap b { font-weight: 600; letter-spacing: 3px; text-transform: uppercase; font-size: 19px; margin-right: 12px; color: var(--red); }
`;
// A shot: a window onto a 1920x1080 game picture. view = [x, y, w, h] of the picture to show; box = [left, top, width] on the plate.
const shot = (src, view, box, calls = [], extra = '', pic = [1920, 1080]) => { const k = box[2] / view[2]; const h = Math.round(view[3] * k);
  const svg = calls.map(([x, y, tx, ty, label]) => { const px = (x - view[0]) * k, py = (y - view[1]) * k; const anchor = tx < px ? 'end' : 'start'; const d = Math.hypot(tx - px, ty - py) || 1; const r = 20;
    return `<g class="call"><circle cx="${px}" cy="${py}" r="${r}"/><line x1="${px + ((tx - px) / d) * r}" y1="${py + ((ty - py) / d) * r}" x2="${tx}" y2="${ty}"/><text x="${tx + (anchor === 'start' ? 10 : -10)}" y="${ty + 9}" text-anchor="${anchor}">${label}</text></g>`; }).join('');
  return `<figure class="shot" style="left:${box[0]}px;top:${box[1]}px;width:${box[2]}px;height:${h}px"><img src="${src}" style="left:${-view[0] * k}px;top:${-view[1] * k}px;width:${pic[0] * k}px;height:${pic[1] * k}px"><svg>${svg}</svg>${extra}</figure>`; };
const page = (fig, body, more = '') => `<!doctype html><meta charset="utf-8"><style>${css}${more}</style><body><div class="fig">Leuko · ${fig}</div>${body}</body>`;

const plates = {};
// 1. Cover
plates['01-leuko'] = page('A natural history of the immune response', `
  ${shot(raw('fight'), [380, 90, 1100, 930], [862, 128, 972])}
  <div class="title"><h1 class="logo">LEUKO</h1><p class="sub">A roguelike fought inside your own body.</p>
  <p>You are one white blood cell. Raise a squad, evolve it, and clear the infection before it reaches the brain.</p>
  <div class="roots"><small>Inspired by</small><b>Brotato</b><i>a squad that fights on its own</i><b>The Binding of Isaac</b><i>a run cleared one room at a time</i></div></div>`,
  `.title { position: absolute; left: 86px; top: 190px; width: 700px; } .logo { font-size: 178px; letter-spacing: 22px; font-weight: 400; margin: 0 0 14px -6px; } .title .sub { font-style: italic; font-size: 44px; line-height: 1.15; color: var(--red); margin-bottom: 30px; } .title > p { margin-bottom: 0; }
   .roots { margin-top: 46px; display: grid; grid-template-columns: auto 1fr; gap: 8px 22px; align-items: baseline; padding: 24px 28px 26px; background: var(--light); border: 2.5px solid var(--ink); box-shadow: 8px 9px 0 rgba(58, 42, 30, 0.22); }
   .roots small { grid-column: 1 / -1; font-size: 19px; letter-spacing: 7px; text-transform: uppercase; opacity: 0.8; margin-bottom: 4px; } .roots b { font-weight: 600; font-size: 36px; white-space: nowrap; } .roots i { font-size: 28px; opacity: 0.85; }`);
// 2. The squad
const f = meta.fight;
plates['02-squad'] = page('Fig. 1 · The fight', `
  <div class="copy"><h1>Your squad fights. <em>You pick where to stand.</em></h1>
  <p>Every cell you recruit attacks on its own. Your part is to move, dodge, and decide what the squad becomes.</p>
  <p class="small">Germs arrive in swarms, and the next group does not wait for the last one to die.</p></div>
  ${shot(raw('fight'), [330, 90, 1430, 810], [700, 170, 1134], [
    [f.player[0], f.player[1], 700, 592, 'You: one white blood cell'],
    [f.squad[3].at[0], f.squad[3].at[1], 390, 180, 'Your squad, firing by itself'],
    [1108, 427, 770, 150, 'A resistant strain'],
    [520, 616, 152, 558, 'Infected cell: bursts if you get close'],
  ])}`);
// 3. The lymph node
const sp = meta.shop.panel;
plates['03-lymph-node'] = page('Fig. 2 · The lymph node', `
  <div class="copy"><h1>Spend what you take <em>in the lymph node.</em></h1>
  <p>Germs drop antigens. Each area has one lymph node where they buy the squad you want.</p>
  <ul class="points"><li>Six kinds of cell, each with its own job</li><li>Clone a cell up to tier III</li><li>Boosts for the whole squad</li><li>Hover a card for the biology behind it</li></ul></div>
  ${shot(raw('shop'), [sp[0] - 14, sp[1] - 14, sp[2] + 28, sp[3] + 28], [700, 240, 1134])}`);
// 4. Mutate and evolve
const names = [['Neutrophil', 'NET caster'], ['Macrophage', 'Giant cell'], ['B cell', 'Plasma cell'], ['NK cell', 'Killer cell'], ['Eosinophil', 'Degranulator'], ['Helper T cell', 'Effector T cell']];
plates['04-evolve'] = page('Fig. 3 · Mutation', `
  <div class="copy"><h1>Mutate, <em>then evolve.</em></h1>
  <p>Pick one mutation each level. A tier III cell with the right one turns into something new, with a new way of fighting.</p>
  <table class="pairs">${names.map(([a, b]) => `<tr><td>${a}</td><td class="to">becomes</td><td><b>${b}</b></td></tr>`).join('')}</table></div>
  ${shot(raw('squad-before'), [190, 30, 940, 940], [716, 190, 524], [], '<span class="tag" style="left:0;top:0">Tier III</span>', [1320, 1000])}
  <div class="arrow">&#10230;</div>
  ${shot(raw('squad-after'), [190, 30, 940, 940], [1312, 190, 524], [], '<span class="tag" style="left:0;top:0;background:var(--ochre);color:var(--ink)">Evolved</span>', [1320, 1000])}
  <p class="under">The same six cells, before and after: nets, shockwaves, a stream of antibodies, kills that explode.</p>`,
  `.pairs { border-collapse: collapse; font-size: 28px; margin-top: 10px; width: 100%; } .pairs td { padding: 7px 0; border-top: 1px solid rgba(58, 42, 30, 0.35); } .pairs tr:last-child td { border-bottom: 1px solid rgba(58, 42, 30, 0.35); } .pairs .to { font-style: italic; opacity: 0.65; font-size: 22px; padding: 0 14px; } .pairs b { font-weight: 600; color: var(--red); }
   .arrow { position: absolute; left: 1240px; top: 408px; width: 72px; text-align: center; font-size: 60px; color: var(--red); } .under { position: absolute; left: 716px; top: 762px; width: 1120px; font-size: 29px; font-style: italic; opacity: 0.85; }`);
// 5. The areas: a strip of each room with its caption underneath
const tile = (src, view, x, y, label, text) => { const w = 850, win = 296, k = w / view[2];
  return `<figure class="shot tile" style="left:${x}px;top:${y}px;width:${w}px"><div class="win" style="height:${win}px"><img src="${src}" style="left:${-view[0] * k}px;top:${-view[1] * k}px;width:${1920 * k}px;height:${1080 * k}px"></div><figcaption><b>${label}</b>${text}</figcaption></figure>`; };
plates['05-areas'] = page('Fig. 4 · The body', `
  <h1 class="wide">Seven areas. <em>Each one plays differently.</em></h1>
  ${tile(raw('throat'), [290, 236, 1300], 86, 226, 'I · Throat', 'Where the infection starts: small rooms and your first queen.')}
  ${tile(raw('lungs'), [250, 200, 1500], 984, 226, 'II · Lungs', 'Every breath pushes you and the germs across the room. Mold spores ride it.')}
  ${tile(raw('blood'), [330, 330, 1500], 86, 628, 'III · Bloodstream', 'The current surges with each heartbeat. Infected red cells burst into parasites.')}
  ${tile(raw('brain'), [220, 230, 1500], 984, 628, 'VII · Brain', 'The red zone begins in the liver: new germs, darker music, harder queens.')}
  <p class="route">Throat · Lungs · Bloodstream · Heart · Liver · Kidney · Brain</p>`,
  `h1.wide { position: absolute; left: 86px; top: 116px; font-size: 68px; margin: 0; } .route { position: absolute; right: 86px; top: 76px; font-size: 19px; letter-spacing: 5px; text-transform: uppercase; opacity: 0.8; }
   .tile .win { position: relative; overflow: hidden; border-bottom: 2.5px solid var(--ink); } .tile figcaption { padding: 11px 20px 13px; height: 86px; font-size: 25px; line-height: 1.24; background: var(--light); } .tile figcaption b { font-weight: 600; letter-spacing: 3px; text-transform: uppercase; font-size: 19px; margin-right: 12px; color: var(--red); }`);
// 6. Queens and severities
const sev = [['I', 'Mild', 3], ['II', 'Moderate', 4], ['III', 'Severe', 5], ['IV', 'Critical', 6], ['V', 'Septic', 7]];
plates['06-queens'] = page('Fig. 5 · The queens', `
  <div class="copy"><h1>A queen <em>ends every area.</em></h1>
  <p>Seven queens, each with her own way of fighting and a note on the real germ behind her.</p>
  <p class="small">Five severities. Each adds an area, and at the top the last queens fight in three forms.</p>
  <table class="sev">${sev.map(([n, name, a]) => `<tr><td class="n">${n}</td><td>${name}</td><td class="a">${a} areas</td></tr>`).join('')}</table></div>
  ${shot(old('04-queen-banner'), [0, 270, 1920, 470], [700, 150, 1134], [], '<span class="tag" style="left:0;top:0">Before every queen</span>')}
  ${shot(old('07-final-queen'), [0, 0, 1920, 780], [700, 454, 1134], [[1066, 63, 770, 118, 'Three forms to beat']], '<span class="tag" style="left:0;bottom:0">Severity V · the last queen</span>')}`,
  `.sev { border-collapse: collapse; font-size: 27px; width: 100%; margin-top: 6px; } .sev td { padding: 6px 0; border-top: 1px solid rgba(58, 42, 30, 0.35); } .sev tr:last-child td { border-bottom: 1px solid rgba(58, 42, 30, 0.35); } .sev .n { width: 64px; font-weight: 600; color: var(--red); } .sev .a { text-align: right; font-variant-numeric: tabular-nums; }`);

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const only = process.argv[2];
for (const [name, html] of Object.entries(plates)) { if (only && !name.includes(only)) continue;
  fs.writeFileSync(`${root}plates/${name}.html`, html); await pg.goto(`file://${root}plates/${name}.html`); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300);
  const broken = await pg.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src)); if (broken.length) console.log(name, 'missing images:', broken);
  const over = await pg.evaluate(() => [...document.querySelectorAll('.copy, .title')].map((e) => Math.round(e.getBoundingClientRect().bottom)));
  await pg.screenshot({ path: `${root}out/${name}.png` }); console.log(name, 'copy bottom:', over.join(',')); }
await browser.close();
