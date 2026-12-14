// Every visual in the game is drawn here in code and baked into textures. No
// image files, so nothing can fail to load and the build stays tiny.
//
// Style: a vintage medical plate. Sepia ink outlines, watercolour washes printed
// a hair off-register, hatching for shadow, stippling for texture, cream paper.
// Specimens have no faces; they are drawn as a textbook would draw them.
import { Graphics, Rectangle, type Renderer, type Texture } from 'pixi.js';
import { ROOM_HH, ROOM_HW, type CellId, type EnemyId, type FloorDef } from './data';
import { SHAPE_STEPS, isInside, insideObstacle, type Layout, type Obstacle } from './rooms';

export const INK = 0x3a2a1e;
export const PAPER = 0xefe4cc;
export const RED = 0xb5544a;
const LIGHT = 0xfbf4e2;
const PLUM = 0x7a4b6a;
const WHITE = 0xffffff;
const RES = 3; // texture pixels per world unit, enough for a 2x display
const TAU = Math.PI * 2;

type Draw = (g: Graphics, flash: boolean) => void;

export interface Pair {
  body: Texture;
  flash: Texture; // solid ink silhouette stamped for a few frames when hit
}

export interface Art {
  player: Pair;
  cells: Record<CellId, Pair & { attack?: Texture }>;
  evolved: Record<CellId, Pair & { attack?: Texture }>; // what each cell turns into
  net: Texture; // a neutrophil's net, white so it can be tinted
  enemies: Record<EnemyId, Pair>;
  shadow: Texture;
  reticle: Texture;
  field: Texture; // a dashed circle, for auras and reach
  glow: Texture; // a soft disc
  spikes: Texture; // a ring of thorns round a cell
  membrane: Texture; // one extra layer of cell wall
  pellet: Texture;
  antibody: Texture;
  toxin: Texture;
  antigen: Texture;
  cross: Texture;
  ring: Texture;
  dot: Texture;
  splat: Texture;
  doorOpen: Texture;
  doorShut: Texture;
  doorBoss: Texture;
  doorBossShut: Texture;
  crown: Texture;
  queenBadge: Texture;
  pointer: Texture;
  pad: Texture;
  portal: Texture;
  ward: Texture; // the tissue you are asked to protect
  heart: Texture;
  redCell: Texture;
  capsule: Texture;
  capsuleSmall: Texture;
  icons: Record<string, Texture>;
  portraits: Record<string, Texture>; // you and the three queens, large, for the versus banner
}

// ------------------------------------------------------------------ helpers

/** A closed, smooth, slightly lumpy outline. With lumps = 0 it is a circle. */
function blob(g: Graphics, cx: number, cy: number, r: number, lumps = 0, amp = 0, phase = 0) {
  if (!lumps) return g.circle(cx, cy, r);
  const n = lumps * 4;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 + amp * Math.sin(a * lumps + phase));
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const mid = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  const m0 = mid(pts[n - 1]!, pts[0]!);
  g.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % n]!);
    g.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  return g.closePath();
}

/**
 * Engraver's shading: parallel hatch lines filling the lower-right crescent of
 * a circle, as if lit from the upper left. The crescent is the circle minus a
 * smaller circle nudged toward the light; each line is clipped by hand.
 */
function hatch(g: Graphics, cx: number, cy: number, r: number, alpha = 0.5, gap = 3.1) {
  if (r < 5) return;
  const ux = Math.SQRT1_2; // line direction, 45 degrees
  const uy = -Math.SQRT1_2;
  const nx = Math.SQRT1_2; // across the lines
  const ny = Math.SQRT1_2;
  const ix = cx - r * 0.17; // the lit circle
  const iy = cy - r * 0.2;
  const ir = r * 0.86;
  let any = false;
  for (let o = -r + gap * 0.5; o < r; o += gap) {
    const half = Math.sqrt(r * r - o * o);
    const px = cx + nx * o;
    const py = cy + ny * o;
    const off = (px - ix) * nx + (py - iy) * ny; // this line's distance from the lit circle's centre
    const along = (ix - px) * ux + (iy - py) * uy;
    const seg = (a: number, b: number) => {
      if (b - a < 1.2) return;
      g.moveTo(px + ux * a, py + uy * a).lineTo(px + ux * b, py + uy * b);
      any = true;
    };
    if (Math.abs(off) >= ir) seg(-half, half);
    else {
      const ih = Math.sqrt(ir * ir - off * off);
      seg(-half, Math.min(half, along - ih));
      seg(Math.max(-half, along + ih), half);
    }
  }
  if (any) g.stroke({ width: 0.8, color: INK, alpha });
}

interface Wash {
  r: number;
  wash: number;
  lumps?: number;
  amp?: number;
  phase?: number;
  line?: number;
}

/** One inked, washed, hatched round specimen. */
function specimen(g: Graphics, flash: boolean, o: Wash, x = 0, y = 0) {
  const { r, lumps = 0, amp = 0, phase = 0, line = 1.9 } = o;
  if (flash) {
    blob(g, x, y, r + 1, lumps, amp, phase).fill(INK);
    return;
  }
  blob(g, x + 1.2, y + 1, r, lumps, amp, phase).fill(o.wash); // the wash, printed slightly off-register
  blob(g, x - r * 0.14, y - r * 0.16, r * 0.7, lumps, amp, phase).fill({ color: LIGHT, alpha: 0.3 }); // where the pigment pooled thin
  if (r >= 10) hatch(g, x, y, r - 1, r < 16 ? 0.36 : 0.5, r < 16 ? 3.6 : 3.1); // small spheres stay clean so their colour reads
  blob(g, x, y, r, lumps, amp, phase).stroke({ width: line, color: INK, join: 'round' });
  arcSeg(g, x, y, r * 0.68, Math.PI * 1.1, Math.PI * 1.4).stroke({ width: Math.max(1, r * 0.08), color: LIGHT, alpha: 0.9, cap: 'round' });
}

/** Several overlapping circles inked as one organ: outlines first, then fills, so no line shows inside the union. */
function union(g: Graphics, parts: { x: number; y: number; r: number }[], wash: number, line = 2) {
  for (const p of parts) g.circle(p.x, p.y, p.r + line * 0.5).fill(INK);
  for (const p of parts) g.circle(p.x + 0.8, p.y + 0.6, p.r - line * 0.5).fill(wash);
  for (const p of parts) g.circle(p.x - p.r * 0.14, p.y - p.r * 0.16, p.r * 0.66).fill({ color: LIGHT, alpha: 0.26 });
  for (const p of parts) hatch(g, p.x, p.y, p.r - 2, 0.42);
}

function nucleus(g: Graphics, lobes: readonly (readonly [number, number, number])[], color = PLUM) {
  for (const [x, y, r] of lobes) g.circle(x, y, r + 0.9).fill(INK);
  for (const [x, y, r] of lobes) g.circle(x, y, r).fill(color);
  for (const [x, y, r] of lobes) g.circle(x - r * 0.25, y - r * 0.25, r * 0.4).fill({ color: LIGHT, alpha: 0.22 });
}

function stipple(g: Graphics, cx: number, cy: number, r: number, n: number, seed: number, alpha = 0.4) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const d = Math.sqrt(rnd()) * r;
    g.circle(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.7).fill({ color: INK, alpha });
  }
}

/** An arc on its own: without the moveTo, Pixi joins it to wherever the pen was last. */
function arcSeg(g: Graphics, x: number, y: number, r: number, a0: number, a1: number) {
  return g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r).arc(x, y, r, a0, a1);
}

/** A Y-shaped antibody starting at (x, y) and pointing along `ang`. */
function antibodyY(g: Graphics, x: number, y: number, ang: number, len: number, w: number) {
  const jx = x + Math.cos(ang) * len * 0.55;
  const jy = y + Math.sin(ang) * len * 0.55;
  g.moveTo(x, y).lineTo(jx, jy);
  for (const k of [-1, 1]) g.moveTo(jx, jy).lineTo(jx + Math.cos(ang + k * 0.65) * len * 0.5, jy + Math.sin(ang + k * 0.65) * len * 0.5);
  g.stroke({ width: w, color: INK, cap: 'round', join: 'round' });
}

// ---------------------------------------------------------------- your side

const player: Draw = (g, f) => {
  specimen(g, f, { r: 18, wash: 0xf9f2df, lumps: 5, amp: 0.05, phase: 0.6, line: 2.2 });
  if (f) return;
  stipple(g, 0, 0, 14, 22, 7, 0.32);
  // The lobed nucleus that makes a white blood cell recognisable.
  nucleus(g, [[-7, 1, 5.6], [-2, 7, 5.4], [5, 5, 5.2], [8, -3, 5]]);
};

const neutrophil: Draw = (g, f) => {
  specimen(g, f, { r: 12, wash: 0xf4ecd8, lumps: 5, amp: 0.045, phase: 1.4 });
  if (f) return;
  stipple(g, 0, 0, 9, 10, 3, 0.3);
  nucleus(g, [[-4.5, 2, 3.6], [0, 5, 3.6], [4.5, 2, 3.6]]);
};

const macrophage =
  (reach: boolean): Draw =>
  (g, f) => {
    specimen(g, f, { r: reach ? 15 : 14, wash: 0xcfa256, lumps: 6, amp: reach ? 0.26 : 0.13, phase: 0.4 });
    if (f) return;
    nucleus(g, [[-4, -3, 5], [0, -5, 4.2]]);
    // Vacuoles: bubbles holding what it has swallowed.
    g.circle(6, 5, 4.6).fill(LIGHT).stroke({ width: 1, color: INK });
    g.circle(6, 5, 2.1).fill(0xa8483f);
    g.circle(-4, 8, 2.6).fill(LIGHT).stroke({ width: 0.9, color: INK });
  };

