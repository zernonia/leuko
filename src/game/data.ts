// All tunable content lives here: squad cells, pathogens, floors, bosses, shop items.
// Game.ts reads these tables and holds no balance numbers of its own.

export const MAX_SQUAD = 6;
export const MAX_TIER = 3;

export interface Stats {
  damage: number; // multiplier
  attackSpeed: number; // multiplier
  moveSpeed: number; // multiplier
  maxHp: number;
  pickup: number; // multiplier on pickup radius
  regen: number; // HP per second
}

export const baseStats = (): Stats => ({
  damage: 1,
  attackSpeed: 1,
  moveSpeed: 1,
  maxHp: 12,
  pickup: 1,
  regen: 0,
});

// ---------------------------------------------------------------- squad cells

export type CellId = 'neutrophil' | 'macrophage' | 'bcell' | 'nk' | 'eosinophil' | 'helper';

export interface CellDef {
  id: CellId;
  name: string;
  role: string;
  why: string; // the one-line real biology
  color: number;
  kind: 'ranged' | 'melee' | 'support'; // support cells do not attack
  damage: number;
  cooldown: number; // seconds between attacks
  range: number;
  projSpeed: number; // ranged only
  tags: boolean; // hit marks the target (takes +50% damage, slowed)
  healOnKill: number; // chance to heal 1 HP on a kill
  cost: number;
  pellets?: number; // shots per volley (ranged)
  spread?: number; // radians between those shots
  execute?: number; // finishes ordinary germs at or under this share of their health
  aura?: number; // support: attack speed it adds to the whole squad
}

export const CELLS: Record<CellId, CellDef> = {
  neutrophil: {
    id: 'neutrophil',
    name: 'Neutrophil',
    role: 'Fast shooter',
    why: 'The most common white blood cell and the first to arrive at an infection.',
    color: 0xd9c8f5,
    kind: 'ranged',
    damage: 4,
    cooldown: 0.5,
    range: 340,
    projSpeed: 720,
    tags: false,
    healOnKill: 0,
    cost: 12,
  },
  macrophage: {
    id: 'macrophage',
    name: 'Macrophage',
    role: 'Melee engulfer, heals on kills',
    why: 'A "big eater": it swallows germs whole and digests them.',
    color: 0xf2a65a,
    kind: 'melee',
    damage: 9,
    cooldown: 1.0,
    range: 125,
    projSpeed: 0,
    tags: false,
    healOnKill: 0.35,
    cost: 16,
  },
  bcell: {
    id: 'bcell',
    name: 'B cell',
    role: 'Antibodies mark targets',
    why: 'Antibodies stick to a germ and flag it, so other cells destroy it faster.',
    color: 0x6fb7ff,
    kind: 'ranged',
    damage: 5,
    cooldown: 1.1,
    range: 460,
    projSpeed: 560,
    tags: true,
    healOnKill: 0,
    cost: 16,
  },
  nk: {
    id: 'nk',
    name: 'NK cell',
    role: 'Slow heavy shots. Finishes anything under 30% health',
    why: 'Natural killer cells destroy a target on sight, without waiting to be told.',
    color: 0x7a8f5a,
    kind: 'ranged',
    damage: 13,
    cooldown: 1.7,
    range: 540,
    projSpeed: 900,
    tags: false,
    healOnKill: 0,
    cost: 20,
    execute: 0.3,
  },
  eosinophil: {
    id: 'eosinophil',
    name: 'Eosinophil',
    role: 'Sprays four granules at close range',
    why: 'Eosinophils shower big invaders with granules of toxic protein.',
    color: 0xe07a6a,
    kind: 'ranged',
    damage: 3,
    cooldown: 1.0,
    range: 230,
    projSpeed: 640,
    tags: false,
    healOnKill: 0,
    cost: 15,
    pellets: 4,
    spread: 0.2,
  },
  helper: {
    id: 'helper',
    name: 'Helper T cell',
    role: 'Does not attack. The whole squad attacks 15% faster',
    why: 'Helper T cells do not fight. They direct the cells that do.',
    color: 0x6fae9a,
    kind: 'support',
    damage: 0,
    cooldown: 1,
    range: 0,
    projSpeed: 0,
    tags: false,
    healOnKill: 0,
    cost: 18,
    aura: 0.15,
  },
};

export const tierDamage = (tier: number) => 1 + 0.6 * (tier - 1);

// ------------------------------------------------------------------ evolutions
// A cell at the top tier is not finished. Pair it with the right mutation and it
// turns into a different cell with a new way of fighting. This is the late-run
// goal: six cells, six evolutions, each asking for one particular mutation.

export interface EvolutionDef {
  needs: string; // the mutation that triggers it
  name: string;
  role: string;
  why: string;
}

