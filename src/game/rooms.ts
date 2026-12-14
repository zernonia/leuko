// Room shapes and the anatomy inside them.
//
// Every room is "star-shaped": its wall is a radius for each angle around the
// room's centre, stored as a table. That one idea keeps everything cheap:
//   - is a point inside?            distance < radius at its angle
//   - push something back inside    shrink its distance to that radius
//   - where is the north door?      the wall radius straight up
// Shapes are generated from a seed, so each room is unique but the same every
// time you walk back into it.
import { ROOM_HH, ROOM_HW } from './data';

export interface Vec {
  x: number;
  y: number;
}

export type ObstacleKind = 'tonsil' | 'uvula' | 'alveolus' | 'valve' | 'clot' | 'lobule' | 'glomerulus' | 'neuron';

/** Solid anatomy: blocks movement and shots. Circles in the same group are drawn as one organ. */
export interface Obstacle extends Vec {
  r: number;
  kind: ObstacleKind;
  group: number;
}

/** Soft terrain. Mucus slows; cilia push along (dx, dy). */
export interface Zone extends Vec {
  r: number;
  kind: 'mucus' | 'cilia';
  dx: number;
  dy: number;
}

/** A textbook label: a leader line from (x, y) to (tx, ty), text beside it. */
export interface Label extends Vec {
  tx: number;
  ty: number;
  text: string;
  right: boolean; // text runs to the right of (tx, ty)
}

export interface Layout {
  name: string;
  shape: Float32Array; // wall radius for each of N angles
  obstacles: Obstacle[];
  zones: Zone[];
  labels: Label[];
  flow: Vec | null; // blood current pushing everything, units per second
  breath: Vec | null; // lungs: a current that swings in and out with each breath
  pulse: boolean; // bloodstream and heart: the current surges with each beat
  cells: boolean; // drifting red blood cells
}

export type RoomType = 'start' | 'combat' | 'shop' | 'boss';

const N = 360;
const TAU = Math.PI * 2;

/** Small seeded random generator (mulberry32). */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --------------------------------------------------------------- geometry

export function radiusAt(l: Layout, ang: number) {
  const t = ((((ang / TAU) % 1) + 1) % 1) * N;
  const i = Math.floor(t) % N;
  const f = t - Math.floor(t);
  return l.shape[i]! * (1 - f) + l.shape[(i + 1) % N]! * f;
}

/** Pull a point back inside the wall. Returns true if it had to move. */
export function clampInside(l: Layout, p: Vec, rad: number) {
  const d = Math.hypot(p.x, p.y);
  if (d < 1) return false;
  const lim = radiusAt(l, Math.atan2(p.y, p.x)) - rad;
  if (d <= lim) return false;
  p.x *= lim / d;
  p.y *= lim / d;
  return true;
}

export function isInside(l: Layout, x: number, y: number, margin = 0) {
  return Math.hypot(x, y) < radiusAt(l, Math.atan2(y, x)) - margin;
}

export function insideObstacle(l: Layout, x: number, y: number, rad = 0) {
  for (const o of l.obstacles) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + rad) ** 2) return true;
  return false;
}

/** A random open spot: inside the wall by `margin`, clear of obstacles. */
export function randomSpot(l: Layout, rnd: () => number, margin: number): Vec {
  for (let i = 0; i < 30; i++) {
    const a = rnd() * TAU;
    const d = Math.sqrt(rnd()) * (radiusAt(l, a) - margin);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (!insideObstacle(l, x, y, margin * 0.5)) return { x, y };
  }
  return { x: 0, y: 0 };
}

const DOOR_ANGLE = { n: -Math.PI / 2, e: 0, s: Math.PI / 2, w: Math.PI } as const;

/** Where the wall is in a compass direction: the middle of that doorway. */
export function doorPoint(l: Layout, dir: keyof typeof DOOR_ANGLE): Vec {
  const a = DOOR_ANGLE[dir];
  const r = radiusAt(l, a);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r };
}