/** Natural killer: a big granular lymphocyte, dark granules ready to fire. */
const nk: Draw = (g, f) => {
  specimen(g, f, { r: 13, wash: 0xc9d1a8, lumps: 4, amp: 0.04, phase: 0.6 });
  if (f) return;
  nucleus(g, [[-2.5, -1.5, 6.5]], 0x5a4a6e);
  for (const [x, y] of [[6, 4], [3, 8], [8, -1], [-2, 8.5], [7.5, 7]] as const) g.circle(x, y, 1.5).fill({ color: INK, alpha: 0.8 });
};
/** Eosinophil: a two-lobed nucleus in a cell packed with red granules. */
const eosinophil: Draw = (g, f) => {
  specimen(g, f, { r: 12.5, wash: 0xf0c9b4, lumps: 5, amp: 0.04, phase: 2.2 });
  if (f) return;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const d = 3 + ((i * 7) % 8);
    g.circle(Math.cos(a) * d, Math.sin(a) * d, 1.25).fill({ color: RED, alpha: 0.85 });
  }
  nucleus(g, [[-4.5, -1, 4], [4.5, 1, 4]]);
  g.moveTo(-1.5, -0.5).lineTo(1.5, 0.5).stroke({ width: 1.6, color: PLUM });
};
// ---- evolved cells. Each keeps its parent's colours and gains the feature it is named for.

/** NET caster: a neutrophil with threads of net trailing off it. */
const netCaster: Draw = (g, f) => {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + 0.3;
    const x = Math.cos(a);
    const y = Math.sin(a);
    g.moveTo(x * 11, y * 11).quadraticCurveTo(x * 16 - y * 4, y * 16 + x * 4, x * 21, y * 21);
    if (i % 2 === 0) g.moveTo(x * 17 - y * 3, y * 17 + x * 3).lineTo(Math.cos(a + 0.9) * 18, Math.sin(a + 0.9) * 18);
  }
  g.stroke({ width: 1.2, color: f ? INK : 0xc9973a, cap: 'round' });
  specimen(g, f, { r: 13, wash: 0xf4ecd8, lumps: 5, amp: 0.05, phase: 1.4 });
  if (f) return;
  stipple(g, 0, 0, 10, 12, 3, 0.3);
  nucleus(g, [[-5.5, 1, 3.6], [-2, 5, 3.4], [2, 5, 3.4], [5.5, 1, 3.6]]);
  for (let i = 0; i < 7; i++) g.circle(Math.cos((i / 7) * TAU + 0.3) * 21, Math.sin((i / 7) * TAU + 0.3) * 21, 1.5).fill(0xc9973a).stroke({ width: 0.8, color: INK });
};
/** Giant cell: one huge cell with a horseshoe of nuclei. */
const giantCell =
  (reach: boolean): Draw =>
  (g, f) => {
    specimen(g, f, { r: reach ? 19.5 : 18.5, wash: 0xcfa256, lumps: 7, amp: reach ? 0.24 : 0.11, phase: 0.4, line: 2.2 });
    if (f) return;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (1.1 + (i / 5) * 0.8);
      g.circle(Math.cos(a) * 11, Math.sin(a) * 11, 3.6).fill(PLUM).stroke({ width: 0.9, color: INK });
    }
    g.circle(5, 7, 5.6).fill(LIGHT).stroke({ width: 1, color: INK });
    g.circle(5, 7, 2.6).fill(0xa8483f);
    g.circle(-7, 8, 3.4).fill(LIGHT).stroke({ width: 0.9, color: INK });
    g.circle(-7, 8, 1.4).fill(0x465a86);
    g.circle(0, 2, 2.2).fill(LIGHT).stroke({ width: 0.8, color: INK });
  };
/** Plasma cell: an oval body, the nucleus pushed to one side, antibodies pouring off it. */
const plasmaCell: Draw = (g, f) => {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    antibodyY(g, Math.cos(a) * 12, Math.sin(a) * 10, a, i % 2 ? 11 : 8, 1.4);
  }
  if (f) {
    g.ellipse(0, 0, 15, 12.5).fill(INK);
    return;
  }
  g.ellipse(1.2, 1, 14, 11.5).fill(0x9db0c2);
  g.ellipse(-3, -4, 7, 3.5).fill({ color: LIGHT, alpha: 0.25 });
  g.ellipse(0, 0, 14, 11.5).stroke({ width: 1.9, color: INK });
  // The clock-face nucleus, off to one side, with a pale patch beside it.
  g.circle(-5.5, 0.5, 6).fill(0x4e5f7c).stroke({ width: 1, color: INK });
  for (let i = 0; i < 6; i++) g.circle(-5.5 + Math.cos((i / 6) * TAU) * 3.6, 0.5 + Math.sin((i / 6) * TAU) * 3.6, 1).fill({ color: INK, alpha: 0.6 });
  g.ellipse(3.5, 0, 3.6, 4.6).fill({ color: LIGHT, alpha: 0.7 });
  g.circle(8.5, 3, 1.3).fill(0xc9973a);
  g.circle(7.5, -4, 1.1).fill(0xc9973a);
};
/** Killer cell: an NK cell bristling, its granules gathered at the edge to fire. */
const killerCell: Draw = (g, f) => {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12).lineTo(Math.cos(a) * (i % 2 ? 17 : 20), Math.sin(a) * (i % 2 ? 17 : 20));
  }
  g.stroke({ width: 1.6, color: INK, cap: 'round' });
  specimen(g, f, { r: 13.5, wash: 0xb7c48a, lumps: 4, amp: 0.04, phase: 0.6, line: 2.1 });
  if (f) return;
  nucleus(g, [[-3, -2, 6.5]], 0x5a4a6e);
  for (const [x, y] of [[7, 3], [4, 8], [9, -2], [-1, 9.5], [8.5, 7], [5, 4.5], [2, 6]] as const) g.circle(x, y, 1.9).fill(0x8f2f33).stroke({ width: 0.7, color: INK });
};
/** Degranulator: an eosinophil whose granules are spilling out all round it. */
const degranulator: Draw = (g, f) => {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + 0.2;
    const d = i % 2 ? 17 : 20.5;
    g.circle(Math.cos(a) * d, Math.sin(a) * d, i % 2 ? 1.9 : 1.4).fill(f ? INK : RED).stroke({ width: 0.7, color: INK });
  }
  specimen(g, f, { r: 13, wash: 0xf0c9b4, lumps: 6, amp: 0.07, phase: 2.2 });
  if (f) return;
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4;
    const d = 3 + ((i * 7) % 9);
    g.circle(Math.cos(a) * d, Math.sin(a) * d, 1.35).fill({ color: RED, alpha: 0.9 });
  }
  nucleus(g, [[-4.5, -1, 4], [4.5, 1, 4]]);
  g.moveTo(-1.5, -0.5).lineTo(1.5, 0.5).stroke({ width: 1.6, color: PLUM });
};
/** Effector T cell: a helper with two rings of receptors and signals going out. */
const effector: Draw = (g, f) => {
  for (let i = 0; i < 3; i++) arcSeg(g, 0, 0, 20.5, (i / 3) * TAU + 0.3, (i / 3) * TAU + 1.5).stroke({ width: 1.2, color: f ? INK : 0xc9973a, cap: 'round' });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.moveTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5).lineTo(Math.cos(a) * 15.5, Math.sin(a) * 15.5);
  }
  g.stroke({ width: 1.5, color: INK, cap: 'round' });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    g.circle(Math.cos(a) * 16.2, Math.sin(a) * 16.2, 1.5).fill(f ? INK : i % 2 ? 0xc9973a : RED);
  }
  specimen(g, f, { r: 11.5, wash: 0xa9d2c0, line: 2.1 });
  if (f) return;
  nucleus(g, [[0, 0.5, 7.6]], 0x3f6a5c);
  g.circle(0, 0.5, 2.4).fill({ color: 0xc9973a, alpha: 0.9 });
};