export const EVOLUTIONS: Record<CellId, EvolutionDef> = {
  neutrophil: { needs: 'lobes', name: 'NET caster', role: 'Every third volley throws a net that slows and burns every germ caught in it', why: 'A neutrophil can throw out a net of its own DNA to trap germs.' },
  macrophage: { needs: 'giant', name: 'Giant cell', role: 'Bites hit 40% harder and reach wider, and every bite sends a shock through the germs around it', why: 'Macrophages fuse into one giant cell with many nuclei to take on what one cannot swallow.' },
  bcell: { needs: 'affinity', name: 'Plasma cell', role: 'Pours out antibodies more than twice as fast, and they pass through two germs', why: 'A B cell that has found its target becomes a plasma cell, a factory for antibodies.' },
  nk: { needs: 'crit', name: 'Killer cell', role: 'Hits 35% harder, finishes germs under 45% health, and every germ it kills explodes', why: 'Killer cells punch holes in a target with perforin until it bursts.' },
  eosinophil: { needs: 'oxidants', name: 'Degranulator', role: 'Six granules per spray, and every second spray goes out in a full ring', why: 'An activated eosinophil empties all of its granules at once.' },
  helper: { needs: 'interferon', name: 'Effector T cell', role: 'Twice the speed-up, and every 9 s a cytokine surge gives the squad +60% attack speed for 2.5 s', why: 'An activated helper T cell floods the area with signals that drive every cell nearby.' },
};

// ------------------------------------------------------------------ mutations
// Killing germs earns experience. Each level banks one mutation, picked from
// three when the room is clear. These change how the squad fights, not just
// how hard, so two runs with the same cells can play differently.

export interface Mods {
  pellets: number; // extra shots per volley for ranged cells
  pierce: number; // germs a shot passes through
  crit: number; // stacks of 15% chance to double a hit
  burst: number; // marked germs explode on death
  retaliate: number; // being hit damages everything close
  aura: number; // stacks of 18% slow on germs near you
  mark: number; // stronger, longer antibody marks
  bite: number; // wider, harder macrophage bites
  fragile: number; // extra damage you take per hit
  lifesteal: number; // stacks of 5% chance to heal on any kill
  clearHeal: number; // health restored when a room is cleared
  antigen: number; // stacks of +25% antigens
}
export const baseMods = (): Mods => ({ pellets: 0, pierce: 0, crit: 0, burst: 0, retaliate: 0, aura: 0, mark: 0, bite: 0, fragile: 0, lifesteal: 0, clearHeal: 0, antigen: 0 });

export interface MutationDef {
  id: string;
  name: string;
  desc: string;
  why: string;
  max: number; // times it can be taken
  needs?: CellId; // only offered while this cell is in the squad
  apply: (s: Stats, m: Mods) => void;
}

export const MUTATIONS: MutationDef[] = [
  { id: 'lobes', name: 'Multi-lobed nucleus', desc: 'Ranged cells fire 1 more shot per volley. Each shot is 20% weaker', why: 'A neutrophil\'s nucleus is folded into lobes, so the cell can squeeze through tight gaps.', max: 2, apply: (_, m) => m.pellets++ },
  { id: 'pierce', name: 'Piercing granules', desc: 'Shots pass through 1 more germ', why: 'Granules are packets of enzymes that punch holes in whatever they touch.', max: 3, apply: (_, m) => m.pierce++ },
  { id: 'crit', name: 'Cytotoxic burst', desc: '+15% chance for any hit to deal double damage', why: 'Some cells kill by injecting a target with a lethal dose all at once.', max: 3, apply: (_, m) => m.crit++ },
  { id: 'complement', name: 'Complement cascade', desc: 'Marked germs burst when they die and hurt the germs around them', why: 'Complement proteins set each other off in a chain once one has stuck to a germ.', max: 2, needs: 'bcell', apply: (_, m) => m.burst++ },
  { id: 'oxidants', name: 'Respiratory burst', desc: 'When you are hit, a burst of oxidants damages everything close to you', why: 'Cornered immune cells release bleach-like chemicals that burn whatever is near.', max: 3, apply: (_, m) => m.retaliate++ },
  { id: 'interferon', name: 'Interferon', desc: 'Germs near you move 18% slower', why: 'Interferon is a warning signal. Tissue that hears it becomes harder to infect.', max: 2, apply: (_, m) => m.aura++ },
  { id: 'affinity', name: 'Affinity maturation', desc: 'Antibody marks hurt 20% more and last longer', why: 'B cells mutate their antibodies on purpose and keep the ones that grip best.', max: 3, needs: 'bcell', apply: (_, m) => m.mark++ },
  { id: 'giant', name: 'Giant cell', desc: 'Macrophage bites reach 50% wider and hit 25% harder', why: 'Macrophages can fuse into one giant cell to take on something too big to swallow.', max: 2, needs: 'macrophage', apply: (_, m) => m.bite++ },
  { id: 'histamine', name: 'Histamine', desc: '+30% damage. Every hit on you hurts 1 more', why: 'Histamine opens the floodgates of inflammation. It helps the fight and harms the tissue.', max: 3, apply: (s, m) => ((s.damage += 0.3), m.fragile++) },
  { id: 'pyrogen', name: 'Fever spike', desc: '+15% attack speed', why: 'A fever is the body turning its own thermostat up on purpose.', max: 4, apply: (s) => (s.attackSpeed += 0.15) },
  { id: 'dense', name: 'Dense membrane', desc: '+3 vitality', why: 'A cell is only as tough as the membrane that holds it together.', max: 4, apply: (s) => (s.maxHp += 3) },
  { id: 'trail', name: 'Chemokine trail', desc: '+12% move speed and +30% pickup range', why: 'Chemokines are scent trails. Immune cells crawl up them toward trouble.', max: 3, apply: (s) => ((s.moveSpeed += 0.12), (s.pickup += 0.3)) },
  { id: 'phago', name: 'Phagocytosis', desc: '5% chance for any kill to heal 1', why: 'Eating the enemy is the oldest trick the immune system has.', max: 3, apply: (_, m) => m.lifesteal++ },
  { id: 'resolve', name: 'Resolution', desc: 'Heal 2 whenever a room is cleared', why: 'Once an infection is beaten, the body switches from fighting to repair.', max: 2, apply: (_, m) => (m.clearHeal += 2) },
  { id: 'present', name: 'Antigen presenting', desc: '+25% antigens from germs', why: 'Some cells carry pieces of the enemy back to show the rest what to look for.', max: 2, apply: (_, m) => m.antigen++ },
];