// ----------------------------------------------------------------- shapes

/** Radius of a superellipse: n = 2 is an oval, bigger n is boxier. */
function superR(a: number, hw: number, hh: number, n: number) {
  return Math.pow(Math.pow(Math.abs(Math.cos(a)) / hw, n) + Math.pow(Math.abs(Math.sin(a)) / hh, n), -1 / n);
}

/**
 * An organic outline: a superellipse pinched in between the four compass
 * points. `depth` is how far each diagonal is pinched (0 to about 0.4), one per
 * quadrant, so two deep neighbours make a bean and four make a clover. The wall
 * stays put at the compass points, which is where doors go.
 */
function organic(rnd: () => number, hw: number, hh: number, n: number, depth: number[]) {
  const p1 = rnd() * TAU;
  const p2 = rnd() * TAU;
  const s = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const q = Math.floor(a / (Math.PI / 2)) % 4;
    const pinch = Math.sin(2 * a) ** 2 * depth[q]!;
    s[i] = superR(a, hw, hh, n) * (1 - pinch) * (1 + 0.012 * Math.sin(7 * a + p1) + 0.009 * Math.sin(12 * a + p2));
  }
  return s;
}

/** The final chamber: a heart, with the cleft at the top. */
function heart() {
  const s = new Float32Array(N);
  const k = 22.5;
  for (let t = 0; t < TAU; t += 0.0015) {
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const x = hx * k * 1.2;
    const y = -(hy + 2) * k; // centre the table a little below the cleft
    const i = Math.round(((((Math.atan2(y, x) / TAU) % 1) + 1) % 1) * N) % N;
    s[i] = Math.max(s[i]!, Math.hypot(x, y));
  }
  for (let i = 0; i < N; i++) if (!s[i]) s[i] = s[(i + N - 1) % N]!; // fill any angle the curve skipped
  return s;
}

// ---------------------------------------------------------------- anatomy

/** Can a free-standing organ of radius r sit at (x, y)? Keeps the middle, the door lanes and walkways clear. */
function fits(l: Layout, x: number, y: number, r: number) {
  const d = Math.hypot(x, y);
  if (d < 150 + r * 0.5) return false;
  if (d + r + 52 > radiusAt(l, Math.atan2(y, x))) return false;
  if (Math.abs(x) < r + 62 || Math.abs(y) < r + 54) return false;
  for (const o of l.obstacles) if (Math.hypot(o.x - x, o.y - y) < o.r + r + 52) return false;
  return true;
}

function label(l: Layout, x: number, y: number, text: string) {
  const right = x >= 0;
  // Leader runs up and outward, textbook style, but stays inside the room.
  let tx = x + (right ? 64 : -64);
  let ty = y - 58;
  if (!isInside(l, tx, ty, 60)) ty = y + 58;
  if (!isInside(l, tx, ty, 60)) tx = x + (right ? -64 : 64);
  l.labels.push({ x, y, tx, ty, text, right: tx >= x });
}

/** Something growing in from the wall: a chain of shrinking circles along a spoke. */
function hang(l: Layout, ang: number, radii: number[], kind: ObstacleKind, group: number) {
  let d = radiusAt(l, ang) - radii[0]! * 0.35;
  for (const r of radii) {
    l.obstacles.push({ x: Math.cos(ang) * d, y: Math.sin(ang) * d, r, kind, group });
    d -= r * 1.25;
  }
}

type Feature = (l: Layout, rnd: () => number, group: () => number) => void;

const tonsils: Feature = (l, rnd, group) => {
  let named = false;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      const x = side * (230 + rnd() * 150);
      const y = (rnd() < 0.5 ? -1 : 1) * (115 + rnd() * 90);
      const r = 46 + rnd() * 10;
      if (!fits(l, x, y, r)) continue;
      l.obstacles.push({ x, y, r, kind: 'tonsil', group: group() });
      if (!named) label(l, x, y - r * 0.5, 'Tonsil');
      named = true;
      break;
    }
  }
};