/** Hypha: the thread form of a yeast, a jointed filament with a branch. Faces +x. */
const hypha: Draw = (g, f) => {
  const seg = (x: number, y: number, w: number, a: number) => {
    g.save();
    g.translateTransform(x, y);
    g.rotateTransform(a);
    if (f) g.roundRect(-1, -5, w + 2, 10, 5).fill(INK);
    else {
      g.roundRect(0.8, -3.2, w, 7.4, 3.6).fill(0xa9ae6a);
      g.roundRect(0, -4, w, 7.4, 3.6).stroke({ width: 1.6, color: INK });
      g.moveTo(3, -1.8).lineTo(w - 4, -1.8).stroke({ width: 1, color: LIGHT, alpha: 0.6, cap: 'round' });
    }
    g.restore();
  };
  seg(-22, 0, 16, 0);
  seg(-7, 0, 15, 0);
  seg(7, 0, 15, 0);
  seg(-6, -2, 12, -0.9);
  if (!f) g.circle(22, 0, 2.2).fill(0x6f7440);
};
/** Cyst: a round, thick-walled shell with four nuclei showing through. */
const cyst: Draw = (g, f) => {
  specimen(g, f, { r: 12.5, wash: 0xc9d2c4, line: 3.2 });
  if (f) return;
  g.circle(0, 0, 9).stroke({ width: 0.9, color: INK, alpha: 0.5 });
  for (const [x, y] of [[-3.5, -3.5], [3.5, -3], [-3, 3.5], [3.5, 3.5]] as const) g.circle(x, y, 2.1).fill(0x5f7a72).stroke({ width: 0.7, color: INK });
};
/** Spore: a small hard oval with a thick coat. */
const spore: Draw = (g, f) => {
  if (f) {
    g.ellipse(0, 0, 8.5, 7).fill(INK);
    return;
  }
  g.ellipse(0.6, 0.5, 7.5, 6).fill(0xf3e6c4);
  g.ellipse(0, 0, 7.5, 6).stroke({ width: 2.4, color: INK });
  g.ellipse(0, 0, 4.4, 3.2).stroke({ width: 0.9, color: 0x9a6a2f });
  g.ellipse(-2, -2, 2.2, 1.2).fill({ color: 0xffffff, alpha: 0.85 });
};
/** Diphtheria: club-shaped rods standing in a V, the way they lie under a microscope. */
const diph: Draw = (g, f) => {
  for (const sd of [-1, 1]) {
    g.save();
    g.translateTransform(sd * 4.5, 2);
    g.rotateTransform(sd * 0.42);
    if (f) {
      g.roundRect(-4.5, -15, 9, 24, 4.5).fill(INK);
      g.circle(0, -13, 6.5).fill(INK);
    } else {
      g.roundRect(-3.2, -13, 7.4, 22, 3.6).fill(0x86a86a);
      g.circle(0.6, -12.4, 5.4).fill(0x86a86a);
      g.roundRect(-3.8, -13.6, 7.4, 22, 3.6).stroke({ width: 1.7, color: INK });
      g.circle(0, -13, 5.4).fill(0x86a86a).stroke({ width: 1.7, color: INK });
      g.roundRect(-2.6, -12, 5.2, 14, 2.6).fill(0x86a86a);
      // The dark grains these rods carry at their ends.
      g.circle(0, -13, 2.2).fill({ color: PLUM, alpha: 0.85 });
      g.circle(0, 5, 1.6).fill({ color: PLUM, alpha: 0.85 });
      g.moveTo(-1.6, -6).lineTo(-1.6, 2).stroke({ width: 1, color: LIGHT, alpha: 0.7, cap: 'round' });
    }
    g.restore();
  }
};
/** Mold: a round head bristling with chains of spores, the fruiting body of Aspergillus. */
const mold: Draw = (g, f) => {
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    g.moveTo(Math.cos(a) * 9, Math.sin(a) * 9).lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
  }
  g.stroke({ width: 1.3, color: INK, cap: 'round' });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    for (const d of [18.5, 23]) g.circle(Math.cos(a) * d, Math.sin(a) * d, d > 20 ? 1.9 : 2.4).fill(f ? INK : 0x8fa884).stroke({ width: 0.8, color: INK });
  }
  specimen(g, f, { r: 10.5, wash: 0xb6c6a8, line: 2 });
  if (f) return;
  stipple(g, 0, 0, 7, 8, 5, 0.35);
  g.circle(-2.5, -3, 2.6).fill({ color: LIGHT, alpha: 0.5 });
};
/** An infected red cell: the ring-shaped parasite shows through. */
const malaria: Draw = (g, f) => {
  if (f) {
    g.circle(0, 0, 13.5).fill(INK);
    return;
  }
  g.circle(0.9, 0.8, 12.5).fill(0xc4675c);
  g.ellipse(0, 0.5, 6.5, 5.5).fill({ color: INK, alpha: 0.16 });
  g.circle(0, 0, 12.5).stroke({ width: 1.9, color: INK });
  // The signet ring: a thin band with one dark bead on it.
  g.circle(-1.5, 0.5, 5.2).stroke({ width: 1.9, color: 0x5a3f86 });
  g.circle(2.6, -2.8, 2.1).fill(0x3f2a66).stroke({ width: 0.7, color: INK });
  for (const [x, y] of [[6.5, 4.5], [-7, -5], [-6, 6.5], [4, 8], [7.5, -4.5]] as const) g.circle(x, y, 0.9).fill({ color: 0x5a3f86, alpha: 0.8 });
};
const mero: Draw = (g, f) => {
  specimen(g, f, { r: 5.6, wash: 0x8f6fc0, line: 1.5 });
  if (!f) g.circle(1.2, 0.8, 1.6).fill(0x3f2a66);
};
/** Strep chain: four cocci in a row. Faces +x. */
const chain: Draw = (g, f) => {
  for (let i = 0; i < 4; i++) specimen(g, f, { r: 7.2, wash: 0xb0566e, lumps: 0, line: 1.7 }, -15 + i * 10, i % 2 ? 1.5 : -1.5);
  if (f) return;
  for (let i = 0; i < 4; i++) g.circle(-17 + i * 10, (i % 2 ? 1.5 : -1.5) - 2.5, 1.5).fill({ color: LIGHT, alpha: 0.7 });
};
const link: Draw = (g, f) => {
  specimen(g, f, { r: 7.5, wash: 0xb0566e, line: 1.7 });
  if (!f) g.circle(-2, -2.5, 1.6).fill({ color: LIGHT, alpha: 0.7 });
};
/** Salmonella: a rod with tails all round it. Faces +x. */
const salmo: Draw = (g, f) => {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4;
    const x = Math.cos(a) * 10;
    const y = Math.sin(a) * 5;
    g.moveTo(x, y).quadraticCurveTo(x * 1.5 - 5, y * 2.4 + 3, x * 1.7 - 9, y * 3.2);
  }
  g.stroke({ width: 0.9, color: INK, cap: 'round' });
  if (f) {
    g.roundRect(-14, -7.5, 28, 15, 7.5).fill(INK);
    return;
  }
  g.roundRect(-12, -5.5, 26, 13, 6.5).fill(0xd98a4a);
  g.roundRect(-9, -4.5, 16, 4.5, 2.2).fill({ color: LIGHT, alpha: 0.26 });
  for (let x = -8; x <= 9; x += 3.2) g.moveTo(x, 5).lineTo(x + 4, 1.5);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-13, -6.5, 26, 13, 6.5).stroke({ width: 1.8, color: INK });
};
/** Amoeba: a shapeless blob with arms reaching out, a nucleus and food bubbles. */
const amoeba: Draw = (g, f) => {
  specimen(g, f, { r: 21, wash: 0xb9c7bd, lumps: 5, amp: 0.3, phase: 0.9, line: 2.1 });
  if (f) return;
  stipple(g, 0, 0, 15, 16, 11, 0.3);
  g.circle(-5, -3, 6).fill(0x5f7a72).stroke({ width: 1, color: INK });
  g.circle(-5, -3, 2.2).fill(INK);
  g.circle(8, 5, 4.6).fill(LIGHT).stroke({ width: 0.9, color: INK });
  g.circle(8, 5, 1.8).fill(0xa8483f);
  g.circle(3, -10, 3).fill(LIGHT).stroke({ width: 0.9, color: INK });
  g.circle(-9, 9, 2.4).fill(LIGHT).stroke({ width: 0.8, color: INK });
};

/** Helper T: a small round lymphocyte with a ring of receptors, sending signals out. */
const helper: Draw = (g, f) => {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.moveTo(Math.cos(a) * 10.5, Math.sin(a) * 10.5).lineTo(Math.cos(a) * 14.5, Math.sin(a) * 14.5);
  }
  g.stroke({ width: 1.5, color: INK, cap: 'round' });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.circle(Math.cos(a) * 15.2, Math.sin(a) * 15.2, 1.4).fill(f ? INK : 0xc9973a);
  }
  specimen(g, f, { r: 10.5, wash: 0xb9d6c8 });
  if (f) return;
  nucleus(g, [[0, 0.5, 7]], 0x3f6a5c);
};
const bcell: Draw = (g, f) => {
  // Antibodies studding the surface, drawn first so the body covers their roots.
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i / 6) * TAU;
    antibodyY(g, Math.cos(a) * 10, Math.sin(a) * 10, a, 9, 1.4);
  }
  specimen(g, f, { r: 12, wash: 0x9db0c2 });
  if (f) return;
  // A lymphocyte is mostly nucleus.
  nucleus(g, [[-0.5, 0.5, 8]], 0x4e5f7c);
  stipple(g, -0.5, 0.5, 6.5, 9, 5, 0.35);
};

// ---------------------------------------------------------------- pathogens

const coccus: Draw = (g, f) => specimen(g, f, { r: 13, wash: 0xa8483f });

const bacillus: Draw = (g, f) => {
  // Flagella trailing behind.
  g.moveTo(-15, -2).quadraticCurveTo(-21, -10, -26, -2).quadraticCurveTo(-30, 5, -35, -1);
  g.moveTo(-15, 2).quadraticCurveTo(-23, 7, -30, 12);
  g.moveTo(-15, 0).quadraticCurveTo(-24, -4, -31, -13);
  g.stroke({ width: 1, color: INK, cap: 'round' });
  if (f) {
    g.roundRect(-18, -9.5, 36, 19, 9.5).fill(INK);
    return;
  }
  g.roundRect(-16, -7.5, 34, 17, 8.5).fill(0x465a86);
  g.roundRect(-13, -6.5, 24, 6, 3).fill({ color: LIGHT, alpha: 0.22 });
  for (let x = -11; x <= 13; x += 3.2) g.moveTo(x, 6.5).lineTo(x + 4, 2.5);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-17, -8.5, 34, 17, 8.5).stroke({ width: 1.9, color: INK });
  g.moveTo(-10, -4.5).lineTo(8, -4.5).stroke({ width: 1.2, color: LIGHT, alpha: 0.85, cap: 'round' });
};