/** Experience needed to go from this level to the next. */
export const xpToNext = (level: number) => 14 + 11 * level;
/** Experience a germ is worth: tougher germs teach more. */
export const xpFor = (def: EnemyDef, boss: boolean) => (boss ? 14 : Math.max(0.5, Math.round((def.hp / 7) * 2) / 2));

// A resistant strain: one per area, in an ordinary fight room. Bigger, much tougher, and beating it is worth a mutation.
export const ELITE_HP = 6;
export const ELITE_SIZE = 1.5;
export const ELITE_ANTIGENS = 8;
// Every resistant strain has one trait that changes how you have to fight it.
export type EliteTrait = 'motile' | 'toxic' | 'prolific' | 'capsule';
export const ELITE_TRAITS: Record<EliteTrait, { name: string; note: string; color: number }> = {
  motile: { name: 'Motile', note: 'It moves far faster than its kind.', color: 0x3f8585 },
  prolific: { name: 'Prolific', note: 'It keeps shedding daughters. Kill it first.', color: 0xa8483f },
  toxic: { name: 'Toxigenic', note: 'It throws rings of toxin. Keep moving.', color: 0x7f8a2a },
  capsule: { name: 'Encapsulated', note: 'A capsule soaks up hits and regrows. Antibodies get through.', color: 0x5f7fa8 },
};
/** Fight rooms per area that hold a resistant strain. */
export const eliteRooms = (floor: number, stage: number) => (floor >= 2 ? 2 : 1) + (stage >= 4 && floor >= 1 ? 1 : 0);

// An abscess: one fight room per area, from the second area on, where germs keep pouring in.
// You do not clear it, you outlast it.
export const hordeTime = (_floor: number) => 28; // seconds to survive. The same in every area: the germs get harder, the wait does not get longer
export const hordeCap = (floor: number) => [9, 17, 22][floor] ?? 22; // most germs alive at once
export const HORDE_BONUS = 10; // antigens for lasting it out

// A ward: one fight room per area where a piece of the body is under attack. Most germs go
// for it and not for you. Keep it alive until the clock runs out.
export const WARDS = [
  { name: 'Tonsil follicle', fact: 'Tonsils are lymph tissue: a guard post at the way in.' },
  { name: 'Alveolus', fact: 'Alveoli are where oxygen crosses into the blood. Lose them and breathing gets harder.' },
  { name: 'Fresh clot', fact: 'A clot is a plug of platelets sealing a wound. If germs break it down, the wound reopens.' },
  { name: 'Heart valve', fact: 'Valves keep blood moving one way. A damaged one leaks for life.' },
  { name: 'Liver lobule', fact: 'The liver can regrow, but only from tissue that survives.' },
  { name: 'Nephron', fact: 'Each kidney has about a million of these filters, and lost ones are not replaced.' },
  { name: 'Neuron', fact: 'Most nerve cells are never replaced. The ones you have are the ones you keep.' },
];
export const WARD_R = 46;
export const wardHp = (floor: number) => 34 + 10 * floor;
export const wardTime = (_floor: number) => 26; // seconds to hold, the same in every area
export const wardCap = (floor: number) => [6, 14, 20][floor] ?? 20; // most germs alive at once
export const WARD_CHEW = 1.3; // damage per second from each germ feeding on it
export const WARD_BONUS = 8; // antigens for saving it
export const WARD_UNHARMED = 0.6; // keep it above this share of its health and it also earns a mutation

// ------------------------------------------------------------------ pathogens

