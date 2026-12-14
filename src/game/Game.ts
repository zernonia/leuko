// Leuko: the whole simulation and its Pixi rendering.
//
// Structure of a run: three floors (body areas). Each floor is a small maze of
// rooms, every one a different shape with its own anatomy (see rooms.ts).
// Walking into an uncleared fight room shuts the doors until every germ is
// dead. One room per floor is a lymph node (the shop) and one holds the boss;
// beating the boss opens the way down to the next floor.
//
// step(dt) advances the simulation only; render() copies state onto sprites and
// adds all the squash, wobble and bounce. Keeping them apart lets tests and bots
// run the game without a frame loop.

// Pixi normally compiles shader helpers with `new Function`. This import swaps in
// an eval-free path so the game also runs on hosts with a strict CSP.
import 'pixi.js/unsafe-eval';
import { Application, BitmapText, Container, Sprite, Text, type Texture } from 'pixi.js';
import { INK, PAPER, RED, bakeRoom, makeArt, type Art } from './art';
import {
  BUD_GROWS_IN,
  CELLS,
  CILIA_PUSH,
  ENEMIES,
  FLOORS,
  EVOLUTIONS,
  EVOLUTION_RESISTANCE,
  EVOLUTION_RESISTANCE_QUEEN,
  HUSK_TIME,
  waveOverlap,
  floorsInRun,
  isFinale,
  threeForms,
  finaleHp,
  MOLT_T,
  HEAL_AMOUNT,
  ITEMS,
  KLEB_REGEN_DELAY,
  KLEB_SHIELD,
  MAX_SQUAD,
  MAX_TIER,
  MUCUS_SLOW_GERM,
  MUCUS_SLOW_YOU,
  ELITE_ANTIGENS,
  ELITE_HP,
  ELITE_SIZE,
  ELITE_TRAITS,
  HORDE_BONUS,
  WARDS,
  WARD_BONUS,
  WARD_CHEW,
  WARD_R,
  WARD_UNHARMED,
  wardCap,
  wardHp,
  wardTime,
  eliteRooms,
  hordeCap,
  hordeTime,
  type EliteTrait,
  FIELD_NOTES,
  MUTATIONS,
  OUTBREAK_BONUS,
  OUTBREAK_DOUBLINGS,
  PNEUMO_SHIELD,
  KLEBQ_SHIELD,
  KLEBQ_SHIELD_DOWN,
  PNEUMO_SHIELD_DOWN,
  ROOM_HH,
  ROOM_HW,
  STAPH_SUMMONS,
  STAGES,
  STREP_BEADS,
  VIBRIO_PACK,
  waveSize,
  YEAST_BUDS,
  YEAST_BUD_EVERY,
  baseMods,
  baseStats,
  bossHpScale,
  bossTempo,
  divisions,
  enemyBonusDamage,
  enemyHpScale,
  enemySpeedScale,
  healDropChance,
  healsBetweenAreas,
  itemPrice,
  memoryBonus,
  outbreakRooms,
  outbreakTime,
  pickEnemy,
  rerollPrice,
  roomEnemies,
  roomPopCap,
  roomsOnFloor,
  tierDamage,
  xpFor,
  xpToNext,
  type CellDef,
  type CellId,
  type EnemyDef,
  type ItemDef,
  type Stats,
} from './data';
import { IMMUNITY_BONUS, UPGRADES, buyUpgrade, meta, rank, saveMeta, setZoom, settings, toggleMute } from './meta';
import { sound } from './audio';
import { clampInside, doorPoint, insideObstacle, isInside, makeLayout, radiusAt, randomSpot, type Layout, type Vec } from './rooms';
import { ui, type Offer } from './store';

const ORBIT_R = 48;
const PLAYER_SPEED = 250;
const PLAYER_R = 17;
const IFRAME = 0.55;
const LUNGE_T = 0.3;
const PICKUP_R = 70;
const TAG_TIME = 3;
const TAG_BONUS = 1.5;
const TAG_SLOW = 0.7;
const TELEGRAPH_T = 0.9;
/** Germs drawn nose-first along their heading. */
const RODS = new Set(['bacillus', 'vibrio', 'pseudo', 'listeria', 'clost', 'chain', 'salmo', 'hypha']);
const VIEW_W = 1400; // world units that fit across the window
const VIEW_H = 820;
const MAX_PARTICLES = 420;
const MAX_FLOATS = 48;
const DASH_SPEED = 620;
const BEAD_GAP = 6; // trail samples between beads of the strep chain
const TRAIL_STEP = 6; // world units between trail samples
const CELL = 30; // pathfinding grid cell, world units
const GRID_W = Math.ceil((ROOM_HW * 2 + 20) / CELL);
const GRID_H = Math.ceil((ROOM_HH * 2 + 20) / CELL);
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

type Dir = 'n' | 'e' | 's' | 'w';
const DIRS: Record<Dir, { dx: number; dy: number; opp: Dir; rot: number }> = {
  n: { dx: 0, dy: -1, opp: 's', rot: 0 },
  e: { dx: 1, dy: 0, opp: 'w', rot: Math.PI / 2 },
  s: { dx: 0, dy: 1, opp: 'n', rot: Math.PI },
  w: { dx: -1, dy: 0, opp: 'e', rot: -Math.PI / 2 },
};
const DIR_KEYS: Dir[] = ['n', 'e', 's', 'w'];

interface Room {
  gx: number;
  gy: number;
  type: 'start' | 'combat' | 'shop' | 'boss';
  cleared: boolean;
  visited: boolean;
  seen: boolean; // shown on the minimap
  depth: number; // steps from the start room
  doors: Record<Dir, boolean>;
  outbreak: boolean; // this room runs a doubling clock
  elite: boolean; // a resistant strain is waiting here
  ambush: boolean; // everything arrives at once
  horde: boolean; // an abscess: survive until the clock runs out
  defend: boolean; // a piece of tissue to keep alive
  saved: boolean; // ...and whether you did
  seed: number;
  layout: Layout | null; // shape and anatomy, built on first visit
  offers: Offer[] | null; // shop stock, rolled on first visit
  rerolls: number;
  portal: boolean; // boss beaten: way down is open
}

/** Strep: a chain that snakes after you and sheds beads as it weakens. */
interface StrepAi {
  kind: 'strep';
  t: number;
  heading: number;
  warn: number;
  boost: number;
  shed: number;
  trail: Vec[];
  parts: Enemy[];
}
/** Pneumo: a capsuled pair that ricochets round the room spraying toxin. */
interface PneumoAi {
  kind: 'pneumo';
  t: number;
  vx: number;
  vy: number;
  shield: number;
  shieldMax: number;
  down: number;
  swell: number;
  second: number;
  spin: number;
  volley: number;
}
/** Staph: a cluster that calls in germs, then winds up and charges. */
interface StaphAi {
  kind: 'staph';
  mode: 'chase' | 'windup' | 'dash';
  t: number;
  n: number;
  dx: number;
  dy: number;
  again: boolean;
}
/** Entero: creeps after you and sprays a turning spiral of toxin, with gaps to breathe. */
interface EnteroAi {
  kind: 'entero';
  t: number;
  firing: boolean;
  a: number;
  dir: number;
  shot: number;
}
/** Kleb queen: a capsuled tank that lobs slime at where you stand. */
interface KlebAi {
  kind: 'klebq';
  t: number;
  shield: number;
  shieldMax: number;
  down: number;
  left: number;
  gap: number;
}
/** Coli: swims fast laps trailing toxin behind her, then stops to burst. */
interface ColiAi {
  kind: 'coliq';
  mode: 'swim' | 'rest';
  t: number;
  heading: number;
  drop: number;
  burst: number;
  more: number; // extra rings still to come in this burst
  gap: number;
  wallT: number;
  aim: number; // until she next spits at you as she swims
}
/** Meningo: vanishes, lands on a marked spot, and fires along straight lines. */
interface MeningoAi {
  kind: 'meningo';
  mode: 'rest' | 'fade' | 'grow';
  t: number;
  tx: number;
  ty: number;
  n: number;
  second: number;
  chain: number; // jumps made in this run of jumps
}
type BossAi = StrepAi | PneumoAi | StaphAi | EnteroAi | KlebAi | ColiAi | MeningoAi;

/** A marked patch of ground that bursts when its clock runs out. */
interface Lob extends Vec {
  t: number;
  max: number;
  r: number;
  shards: number;
  sprite: Sprite;
  fill: Sprite;
}

interface Enemy extends Vec {
  def: EnemyDef;
  hp: number;
  maxHp: number;
  speed: number;
  flash: number;
  tagged: number;
  divideT: number;
  gen: number; // how many times its line has divided
  budT: number; // yeast: time to the next bud. bud: time until it is a yeast
  budsLeft: number; // yeast: buds it can still make
  shield: number; // capsule left (Klebsiella)
  shieldMax: number;
  shieldT: number; // time until a damaged capsule grows back
  cap?: Sprite | null; // a resistant strain's capsule, drawn round it
  aura: Sprite | null; // the capsule's picture
  size: number; // drawn this many times bigger (resistant strains)
  elite: boolean;
  trait: EliteTrait | '';
  traitT: number;
  doom: number; // seconds until it pops in a ripple (-1 = not doomed)
  worth: number; // share of the usual experience it gives
  siege: boolean; // going for the tissue you are protecting
  ai: BossAi | null;
  owner: Enemy | null; // a bead of the strep chain: damage goes to its head
  dead: boolean;
  age: number;
  phase: number;
  face: number;
  heading: number;
  act: number; // new germs: 0 idle, 1 winding up, 2 acting
  actT: number;
  ax: number; // the line a Listeria has committed to
  ay: number;
  sprite: Sprite;
  shadow: Sprite;
}

interface Member extends Vec {
  def: CellDef;
  tier: number;
  cd: number;
  lunge: number;
  tx: number;
  ty: number;
  kick: number;
  face: number;
  age: number; // seconds on screen, for the pop when it joins or is cloned
  evolved: boolean; // top tier plus the right mutation: a different cell
  count: number; // volleys fired, for attacks that come every so many
  special: number; // seconds until an evolved helper's next surge
  sprite: Sprite;
  shadow: Sprite;
}

interface Proj extends Vec {
  vx: number;
  vy: number;
  dmg: number;
  pierce: number; // germs it can still pass through
  seen: Enemy[]; // germs it has already hit
  trail: number;
  life: number;
  src: Member;
  dead: boolean;
  net?: boolean; // opens into a net where it lands
  sprite: Sprite;
}

/** A boss's toxin droplet. */
interface Bullet extends Vec {
  vx: number;
  vy: number;
  dead: boolean;
  sprite: Sprite;
  life?: number; // seconds left, for toxin that sits still
  life0?: number;
}

interface Pickup extends Vec {
  kind: 'antigen' | 'heal';
  vx: number;
  vy: number;
  pull: boolean;
  dead: boolean;
  phase: number;
  sprite: Sprite;
}

interface Telegraph extends Vec {
  t: number;
  max: number;
  def: EnemyDef;
  elite?: boolean;
  cheap?: boolean; // horde germs: fewer antigens and less experience each
  siege?: boolean; // heads for the tissue, not for you
  sprite: Sprite;
}

/** Purely visual: bursts, rings, ink blots. */
interface Particle extends Vec {
  vx: number;
  vy: number;
  life: number;
  max: number;
  s0: number;
  s1: number;
  a0: number;
  hold: number; // fraction of life spent at full alpha before fading
  sprite: Sprite;
}

type FloatKind = 'hit' | 'marked' | 'heal' | 'crit' | 'soak';
interface Float extends Vec {
  life: number;
  kind: FloatKind;
  txt: BitmapText;
}
const FLOAT_INK: Record<FloatKind, number> = { hit: INK, marked: 0x34508f, heal: 0x4f7a3a, crit: RED, soak: 0x7f97a8 };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;
const cap = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const popIn = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // ease-out-back, 0 → 1 with overshoot
const key = (x: number, y: number) => `${x},${y}`;

export class Game {
  readonly app = new Application();
  stats: Stats = baseStats();
  /** The reactive UI store, exposed for the console and tests. */
  readonly ui = ui;
  /** What carries over between runs, exposed for the console and tests. */
  readonly meta = meta;
  readonly settings = settings;
  readonly buyUpgrade = buyUpgrade;
  readonly sound = sound;
  /** Set by tests and bots to steer without a keyboard. */
  autoDir: Vec | null = null;

  private art!: Art;
  private halo!: Sprite; // the dashed red ring that marks your own cell
  private roomSprite!: Sprite;
  private doorSprites!: Record<Dir, Sprite>;
  private crownSprite!: Sprite; // floats in the doorway to a queen who is still alive
  private crownAt: Vec | null = null;
  private queenLabelAt: (Vec & { half: number }) | null = null;
  private queenPointer = new Container(); // screen space: points at her door when it is out of view
  private queenArrow!: Sprite;
  private queenHinted = false; // per area: the note that the red door is the queen's
  private zoomSet = false;
  private camSnap = true;
  private doorT = 0; // doors thump when they seal or open
  private doorWas = false;
  private cine = 0; // 0..1: the camera leans in while a queen is announced
  private portalAge = 1;
  private mods = baseMods();
  private taken: Record<string, number> = {}; // mutation id → times taken this run
  private xp = 0;
  private level = 1;
  private pending = 0; // mutations earned and not yet picked
  private mutateT = 0; // a beat after the room clears before the picker opens
  private blasts: { x: number; y: number; dmg: number }[] = []; // complement bursts waiting to go off
  private bought: Record<string, number> = {}; // boost id → times bought this run
  private baseHp = 12; // vitality the run started with, to count the layers added since
  private surge = 0; // 0..1: the swell and glow when something new takes hold
  private shopSurge = false;
  private ghostT = 0;
  private steamT = 0;
  private fx!: { field: Sprite; reach: Sprite; glow: Sprite; spikes: Sprite; rings: Sprite[]; surge: Sprite };
  private combo = 0; // kills chained without a pause
  private comboT = 0;
  private pickupChain = 0; // antigens grabbed in a row, for the rising chime
  private pickupT = 0;
  private stampN = 0;
  private later: { t: number; fn: () => void }[] = []; // effects scheduled a beat ahead (staggered rings, ripples)
  private punch = 0; // 0..1: the camera kicks in on a heavy blow
  private stallT = 0; // seconds since the squad last landed a hit in a sealed fight room
  private padSprite!: Sprite;
  private portalSprite!: Sprite;
  private capsuleSprite!: Sprite;
  private labels: Text[] = [];
  private drift: { x: number; y: number; v: number; phase: number; sprite: Sprite }[] = []; // red blood cells
  private world = new Container();
  private layer = {
    bg: new Container(),
    decals: new Container(),
    shadows: new Container(),
    pickups: new Container(),
    tele: new Container(),
    enemies: new Container(),
    squad: new Container(),
    proj: new Container(),
    fx: new Container(),
    text: new Container(),
  };

  private keys = new Set<string>();
  private pointer: Vec | null = null;
  private player = { x: 0, y: 0, hp: 0, iframe: 0, hurtT: 0, face: 1, moving: false, lean: 0, sprite: null! as Sprite, shadow: null! as Sprite };
  private squad: Member[] = [];
  private enemies: Enemy[] = [];
  private projs: Proj[] = [];
  private bullets: Bullet[] = [];
  private lobs: Lob[] = [];
  private nets: { x: number; y: number; r: number; t: number; tick: number; dmg: number; src: Member; sprite: Sprite }[] = [];
  private storm = 0; // seconds left of an effector T cell's cytokine surge
  private finale = false; // the last queen of a severity IV or V run fights in three forms
  private form = 1;
  private moltT = 0; // seconds left of a molt: she cannot be hurt, then bursts
  private pickups: Pickup[] = [];
  private teles: Telegraph[] = [];
  private parts: Particle[] = [];
  private floats: Float[] = [];
  private textPool: Record<FloatKind, BitmapText[]> = { hit: [], marked: [], heal: [], crit: [], soak: [] };

  private floor = 0;
  private runSeed = 1;
  private rooms: Room[] = [];
  private roomAt = new Map<string, Room>();
  private room!: Room;
  private layout!: Layout;
  private locked = false; // doors shut until the room is clear
  private queue: number[] = []; // sizes of the germ groups still to arrive in this room
  private shopLatch = false; // stops the shop re-opening until you step off the node
  private stage = 1; // severity of this run
  private run = { rooms: 0, queens: 0, immunity: [] as string[], done: false, time: 0 };
  private outbreak: { t: number; max: number; n: number } | null = null; // the doubling clock
  private horde: { t: number; max: number; next: number; champion: boolean } | null = null; // the abscess clock
  private defend: { t: number; max: number; next: number; hp: number; maxHp: number; x: number; y: number; hurtT: number; name: string } | null = null; // the tissue under attack
  private wardSprite!: Sprite;
  private wardRing!: Sprite;
  private wardLabel: Text | null = null;
  private winT = 0;
  private chapterT = 0; // time left on the new-area title page; the fight waits behind it
  private chapterAge = 0;
  private versusT = 0; // time left on the banner before a queen; the fight waits behind it
  private versusAge = 0;
  private slowT = 0; // slow motion after a boss falls
  private nx = 0; // normal of the last thing collide() pushed against
  private ny = 0;
  private walk = new Uint8Array(GRID_W * GRID_H); // 1 where a germ can stand
  private flow = new Int16Array(GRID_W * GRID_H); // steps to the player, -1 if unreachable
  private flowT = 0;

  private antigens = 0;
  private kills = 0;
  private orbit = 0;
  private shake = 0;
  private clock = 0; // simulation time
  private anim = 0; // wall time, keeps idle animation alive while paused
  private cam = { x: 0, y: 0 };
  private zoom = 1;
  private uid = 0;
  private toastT = 0;
  private noted = new Set<string>(); // germs already introduced this run
  private notes: string[] = []; // field notes waiting for the toast to be free

  // ------------------------------------------------------------------ setup

  async init(host: HTMLElement) {
    await this.app.init({
      resizeTo: host,
      background: PAPER,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
    });
    host.appendChild(this.app.canvas);

    const art = (this.art = makeArt(this.app.renderer));
    this.layout = makeLayout(0, 'start', 1);
    this.roomSprite = this.sprite(this.layer.bg, bakeRoom(this.app.renderer, this.layout, FLOORS[0]!, 1));
    this.doorSprites = {} as Record<Dir, Sprite>;
    for (const k of DIR_KEYS) {
      const s = this.sprite(this.layer.bg, art.doorOpen);
      s.rotation = DIRS[k].rot;
      s.visible = false;
      this.doorSprites[k] = s;
    }
    this.wardRing = this.sprite(this.layer.decals, art.field);
    this.wardSprite = this.sprite(this.layer.decals, art.ward);
    this.wardRing.visible = this.wardSprite.visible = false;
    this.crownSprite = this.sprite(this.layer.decals, art.crown);
    this.crownSprite.visible = false;
    this.queenArrow = this.sprite(this.queenPointer, art.pointer);
    this.sprite(this.queenPointer, art.queenBadge);
    this.queenPointer.visible = false;
    this.padSprite = this.sprite(this.layer.decals, art.pad);
    this.portalSprite = this.sprite(this.layer.decals, art.portal);
    this.capsuleSprite = this.sprite(this.layer.enemies, art.capsule);
    this.padSprite.visible = this.portalSprite.visible = this.capsuleSprite.visible = false;
    // What the build looks like on you. All hidden until something earns them.
    this.fx = {
      field: this.sprite(this.layer.shadows, art.field),
      reach: this.sprite(this.layer.shadows, art.field),
      glow: this.sprite(this.layer.shadows, art.glow),
      surge: this.sprite(this.layer.shadows, art.glow),
      rings: [0, 1, 2].map(() => this.sprite(this.layer.shadows, art.membrane)),
      spikes: this.sprite(this.layer.shadows, art.spikes),
    };
    for (const sp of [this.fx.field, this.fx.reach, this.fx.glow, this.fx.surge, this.fx.spikes, ...this.fx.rings]) sp.visible = false;
    this.halo = this.sprite(this.layer.shadows, art.reticle);
    this.player.shadow = this.sprite(this.layer.shadows, art.shadow);
    this.player.sprite = this.sprite(this.layer.squad, art.player.body);
    this.world.addChild(...Object.values(this.layer));
    this.app.stage.addChild(this.world, this.queenPointer);
    this.exportIcons();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    const c = this.app.canvas;
    c.addEventListener('pointerdown', this.onPointer);
    c.addEventListener('wheel', this.onWheel, { passive: false });
    c.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);