/** Vibrio: a comma-shaped swimmer with one whip. Faces right. */
const vibrio: Draw = (g, f) => {
  g.moveTo(-8, 3).quadraticCurveTo(-13, 9, -18, 4).quadraticCurveTo(-21, 0, -24, 5).stroke({ width: 1, color: INK, cap: 'round' });
  const comma = () => g.moveTo(-8, 3).quadraticCurveTo(1, -8, 9, 2);
  comma().stroke({ width: 8.2, color: INK, cap: 'round' });
  if (f) return;
  comma().stroke({ width: 4.8, color: 0x5f9f98, cap: 'round' });
  g.moveTo(-5, -1).quadraticCurveTo(1, -5.5, 5, -2).stroke({ width: 1.1, color: LIGHT, alpha: 0.8, cap: 'round' });
};

/** Yeast: an oval cell with a daughter budding off one shoulder and scars where earlier ones left. */
const yeast: Draw = (g, f) => {
  specimen(g, f, { r: 6.5, wash: 0xb4b872, line: 1.6 }, 12, -11);
  specimen(g, f, { r: 15, wash: 0xa9ae6a, lumps: 2, amp: 0.05, phase: 0.8 });
  if (f) return;
  g.circle(-6, 5, 3.2).stroke({ width: 0.9, color: INK, alpha: 0.6 });
  g.circle(4, 8, 2.4).stroke({ width: 0.9, color: INK, alpha: 0.6 });
  nucleus(g, [[-2, -3, 3.6]], 0x6f7440);
};

const bud: Draw = (g, f) => specimen(g, f, { r: 8, wash: 0xb4b872, line: 1.6 });

/** Klebsiella: a stout rod. Its thick capsule is a separate picture so it can be shown stripped. */
const kleb: Draw = (g, f) => {
  if (f) {
    g.roundRect(-15, -10, 30, 20, 10).fill(INK);
    return;
  }
  g.roundRect(-13, -8, 28, 18, 9).fill(0xc27e8e);
  g.roundRect(-10, -7, 18, 6, 3).fill({ color: LIGHT, alpha: 0.24 });
  for (let x = -8; x <= 9; x += 3.2) g.moveTo(x, 7.5).lineTo(x + 4, 3.5);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-14, -9, 28, 18, 9).stroke({ width: 2, color: INK });
  g.moveTo(-7, -5).lineTo(5, -5).stroke({ width: 1.2, color: LIGHT, alpha: 0.85, cap: 'round' });
};

/** A dashed, washed halo: the capsule some bacteria wear. */
const capsule =
  (rx: number, ry: number, dashes: number): Draw =>
  (g) => {
    g.ellipse(0, 0, rx, ry).fill({ color: 0xbfd0dc, alpha: 0.5 });
    for (let i = 0; i < dashes; i++) {
      const a = (i / dashes) * TAU;
      const b = a + (TAU / dashes) * 0.55;
      g.moveTo(Math.cos(a) * rx, Math.sin(a) * ry).lineTo(Math.cos(b) * rx, Math.sin(b) * ry);
    }
    g.stroke({ width: 1.6, color: INK, alpha: 0.8, cap: 'round' });
  };

/** n spheres packed like seeds in a sunflower head. */
const cluster =
  (n: number, r: number, spread: number, wash: number): Draw =>
  (g, f) => {
    for (let k = n - 1; k >= 0; k--) {
      const a = k * 2.4;
      const d = spread * Math.sqrt(k);
      specimen(g, f, { r, wash, line: 1.7 }, Math.cos(a) * d, Math.sin(a) * d);
    }
  };

const strepHead: Draw = (g, f) => {
  // Bristling with fimbriae, the hairs it grips tissue with.
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    g.moveTo(Math.cos(a) * 22, Math.sin(a) * 22).lineTo(Math.cos(a + 0.1) * 30, Math.sin(a + 0.1) * 30);
  }
  g.stroke({ width: 1.3, color: INK, cap: 'round' });
  specimen(g, f, { r: 24, wash: 0x8f3a36, line: 2.4 });
  if (f) return;
  g.circle(0, 0, 14).stroke({ width: 1, color: INK, alpha: 0.6 });
  g.circle(0, 0, 6).fill({ color: INK, alpha: 0.75 });
};

/** The Strep Queen with some of her chain curling away behind her, for the banner. */
const strepPortrait: Draw = (g, f) => {
  g.save();
  g.translateTransform(-8, -10); // centre the whole chain in the frame
  for (const [x, y, k] of [[62, -34, 0.7], [66, 4, 0.78], [50, 36, 0.86], [20, 48, 0.94], [-10, 38, 1]] as const) {
    g.save();
    g.translateTransform(x, y);
    g.scaleTransform(k, k);
    bead(g, f);
    g.restore();
  }
  g.save();
  g.translateTransform(-26, -6);
  g.scaleTransform(1.25, 1.25);
  strepHead(g, f);
  g.restore();
  g.restore();
};

const bead: Draw = (g, f) => {
  specimen(g, f, { r: 18, wash: 0xa8483f, line: 2 });
  if (!f) g.moveTo(0, -15).lineTo(0, 15).stroke({ width: 1, color: INK, alpha: 0.5 }); // the furrow where it last divided
};