export type EnemyId = 'coccus' | 'bacillus' | 'colony' | 'vibrio' | 'yeast' | 'bud' | 'kleb' | 'strep' | 'bead' | 'pneumo' | 'staph' | 'entero' | 'klebq' | 'coliq' | 'meningo' | 'pseudo' | 'listeria' | 'clost' | 'chain' | 'link' | 'salmo' | 'amoeba' | 'diph' | 'mold' | 'malaria' | 'mero' | 'hypha' | 'cyst' | 'spore';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  color: number; // ink colour of its death blot and burst
  r: number;
  hp: number;
  speed: number;
  damage: number;
  antigens: number; // a fraction is a chance: 0.34 drops one about a third of the time
  divides: boolean; // splits in two if left alive (binary fission)
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  coccus: { id: 'coccus', name: 'Coccus', color: 0xa8483f, r: 13, hp: 7, speed: 76, damage: 1, antigens: 1, divides: true },
  bacillus: { id: 'bacillus', name: 'Bacillus', color: 0x465a86, r: 10, hp: 4, speed: 135, damage: 1, antigens: 1, divides: false },
  colony: { id: 'colony', name: 'Colony', color: 0x8f3a36, r: 24, hp: 45, speed: 46, damage: 2, antigens: 4, divides: false },
  // Swarm: tiny comma-shaped swimmers that arrive in a school and weave as they come.
  vibrio: { id: 'vibrio', name: 'Vibrio', color: 0x4f8f8a, r: 8, hp: 2.5, speed: 165, damage: 1, antigens: 0.34, divides: false },
  // Multiplier: a yeast keeps budding off daughters, and each bud grows into a new yeast. Kill it first.
  yeast: { id: 'yeast', name: 'Yeast', color: 0x8f9a4f, r: 16, hp: 16, speed: 34, damage: 1, antigens: 2, divides: false },
  bud: { id: 'bud', name: 'Yeast bud', color: 0x8f9a4f, r: 8, hp: 3, speed: 95, damage: 1, antigens: 0.34, divides: false },
  // Shield: a thick capsule soaks damage and grows back if you let up. Antibodies pierce it.
  kleb: { id: 'kleb', name: 'Klebsiella', color: 0xb06a7c, r: 15, hp: 14, speed: 52, damage: 2, antigens: 3, divides: false },
  // Bosses, one per area. Bacteria really do grow in these three arrangements:
  // chains (strepto-), pairs (diplo-) and clusters (staphylo-).
  strep: { id: 'strep', name: 'Strep Queen', color: 0x8f3a36, r: 24, hp: 760, speed: 162, damage: 2, antigens: 22, divides: false },
  bead: { id: 'bead', name: 'Strep bead', color: 0xa8483f, r: 18, hp: 1, speed: 0, damage: 1, antigens: 0, divides: false },
  pneumo: { id: 'pneumo', name: 'Pneumo Queen', color: 0x5a4a8a, r: 40, hp: 1400, speed: 155, damage: 2, antigens: 26, divides: false },
  staph: { id: 'staph', name: 'Staph Queen', color: 0xb9862f, r: 46, hp: 5000, speed: 56, damage: 2, antigens: 30, divides: false },
  // Second forms: what some germs turn into when you think you have killed them.
  // A yeast that is wounded to death switches to its thread form and comes at you fast.
  hypha: { id: 'hypha', name: 'Hypha', color: 0x7f8a3f, r: 9, hp: 6, speed: 132, damage: 1, antigens: 1, divides: false },
  // An amoeba walls itself up in a cyst, and a clostridium leaves a spore. Each reopens unless you break it first.
  cyst: { id: 'cyst', name: 'Cyst', color: 0x8f9a8f, r: 13, hp: 16, speed: 0, damage: 1, antigens: 1, divides: false },
  spore: { id: 'spore', name: 'Spore', color: 0xb99a5a, r: 8, hp: 9, speed: 0, damage: 1, antigens: 1, divides: false },
  // One germ of its own for each of the first three areas, so each asks something different of you.
  // Throat. Diphtheria: walks into range, plants itself and lobs slow toxin. Go and get it.
  diph: { id: 'diph', name: 'Diphtheria', color: 0x5f7f4a, r: 12, hp: 8, speed: 62, damage: 1, antigens: 2, divides: false },
  // Lungs. Mold: never moves, and puffs out rings of spores that drift on the breath.
  mold: { id: 'mold', name: 'Mold', color: 0x6f8a6a, r: 17, hp: 22, speed: 0, damage: 1, antigens: 3, divides: false },
  // Bloodstream. A red cell with a parasite inside: come close and it bursts into a rush of merozoites.
  malaria: { id: 'malaria', name: 'Infected red cell', color: 0xb5544a, r: 13, hp: 11, speed: 46, damage: 1, antigens: 2, divides: false },
  mero: { id: 'mero', name: 'Merozoite', color: 0x6a4a8a, r: 6, hp: 2, speed: 160, damage: 1, antigens: 0.34, divides: false },
  // Germs of the Heart and the Liver.
  // A streptococcus chain: break it and the links scatter and come at you one by one.
  chain: { id: 'chain', name: 'Strep chain', color: 0x8f3a52, r: 15, hp: 15, speed: 72, damage: 2, antigens: 2, divides: false },
  link: { id: 'link', name: 'Loose coccus', color: 0x8f3a52, r: 8, hp: 3, speed: 128, damage: 1, antigens: 0.34, divides: false },
  // Salmonella: circles you and leaves toxin where it has been.
  salmo: { id: 'salmo', name: 'Salmonella', color: 0xb9682f, r: 10, hp: 7, speed: 122, damage: 1, antigens: 2, divides: false },
  // Amoeba: big and slow, and it drags you toward it.
  amoeba: { id: 'amoeba', name: 'Amoeba', color: 0x7f8f86, r: 22, hp: 44, speed: 38, damage: 2, antigens: 4, divides: false },
  // Germs of the last two areas.
  // Pseudomonas: keeps its distance and spits toxin at you.
  pseudo: { id: 'pseudo', name: 'Pseudomonas', color: 0x3f8f7a, r: 12, hp: 11, speed: 66, damage: 1, antigens: 2, divides: false },
  // Listeria: trembles, then rockets across the room in a straight line.
  listeria: { id: 'listeria', name: 'Listeria', color: 0x7a5aa8, r: 10, hp: 8, speed: 62, damage: 2, antigens: 2, divides: false },
  // Clostridium: slow and tough, and it bursts into toxin when it dies.
  clost: { id: 'clost', name: 'Clostridium', color: 0x9a6a2f, r: 14, hp: 20, speed: 46, damage: 2, antigens: 3, divides: false },
  // The queens of the four areas that higher severities add.
  entero: { id: 'entero', name: 'Entero Queen', color: 0x7a4b8a, r: 42, hp: 12000, speed: 44, damage: 2, antigens: 32, divides: false },
  klebq: { id: 'klebq', name: 'Kleb Queen', color: 0xc27e8e, r: 50, hp: 20000, speed: 40, damage: 2, antigens: 34, divides: false },
  coliq: { id: 'coliq', name: 'Coli Queen', color: 0x3f6f8a, r: 38, hp: 26000, speed: 200, damage: 2, antigens: 36, divides: false },
  meningo: { id: 'meningo', name: 'Meningo Queen', color: 0x8a2f3a, r: 40, hp: 34000, speed: 50, damage: 2, antigens: 40, divides: false },
};