const uvula: Feature = (l, rnd, group) => {
  const ang = -Math.PI / 2 + (rnd() < 0.5 ? -1 : 1) * (0.42 + rnd() * 0.3);
  hang(l, ang, [34, 27, 20], 'uvula', group());
  const tip = l.obstacles[l.obstacles.length - 1]!;
  label(l, tip.x, tip.y + 6, 'Uvula');
};

const mucus: Feature = (l, rnd) => {
  let named = false;
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < 20; i++) {
      const r = 70 + rnd() * 30;
      const p = randomSpot(l, rnd, r + 14);
      if (Math.hypot(p.x, p.y) < 140 || l.zones.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < z.r + r)) continue;
      l.zones.push({ ...p, r, kind: 'mucus', dx: 0, dy: 0 });
      if (!named) label(l, p.x, p.y, 'Mucus, slows germs');
      named = true;
      break;
    }
  }
};

const alveoli: Feature = (l, rnd, group) => {
  let named = false;
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 24; i++) {
      const a = rnd() * TAU;
      const d = 190 + rnd() * 260;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d;
      if (!fits(l, x, y, 52)) continue;
      const g = group();
      const spin = rnd() * TAU;
      for (let k = 0; k < 3; k++) {
        const b = spin + (k / 3) * TAU;
        l.obstacles.push({ x: x + Math.cos(b) * 24, y: y + Math.sin(b) * 24, r: 26 + rnd() * 7, kind: 'alveolus', group: g });
      }
      if (!named) label(l, x, y - 30, 'Alveoli (air sacs)');
      named = true;
      break;
    }
  }
};

const cilia: Feature = (l, rnd) => {
  let named = false;
  for (let n = 0; n < 2; n++) {
    for (let i = 0; i < 20; i++) {
      const r = 75 + rnd() * 30;
      const p = randomSpot(l, rnd, r + 14);
      const d = Math.hypot(p.x, p.y);
      if (d < 150 || l.zones.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < z.r + r)) continue;
      l.zones.push({ ...p, r, kind: 'cilia', dx: p.x / d, dy: p.y / d }); // sweep outward, away from the middle
      if (!named) label(l, p.x, p.y, 'Cilia, sweep germs out');
      named = true;
      break;
    }
  }
};

const valves: Feature = (l, rnd, group) => {
  const x = (rnd() < 0.5 ? -1 : 1) * (210 + rnd() * 90);
  for (const up of [-1, 1]) hang(l, Math.atan2(up * 300, x), [34, 26], 'valve', group());
  const tip = l.obstacles[l.obstacles.length - 1]!;
  label(l, tip.x, tip.y - 8, 'Valve');
};

const clot: Feature = (l, rnd, group) => {
  for (let i = 0; i < 30; i++) {
    const a = rnd() * TAU;
    const d = 180 + rnd() * 220;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (!fits(l, x, y, 44)) continue;
    const g = group();
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * TAU + rnd();
      const rr = k === 0 ? 0 : 22;
      l.obstacles.push({ x: x + Math.cos(b) * rr, y: y + Math.sin(b) * rr, r: 15 + rnd() * 6, kind: 'clot', group: g });
    }
    label(l, x, y - 26, 'Clot (platelets)');
    return;
  }
};

/** Clusters of round organs, like the alveoli, under any name. */
const clusters =
  (kind: ObstacleKind, text: string, sets: number, per: number, r: number): Feature =>
  (l, rnd, group) => {
    let named = false;
    for (let n = 0; n < sets; n++) {
      for (let i = 0; i < 24; i++) {
        const a = rnd() * TAU;
        const d = 190 + rnd() * 260;
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        if (!fits(l, x, y, r * 2)) continue;
        const g = group();
        const spin = rnd() * TAU;
        for (let k = 0; k < per; k++) {
          const b = spin + (k / per) * TAU;
          const off = per > 1 ? r * 0.9 : 0;
          l.obstacles.push({ x: x + Math.cos(b) * off, y: y + Math.sin(b) * off, r: r * (0.9 + rnd() * 0.25), kind, group: g });
        }
        if (!named) label(l, x, y - r, text);
        named = true;
        break;
      }
    }
  };