/** Pseudomonas: a slim blue-green rod with one long tail, and a bead of toxin at its nose. Faces +x. */
const pseudo: Draw = (g, f) => {
  g.moveTo(-14, 0).quadraticCurveTo(-21, -8, -27, 0).quadraticCurveTo(-32, 7, -38, 0);
  g.stroke({ width: 1.1, color: INK, cap: 'round' });
  if (f) {
    g.roundRect(-16, -8, 33, 16, 8).fill(INK);
    return;
  }
  g.roundRect(-14, -6, 31, 14, 7).fill(0x4fa893);
  g.roundRect(-11, -5, 20, 5, 2.5).fill({ color: LIGHT, alpha: 0.26 });
  for (let x = -9; x <= 11; x += 3.2) g.moveTo(x, 5.5).lineTo(x + 4, 2);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-15, -7, 31, 14, 7).stroke({ width: 1.8, color: INK });
  g.circle(17.5, 0, 3.6).fill(0x6a5b98).stroke({ width: 1.2, color: INK });
  g.circle(16.5, -1, 1).fill({ color: LIGHT, alpha: 0.8 });
};
/** Listeria: a short purple rod riding a comet tail. Faces +x. */
const listeria: Draw = (g, f) => {
  for (const [y, len, w] of [[0, 30, 3.2], [-4.5, 22, 2], [4.5, 22, 2], [-8, 13, 1.2], [8, 13, 1.2]] as const) {
    g.moveTo(-10, y).quadraticCurveTo(-10 - len * 0.5, y * 1.5 + 2, -10 - len, y * 2.1).stroke({ width: w, color: f ? INK : 0xc9973a, alpha: f ? 1 : 0.75, cap: 'round' });
  }
  if (f) {
    g.roundRect(-13, -8, 27, 16, 8).fill(INK);
    return;
  }
  g.roundRect(-11, -6, 25, 14, 7).fill(0x8f6fc0);
  g.roundRect(-8, -5, 15, 5, 2.5).fill({ color: LIGHT, alpha: 0.26 });
  for (let x = -6; x <= 9; x += 3.2) g.moveTo(x, 5.5).lineTo(x + 4, 2);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-12, -7, 25, 14, 7).stroke({ width: 1.8, color: INK });
  g.moveTo(-6, -3.5).lineTo(6, -3.5).stroke({ width: 1.1, color: LIGHT, alpha: 0.85, cap: 'round' });
};
/** Clostridium: a drumstick, a rod swollen at one end by the spore inside. Faces +x. */
const clost: Draw = (g, f) => {
  if (f) {
    g.roundRect(-20, -8, 30, 16, 8).fill(INK);
    g.circle(11, 0, 12).fill(INK);
    return;
  }
  g.roundRect(-18, -6, 30, 14, 7).fill(0xb98a45);
  g.circle(12, 1, 10.5).fill(0xb98a45);
  for (let x = -14; x <= 2; x += 3.2) g.moveTo(x, 5.5).lineTo(x + 4, 2);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  g.roundRect(-19, -7, 24, 14, 7).stroke({ width: 1.9, color: INK });
  g.circle(11, 0, 10.5).fill(0xb98a45).stroke({ width: 1.9, color: INK });
  g.roundRect(-18, -5.2, 22, 10.4, 5).fill(0xb98a45);
  g.roundRect(-15, -5, 14, 4.5, 2).fill({ color: LIGHT, alpha: 0.24 });
  // The spore: a pale oval with a dark coat, the part that outlasts the cell.
  g.ellipse(11.5, 0, 6.2, 5).fill(0xf3e6c4).stroke({ width: 1.3, color: INK });
  g.ellipse(10.5, -1.2, 2.4, 1.4).fill({ color: 0xffffff, alpha: 0.8 });
  for (const [x, y] of [[-12, 1], [-6, -1], [-1, 2]] as const) g.circle(x, y, 1.1).fill({ color: 0x6a5b98, alpha: 0.9 });
};
/** Entero Queen: three fat cocci in a short chain, crusted where they grip the valve. */
const entero: Draw = (g, f) => {
  specimen(g, f, { r: 20, wash: 0x9a72b0, lumps: 4, amp: 0.05 }, -31, 8);
  specimen(g, f, { r: 20, wash: 0x9a72b0, lumps: 4, amp: 0.05, phase: 2 }, 31, 8);
  specimen(g, f, { r: 25, wash: 0xa884bd, lumps: 5, amp: 0.05, phase: 1 }, 0, -8);
  if (f) return;
  for (const [x, y] of [[-44, 20], [-30, 28], [-16, 24], [16, 25], [31, 29], [45, 19], [0, 18]] as const) g.circle(x, y, 2.4).fill(0xe6d9b8).stroke({ width: 0.9, color: INK });
};
/** Kleb Queen: one huge rod inside a slime capsule. */
const klebq: Draw = (g, f) => {
  if (f) {
    g.roundRect(-50, -31, 100, 62, 31).fill(INK);
    return;
  }
  // The capsule: a pale halo with a broken outline.
  g.roundRect(-58, -40, 116, 80, 40).fill({ color: 0xead3d9, alpha: 0.55 });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const x = Math.cos(a) * 58 * (Math.abs(Math.cos(a)) > 0.75 ? 1 : 0.96);
    g.moveTo(x, Math.sin(a) * 40).lineTo(x + Math.cos(a + 1.3) * 7, Math.sin(a) * 40 + Math.sin(a + 1.3) * 7);
  }
  g.stroke({ width: 1.4, color: INK, alpha: 0.5, cap: 'round' });
  g.roundRect(-45, -26, 92, 56, 28).fill(0xc27e8e);
  g.roundRect(-36, -22, 60, 15, 7).fill({ color: LIGHT, alpha: 0.24 });
  for (let x = -32; x <= 34; x += 4.4) g.moveTo(x, 24).lineTo(x + 10, 13);
  g.stroke({ width: 1, color: INK, alpha: 0.55 });
  g.roundRect(-46, -28, 92, 56, 28).stroke({ width: 2.6, color: INK });
  g.moveTo(-26, -17).lineTo(14, -17).stroke({ width: 1.8, color: LIGHT, alpha: 0.85, cap: 'round' });
  for (const [x, y] of [[-18, 2], [6, -4], [22, 8]] as const) g.circle(x, y, 4).fill({ color: PLUM, alpha: 0.5 });
};
/** Coli Queen: a long rod with a mane of flagella streaming behind. She faces +x. */
const coliq: Draw = (g, f) => {
  for (let i = -3; i <= 3; i++) {
    const y = i * 4.5;
    g.moveTo(-36, y)
      .quadraticCurveTo(-46, y - 9 + i, -54, y + i * 2)
      .quadraticCurveTo(-61, y + 8 + i * 2, -68, y + i * 3.4);
  }
  g.stroke({ width: 1.3, color: INK, cap: 'round' });
  if (f) {
    g.roundRect(-40, -19, 80, 38, 19).fill(INK);
    return;
  }
  g.roundRect(-36, -16, 76, 34, 17).fill(0x4f86a6);
  g.roundRect(-28, -13, 50, 10, 5).fill({ color: LIGHT, alpha: 0.24 });
  for (let x = -26; x <= 28; x += 4) g.moveTo(x, 14).lineTo(x + 7, 6);
  g.stroke({ width: 0.9, color: INK, alpha: 0.55 });
  g.roundRect(-38, -18, 76, 34, 17).stroke({ width: 2.4, color: INK });
  g.moveTo(-20, -10).lineTo(14, -10).stroke({ width: 1.6, color: LIGHT, alpha: 0.85, cap: 'round' });
};
/** Meningo Queen: two bean-shaped cells, flat sides together, bristling with pili. */
const meningo: Draw = (g, f) => {
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    g.moveTo(Math.cos(a) * 36, Math.sin(a) * 28).lineTo(Math.cos(a) * 49, Math.sin(a) * 39);
  }
  g.stroke({ width: 1.3, color: INK, cap: 'round' });
  for (const sd of [-1, 1]) {
    const bean = () => g.moveTo(sd * 3, -27).bezierCurveTo(sd * 32, -32, sd * 46, -10, sd * 42, 4).bezierCurveTo(sd * 38, 24, sd * 20, 31, sd * 3, 27).bezierCurveTo(sd * 8, 10, sd * 8, -10, sd * 3, -27).closePath();
    if (f) {
      bean().fill(INK).stroke({ width: 2.6, color: INK });
      continue;
    }
    g.moveTo(sd * 3 + 1.3, -26).bezierCurveTo(sd * 32 + 1.3, -31, sd * 46 + 1.3, -9, sd * 42 + 1.3, 5).bezierCurveTo(sd * 38 + 1.3, 25, sd * 20 + 1.3, 32, sd * 3 + 1.3, 28).closePath().fill(0xa63f4b);
    g.ellipse(sd * 22, -12, 10, 6).fill({ color: LIGHT, alpha: 0.24 });
    for (let x = 10; x <= 34; x += 3.6) g.moveTo(sd * x, 23 - x * 0.3).lineTo(sd * x + 6, 15 - x * 0.3);
    g.stroke({ width: 0.9, color: INK, alpha: 0.55 });
    bean().stroke({ width: 2.3, color: INK, join: 'round' });
    g.moveTo(sd * 14, -19).lineTo(sd * 28, -17).stroke({ width: 1.5, color: LIGHT, alpha: 0.85, cap: 'round' });
  }
};
const pneumo: Draw = (g, f) => {
  // A diplococcus: two lancet-shaped cells, blunt ends together.
  for (const s of [-1, 1]) {
    const lancet = () => g.moveTo(s * 2, -17).bezierCurveTo(s * 22, -20, s * 36, -9, s * 43, 0).bezierCurveTo(s * 36, 9, s * 22, 20, s * 2, 17).closePath();
    if (f) {
      lancet().fill(INK).stroke({ width: 2.4, color: INK });
      continue;
    }
    g.moveTo(s * 2 + 1.2, -16).bezierCurveTo(s * 22 + 1.2, -19, s * 36 + 1.2, -8, s * 43 + 1.2, 1).bezierCurveTo(s * 36 + 1.2, 10, s * 22 + 1.2, 21, s * 2 + 1.2, 18).closePath().fill(0x6a5b98);
    g.ellipse(s * 17, -6, 11, 5).fill({ color: LIGHT, alpha: 0.24 });
    for (let x = 6; x <= 34; x += 3.4) g.moveTo(s * x, 15 - x * 0.28).lineTo(s * x + 5, 9 - x * 0.28);
    g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
    lancet().stroke({ width: 2.2, color: INK, join: 'round' });
    g.moveTo(s * 8, -11).lineTo(s * 24, -11).stroke({ width: 1.4, color: LIGHT, alpha: 0.85, cap: 'round' });
  }
};

// ------------------------------------------------------------------- props

/** A doorway in the top wall. Pale, so the game can tint it: wall colour, ochre for the shop, red for the boss. */
const door =
  (shut: boolean): Draw =>
  (g) => {
    g.moveTo(-46, 22).lineTo(-46, -4).bezierCurveTo(-46, -34, 46, -34, 46, -4).lineTo(46, 22).closePath().fill(WHITE).stroke({ width: 2.2, color: INK, join: 'round' });
    const inner = () => g.moveTo(-34, 22).lineTo(-34, -2).bezierCurveTo(-34, -24, 34, -24, 34, -2).lineTo(34, 22).closePath();
    if (shut) {
      inner().fill(0xf2f2f2).stroke({ width: 1.2, color: INK });
      for (let x = -28; x <= 28; x += 5) g.moveTo(x, 20).lineTo(x, -4 - 14 * Math.sqrt(Math.max(0, 1 - (x / 34) ** 2)));
      g.stroke({ width: 1, color: INK, alpha: 0.7 });
    } else {
      inner().fill({ color: INK, alpha: 0.82 });
      g.moveTo(-8, 10).lineTo(0, 1).lineTo(8, 10).stroke({ width: 2, color: WHITE, alpha: 0.6, cap: 'round', join: 'round' });
    }
  };

/**
 * The doorway to a queen's chamber, drawn in its own colours (not tinted): half as big
 * again as a plain door, red, ringed with thorns on the wall side and with warning
 * strokes fanning into the room. The crown is a separate sprite so it stays upright
 * whichever wall the door is in.
 */