// ------------------------------------------------------------ floors and rooms
// A run is three floors, each a different part of the body. A floor is a small
// maze of rooms; one is the lymph node (shop), one holds the boss. Room shapes
// and their anatomy are generated in rooms.ts.

export const ROOM_HW = 620; // the widest a room can be, half-width in world units
export const ROOM_HH = 350; // the tallest a room can be, half-height

export interface FloorDef {
  name: string;
  plate: string;
  blurb: string;
  boss: EnemyId;
  bossLatin: string;
  bossFact: string;
  paper: number; // floor wash, a shade off the page colour
  wall: number; // watercolour wash of the wall band
  ground?: number; // colour of the page outside the room, where it is not the usual cream
  dread?: boolean; // the last areas: red light at the edges of the screen, and darker music
}

export const FLOORS: FloorDef[] = [
  {
    name: 'Throat',
    plate: 'Plate I',
    blurb: 'Most germs get in through the nose and mouth.',
    boss: 'strep',
    bossLatin: 'Streptococcus',
    bossFact: 'Streptococci grow in chains, like beads on a string.',
    paper: 0xf3e2cd,
    wall: 0xd9a79a,
  },
  {
    name: 'Lungs',
    plate: 'Plate II',
    blurb: 'Germs that get past the throat can settle deep in the lungs.',
    boss: 'pneumo',
    bossLatin: 'Pneumococcus',
    bossFact: 'It grows in pairs inside a slippery capsule. Antibodies give your cells a grip.',
    paper: 0xe9e6d6,
    wall: 0xa9b4bd,
  },
  {
    name: 'Bloodstream',
    plate: 'Plate III',
    blurb: 'An infection that reaches the blood can spread everywhere.',
    boss: 'staph',
    bossLatin: 'Staphylococcus',
    bossFact: 'Staphylococci grow in clusters, like a bunch of grapes.',
    paper: 0xf4dfcc,
    wall: 0xc9736a,
  },
  // From here on, each area is added by one more step of severity.
  {
    name: 'Heart',
    plate: 'Plate IV',
    blurb: 'Germs in the blood can settle on the valves of the heart.',
    boss: 'entero',
    bossLatin: 'Enterococcus',
    bossFact: 'Enterococci cling to heart valves and build a crust that sheds more of them.',
    paper: 0xf2d9cf,
    wall: 0xa8504f,
  },
  {
    name: 'Liver',
    plate: 'Plate V',
    blurb: 'All the blood from the gut is filtered through the liver.',
    boss: 'klebq',
    bossLatin: 'Klebsiella',
    bossFact: 'Klebsiella wraps itself in a thick slime capsule that most attacks slide off.',
    paper: 0xf4d6c6,
    wall: 0x9a3d2a,
    ground: 0xe6baa6,
    dread: true,
  },
  {
    name: 'Kidney',
    plate: 'Plate VI',
    blurb: 'The kidneys clean the blood, so whatever is in it arrives here.',
    boss: 'coliq',
    bossLatin: 'Escherichia coli',
    bossFact: 'E. coli swims with whip-like tails and can climb against the flow.',
    paper: 0xf4d2c8,
    wall: 0x9c2f33,
    ground: 0xe2b0a6,
    dread: true,
  },
  {
    name: 'Brain',
    plate: 'Plate VII',
    blurb: 'A barrier guards the brain. Very few germs can cross it.',
    boss: 'meningo',
    bossLatin: 'Meningococcus',
    bossFact: 'Meningococci are one of the few bacteria that can cross into the lining of the brain.',
    paper: 0xefc0b6,
    wall: 0x6b1a22,
    ground: 0xcf8f86,
    dread: true,
  },
];

