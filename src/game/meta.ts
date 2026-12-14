// What carries over between runs, and how it is saved.
//
// Three things persist:
//   - memory cells, earned every run (win or lose) and spent on permanent upgrades
//   - severity: winning at one level unlocks the next
//   - immunity: the first time you beat a queen you remember her, and hit her harder for good
//
// Saved in the browser's localStorage. That can be missing or refuse to write
// (private windows, some embedded frames), so every access is guarded and the
// game simply runs without saving when it has to.
import { reactive } from 'vue';
import { STAGES } from './data';

const KEY = 'leuko.meta.v1';

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  why: string;
  icon: string; // which baked image to show
  costs: number[]; // memory cells for each rank
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'marrow',
    name: 'Dense marrow',
    desc: '+1 vitality per rank',
    why: 'Marrow is where every blood cell is made.',
    icon: 'player',
    costs: [8, 14, 22, 32, 45],
  },
  {
    id: 'reserve',
    name: 'Antigen reserve',
    desc: 'Start each run with 8 more antigens per rank',
    why: 'Cells keep samples of old invaders on show long after the fight.',
    icon: 'antigen',
    costs: [10, 20, 34],
  },
  {
    id: 'patrol',
    name: 'Standing patrol',
    desc: 'Start with a Macrophage. Second rank adds a B cell.',
    why: 'Some immune cells live in your tissues full time, on watch before anything goes wrong.',
    icon: 'macrophage',
    costs: [30, 60],
  },
  {
    id: 'node',
    name: 'Swollen node',
    desc: 'Lymph nodes offer a fifth choice',
    why: 'Nodes swell during an infection because the cells inside are multiplying.',
    icon: 'cytokines',
    costs: [40],
  },
  {
    id: 'clotting',
    name: 'Clotting',
    desc: 'Hearts heal 1 more and drop more often, per rank',
    why: 'Platelets plug a wound so the tissue underneath can mend.',
    icon: 'heart',
    costs: [15, 30],
  },
];

export const IMMUNITY_BONUS = 1.2; // damage multiplier against a queen you have beaten before

export const meta = reactive({
  cells: 0, // memory cells in the bank
  stage: 1, // severity chosen for the next run
  unlocked: 1, // highest severity available
  ranks: {} as Record<string, number>,
  immunity: [] as string[], // ids of queens beaten at least once
  runs: 0,
  wins: 0,
  opening: false, // the opening scene has been watched or skipped once
});

export const rank = (id: string) => meta.ranks[id] ?? 0;

export function nextCost(u: UpgradeDef): number | null {
  return u.costs[rank(u.id)] ?? null;
}

export function buyUpgrade(id: string) {
  const u = UPGRADES.find((x) => x.id === id);
  const cost = u && nextCost(u);
  if (!u || cost == null || meta.cells < cost) return false;
  meta.cells -= cost;
  meta.ranks[id] = rank(id) + 1;
  saveMeta();
  return true;
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as Partial<typeof meta>;
    const int = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : or);
    meta.cells = int(d.cells, 0, 1e6, 0);
    meta.unlocked = int(d.unlocked, 1, STAGES.length, 1);
    meta.stage = int(d.stage, 1, meta.unlocked, 1);
    meta.runs = int(d.runs, 0, 1e6, 0);
    meta.wins = int(d.wins, 0, 1e6, 0);
    meta.opening = d.opening === true;
    meta.immunity = Array.isArray(d.immunity) ? d.immunity.filter((x) => typeof x === 'string') : [];
    meta.ranks = {};
    for (const u of UPGRADES) meta.ranks[u.id] = int(d.ranks?.[u.id], 0, u.costs.length, 0);
  } catch {
    // No storage, or a save we cannot read: start fresh.
  }
}

export function saveMeta() {
  try {
    localStorage.setItem(KEY, JSON.stringify(meta));
  } catch {
    // Storage is unavailable: progress lasts until the page closes.
  }
}

export function resetMeta() {
  meta.cells = 0;
  meta.stage = meta.unlocked = 1;
  meta.ranks = {};
  meta.immunity = [];
  meta.runs = meta.wins = 0;
  meta.opening = false;
  saveMeta();
}

// ------------------------------------------------------------------ settings
// Kept apart from progress, so "Reset progress" leaves them alone.

export const ZOOM_MIN = 1; // the whole room, when the window shape allows it
export const ZOOM_MAX = 2;
export const settings = reactive({ zoom: 1.25, music: 0.6, sfx: 0.8, muted: false, shake: true });
const SETTINGS_KEY = 'leuko.settings.v1';

export function loadSettings() {
  try {
    const d = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as { zoom?: unknown };
    const d2 = d as { music?: unknown; sfx?: unknown; muted?: unknown; shake?: unknown };
    if (typeof d.zoom === 'number' && isFinite(d.zoom)) settings.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, d.zoom));
    if (typeof d2.music === 'number' && isFinite(d2.music)) settings.music = Math.max(0, Math.min(1, d2.music));
    if (typeof d2.sfx === 'number' && isFinite(d2.sfx)) settings.sfx = Math.max(0, Math.min(1, d2.sfx));
    settings.muted = d2.muted === true;
    settings.shake = d2.shake !== false;
  } catch {
    // No storage: defaults.
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage is unavailable: the setting lasts until the page closes.
  }
}

export function setZoom(z: number) {
  settings.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  saveSettings();
}

export function setVolume(kind: 'music' | 'sfx', v: number) {
  settings[kind] = Math.max(0, Math.min(1, v));
  saveSettings();
}

export function toggleShake() {
  settings.shake = !settings.shake;
  saveSettings();
}

export function toggleMute() {
  settings.muted = !settings.muted;
  saveSettings();
}