const bossDoor =
  (shut: boolean): Draw =>
  (g) => {
    // Strokes fanning out across the floor in front of the door.
    for (let i = -4; i <= 4; i++) {
      const a = Math.PI / 2 + i * 0.27;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      g.moveTo(c * 52, 30 + sn * 10).lineTo(c * 104, 30 + sn * 58);
    }
    g.stroke({ width: 2.4, color: RED, alpha: 0.4, cap: 'round' });
    for (let i = -3; i <= 4; i++) {
      const a = Math.PI / 2 + (i - 0.5) * 0.27;
      g.circle(Math.cos(a) * 84, 30 + Math.sin(a) * 40, 2).fill({ color: RED, alpha: 0.4 });
    }
    // Thorns along the outside of the arch.
    const P = [[-62, -6], [-62, -50], [62, -50], [62, -6]] as const;
    const at = (t: number) => {
      const u = 1 - t;
      const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return [0, 1].map((k) => P.reduce((sum, pt, i) => sum + pt[k as 0 | 1] * w[i]!, 0)) as [number, number];
    };
    for (let i = 0; i <= 8; i++) {
      const t = 0.04 + (i / 8) * 0.92;
      const [x, y] = at(t);
      const [x2, y2] = at(t + 0.01);
      const tx = x2 - x;
      const ty = y2 - y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = ty / len; // outward: away from the room
      const ny = -tx / len;
      const h = i % 2 ? 13 : 19;
      g.moveTo(x - (tx / len) * 6, y - (ty / len) * 6).lineTo(x + nx * h, y + ny * h).lineTo(x + (tx / len) * 6, y + (ty / len) * 6).closePath();
    }
    g.fill(0x8f3f37).stroke({ width: 1.6, color: INK, join: 'round' });
    // The arch itself.
    g.moveTo(-62, 26).lineTo(-62, -6).bezierCurveTo(-62, -50, 62, -50, 62, -6).lineTo(62, 26).closePath().fill(0xc4645a).stroke({ width: 3, color: INK, join: 'round' });
    g.moveTo(-54, 24).lineTo(-54, -5).bezierCurveTo(-54, -42, 54, -42, 54, -5).lineTo(54, 24).stroke({ width: 1, color: LIGHT, alpha: 0.55 });
    const inner = () => g.moveTo(-44, 26).lineTo(-44, -3).bezierCurveTo(-44, -33, 44, -33, 44, -3).lineTo(44, 26).closePath();
    if (shut) {
      inner().fill(0xe9c9c2).stroke({ width: 1.4, color: INK });
      for (let x = -36; x <= 36; x += 6) g.moveTo(x, 24).lineTo(x, -5 - 20 * Math.sqrt(Math.max(0, 1 - (x / 44) ** 2)));
      g.stroke({ width: 1.2, color: INK, alpha: 0.75 });
    } else {
      inner().fill({ color: 0x2a1512, alpha: 0.94 }).stroke({ width: 1.4, color: INK });
    }
  };

/** The queen's mark: floats in a queen's doorway. */
const crown: Draw = (g) => {
  g.ellipse(0, 15, 19, 4).fill({ color: INK, alpha: 0.18 });
  g.moveTo(-17, 10).lineTo(-21, -9).lineTo(-9, 0).lineTo(0, -15).lineTo(9, 0).lineTo(21, -9).lineTo(17, 10).closePath().fill(0xd9a93f).stroke({ width: 2.2, color: INK, join: 'round' });
  g.moveTo(-15, 5).lineTo(15, 5).stroke({ width: 1.4, color: INK, alpha: 0.7 });
  for (const [x, y] of [[-21, -9], [0, -15], [21, -9]] as const) g.circle(x, y, 3.4).fill(RED).stroke({ width: 1.4, color: INK });
};

/** Shown at the edge of the screen when the queen's door is out of view: the crown on a paper disc. */
const queenBadge: Draw = (g) => {
  g.circle(1.5, 2, 23).fill({ color: INK, alpha: 0.25 });
  g.circle(0, 0, 23).fill(LIGHT).stroke({ width: 3, color: RED });
  g.circle(0, 0, 18.5).stroke({ width: 1, color: INK, alpha: 0.5 });
  g.moveTo(-11, 8).lineTo(-14, -5).lineTo(-6, 1).lineTo(0, -9).lineTo(6, 1).lineTo(14, -5).lineTo(11, 8).closePath().fill(0xd9a93f).stroke({ width: 1.8, color: INK, join: 'round' });
};
/** The arrowhead that goes with it, pointing along +x. */
const pointer: Draw = (g) => {
  g.moveTo(-6, -9).lineTo(8, 0).lineTo(-6, 9).closePath().fill(RED).stroke({ width: 1.6, color: INK, join: 'round' });
};

/** The lymph node you step on to open the shop: a bean with follicles and vessels. */
const pad: Draw = (g) => {
  for (const [x1, y1, x2, y2] of [[-70, -22, -44, -12], [-72, 8, -46, 6], [-64, 34, -42, 22]] as const) g.moveTo(x1, y1).quadraticCurveTo((x1 + x2) / 2, y1, x2, y2);
  g.stroke({ width: 3, color: INK, cap: 'round' });
  g.ellipse(4, 8, 54, 34).fill({ color: INK, alpha: 0.1 });
  blob(g, 1.4, 1.2, 48, 2, 0.13, 0.4).fill(0xdcbf78);
  blob(g, -6, -7, 34, 2, 0.13, 0.4).fill({ color: LIGHT, alpha: 0.3 });
  hatch(g, 0, 0, 44, 0.4);
  for (const [x, y, r] of [[-22, -10, 8], [14, -18, 7], [24, 8, 8], [-12, 18, 7], [4, 0, 6]] as const) {
    g.circle(x, y, r).fill({ color: LIGHT, alpha: 0.55 }).stroke({ width: 0.9, color: INK, alpha: 0.7 });
    stipple(g, x, y, r - 2, 5, Math.round(x * 7 + y * 3 + 99), 0.4);
  }
  blob(g, 0, 0, 48, 2, 0.13, 0.4).stroke({ width: 2.2, color: INK, join: 'round' });
};

/** The way down to the next area: the mouth of a vessel. */
const portal: Draw = (g) => {
  g.circle(0, 0, 44).fill(0xc9736a);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU;
    g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30).lineTo(Math.cos(a) * 42, Math.sin(a) * 42);
  }
  g.stroke({ width: 0.9, color: INK, alpha: 0.55 });
  g.circle(0, 0, 44).stroke({ width: 2.2, color: INK });
  g.circle(0, 0, 29).fill({ color: INK, alpha: 0.85 });
  for (const [r, a] of [[21, 0.3], [13, 2.6]] as const) arcSeg(g, 0, 0, r, a, a + 4).stroke({ width: 1.6, color: 0xe9b8ae, cap: 'round' });
};

const heart: Draw = (g) => {
  const path = (dx: number, dy: number) => g.moveTo(dx, 10 + dy).bezierCurveTo(-16 + dx, -2 + dy, -9 + dx, -13 + dy, dx, -5 + dy).bezierCurveTo(9 + dx, -13 + dy, 16 + dx, -2 + dy, dx, 10 + dy).closePath();
  path(0.9, 0.7).fill(RED);
  for (let x = -1; x <= 9; x += 2.6) g.moveTo(x, 8 - Math.abs(x) * 0.9).lineTo(x + 3.5, 4.5 - Math.abs(x) * 0.9);
  g.stroke({ width: 0.8, color: INK, alpha: 0.55 });
  path(0, 0).stroke({ width: 1.9, color: INK, join: 'round' });
  g.moveTo(-6, -5).lineTo(-3.5, -7).stroke({ width: 1.2, color: LIGHT, cap: 'round' });
};

// --------------------------------------------------------------- shop icons

const roundel = (glyph: (g: Graphics) => void): Draw => (g) => {
  g.circle(0, 0, 20).fill(LIGHT).stroke({ width: 2, color: INK });
  g.circle(0, 0, 16.5).stroke({ width: 0.8, color: INK, alpha: 0.5 });
  glyph(g);
};

const icons: Record<string, Draw> = {
  fever: roundel((g) => {
    g.roundRect(-3, -12, 6, 18, 3).fill(LIGHT).stroke({ width: 1.6, color: INK });
    g.circle(0, 7.5, 5.2).fill(RED).stroke({ width: 1.6, color: INK });
    g.rect(-1.1, -5, 2.2, 10).fill(RED);
    for (const y of [-8, -4, 0]) g.moveTo(4.5, y).lineTo(7.5, y);
    g.stroke({ width: 1, color: INK });
  }),
  cytokines: roundel((g) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.moveTo(Math.cos(a) * 7, Math.sin(a) * 7).lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
    }
    g.stroke({ width: 1.6, color: INK, cap: 'round' });
    g.circle(0, 0, 4.2).fill(RED).stroke({ width: 1.3, color: INK });
  }),
  chemotaxis: roundel((g) => {
    for (const x of [-8, -1]) g.moveTo(x, -7).lineTo(x + 7, 0).lineTo(x, 7);
    g.stroke({ width: 2.2, color: INK, cap: 'round', join: 'round' });
    for (const [x, y] of [[-11, 0], [-13, -5], [-13, 5]] as const) g.circle(x, y, 1).fill(RED);
  }),
  pseudopods: roundel((g) => {
    blob(g, 0.8, 0.6, 9, 3, 0.4, 0.5).fill(0xcfa256);
    blob(g, 0, 0, 9, 3, 0.4, 0.5).stroke({ width: 1.5, color: INK, join: 'round' });
    g.circle(-1, 0, 2.6).fill(PLUM);
  }),
  membrane: roundel((g) => {
    g.circle(0, 0, 11).stroke({ width: 3.4, color: 0x9db0c2 });
    g.circle(0, 0, 12.7).stroke({ width: 1.2, color: INK });
    g.circle(0, 0, 9.3).stroke({ width: 1.2, color: INK });
    stipple(g, 0, 0, 7, 8, 11, 0.45);
  }),
  sleep: roundel((g) => {
    g.circle(-1, 1, 10).fill(0xdcbf78).stroke({ width: 1.4, color: INK });
    g.circle(4.5, -3.5, 8.6).fill(LIGHT);
    arcSeg(g, 4.5, -3.5, 8.6, 1.35, 3.4).stroke({ width: 1.4, color: INK });
  }),
};

// ------------------------------------------------------------------- baking