/** Areas in a run. Each step of severity adds one: 3 at severity I, 7 at severity V. */
/** Where the share text on the last screen sends people: the game's page on OpenGame. */
export const SHARE_URL = 'https://opengame.io/g/5xybxhm89v';
export const floorsInRun = (stage: number) => Math.min(FLOORS.length, 2 + stage);
/** At severity IV and V the last queen of the run fights in three forms, with far more health. */
/** Queens that fight in three forms: the Coli Queen from severity IV, and the Meningo Queen. A queen who has
 *  three forms at one severity keeps them at every higher one, whether or not she is the last of the run. */
export const threeForms = (floor: number, stage: number) => stage >= 4 && floor >= floorsInRun(4) - 1;
/** The last queen of a severity IV or V run. */
export const isFinale = (floor: number, stage: number) => threeForms(floor, stage) && floor >= floorsInRun(stage) - 1;
/** Health multiplier for a three-form queen. The Coli Queen as the last queen of severity IV gets the most; at
 *  severity V she is one of two such fights, and the Meningo Queen starts with more health and is harder to pin down. */
export const finaleHp = (floor: number, stage: number) => (stage >= 5 ? (floor >= 6 ? 1.7 : 1.8) : 4.2);
export const MOLT_T = 1.5; // seconds she is untouchable between forms

export const roomsOnFloor = (floor: number) => 7 + Math.min(floor, 2);
/** Germs in one fight room. Rooms further from the start are fuller. */
export const roomEnemies = (floor: number, depth: number) => Math.round(7 + 4.5 * Math.min(floor, 3) + Math.min(depth, 4) * 2.5);
export const waveSize = (floor: number) => 6 + Math.min(floor, 3); // a room's germs arrive in groups of this size // a room's germs arrive in groups of this size
export const roomPopCap = (floor: number) => 24 + 5 * Math.min(floor, 3);
/** The next group arrives while this many germs are still alive, so groups pile up into a swarm. */
export const waveOverlap = (floor: number) => (floor === 0 ? 2 : Math.min(6, 3 + floor));
/** Germs and queens get this much tougher for every evolved cell in the squad, so evolving does not end the fight. */
export const EVOLUTION_RESISTANCE = 0.12; // ordinary germs: an evolved cell clears crowds far faster than this
export const EVOLUTION_RESISTANCE_QUEEN = 0.05; // queens: kept small, so evolving always shortens the fight
export const HUSK_TIME = { cyst: 5.5, spore: 4.5 }; // seconds before a second form reopens // nothing divides or buds above this
export const HEAL_AMOUNT = 3;

// ------------------------------------------------------------------ severity
// The difficulty ladder. Winning at one severity unlocks the next. Each step
// keeps everything from the steps before it.

export interface StageDef {
  numeral: string;
  name: string;
  changes: string;
}

export const STAGES: StageDef[] = [
  { numeral: 'I', name: 'Mild', changes: 'Three areas: Throat, Lungs, Bloodstream.' },
  { numeral: 'II', name: 'Moderate', changes: 'Four areas: adds the Heart. Germs are 15% tougher. Swarms and yeasts from the start.' },
  { numeral: 'III', name: 'Severe', changes: 'Five areas: adds the Liver. Capsuled germs everywhere. Queens have 30% more health.' },
  { numeral: 'IV', name: 'Critical', changes: 'Six areas: adds the Kidney. Germs are 12% faster. More doubling clocks. Hearts are rarer.' },
  { numeral: 'V', name: 'Septic', changes: 'Seven areas: adds the Brain. Cocci divide twice. Queens act 20% faster. No healing between areas.' },
];