    this.app.ticker.add((t) => this.frame(t.deltaMS / 1000));
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.app.destroy(true, { children: true });
  }

  /** Hand the baked textures to the UI as images, so the shop shows the same art as the rooms. */
  private exportIcons() {
    const url = (t: Texture) => (this.app.renderer.extract.canvas(t) as HTMLCanvasElement).toDataURL();
    const a = this.art;
    const icons: Record<string, string> = { player: url(a.player.body), antigen: url(a.antigen), heart: url(a.heart) };
    for (const id of Object.keys(a.cells) as CellId[]) icons[id] = url(a.cells[id].body);
    for (const id of Object.keys(a.evolved) as CellId[]) icons[id + '+'] = url(a.evolved[id].body);
    for (const [id, t] of Object.entries(a.icons)) icons[id] = url(t);
    for (const [id, pair] of Object.entries(a.enemies)) icons[id] = url(pair.body);
    ui.icons = icons;
    ui.portraits = Object.fromEntries(Object.entries(a.portraits).map(([id, t]) => [id, url(t)]));
  }

  private sprite(parent: Container, tex: Texture, scale = 1) {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.scale.set(scale);
    parent.addChild(s);
    return s;
  }

  // ------------------------------------------------------------------ input

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (ui.clip) return; // the scene on screen takes the keys
    this.keys.add(e.code);
    if (ui.chapter || ui.versus) return this.skipCard();
    if (e.code === 'KeyM') {
      toggleMute();
      this.toast(settings.muted ? 'Sound off' : 'Sound on', 1);
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (digit) this.pressNumber(Number(digit[1]));
    if (e.code === 'KeyR' && ui.phase === 'shop') this.reroll();
    if (e.code === 'KeyB' && ui.phase === 'menu') this.go('meta');
    if (e.code === 'KeyO' && ui.phase === 'menu') this.watchOpening();
    if (e.code === 'KeyT' && (ui.phase === 'dead' || ui.phase === 'won')) this.go('menu');
    if ((e.code === 'Escape' || e.code === 'Backspace') && ui.phase === 'meta') return this.go('menu');
    if ((e.code === 'Minus' || e.code === 'Equal' || e.code === 'NumpadSubtract' || e.code === 'NumpadAdd') && ui.phase === 'playing') {
      setZoom(Math.round((settings.zoom + (e.code === 'Minus' || e.code === 'NumpadSubtract' ? -0.1 : 0.1)) * 20) / 20);
      this.toast(`Camera ${Math.round(settings.zoom * 100)}%`, 1);
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (ui.phase === 'shop') this.leaveShop();
      else this.togglePause();
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (ui.phase === 'shop') this.leaveShop();
      else if (ui.phase === 'menu' || ui.phase === 'dead' || ui.phase === 'won') this.begin();
    }
  };
  /**
   * Number keys pick the numbered thing on whatever screen is open: an offer in the
   * lymph node, an upgrade in the bone marrow, a severity on the title screen.
   */
  private pressNumber(n: number) {
    if (ui.phase === 'mutate') {
      this.pickMutation(n - 1);
    } else if (ui.phase === 'shop') {
      const offer = ui.offers[n - 1];
      if (!offer || offer.sold) return;
      if (this.antigens < offer.cost) return this.toast('Not enough antigens', 1.2);
      this.buy(offer.uid);
    } else if (ui.phase === 'meta') {
      const u = UPGRADES[n - 1];
      if (u) this.upgrade(u.id);
    } else if (ui.phase === 'menu' && n <= STAGES.length) {
      if (n > meta.unlocked) return;
      meta.stage = n;
      saveMeta();
      sound.play('click');
    }
  }

  /** A proper explosion: a blast, then three more rings chasing it outward, debris, a blot and a camera kick. */
  private explode(x: number, y: number, r: number, color: number, big = false) {
    this.ring(x, y, color, r);
    this.burst(x, y, color, Math.round(10 + r / 4));
    this.burst(x, y, INK, 6);
    this.splat(x, y, color, r * 0.9);
    for (let i = 1; i <= 3; i++) this.later.push({ t: i * 0.06, fn: () => this.ring(x, y, i % 2 ? INK : color, r * (1 + 0.65 * i)) });
    this.shake = Math.max(this.shake, big ? 0.45 : 0.22);
    this.punch = Math.max(this.punch, big ? 1 : 0.55);
  }

  /** Slam a word on the page for a big moment. */
  private stamp(text: string) {
    ui.stamp = { text, n: ++this.stampN };
  }

  /** Shove every ordinary germ near a point outward, and optionally hurt it. */
  private shock(x: number, y: number, reach: number, push: number, dmg = 0) {
    const src = this.squad[0];
    for (const e of [...this.enemies]) {
      if (e.dead || e.ai || e.owner) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > reach + e.def.r) continue;
      const k = push * (1 - d / (reach + e.def.r + 1)) * (e.elite ? 0.3 : 1);
      e.x += (dx / d) * k;
      e.y += (dy / d) * k;
      clampInside(this.layout, e, e.def.r);
      if (dmg && src) this.hit(e, dmg, src, true);
    }
  }

  /** Every tenth kill in a chain sets off a cascade: a shockwave from you that hurts and scatters what is near. */
  private cascade() {
    const p = this.player;
    const n = this.combo;
    this.explode(p.x, p.y, 70, 0xc9973a, true);
    this.later.push({ t: 0.05, fn: () => this.shock(p.x, p.y, 240, 80, (5 + 3 * this.floor) * this.stats.damage * (1 + n / 40)) });
    for (let i = 0; i < 2; i++) this.dropPickup('antigen', p.x + rand(-30, 30), p.y + rand(-30, 30));
    this.slowT = Math.max(this.slowT, 0.22);
    ui.flash++;
    this.stamp(`Cascade ×${n}`);
    sound.play('land', 0.7, 1.35);
    sound.play('clone', 0.8, 1 + Math.min(0.5, n / 60));
  }

  /** Turn an ordinary germ into a resistant strain with one trait. */
  private makeElite(e: Enemy) {
    const pool: EliteTrait[] = this.floor === 0 ? ['motile', 'prolific'] : ['motile', 'prolific', 'toxic', 'capsule'];
    const trait = pick(pool);
    const info = ELITE_TRAITS[trait];
    e.def = { ...e.def, r: e.def.r * ELITE_SIZE, antigens: ELITE_ANTIGENS, divides: false };
    e.hp = e.maxHp = e.maxHp * ELITE_HP;
    e.speed *= trait === 'motile' ? 1.7 : 0.85;
    e.size = ELITE_SIZE;
    e.elite = true;
    e.trait = trait;
    e.traitT = 2.2;
    if (trait === 'capsule') {
      e.shield = e.shieldMax = e.maxHp * 0.22;
      e.cap?.destroy();
      e.cap = this.sprite(this.layer.shadows, this.art.capsuleSmall, e.def.r / 15);
    }
    e.aura?.destroy();
    e.aura = this.sprite(this.layer.shadows, this.art.reticle, ELITE_SIZE);
    e.aura.tint = info.color;
    this.ring(e.x, e.y, info.color, 60);
    this.ring(e.x, e.y, INK, 90);
    this.shake = Math.max(this.shake, 0.25);
    sound.play('alarm', 0.6, 1.3);
    this.toast(`Resistant strain: ${info.name}. ${info.note}`, 4);
  }

  /** The ward: germs keep coming for the tissue until the clock runs out or it dies. */
  private stepDefend(dt: number) {
    const d = this.defend!;
    const p = this.player;
    d.t -= dt;
    if (d.hurtT > 0.18) sound.play('hurt', 0.3, 1.6); // being eaten: a dull tick, rate-limited by the sound engine
    d.hurtT = Math.max(0, d.hurtT - dt);
    if (d.hp <= 0) {
      // Lost. What is left turns on you, and the room becomes an ordinary fight.
      this.defend = null;
      for (const e of this.enemies) e.siege = false;
      this.explode(d.x, d.y, WARD_R, 0x8f3a36, true);
      this.splat(d.x, d.y, 0x8f3a36, WARD_R * 1.2);
      this.stamp(`${d.name} lost`);
      this.toast('The tissue is lost. Finish what is left.', 3);
      sound.play('fall', 0.7, 0.8);
      ui.hurt++;
      return;
    }
    if (d.t <= 0) {
      // Held. Everything still in the room pops in a ripple from the tissue you saved.
      const share = d.hp / d.maxHp;
      this.room.saved = true;
      for (const e of this.enemies) if (!e.dead) e.doom = 0.05 + Math.hypot(e.x - d.x, e.y - d.y) / 900;
      for (const t of this.teles) t.sprite.destroy();
      this.teles.length = 0;
      this.defend = null;
      this.explode(d.x, d.y, WARD_R * 1.3, 0x4f7a3a, true);
      this.slowT = Math.max(this.slowT, 0.3);
      ui.flash++;
      this.stamp(`${d.name} saved`);
      this.antigens += WARD_BONUS;
      this.dropPickup('heal', p.x + 40, p.y);
      if (share >= WARD_UNHARMED) this.pending++;
      this.notes.push(share >= WARD_UNHARMED ? `Saved with ${Math.round(share * 100)}% left. +${WARD_BONUS} antigens and a mutation.` : `Saved, but only ${Math.round(share * 100)}% of it. +${WARD_BONUS} antigens.`);
      sound.play('clone', 1, 0.9);
      return;
    }
    const k = 1 - d.t / d.max;
    if ((d.next -= dt) <= 0 && this.enemies.length + this.teles.length < wardCap(this.floor)) {
      // The first area's is gentle: two at a time, cocci only.
      const first = this.floor === 0;
      d.next = first ? 2.4 - 0.8 * k : 2 - 1 * k;
      const group = first ? 1 + Math.floor(k * 1.5) : 2 + Math.floor(k * 2) + this.floor;
      for (let i = 0; i < group; i++) {
        const def = first || Math.random() < 0.6 ? ENEMIES.coccus : ENEMIES.bacillus;
        let s = { x: 0, y: 0 };
        for (let tries = 0; tries < 16; tries++) {
          s = randomSpot(this.layout, Math.random, 40);
          if (Math.hypot(s.x - d.x, s.y - d.y) > 250 && Math.hypot(s.x - p.x, s.y - p.y) > 150) break;
        }
        // Three in four go for the tissue. The rest come for you.
        this.teles.push({ ...s, t: 0.7, max: 0.7, def, cheap: true, siege: Math.random() < 0.75, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
      }
    }
  }

  /** The abscess: germs keep arriving, faster as it goes, until the clock runs out. */
  private stepHorde(dt: number) {
    const h = this.horde!;
    h.t -= dt;
    if (h.t <= 0) {
      // Drained. Whatever is left pops in a ripple spreading out from you.
      const p = this.player;
      for (const e of this.enemies) if (!e.dead) e.doom = 0.05 + Math.hypot(e.x - p.x, e.y - p.y) / 900;
      for (const t of this.teles) t.sprite.destroy();
      this.teles.length = 0;
      for (const b of this.bullets) b.dead = true;
      this.horde = null;
      ui.flash++;
      this.explode(p.x, p.y, 80, 0x7a4b6a, true);
      this.slowT = Math.max(this.slowT, 0.3);
      this.stamp('Abscess drained');
      sound.play('land', 0.8, 0.9);
      return;
    }
    const k = 1 - h.t / h.max; // 0 at the start, 1 at the end
    if ((h.next -= dt) <= 0 && this.enemies.length + this.teles.length < hordeCap(this.floor)) {
      // The first area's abscess is a gentle one: fewer at a time, more slowly, and no fast rods.
      const first = this.floor === 0;
      h.next = first ? 1.8 - 0.7 * k : 1.5 - 0.9 * k;
      const p = this.player;
      const group = first ? 1 + Math.floor(k * 1.6) : 2 + Math.floor(k * 2.6);
      for (let i = 0; i < group; i++) {
        const roll = Math.random();
        const def = roll < (first ? 0.8 : 0.55) ? ENEMIES.coccus : roll < 0.82 ? ENEMIES.bacillus : ENEMIES.vibrio;
        let s = { x: 0, y: 0 };
        for (let tries = 0; tries < 14; tries++) {
          s = randomSpot(this.layout, Math.random, 40);
          if (Math.hypot(s.x - p.x, s.y - p.y) > 230) break;
        }
        const n = def.id === 'vibrio' ? 4 : 1;
        for (let j = 0; j < n; j++) {
          const q = { x: s.x + (n > 1 ? rand(-30, 30) : 0), y: s.y + (n > 1 ? rand(-30, 30) : 0) };
          clampInside(this.layout, q, 20);
          this.teles.push({ ...q, t: 0.55 + j * 0.05, max: 0.55, def, cheap: true, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
        }
      }
    }
    // In the last area, a resistant strain wades in at the halfway mark.
    if (!h.champion && this.floor >= 2 && k > 0.5) {
      h.champion = true;
      const s = randomSpot(this.layout, Math.random, 90);
      const def = ENEMIES.colony;
      this.teles.push({ ...s, t: 1.2, max: 1.2, def, elite: true, sprite: this.sprite(this.layer.tele, this.art.cross, (def.r * ELITE_SIZE) / 10) });
    }
  }

  private gainXp(amount: number) {
    this.xp += amount;
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level++;
      this.pending++;
      const p = this.player;
      this.ring(p.x, p.y, 0xc9973a, 50);
      this.ring(p.x, p.y, INK, 80);
      this.burst(p.x, p.y, 0xc9973a, 14);
      this.float(p.x, p.y - 44, `Level ${this.level}`, 'heal');
      this.explode(p.x, p.y, 54, 0xc9973a);
      this.later.push({ t: 0.03, fn: () => this.shock(p.x, p.y, 190, 90) });
      sound.play('clone', 0.9, 1.15);
    }
  }

  /** The infection adapts: every evolved cell in the squad makes what comes next a little tougher. */
  private resistance(queen = false) {
    return 1 + (queen ? EVOLUTION_RESISTANCE_QUEEN : EVOLUTION_RESISTANCE) * this.squad.filter((m) => m.evolved).length;
  }
  /** Any top-tier cell whose mutation has been taken turns into its evolved form. */
  private checkEvolutions() {
    let any = false;
    for (const m of this.squad) {
      const evo = EVOLUTIONS[m.def.id];
      if (m.evolved || m.tier < MAX_TIER || !this.taken[evo.needs]) continue;
      m.evolved = true;
      m.age = 0;
      m.count = 0;
      any = true;
      this.explode(m.x, m.y, 64, 0xc9973a, true);
      this.ring(m.x, m.y, INK, 90);
      this.toast(`${m.def.name} evolved: ${evo.name}. ${evo.role}.`, 5);
    }
    if (!any) return;
    this.stamp('Evolved');
    this.takeHold(0xc9973a);
    ui.flash++;
    sound.play('win', 0.6, 1.3);
    sound.play('clone', 1, 0.8);
  }
  /** What taking this mutation would do for an evolution, in a few words. '' if nothing. */
  private evolves(mutation: string) {
    for (const id of Object.keys(EVOLUTIONS) as CellId[]) {
      const evo = EVOLUTIONS[id];
      if (evo.needs !== mutation) continue;
      const mine = this.squad.filter((m) => m.def.id === id && !m.evolved);
      if (!mine.length || this.taken[mutation]) continue;
      const an = /^[AEIOU]/.test(evo.name) ? 'an' : 'a';
      return mine.some((m) => m.tier >= MAX_TIER) ? `Evolves your ${CELLS[id].name} into ${an} ${evo.name} now` : `A tier III ${CELLS[id].name} with this becomes ${an} ${evo.name}`;
    }
    return '';
  }

  /** Offer three mutations: ones not yet maxed, and only those the squad can use. */
  private openMutations() {
    this.mutateT = 0;
    const pool = MUTATIONS.filter((m) => (this.taken[m.id] ?? 0) < m.max && (!m.needs || this.squad.some((c) => c.def.id === m.needs)));
    if (!pool.length) {
      this.pending = 0;
      return;
    }
    // A cell that is ready to evolve always gets its mutation put on the table.
    const ready = (m: (typeof pool)[number]) => this.squad.some((c) => !c.evolved && c.tier >= MAX_TIER && EVOLUTIONS[c.def.id].needs === m.id && !this.taken[m.id]);
    const picks = pool.sort(() => Math.random() - 0.5).sort((a, b) => Number(ready(b)) - Number(ready(a))).slice(0, 3);
    ui.mutations = picks.map((m) => ({ id: m.id, name: m.name, desc: m.desc, why: m.why, have: this.taken[m.id] ?? 0, max: m.max, evolves: this.evolves(m.id) }));
    ui.pending = this.pending;
    ui.combo = this.combo;
    ui.build = [
      ...MUTATIONS.filter((m) => this.taken[m.id]).map((m) => ({ name: m.name, count: this.taken[m.id]!, kind: 'mutation' as const })),
      ...ITEMS.filter((i) => this.bought[i.id]).map((i) => ({ name: i.name, count: this.bought[i.id]!, kind: 'boost' as const })),
    ];
    ui.phase = 'mutate';
    this.keys.clear();
    this.pointer = null;
    sound.play('page', 0.8, 1.1);
  }

  /** Take one of the offered mutations (0, 1 or 2). */
  pickMutation(i: number) {
    const offer = ui.mutations[i];
    const def = offer && MUTATIONS.find((m) => m.id === offer.id);
    if (ui.phase !== 'mutate' || !def) return;
    const before = this.stats.maxHp;
    def.apply(this.stats, this.mods);
    this.player.hp += this.stats.maxHp - before;
    this.taken[def.id] = (this.taken[def.id] ?? 0) + 1;
    this.pending--;
    ui.phase = 'playing';
    ui.flash++;
    sound.play('clone');
    this.takeHold(0x4f7a68);
    this.toast(`${def.name}. ${def.desc}.`, 3);
    this.checkEvolutions();
    this.syncUi();
  }

  /** Buy a bone marrow upgrade, with the stamp. */
  upgrade(id: string) {
    if (!buyUpgrade(id)) return false;
    sound.play('buy');
    return true;
  }

  /** Move between the title screen and the bone marrow. */
  go(phase: 'menu' | 'meta') {
    ui.phase = phase;
    sound.play('page', 0.7);
  }

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  /** Mouse wheel zooms the camera while playing. Trackpads send many small steps, so scale by distance. */
  private onWheel = (e: WheelEvent) => {
    if (ui.phase !== 'playing') return;
    e.preventDefault();
    const lines = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    setZoom(settings.zoom - Math.max(-120, Math.min(120, lines)) * 0.001);
  };
  private onBlur = () => {
    this.keys.clear();
    this.pointer = null;
  };
  private onPointer = (e: PointerEvent) => {
    this.pointer = { x: e.offsetX, y: e.offsetY };
    this.skipCard();
  };
  private onPointerMove = (e: PointerEvent) => {
    if (this.pointer) this.pointer = { x: e.offsetX, y: e.offsetY };
  };
  private onPointerUp = () => (this.pointer = null);

  private moveDir(): Vec {
    if (this.autoDir) return this.autoDir;
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (!x && !y && this.pointer) {
      // Hold the mouse button to steer toward the cursor.
      x = (this.pointer.x - this.world.x) / this.zoom - this.player.x;
      y = (this.pointer.y - this.world.y) / this.zoom - this.player.y;
      if (Math.hypot(x, y) < 8) return { x: 0, y: 0 };
    }
    return { x, y };
  }

  // --------------------------------------------------------- run lifecycle

  /** Begin from the title or an end screen. The very first time, the opening scene plays before the run. */
  begin() {
    if (ui.clip) return;
    if (!meta.opening) {
      ui.clip = { id: 'opening', then: 'start' };
      return;
    }
    this.start();
  }

  /** Play the opening again from the title screen. */
  watchOpening() {
    if (ui.phase === 'menu' && !ui.clip) ui.clip = { id: 'opening', then: 'menu' };
  }

  /** The scene on screen has finished or been skipped. */
  clipDone() {
    const c = ui.clip;
    if (!c) return;
    ui.clip = null;
    if (c.id === 'opening' && !meta.opening) {
      meta.opening = true;
      saveMeta();
    }
    if (c.then === 'start') this.start();
  }

  start() {
    for (const m of this.squad) {
      m.sprite.destroy();
      m.shadow.destroy();
    }
    this.squad = [];
    this.stats = baseStats();
    this.mods = baseMods();
    this.taken = {};
    this.xp = 0;
    this.level = 1;
    this.pending = 0;
    this.mutateT = 0;
    this.blasts.length = 0;
    this.bought = {};
    this.surge = 0;
    this.combo = 0;
    this.later.length = 0;
    ui.stamp = null;
    this.shopSurge = false;
    this.antigens = 0;
    this.kills = 0;
    this.winT = this.slowT = 0;
    this.runSeed = Math.floor(Math.random() * 1e9) + 1;
    this.stage = Math.max(1, Math.min(meta.stage, meta.unlocked, STAGES.length));
    ui.floorsTotal = floorsInRun(this.stage);
    this.run = { rooms: 0, queens: 0, immunity: [], done: false, time: 0 };
    this.noted.clear();
    this.notes.length = 0;
    // Permanent upgrades from earlier runs.
    this.stats.maxHp += rank('marrow');
    this.antigens = 8 * rank('reserve');
    this.baseHp = this.stats.maxHp;
    const p = this.player;
    p.hp = this.stats.maxHp;
    p.iframe = p.hurtT = 0;
    p.x = p.y = 0;
    this.addMember('neutrophil');
    if (rank('patrol') >= 1) this.addMember('macrophage');
    if (rank('patrol') >= 2) this.addMember('bcell');
    ui.paused = false;
    ui.boss = null;
    ui.intro = null;
    ui.versus = null;
    ui.summary = null;
    ui.phase = 'playing';
    this.floor = 0;
    this.buildFloor();
  }

  togglePause() {
    if (ui.phase === 'playing') ui.paused = !ui.paused;
  }

  private nextFloor() {
    this.floor++;
    const healed = healsBetweenAreas(this.stage);
    if (healed) this.player.hp = this.stats.maxHp;
    this.buildFloor(healed);
  }

  /** Lay out the next area and turn to its title page. `healed` is null on the first area, where there is nothing to say. */
  private buildFloor(healed: boolean | null = null) {
    this.generateFloor();
    this.enterRoom(this.room, null);
    ui.toast = '';
    this.toastT = 0;
    ui.chapter = { index: this.floor, healed };
    sound.play('page', 1.2, 0.85);
    this.chapterT = this.floor === 0 ? 4.5 : 5.5;
    this.chapterAge = 0;
  }

  /** Any key or click turns the page early, once it has been up long enough to register. */
  skipCard() {
    if (ui.chapter && this.chapterAge > 0.6) this.chapterT = 0;
    if (ui.versus && this.versusAge > 0.7) this.versusT = 0;
  }
  skipChapter() {
    this.skipCard();
  }

  // ------------------------------------------------------------ floor layout

  /**
   * Grow a floor one room at a time from the start. A new room may touch only
   * one existing room, which keeps the map branchy with dead ends. The deepest
   * dead end becomes the boss room and another becomes the lymph node.
   */
  private generateFloor() {
    this.queenHinted = false;
    const target = roomsOnFloor(this.floor);
    for (let attempt = 0; attempt < 300; attempt++) {
      const map = new Map<string, Room>();
      const mk = (gx: number, gy: number): Room => ({
        gx, gy, type: 'combat', cleared: false, visited: false, seen: false, depth: 0,
        doors: { n: false, e: false, s: false, w: false },
        outbreak: false,
        elite: false,
        ambush: false,
        horde: false,
        defend: false,
        saved: false,
        seed: this.runSeed + this.floor * 7919 + (gx + 9) * 131 + (gy + 9) * 17,
        layout: null, offers: null, rerolls: 0, portal: false,
      });
      const start = mk(0, 0);
      start.type = 'start';
      start.cleared = true;
      map.set(key(0, 0), start);
      for (let guard = 0; map.size < target && guard < 600; guard++) {
        const from = pick([...map.values()]);
        const d = DIRS[pick(DIR_KEYS)];
        const nx = from.gx + d.dx;
        const ny = from.gy + d.dy;
        if (Math.abs(nx) > 3 || Math.abs(ny) > 3 || map.has(key(nx, ny))) continue;
        let touching = 0;
        for (const k of DIR_KEYS) if (map.has(key(nx + DIRS[k].dx, ny + DIRS[k].dy))) touching++;
        if (touching === 1) map.set(key(nx, ny), mk(nx, ny));
      }
      if (map.size < target) continue;

      for (const r of map.values()) for (const k of DIR_KEYS) r.doors[k] = map.has(key(r.gx + DIRS[k].dx, r.gy + DIRS[k].dy));
      const todo = [start];
      const done = new Set<Room>([start]);
      while (todo.length) {
        const r = todo.shift()!;
        for (const k of DIR_KEYS) {
          const n = map.get(key(r.gx + DIRS[k].dx, r.gy + DIRS[k].dy));
          if (n && !done.has(n)) {
            n.depth = r.depth + 1;
            done.add(n);
            todo.push(n);
          }
        }
      }
      const ends = [...map.values()].filter((r) => r !== start && DIR_KEYS.filter((k) => r.doors[k]).length === 1).sort((a, b) => b.depth - a.depth);
      if (ends.length < 2 || ends[0]!.depth < 3) continue;
      ends[0]!.type = 'boss';
      pick(ends.slice(1)).type = 'shop';
      // Never right next to the start: the clock should land once the squad has had a room or two to grow.
      // Special rooms, handed out in order from the deepest fight rooms: resistant strains, the abscess,
      // doubling clocks, then an ambush. Nothing special sits next to the start, and in the first area a
      // resistant strain needs three rooms of warm-up.
      const fights = [...map.values()].filter((r) => r.type === 'combat' && r !== start && r.depth >= 2).sort((a, b) => b.depth - a.depth || Math.random() - 0.5);
      const take = (ok: (r: Room) => boolean = () => true) => {
        const k = fights.findIndex(ok);
        return k < 0 ? undefined : fights.splice(k, 1)[0];
      };
      const shallow = () => [...map.values()].find((r) => r.type === 'combat' && r !== start && r.depth === 1 && !r.outbreak && !r.ambush && !r.defend);
      const lairs = () => {
        for (let n = eliteRooms(this.floor, this.stage); n > 0; n--) {
          const r = take();
          if (r) r.elite = true;
        }
      };
      const pit = () => {
        const r = take((r) => r.depth >= (this.floor === 0 ? 3 : 2));
        if (r) r.horde = true;
      };
      const clocks = () => {
        for (let n = outbreakRooms(this.stage); n > 0; n--) {
          const r = take() ?? (this.floor > 0 ? shallow() : undefined);
          if (r) r.outbreak = true;
        }
      };
      const ward = () => {
        const r = take() ?? (this.floor > 0 ? shallow() : undefined);
        if (r) r.defend = true;
      };
      if (this.floor === 0) {
        // The first area is small and you start with one cell: one resistant strain (in the deepest
        // fight room, so the squad has had a room or two to grow), a tissue to protect, and a clock.
        // No abscess yet.
        lairs();
        ward();
        clocks();
      } else {
        lairs();
        pit();
        ward();
        clocks();
        const trap = take() ?? shallow();
        if (trap) trap.ambush = true;
      }
      this.rooms = [...map.values()];
      this.roomAt = map;
      this.room = start;
      return;
    }
    throw new Error('Could not lay out a floor');
  }

  private neighbour(r: Room, k: Dir) {
    return this.roomAt.get(key(r.gx + DIRS[k].dx, r.gy + DIRS[k].dy));
  }

  /** World position of the middle of a doorway in the current room. */
  doorPos(k: Dir): Vec {
    return doorPoint(this.layout, k);
  }

  /** `via` is the direction walked to get here, or null when arriving on a new floor. */
  private enterRoom(room: Room, via: Dir | null) {
    this.clearField();
    this.room = room;
    this.layout = room.layout ??= makeLayout(this.floor, room.type, room.seed);
    room.visited = room.seen = true;
    for (const k of DIR_KEYS) {
      const n = this.neighbour(room, k);
      if (n) n.seen = true;
    }
    this.dressRoom();
    this.buildGrid();

    const p = this.player;
    if (via) {
      const d = this.doorPos(DIRS[via].opp);
      const len = Math.hypot(d.x, d.y);
      p.x = d.x * (1 - 84 / len);
      p.y = d.y * (1 - 84 / len);
    } else {
      p.x = p.y = 0;
    }
    for (const m of this.squad) {
      m.x = p.x;
      m.y = p.y;
      m.lunge = 0;
    }
    this.camSnap = true; // start the new room framed on the player, not gliding over from the middle
    this.locked = false;
    this.queue = [];
    this.shopLatch = false;
    this.outbreak = null;
    this.horde = null;
    this.defend = null;
    this.wardLabel = null;

    if (!room.cleared) {
      if (room.type === 'combat') {
        this.locked = true;
        this.shake = Math.max(this.shake, 0.1);
        sound.play('door');
        if (room.outbreak) {
          const t = outbreakTime(this.stage);
          this.outbreak = { t, max: t, n: 0 };
          this.toast('Doubling clock. Clear the room before it runs out.', 3);
        }
        if (room.defend && !room.cleared) {
          // Somewhere near the middle that is not inside an organ.
          let spot = { x: 0, y: 0 };
          for (const c of [[0, 0], [0, -70], [0, 70], [-120, 0], [120, 0], [-120, -70], [120, 70], [-200, 0], [200, 0]] as const) {
            if (!this.layout.obstacles.some((o) => Math.hypot(o.x - c[0], o.y - c[1]) < o.r + WARD_R + 30) && isInside(this.layout, c[0], c[1], WARD_R + 40)) {
              spot = { x: c[0], y: c[1] };
              break;
            }
          }
          const w = WARDS[this.floor] ?? WARDS[0]!;
          const t = wardTime(this.floor);
          const hp = wardHp(this.floor);
          this.defend = { t, max: t, next: 1.2, hp, maxHp: hp, ...spot, hurtT: 0, name: w.name };
          this.toast(`Protect the ${w.name.toLowerCase()}. ${w.fact}`, 4.5);
          sound.play('alarm', 0.8, 1.15);
          this.wardLabel = new Text({ text: w.name, style: { fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic', fontWeight: '700', fontSize: 17, fill: 0x3f6a4a, stroke: { color: FLOORS[this.floor]!.paper, width: 5, join: 'round' } }, resolution: 2 });
          this.wardLabel.anchor.set(0.5);
          this.wardLabel.position.set(spot.x, spot.y + WARD_R + 22);
          this.layer.decals.addChild(this.wardLabel);
          this.labels.push(this.wardLabel);
        } else if (room.horde) {
          const t = hordeTime(this.floor);
          this.horde = { t, max: t, next: 0.4, champion: false };
          this.toast('An abscess. They will not stop coming. Survive until it drains.', 3.4);
          sound.play('alarm');
        } else {
          let n = roomEnemies(this.floor, room.depth);
          if (room.ambush) {
            this.queue.push(n);
            n = 0;
            this.notes.push('An ambush. They were all waiting.');
          }
          for (let groups = Math.ceil(n / waveSize(this.floor)); groups > 0; groups--) {
            const size = Math.ceil(n / groups);
            this.queue.push(size);
            n -= size;
          }
          this.spawnWave();
        }
      } else if (room.type === 'boss') {
        this.locked = true;
        const f = FLOORS[this.floor]!;
        const def = ENEMIES[f.boss];
        this.teles.push({ x: 0, y: -30, t: 1.3, max: 1.3, def, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) }); // she lands just after the banner clears
        ui.versus = { id: def.id, fig: `Fig. ${this.floor + 1}`, name: def.name, latin: f.bossLatin, fact: f.bossFact, final: isFinale(this.floor, this.stage), forms: threeForms(this.floor, this.stage) };
        this.versusT = 3.4;
        this.versusAge = 0;
        sound.play('versus');
      } else {
        room.cleared = true;
      }
    }
    if (!this.queenHinted && room.type !== 'boss' && DIR_KEYS.some((k) => { const n = this.neighbour(room, k); return n?.type === 'boss' && !n.cleared; })) {
      this.queenHinted = true;
      const shopLeft = this.rooms.some((r) => r.type === 'shop' && !r.visited);
      this.notes.push(`The queen is behind the red door.${shopLeft ? ' There is a lymph node in this area you have not found yet.' : ''}`);
    }
    ui.fadeDir = via ?? '';
    if (via) sound.play('page', 0.55);
    ui.fade++;
    this.syncMap();
    this.syncUi();
  }

  /** Swap in this room's engraving, doors, labels and drifting blood cells. */
  private dressRoom() {
    const room = this.room;
    this.portalAge = 1;
    const l = this.layout;
    const old = this.roomSprite.texture;
    this.roomSprite.texture = bakeRoom(this.app.renderer, l, FLOORS[this.floor]!, room.seed);
    old.destroy(true);

    for (const t of this.labels) t.destroy();
    this.labels = [];
    this.crownAt = this.queenLabelAt = null;
    for (const k of DIR_KEYS) {
      const d = doorPoint(l, k);
      const n = this.neighbour(room, k);
      const queen = n?.type === 'boss' && !n.cleared;
      const out = queen ? 12 : 9;
      this.doorSprites[k].position.set(d.x + DIRS[k].dx * out, d.y + DIRS[k].dy * out);
      if (queen) this.crownAt = { x: d.x - DIRS[k].dx * 4, y: d.y - DIRS[k].dy * 4 - 4 };
      // Name the doors that are not just another room, the way a plate labels its parts.
      const pit = !!n && n.horde && !n.cleared;
      const siege = !!n && n.defend && !n.cleared;
      const name = queen ? "The queen's chamber" : n?.type === 'boss' ? "Queen's chamber, cleared" : n?.type === 'shop' ? 'Lymph node' : pit ? 'Abscess' : siege ? 'Tissue under attack' : '';
      if (!name) continue;
      const t = new Text({
        text: name,
        style: {
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontStyle: 'italic',
          fontWeight: queen ? '700' : '400',
          fontSize: queen ? 21 : 16,
          fill: queen ? RED : n!.type === 'shop' ? 0x7d5a1c : pit ? 0x5a2d5e : siege ? 0x3f6a4a : INK,
          stroke: { color: FLOORS[this.floor]!.paper, width: 5, join: 'round' },
        },
        resolution: 2,
      });
      const side = DIRS[k].dx !== 0;
      const gap = side ? (queen ? 62 : 44) : queen ? 96 : 58;
      t.anchor.set(side ? (DIRS[k].dx > 0 ? 1 : 0) : 0.5, 0.5);
      t.position.set(d.x - DIRS[k].dx * gap, d.y - DIRS[k].dy * gap - (side ? (queen ? 66 : 50) : 0));
      if (!queen && n!.type === 'boss') t.alpha = 0.6;
      if (queen) this.queenLabelAt = { x: t.x + (0.5 - t.anchor.x) * t.width, y: t.y, half: t.width / 2 };
      this.layer.decals.addChild(t);
      this.labels.push(t);
    }

    for (const b of l.labels) {
      const t = new Text({ text: b.text, style: { fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic', fontSize: 15, fill: INK }, resolution: 2 });
      t.anchor.set(b.right ? 0 : 1, 0.55);
      t.position.set(b.tx + (b.right ? 18 : -18), b.ty);
      this.layer.bg.addChild(t);
      this.labels.push(t);
    }

    for (const c of this.drift) c.sprite.destroy();
    this.drift = [];
    if (l.cells) {
      for (let i = 0; i < 14; i++) {
        const s = randomSpot(l, Math.random, 30);
        const sprite = this.sprite(this.layer.decals, this.art.redCell, rand(0.8, 1.15));
        sprite.alpha = 0.3;
        this.drift.push({ ...s, v: rand(0.7, 1.3), phase: rand(0, 6.28), sprite });
      }
    } else if (l.breath) {
      // Dust in the air, so the breath can be seen going in and out.
      for (let i = 0; i < 34; i++) {
        const s = randomSpot(l, Math.random, 20);
        const sprite = this.sprite(this.layer.decals, this.art.dot, rand(0.35, 0.8));
        sprite.tint = 0x6f8a98;
        sprite.alpha = 0.3;
        this.drift.push({ ...s, v: rand(1.1, 1.9), phase: rand(0, 6.28), sprite });
      }
    }
    if (room.type === 'combat' && l.breath && !this.noted.has('breath')) {
      this.noted.add('breath');
      this.notes.push('Breath. The air here moves in and out and carries everything with it.');
    }
    if (room.type === 'combat' && l.pulse && !this.noted.has('pulse')) {
      this.noted.add('pulse');
      this.notes.push('Pulse. The current surges with every heartbeat.');
    }
  }

  private spawnWave() {
    const n = this.queue.shift() ?? 0;
    const p = this.player;
    if (this.room.elite) {
      this.room.elite = false;
      const s = randomSpot(this.layout, Math.random, 90);
      const def = this.floor === 0 ? ENEMIES.coccus : ENEMIES.colony;
      this.teles.push({ ...s, t: TELEGRAPH_T + 0.5, max: TELEGRAPH_T + 0.5, def, elite: true, sprite: this.sprite(this.layer.tele, this.art.cross, (def.r * ELITE_SIZE) / 10) });
    }
    for (let i = 0; i < n; i++) {
      const def = pickEnemy(this.floor, this.stage, Math.random(), this.room.depth);
      let s = { x: 0, y: 0 };
      for (let tries = 0; tries < 14; tries++) {
        s = randomSpot(this.layout, Math.random, 50);
        if (Math.hypot(s.x - p.x, s.y - p.y) > 240) break;
      }
      const t = TELEGRAPH_T + rand(0, 0.35);
      if (def.id === 'vibrio') {
        // A swarm: a whole school from one spot. It takes two places in the room's count.
        for (let k = 0; k < VIBRIO_PACK; k++) {
          const q = { x: s.x + rand(-36, 36), y: s.y + rand(-36, 36) };
          clampInside(this.layout, q, 20);
          this.teles.push({ ...q, t: t + k * 0.05, max: TELEGRAPH_T, def, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
        }
        i++;
      } else {
        this.teles.push({ ...s, t, max: TELEGRAPH_T, def, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
      }
    }
  }

  private roomCleared() {
    const r = this.room;
    r.cleared = true;
    this.locked = false;
    for (const k of this.pickups) if (k.kind === 'antigen') k.pull = true;
    if (r.type === 'combat') {
      this.run.rooms++;
      if (Math.random() < healDropChance(this.stage) + 0.1 * rank('clotting')) {
        const s = randomSpot(this.layout, Math.random, 120);
        this.dropPickup('heal', s.x, s.y);
      }
      if (r.outbreak && this.outbreak?.n === 0) {
        this.antigens += OUTBREAK_BONUS;
        this.toast(`Cleared before they doubled. +${OUTBREAK_BONUS} antigens`, 2.6);
      } else this.toast('Room cleared');
      sound.play('clear');
      if (r.horde) {
        this.antigens += HORDE_BONUS;
        this.dropPickup('heal', this.player.x + 40, this.player.y);
        this.toast(`Abscess drained. +${HORDE_BONUS} antigens`, 2.8);
      }
      if (this.mods.clearHeal && this.player.hp < this.stats.maxHp) {
        this.player.hp = Math.min(this.stats.maxHp, this.player.hp + this.mods.clearHeal);
        this.float(this.player.x, this.player.y - 30, `+${this.mods.clearHeal}`, 'heal');
      }
      this.outbreak = null;
    } else if (r.type === 'boss') {
      if (this.floor >= floorsInRun(this.stage) - 1) this.winT = 2.2;
      else {
        r.portal = true;
        this.portalAge = 0;
        this.toast('Specimen collected. The way deeper is open.', 3);
      }
    }
    for (const k of DIR_KEYS) {
      if (!r.doors[k]) continue;
      const d = this.doorPos(k);
      this.ring(d.x, d.y, INK, 40);
    }
    this.syncMap();
  }

  private clearField() {
    for (const e of this.enemies) {
      e.sprite.destroy();
      e.shadow.destroy();
      e.aura?.destroy();
      e.cap?.destroy();
    }
    this.enemies.length = 0;
    for (const list of [this.projs, this.bullets, this.pickups, this.teles, this.parts] as { sprite: Sprite }[][]) {
      for (const o of list) o.sprite.destroy();
      list.length = 0;
    }
    for (const f of this.floats) this.releaseText(f);
    this.floats.length = 0;
    this.clearLobs();
    this.clearNets();
    this.capsuleSprite.visible = false;
  }

  // ------------------------------------------------------------------- shop

  private rollOffers(): Offer[] {
    const chosen: ItemDef[] = [pick(ITEMS.filter((i) => i.cell))]; // always at least one cell
    while (chosen.length < 4 + rank('node')) {
      const it = pick(ITEMS);
      if (!chosen.includes(it)) chosen.push(it);
    }
    chosen.sort((a, b) => Number(!!b.cell) - Number(!!a.cell)); // squad cells first, then boosts
    return chosen.map((it) => ({
      uid: ++this.uid,
      id: it.id,
      name: it.name,
      desc: it.desc,
      why: it.why,
      cost: this.priceOf(it),
      isCell: !!it.cell,
      sold: false,
    }));
  }
  /** What an item costs right now: boosts rise with each copy, and a clone costs more the higher the tier it reaches. */
  private priceOf(it: ItemDef) {
    let cloneOf = 0;
    if (it.cell && this.squad.length >= MAX_SQUAD) {
      const mine = this.squad.filter((m) => m.def.id === it.id && m.tier < MAX_TIER);
      if (mine.length) cloneOf = Math.min(...mine.map((m) => m.tier));
    }
    return itemPrice(it, this.floor, this.bought[it.id] ?? 0, cloneOf);
  }
  /** After a purchase the squad has changed, so the prices still on the table are worked out again. */
  private reprice() {
    for (const o of this.room.offers ?? []) {
      const it = ITEMS.find((i) => i.id === o.id);
      if (it && !o.sold) o.cost = this.priceOf(it);
    }
  }

  private openShop() {
    const r = this.room;
    r.offers ??= this.rollOffers();
    ui.offers = r.offers;
    ui.rerollCost = rerollPrice(this.floor, r.rerolls);
    ui.phase = 'shop';
    sound.play('page', 0.8);
    this.keys.clear();
    this.pointer = null;
    this.syncUi();
  }

  leaveShop() {
    if (ui.phase !== 'shop') return;
    this.shopLatch = true;
    ui.phase = 'playing';
    if (this.shopSurge) this.takeHold(0xc9973a);
    this.shopSurge = false;
  }

  /** The moment a mutation or boost takes hold: the cell swells, glows and throws rings. */
  private takeHold(color: number) {
    const p = this.player;
    this.surge = 1;
    this.fx.surge.tint = color;
    this.ring(p.x, p.y, color, 44);
    this.ring(p.x, p.y, INK, 66);
    this.ring(p.x, p.y, color, 96);
    this.burst(p.x, p.y, color, 16);
    this.punch = Math.max(this.punch, 0.5);
  }

  reroll() {
    if (ui.phase !== 'shop' || this.antigens < ui.rerollCost) return;
    const r = this.room;
    this.antigens -= ui.rerollCost;
    r.rerolls++;
    ui.offers = r.offers = this.rollOffers();
    ui.rerollCost = rerollPrice(this.floor, r.rerolls);
    sound.play('page', 0.8, 1.2);
    this.syncUi();
  }

  /** A cell can be bought if there is a free slot, or a same-type clone to merge with. */
  canFit(id: string) {
    if (!(id in CELLS)) return true;
    return this.squad.length < MAX_SQUAD || this.squad.some((m) => m.def.id === id && m.tier < MAX_TIER);
  }

  buy(uid: number) {
    const offer = ui.offers.find((o) => o.uid === uid);
    if (ui.phase !== 'shop' || !offer || offer.sold || this.antigens < offer.cost) return;
    const item = ITEMS.find((i) => i.id === offer.id)!;
    if (item.cell) {
      if (!this.canFit(item.cell)) return this.toast('Squad is full');
      if (this.squad.length < MAX_SQUAD) {
        this.addMember(item.cell);
      } else {
        // Clonal expansion: a full squad folds the new cell into a stronger clone.
        const m = this.squad.filter((s) => s.def.id === item.cell && s.tier < MAX_TIER).sort((a, b) => a.tier - b.tier)[0]!;
        m.tier++;
        m.age = 0;
        const evo = EVOLUTIONS[m.def.id];
        const hint = m.tier >= MAX_TIER && !this.taken[evo.needs] ? `. Take ${MUTATIONS.find((x) => x.id === evo.needs)!.name} and it evolves into ${/^[AEIOU]/.test(evo.name) ? 'an' : 'a'} ${evo.name}` : '';
        this.toast(`${m.def.name} cloned to tier ${m.tier}${hint}`, hint ? 5 : 1.8);
        sound.play('clone');
        this.checkEvolutions();
      }
    } else {
      const before = this.stats.maxHp;
      item.apply?.(this.stats);
      this.player.hp += this.stats.maxHp - before;
      this.bought[item.id] = (this.bought[item.id] ?? 0) + 1;
      this.shopSurge = true;
    }
    this.antigens -= offer.cost;
    offer.sold = true;
    this.reprice();
    sound.play('buy');
    this.syncUi();
  }

  private toast(msg: string, secs = 1.8) {
    ui.toast = msg;
    this.toastT = secs;
  }

  private addMember(id: CellId) {
    const def = CELLS[id];
    const p = this.player;
    this.squad.push({
      def,
      tier: 1,
      cd: rand(0, def.cooldown),
      lunge: 0,
      tx: 0,
      ty: 0,
      kick: 0,
      face: 1,
      age: 0,
      evolved: false,
      count: 0,
      special: 5,
      x: p.x,
      y: p.y,
      shadow: this.sprite(this.layer.shadows, this.art.shadow),
      sprite: this.sprite(this.layer.squad, this.art.cells[id].body),
    });
  }

  // ------------------------------------------------------------- simulation

  private frame(real: number) {
    const wall = Math.min(real, 0.25); // the title page runs on the clock, even when frames are slow
    real = Math.min(real, 1 / 30);
    let dt = real;
    if (this.slowT > 0) {
      this.slowT -= real;
      dt *= 0.3;
    }
    if (ui.chapter) {
      this.chapterAge += wall;
      if (ui.phase !== 'playing' || (this.chapterT -= wall) <= 0) ui.chapter = null;
    }
    if (ui.versus) {
      this.versusAge += wall;
      if (ui.phase !== 'playing' || (this.versusT -= wall) <= 0) ui.versus = null;
    }
    const held = !!(ui.chapter || ui.versus);
    if (ui.phase === 'playing' && !ui.paused && !held) this.step(dt);
    else if (!ui.paused && !held) this.stepFx(dt); // let effects finish behind the shop and end screens
    ui.omen = ui.phase === 'playing' && this.room?.type === 'boss' && this.locked && !ui.boss && !ui.versus;
    // Music follows the moment: the queen's theme while she is up, quieter behind menus, silent under her banner.
    const level = ui.versus || ui.omen ? 0 : ui.phase === 'playing' ? (ui.paused ? 0.3 : ui.chapter ? 0.55 : 1) : ui.phase === 'shop' || ui.phase === 'mutate' ? 0.6 : ui.phase === 'menu' || ui.phase === 'meta' ? 0.75 : 0.18;
    const dread = ui.phase !== 'menu' && ui.phase !== 'meta' && !!FLOORS[this.floor]?.dread;
    sound.scene(ui.boss && ui.phase !== 'menu' && ui.phase !== 'meta' ? (dread ? 'deepqueen' : 'queen') : dread ? 'deep' : 'explore', level);
    if (dread !== ui.dread) {
      // The last areas: the page itself turns red.
      ui.dread = dread;
      const ground = dread ? (FLOORS[this.floor]!.ground ?? PAPER) : PAPER;
      this.app.renderer.background.color = ground;
      ui.ground = dread ? '#' + ground.toString(16).padStart(6, '0') : '';
    } else if (dread && ui.ground !== '#' + (FLOORS[this.floor]!.ground ?? PAPER).toString(16).padStart(6, '0')) {
      const ground = FLOORS[this.floor]!.ground ?? PAPER;
      this.app.renderer.background.color = ground;
      ui.ground = '#' + ground.toString(16).padStart(6, '0');
    }
    if (this.toastT > 0 && (this.toastT -= real) <= 0) ui.toast = '';
    if (this.toastT <= 0 && this.notes.length && ui.phase === 'playing' && !held) this.toast(this.notes.shift()!, 4.2);
    this.render(real);
  }

  /** Run the simulation without rendering. Used by tests and balance bots. */
  advance(dt: number, steps = 1) {
    for (let i = 0; i < steps && ui.phase === 'playing'; i++) this.step(dt);
    this.syncUi();
  }

  /**
   * Keep a circle out of the anatomy and inside the wall. Returns true if it
   * touched something, leaving the surface normal in (nx, ny).
   */
  private collide(o: Vec, rad: number) {
    let hit = false;
    for (const ob of this.layout.obstacles) {
      const dx = o.x - ob.x;
      const dy = o.y - ob.y;
      const min = ob.r + rad;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01;
      o.x = ob.x + (dx / d) * min;
      o.y = ob.y + (dy / d) * min;
      this.nx = dx / d;
      this.ny = dy / d;
      hit = true;
    }
    if (clampInside(this.layout, o, rad)) {
      const d = Math.hypot(o.x, o.y) || 1;
      this.nx = -o.x / d;
      this.ny = -o.y / d;
      hit = true;
    }
    return hit;
  }

  // Pathfinding. Germs run straight at you when they can see you. When an organ
  // is in the way they follow a flow field instead: a grid where every open
  // cell knows how many steps it is from you, refreshed a few times a second.

  private cellOf(x: number, y: number) {
    const cx = Math.floor((x + ROOM_HW + 10) / CELL);
    const cy = Math.floor((y + ROOM_HH + 10) / CELL);
    return cx < 0 || cy < 0 || cx >= GRID_W || cy >= GRID_H ? -1 : cy * GRID_W + cx;
  }

  private buildGrid() {
    const l = this.layout;
    for (let cy = 0; cy < GRID_H; cy++) {
      for (let cx = 0; cx < GRID_W; cx++) {
        const x = (cx + 0.5) * CELL - ROOM_HW - 10;
        const y = (cy + 0.5) * CELL - ROOM_HH - 10;
        this.walk[cy * GRID_W + cx] = isInside(l, x, y, 14) && !insideObstacle(l, x, y, 14) ? 1 : 0;
      }
    }
    this.flowT = 0;
  }

  /** Breadth-first flood from (x, y): fills `out` with step counts. */
  private flood(x: number, y: number, out: Int16Array) {
    out.fill(-1);
    let start = this.cellOf(x, y);
    if (start < 0 || !this.walk[start]) {
      // Standing in a spot the grid calls solid (hugging an organ): start from the nearest open cell.
      let best = Infinity;
      for (let i = 0; i < out.length; i++) {
        if (!this.walk[i]) continue;
        const d = ((i % GRID_W) + 0.5) * CELL - ROOM_HW - 10 - x;
        const e = (Math.floor(i / GRID_W) + 0.5) * CELL - ROOM_HH - 10 - y;
        if (d * d + e * e < best) {
          best = d * d + e * e;
          start = i;
        }
      }
      if (start < 0) return;
    }
    const queue = [start];
    out[start] = 0;
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head]!;
      const cx = c % GRID_W;
      const cy = Math.floor(c / GRID_W);
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        const n = ny * GRID_W + nx;
        if (!this.walk[n] || out[n]! >= 0) continue;
        if (dx && dy && (!this.walk[cy * GRID_W + nx] || !this.walk[ny * GRID_W + cx])) continue; // no cutting corners
        out[n] = out[c]! + 1;
        queue.push(n);
      }
    }
  }

  /** Which way to step from (x, y) to get closer in a flooded field. Null if the field does not reach here. */
  private downhill(x: number, y: number, field: Int16Array): Vec | null {
    const c = this.cellOf(x, y);
    if (c < 0) return null;
    const cx = c % GRID_W;
    const cy = Math.floor(c / GRID_W);
    let best = field[c]! >= 0 ? field[c]! : 32000;
    let bx = 0;
    let by = 0;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const v = field[ny * GRID_W + nx]!;
      if (v >= 0 && v < best) {
        best = v;
        bx = (nx + 0.5) * CELL - ROOM_HW - 10 - x;
        by = (ny + 0.5) * CELL - ROOM_HH - 10 - y;
      }
    }
    const d = Math.hypot(bx, by);
    return d ? { x: bx / d, y: by / d } : null;
  }

  /** True if nothing solid lies on the straight line between two points. */
  private clearPath(ax: number, ay: number, bx: number, by: number, rad: number) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    for (const o of this.layout.obstacles) {
      const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / len2));
      if ((ax + dx * t - o.x) ** 2 + (ay + dy * t - o.y) ** 2 < (o.r + rad) ** 2) return false;
    }
    return true;
  }

  /** For tests and bots: the direction to walk from the player toward a point, routing round organs. */
  routeDir(tx: number, ty: number): Vec {
    const p = this.player;
    if (this.clearPath(p.x, p.y, tx, ty, PLAYER_R)) return { x: tx - p.x, y: ty - p.y };
    const field = new Int16Array(GRID_W * GRID_H);
    this.flood(tx, ty, field);
    return this.downhill(p.x, p.y, field) ?? { x: tx - p.x, y: ty - p.y };
  }

  /** Terrain under a point: a speed multiplier and a push, in units per second. */
  /** The room's current right now: steady in a vessel, surging with the pulse, swinging in and out with the breath. */
  private current() {
    const l = this.layout;
    let x = l.flow ? l.flow.x : 0;
    let y = l.flow ? l.flow.y : 0;
    if (l.flow && l.pulse) {
      const beat = Math.max(0, Math.sin(this.clock * 5.2)) ** 3; // about one beat every 1.2 s
      x *= 0.4 + 2.8 * beat;
      y *= 0.4 + 2.8 * beat;
    }
    if (l.breath) {
      const k = Math.sin(this.clock * 0.95); // in for three seconds, out for three
      x += l.breath.x * k;
      y += l.breath.y * k;
    }
    return { x, y };
  }

  private terrain(x: number, y: number, germ: boolean) {
    const l = this.layout;
    let slow = 1;
    let { x: px, y: py } = this.current();
    for (const z of l.zones) {
      if ((z.x - x) ** 2 + (z.y - y) ** 2 > z.r * z.r) continue;
      if (z.kind === 'mucus') slow = germ ? MUCUS_SLOW_GERM : MUCUS_SLOW_YOU;
      else {
        px += z.dx * CILIA_PUSH;
        py += z.dy * CILIA_PUSH;
      }
    }
    if (!germ) {
      px *= 0.5;
      py *= 0.5;
    }
    return { slow, px, py };
  }

  step(dt: number) {
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i]!;
      if ((l.t -= dt) <= 0) {
        this.later.splice(i, 1);
        l.fn();
      }
    }
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    this.pickupT -= dt;
    const p = this.player;
    const s = this.stats;
    const room = this.room;
    this.clock += dt;
    this.run.time += dt;

    // Player
    const dir = this.moveDir();
    const len = Math.hypot(dir.x, dir.y);
    const ground = this.terrain(p.x, p.y, false);
    p.moving = len > 0;
    p.x += ground.px * dt;
    p.y += ground.py * dt;
    if (len > 0) {
      const sp = PLAYER_SPEED * s.moveSpeed * ground.slow * dt;
      p.x += (dir.x / len) * sp;
      p.y += (dir.y / len) * sp;
      if (Math.abs(dir.x / len) > 0.2) p.face = dir.x > 0 ? 1 : -1;
      p.lean = dir.x / len;
    }
    this.collide(p, PLAYER_R);
    if (len > 0 && !this.locked) {
      // Doors: push into an open doorway to walk through it.
      for (const k of DIR_KEYS) {
        if (!room.doors[k]) continue;
        const d = this.doorPos(k);
        const pushing = (DIRS[k].dx * dir.x + DIRS[k].dy * dir.y) / len > 0.3;
        if (pushing && Math.hypot(p.x - d.x, p.y - d.y) < 50) return this.enterRoom(this.neighbour(room, k)!, k);
      }
    }
    p.iframe -= dt;
    p.hurtT -= dt;
    if (s.regen > 0) p.hp = Math.min(s.maxHp, p.hp + s.regen * dt);

    // Things you walk onto.
    const centre = Math.hypot(p.x, p.y);
    if (room.type === 'shop') {
      if (centre > 120) this.shopLatch = false;
      if (centre < 52 && !this.shopLatch) return this.openShop();
    }
    if (room.portal && centre < 34) return this.nextFloor();

    // Germs appear where a warning mark was.
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const t = this.teles[i]!;
      if ((t.t -= dt) <= 0) {
        if (t.def === ENEMIES[FLOORS[this.floor]!.boss]) this.spawnBoss(t.x, t.y);
        else {
          const e = this.spawnEnemy(t.def, t.x, t.y);
          if (t.elite) this.makeElite(e);
          if (t.siege) e.siege = true;
          if (t.cheap) {
            e.def = { ...e.def, antigens: e.def.antigens * 0.4, divides: false };
            e.worth = 0.5;
          }
        }
        t.sprite.destroy();
        this.teles.splice(i, 1);
      }
    }

    this.stepEnemies(dt);
    this.stepSquad(dt);
    this.stepProjectiles(dt);
    this.stepBullets(dt);
    this.stepLobs(dt);
    this.stepPickups(dt);
    this.stepFx(dt);
    this.shake = Math.max(0, this.shake - dt);

    this.sweep(this.enemies, (e) => e.dead);
    this.sweep(this.projs, (o) => o.dead);
    this.sweep(this.bullets, (o) => o.dead);
    this.sweep(this.pickups, (o) => o.dead);

    // Safety net: if the doors are sealed and nothing has been hit for a long time,
    // whatever is left has got somewhere it cannot be reached. It starves, so a
    // room can never trap the player. Queens are exempt.
    if (this.locked && this.room.type === 'combat' && this.enemies.length && (this.stallT += dt) > 28) {
      this.stallT = 0;
      for (const e of this.enemies) {
        e.dead = true;
        this.burst(e.x, e.y, INK, 8);
      }
      this.sweep(this.enemies, (e) => e.dead);
      this.toast('The stragglers starved.', 2.4);
    } else if (this.locked && this.room.type === 'boss' && ui.boss && (this.stallT += dt) > 14) {
      // A queen wedged behind an organ where no shot can reach her is flushed back into the open.
      this.stallT = 0;
      const q = this.enemies.find((e) => e.ai && !e.dead);
      if (q) {
        this.ring(q.x, q.y, INK, q.def.r * 1.5);
        q.x = 0;
        q.y = -30;
        if (q.ai?.kind === 'strep') for (const b of q.ai.parts) { b.x = 0; b.y = -30; }
        this.explode(q.x, q.y, q.def.r * 1.4, RED);
      }
    } else if (!this.locked || !this.enemies.length) this.stallT = 0;

    // Mutations earned in the fight are picked once the doors are open again.
    if (this.pending > 0 && !this.locked && ui.phase === 'playing' && this.winT <= 0 && (this.mutateT += dt) > 0.7) this.openMutations();

    if (this.horde && this.locked) this.stepHorde(dt);
    if (this.defend && this.locked) this.stepDefend(dt);

    // Room state: next group of germs, or doors open.
    // The next group does not wait for the last germ to die: it comes while a few are still alive.
    if (this.locked && !this.horde && !this.defend && this.teles.length === 0) {
      if (this.queue.length) {
        if (this.enemies.length <= waveOverlap(this.floor)) this.spawnWave();
      } else if (this.enemies.length === 0) this.roomCleared();
    }
    if (this.outbreak && this.locked && (this.outbreak.t -= dt) <= 0) this.doubling();
    if (this.winT > 0 && (this.winT -= dt) <= 0) {
      this.finishRun(true);
      ui.clip = { id: 'ending', then: 'end', queen: FLOORS[this.floor]!.boss };
      ui.phase = 'won';
      this.syncUi();
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this.burst(p.x, p.y, INK, 14);
      this.ring(p.x, p.y, RED, 40);
      this.finishRun(false);
      ui.phase = 'dead';
      this.syncUi();
    }
  }

  /** The doubling clock ran out: every germ in the room splits, and the clock restarts shorter. */
  private doubling() {
    const o = this.outbreak!;
    sound.play('alarm');
    let made = 0;
    for (const e of [...this.enemies]) {
      if (e.dead || e.ai || e.owner || this.enemies.length >= 46) continue;
      this.spawnEnemy(e.def, e.x + rand(-10, 10), e.y + rand(-10, 10), e.hp, 99);
      this.ring(e.x, e.y, RED, e.def.r * 1.4);
      made++;
    }
    o.n++;
    o.t = o.max = Math.max(12, outbreakTime(this.stage) - 4 * o.n);
    if (made) {
      this.shake = 0.2;
      this.toast(o.n >= OUTBREAK_DOUBLINGS ? 'They doubled again. The colony has outgrown its food.' : 'They doubled.', 2.6);
    }
    if (o.n >= OUTBREAK_DOUBLINGS) this.outbreak = null; // bounded, so the room can always be cleared
  }

  /** Bank what this run earned. Memory cells come from every run, won or lost. */
  private finishRun(won: boolean) {
    if (this.run.done) return;
    this.run.done = true;
    sound.play(won ? 'win' : 'lose');
    // Antigens you did not spend are not wasted: every 25 becomes a memory cell.
    const kept = Math.floor(this.antigens / 25);
    const earned = Math.floor((this.run.rooms + 6 * this.run.queens + (won ? 12 : 0)) * memoryBonus(this.stage)) + kept;
    let unlocked: string | null = null;
    meta.cells += earned;
    meta.runs++;
    if (won) {
      meta.wins++;
      if (this.stage === meta.unlocked && meta.unlocked < STAGES.length) {
        meta.unlocked++;
        meta.stage = meta.unlocked;
        unlocked = `${STAGES[meta.unlocked - 1]!.numeral}. ${STAGES[meta.unlocked - 1]!.name}`;
      }
    }
    saveMeta();
    ui.summary = { rooms: this.run.rooms, queens: this.run.queens, earned, kept, unlocked, immunity: this.run.immunity, time: Math.round(this.run.time), level: this.level };
  }

  private sweep<T extends { sprite: Sprite; shadow?: Sprite; aura?: Sprite | null }>(list: T[], gone: (o: T) => boolean) {
    let w = 0;
    for (const o of list) {
      if (gone(o)) {
        o.sprite.destroy();
        o.shadow?.destroy();
        o.aura?.destroy();
        (o as { cap?: Sprite | null }).cap?.destroy();
      } else list[w++] = o;
    }
    list.length = w;
  }

  private hurt(amount: number) {
    const p = this.player;
    if (p.iframe > 0) return;
    p.hp -= amount + this.mods.fragile;
    this.slowT = Math.max(this.slowT, 0.07); // a blink of slow motion, so the hit lands
    if (this.mods.retaliate && this.squad[0]) {
      this.ring(p.x, p.y, INK, 60);
      this.ring(p.x, p.y, RED, 100);
      this.burst(p.x, p.y, RED, 12);
      const dmg = (4 + 2 * this.floor) * this.mods.retaliate * this.stats.damage;
      for (const e of [...this.enemies]) if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 125 + e.def.r) this.hit(e, dmg, this.squad[0], true);
    }
    p.iframe = IFRAME;
    p.hurtT = 0.12;
    this.shake = 0.25;
    ui.hurt++;
    sound.play('hurt');
  }

  private spawnEnemy(def: EnemyDef, x: number, y: number, hp?: number, gen = 0): Enemy {
    const scale = enemyHpScale(this.floor, this.stage) * this.resistance();
    const max = def.hp * scale;
    const capsule = def.id === 'kleb' ? KLEB_SHIELD * scale : 0;
    const note = FIELD_NOTES[def.id];
    if (note && !this.noted.has(def.id)) {
      this.noted.add(def.id);
      this.notes.push(note);
    }
    const e: Enemy = {
      def,
      x,
      y,
      hp: hp ?? max,
      maxHp: max,
      speed: def.speed * enemySpeedScale(this.floor, this.stage) * rand(0.9, 1.1),
      flash: 0,
      tagged: 0,
      divideT: rand(5, 8),
      gen,
      budT: def.id === 'bud' ? BUD_GROWS_IN : rand(2.4, YEAST_BUD_EVERY),
      budsLeft: def.id === 'yeast' ? (YEAST_BUDS[Math.min(gen, YEAST_BUDS.length - 1)] ?? 0) : 0,
      shield: capsule,
      shieldMax: capsule,
      shieldT: 0,
      aura: capsule ? this.sprite(this.layer.enemies, this.art.capsuleSmall, 0) : null, // made first, so it sits behind the body
      size: 1,
      elite: false,
      trait: '',
      traitT: 2,
      doom: -1,
      worth: 1,
      siege: false,
      ai: null,
      owner: null,
      dead: false,
      age: 0,
      phase: rand(0, 6.28),
      face: 1,
      heading: 0,
      act: 0,
      actT: rand(1.2, 2.6),
      ax: 0,
      ay: 0,
      shadow: this.sprite(this.layer.shadows, this.art.shadow, def.r / 14),
      sprite: this.sprite(this.layer.enemies, this.art.enemies[def.id].body, 0),
    };
    this.enemies.push(e);
    return e;
  }

  // ------------------------------------------------------------------ bosses

  private spawnBoss(x: number, y: number) {
    const f = FLOORS[this.floor]!;
    const def = ENEMIES[f.boss];
    const e = this.spawnEnemy(def, x, y);
    this.finale = threeForms(this.floor, this.stage);
    this.form = 1;
    this.moltT = 0;
    e.hp = e.maxHp = def.hp * bossHpScale(this.stage) * (this.finale ? finaleHp(this.floor, this.stage) : 1) * this.resistance(true);
    e.speed = def.speed;
    if (def.id === 'strep') {
      const ai: StrepAi = { kind: 'strep', t: 4, heading: rand(0, 6.28), warn: 0, boost: 0, shed: 0, trail: [], parts: [] };
      for (let i = 0; i < STREP_BEADS; i++) {
        const b = this.spawnEnemy(ENEMIES.bead, x, y);
        b.owner = e;
        b.hp = b.maxHp = Infinity;
        ai.parts.push(b);
      }
      e.ai = ai;
    } else if (def.id === 'pneumo') {
      const a = rand(0, 6.28);
      const max = e.maxHp * PNEUMO_SHIELD;
      e.ai = { kind: 'pneumo', t: 2.4, vx: Math.cos(a), vy: Math.sin(a), shield: max, shieldMax: max, down: 0, swell: 0, second: 0, spin: 0, volley: 0 };
    } else if (def.id === 'entero') {
      e.ai = { kind: 'entero', t: 1.6, firing: false, a: rand(0, 6.28), dir: 1, shot: 0 };
    } else if (def.id === 'klebq') {
      const max = e.maxHp * KLEBQ_SHIELD;
      e.ai = { kind: 'klebq', t: 2.2, shield: max, shieldMax: max, down: 0, left: 0, gap: 0 };
    } else if (def.id === 'coliq') {
      e.ai = { kind: 'coliq', mode: 'rest', t: 1.4, heading: rand(0, 6.28), drop: 0, burst: 0, more: 0, gap: 0, wallT: 0, aim: 2 };
    } else if (def.id === 'meningo') {
      e.ai = { kind: 'meningo', mode: 'rest', t: 1.8, tx: x, ty: y, n: 0, second: 0, chain: 0 };
    } else {
      e.ai = { kind: 'staph', mode: 'chase', t: 2, n: 0, dx: 0, dy: 0, again: false };
    }
    ui.boss = { name: def.name, latin: f.bossLatin, hp: e.hp, max: e.maxHp, shield: def.id === 'pneumo' || def.id === 'klebq' ? 1 : null, form: 1, forms: this.finale ? 3 : 0 };
    // She lands: a beat of slow motion, a flash, ink thrown outward.
    sound.play('land');
    this.shake = 0.45;
    this.slowT = Math.max(this.slowT, 0.35);
    ui.flash++;
    this.ring(x, y, RED, def.r * 1.6);
    this.ring(x, y, INK, def.r * 2.6);
    this.ring(x, y, RED, def.r * 3.8);
    this.burst(x, y, INK, 26);
    this.splat(x, y, INK, def.r * 1.2);
  }

  /** How far gone she is. Ordinary queens: 0, then 1 below half health. The last queen of a hard run: forms 1, 2 and 3. */
  private rage(e: Enemy) {
    if (!this.finale) return e.hp < e.maxHp * 0.5 ? 1 : 0;
    return this.form;
  }
  /** Between forms she sheds her skin: nothing hurts her for a moment, the room is wiped clean, then she bursts. */
  private molt(e: Enemy) {
    this.form++;
    this.moltT = MOLT_T;
    for (const b of this.bullets) b.dead = true;
    this.clearLobs();
    this.explode(e.x, e.y, e.def.r * 2.4, e.def.color, true);
    this.shock(e.x, e.y, 260, 240);
    this.stamp(this.form === 2 ? 'Second form' : 'Final form');
    this.toast(this.form === 2 ? 'She sheds her skin and comes back stronger.' : 'Her last form. Nothing held back.', 3);
    this.shake = 0.5;
    this.slowT = Math.max(this.slowT, 0.5);
    ui.flash++;
    sound.play('land', 1, 0.8);
    sound.play('alarm', 0.7);
  }

  private stepBoss(e: Enemy, ai: BossAi, dt: number, ux: number, uy: number, slow: number) {
    if (this.finale) {
      if (this.moltT > 0) {
        if ((this.moltT -= dt) > 0) return;
        // Out of the molt with two rings, one inside the other, and an escort.
        this.toxinAt(e.x, e.y, 20, 150, rand(0, 1));
        this.toxinAt(e.x, e.y, 20, 95, rand(0, 1));
        this.ring(e.x, e.y, RED, e.def.r * 2.2);
        this.callGerms(e, 4);
        return;
      }
      if (this.form < 3 && e.hp < e.maxHp * (this.form === 1 ? 0.66 : 0.33)) {
        this.molt(e);
        return;
      }
    }
    if (ai.kind === 'strep') this.stepStrep(e, ai, dt, slow);
    else if (ai.kind === 'pneumo') this.stepPneumo(e, ai, dt, slow);
    else if (ai.kind === 'entero') this.stepEntero(e, ai, dt, ux, uy, slow);
    else if (ai.kind === 'klebq') this.stepKleb(e, ai, dt, ux, uy, slow);
    else if (ai.kind === 'coliq') this.stepColi(e, ai, dt, slow);
    else if (ai.kind === 'meningo') this.stepMeningo(e, ai, dt, ux, uy, slow);
    else this.stepStaph(e, ai, dt, ux, uy, slow);
  }

  /** Creep after the player. Every few seconds, spray a two-armed spiral that turns the other way each time. */
  private stepEntero(e: Enemy, ai: EnteroAi, dt: number, ux: number, uy: number, slow: number) {
    const late = e.hp < e.maxHp * 0.5;
    const speed = e.speed * slow * (ai.firing ? 0.4 : 1);
    e.x += ux * speed * dt;
    e.y += uy * speed * dt;
    this.collide(e, e.def.r);
    ai.t -= dt;
    if (!ai.firing) {
      if (ai.t > 0) return;
      ai.firing = true;
      ai.t = late ? 3.4 : 3;
      ai.dir = -ai.dir;
      ai.shot = 0.25;
      this.ring(e.x, e.y, 0x6a5b98, e.def.r * 1.5);
      return;
    }
    ai.a += ai.dir * (late ? 0.9 : 1.05) * dt; // three arms turn slower than two, so there is still a gap to ride
    if ((ai.shot -= dt) <= 0) {
      ai.shot = 0.26;
      const arms = late ? 3 : 2;
      for (let i = 0; i < arms; i++) {
        const a = ai.a + (i / arms) * Math.PI * 2;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        this.bullets.push({ x: e.x + c * e.def.r * 0.6, y: e.y + sn * e.def.r * 0.6, vx: c * 150, vy: sn * 150, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
      }
    }
    if (ai.t <= 0) {
      ai.firing = false;
      ai.t = late ? 1.7 : 2.3;
      if (late) this.callGerms(e, 3); // the crust on the valve sheds more of them
    }
  }

  /** Lumber after the player behind a capsule, lobbing slime at where they stand. */
  private stepKleb(e: Enemy, ai: KlebAi, dt: number, ux: number, uy: number, slow: number) {
    const late = e.hp < e.maxHp * 0.5;
    const speed = e.speed * slow * (ai.left > 0 ? 0.3 : 1);
    e.x += ux * speed * dt;
    e.y += uy * speed * dt;
    this.collide(e, e.def.r);
    if (ai.down > 0 && (ai.down -= dt) <= 0) {
      ai.shield = ai.shieldMax;
      this.ring(e.x, e.y, 0x7f97a8, e.def.r * 1.4);
    }
    ai.t -= dt;
    if (ai.left > 0) {
      if ((ai.gap -= dt) > 0) return;
      ai.gap = 0.45;
      const first = ai.left === (late ? 4 : 3);
      ai.left--;
      const p = this.player;
      const a = rand(0, 6.28);
      const d = first ? 0 : rand(70, 150);
      const s = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      clampInside(this.layout, s, 20);
      this.lob(s.x, s.y, 1.05, 76, late ? 6 : 0);
      this.burst(e.x, e.y - e.def.r * 0.5, 0xc27e8e, 5);
    } else if (ai.t <= 0) {
      ai.left = late ? 4 : 3;
      ai.gap = 0.35;
      ai.t = late ? 3.2 : 4;
      this.ring(e.x, e.y, 0xc27e8e, e.def.r * 1.4);
    }
  }

  /** Swim fast with a wide turning circle, dropping toxin that sits where it falls. Stop now and then to burst. */
  private stepColi(e: Enemy, ai: ColiAi, dt: number, slow: number) {
    const rage = this.rage(e);
    const late = rage >= 1;
    const p = this.player;
    ai.t -= dt;
    ai.wallT -= dt;
    if (ai.more > 0 && (ai.gap -= dt) <= 0) {
      ai.more--;
      ai.gap = 0.38;
      this.toxinAt(e.x, e.y, 14, 150 + 25 * ai.more, rand(0, 1));
      this.ring(e.x, e.y, 0x6a5b98, e.def.r * 1.4);
    }
    if (ai.mode === 'rest') {
      if (ai.burst > 0 && (ai.burst -= dt) <= 0) {
        this.toxinAt(e.x, e.y, rage >= 3 ? 18 : late ? 14 : 10, 165, rand(0, 1));
        this.ring(e.x, e.y, 0x6a5b98, e.def.r * 1.4);
        ai.more = rage >= 3 ? 2 : rage >= 2 ? 1 : 0;
        ai.gap = 0.38;
      }
      if (ai.t <= 0) {
        ai.mode = 'swim';
        ai.t = rage >= 3 ? 6 : late ? 5.2 : 4.2;
        ai.drop = 0.3;
        ai.heading = Math.atan2(p.y - e.y, p.x - e.x) + rand(-0.5, 0.5);
      }
      return;
    }
    let turn = Math.atan2(p.y - e.y, p.x - e.x) - ai.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const rate = (rage >= 3 ? 1.9 : 1.5) * dt;
    ai.heading += Math.max(-rate, Math.min(rate, turn));
    const speed = (rage >= 3 ? 266 : rage >= 2 ? 245 : late ? 232 : 200) * slow;
    e.x += Math.cos(ai.heading) * speed * dt;
    e.y += Math.sin(ai.heading) * speed * dt;
    if (this.collide(e, e.def.r)) {
      let vx = Math.cos(ai.heading);
      let vy = Math.sin(ai.heading);
      const dot = vx * this.nx + vy * this.ny;
      if (dot < 0) {
        vx -= 2 * dot * this.nx;
        vy -= 2 * dot * this.ny;
        ai.heading = Math.atan2(vy, vx);
        if (rage >= 3 && ai.wallT <= 0) {
          // In her last form she throws off toxin every time she glances off a wall.
          ai.wallT = 0.7;
          this.toxinAt(e.x, e.y, 8, 150, rand(0, 1));
        }
      }
    }
    if ((ai.drop -= dt) <= 0) {
      ai.drop = rage >= 3 ? 0.21 : late ? 0.3 : 0.4;
      const life = rage >= 2 ? 6.5 : 4.5;
      this.bullets.push({ x: e.x - Math.cos(ai.heading) * e.def.r, y: e.y - Math.sin(ai.heading) * e.def.r, vx: 0, vy: 0, dead: false, life, life0: life, sprite: this.sprite(this.layer.proj, this.art.toxin) });
    }
    if (rage >= 2 && (ai.aim -= dt) <= 0) {
      // From her second form she spits a fan of toxin at you as she passes.
      ai.aim = rage >= 3 ? 1.1 : 1.7;
      const a0 = Math.atan2(p.y - e.y, p.x - e.x);
      const n = rage >= 3 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i - (n - 1) / 2) * 0.2;
        this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
      }
    }
    if (ai.t <= 0) {
      ai.mode = 'rest';
      ai.t = rage >= 3 ? 1.25 : 1.7;
      ai.burst = rage >= 3 ? 0.55 : 0.75;
      if (rage >= 2) this.callGerms(e, 4);
    }
  }

  /** Drift, vanish, land on a marked spot with a blast, then fire along straight lines. In her later forms she jumps again and again. */
  private stepMeningo(e: Enemy, ai: MeningoAi, dt: number, ux: number, uy: number, slow: number) {
    const rage = this.rage(e);
    const late = rage >= 1;
    const rays = late ? 6 : 4;
    if (ai.second > 0 && (ai.second -= dt) <= 0) this.toxinRays(e, rays, ai.n * 0.4 + Math.PI / rays);
    ai.t -= dt;
    if (ai.mode === 'rest') {
      e.x += ux * e.speed * slow * dt;
      e.y += uy * e.speed * slow * dt;
      this.collide(e, e.def.r);
      if (ai.t > 0) return;
      ai.chain = 0;
      this.meningoJump(e, ai, 0.8, rage);
    } else if (ai.mode === 'fade') {
      if (ai.t > 0) return;
      this.burst(e.x, e.y, e.def.color, 10);
      e.x = ai.tx;
      e.y = ai.ty;
      ai.mode = 'grow';
      ai.t = 0.35;
      ai.n++;
    } else if (ai.t <= 0) {
      this.toxinRays(e, rays, ai.n * 0.4);
      if (++ai.chain < (rage >= 3 ? 3 : rage >= 2 ? 2 : 1)) {
        this.meningoJump(e, ai, 0.95, rage); // straight into the next jump
        return;
      }
      ai.second = 0.5; // the in-between lines come only once she stops jumping
      ai.mode = 'rest';
      ai.t = rage >= 3 ? 1.6 : rage >= 2 ? 1.9 : late ? 1.7 : 2.4; // the more she jumps, the longer she has to stop afterwards
      if (late && ai.n % 3 === 0) this.callGerms(e, rage >= 2 ? 3 : 4);
    }
  }
  private meningoJump(e: Enemy, ai: MeningoAi, t: number, rage: number) {
    const p = this.player;
    const spot = (min: number, max: number) => {
      let s = { x: 0, y: 0 };
      for (let tries = 0; tries < 24; tries++) {
        s = randomSpot(this.layout, Math.random, e.def.r + 16);
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (d > min && d < max && Math.hypot(s.x - e.x, s.y - e.y) > 150) break;
      }
      return s;
    };
    const s = spot(170, 420);
    ai.tx = s.x;
    ai.ty = s.y;
    ai.mode = 'fade';
    ai.t = t;
    this.lob(s.x, s.y, t + 0.05, rage >= 2 ? 78 : 64, rage >= 2 ? 8 : 0);
    // In her last form two more patches are marked. She lands on one, and all three burst.
    if (rage >= 3) for (let i = 0; i < 2; i++) { const d = spot(60, 260); this.lob(d.x, d.y, t + 0.05, 64, 0); }
    this.ring(e.x, e.y, e.def.color, e.def.r * 1.5);
  }

  private toxinAt(x: number, y: number, n: number, speed: number, offset: number) {
    for (let i = 0; i < n; i++) {
      const a = offset + (i / n) * Math.PI * 2;
      this.bullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
    }
  }
  /** Straight lines of toxin: each ray is a string of beads, the front ones fastest. */
  private toxinRays(e: Enemy, rays: number, offset: number) {
    for (let i = 0; i < rays; i++) {
      const a = offset + (i / rays) * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const v = 120 + k * 42;
        this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
      }
    }
    this.ring(e.x, e.y, 0x6a5b98, e.def.r * 1.4);
  }
  /** A queen calls a few ordinary germs to her side. */
  private callGerms(e: Enemy, n: number) {
    if (this.enemies.length + this.teles.length >= 20) return;
    const a0 = rand(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const def = Math.random() < 0.3 ? ENEMIES.vibrio : ENEMIES.coccus;
      const s = { x: e.x + Math.cos(a) * 120, y: e.y + Math.sin(a) * 120 };
      clampInside(this.layout, s, 30);
      this.teles.push({ ...s, t: TELEGRAPH_T, max: TELEGRAPH_T, def, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
    }
    this.ring(e.x, e.y, RED, e.def.r * 1.6);
  }
  /** Mark a patch of ground that will burst. */
  private lob(x: number, y: number, t: number, r: number, shards: number) {
    const sprite = this.sprite(this.layer.tele, this.art.field, r / 95);
    const fill = this.sprite(this.layer.tele, this.art.glow, 0.01);
    sprite.tint = fill.tint = RED;
    sprite.position.set(x, y);
    fill.position.set(x, y);
    this.lobs.push({ x, y, t, max: t, r, shards, sprite, fill });
  }
  private stepLobs(dt: number) {
    if (!this.lobs.length) return;
    const p = this.player;
    for (const l of this.lobs) {
      if ((l.t -= dt) > 0) continue;
      this.explode(l.x, l.y, l.r, 0xb5544a);
      this.shake = Math.max(this.shake, 0.18);
      if (Math.hypot(p.x - l.x, p.y - l.y) < l.r + PLAYER_R * 0.5) this.hurt(2 + enemyBonusDamage(this.floor) + (this.finale ? 1 : 0));
      if (l.shards) this.toxinAt(l.x, l.y, l.shards, 150, rand(0, 1));
      l.sprite.destroy();
      l.fill.destroy();
    }
    this.lobs = this.lobs.filter((l) => l.t > 0);
  }
  private clearLobs() {
    for (const l of this.lobs) {
      l.sprite.destroy();
      l.fill.destroy();
    }
    this.lobs.length = 0;
  }

  /** Snake after the player with a limited turning circle, sprinting now and then. Beads follow the head's trail. */
  private stepStrep(e: Enemy, ai: StrepAi, dt: number, slow: number) {
    const p = this.player;
    const late = e.hp < e.maxHp * 0.5;
    ai.t -= dt;
    if (ai.boost > 0) ai.boost -= dt;
    else if (ai.warn > 0) {
      if ((ai.warn -= dt) <= 0) ai.boost = 0.9;
    } else if (ai.t <= 0) {
      ai.warn = 0.55;
      ai.t = late ? 3.2 : 4.6;
    }
    const speed = e.speed * (1 + 0.1 * ai.shed) * (ai.boost > 0 ? 1.9 : ai.warn > 0 ? 0.3 : 1) * slow;
    const turn = (late ? 2.5 : 1.9) * (ai.boost > 0 ? 0.45 : 1);
    ai.heading += cap(wrap(Math.atan2(p.y - e.y, p.x - e.x) - ai.heading), turn * dt);
    e.x += Math.cos(ai.heading) * speed * dt;
    e.y += Math.sin(ai.heading) * speed * dt;
    if (this.collide(e, e.def.r)) {
      // Glance off whatever it hit instead of grinding along it.
      ai.heading += cap(wrap(Math.atan2(this.ny, this.nx) - ai.heading), 5 * dt);
    }
    const last = ai.trail[0];
    if (!last || Math.hypot(e.x - last.x, e.y - last.y) >= TRAIL_STEP) {
      ai.trail.unshift({ x: e.x, y: e.y });
      ai.trail.length = Math.min(ai.trail.length, (ai.parts.length + 1) * BEAD_GAP + 2);
    }
    for (let i = 0; i < ai.parts.length; i++) {
      const at = ai.trail[Math.min(ai.trail.length - 1, (i + 1) * BEAD_GAP)] ?? e;
      ai.parts[i]!.x = at.x;
      ai.parts[i]!.y = at.y;
    }
  }

  /** As the chain weakens its tail breaks off into loose cocci, and what is left gets faster. */
  private strepShed(e: Enemy, ai: StrepAi) {
    while (ai.shed < 3 && e.hp < e.maxHp * (1 - 0.25 * (ai.shed + 1))) {
      ai.shed++;
      for (let i = 0; i < 2 && ai.parts.length > 2; i++) {
        const b = ai.parts.pop()!;
        b.dead = true;
        this.spawnEnemy(ENEMIES.coccus, b.x, b.y, undefined, 1);
        this.ring(b.x, b.y, RED, b.def.r);
      }
    }
  }

  /** Bounce round the room like a billiard ball, firing rings of toxin. The capsule soaks damage until stripped. */
  private stepPneumo(e: Enemy, ai: PneumoAi, dt: number, slow: number) {
    const late = e.hp < e.maxHp * 0.5;
    const speed = (late ? 195 : e.speed) * slow * (ai.swell > 0 ? 0.4 : 1);
    const v = Math.hypot(ai.vx, ai.vy) || 1;
    ai.vx /= v;
    ai.vy /= v;
    e.x += ai.vx * speed * dt;
    e.y += ai.vy * speed * dt;
    if (this.collide(e, e.def.r)) {
      const dot = ai.vx * this.nx + ai.vy * this.ny;
      if (dot < 0) {
        ai.vx -= 2 * dot * this.nx;
        ai.vy -= 2 * dot * this.ny;
        const turn = rand(-0.3, 0.3); // never settle into the same loop
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        [ai.vx, ai.vy] = [ai.vx * c - ai.vy * s, ai.vx * s + ai.vy * c];
      }
    }
    ai.spin += dt * 0.7;
    if (ai.down > 0 && (ai.down -= dt) <= 0) ai.shield = ai.shieldMax;

    ai.t -= dt;
    if (ai.swell > 0) {
      if ((ai.swell -= dt) <= 0) {
        this.toxinRing(e, 10, 185, ai.volley++ * 0.31);
        if (late) ai.second = 0.3;
      }
    } else if (ai.t <= 0) {
      ai.swell = 0.5;
      ai.t = late ? 2 : 2.8;
    }
    if (ai.second > 0 && (ai.second -= dt) <= 0) this.toxinRing(e, 10, 150, ai.volley * 0.31 + 0.31);
  }

  private toxinRing(e: Enemy, n: number, speed: number, offset: number) {
    for (let i = 0; i < n; i++) {
      const a = offset + (i / n) * Math.PI * 2;
      this.bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
    }
    this.ring(e.x, e.y, 0x6a5b98, e.def.r * 1.3);
  }

  /** Chase, call in a ring of germs, chase, wind up and charge. Below half health it charges twice and sprays toxin. */
  private stepStaph(e: Enemy, ai: StaphAi, dt: number, ux: number, uy: number, slow: number) {
    const late = e.hp < e.maxHp * 0.5;
    ai.t -= dt;
    if (ai.mode === 'chase') {
      e.x += ux * e.speed * slow * dt;
      e.y += uy * e.speed * slow * dt;
      this.collide(e, e.def.r);
      if (ai.t > 0) return;
      ai.n++;
      if (ai.n % 2) {
        const n = this.enemies.length < 22 ? STAPH_SUMMONS : 0;
        const a0 = rand(0, 6.28);
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * Math.PI * 2;
          const def = Math.random() < 0.25 ? ENEMIES.bacillus : ENEMIES.coccus;
          const s = { x: e.x + Math.cos(a) * 130, y: e.y + Math.sin(a) * 130 };
          clampInside(this.layout, s, 30);
          this.teles.push({ ...s, t: TELEGRAPH_T, max: TELEGRAPH_T, def, sprite: this.sprite(this.layer.tele, this.art.cross, def.r / 12) });
        }
        this.ring(e.x, e.y, RED, e.def.r * 1.6);
        ai.t = 2.6;
      } else this.staphAim(e, ai, ux, uy, late ? 0.65 : 0.8);
    } else if (ai.mode === 'windup') {
      if (ai.t <= 0) {
        ai.mode = 'dash';
        ai.t = 0.6;
      }
    } else {
      e.x += ai.dx * DASH_SPEED * dt;
      e.y += ai.dy * DASH_SPEED * dt;
      const wall = this.collide(e, e.def.r);
      if (wall) {
        this.shake = 0.25;
        this.burst(e.x - this.nx * e.def.r, e.y - this.ny * e.def.r, INK, 8);
      }
      if (!wall && ai.t > 0) return;
      if (late) this.toxinRing(e, 8, 170, rand(0, 1));
      if (late && !ai.again) {
        ai.again = true;
        this.staphAim(e, ai, ux, uy, 0.5);
      } else {
        ai.again = false;
        ai.mode = 'chase';
        ai.t = 2.2;
      }
    }
  }

  private staphAim(e: Enemy, ai: StaphAi, ux: number, uy: number, time: number) {
    ai.mode = 'windup';
    ai.t = time;
    ai.dx = ux;
    ai.dy = uy;
    // Mark the charge lane so it can be dodged.
    for (let i = 1; i <= 6; i++) {
      const x = e.x + ux * i * 90;
      const y = e.y + uy * i * 90;
      if (!isInside(this.layout, x, y, 20)) break;
      this.particle(this.layer.tele, this.art.cross, 0xffffff, { x, y, vx: 0, vy: 0, life: time, max: time, s0: 1.3, s1: 1.3, a0: 0.9, hold: 0.75 });
    }
  }

  // ----------------------------------------------------------------- germs

  private stepEnemies(dt: number) {
    const p = this.player;
    const list = this.enemies;
    const popCap = roomPopCap(this.floor);
    const born: Enemy[] = [];
    const buds: Enemy[] = [];
    const shed: Enemy[] = [];
    const splits = divisions(this.stage);
    const tempo = bossTempo(this.stage);
    const organs = this.layout.obstacles.length > 0;
    if (organs && (this.flowT -= dt) <= 0) {
      this.flowT = 0.2;
      this.flood(p.x, p.y, this.flow);
    }

    for (const e of list) {
      if (e.doom >= 0 && !e.dead && (e.doom -= dt) <= 0) {
        e.dead = true;
        this.kills++;
        this.combo++;
        this.comboT = 2.4;
        this.burst(e.x, e.y, e.def.color, 8);
        this.ring(e.x, e.y, e.def.color, e.def.r * 1.8);
        this.splat(e.x, e.y, e.def.color, e.def.r);
        if (Math.random() < 0.2) this.dropPickup('antigen', e.x, e.y);
        sound.play('kill', 1, 1 + Math.min(this.combo, 30) * 0.022);
        continue;
      }
      e.tagged -= dt;
      e.flash -= dt;
      e.age += dt;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      if (!e.owner) {
        const ground = this.terrain(e.x, e.y, true);
        const slow = (this.nets.length ? this.netSlow(e) : 1) * (e.tagged > 0 ? TAG_SLOW : 1) * (e.ai ? Math.max(ground.slow, 0.75) : ground.slow) * (this.mods.aura && !e.ai && Math.hypot(e.x - p.x, e.y - p.y) < 190 ? 1 - 0.18 * this.mods.aura : 1);
        if (e.ai) {
          this.stepBoss(e, e.ai, dt * tempo, dx / d, dy / d, slow);
        } else {
          // Straight at you if the way is clear, otherwise round the organ.
          const ward = e.siege ? this.defend : null;
          const way = !ward && organs && !this.clearPath(e.x, e.y, p.x, p.y, e.def.r) ? this.downhill(e.x, e.y, this.flow) : null;
          let mx = way ? way.x : dx / d;
          let my = way ? way.y : dy / d;
          if (ward) {
            // Head for the tissue and, once on it, stay and feed.
            const wx = ward.x - e.x;
            const wy = ward.y - e.y;
            const wd = Math.hypot(wx, wy) || 1;
            if (wd < WARD_R + e.def.r * 0.4) {
              mx = my = 0;
              ward.hp -= WARD_CHEW * dt;
              ward.hurtT = 0.2;
            } else {
              mx = wx / wd;
              my = wy / wd;
            }
          }
          if (e.def.id === 'vibrio') {
            // Swarmers weave from side to side as they come, each on its own beat.
            const a = Math.sin(this.clock * 6 + e.phase) * 0.7;
            [mx, my] = [mx * Math.cos(a) - my * Math.sin(a), mx * Math.sin(a) + my * Math.cos(a)];
          }
          if (e.act === 7) {
            // A cyst or spore: it sits, and unless it is broken in time the germ comes back out of it.
            mx = my = 0;
            if ((e.actT -= dt) <= 0) {
              const parent = e.def.id === 'cyst' ? ENEMIES.amoeba : ENEMIES.clost;
              const { x, y } = e;
              this.later.push({
                t: 0.02,
                fn: () => {
                  const k = this.spawnEnemy(parent, x, y, undefined, 1); // second time round it leaves nothing behind
                  k.hp = k.maxHp * 0.6;
                  k.worth = 0.5;
                },
              });
              e.dead = true;
              this.ring(e.x, e.y, parent.color, parent.r * 2.4);
              this.burst(e.x, e.y, e.def.color, 8);
              sound.play('clone', 0.5, 0.7);
              continue;
            }
          } else if (e.def.id === 'mold') {
            // Rooted. Swells, then puffs a ring of spores that hang in the air for a few seconds.
            mx = my = 0;
            e.actT -= dt;
            if (e.act === 1) {
              if (e.actT <= 0) {
                e.act = 0;
                e.actT = rand(3, 3.8);
                const n = e.elite ? 10 : 6;
                const a0 = rand(0, 6.28);
                for (let i = 0; i < n; i++) {
                  const a = a0 + (i / n) * Math.PI * 2;
                  const sprite = this.sprite(this.layer.proj, this.art.toxin, 0.85);
                  sprite.tint = 0xb9d08a;
                  this.bullets.push({ x: e.x + Math.cos(a) * e.def.r, y: e.y + Math.sin(a) * e.def.r, vx: Math.cos(a) * 64, vy: Math.sin(a) * 64, dead: false, life: 4, life0: 4, sprite });
                }
                this.ring(e.x, e.y, 0x8f9a4f, e.def.r * 1.8);
              }
            } else if (e.actT <= 0 && e.age > 1) {
              e.act = 1;
              e.actT = 0.6;
            }
          } else if (e.def.id === 'diph' && !ward) {
            // Walks into range, plants itself, and lobs slow toxin until you come and deal with it.
            e.actT -= dt;
            const sight = d < 420 && this.clearPath(e.x, e.y, p.x, p.y, 4);
            if (e.act === 0) {
              if (d < 250 && sight && e.age > 0.8) {
                e.act = 4;
                e.actT = 0.8;
                e.ax = 0;
              }
            } else {
              mx = my = 0;
              e.ax = sight ? 0 : e.ax + dt;
              if (e.ax > 1.3) e.act = 0; // lost you: pull up and walk again
              else if (e.act === 4 && e.actT <= 0 && sight) {
                e.act = 1;
                e.actT = 0.45;
              } else if (e.act === 1 && e.actT <= 0) {
                e.act = 4;
                e.actT = rand(2.1, 2.8);
                const n = e.elite ? 3 : 1;
                for (let i = 0; i < n; i++) {
                  const a = Math.atan2(dy, dx) + (i - (n - 1) / 2) * 0.3;
                  this.bullets.push({ x: e.x + Math.cos(a) * e.def.r, y: e.y + Math.sin(a) * e.def.r, vx: Math.cos(a) * 145, vy: Math.sin(a) * 145, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
                }
              }
            }
          } else if (e.def.id === 'malaria' && !ward) {
            // Drifts up to you, swells, and bursts into a rush of merozoites.
            if (e.act === 1) {
              mx = my = 0;
              if ((e.actT -= dt) <= 0) {
                this.merozoites(e.x, e.y, 5);
                e.act = 9;
                e.dead = true;
                this.burst(e.x, e.y, e.def.color, 10);
                this.ring(e.x, e.y, 0x5a3f86, e.def.r * 2.4);
                this.splat(e.x, e.y, e.def.color, e.def.r);
                sound.play('kill', 0.8, 0.7);
                continue;
              }
            } else if (d < 100 && e.age > 0.8) {
              e.act = 1;
              e.actT = 0.65;
            }
          } else if (e.def.id === 'salmo' && !ward) {
            // Circles at a middle distance, dropping toxin that sits where it falls.
            if (!way && d < 300) {
              const side = e.phase > 3.14 ? 1 : -1;
              const pull = d < 140 ? -0.6 : d > 220 ? 0.5 : 0;
              const tx = (-dy / d) * side + (dx / d) * pull;
              const ty = (dx / d) * side + (dy / d) * pull;
              const tl = Math.hypot(tx, ty) || 1;
              [mx, my] = [tx / tl, ty / tl];
            }
            if ((e.actT -= dt) <= 0 && d < 360 && e.age > 1) {
              e.actT = 0.95;
              this.bullets.push({ x: e.x, y: e.y, vx: 0, vy: 0, dead: false, life: 3.4, life0: 3.4, sprite: this.sprite(this.layer.proj, this.art.toxin) });
            }
          } else if (e.def.id === 'amoeba' && !ward) {
            // Drags you toward it. The pull is gentle from one and a real problem from three.
            e.act = 0;
            if (d < 215 && e.age > 0.8 && this.clearPath(e.x, e.y, p.x, p.y, 4)) {
              e.act = 3;
              const pull = (e.elite ? 95 : 64) * dt;
              p.x -= (dx / d) * pull;
              p.y -= (dy / d) * pull;
              this.collide(p, PLAYER_R);
              if ((e.actT -= dt) <= 0) {
                e.actT = 0.12;
                const a = Math.atan2(-dy, -dx) + rand(-0.5, 0.5);
                this.particle(this.layer.fx, this.art.dot, 0x5f7a72, { x: p.x + rand(-10, 10), y: p.y + rand(-10, 10), vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, life: 0.4, max: 0.4, s0: 0.7, s1: 0.2, a0: 0.7, hold: 0.3 });
              }
            }
          } else if (e.def.id === 'pseudo' && !ward) {
            // Keeps its distance: backs off if you close in, circles at range, and stops to spit.
            if (!way) {
              if (d < 200) [mx, my] = [-dx / d, -dy / d];
              else if (d < 320) {
                const side = e.phase > 3.14 ? 1 : -1;
                [mx, my] = [(-dy / d) * side * 0.6, (dx / d) * side * 0.6];
              }
            }
            e.actT -= dt;
            if (e.act === 1) {
              mx = my = 0;
              if (e.actT <= 0) {
                e.act = 0;
                e.actT = rand(2.3, 3.1);
                const n = e.elite ? 3 : 1;
                for (let i = 0; i < n; i++) {
                  const a = Math.atan2(dy, dx) + (i - (n - 1) / 2) * 0.22;
                  this.bullets.push({ x: e.x + Math.cos(a) * e.def.r, y: e.y + Math.sin(a) * e.def.r, vx: Math.cos(a) * 215, vy: Math.sin(a) * 215, dead: false, sprite: this.sprite(this.layer.proj, this.art.toxin) });
                }
              }
            } else if (e.actT <= 0 && d < 470 && e.age > 0.8 && this.clearPath(e.x, e.y, p.x, p.y, 4)) {
              e.act = 1;
              e.actT = 0.5;
            }
          } else if (e.def.id === 'listeria' && !ward) {
            // Creeps, then locks on to where you are, trembles, and rockets along that line.
            e.actT -= dt;
            if (e.act === 0) {
              if (e.actT <= 0 && d < 400 && e.age > 0.8 && this.clearPath(e.x, e.y, p.x, p.y, e.def.r)) {
                e.act = 1;
                e.actT = 0.55;
                e.ax = dx / d;
                e.ay = dy / d;
              }
            } else if (e.act === 1) {
              mx = my = 0;
              if (e.actT <= 0) {
                e.act = 2;
                e.actT = 0.6;
              }
            } else {
              mx = my = 0;
              e.x += e.ax * 430 * slow * dt;
              e.y += e.ay * 430 * slow * dt;
              if (Math.random() < 0.6) this.burst(e.x - e.ax * e.def.r, e.y - e.ay * e.def.r, 0xc9973a, 1);
              if (this.collide(e, e.def.r) || e.actT <= 0) {
                e.act = 0;
                e.actT = rand(2.2, 3.4);
              }
            }
          }
          // Cilia and currents never push harder than 70% of a germ's own speed, so
          // even the slowest can creep through instead of being pinned out of reach.
          const push = Math.hypot(ground.px, ground.py);
          const ease = push > e.speed * 0.7 ? (e.speed * 0.7) / push : 1;
          e.x += (mx * e.speed * slow + ground.px * ease) * dt;
          e.y += (my * e.speed * slow + ground.py * ease) * dt;
          this.collide(e, e.def.r);
          e.heading = Math.atan2(my, mx);
        }
        if (e.def.id !== 'vibrio') e.heading = e.act && e.def.id === 'listeria' ? Math.atan2(e.ay, e.ax) : Math.atan2(dy, dx);
        if (Math.abs(dx) > 6) e.face = dx > 0 ? 1 : -1;

        // Bacteria that are left alive split in two (a limited number of times, so a room can always be cleared).
        if (e.def.divides && e.gen < splits && (e.divideT -= dt) <= 0) {
          e.gen++;
          e.divideT = rand(5, 8);
          if (list.length + born.length < popCap) born.push(e);
        }
        // Yeast buds off a daughter every few seconds; each bud grows into a yeast of its own.
        if (e.def.id === 'yeast' && e.budsLeft > 0 && (e.budT -= dt) <= 0) {
          e.budT = YEAST_BUD_EVERY;
          if (list.length + born.length + buds.length < popCap) {
            e.budsLeft--;
            buds.push(e);
          }
        } else if (e.def.id === 'bud' && (e.budT -= dt) <= 0) {
          e.def = ENEMIES.yeast;
          e.budsLeft = YEAST_BUDS[Math.min(e.gen, YEAST_BUDS.length - 1)] ?? 0;
          e.hp = e.maxHp = ENEMIES.yeast.hp * enemyHpScale(this.floor, this.stage);
          e.speed = ENEMIES.yeast.speed * enemySpeedScale(this.floor, this.stage);
          e.budT = YEAST_BUD_EVERY;
          e.age = 0;
          e.shadow.scale.set(e.def.r / 14);
        }
        // Resistant strains: the toxigenic one throws rings of toxin, the prolific one sheds daughters.
        if (e.trait === 'toxic' && (e.traitT -= dt) <= 0) {
          e.traitT = 3.4;
          this.toxinRing(e, 8 + 2 * Math.min(this.floor, 3), 150, rand(0, 6.28));
          this.ring(e.x, e.y, ELITE_TRAITS.toxic.color, e.def.r * 1.5);
        } else if (e.trait === 'prolific' && (e.traitT -= dt) <= 0) {
          e.traitT = 2.6;
          if (list.length + born.length + shed.length < popCap) shed.push(e);
        }
        // A damaged capsule grows back if it is left alone.
        if (e.shieldMax > 0 && e.shield < e.shieldMax && (e.shieldT -= dt) <= 0) e.shield = e.shieldMax;
      }

      if (Math.hypot(p.x - e.x, p.y - e.y) < e.def.r + PLAYER_R) {
        const dashing = e.ai?.kind === 'staph' && e.ai.mode === 'dash';
        this.hurt(e.def.damage + enemyBonusDamage(this.floor) + (dashing ? 1 : 0));
      }
    }
    for (const e of born) {
      this.spawnEnemy(e.def, e.x + rand(-8, 8), e.y + rand(-8, 8), e.hp, e.gen);
      this.ring(e.x, e.y, RED, e.def.r);
    }
    for (const e of shed) {
      this.spawnEnemy(ENEMIES.coccus, e.x + rand(-20, 20), e.y + rand(-20, 20), undefined, 99);
      this.ring(e.x, e.y, ELITE_TRAITS.prolific.color, e.def.r);
    }
    for (const e of buds) {
      this.spawnEnemy(ENEMIES.bud, e.x + 14, e.y - 12, undefined, e.gen + 1);
      this.ring(e.x + 14, e.y - 12, 0x8f9a4f, 10);
    }

    // Soft separation so the horde spreads instead of stacking on one point.
    // O(n^2), fine for a room's worth of germs. Bosses and their parts are not shoved.
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      const aFixed = !!(a.ai || a.owner);
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]!;
        const bFixed = !!(b.ai || b.owner);
        if (aFixed && bFixed) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.def.r + b.def.r;
        if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01;
        const push = ((min - d) / d) * 0.25;
        const ka = aFixed ? 0 : bFixed ? 2 : 1;
        const kb = bFixed ? 0 : aFixed ? 2 : 1;
        a.x -= dx * push * ka;
        a.y -= dy * push * ka;
        b.x += dx * push * kb;
        b.y += dy * push * kb;
      }
    }
  }

  private nearest(x: number, y: number, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const reach = range + e.def.r;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < reach * reach && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private stepSquad(dt: number) {
    const p = this.player;
    const s = this.stats;
    this.orbit += dt * 0.8;
    const n = this.squad.length;
    const mods = this.mods;
    // Helper T cells speed up everyone else.
    let haste = s.attackSpeed;
    for (const m of this.squad) if (m.def.aura) haste += m.def.aura * (1 + 0.5 * (m.tier - 1)) * (m.evolved ? 2 : 1);
    if (this.storm > 0) {
      this.storm -= dt;
      haste *= 1.6;
    }
    this.stepNets(dt);
    // Complement bursts queued by the last step's kills.
    if (this.blasts.length) {
      const src = this.squad[0];
      for (const b of this.blasts.splice(0)) {
        this.explode(b.x, b.y, 46, RED);
        if (!src) continue;
        for (const e of [...this.enemies]) if (!e.dead && Math.hypot(e.x - b.x, e.y - b.y) < 84 + e.def.r) this.hit(e, b.dmg, src, true);
      }
    }

    for (let i = 0; i < n; i++) {
      const m = this.squad[i]!;
      const a = this.orbit + (i / n) * Math.PI * 2;
      const hx = p.x + Math.cos(a) * ORBIT_R;
      const hy = p.y + Math.sin(a) * ORBIT_R * 0.85;
      m.cd -= dt;
      m.lunge = Math.max(0, m.lunge - dt);
      m.kick = Math.max(0, m.kick - dt);

      if (m.evolved && m.def.kind === 'support' && this.enemies.length && (m.special -= dt) <= 0) {
        // Effector T cell: a cytokine surge, and the whole squad goes into overdrive.
        m.special = 9;
        this.storm = 2.5;
        m.kick = 0.14;
        this.ring(p.x, p.y, 0x6fae9a, 56);
        this.ring(p.x, p.y, 0xc9973a, 96);
        this.ring(p.x, p.y, 0x6fae9a, 140);
        this.surge = 1;
        this.fx.surge.tint = 0x6fae9a;
        sound.play('clone', 0.5, 1.6);
      }
      if (m.cd <= 0 && m.def.kind !== 'support') {
        const t = this.nearest(hx, hy, m.def.range);
        if (t) {
          const evo = m.evolved ? m.def.id : '';
          m.count++;
          m.cd = (m.def.cooldown / haste) * (evo === 'bcell' ? 0.42 : evo === 'eosinophil' ? 0.85 : 1);
          m.kick = 0.14;
          m.face = t.x >= hx ? 1 : -1;
          const dmg = m.def.damage * tierDamage(m.tier) * s.damage * (evo === 'macrophage' ? 1.4 : evo === 'nk' ? 1.35 : 1);
          const d = Math.hypot(t.x - hx, t.y - hy) || 1;
          if (m.def.kind === 'ranged') {
            // A volley: the cell's own shot count plus any from mutations, fanned out. Extra shots are weaker.
            const shots = (m.def.pellets ?? 1) + mods.pellets + (evo === 'eosinophil' ? 2 : 0);
            const each = dmg * (mods.pellets ? 0.8 : 1) * (evo === 'bcell' ? 0.8 : 1);
            const net = evo === 'neutrophil' && m.count % 3 === 0;
            const ringShots = evo === 'eosinophil' && m.count % 2 === 0 ? 10 : 0; // every second spray also goes out all round
            const aim = Math.atan2(t.y - hy, t.x - hx);
            const fan = m.def.spread ?? 0.16;
            sound.play('shoot', 1, m.def.tags ? 1.35 : m.def.execute ? 0.7 : 1);
            for (let k = 0; k < shots + ringShots; k++) {
              const a = k < shots ? aim + (k - (shots - 1) / 2) * fan : aim + ((k - shots + 0.5) / ringShots) * Math.PI * 2;
              const sprite = this.sprite(this.layer.proj, m.def.tags ? this.art.antibody : this.art.pellet, (m.def.execute ? 1.5 : 1) + 0.15 * (m.tier - 1));
              sprite.rotation = a;
              const heavy = 1 + Math.min(0.6, (s.damage - 1) * 0.45) + (m.def.tags ? 0.18 * mods.mark : 0);
              sprite.scale.set(sprite.scale.x * heavy * (1 + 0.3 * mods.pierce), sprite.scale.y * heavy);
              if (m.def.execute) sprite.tint = evo ? 0x8f2f33 : 0x4e5f3a;
              else if (m.def.pellets) sprite.tint = 0xc45a4a;
              const isNet = net && k === Math.floor(shots / 2);
              if (isNet) {
                sprite.tint = 0xc9973a;
                sprite.scale.set(sprite.scale.x * 1.7, sprite.scale.y * 1.7);
              }
              this.projs.push({
                x: hx,
                y: hy,
                vx: Math.cos(a) * m.def.projSpeed,
                vy: Math.sin(a) * m.def.projSpeed,
                dmg: each,
                pierce: mods.pierce + (evo === 'bcell' ? 2 : 0),
                net: isNet,
                seen: [],
                trail: 0,
                life: (m.def.range + t.def.r + 80) / m.def.projSpeed,
                src: m,
                dead: false,
                sprite,
              });
            }
          } else {
            // Melee: dart out to the target's edge, hit everything in a small bite radius, dart back.
            const reach = Math.max(0, d - t.def.r * 0.6);
            m.lunge = LUNGE_T;
            sound.play('bite');
            m.tx = hx + ((t.x - hx) / d) * reach;
            m.ty = hy + ((t.y - hy) / d) * reach;
            const struck = new Set<Enemy>(); // a chain boss is hit once per bite, not once per bead
            for (const e of this.enemies) {
              const target = e.owner ?? e;
              if (e.dead || struck.has(target) || Math.hypot(e.x - m.tx, e.y - m.ty) >= 30 * (1 + 0.5 * mods.bite) * (evo ? 1.4 : 1) + e.def.r) continue;
              struck.add(target);
              this.hit(e, dmg * (1 + 0.25 * mods.bite), m);
            }
            if (evo) {
              // Giant cell: the bite lands like a blow, and everything round it feels it.
              const shocked = new Set<Enemy>();
              this.ring(m.tx, m.ty, 0xcfa256, 70);
              this.ring(m.tx, m.ty, INK, 104);
              this.burst(m.tx, m.ty, 0xcfa256, 6);
              this.shake = Math.max(this.shake, 0.08);
              for (const e of [...this.enemies]) {
                const target = e.owner ?? e;
                const dd = Math.hypot(e.x - m.tx, e.y - m.ty);
                if (e.dead || shocked.has(target) || dd >= 112 + e.def.r) continue;
                shocked.add(target);
                if (!e.ai && !e.owner) {
                  e.x += ((e.x - m.tx) / (dd || 1)) * 12 * (e.elite ? 0.3 : 1);
                  e.y += ((e.y - m.ty) / (dd || 1)) * 12 * (e.elite ? 0.3 : 1);
                  clampInside(this.layout, e, e.def.r);
                }
                this.hit(e, dmg * 0.55, m, true);
              }
            }
          }
        }
      }

      const k = m.lunge > 0 ? Math.sin((m.lunge / LUNGE_T) * Math.PI) : 0;
      m.x = hx + (m.tx - hx) * k;
      m.y = hy + (m.ty - hy) * k;
    }
  }

  /** Not dead yet: what is left of a germ becomes its second form. */
  private secondForm(from: Enemy, def: EnemyDef) {
    const { x, y } = from;
    this.later.push({
      t: 0.05,
      fn: () => {
        const k = this.spawnEnemy(def, x, y);
        k.worth = 0.5;
        k.act = def.id === 'hypha' ? 0 : 7;
        k.actT = def.id === 'hypha' ? 0 : HUSK_TIME[def.id as 'cyst' | 'spore'];
        this.ring(x, y, def.color, def.r * 2.2);
        this.burst(x, y, def.color, 6);
      },
    });
  }

  /** The parasites that pour out of a burst red cell. */
  private merozoites(x: number, y: number, n: number) {
    this.later.push({
      t: 0.02,
      fn: () => {
        for (let i = 0; i < n; i++) {
          const a = rand(0, 6.28);
          const k = this.spawnEnemy(ENEMIES.mero, x + Math.cos(a) * 12, y + Math.sin(a) * 12);
          k.worth = 0.5;
          clampInside(this.layout, k, k.def.r);
        }
      },
    });
  }

  /** A neutrophil's net: germs inside are slowed, and burned twice a second. */
  private castNet(x: number, y: number, dmg: number, src: Member) {
    const r = 82;
    const sprite = this.sprite(this.layer.tele, this.art.net, 0.2);
    sprite.tint = 0xc9973a;
    sprite.position.set(x, y);
    sprite.rotation = rand(0, 6.28);
    this.nets.push({ x, y, r, t: 2.8, tick: 0, dmg, src, sprite });
    this.ring(x, y, 0xc9973a, r);
    if (this.nets.length > 8) this.nets.shift()!.sprite.destroy();
  }
  private stepNets(dt: number) {
    if (!this.nets.length) return;
    for (const n of this.nets) {
      n.t -= dt;
      if ((n.tick -= dt) > 0) continue;
      n.tick = 0.45;
      for (const e of [...this.enemies]) if (!e.dead && Math.hypot(e.x - n.x, e.y - n.y) < n.r + e.def.r) this.hit(e, n.dmg * 0.45, n.src, true);
    }
    for (const n of this.nets) if (n.t <= 0) n.sprite.destroy();
    this.nets = this.nets.filter((n) => n.t > 0);
  }
  private netSlow(e: Enemy) {
    for (const n of this.nets) if (Math.hypot(e.x - n.x, e.y - n.y) < n.r + e.def.r) return e.ai ? 0.8 : 0.45;
    return 1;
  }
  private clearNets() {
    for (const n of this.nets) n.sprite.destroy();
    this.nets.length = 0;
  }

  private stepProjectiles(dt: number) {
    const l = this.layout;
    for (const b of this.projs) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if ((b.life -= dt) <= 0 || !isInside(l, b.x, b.y, -8)) {
        b.dead = true;
        continue;
      }
      if (insideObstacle(l, b.x, b.y)) {
        b.dead = true; // anatomy is cover, for both sides
        this.burst(b.x, b.y, INK, 2);
        continue;
      }
      // A faint ink trail, so shots read as streaks.
      if ((b.trail -= dt) <= 0) {
        b.trail = 0.03;
        this.particle(this.layer.fx, this.art.dot, INK, { x: b.x, y: b.y, vx: 0, vy: 0, life: 0.14, max: 0.14, s0: 0.5, s1: 0.1, a0: 0.3, hold: 0 });
      }
      for (const e of this.enemies) {
        if (e.dead) continue;
        const target = e.owner ?? e;
        if (b.seen.includes(target)) continue;
        const r = e.def.r + 5;
        if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 < r * r) {
          this.hit(e, b.dmg, b.src);
          if (b.net) {
            this.castNet(b.x, b.y, b.dmg, b.src);
            b.dead = true;
            break;
          }
          if (b.pierce-- > 0) {
            b.seen.push(target);
            continue;
          }
          b.dead = true;
          break;
        }
      }
    }
  }

  private stepBullets(dt: number) {
    const p = this.player;
    const l = this.layout;
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life !== undefined && (b.life -= dt) <= 0) {
        b.dead = true;
        this.burst(b.x, b.y, 0x6a5b98, 2);
      } else if (!isInside(l, b.x, b.y, 2) || insideObstacle(l, b.x, b.y)) {
        b.dead = true;
        this.burst(b.x, b.y, 0x6a5b98, 2);
      } else if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 < (PLAYER_R + 4) ** 2) {
        b.dead = true;
        this.hurt(1 + enemyBonusDamage(this.floor));
      }
    }
  }

  private hit(e: Enemy, dmg: number, src: Member, blast = false) {
    this.stallT = 0;
    sound.play('hit');
    const target = e.owner ?? e;
    if (target.dead) return;
    if (target.ai && this.moltT > 0) {
      this.ring(e.x, e.y, 0xffffff, e.def.r * 0.8);
      return;
    }
    const mods = this.mods;
    const marked = target.tagged > 0;
    if (marked) dmg *= TAG_BONUS + 0.2 * mods.mark;
    if (target.ai && meta.immunity.includes(target.def.id)) dmg *= IMMUNITY_BONUS; // you have met this queen before
    if (src.def.tags && !blast) e.tagged = target.tagged = TAG_TIME * (1 + 0.35 * mods.mark);
    let crit = !blast && mods.crit > 0 && Math.random() < 0.15 * mods.crit;
    if (crit) dmg *= 2;
    e.flash = 0.1;

    // Klebsiella: the same capsule trick as the pneumococcus, on an ordinary germ.
    // The capsule takes the hit. Whatever is left over once it breaks goes on into the germ, and antibodies
    // (a marked germ) go straight through it.
    if (target.shield > 0 && !marked) {
      const soaked = Math.min(target.shield, dmg);
      target.shield -= soaked;
      dmg -= soaked;
      target.shieldT = KLEB_REGEN_DELAY;
      this.ring(e.x, e.y, 0x7f97a8, e.def.r);
      this.float(e.x + rand(-6, 6), e.y - e.def.r - 4, Math.max(1, Math.round(soaked)), 'soak');
      if (target.shield <= 0) {
        target.shield = 0;
        this.burst(e.x, e.y, 0x7f97a8, 8);
        if (target.elite) this.toast('Capsule stripped. Strike now.');
      }
      if (dmg < 0.5) return;
    }
    if (target.shieldMax > 0) target.shieldT = KLEB_REGEN_DELAY;

    // Pneumococcus: the capsule soaks everything unless antibodies have marked it.
    const ai = target.ai;
    if ((ai?.kind === 'pneumo' || ai?.kind === 'klebq') && ai.shield > 0 && !marked) {
      const soaked = Math.min(ai.shield, dmg);
      ai.shield -= soaked;
      dmg -= soaked;
      this.float(e.x + rand(-10, 10), e.y - e.def.r - 4, Math.max(1, Math.round(soaked)), 'soak');
      this.ring(e.x, e.y, 0x7f97a8, e.def.r * 0.9);
      if (ai.shield <= 0) {
        ai.shield = 0;
        ai.down = ai.kind === 'klebq' ? KLEBQ_SHIELD_DOWN : PNEUMO_SHIELD_DOWN;
        this.toast('Capsule stripped. Strike now.');
        this.burst(e.x, e.y, 0x7f97a8, 14);
        this.shake = 0.2;
      }
      if (dmg < 0.5) return;
    }

    // Natural killers finish off anything ordinary that is already weak.
    if (src.def.execute && !blast && !target.ai && !target.elite && target.hp - dmg > 0 && target.hp - dmg <= target.maxHp * (src.evolved ? 0.45 : src.def.execute)) {
      dmg = target.hp;
      crit = true;
    }
    target.hp -= dmg;
    target.flash = 0.1;
    this.float(e.x + rand(-6, 6), e.y - e.def.r - 4, Math.max(1, Math.round(dmg)) + (crit ? '!' : ''), crit ? 'crit' : marked ? 'marked' : 'hit');
    if (crit) {
      this.ring(e.x, e.y, RED, e.def.r * 1.3);
      this.punch = Math.max(this.punch, 0.35);
    }
    if (ai?.kind === 'strep') this.strepShed(target, ai);
    if (target.hp > 0) return;

    target.dead = true;
    this.kills++;
    this.combo++;
    this.comboT = 2;
    // A killer cell's kills go off like a charge.
    if (src.evolved && src.def.id === 'nk' && !blast) this.blasts.push({ x: target.x, y: target.y, dmg: src.def.damage * tierDamage(src.tier) * this.stats.damage * 0.6 });
    if (target.def.id === 'yeast') this.secondForm(target, ENEMIES.hypha);
    if (target.def.id === 'amoeba' && target.gen === 0) this.secondForm(target, ENEMIES.cyst);
    if (target.def.id === 'clost' && target.gen === 0) this.secondForm(target, ENEMIES.spore);
    if (target.def.id === 'malaria') this.merozoites(target.x, target.y, 3); // shot open at a distance, fewer get out
    if (target.def.id === 'chain') {
      // The chain breaks, and its links scatter.
      const { x, y } = target;
      this.later.push({
        t: 0.02,
        fn: () => {
          for (let i = 0; i < 3; i++) {
            const a = rand(0, 6.28);
            const k = this.spawnEnemy(ENEMIES.link, x + Math.cos(a) * 14, y + Math.sin(a) * 14);
            k.worth = 0.5;
            clampInside(this.layout, k, k.def.r);
          }
        },
      });
    }
    if (target.def.id === 'clost') {
      // Its toxin spills when the cell breaks open.
      this.toxinAt(target.x, target.y, target.elite ? 10 : 6, 135, rand(0, 1));
      this.ring(target.x, target.y, 0x6a5b98, target.def.r * 2);
    }
    // Each kill in a chain pops a little higher than the last.
    if (!ai) sound.play('kill', target.elite ? 1.6 : 1, target.elite ? 0.6 : 1 + Math.min(this.combo, 30) * 0.022);
    // Cascades at 10, 25, 50, 75, 100 and then every 50, so a long chain keeps paying without spamming.
    const c = this.combo;
    if (!ai && (c === 10 || (c >= 25 && c <= 100 && c % 25 === 0) || (c > 100 && c % 50 === 0))) this.later.push({ t: 0.04, fn: () => this.cascade() });
    if (Math.random() < src.def.healOnKill + 0.05 * mods.lifesteal) {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 1);
      this.float(this.player.x, this.player.y - 30, '+1', 'heal');
    }
    const worth = target.def.antigens * (1 + 0.25 * mods.antigen);
    const drops = Math.floor(worth) + (Math.random() < worth % 1 ? 1 : 0);
    for (let i = 0; i < drops; i++) this.dropPickup('antigen', target.x, target.y);
    // The bigger the germ, the bigger the mess.
    this.burst(target.x, target.y, target.def.color, 5 + Math.round(target.def.r / 3));
    this.burst(target.x, target.y, INK, 3);
    this.ring(target.x, target.y, INK, target.def.r);
    this.ring(target.x, target.y, target.def.color, target.def.r * 1.7);
    this.splat(target.x, target.y, target.def.color, target.def.r);
    this.punch = Math.max(this.punch, target.def.r > 20 ? 0.6 : 0.2);
    if (marked && mods.burst && !blast) this.blasts.push({ x: target.x, y: target.y, dmg: (4 + 2 * this.floor) * mods.burst * this.stats.damage });
    this.gainXp(xpFor(target.def, !!ai) * target.worth);
    if (target.elite) {
      // A resistant strain is worth a mutation of its own, and a heart.
      this.pending++;
      this.dropPickup('heal', target.x, target.y);
      this.slowT = Math.max(this.slowT, 0.35);
      this.shake = 0.4;
      ui.flash++;
      this.toast('Resistant strain destroyed. A mutation is ready.', 2.6);
      this.explode(target.x, target.y, target.def.r * 1.6, target.def.color, true);
      this.stamp('Strain destroyed');
      sound.play('fall', 0.6, 1.3);
    }

    if (ai) {
      this.run.queens++;
      if (!meta.immunity.includes(target.def.id)) {
        // First time beating this queen: remembered for good.
        meta.immunity.push(target.def.id);
        this.run.immunity.push(target.def.name);
        saveMeta();
      }
      // The boss falls: its brood and its toxin go with it, in slow motion.
      for (const o of this.enemies) {
        if (o.dead) continue;
        o.dead = true;
        this.burst(o.x, o.y, o.def.color, 4);
        if (o.owner) this.splat(o.x, o.y, o.def.color, o.def.r);
      }
      for (const t of this.teles) t.sprite.destroy();
      this.teles.length = 0;
      this.clearLobs();
      for (const b of this.bullets) b.dead = true;
      this.burst(target.x, target.y, INK, 30);
      this.ring(target.x, target.y, RED, target.def.r * 2.2);
      this.splat(target.x, target.y, INK, target.def.r * 1.6);
      this.ring(target.x, target.y, INK, target.def.r * 3.4);
      this.ring(target.x, target.y, RED, target.def.r * 4.8);
      this.burst(target.x, target.y, RED, 22);
      ui.flash++;
      sound.play('fall');
      this.explode(target.x, target.y, target.def.r * 2, RED, true);
      this.later.push({ t: 0.25, fn: () => this.explode(target.x + rand(-30, 30), target.y + rand(-30, 30), target.def.r * 1.4, INK, true) });
      this.later.push({ t: 0.5, fn: () => this.explode(target.x + rand(-40, 40), target.y + rand(-40, 40), target.def.r * 1.7, RED, true) });
      this.stamp('Queen destroyed');
      this.shake = 0.5;
      this.slowT = 0.9;
      this.capsuleSprite.visible = false;
      ui.boss = null;
    }
  }

  private dropPickup(kind: Pickup['kind'], x: number, y: number) {
    const a = Math.random() * Math.PI * 2;
    const v = kind === 'heal' ? 0 : rand(40, 150);
    this.pickups.push({
      kind,
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      pull: false,
      dead: false,
      phase: rand(0, 6.28),
      sprite: this.sprite(this.layer.pickups, kind === 'heal' ? this.art.heart : this.art.antigen),
    });
  }

  private stepPickups(dt: number) {
    const p = this.player;
    const reach = PICKUP_R * this.stats.pickup;
    const drag = Math.exp(-6 * dt);
    for (const k of this.pickups) {
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      k.vx *= drag;
      k.vy *= drag;
      clampInside(this.layout, k, 10);
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      const d = Math.hypot(dx, dy) || 1;
      if (k.kind === 'heal') {
        // Hearts wait for you, and stay put while you are at full health.
        if (d < PLAYER_R + 14 && p.hp < this.stats.maxHp) {
          k.dead = true;
          const heal = HEAL_AMOUNT + rank('clotting');
          p.hp = Math.min(this.stats.maxHp, p.hp + heal);
          this.float(p.x, p.y - 30, `+${heal}`, 'heal');
          sound.play('heal');
        }
        continue;
      }
      if (d < reach) k.pull = true;
      if (k.pull) {
        k.x += (dx / d) * 620 * dt;
        k.y += (dy / d) * 620 * dt;
      }
      if (d < PLAYER_R + 10) {
        k.dead = true;
        this.antigens++;
        if (this.pickupT <= 0) this.pickupChain = 0;
        this.pickupT = 0.5;
        sound.play('pickup', 1, 1 + Math.min(this.pickupChain++, 16) * 0.045);
      }
    }
  }

  // --------------------------------------------------------------- effects

  private particle(layer: Container, tex: Texture, color: number, q: Omit<Particle, 'sprite'>) {
    const sprite = this.sprite(layer, tex, q.s0);
    sprite.tint = color;
    sprite.rotation = rand(0, 6.28);
    this.parts.push({ ...q, sprite });
  }

  /** Flecks of ink. */
  private burst(x: number, y: number, color: number, n: number) {
    if (this.parts.length > MAX_PARTICLES) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(70, 230);
      const s = rand(0.4, 1);
      this.particle(this.layer.fx, this.art.dot, color, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4, max: 0.4, s0: s, s1: s * 0.3, a0: 0.9, hold: 0.5 });
    }
  }

  private ring(x: number, y: number, color: number, r: number) {
    if (this.parts.length > MAX_PARTICLES) return;
    this.particle(this.layer.fx, this.art.ring, color, { x, y, vx: 0, vy: 0, life: 0.24, max: 0.24, s0: (r / 16) * 0.6, s1: (r / 16) * 1.9, a0: 0.8, hold: 0 });
  }

  /** A blot left on the page where something died. */
  private splat(x: number, y: number, color: number, r: number) {
    if (this.parts.length > MAX_PARTICLES - 120) return;
    const s = (r / 14) * rand(0.8, 1.1);
    this.particle(this.layer.decals, this.art.splat, color, { x, y, vx: 0, vy: 0, life: 9, max: 9, s0: s, s1: s, a0: 0.2, hold: 0.7 });
  }

  /** A damage number that pops up and drifts away. Text objects are pooled per ink colour. */
  private float(x: number, y: number, value: number | string, kind: FloatKind) {
    if (this.floats.length >= MAX_FLOATS) return;
    const txt =
      this.textPool[kind].pop() ??
      new BitmapText({ text: '', style: { fontFamily: 'Georgia', fontSize: 30, fontWeight: '700', fill: FLOAT_INK[kind], stroke: { color: PAPER, width: 5 } } });
    txt.text = String(value);
    txt.anchor.set(0.5);
    txt.visible = true;
    this.layer.text.addChild(txt);
    this.floats.push({ x, y, life: 0.55, kind, txt });
  }

  private releaseText(f: Float) {
    f.txt.visible = false;
    f.txt.removeFromParent();
    this.textPool[f.kind].push(f.txt);
  }

  private stepFx(dt: number) {
    const drag = Math.exp(-5 * dt);
    let w = 0;
    for (const q of this.parts) {
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= drag;
      q.vy *= drag;
      if ((q.life -= dt) <= 0) q.sprite.destroy();
      else this.parts[w++] = q;
    }
    this.parts.length = w;

    w = 0;
    for (const f of this.floats) {
      f.y -= 46 * dt;
      if ((f.life -= dt) <= 0) this.releaseText(f);
      else this.floats[w++] = f;
    }
    this.floats.length = w;
  }

  // ----------------------------------------------------------------- render

  private render(dt: number) {
    const p = this.player;
    const art = this.art;
    const room = this.room;
    const l = this.layout;
    const { width: w, height: h } = this.app.screen;
    const t = (this.anim += dt);

    // Room furniture. Doors thump when they seal and again when they open.
    if (this.locked !== this.doorWas) {
      this.doorWas = this.locked;
      this.doorT = 0.32;
    }
    this.doorT = Math.max(0, this.doorT - dt);
    const thump = 1 + 0.24 * (this.doorT / 0.32) ** 2;
    if (room) {
      for (const k of DIR_KEYS) {
        const s = this.doorSprites[k];
        const n = this.neighbour(room, k);
        s.visible = !!n;
        if (!n) continue;
        const queen = n.type === 'boss' && !n.cleared;
        s.texture = queen ? (this.locked ? art.doorBossShut : art.doorBoss) : this.locked ? art.doorShut : art.doorOpen;
        s.tint = queen ? 0xffffff : n.type === 'boss' ? 0xe08a80 : n.type === 'shop' ? 0xe6c46a : FLOORS[this.floor]!.wall;
        s.scale.set((queen && !this.locked ? 1 + 0.025 * Math.sin(t * 3.2) : 1) * thump);
      }
      // The tissue you are protecting: it pales, reddens and shudders as it is eaten.
      const w = this.defend;
      this.wardSprite.visible = this.wardRing.visible = !!w;
      if (this.wardLabel) this.wardLabel.visible = !!w;
      if (w) {
        const share = Math.max(0, w.hp / w.maxHp);
        const jolt = w.hurtT > 0 ? 2.5 : 0;
        this.wardSprite.position.set(w.x + rand(-jolt, jolt), w.y + rand(-jolt, jolt));
        this.wardSprite.scale.set(1 + 0.02 * Math.sin(t * 3));
        const g = Math.round(150 + 105 * share);
        this.wardSprite.tint = ((255 << 16) | (g << 8) | g) >>> 0;
        this.wardRing.position.set(w.x, w.y);
        this.wardRing.scale.set((WARD_R + 22) / 95);
        this.wardRing.rotation = t * 0.4;
        this.wardRing.tint = w.hurtT > 0 ? RED : 0x4f7a3a;
        this.wardRing.alpha = w.hurtT > 0 ? 1 : 0.7;
      }
      const crown = this.crownSprite;
      crown.visible = !!this.crownAt;
      if (this.crownAt) {
        crown.position.set(this.crownAt.x, this.crownAt.y + 3 * Math.sin(t * 2.6));
        crown.alpha = this.locked ? 0.45 : 1;
      }
      this.padSprite.visible = room.type === 'shop';
      this.padSprite.scale.set(1 + 0.02 * Math.sin(t * 3));
      this.portalSprite.visible = room.portal;
      this.portalSprite.rotation = t * 0.6;
      this.portalAge = Math.min(1, this.portalAge + dt / 0.6);
      this.portalSprite.scale.set((1 + 0.05 * Math.sin(t * 4)) * Math.max(0.02, popIn(this.portalAge)));
    }

    // Red blood cells carried along by the current.
    if (this.drift.length) {
      const cur = this.current();
      const fx = l.flow || l.breath ? cur.x : 14;
      const fy = l.flow || l.breath ? cur.y : 5;
      for (const c of this.drift) {
        c.x += fx * c.v * dt;
        c.y += (fy * c.v + 6 * Math.sin(t * 0.8 + c.phase)) * dt;
        if (!isInside(l, c.x, c.y, -24)) {
          // Left the vessel: come back in on the far side.
          const a = Math.atan2(c.y, c.x) + Math.PI + rand(-0.4, 0.4);
          const d = radiusAt(l, a) + 20;
          c.x = Math.cos(a) * d;
          c.y = Math.sin(a) * d;
        }
        c.sprite.position.set(c.x, c.y);
        c.sprite.rotation = c.phase + t * 0.2 * c.v;
        c.sprite.alpha = isInside(l, c.x, c.y, 6) ? 0.3 : 0;
      }
    }

    // Player: bouncy squash while moving, slow breathing while idle.
    {
      const k = p.moving ? 0.09 * Math.sin(t * 16) : 0.035 * Math.sin(t * 3);
      p.sprite.texture = p.hurtT > 0 ? art.player.flash : art.player.body;
      p.sprite.position.set(p.x, p.y);
      p.sprite.scale.set(p.face * (1 + k), 1 - k);
      p.sprite.rotation += ((p.moving ? p.lean * 0.14 : 0) - p.sprite.rotation) * Math.min(1, dt * 12);
      p.sprite.alpha = p.iframe > 0 && Math.floor(t * 20) % 2 ? 0.4 : 1;
      p.shadow.position.set(p.x + 3, p.y + 17);
      p.shadow.scale.set(1.25);
      this.halo.position.set(p.x, p.y);
      this.halo.rotation = t * 0.5;
      this.halo.scale.set(1 + 0.04 * Math.sin(t * 4));

      // The build, worn. Each of these is one mutation or boost made visible.
      const fx = this.fx;
      const st = this.stats;
      const mods = this.mods;
      const alive = p.hp > 0;
      // Something new taking hold: a swell and a glow that fade over half a second.
      this.surge = Math.max(0, this.surge - dt * 2);
      p.sprite.scale.set(p.sprite.scale.x * (1 + 0.3 * this.surge ** 2), p.sprite.scale.y * (1 + 0.3 * this.surge ** 2));
      fx.surge.visible = this.surge > 0;
      fx.surge.position.set(p.x, p.y);
      fx.surge.scale.set(1.2 + 1.6 * (1 - this.surge));
      fx.surge.alpha = this.surge;
      // Interferon: the ring germs slow down inside.
      fx.field.visible = alive && mods.aura > 0;
      fx.field.position.set(p.x, p.y);
      fx.field.scale.set(2);
      fx.field.rotation = -t * 0.15;
      fx.field.tint = 0x4f8a8a;
      fx.field.alpha = 0.22 + 0.14 * mods.aura;
      // Pseudopods and Chemokine trail: how far you reach for antigens.
      fx.reach.visible = alive && st.pickup > 1.01;
      fx.reach.position.set(p.x, p.y);
      fx.reach.scale.set((PICKUP_R * st.pickup) / 95);
      fx.reach.rotation = t * 0.3;
      fx.reach.tint = 0xc9973a;
      fx.reach.alpha = 0.3;
      // Histamine: inflamed. Redder and bigger with every dose.
      fx.glow.visible = alive && mods.fragile > 0;
      fx.glow.position.set(p.x, p.y);
      fx.glow.tint = 0xc0392b;
      fx.glow.scale.set((1 + 0.25 * mods.fragile) * (1 + 0.08 * Math.sin(t * 5)));
      fx.glow.alpha = 0.5 + 0.15 * mods.fragile;
      // Respiratory burst: thorns, more of them showing with each stack.
      fx.spikes.visible = alive && mods.retaliate > 0;
      fx.spikes.position.set(p.x, p.y);
      fx.spikes.rotation = t * 0.6;
      fx.spikes.tint = 0xe6d9b8;
      fx.spikes.scale.set(0.95 + 0.08 * mods.retaliate + 0.03 * Math.sin(t * 6));
      // Dense membrane and Tough membrane: one extra wall per 3 vitality gained, up to three.
      const walls = Math.min(3, Math.floor((st.maxHp - this.baseHp) / 3));
      fx.rings.forEach((r, i) => {
        r.visible = alive && i < walls;
        r.position.set(p.x, p.y);
        r.tint = INK;
        r.alpha = 0.55 - 0.12 * i;
        r.scale.set(1 + 0.13 * i + 0.012 * Math.sin(t * 3 + i));
      });
      // Chemotaxis and Chemokine trail: faster cells leave a ghost behind them.
      if (alive && st.moveSpeed > 1.01 && p.moving && ui.phase === 'playing' && (this.ghostT -= dt) <= 0) {
        this.ghostT = 0.07;
        this.particle(this.layer.shadows, art.player.flash, 0xc9973a, { x: p.x, y: p.y, vx: 0, vy: 0, life: 0.28, max: 0.28, s0: 1, s1: 0.85, a0: Math.min(0.4, 0.12 + (st.moveSpeed - 1) * 0.5), hold: 0 });
      }
      // Good sleep: a mote of repair drifting up now and then.
      // Fever and Fever spike: the squad steams. The hotter the build, the more of it.
      const heat = Math.min(1, (st.attackSpeed - 1) / 0.6);
      if (alive && ui.phase === 'playing' && (heat > 0 || st.regen > 0) && (this.steamT -= dt) <= 0) {
        this.steamT = heat > 0 ? 0.22 - 0.14 * heat : 0.9;
        const src = heat > 0 && this.squad.length ? this.squad[Math.floor(Math.random() * this.squad.length)]! : p;
        if (heat > 0) this.particle(this.layer.fx, art.dot, 0xd9735f, { x: src.x + rand(-8, 8), y: src.y - 10, vx: rand(-10, 10), vy: -rand(40, 70), life: 0.5, max: 0.5, s0: 0.55, s1: 0.15, a0: 0.5, hold: 0 });
        if (st.regen > 0 && Math.random() < 0.5) this.particle(this.layer.fx, art.dot, 0x4f7a3a, { x: p.x + rand(-14, 14), y: p.y - 6, vx: 0, vy: -45, life: 0.7, max: 0.7, s0: 0.7, s1: 0.2, a0: 0.6, hold: 0.2 });
      }
    }
    // Fever warms the whole squad's colour; Giant cell makes macrophages visibly bigger.
    const warm = Math.min(1, (this.stats.attackSpeed - 1) / 0.6);
    const fever = ((255 << 16) | (Math.round(255 - 60 * warm) << 8) | Math.round(255 - 85 * warm)) >>> 0;

    for (let i = 0; i < this.squad.length; i++) {
      const m = this.squad[i]!;
      const size = (1 + 0.2 * (m.tier - 1)) * (m.age < 0.45 ? Math.max(0.05, popIn(m.age / 0.45)) : 1) * (m.def.id === 'macrophage' ? 1 + 0.22 * this.mods.bite : 1) * (this.storm > 0 ? 1 + 0.06 * Math.sin(t * 24 + i) : 1);
      m.sprite.tint = fever;
      m.age += dt;
      const bob = 0.05 * Math.sin(t * 5 + i * 1.7);
      const kick = m.kick > 0 ? 0.25 * (m.kick / 0.14) : 0;
      const bite = m.lunge > 0 ? 0.3 * Math.sin((m.lunge / LUNGE_T) * Math.PI) : 0;
      const pair = (m.evolved ? art.evolved : art.cells)[m.def.id];
      m.sprite.texture = m.lunge > 0 && pair.attack ? pair.attack : pair.body;
      m.sprite.position.set(m.x, m.y);
      m.sprite.scale.set(m.face * size * (1 + bob + kick + bite), size * (1 - bob + kick * 0.4 + bite));
      m.shadow.position.set(m.x + 2, m.y + 12 * size);
      m.shadow.scale.set(0.85 * size);
    }

    this.capsuleSprite.visible = false;
    for (const e of this.enemies) {
      const ai = e.ai;
      const big = !!(ai || e.owner);
      const wob = (big ? 0.03 : 0.06) * Math.sin(t * 7 + e.phase);
      let sx = 1 + wob;
      let sy = 1 - wob;
      let ox = 0;
      let oy = 0;
      let rot = 0;
      let tint = e.tagged > 0 ? 0xb9cdf2 : 0xffffff;
      if (e.flash > 0) {
        sx *= big ? 1.05 : 1.14;
        sy *= big ? 1.05 : 1.14;
      }
      if (e.def.id === 'yeast' && e.budsLeft > 0 && e.budT < 0.7) {
        // Swelling: a bud is about to break off.
        const k = 1 + 0.14 * (1 - e.budT / 0.7);
        sx *= k;
        sy *= k;
      }
      if (e.aura && e.elite) {
        e.aura.position.set(e.x, e.y);
        e.aura.rotation = -t * 1.4;
        e.aura.scale.set(ELITE_SIZE * 1.25 * (1 + 0.07 * Math.sin(t * 5)));
        e.aura.alpha = 1;
        if (e.cap) {
          const up = e.shield / e.shieldMax;
          e.cap.visible = up > 0;
          e.cap.position.set(e.x, e.y);
          e.cap.tint = e.tagged > 0 ? 0x7f9ae0 : 0xffffff; // blue while antibodies are going straight through it
          e.cap.alpha = e.tagged > 0 ? 0.4 : 0.35 + 0.65 * up;
          e.cap.scale.set((e.def.r / 15) * (1 + 0.04 * Math.sin(t * 6 + e.phase)));
        }
      } else if (e.aura) {
        const up = e.shield / e.shieldMax;
        e.aura.visible = up > 0;
        e.aura.position.set(e.x, e.y);
        e.aura.tint = e.tagged > 0 ? 0x7f9ae0 : 0xffffff;
        e.aura.alpha = e.tagged > 0 ? 0.4 : 0.3 + 0.7 * up;
        e.aura.scale.set((e.age < 0.25 ? popIn(e.age / 0.25) : 1) * (1 + 0.04 * Math.sin(t * 6 + e.phase)));
      }
      if (e.def.divides && e.gen < divisions(this.stage) && e.divideT < 0.8) {
        // Stretch into a peanut just before splitting.
        const k = 1 - e.divideT / 0.8;
        sx *= 1 + 0.5 * k;
        sy *= 1 - 0.12 * k;
      }
      if (e.act === 1) {
        // Winding up: a spit or a rocket is coming.
        ox = rand(-2, 2);
        oy = rand(-2, 2);
        tint = 0xf0a59b;
        if (e.def.id === 'pseudo') sx *= 0.9;
        if (e.def.id === 'mold' || e.def.id === 'malaria') {
          // Swelling before it lets go.
          const k = 1 + 0.3 * (1 - Math.max(0, e.actT) / 0.65);
          sx *= k;
          sy *= k;
        }
      } else if (e.act === 2) {
        sx *= 1.35;
        sy *= 0.8;
      } else if (e.act === 7) {
        // A cyst or spore, beating faster as it gets ready to open.
        const left = Math.max(0, e.actT);
        const k = 1 + (left < 1.5 ? 0.16 : 0.06) * Math.sin(t * (left < 1.5 ? 22 : 6) + e.phase);
        sx *= k;
        sy *= k;
        if (left < 1.5) tint = 0xf0a59b;
      } else if (e.act === 3) {
        // An amoeba reaching for you.
        const k = 1 + 0.12 * Math.sin(t * 9 + e.phase);
        sx *= 1.12 * k;
        sy *= 1.12 / k;
      }
      if (ai?.kind === 'staph' && ai.mode === 'windup') {
        // Trembling and swelling: a charge is coming.
        ox = rand(-3, 3);
        oy = rand(-3, 3);
        sx *= 1.1;
        sy *= 0.92;
        tint = 0xf0a59b;
      } else if (ai?.kind === 'staph' && ai.mode === 'dash') {
        sx *= 1.16;
        sy *= 0.88;
      } else if (ai?.kind === 'strep') {
        rot = ai.heading;
        if (ai.warn > 0) {
          ox = rand(-2.5, 2.5);
          oy = rand(-2.5, 2.5);
          tint = 0xf0a59b;
        }
      } else if (ai?.kind === 'pneumo') {
        rot = ai.spin;
        if (ai.swell > 0) {
          const k = 1 + 0.18 * (1 - ai.swell / 0.5);
          sx *= k;
          sy *= k;
          tint = 0xd9c9f5;
        }
        const up = ai.shield / ai.shieldMax;
        this.capsuleSprite.visible = up > 0;
        this.capsuleSprite.position.set(e.x, e.y);
        this.capsuleSprite.rotation = rot;
        this.capsuleSprite.tint = e.tagged > 0 ? 0x7f9ae0 : 0xffffff;
        this.capsuleSprite.alpha = e.tagged > 0 ? 0.4 : 0.35 + 0.65 * up;
        this.capsuleSprite.scale.set(1 + 0.03 * Math.sin(t * 6));
      } else if (ai?.kind === 'entero') {
        if (ai.firing) {
          // Pulsing while she sprays.
          const k = 1 + 0.05 * Math.sin(t * 22);
          sx *= k;
          sy *= k;
          tint = 0xe6d6f2;
        } else if (ai.t < 0.5) {
          ox = rand(-2.5, 2.5);
          oy = rand(-2.5, 2.5);
          tint = 0xf0a59b;
        }
      } else if (ai?.kind === 'klebq') {
        if (ai.left > 0) {
          sx *= 1.07;
          sy *= 0.94;
          tint = 0xf0c0b8;
        }
        const up = ai.shield / ai.shieldMax;
        this.capsuleSprite.visible = up > 0;
        this.capsuleSprite.position.set(e.x, e.y);
        this.capsuleSprite.rotation = 0;
        this.capsuleSprite.tint = e.tagged > 0 ? 0x7f9ae0 : 0xffffff;
        this.capsuleSprite.alpha = e.tagged > 0 ? 0.4 : 0.35 + 0.65 * up;
        this.capsuleSprite.scale.set(1.32 * (1 + 0.03 * Math.sin(t * 6)), 1.75 * (1 + 0.03 * Math.sin(t * 6)));
        if (up <= 0) tint = 0xffd9d0; // bare without her slime
      } else if (ai?.kind === 'coliq') {
        rot = ai.heading + (ai.mode === 'swim' ? 0.1 * Math.sin(t * 20) : 0);
        if (ai.mode === 'rest' && ai.burst > 0) {
          const k = 1 + 0.2 * (1 - ai.burst / 0.75);
          sx *= k;
          sy *= k;
          tint = 0xf0a59b;
        }
      } else if (ai && this.moltT > 0) {
        // Molting: pale, swollen and shaking.
        const k = 1 + 0.12 * Math.sin(t * 30);
        sx *= k;
        sy *= k;
        ox = rand(-3, 3);
        oy = rand(-3, 3);
        tint = 0xffffff;
        e.sprite.alpha = 0.75;
      } else if (ai?.kind === 'meningo') {
        const k = ai.mode === 'fade' ? Math.max(0.12, ai.t / 0.8) : ai.mode === 'grow' ? 1 - 0.7 * Math.max(0, ai.t / 0.35) : 1;
        sx *= k;
        sy *= k;
        e.sprite.alpha = ai.mode === 'fade' ? 0.25 + 0.75 * k : 1;
        rot = ai.mode === 'rest' ? 0.06 * Math.sin(t * 3) : (1 - k) * 4;
        if (ai.mode === 'rest' && ai.t < 0.4) tint = 0xf0a59b;
      }
      const pop = e.age < 0.25 ? popIn(e.age / 0.25) : 1;
      const pair = art.enemies[e.def.id];
      e.sprite.texture = e.flash > 0 ? pair.flash : pair.body;
      e.sprite.tint = e.flash > 0 ? 0xffffff : tint;
      e.sprite.position.set(e.x + ox, e.y + oy);
      if (RODS.has(e.def.id)) {
        // Rods and commas swim nose-first with a wiggle.
        e.sprite.rotation = e.heading + 0.14 * Math.sin(t * 18 + e.phase);
        e.sprite.scale.set(pop * sx * e.size, pop * sy * e.size * (Math.abs(e.heading) > Math.PI / 2 ? -1 : 1));
      } else {
        e.sprite.rotation = rot;
        e.sprite.scale.set(pop * sx * e.size * (big ? 1 : e.face), pop * sy * e.size);
      }
      e.shadow.position.set(e.x + 3, e.y + e.def.r * 0.85);
    }

    for (const b of this.projs) {
      b.sprite.position.set(b.x, b.y);
      if (b.src.def.tags) b.sprite.rotation += dt * 14;
    }
    for (const b of this.bullets) {
      b.sprite.position.set(b.x, b.y);
      b.sprite.scale.set(1 + 0.12 * Math.sin(t * 14 + b.x));
      if (b.life !== undefined) b.sprite.alpha = b.life < 0.8 ? 0.25 + 0.75 * (b.life / 0.8) : Math.min(1, ((b.life0 ?? 4.5) - b.life) / 0.3 + 0.1);
    }
    for (const n of this.nets) {
      const grow = Math.min(1, (2.8 - n.t) / 0.18);
      n.sprite.scale.set((n.r / 62) * (0.2 + 0.8 * grow));
      n.sprite.alpha = Math.min(0.85, n.t / 0.5);
      n.sprite.rotation += dt * 0.25;
    }
    for (const l of this.lobs) {
      const k = 1 - l.t / l.max;
      l.fill.scale.set((l.r / 45) * (0.15 + 0.85 * k));
      l.fill.alpha = 0.35 + 0.5 * k;
      l.sprite.rotation = t * 1.4;
      l.sprite.alpha = 0.6 + 0.4 * Math.sin(t * 16);
    }
    for (const k of this.pickups) {
      const big = k.kind === 'heal' ? 1.5 : 1;
      k.sprite.position.set(k.x, k.y - 2 * Math.sin(t * 5 + k.phase));
      k.sprite.rotation = 0.25 * Math.sin(t * 3 + k.phase);
      k.sprite.scale.set(big * (1 + 0.1 * Math.sin(t * 6 + k.phase)));
    }
    for (const g of this.teles) {
      const k = 1 - Math.min(1, g.t / g.max);
      g.sprite.position.set(g.x, g.y);
      g.sprite.alpha = 0.5 + 0.5 * Math.abs(Math.sin(g.t * 11));
      g.sprite.scale.set((g.def.r / 12) * (0.7 + 0.4 * k));
      g.sprite.rotation = k * 0.8;
    }
    for (const q of this.parts) {
      const k = 1 - q.life / q.max;
      q.sprite.position.set(q.x, q.y);
      q.sprite.scale.set(q.s0 + (q.s1 - q.s0) * k);
      q.sprite.alpha = q.a0 * (k < q.hold ? 1 : (1 - k) / (1 - q.hold));
    }
    for (const f of this.floats) {
      const k = 1 - f.life / 0.55;
      f.txt.position.set(f.x, f.y);
      f.txt.scale.set((k < 0.2 ? 0.5 + 2.5 * k : 1 - 0.3 * k) * (f.kind === 'crit' ? 1.5 : 1));
      f.txt.alpha = k < 0.6 ? 1 : (1 - k) / 0.4;
    }

    // Zoom: show the whole room when the window shape allows it. In a tall or
    // narrow window that would make sprites tiny, so fall back to an area-based
    // zoom and let the camera pan the last bit.
    // The camera setting multiplies that: 100% is the whole room, more is closer.
    const fit = Math.min(w / (ROOM_HW * 2 + 110), h / (ROOM_HH * 2 + 110));
    const area = Math.sqrt((w * h) / (VIEW_W * VIEW_H)) * 0.85;
    // While a queen is being announced the camera leans in, then eases back as she lands.
    this.cine += ((ui.omen ? 1 : 0) - this.cine) * (1 - Math.exp(-dt * 4));
    this.punch = Math.max(0, this.punch - dt * 5);
    const zoomTo = Math.min(3, Math.max(0.4, Math.min(2, Math.max(fit, area)) * settings.zoom * (1 + 0.1 * this.cine)));
    this.zoom = this.zoomSet ? this.zoom + (zoomTo - this.zoom) * (1 - Math.exp(-dt * 14)) : zoomTo;
    this.zoomSet = true;
    // Camera: when the whole room fits, it stays put. When it does not, keep the
    // player in the middle and stop where the room's edge meets the screen's, so
    // there is as much view ahead as behind. Up and down, leave room for the title
    // and the squad bar, so a door in those walls is not hidden behind them.
    const follow = this.camSnap ? 1 : 1 - Math.exp(-dt * 9);
    this.camSnap = false;
    const halfW = w / 2 / this.zoom;
    const halfH = h / 2 / this.zoom;
    const edgeX = Math.max(0, ROOM_HW + 50 - halfW);
    const lo = halfH - (ROOM_HH + 50 + 30 / this.zoom);
    const hi = ROOM_HH + 50 + 66 / this.zoom - halfH;
    const camX = Math.max(-edgeX, Math.min(edgeX, p.x));
    const camY = hi > lo ? Math.max(lo, Math.min(hi, p.y)) : 0;
    this.cam.x += (camX - this.cam.x) * follow;
    this.cam.y += (camY - this.cam.y) * follow;
    const sh = settings.shake && this.shake > 0 ? this.shake * 28 : 0;
    const kick = this.zoom * (1 + 0.03 * this.punch); // a heavy blow kicks the camera in for a moment
    this.world.scale.set(kick);
    this.world.position.set(w / 2 - this.cam.x * kick + rand(-sh, sh), h / 2 - this.cam.y * kick + rand(-sh, sh));

    // The queen's door, when the camera is close enough to leave it out of view:
    // a crown badge on the edge of the screen, pointing the way.
    const qp = this.queenPointer;
    qp.visible = false;
    if (this.crownAt && ui.phase === 'playing') {
      const sx = this.world.x + this.crownAt.x * this.zoom;
      const sy = this.world.y + this.crownAt.y * this.zoom;
      const lx = this.world.x + this.queenLabelAt!.x * this.zoom;
      const ly = this.world.y + this.queenLabelAt!.y * this.zoom;
      const doorOut = sx < 30 || sx > w - 30 || sy < 30 || sy > h - 74;
      const lw = this.queenLabelAt!.half * this.zoom;
      const labelOut = lx - lw < 8 || lx + lw > w - 8 || ly < 90 || ly > h - 84;
      if (doorOut && labelOut) {
        const x = Math.max(46, Math.min(w - 46, sx));
        const y = Math.max(104, Math.min(h - 104, sy));
        const a = Math.atan2(sy - y, sx - x);
        qp.visible = true;
        qp.position.set(x, y);
        qp.scale.set(1 + 0.06 * Math.sin(t * 4));
        qp.alpha = this.locked ? 0.5 : 1;
        this.queenArrow.position.set(Math.cos(a) * 33, Math.sin(a) * 33);
        this.queenArrow.rotation = a;
      }
    }

    if (ui.phase === 'playing') this.syncUi();
  }

  /** Rebuild the minimap: only rooms you have been in or seen a door to. */
  private syncMap() {
    const seen = this.rooms.filter((r) => r.seen);
    const minX = Math.min(...seen.map((r) => r.gx));
    const minY = Math.min(...seen.map((r) => r.gy));
    ui.map = seen.map((r) => ({ id: `${this.floor}:${r.gx},${r.gy}`, x: r.gx - minX, y: r.gy - minY, type: r.type, state: r === this.room ? 'current' : r.visited ? 'visited' : 'seen' }));
    ui.mapW = Math.max(...seen.map((r) => r.gx)) - minX + 1;
    ui.mapH = Math.max(...seen.map((r) => r.gy)) - minY + 1;
  }

  private syncUi() {
    const f = FLOORS[this.floor]!;
    ui.hp = Math.max(0, Math.ceil(this.player.hp));
    ui.maxHp = this.stats.maxHp;
    ui.floor = this.floor;
    ui.floorName = f.name;
    ui.plate = f.plate;
    ui.roomName = this.layout.name;
    ui.locked = this.locked;
    ui.stage = this.stage;
    ui.event =
      this.horde && this.locked
        ? { label: 'Survive', t: Math.max(0, this.horde.t), max: this.horde.max }
        : this.defend && this.locked
          ? { label: 'Protect', t: Math.max(0, this.defend.t), max: this.defend.max }
        : this.outbreak && this.locked
          ? { label: this.outbreak.n ? 'Doubling again in' : 'Doubling in', t: Math.max(0, this.outbreak.t), max: this.outbreak.max }
          : null;
    ui.ward = this.defend ? { name: this.defend.name, hp: Math.max(0, this.defend.hp), max: this.defend.maxHp } : null;
    const strain = this.enemies.find((e) => e.elite && !e.dead);
    ui.elite = strain && strain.trait ? { name: ELITE_TRAITS[strain.trait].name, hp: Math.max(0, Math.ceil(strain.hp)), max: Math.ceil(strain.maxHp), shield: strain.shieldMax > 0 ? strain.shield / strain.shieldMax : null, pierced: strain.tagged > 0 } : null;
    ui.antigens = this.antigens;
    ui.level = this.level;
    ui.xp = this.xp / xpToNext(this.level);
    ui.pending = this.pending;
    ui.combo = this.combo;
    ui.build = [
      ...MUTATIONS.filter((m) => this.taken[m.id]).map((m) => ({ name: m.name, count: this.taken[m.id]!, kind: 'mutation' as const })),
      ...ITEMS.filter((i) => this.bought[i.id]).map((i) => ({ name: i.name, count: this.bought[i.id]!, kind: 'boost' as const })),
    ];
    ui.kills = this.kills;
    ui.enemies = this.enemies.length;
    if (ui.boss) {
      const b = this.enemies.find((e) => e.ai);
      if (b) {
        ui.boss.hp = Math.max(0, Math.ceil(b.hp));
        if (b.ai?.kind === 'pneumo' || b.ai?.kind === 'klebq') ui.boss.shield = b.ai.shield / b.ai.shieldMax;
        ui.boss.pierced = b.tagged > 0;
        ui.boss.form = this.form;
        ui.boss.molting = this.moltT > 0;
      }
    }
    Object.assign(ui.stats, this.stats);
    const same =
      ui.squad.length === this.squad.length && this.squad.every((m, i) => ui.squad[i]!.id === m.def.id && ui.squad[i]!.tier === m.tier && ui.squad[i]!.evolved === m.evolved);
    if (!same) ui.squad = this.squad.map((m) => ({ id: m.def.id, name: m.evolved ? EVOLUTIONS[m.def.id].name : m.def.name, tier: m.tier, evolved: m.evolved }));
  }
}