/** A soft patch that slows or sweeps, under any name. */
const patch =
  (kind: 'mucus' | 'cilia', text: string): Feature =>
  (l, rnd) => {
    let named = false;
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < 20; i++) {
        const r = 72 + rnd() * 30;
        const p = randomSpot(l, rnd, r + 14);
        const d = Math.hypot(p.x, p.y);
        if (d < 145 || l.zones.some((z) => Math.hypot(z.x - p.x, z.y - p.y) < z.r + r)) continue;
        l.zones.push({ ...p, r, kind, dx: kind === 'cilia' ? p.x / d : 0, dy: kind === 'cilia' ? p.y / d : 0 });
        if (!named) label(l, p.x, p.y, text);
        named = true;
        break;
      }
    }
  };
/** Something hanging in from the wall, like the uvula. */
const hanging =
  (kind: ObstacleKind, text: string, radii: number[]): Feature =>
  (l, rnd, group) => {
    const ang = (rnd() < 0.5 ? -1 : 1) * (Math.PI / 2) + (rnd() < 0.5 ? -1 : 1) * (0.42 + rnd() * 0.3);
    hang(l, ang, radii, kind, group());
    const tip = l.obstacles[l.obstacles.length - 1]!;
    label(l, tip.x, tip.y + 6, text);
  };

const FEATURES: Feature[][] = [
  [tonsils, uvula, mucus],
  [alveoli, cilia, mucus],
  [valves, clot],
  // Heart: valves, the cords that hold them, and clots on the walls.
  [valves, hanging('uvula', 'Papillary muscle', [32, 25, 18]), clot],
  // Liver: lobules to weave between, and pools of bile.
  [clusters('lobule', 'Lobule', 3, 1, 44), patch('mucus', 'Bile, slows germs'), patch('cilia', 'Sinusoid current')],
  // Kidney: the filters, and the pull of the tubules.
  [clusters('glomerulus', 'Glomerulus (filter)', 3, 1, 36), patch('cilia', 'Tubule current'), patch('mucus', 'Filtrate, slows germs')],
  // Brain: nerve cells and the folds of the surface.
  [clusters('neuron', 'Neuron', 4, 1, 24), hanging('uvula', 'Fold (gyrus)', [36, 30, 24, 18]), patch('mucus', 'Glia, slow germs')],
];

const NAMES = {
  start: ['Nasopharynx', 'Trachea', 'Aorta', 'Right atrium', 'Portal vein', 'Renal artery', 'Carotid artery'],
  boss: ['Tonsillar crypt', 'Lower lobe', 'The heart', 'Mitral valve', 'Hepatic lobe', 'Renal pelvis', 'Meninges'],
  combat: [
    ['Pharynx', 'Tonsillar fossa', 'Soft palate', 'Larynx', 'Epiglottis', 'Vestibule'],
    ['Bronchus', 'Bronchiole', 'Alveolar sac', 'Alveolar duct', 'Lobule', 'Pleural edge'],
    ['Artery', 'Arteriole', 'Capillary bed', 'Venule', 'Vein', 'Vena cava'],
    ['Left atrium', 'Left ventricle', 'Right ventricle', 'Septum', 'Aortic root', 'Auricle'],
    ['Sinusoid', 'Portal triad', 'Right lobe', 'Left lobe', 'Central vein', 'Bile duct'],
    ['Cortex', 'Medulla', 'Renal column', 'Calyx', 'Loop of Henle', 'Collecting duct'],
    ['Frontal lobe', 'Temporal lobe', 'Ventricle', 'Brainstem', 'Cerebellum', 'Choroid plexus'],
  ],
};