/** Past the third area a squad is fully grown, so the germs have to grow faster to keep up. */
export const deepScale = (floor: number, rate: number) => rate ** Math.max(0, floor - 2);
export const enemyHpScale = (floor: number, stage: number) => (1 + 0.9 * floor) * (1 + 0.15 * (stage - 1)) * deepScale(floor, 1.35);
export const enemySpeedScale = (floor: number, stage: number) => (1.11 + 0.06 * Math.min(floor, 4)) * (stage >= 4 ? 1.12 : 1);
export const enemyBonusDamage = (floor: number) => (floor >= 2 ? 1 : 0);
export const healsBetweenAreas = (stage: number) => stage < 5;
export const bossHpScale = (stage: number) => (1 + 0.1 * (stage - 1)) * (stage >= 3 ? 1.3 : 1);
export const bossTempo = (stage: number) => (stage >= 5 ? 1.2 : 1);
export const divisions = (stage: number) => (stage >= 5 ? 2 : 1); // times a coccus may split
export const healDropChance = (stage: number) => (stage >= 4 ? 0.18 : 0.25); // per cleared fight room
export const memoryBonus = (stage: number) => 1 + 0.3 * (stage - 1); // memory cells earned are multiplied by this

// The doubling clock: some rooms count down, and when it hits zero every germ splits.
export const outbreakRooms = (stage: number) => (stage >= 4 ? 2 : 1); // per floor
export const outbreakTime = (stage: number) => (stage >= 4 ? 20 : 26); // seconds
export const OUTBREAK_BONUS = 8; // antigens for clearing the room before the first doubling
export const OUTBREAK_DOUBLINGS = 2; // then the colony has outgrown its food and the clock stops

// Field notes: shown the first time each of these turns up in a run.
export const FIELD_NOTES: Partial<Record<EnemyId, string>> = {
  vibrio: 'Vibrio. Fast swimmers that come as a swarm.',
  yeast: 'Yeast. It multiplies by budding. Kill the buds before they grow.',
  kleb: 'Klebsiella. A slime capsule soaks up hits and regrows. Antibodies get through it.',
  colony: 'A colony. Bacteria packed together are harder to kill.',
  hypha: 'The yeast is not dead. It has switched to its thread form, and that one is fast.',
  cyst: 'A cyst. The amoeba is still alive inside. Break it before it opens.',
  spore: 'A spore. The clostridium will grow back from it. Break it before it wakes.',
  diph: 'Diphtheria. It plants itself and lobs toxin at you. Walk over and kill it.',
  mold: 'Mold. It never moves, and its spores drift on the breath. Clear it out early.',
  malaria: 'An infected red cell. Get close and it bursts into parasites. Pop it from a distance.',
  chain: 'A strep chain. Break it and the links scatter and rush you.',
  salmo: 'Salmonella. It circles you and leaves toxin behind it. Do not follow its trail.',
  amoeba: 'An amoeba. It drags you toward it. Kill it or keep well clear.',
  pseudo: 'Pseudomonas. It keeps its distance and spits toxin. Close in on it.',
  listeria: 'Listeria. It trembles, then rockets in a straight line. Step aside.',
  clost: 'Clostridium. It bursts into toxin when it dies. Do not stand next to it.',
};

// New germs
export const VIBRIO_PACK = 6;
export const YEAST_BUD_EVERY = 4.2; // seconds between buds
export const BUD_GROWS_IN = 7; // seconds for a bud to become a yeast
// Buds a yeast can make, by how many generations it is from the first one. Every bud
// leaves a scar, so real yeast cells run out too. This is what keeps a room clearable.
export const YEAST_BUDS = [3, 1, 0];
export const KLEB_SHIELD = 18; // capsule strength, before floor and severity scaling
export const KLEB_REGEN_DELAY = 3.5; // seconds without a hit before the capsule grows back

// Terrain
export const MUCUS_SLOW_GERM = 0.45; // speed multiplier for germs in mucus
export const MUCUS_SLOW_YOU = 0.8;
export const CILIA_PUSH = 70; // units per second, on germs (you get half)

// Boss numbers
export const STREP_BEADS = 10;
export const PNEUMO_SHIELD = 0.12; // capsule strength as a share of max HP
export const PNEUMO_SHIELD_DOWN = 8; // seconds the capsule stays stripped
export const STAPH_SUMMONS = 6;
export const KLEBQ_SHIELD = 0.1; // the Kleb Queen's slime, as a share of max HP
export const KLEBQ_SHIELD_DOWN = 9; // seconds it stays stripped

/** Which germ fills the next place in a fight room. Anything not rolled is a plain coccus. */
/** Three germs that stand for each area, shown on its title page. */
export const AREA_SPECIMENS: EnemyId[][] = [
  ['coccus', 'bacillus', 'diph'],
  ['mold', 'kleb', 'vibrio'],
  ['malaria', 'colony', 'yeast'],
  ['chain', 'salmo', 'colony'],
  ['amoeba', 'salmo', 'chain'],
  ['pseudo', 'clost', 'listeria'],
  ['listeria', 'clost', 'pseudo'],
];

