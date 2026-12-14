// The only bridge between the Pixi game and the Vue UI.
// Game.ts writes plain values here; App.vue reads them reactively.
import { reactive } from 'vue';
import { FLOORS, baseStats, type CellId, type Stats } from './data';

export type Phase = 'menu' | 'meta' | 'playing' | 'shop' | 'mutate' | 'dead' | 'won';

export interface MutationOffer {
  id: string;
  name: string;
  desc: string;
  why: string;
  have: number;
  max: number;
  evolves: string; // what taking it does for an evolution ('' = nothing)
}

/** What a finished run earned, shown on the end screen. */
export interface Summary {
  rooms: number;
  queens: number;
  earned: number;
  kept: number; // how many of those came from antigens left unspent
  unlocked: string | null; // name of a newly unlocked severity
  immunity: string[]; // queens beaten for the first time this run
  time: number; // seconds of play
  level: number;
}

export interface Offer {
  uid: number;
  id: string;
  name: string;
  desc: string;
  why: string;
  cost: number;
  isCell: boolean;
  sold: boolean;
}

export interface MapCell {
  id: string; // stable for the run, so cells glide instead of redrawing when the map grows
  x: number;
  y: number;
  type: 'start' | 'combat' | 'shop' | 'boss';
  state: 'current' | 'visited' | 'seen';
}

export interface SquadSlot {
  id: CellId;
  name: string;
  tier: number;
  evolved: boolean;
}

export const ui = reactive({
  phase: 'menu' as Phase,
  paused: false,
  hp: 0,
  maxHp: 0,
  floor: 0,
  floorName: FLOORS[0]!.name,
  floorsTotal: FLOORS.length,
  ground: '', // page colour outside the room in the last areas ('' = the usual cream)
  dread: false,
  map: [] as MapCell[],
  mapW: 1,
  mapH: 1,
  locked: false, // doors shut: a fight is on
  roomName: '',
  plate: FLOORS[0]!.plate,
  boss: null as { name: string; latin: string; hp: number; max: number; shield: number | null; form: number; forms: number; molting?: boolean; pierced?: boolean } | null,
  intro: null as { fig: string; title: string; fact: string } | null, // boss title card
  chapter: null as { index: number; healed: boolean | null } | null, // new-area title page; the game waits behind it
  clip: null as { id: 'opening' | 'ending'; then: 'start' | 'menu' | 'end'; queen?: string } | null, // a short animated scene over everything; the game waits behind it
  versus: null as { id: string; fig: string; name: string; latin: string; fact: string; final?: boolean; forms?: boolean } | null, // the banner before a queen; the game waits behind it
  mutations: [] as MutationOffer[], // the three on offer while phase is 'mutate'
  pending: 0, // mutations earned and not yet picked
  level: 1,
  xp: 0, // 0..1 of the way to the next level
  build: [] as { name: string; count: number; kind: 'mutation' | 'boost' }[], // what this run has picked up
  elite: null as { name: string; hp: number; max: number; shield: number | null; pierced: boolean } | null, // the resistant strain in this room
  combo: 0, // kills chained without a pause
  stamp: null as { text: string; n: number } | null, // a big rubber-stamp word for a big moment
  ward: null as { name: string; hp: number; max: number } | null, // the tissue you are protecting in this room
  omen: false, // in a queen's chamber, before she has landed
  portraits: {} as Record<string, string>, // large images of you and the queens, for the banner
  stage: 1, // severity of the current run
  event: null as { label: string; t: number; max: number } | null, // the doubling clock
  summary: null as Summary | null,
  fade: 0, // bumps on every room change, to retrigger the page that slides away
  fadeDir: '' as string, // the way you walked (n, e, s, w), or '' for a plain fade
  flash: 0, // bumps when a queen arrives or falls
  antigens: 0,
  kills: 0,
  enemies: 0,
  squad: [] as SquadSlot[],
  offers: [] as Offer[],
  rerollCost: 0,
  stats: baseStats() as Stats,
  toast: '',
  hurt: 0, // bumps every time the player is hit, to retrigger the screen flash
  icons: {} as Record<string, string>, // id → image data URL, baked from the game's own art
});