export function makeArt(renderer: Renderer): Art {
  const bake = (draw: Draw, half: number, flash = false, res = RES): Texture => {
    const g = new Graphics();
    draw(g, flash);
    const t = renderer.generateTexture({
      target: g,
      frame: new Rectangle(-half, -half, half * 2, half * 2),
      resolution: res,
      antialias: true,
    });
    g.destroy();
    return t;
  };
  const pair = (draw: Draw, half: number): Pair => ({ body: bake(draw, half), flash: bake(draw, half, true) });

  const art: Art = {
    player: pair(player, 23),
    cells: {
      neutrophil: pair(neutrophil, 16),
      macrophage: { ...pair(macrophage(false), 20), attack: bake(macrophage(true), 20) },
      bcell: pair(bcell, 22),
      nk: pair(nk, 17),
      eosinophil: pair(eosinophil, 16),
      helper: pair(helper, 19),
    },
    evolved: {
      neutrophil: pair(netCaster, 25),
      macrophage: { ...pair(giantCell(false), 26), attack: bake(giantCell(true), 26) },
      bcell: pair(plasmaCell, 26),
      nk: pair(killerCell, 23),
      eosinophil: pair(degranulator, 24),
      helper: pair(effector, 24),
    },
    net: bake((g) => {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        g.moveTo(0, 0).quadraticCurveTo(Math.cos(a + 0.25) * 34, Math.sin(a + 0.25) * 34, Math.cos(a) * 62, Math.sin(a) * 62);
      }
      for (const r of [20, 38, 56]) blob(g, 0, 0, r, 9, 0.07, r).stroke({ width: 1, color: WHITE, alpha: 0.9 });
      g.stroke({ width: 1.3, color: WHITE, cap: 'round' });
      for (let i = 0; i < 9; i++) g.circle(Math.cos((i / 9) * TAU) * 62, Math.sin((i / 9) * TAU) * 62, 2.2).fill(WHITE);
    }, 66),
    enemies: {
      hypha: pair(hypha, 28),
      cyst: pair(cyst, 17),
      spore: pair(spore, 12),
      diph: pair(diph, 24),
      mold: pair(mold, 28),
      malaria: pair(malaria, 17),
      mero: pair(mero, 9),
      chain: pair(chain, 26),
      link: pair(link, 11),
      salmo: pair(salmo, 30),
      amoeba: pair(amoeba, 30),
      coccus: pair(coccus, 17),
      bacillus: pair(bacillus, 38),
      colony: pair(cluster(9, 8.5, 6.2, 0xa8483f), 30),
      vibrio: pair(vibrio, 26),
      yeast: pair(yeast, 22),
      bud: pair(bud, 11),
      kleb: pair(kleb, 18),
      strep: pair(strepHead, 33),
      bead: pair(bead, 22),
      pneumo: pair(pneumo, 48),
      staph: pair(cluster(13, 15, 11, 0xd3a23f), 60),
      pseudo: pair(pseudo, 40),
      listeria: pair(listeria, 46),
      clost: pair(clost, 26),
      entero: pair(entero, 58),
      klebq: pair(klebq, 64),
      coliq: pair(coliq, 72),
      meningo: pair(meningo, 54),
    },
    shadow: bake((g) => g.ellipse(0, 0, 16, 6).fill({ color: INK, alpha: 0.16 }), 17),
    // The dashed red ring a plate uses to say "this one".
    field: bake((g) => {
      for (let i = 0; i < 30; i++) arcSeg(g, 0, 0, 95, (i / 30) * TAU, (i / 30) * TAU + 0.11);
      g.stroke({ width: 1.8, color: WHITE, cap: 'round' });
    }, 99),
    glow: bake((g) => {
      for (let i = 7; i >= 1; i--) g.circle(0, 0, 6.5 * i).fill({ color: WHITE, alpha: 0.075 });
    }, 48),
    spikes: bake((g) => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        g.moveTo(c * 25 - sn * 3, sn * 25 + c * 3).lineTo(c * 35, sn * 35).lineTo(c * 25 + sn * 3, sn * 25 - c * 3).closePath();
      }
      g.fill(WHITE).stroke({ width: 1, color: INK, join: 'round' });
    }, 38),
    membrane: bake((g) => g.circle(0, 0, 27).stroke({ width: 2, color: WHITE }), 30),
    reticle: bake((g) => {
      for (let i = 0; i < 16; i++) arcSeg(g, 0, 0, 30, (i / 16) * TAU, (i / 16) * TAU + 0.2).stroke({ width: 1.6, color: RED, cap: 'round' });
    }, 33),
    pellet: bake((g) => {
      g.moveTo(-18, -2.5).lineTo(-8, -2.5).moveTo(-21, 0).lineTo(-8, 0).moveTo(-18, 2.5).lineTo(-8, 2.5).stroke({ width: 0.9, color: INK, alpha: 0.7 });
      g.ellipse(0, 0, 6.5, 3.8).fill(LIGHT).stroke({ width: 1.5, color: INK });
    }, 23),
    antibody: bake((g) => antibodyY(g, -7, 0, 0, 15, 2.3), 13),
    toxin: bake((g) => {
      g.circle(0.7, 0.6, 6).fill(0x6a5b98);
      g.circle(0, 0, 6).stroke({ width: 1.6, color: INK });
      g.circle(-2, -2, 1.5).fill({ color: LIGHT, alpha: 0.8 });
    }, 9),
    antigen: bake((g) => {
      g.poly([0.8, -6.4, 7.6, 5.6, -6, 5.6]).fill(0xc9973a);
      g.poly([0, -7, 6.8, 5, -6.8, 5]).stroke({ width: 1.5, color: INK, join: 'round' });
    }, 10),
    // A surveyor's mark where a germ is about to appear.
    cross: bake((g) => {
      g.moveTo(-9, -9).lineTo(9, 9).moveTo(-9, 9).lineTo(9, -9).stroke({ width: 2, color: RED, cap: 'round' });
      g.circle(0, 0, 12.5).stroke({ width: 1, color: RED, alpha: 0.8 });
    }, 15),
    ring: bake((g) => g.circle(0, 0, 16).stroke({ width: 1.8, color: WHITE }), 19),
    dot: bake((g) => g.circle(0, 0, 4).fill(WHITE), 6),
    // An ink blot.
    splat: bake((g) => {
      blob(g, 0, 0, 14, 7, 0.24, 1.3).fill(WHITE);
      for (const [x, y, r] of [[19, 6, 2.6], [-17, -11, 2], [-6, 20, 2.4], [12, -18, 1.6], [23, -4, 1.2]] as const) g.circle(x, y, r).fill(WHITE);
    }, 26),
    doorOpen: bake(door(false), 52),
    doorShut: bake(door(true), 52),
    doorBoss: bake(bossDoor(false), 112),
    doorBossShut: bake(bossDoor(true), 112),
    crown: bake(crown, 30),
    queenBadge: bake(queenBadge, 28),
    pointer: bake(pointer, 12),
    pad: bake(pad, 78),
    portal: bake(portal, 48),
    // A patch of living tissue: seven cells packed like cobbles, each with its nucleus. Pale, so it can be tinted as it suffers.
    ward: bake((g) => {
      g.ellipse(3, 5, 48, 44).fill({ color: INK, alpha: 0.12 });
      const cells: [number, number][] = [[0, 0]];
      for (let i = 0; i < 6; i++) cells.push([Math.cos((i / 6) * TAU + 0.3) * 27, Math.sin((i / 6) * TAU + 0.3) * 25]);
      cells.forEach(([x, y], i) => blob(g, x + 1, y + 1, 16.5, 5, 0.09, i * 1.3).fill(0xf3d9cf));
      cells.forEach(([x, y], i) => blob(g, x, y, 16.5, 5, 0.09, i * 1.3).stroke({ width: 1.8, color: INK, join: 'round' }));
      for (const [x, y] of cells) g.circle(x + 1.5, y - 1, 4.6).fill(PLUM).stroke({ width: 1, color: INK });
      hatch(g, 0, 0, 44, 0.3);
    }, 56),
    heart: bake(heart, 16),
    redCell: bake((g) => {
      g.circle(0.8, 0.6, 11).fill(RED);
      g.ellipse(0, 0.5, 5.5, 4.5).fill({ color: INK, alpha: 0.22 });
      g.circle(0, 0, 11).stroke({ width: 1.3, color: INK });
    }, 14),
    // The slippery coat around a pneumococcus, and the smaller one on a Klebsiella.
    capsule: bake(capsule(60, 40, 30), 64),
    capsuleSmall: bake(capsule(25, 20, 16), 28),
    icons: {},
    // About 520 pixels across each, whatever the specimen's own size.
    portraits: {
      player: bake(player, 23, false, 11),
      strep: bake(strepPortrait, 74, false, 3.6),
      pneumo: bake(pneumo, 48, false, 5.4),
      staph: bake(cluster(13, 15, 11, 0xd3a23f), 60, false, 4.3),
      entero: bake(entero, 58, false, 4.5),
      klebq: bake(klebq, 64, false, 4.1),
      coliq: bake(coliq, 72, false, 3.6),
      meningo: bake(meningo, 54, false, 4.8),
    },
  };
  for (const [id, draw] of Object.entries(icons)) art.icons[id] = bake(draw, 23);
  return art;
}

// --------------------------------------------------------------------- room