/** Build one room. Same floor, type and seed always give the same room. */
export function makeLayout(floor: number, type: RoomType, seed: number): Layout {
  const rnd = seeded(seed);
  const between = (a: number, b: number) => a + rnd() * (b - a);
  let groups = 0;
  const group = () => ++groups;
  const l: Layout = { name: '', shape: new Float32Array(N), obstacles: [], zones: [], labels: [], flow: null, breath: null, pulse: false, cells: floor === 2 || floor === 3 };

  if (type === 'shop') {
    // A lymph node is bean-shaped, so its room is too.
    const side = rnd() < 0.5;
    const d = side ? [0.34, 0, 0, 0.3] : [0, 0.3, 0.34, 0];
    l.shape = organic(rnd, ROOM_HW * 0.6, ROOM_HH * 0.8, 2.3, d);
    l.name = 'Lymph node';
    l.cells = false;
    return l;
  }
  if (type === 'start') {
    l.shape = organic(rnd, ROOM_HW * 0.72, ROOM_HH * 0.82, 2.5, [0.1, 0.14, 0.1, 0.14]);
    l.name = NAMES.start[floor]!;
    return l;
  }
  if (type === 'boss') {
    l.name = NAMES.boss[floor]!;
    if (floor === 0) {
      // The strep queen's lair: a wide chamber between two tonsils.
      l.shape = organic(rnd, ROOM_HW * 0.96, ROOM_HH * 0.98, 2.7, [0.07, 0.07, 0.07, 0.07]);
      for (const s of [-1, 1]) l.obstacles.push({ x: s * 400, y: s * 150, r: 54, kind: 'tonsil', group: group() });
      label(l, 400, 120, 'Tonsil');
    } else if (floor === 1) {
      // A four-lobed air sac, with alveoli to hide behind when the toxin flies.
      l.shape = organic(rnd, ROOM_HW * 0.92, ROOM_HH, 2.3, [0.27, 0.27, 0.27, 0.27]);
      for (const [x, y] of [[-250, -130], [250, 130]] as const) {
        const g = group();
        for (let k = 0; k < 3; k++) l.obstacles.push({ x: x + Math.cos(k * 2.1) * 24, y: y + Math.sin(k * 2.1) * 24, r: 28, kind: 'alveolus', group: g });
      }
      label(l, 250, 100, 'Alveoli (air sacs)');
    } else if (floor === 2) {
      l.shape = heart();
    } else if (floor === 3) {
      // Between two leaflets of a valve.
      l.shape = organic(rnd, ROOM_HW * 0.94, ROOM_HH * 0.98, 2.4, [0.16, 0.16, 0.16, 0.16]);
      for (const up of [-1, 1]) hang(l, Math.atan2(up * 300, up * 120), [38, 30, 22], 'valve', group());
      label(l, 120, -200, 'Valve leaflet');
    } else if (floor === 4) {
      // A wide lobe with two lobules to put between you and the slime.
      l.shape = organic(rnd, ROOM_HW * 0.98, ROOM_HH, 2.9, [0.05, 0.12, 0.05, 0.12]);
      for (const s of [-1, 1]) l.obstacles.push({ x: s * 330, y: -s * 120, r: 50, kind: 'lobule', group: group() });
      label(l, 330, -150, 'Lobule');
    } else if (floor === 5) {
      // Open and round: she needs room to swim laps.
      l.shape = organic(rnd, ROOM_HW * 0.9, ROOM_HH, 2.2, [0.04, 0.04, 0.04, 0.04]);
    } else {
      // The lining of the brain: wide, with nerve cells for cover.
      l.shape = organic(rnd, ROOM_HW * 0.97, ROOM_HH * 0.97, 3, [0.1, 0.06, 0.1, 0.06]);
      for (const [x, y] of [[-290, 120], [290, -120], [-120, -200]] as const) l.obstacles.push({ x, y, r: 26, kind: 'neuron', group: group() });
      label(l, 290, -150, 'Neuron');
    }
    return l;
  }

  // Fight rooms: shape ranges and anatomy depend on the body area.
  l.name = pick(rnd, NAMES.combat[floor]!);
  if (floor === 0) {
    const d = [between(0, 0.3), between(0, 0.3), between(0, 0.3), between(0, 0.3)];
    d[Math.floor(rnd() * 4)] = between(0.22, 0.34); // at least one real pinch
    l.shape = organic(rnd, ROOM_HW * between(0.74, 1), ROOM_HH * between(0.82, 1), between(2.4, 3.4), d);
  } else if (floor === 1) {
    // Lobed, like the air sacs themselves.
    l.shape = organic(rnd, ROOM_HW * between(0.72, 0.95), ROOM_HH * between(0.86, 1), between(2.2, 2.8), [between(0.18, 0.36), between(0.18, 0.36), between(0.18, 0.36), between(0.18, 0.36)]);
    l.breath = { x: (rnd() < 0.5 ? -1 : 1) * between(84, 110), y: between(-16, 16) };
  } else if (floor === 2) {
    // Vessels: long and narrow, with a current.
    l.shape = organic(rnd, ROOM_HW * between(0.86, 1), ROOM_HH * between(0.6, 0.8), between(3.2, 4.5), [between(0, 0.12), between(0, 0.12), between(0, 0.12), between(0, 0.12)]);
    l.flow = { x: (rnd() < 0.5 ? -1 : 1) * between(24, 38), y: between(-6, 6) };
    l.pulse = true;
  } else if (floor === 3) {
    // Heart chambers: round and full, with the blood swirling through.
    l.shape = organic(rnd, ROOM_HW * between(0.74, 0.9), ROOM_HH * between(0.9, 1), between(2.1, 2.5), [between(0.08, 0.2), between(0.08, 0.2), between(0.08, 0.2), between(0.08, 0.2)]);
    l.flow = { x: (rnd() < 0.5 ? -1 : 1) * between(14, 24), y: (rnd() < 0.5 ? -1 : 1) * between(10, 20) };
    l.pulse = true;
  } else if (floor === 4) {
    // Liver: broad, blunt lobes.
    l.shape = organic(rnd, ROOM_HW * between(0.88, 1), ROOM_HH * between(0.84, 1), between(2.8, 3.6), [between(0, 0.16), between(0.1, 0.26), between(0, 0.16), between(0.1, 0.26)]);
  } else if (floor === 5) {
    // Kidney: a bean, pinched on one side.
    const d = [between(0, 0.08), between(0, 0.08), between(0, 0.08), between(0, 0.08)];
    d[Math.floor(rnd() * 4)] = between(0.3, 0.4);
    l.shape = organic(rnd, ROOM_HW * between(0.78, 0.94), ROOM_HH * between(0.86, 1), between(2.2, 2.7), d);
    l.flow = { x: between(-12, 12), y: (rnd() < 0.5 ? -1 : 1) * between(14, 22) };
  } else {
    // Brain: folded on every side.
    l.shape = organic(rnd, ROOM_HW * between(0.8, 0.98), ROOM_HH * between(0.84, 1), between(2.6, 3.2), [between(0.2, 0.34), between(0.2, 0.34), between(0.2, 0.34), between(0.2, 0.34)]);
  }
  const options = [...FEATURES[floor]!].sort(() => rnd() - 0.5);
  const count = rnd() < 0.55 ? 2 : 1;
  for (let i = 0; i < count && i < options.length; i++) options[i]!(l, rnd, group);
  return l;
}

function pick<T>(rnd: () => number, list: T[]): T {
  return list[Math.floor(rnd() * list.length)]!;
}

export const SHAPE_STEPS = N;