export function pickEnemy(floor: number, stage: number, roll: number, depth = 9): EnemyDef {
  const s2 = stage >= 2;
  const s3 = stage >= 3;
  const table: [EnemyId, number][] =
    floor === 0
      ? // Throat: diphtheria, from the second ring of rooms on so the first fight stays plain.
        [['bacillus', 0.15], ['vibrio', s2 ? 0.12 : 0.06], ['yeast', s2 ? 0.07 : 0], ['kleb', s3 ? 0.06 : 0], ['diph', depth >= 2 ? 0.2 : 0]]
      : floor === 1
        ? // Lungs: mold.
          [['colony', 0.07], ['bacillus', 0.2], ['vibrio', 0.12], ['yeast', 0.08], ['kleb', s3 ? 0.13 : 0.07], ['mold', 0.17], ['diph', 0.05]]
        : floor === 2
          ? // Bloodstream: infected red cells.
            [['colony', 0.1], ['bacillus', 0.2], ['vibrio', 0.11], ['yeast', 0.07], ['kleb', s3 ? 0.15 : 0.09], ['malaria', 0.2], ['mold', 0.04], ['diph', 0.04]]
          : floor === 3
            ? // Heart: strep chains, and the first salmonella.
              [['colony', 0.09], ['bacillus', 0.18], ['vibrio', 0.11], ['yeast', 0.08], ['kleb', 0.12], ['chain', 0.16], ['salmo', 0.09]]
            : floor === 4
              ? // Liver: amoebas, more salmonella.
                [['colony', 0.08], ['bacillus', 0.15], ['vibrio', 0.1], ['yeast', 0.07], ['kleb', 0.12], ['chain', 0.09], ['salmo', 0.13], ['amoeba', 0.1]]
              : // The last two areas have germs of their own, and fewer of the plain ones.
                [['colony', 0.07], ['bacillus', 0.1], ['vibrio', 0.08], ['yeast', 0.05], ['kleb', 0.08], ['pseudo', 0.15], ['clost', 0.12], ['listeria', floor >= 6 ? 0.16 : 0.09], ['salmo', 0.05], ['amoeba', 0.04]];
  let sum = 0;
  for (const [id, chance] of table) if (roll < (sum += chance)) return ENEMIES[id];
  return ENEMIES.coccus;
}

// ----------------------------------------------------------------- shop items

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  why: string;
  cost: number;
  cell?: CellId;
  apply?: (s: Stats) => void;
}

const cellItem = (c: CellDef): ItemDef => ({
  id: c.id,
  name: c.name,
  desc: c.role,
  why: c.why,
  cost: c.cost,
  cell: c.id,
});

export const ITEMS: ItemDef[] = [
  cellItem(CELLS.neutrophil),
  cellItem(CELLS.macrophage),
  cellItem(CELLS.bcell),
  cellItem(CELLS.nk),
  cellItem(CELLS.eosinophil),
  cellItem(CELLS.helper),
  {
    id: 'fever',
    name: 'Fever',
    desc: '+18% attack speed',
    why: 'Many immune cells work faster at fever temperature.',
    cost: 14,
    apply: (s) => (s.attackSpeed += 0.18),
  },
  {
    id: 'cytokines',
    name: 'Cytokine signal',
    desc: '+15% damage',
    why: 'Cytokines are the alarm messages that rally immune cells.',
    cost: 14,
    apply: (s) => (s.damage += 0.15),
  },
  {
    id: 'chemotaxis',
    name: 'Chemotaxis',
    desc: '+12% move speed',
    why: 'Immune cells follow chemical trails toward trouble.',
    cost: 9,
    apply: (s) => (s.moveSpeed += 0.12),
  },
  {
    id: 'pseudopods',
    name: 'Pseudopods',
    desc: '+40% pickup range',
    why: 'Cells reach out arm-like extensions to grab what is nearby.',
    cost: 8,
    apply: (s) => (s.pickup += 0.4),
  },
  {
    id: 'membrane',
    name: 'Tough membrane',
    desc: '+3 max HP',
    why: 'The membrane is the cell\'s skin. If it tears, the cell dies.',
    cost: 10,
    apply: (s) => (s.maxHp += 3),
  },
  {
    id: 'sleep',
    name: 'Good sleep',
    desc: 'Regenerate 1 HP every 5 s',
    why: 'The body does much of its repair work while you sleep.',
    cost: 12,
    apply: (s) => (s.regen += 0.2),
  },
];

/** Boosts cost more each time you take the same one (the body builds a tolerance), and everything costs more deep in a long run. */
export const itemPrice = (item: ItemDef, floor: number, owned = 0, cloneOf = 0) => Math.round(item.cost * (1.1 + 0.42 * floor) * deepScale(floor, 1.5) * (item.cell ? clonePremium(cloneOf) : 1 + 0.3 * owned));
/** Cloning a cell up a tier costs more than buying a new one: 1.6 times to reach tier II, 2.2 times to reach tier III. */
export const clonePremium = (tier: number) => (tier > 0 ? 1 + 0.6 * tier : 1);
export const rerollPrice = (floor: number, rerolls: number) => Math.round((2 + floor + 2 * rerolls) * deepScale(floor, 1.5));