const ORGAN_WASH: Record<Obstacle['kind'], number> = {
  tonsil: 0xdba79c,
  uvula: 0xdba79c,
  alveolus: 0xecd0c3,
  valve: 0xe3cfa0,
  clot: 0x9a4a40,
  lobule: 0xc99a72,
  glomerulus: 0xf0d6cc,
  neuron: 0xcfc8dc,
};

/**
 * One room, engraved: the wall as a washed band between two ink lines, a floor
 * of barely-there tissue cells, then its anatomy and the leader lines for the
 * labels. Baked to a single texture each time you enter a room, because drawing
 * hundreds of antialiased shapes every frame costs far more than the whole
 * fight on top of it.
 */
export function bakeRoom(renderer: Renderer, l: Layout, f: FloorDef, seed: number): Texture {
  const g = new Graphics();
  const n = SHAPE_STEPS;
  const ring = (grow: number) => {
    const pts: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      pts.push(Math.cos(a) * (l.shape[i]! + grow), Math.sin(a) * (l.shape[i]! + grow));
    }
    return pts;
  };

  // Wall: wash, ticks across it like an engraver's shading, ink either side.
  g.poly(ring(17)).fill(f.wall);
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * TAU;
    const r = l.shape[i]!;
    g.moveTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4)).lineTo(Math.cos(a) * (r + 13), Math.sin(a) * (r + 13));
  }
  g.stroke({ width: 0.8, color: INK, alpha: 0.4 });
  g.poly(ring(17)).stroke({ width: 2.2, color: INK, join: 'round' });
  g.poly(ring(0)).fill(f.paper).stroke({ width: 1.6, color: INK, join: 'round' });

  // Floor: faint tissue cells. Kept very quiet so specimens stand out.
  let s = (seed % 2147483646) + 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const step = 86;
  for (let row = -5; row <= 5; row++) {
    for (let col = -8; col <= 8; col++) {
      const x = (col + (row & 1 ? 0.5 : 0)) * step + (rnd() - 0.5) * 18;
      const y = row * step * 0.87 + (rnd() - 0.5) * 18;
      const r = 35 + rnd() * 6;
      const ph = rnd() * 6;
      const nx = x + (rnd() - 0.5) * 14;
      const ny = y + (rnd() - 0.5) * 14;
      if (!isInside(l, x, y, r + 8) || insideObstacle(l, x, y, r * 0.5)) continue;
      blob(g, x, y, r, 5, 0.07, ph).stroke({ width: 0.8, color: INK, alpha: 0.1 });
      g.circle(nx, ny, 5).stroke({ width: 0.7, color: INK, alpha: 0.1 });
      stipple(g, nx, ny, 3.5, 3, Math.floor(rnd() * 9999) + 1, 0.14);
    }
  }

  // Soft terrain.
  for (const z of l.zones) {
    if (z.kind === 'mucus') {
      blob(g, z.x, z.y, z.r, 6, 0.08, z.x).fill({ color: 0xc3c98a, alpha: 0.34 });
      blob(g, z.x, z.y, z.r, 6, 0.08, z.x).stroke({ width: 1, color: INK, alpha: 0.3 });
      blob(g, z.x - 4, z.y - 5, z.r * 0.68, 5, 0.1, z.y).stroke({ width: 0.8, color: INK, alpha: 0.22 });
      blob(g, z.x + 6, z.y + 4, z.r * 0.36, 4, 0.12, z.x + z.y).stroke({ width: 0.8, color: INK, alpha: 0.2 });
    } else {
      g.circle(z.x, z.y, z.r).fill({ color: 0xa9b4bd, alpha: 0.13 });
      // Rows of tiny hairs, all leaning the way they sweep.
      for (let y = -z.r; y <= z.r; y += 13) {
        for (let x = -z.r + ((y / 13) & 1 ? 6 : 0); x <= z.r; x += 12) {
          if (x * x + y * y > (z.r - 6) ** 2) continue;
          const px = z.x + x;
          const py = z.y + y;
          g.moveTo(px, py).quadraticCurveTo(px + z.dx * 4 - z.dy * 2, py + z.dy * 4 + z.dx * 2, px + z.dx * 9, py + z.dy * 9);
        }
      }
      g.stroke({ width: 0.9, color: INK, alpha: 0.34, cap: 'round' });
      g.circle(z.x, z.y, z.r).stroke({ width: 0.8, color: INK, alpha: 0.22 });
    }
  }

  // Organs, one union per group, each on a soft hatched shadow.
  const groups = new Map<number, Obstacle[]>();
  for (const o of l.obstacles) groups.set(o.group, [...(groups.get(o.group) ?? []), o]);
  for (const parts of groups.values()) {
    for (const o of parts) g.ellipse(o.x + 5, o.y + 8, o.r, o.r * 0.9).fill({ color: INK, alpha: 0.1 });
    const kind = parts[0]!.kind;
    union(g, parts, ORGAN_WASH[kind]);
    for (const o of parts) {
      if (kind === 'tonsil') {
        // Crypts: the pits that give a tonsil its pocked surface.
        for (let i = 0; i < 6; i++) {
          const a = i * 1.1 + o.x;
          const d = o.r * (0.25 + 0.38 * ((i * 37) % 10) / 10);
          g.ellipse(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 4.5, 2.6).fill({ color: INK, alpha: 0.5 });
        }
      } else if (kind === 'alveolus') {
        // The net of capillaries wrapped round each air sac.
        arcSeg(g, o.x, o.y, o.r * 0.62, 0.4, 2.6).stroke({ width: 1, color: RED, alpha: 0.7 });
        arcSeg(g, o.x, o.y, o.r * 0.36, 3.4, 5.6).stroke({ width: 1, color: RED, alpha: 0.7 });
      } else if (kind === 'clot') {
        g.circle(o.x, o.y, o.r * 0.4).fill({ color: INK, alpha: 0.3 });
      } else if (kind === 'lobule') {
        // Cords of liver cells running in to the central vein.
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + o.x;
          g.moveTo(o.x + Math.cos(a) * o.r * 0.3, o.y + Math.sin(a) * o.r * 0.3).lineTo(o.x + Math.cos(a + 0.12) * o.r * 0.86, o.y + Math.sin(a + 0.12) * o.r * 0.86);
        }
        g.stroke({ width: 0.9, color: INK, alpha: 0.4, cap: 'round' });
        g.circle(o.x, o.y, o.r * 0.2).fill(RED).stroke({ width: 1.2, color: INK });
        for (let i = 0; i < 6; i++) g.circle(o.x + Math.cos((i / 6) * TAU + 0.5) * o.r * 0.93, o.y + Math.sin((i / 6) * TAU + 0.5) * o.r * 0.93, 2.6).fill({ color: 0x6e8f5a, alpha: 0.9 });
      } else if (kind === 'glomerulus') {
        // A knot of capillaries inside its cup.
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4 + o.y;
          const d = o.r * (i ? 0.38 : 0);
          arcSeg(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, o.r * 0.3, a, a + 4.4).stroke({ width: 2.2, color: RED, alpha: 0.75, cap: 'round' });
        }
        arcSeg(g, o.x, o.y, o.r * 0.84, 0.6, 5.2).stroke({ width: 1, color: INK, alpha: 0.5 });
      } else if (kind === 'neuron') {
        // Dendrites reaching out, and the axon trailing away.
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + o.x * 0.7;
          const len = o.r * (i === 0 ? 2.5 : 1.7);
          const ex = o.x + Math.cos(a) * len;
          const ey = o.y + Math.sin(a) * len;
          g.moveTo(o.x + Math.cos(a) * o.r * 0.95, o.y + Math.sin(a) * o.r * 0.95).quadraticCurveTo(o.x + Math.cos(a + 0.25) * len * 0.7, o.y + Math.sin(a + 0.25) * len * 0.7, ex, ey);
          if (i) g.moveTo(o.x + Math.cos(a + 0.1) * len * 0.75, o.y + Math.sin(a + 0.1) * len * 0.75).lineTo(o.x + Math.cos(a - 0.3) * len * 1.05, o.y + Math.sin(a - 0.3) * len * 1.05);
        }
        g.stroke({ width: 1.5, color: INK, alpha: 0.7, cap: 'round' });
        g.circle(o.x, o.y, o.r * 0.42).fill({ color: PLUM, alpha: 0.75 }).stroke({ width: 1, color: INK });
        g.circle(o.x + 2, o.y - 1, o.r * 0.14).fill(INK);
      }
    }
    if (kind === 'clot') {
      // Fibrin strands binding the platelets.
      const c = parts[0]!;
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9;
        g.moveTo(c.x + Math.cos(a) * 44, c.y + Math.sin(a) * 44).lineTo(c.x - Math.cos(a + 0.5) * 40, c.y - Math.sin(a + 0.5) * 40);
      }
      g.stroke({ width: 0.8, color: INK, alpha: 0.45 });
    }
  }

  // Leader lines for the labels (the text itself is added by the game).
  for (const b of l.labels) {
    g.moveTo(b.x, b.y).lineTo(b.tx, b.ty).lineTo(b.tx + (b.right ? 14 : -14), b.ty).stroke({ width: 0.9, color: INK, alpha: 0.85 });
    g.circle(b.x, b.y, 2).fill(INK);
  }

  const tex = renderer.generateTexture({
    target: g,
    frame: new Rectangle(-ROOM_HW - 40, -ROOM_HH - 40, (ROOM_HW + 40) * 2, (ROOM_HH + 40) * 2),
    resolution: 2,
    antialias: true,
  });
  g.destroy();
  return tex;
}
