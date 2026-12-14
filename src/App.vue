<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Clip from './Clip.vue';
import { Game } from './game/Game';
import { AREA_SPECIMENS, CELLS, ENEMIES, EVOLUTIONS, FLOORS, MAX_SQUAD, MAX_TIER, MUTATIONS, SHARE_URL, STAGES, type CellId } from './game/data';
import { UPGRADES, ZOOM_MAX, ZOOM_MIN, loadMeta, loadSettings, meta, nextCost, rank, resetMeta, saveMeta, setVolume, setZoom, settings, toggleMute, toggleShake } from './game/meta';
import { sound } from './game/audio';
import { ui, type Offer } from './game/store';

const stage = ref<HTMLDivElement>();
const game = new Game();
const ready = ref(false);

onMounted(async () => {
  await game.init(stage.value!);
  ready.value = true;
  // Handy in the console and for automated play-tests.
  (window as unknown as { __leuko: Game }).__leuko = game;
});
onBeforeUnmount(() => game.destroy());

// Sound switches on at the first click or key press. Every button gets the same soft tap.
sound.install();
const onClick = (e: MouseEvent) => {
  const b = (e.target as HTMLElement | null)?.closest?.('button');
  if (b && !(b as HTMLButtonElement).disabled) sound.play('click');
};
window.addEventListener('click', onClick);
onBeforeUnmount(() => window.removeEventListener('click', onClick));
const slide = (e: Event) => Number((e.target as HTMLInputElement).value);

// What a lymph node offer would do for you right now, so each card can say so at a glance.
const ROLE = { ranged: 'Ranged', melee: 'Melee', support: 'Support' } as const;
function tag(o: Offer): { cls: string; band: string; side: string; note: string } {
  if (!o.isCell) {
    const have = ui.build.find((b) => b.kind === 'boost' && b.name === o.name)?.count ?? 0;
    return { cls: 'boost', band: 'Boost', side: 'Whole squad', note: have ? `You have ${have}. It costs more each time.` : 'Bonus for everyone. Takes no slot.' };
  }
  const side = ROLE[CELLS[o.id as CellId].kind];
  const evo = EVOLUTIONS[o.id as CellId];
  const path = ` Tier III with ${MUTATIONS.find((m) => m.id === evo.needs)!.name} evolves into ${/^[AEIOU]/.test(evo.name) ? 'an' : 'a'} ${evo.name}.`;
  const mine = ui.squad.filter((c) => c.id === o.id);
  if (ui.squad.length < MAX_SQUAD) {
    if (!mine.length) return { cls: 'cell new', band: 'New cell', side, note: 'A new kind. Takes a squad slot.' + path };
    return { cls: 'cell more', band: 'Squad cell', side, note: `You have ${mine.length}. Takes a squad slot.` + path };
  }
  const low = mine.filter((c) => c.tier < MAX_TIER).sort((a, b) => a.tier - b.tier)[0];
  if (low) return { cls: 'cell clone', band: 'Clone', side, note: `Squad full. Upgrades one to tier ${['', 'II', 'III'][low.tier]}. Each tier costs more.` + path };
  return { cls: 'cell full', band: 'Squad cell', side, note: mine.length ? 'Squad full. Already at top tier.' : 'Squad full. No room for a new kind.' };
}


const pct = (n: number) => `${Math.round((n - 1) * 100)}%`;

loadMeta();
loadSettings();
const queens = FLOORS.map((f) => ENEMIES[f.boss]);
const confirmReset = ref(false);
const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const counts = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const route = computed(() => FLOORS.slice(0, ui.floorsTotal));

// The end screen keeps showing how the run ended while it fades out, even though the phase has moved on.
const outcome = ref<'won' | 'dead'>('dead');
// The last screen of all: severity V cleared. A plate worth showing to someone.
const champion = computed(() => outcome.value === 'won' && ui.stage >= STAGES.length);
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
const shareText = computed(() => {
  const sum = ui.summary;
  const squad = ui.squad.map((c) => c.name);
  const names = [...new Set(squad)].map((n) => (squad.filter((x) => x === n).length > 1 ? `${n} x${squad.filter((x) => x === n).length}` : n));
  return [
    '🦠 LEUKO · Severity V cleared',
    `7 queens down in ${clock(sum?.time ?? 0)} · ${ui.kills.toLocaleString('en-US')} germs destroyed · level ${sum?.level ?? ui.level}`,
    `Squad: ${names.join(', ')}`,
    'I survived sepsis as one white blood cell. Can you?',
    `#Leuko ${SHARE_URL}`,
  ].join('\n');
});
const postUrl = computed(() => 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareText.value));
const copied = ref('');
const shareBox = ref<HTMLElement | null>(null);
async function copyShare() {
  try {
    await navigator.clipboard.writeText(shareText.value);
    copied.value = 'Copied. Paste it anywhere.';
  } catch {
    // No clipboard here (some embeds forbid it): select the text so one key press copies it.
    const sel = window.getSelection();
    if (sel && shareBox.value) {
      sel.removeAllRanges();
      const range = document.createRange();
      range.selectNodeContents(shareBox.value);
      sel.addRange(range);
    }
    copied.value = 'Selected. Press Ctrl+C or Cmd+C to copy.';
  }
}
watch(() => ui.phase, (p) => { if (p === 'playing') copied.value = ''; });
watch(() => ui.phase, (p) => { if (p === 'won' || p === 'dead') outcome.value = p; });

// Memory cells earned count up on the end screen.
const gain = ref(0);
watch(() => ui.summary, (s) => {
  gain.value = 0;
  if (!s) return;
  const t0 = performance.now() + 900;
  const tick = (now: number) => {
    if (ui.summary !== s) return;
    const k = Math.max(0, Math.min(1, (now - t0) / 900));
    gain.value = Math.round(s.earned * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function pickStage(n: number) {
  if (n > meta.unlocked) return;
  meta.stage = n;
  saveMeta();
}
function reset() {
  if (!confirmReset.value) return (confirmReset.value = true);
  resetMeta();
  confirmReset.value = false;
}
</script>

<template>
  <div ref="stage" class="stage" />
  <div v-if="ui.hurt" :key="ui.hurt" class="hurt" />
  <div v-if="ui.fade" :key="'f' + ui.fade" class="fade" :class="ui.fadeDir" :style="ui.ground ? { '--ground': ui.ground } : undefined" />
  <div v-if="ui.flash" :key="'x' + ui.flash" class="flash" />
  <Transition name="slow"><div v-if="ui.dread && ui.phase !== 'dead' && ui.phase !== 'won'" class="dread" /></Transition>
  <Transition name="slow"><div v-if="ui.phase === 'playing' && ui.hp > 0 && ui.hp / ui.maxHp <= 0.3" class="danger" /></Transition>
  <Transition name="slow"><div v-if="ui.omen" class="cine" /></Transition>

  <Transition name="hud">
  <div v-if="ui.phase !== 'menu' && ui.phase !== 'meta'" class="hud">
    <div class="vitals">
      <div class="row">
        <img class="face" :src="ui.icons.player" alt="" />
        <div>
          <small class="caps">Vitality</small>
          <div class="hp-bar" :class="{ low: ui.hp > 0 && ui.hp / ui.maxHp <= 0.3 }">
            <div class="hp-ghost" :style="{ width: (ui.hp / ui.maxHp) * 100 + '%' }" />
            <div class="hp-fill" :style="{ width: (ui.hp / ui.maxHp) * 100 + '%' }" />
            <span>{{ ui.hp }} / {{ ui.maxHp }}</span>
          </div>
        </div>
      </div>
      <div class="antigens"><img :src="ui.icons.antigen" alt="" /> <span class="caps">Antigens</span> <b :key="ui.antigens" class="bump">{{ ui.antigens }}</b></div>
      <div class="xp" :class="{ ready: ui.pending > 0 }">
        <span class="caps">Level <b :key="ui.level" class="bump">{{ ui.level }}</b></span>
        <div class="xp-bar"><div :style="{ width: ui.xp * 100 + '%' }" /></div>
        <em v-if="ui.pending > 0">{{ ui.pending > 1 ? ui.pending + ' mutations' : 'Mutation' }} ready: clear the room</em>
      </div>
    </div>

    <div class="area">
      <span class="caps plate">{{ ui.plate }} · The {{ ui.floorName }}</span>
      <em>{{ ui.roomName }} · severity {{ STAGES[ui.stage - 1]!.numeral }}</em>
      <Transition name="drop" mode="out-in">
      <div v-if="ui.boss" key="boss" class="boss">
        <span><b>{{ ui.boss.name }}</b> <i>{{ ui.boss.latin }}</i><em v-if="ui.boss.forms" class="form" :class="{ molting: ui.boss.molting }">{{ ui.boss.molting ? 'Molting' : 'Form ' + numerals[ui.boss.form - 1] + ' of ' + numerals[ui.boss.forms - 1] }}</em></span>
        <div class="boss-bar">
          <div class="boss-ghost" :style="{ width: (ui.boss.hp / ui.boss.max) * 100 + '%' }" />
          <div class="boss-fill" :style="{ width: (ui.boss.hp / ui.boss.max) * 100 + '%' }" />
          <template v-if="ui.boss.forms"><i class="notch" style="left: 33%" /><i class="notch" style="left: 66%" /></template>
        </div>
        <div v-if="ui.boss.shield !== null" class="shield-bar" :class="{ broken: ui.boss.shield <= 0, pierced: ui.boss.pierced && ui.boss.shield > 0 }">
          <div :style="{ width: ui.boss.shield * 100 + '%' }" />
          <small>{{ ui.boss.shield <= 0 ? 'Capsule stripped' : ui.boss.pierced ? 'Capsule · antibodies going through' : 'Capsule' }}</small>
        </div>
      </div>
      <div v-else-if="ui.elite && !ui.event" key="elite" class="boss strain">
        <span><b>Resistant strain</b> <i>{{ ui.elite.name }}</i></span>
        <div class="boss-bar">
          <div class="boss-ghost" :style="{ width: (ui.elite.hp / ui.elite.max) * 100 + '%' }" />
          <div class="boss-fill" :style="{ width: (ui.elite.hp / ui.elite.max) * 100 + '%' }" />
        </div>
        <div v-if="ui.elite.shield !== null" class="shield-bar" :class="{ broken: ui.elite.shield <= 0, pierced: ui.elite.pierced && ui.elite.shield > 0 }">
          <div :style="{ width: ui.elite.shield * 100 + '%' }" />
          <small>{{ ui.elite.shield <= 0 ? 'Capsule stripped' : ui.elite.pierced ? 'Capsule · antibodies going through' : 'Capsule' }}</small>
        </div>
      </div>
      <div v-else-if="ui.event" key="clock" class="clock" :class="{ late: ui.event.t < 6 && !ui.ward, survive: ui.event.label === 'Survive', protect: !!ui.ward }">
        <small>{{ ui.event.label }}{{ ui.ward ? ' the ' + ui.ward.name.toLowerCase() : '' }} {{ Math.ceil(ui.event.t) }} s</small>
        <div class="clock-bar"><div :style="{ width: (ui.event.t / ui.event.max) * 100 + '%' }" /></div>
        <div v-if="ui.ward" class="ward-bar" :class="{ low: ui.ward.hp / ui.ward.max < 0.35 }">
          <div class="boss-ghost" :style="{ width: (ui.ward.hp / ui.ward.max) * 100 + '%' }" />
          <div class="ward-fill" :style="{ width: (ui.ward.hp / ui.ward.max) * 100 + '%' }" />
          <span>{{ Math.round((ui.ward.hp / ui.ward.max) * 100) }}%</span>
        </div>
      </div>
      <small v-else-if="ui.locked" key="alert" class="alert">Doors sealed. Clear the room.</small>
      </Transition>
    </div>

    <div class="map" :style="{ width: ui.mapW * 24 + 10 + 'px', height: ui.mapH * 18 + 10 + 'px' }">
      <i v-for="c in ui.map" :key="c.id" :class="[c.type, c.state]" :style="{ left: c.x * 24 + 7 + 'px', top: c.y * 18 + 7 + 'px' }" />
    </div>

    <div class="squad-bar">
      <span v-for="n in MAX_SQUAD" :key="n" class="slot" :class="{ filled: ui.squad[n - 1], evolved: ui.squad[n - 1]?.evolved }">
        <template v-if="ui.squad[n - 1]">
          <img :src="ui.icons[ui.squad[n - 1]!.id + (ui.squad[n - 1]!.evolved ? '+' : '')]" :alt="ui.squad[n - 1]!.name" :title="ui.squad[n - 1]!.name" />
          <i v-if="ui.squad[n - 1]!.evolved" key="evo" class="evo">★</i>
          <i v-else-if="ui.squad[n - 1]!.tier > 1" :key="ui.squad[n - 1]!.tier">{{ ['', '', 'II', 'III'][ui.squad[n - 1]!.tier] }}</i>
        </template>
      </span>
    </div>
  </div>
  </Transition>

  <Transition name="slow"><div v-if="ui.phase === 'playing' && ui.combo >= 3" class="combo" :class="{ hot: ui.combo >= 10, wild: ui.combo >= 20 }"><b :key="ui.combo">×{{ ui.combo }}</b><small class="caps">chain</small></div></Transition>
  <div v-if="ui.stamp && ui.phase === 'playing'" :key="'s' + ui.stamp.n" class="stamp-word">{{ ui.stamp.text }}</div>

  <Transition name="toast" mode="out-in"><div v-if="ui.toast" :key="ui.toast" class="toast">{{ ui.toast }}</div></Transition>

  <Transition name="page">
    <div v-if="ui.chapter && ui.phase === 'playing'" :key="ui.chapter.index" class="chapter" @pointerdown="game.skipChapter()" :style="{ '--wall': hex(FLOORS[ui.chapter.index]!.wall), '--wash': hex(FLOORS[ui.chapter.index]!.paper) }">
      <div class="chapter-page">
        <small class="caps">{{ ui.chapter.index === 0 ? 'The infection begins' : 'The infection spreads deeper' }}</small>
        <div class="chapter-plate">{{ FLOORS[ui.chapter.index]!.plate }} <span>of {{ numerals[ui.floorsTotal - 1] }}</span></div>
        <h2>The {{ FLOORS[ui.chapter.index]!.name }}</h2>
        <p class="chapter-blurb">{{ FLOORS[ui.chapter.index]!.blurb }}</p>
        <div class="chapter-fig" :class="{ breath: ui.chapter.index === 1, beat: ui.chapter.index === 2 || ui.chapter.index === 3, 'red-zone': FLOORS[ui.chapter.index]!.dread }">
          <img class="cf-you" :src="ui.icons.player" alt="" />
          <i class="cf-arrow" />
          <figure v-for="(id, k) in AREA_SPECIMENS[ui.chapter.index]" :key="id" :style="{ '--d': 0.9 + k * 0.3 + 's' }">
            <img :src="ui.icons[id]" alt="" />
            <figcaption>{{ ENEMIES[id].name }}</figcaption>
          </figure>
        </div>
        <ol class="route" :class="{ long: route.length > 5 }" :style="{ '--stops': route.length }">
          <li v-for="(f, n) in route" :key="f.name" :class="{ done: n < ui.chapter.index, here: n === ui.chapter.index }">
            <i>{{ n < ui.chapter.index ? '✓' : numerals[n] }}</i>
            <span>{{ f.name }}</span>
          </li>
        </ol>
        <p v-if="ui.chapter.healed === true" class="chapter-note">Vitality restored. A new queen rules here.</p>
        <p v-else-if="ui.chapter.healed === false" class="chapter-note">No rest at this severity. Your wounds come with you.</p>
        <small class="chapter-skip">Press any key</small>
      </div>
    </div>
  </Transition>

  <!-- The banner before a queen: you on the left, her on the right. The fight waits behind it. -->
  <Transition name="vs">
    <div v-if="ui.versus && ui.phase === 'playing'" class="versus" @pointerdown="game.skipCard()">
      <div class="vs-side vs-you">
        <div class="vs-bg" />
        <div class="vs-who">
          <figure><img :src="ui.portraits.player" alt="" /></figure>
          <div class="vs-name">
            <small class="caps">You</small>
            <b>Leucocyte</b>
            <i>white blood cell{{ ui.squad.length ? ' and a squad of ' + ui.squad.length : '' }}</i>
          </div>
        </div>
      </div>
      <div class="vs-side vs-her">
        <div class="vs-bg" />
        <div class="vs-who">
          <figure><img :src="ui.portraits[ui.versus.id]" alt="" /></figure>
          <div class="vs-name">
            <small class="caps">{{ ui.versus.fig }} · {{ ui.versus.final ? 'The last queen · three forms' : 'Queen of the ' + ui.floorName.toLowerCase() + (ui.versus.forms ? ' · three forms' : '') }}</small>
            <b>{{ ui.versus.name }}</b>
            <i>{{ ui.versus.latin }}</i>
          </div>
        </div>
      </div>
      <div class="vs-slash" />
      <div class="vs-mark"><span>versus</span></div>
      <p class="vs-fact">{{ ui.versus.fact }}</p>
    </div>
  </Transition>

  <!-- The opening and the ending: short animated scenes over everything. -->
  <Transition name="clipwrap"><Clip v-if="ui.clip" :key="ui.clip.id" :clip="ui.clip" @done="game.clipDone()" /></Transition>

  <Transition name="sheet" appear>
  <div v-if="ui.phase === 'menu'" key="menu" class="overlay">
    <div class="panel center">
      <small class="caps">A natural history of the immune response</small>
      <h1>Leuko</h1>
      <div class="lineup">
        <figure><img :src="ui.icons.macrophage" alt="" /><figcaption>Macrophage</figcaption></figure>
        <figure><img :src="ui.icons.neutrophil" alt="" /><figcaption>Neutrophil</figcaption></figure>
        <figure class="hero"><img :src="ui.icons.player" alt="" /><figcaption>Fig. 1. Leucocyte (you)</figcaption></figure>
        <figure><img :src="ui.icons.bcell" alt="" /><figcaption>B lymphocyte</figcaption></figure>
        <figure><img :src="ui.icons.coccus" alt="" /><figcaption>Coccus</figcaption></figure>
      </div>
      <p class="lead">You are a white blood cell. Clear the infection room by room and beat the queen of each area.</p>

      <div class="severity">
        <small class="caps">Severity</small>
        <div class="steps">
          <button v-for="(st, i) in STAGES" :key="st.numeral" :class="{ on: meta.stage === i + 1 }" :disabled="i + 1 > meta.unlocked" :title="i + 1 > meta.unlocked ? 'Win at the severity before this to unlock it' : st.name + ' (key ' + (i + 1) + ')'" @click="pickStage(i + 1)">
            {{ st.numeral }}<kbd>{{ i + 1 }}</kbd>
          </button>
        </div>
        <p :key="meta.stage" class="swap"><b>{{ STAGES[meta.stage - 1]!.name }}.</b> {{ STAGES[meta.stage - 1]!.changes }}</p>
      </div>

      <div class="start-row">
        <button class="primary" :disabled="!ready" @click="game.begin()">Begin <kbd>Enter</kbd></button>
        <button :disabled="!ready" @click="game.go('meta')">Bone marrow · {{ meta.cells }} memory cells <kbd>B</kbd></button>
      </div>
      <div class="immune">
        <figure v-for="q in queens" :key="q.id" :class="{ known: meta.immunity.includes(q.id) }">
          <img :src="ui.icons[q.id]" alt="" />
          <figcaption>{{ meta.immunity.includes(q.id) ? q.name + ': immune' : 'Unknown' }}</figcaption>
        </figure>
      </div>
      <ul class="keys">
        <li><kbd>WASD</kbd> or hold the mouse to move</li>
        <li><kbd>1</kbd>–<kbd>9</kbd> pick what is numbered</li>
        <li><kbd>Wheel</kbd> zoom</li>
        <li><kbd>M</kbd> mute</li>
        <li><kbd>Esc</kbd> pause</li>
        <li class="link" @click="game.watchOpening()"><kbd>O</kbd> watch the opening</li>
      </ul>
      <p class="hint">Your squad attacks on its own. Ochre doors lead to the lymph node, the red thorned door to the queen.</p>
      <small class="credit">Sound effects and music generated with ElevenLabs.</small>
    </div>
  </div>

  <div v-else-if="ui.phase === 'meta'" key="meta" class="overlay">
    <div class="panel shop">
      <header>
        <div>
          <small class="caps">What carries over</small>
          <h2>Bone marrow</h2>
          <em>Every run earns memory cells. What you buy here is kept.</em>
        </div>
        <div class="antigens big"><span class="caps">Memory cells</span> <b :key="meta.cells" class="bump">{{ meta.cells }}</b></div>
      </header>

      <div class="ledger">
        <article v-for="(u, i) in UPGRADES" :key="u.id" class="row" tabindex="0" :style="{ animationDelay: 80 + i * 45 + 'ms' }">
          <img :src="ui.icons[u.icon]" alt="" />
          <div class="row-text">
            <h3>{{ u.name }} <span class="pips"><i v-for="n in u.costs.length" :key="n" :class="{ on: n <= rank(u.id) }" /></span></h3>
            <p class="desc">{{ u.desc }}</p>
          </div>
          <aside class="tip"><b>Permanent. Carries over between runs.</b><i>{{ u.why }}</i></aside>
          <button :disabled="nextCost(u) === null || meta.cells < nextCost(u)!" @click="game.upgrade(u.id)">
            <kbd>{{ i + 1 }}</kbd>
            <template v-if="nextCost(u) === null">Complete</template>
            <template v-else>{{ nextCost(u) }} memory cells</template>
          </button>
        </article>
      </div>

      <footer>
        <div class="build">
          <ul class="stats">
            <li>Runs {{ meta.runs }}</li>
            <li>Won {{ meta.wins }}</li>
            <li>Highest severity {{ STAGES[meta.unlocked - 1]!.numeral }}</li>
            <li>Immune to {{ meta.immunity.length }} of {{ queens.length }} queens (+20% damage to each)</li>
          </ul>
        </div>
        <div class="actions">
          <button @click="reset()" @mouseleave="confirmReset = false">{{ confirmReset ? 'Click again to erase everything' : 'Reset progress' }}</button>
          <button class="primary" @click="game.go('menu')">Back <kbd>Esc</kbd></button>
        </div>
      </footer>
    </div>
  </div>

  <div v-else-if="ui.phase === 'playing' && ui.paused" key="pause" class="overlay">
    <div class="panel center">
      <h2>Paused</h2>
      <label class="setting">
        <span class="caps">Camera</span>
        <input type="range" :min="ZOOM_MIN" :max="ZOOM_MAX" step="0.05" :value="settings.zoom" @input="setZoom(+($event.target as HTMLInputElement).value)" />
        <b>{{ Math.round(settings.zoom * 100) }}%</b>
      </label>
      <em class="setting-hint">100% shows the whole room. Wheel or − and = while playing.</em>
      <label class="setting">
        <span class="caps">Music</span>
        <input type="range" min="0" max="1" step="0.05" :value="settings.music" @input="setVolume('music', slide($event))" />
        <b>{{ Math.round(settings.music * 100) }}%</b>
      </label>
      <label class="setting">
        <span class="caps">Effects</span>
        <input type="range" min="0" max="1" step="0.05" :value="settings.sfx" @input="setVolume('sfx', slide($event))" @change="sound.play('pickup')" />
        <b>{{ Math.round(settings.sfx * 100) }}%</b>
      </label>
      <div v-if="ui.build.length" class="build-list">
        <small class="caps">This run's build</small>
        <ul>
          <li v-for="b in ui.build" :key="b.kind + b.name" :class="b.kind">{{ b.name }}<b v-if="b.count > 1"> ×{{ b.count }}</b></li>
        </ul>
      </div>
      <div class="start-row">
        <button @click="toggleMute()">{{ settings.muted ? 'Sound is off' : 'Sound is on' }} <kbd>M</kbd></button>
        <button @click="toggleShake()">{{ settings.shake ? 'Screen shake is on' : 'Screen shake is off' }}</button>
        <button class="primary" @click="game.togglePause()">Resume <kbd>Esc</kbd></button>
      </div>
    </div>
  </div>

  <div v-else-if="ui.phase === 'mutate'" key="mutate" class="overlay">
    <div class="panel shop mutate">
      <header>
        <div>
          <small class="caps">Level {{ ui.level }}{{ ui.pending > 1 ? ' · ' + ui.pending + ' to pick' : '' }}</small>
          <h2>Mutation</h2>
          <em>Pick one. Hover a card to read more.</em>
        </div>
      </header>
      <div class="offers">
        <article v-for="(m, i) in ui.mutations" :key="m.id + ui.pending" class="card offer gene" :style="{ animationDelay: 80 + i * 70 + 'ms' }" @click="game.pickMutation(i)">
          <div class="band"><b>Mutation</b><span>{{ m.max > 1 ? m.have + ' of ' + m.max + ' taken' : 'Once only' }}</span></div>
          <div class="card-top"><div class="top-in">
            <span class="helix">{{ numerals[i] }}</span>
            <h3>{{ m.name }}</h3>
          </div></div>
          <p class="desc">{{ m.desc }}<span v-if="m.evolves" class="evolves">★ {{ m.evolves }}</span></p>
          <aside class="tip"><b>{{ m.have ? 'Adds to the one you already have.' : 'Lasts for this run.' }}</b><i>{{ m.why }}</i></aside>
          <button><kbd>{{ i + 1 }}</kbd> Take</button>
        </article>
      </div>
    </div>
  </div>

  <div v-else-if="ui.phase === 'shop'" key="shop" class="overlay">
    <div class="panel shop">
      <header>
        <div>
          <small class="caps">{{ ui.plate }} · The {{ ui.floorName }}</small>
          <h2>Lymph node</h2>
          <em>Spend antigens to grow your squad. Hover a card to read more.</em>
        </div>
        <div class="antigens big"><img :src="ui.icons.antigen" alt="" /> <span class="caps">Antigens</span> <b :key="ui.antigens" class="bump">{{ ui.antigens }}</b></div>
      </header>

      <div class="offers">
        <article v-for="(o, i) in ui.offers" :key="o.uid" class="card offer" tabindex="0" :class="[tag(o).cls, { sold: o.sold }]" :style="{ animationDelay: 60 + i * 55 + 'ms' }">
          <div class="band"><b>{{ tag(o).band }}</b><span>{{ tag(o).side }}</span></div>
          <div class="card-top"><div class="top-in">
            <img :src="ui.icons[o.id]" alt="" />
            <h3>{{ o.name }}</h3>
          </div></div>
          <p class="desc">{{ o.desc }}</p>
          <aside class="tip"><b>{{ o.sold ? 'Acquired.' : tag(o).note }}</b><i>{{ o.why }}</i></aside>
          <button :disabled="o.sold || ui.antigens < o.cost || !game.canFit(o.id)" @click="game.buy(o.uid)">
            <kbd v-if="!o.sold">{{ i + 1 }}</kbd>
            <template v-if="o.sold">Acquired</template>
            <template v-else-if="!game.canFit(o.id)">Squad full</template>
            <template v-else><img :src="ui.icons.antigen" alt="" /> {{ o.cost }}</template>
          </button>
        </article>
      </div>

      <footer>
        <div class="build">
          <div class="squad-bar static">
            <span v-for="n in MAX_SQUAD" :key="n" class="slot" :class="{ filled: ui.squad[n - 1], evolved: ui.squad[n - 1]?.evolved }" :title="ui.squad[n - 1]?.name">
              <template v-if="ui.squad[n - 1]">
                <img :src="ui.icons[ui.squad[n - 1]!.id + (ui.squad[n - 1]!.evolved ? '+' : '')]" :alt="ui.squad[n - 1]!.name" />
                <i v-if="ui.squad[n - 1]!.evolved" class="evo">★</i>
                <i v-else-if="ui.squad[n - 1]!.tier > 1">{{ ['', '', 'II', 'III'][ui.squad[n - 1]!.tier] }}</i>
              </template>
            </span>
          </div>
          <ul class="stats">
            <li>Vitality {{ ui.stats.maxHp }}</li>
            <li>Damage +{{ pct(ui.stats.damage) }}</li>
            <li>Attack speed +{{ pct(ui.stats.attackSpeed) }}</li>
            <li>Speed +{{ pct(ui.stats.moveSpeed) }}</li>
          </ul>
        </div>
        <div class="actions">
          <button :disabled="ui.antigens < ui.rerollCost" @click="game.reroll()"><kbd>R</kbd> Reroll <img :src="ui.icons.antigen" alt="" /> {{ ui.rerollCost }}</button>
          <button class="primary" @click="game.leaveShop()">Back to the fight <kbd>Esc</kbd></button>
        </div>
      </footer>
    </div>
  </div>

  <div v-else-if="ui.phase === 'won' && champion && !ui.clip" key="champion" class="overlay end">
    <div class="panel center laurel">
      <span class="cleared" aria-hidden="true">Cleared</span>
      <small class="caps">Plate VII of VII · Severity V · Septic</small>
      <h2 class="grand">The patient lives.</h2>
      <p class="lead">Seven areas, seven queens, and the worst infection there is. You cleared all of it with one white blood cell and the squad it raised. Very few ever do.</p>
      <ol class="trophies">
        <li v-for="(f, n) in route" :key="f.name" :style="{ '--i': n }">
          <figure><img :src="ui.portraits[f.boss]" alt="" /></figure>
          <b>{{ ENEMIES[f.boss].name.replace(' Queen', '') }}</b>
          <i>{{ f.name }}</i>
        </li>
      </ol>
      <dl class="tally">
        <div><dt>Time</dt><dd>{{ clock(ui.summary?.time ?? 0) }}</dd></div>
        <div><dt>Germs destroyed</dt><dd>{{ ui.kills.toLocaleString('en-US') }}</dd></div>
        <div><dt>Level</dt><dd>{{ ui.summary?.level ?? ui.level }}</dd></div>
        <div><dt>Evolved</dt><dd>{{ ui.squad.filter((c) => c.evolved).length }} of {{ ui.squad.length }}</dd></div>
      </dl>
      <div class="lineup">
        <span v-for="(c, n) in ui.squad" :key="n" class="slot filled" :class="{ evolved: c.evolved }" :title="c.name">
          <img :src="ui.icons[c.id + (c.evolved ? '+' : '')]" :alt="c.name" />
          <i v-if="c.evolved" class="evo">★</i>
          <i v-else-if="c.tier > 1">{{ ['', '', 'II', 'III'][c.tier] }}</i>
        </span>
      </div>
      <section class="share">
        <small class="caps">Show someone</small>
        <pre ref="shareBox">{{ shareText }}</pre>
        <div class="start-row">
          <button class="primary" @click="copyShare()">Copy result</button>
          <a class="button" :href="postUrl" target="_blank" rel="noopener noreferrer">Post on X</a>
        </div>
        <p class="hint">{{ copied || 'Or screenshot this plate and tag it #Leuko.' }}</p>
      </section>
      <p v-if="ui.summary" class="gain">+{{ gain }} memory cells</p>
      <small v-if="ui.summary?.kept" class="kept">{{ ui.summary.kept }} of them from antigens you did not spend</small>
      <div class="start-row">
        <button @click="game.start()">Play again <kbd>Enter</kbd></button>
        <button @click="game.go('menu')">Title and bone marrow <kbd>T</kbd></button>
      </div>
    </div>
  </div>
  <div v-else-if="(ui.phase === 'dead' || ui.phase === 'won') && !ui.clip" key="end" class="overlay end">
    <div class="panel center">
      <small class="caps">{{ outcome === 'won' ? 'Finis' : 'Specimen lost' }}</small>
      <figure class="hero" :class="{ fallen: outcome === 'dead' }"><img :src="ui.icons.player" alt="" /></figure>
      <h2>{{ outcome === 'won' ? 'Infection cleared' : 'The infection won' }}</h2>
      <p class="lead">
        <template v-if="outcome === 'won'">You cleared all {{ counts[ui.floorsTotal] }} areas, from the throat to the {{ route[route.length - 1]!.name.toLowerCase() }}.</template>
        <template v-else>You fell in the {{ ui.floorName.toLowerCase() }}, {{ ui.plate }} of {{ numerals[ui.floorsTotal - 1] }}.</template>
        {{ ui.kills }} germs destroyed.
      </p>
      <div v-if="ui.summary" class="summary">
        <p>{{ ui.summary.rooms }} rooms cleared · {{ ui.summary.queens }} {{ ui.summary.queens === 1 ? 'queen' : 'queens' }} beaten · severity {{ STAGES[ui.stage - 1]!.numeral }}</p>
        <p class="gain">+{{ gain }} memory cells</p>
        <small v-if="ui.summary.kept" class="kept">{{ ui.summary.kept }} of them from antigens you did not spend</small>
        <p v-if="ui.summary.immunity.length" class="note">New immunity: {{ ui.summary.immunity.join(', ') }}. You will hit them 20% harder from now on.</p>
        <p v-if="ui.summary.unlocked" class="note stamp">Severity {{ ui.summary.unlocked }} unlocked.</p>
      </div>
      <div class="start-row">
        <button class="primary" @click="game.start()">Play again <kbd>Enter</kbd></button>
        <button @click="game.go('menu')">Title and bone marrow <kbd>T</kbd></button>
      </div>
    </div>
  </div>
  </Transition>
</template>

<style>
/* A vintage medical plate: cream paper, sepia ink, a dusty red and an ochre. */
:root { --ink: #3a2a1e; --paper: #efe4cc; --light: #fbf4e2; --red: #b5544a; --ochre: #c9973a; --rule: 1.5px solid var(--ink); }
* { box-sizing: border-box; }
html, body, #app { height: 100%; margin: 0; }
body {
  overflow: hidden;
  background: var(--paper);
  color: var(--ink);
  font: 400 16px/1.4 Georgia, 'Times New Roman', serif;
  user-select: none;
}
.stage { position: fixed; inset: 0; }
.stage canvas { display: block; }
h1, h2, h3, p, figure { margin: 0; }
h1 { font-size: clamp(48px, 10vw, 84px); font-weight: 400; letter-spacing: 10px; line-height: 1; text-transform: uppercase; }
h2 { font-size: 30px; font-weight: 400; line-height: 1.15; }
h3 { font-size: 19px; font-weight: 700; line-height: 1.2; }
small { font-size: 12px; }
em, i { font-style: italic; }
img { display: block; }
.caps { text-transform: uppercase; letter-spacing: 2.5px; font-size: 11.5px; }

button {
  font: inherit;
  color: var(--ink);
  background: var(--light);
  border: var(--rule);
  border-radius: 2px;
  padding: 8px 16px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
  box-shadow: 3px 3px 0 rgba(58, 42, 30, 0.25);
  transition: background-color 0.16s, color 0.16s, border-color 0.16s, opacity 0.2s, transform 0.09s, box-shadow 0.09s;
}
button img { width: 18px; height: 18px; }
/* A key cap: which key does what this button does. */
kbd { font: 700 10.5px/1 Georgia, serif; letter-spacing: 0.5px; padding: 3px 5px 2px; border: 1px solid currentColor; border-radius: 3px; opacity: 0.7; background: rgba(251, 244, 226, 0.14); text-transform: none; }
button:disabled kbd { opacity: 0.4; }
button:hover:not(:disabled) { background: var(--ink); color: var(--light); transform: translate(-1px, -1px); box-shadow: 4px 4px 0 rgba(58, 42, 30, 0.25); }
button:active:not(:disabled) { transform: translate(2px, 2px); box-shadow: 1px 1px 0 rgba(58, 42, 30, 0.25); }
button:disabled { opacity: 0.45; cursor: default; }
button.primary { background: var(--ink); color: var(--light); padding: 10px 30px; font-size: 17px; letter-spacing: 2px; text-transform: uppercase; }
button.primary:hover:not(:disabled) { background: var(--red); }

/* ---- HUD ---- */
.hud { position: fixed; inset: 0; pointer-events: none; }
.vitals { position: absolute; left: 14px; top: 10px; display: grid; gap: 6px; }
.row { display: flex; align-items: center; gap: 14px; background: var(--light); border: var(--rule); padding: 9px 14px; box-shadow: 2px 2px 0 rgba(58, 42, 30, 0.2); }
.face { width: 46px; height: 46px; }
.hp-bar { position: relative; width: min(190px, 22vw); height: 16px; background: var(--light); border: var(--rule); overflow: hidden; }
/* Hatched fill, like engraved shading. */
.hp-fill, .hp-ghost { position: absolute; left: 0; top: 0; bottom: 0; }
.hp-fill { background: repeating-linear-gradient(135deg, rgba(58, 42, 30, 0.28) 0 1px, transparent 1px 4px), var(--red); transition: width 0.18s ease-out; }
/* The pale bar behind shows what was just lost, then catches up. */
.hp-ghost { background: #e7b9a6; transition: width 0.55s 0.28s ease-in; }
.hp-bar.low { animation: pulse 0.9s ease-in-out infinite; }
.bump { display: inline-block; animation: bump 0.28s ease-out; }
.hp-bar span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 11px; letter-spacing: 1px; color: var(--ink); text-shadow: 0 0 3px var(--light), 0 0 3px var(--light); }
.antigens { display: flex; align-items: center; gap: 6px; }
.antigens img { width: 20px; height: 20px; }
.antigens b { font-size: 19px; font-weight: 700; }
.antigens.big b { font-size: 28px; }
.antigens.big img { width: 28px; height: 28px; }

.area { position: absolute; left: 50%; top: 10px; transform: translateX(-50%); text-align: center; display: grid; justify-items: center; gap: 1px; width: max-content; max-width: 40vw; text-shadow: 0 0 3px var(--paper), 0 0 3px var(--paper), 0 0 6px var(--paper), 0 0 10px var(--paper); }
.area .plate { letter-spacing: 3.5px; font-size: 12.5px; }
.area em { font-size: 14px; opacity: 0.8; }
.area .alert { color: var(--red); font-style: italic; font-size: 13px; }
.boss { display: grid; justify-items: center; gap: 3px; margin-top: 4px; }
.boss span { font-size: 15px; }
.boss span i { opacity: 0.7; margin-left: 4px; }
.boss .form { display: inline-block; white-space: nowrap; font-style: normal; font-size: 10.5px; letter-spacing: 2px; text-transform: uppercase; margin-left: 10px; padding: 1px 7px 2px; border: 1.5px solid var(--ink); background: var(--red); color: var(--light); vertical-align: 2px; }
.boss .form.molting { background: var(--light); color: var(--red); animation: beacon 0.5s ease-in-out infinite; }
.boss-bar .notch { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--ink); }
.boss-bar, .shield-bar { width: min(420px, 38vw); background: var(--light); border: var(--rule); overflow: hidden; }
.boss-bar { height: 14px; position: relative; animation: unroll 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; transform-origin: center; }
.boss-fill, .boss-ghost { position: absolute; left: 0; top: 0; bottom: 0; }
.boss-fill { background: repeating-linear-gradient(135deg, rgba(58, 42, 30, 0.3) 0 1px, transparent 1px 4px), var(--red); transition: width 0.18s ease-out; }
.boss-ghost { background: #e7b9a6; transition: width 0.6s 0.3s ease-in; }
.strain .boss-bar { width: min(280px, 30vw); height: 11px; }
.strain .boss-fill { background: repeating-linear-gradient(135deg, rgba(58, 42, 30, 0.3) 0 1px, transparent 1px 4px), #7a4b6a; }
.strain span { font-size: 13.5px; }
.clock.protect { color: #3f6a4a; }
.clock.protect .clock-bar { height: 6px; }
.clock.protect .clock-bar div { background: #3f6a4a; }
.ward-bar { position: relative; width: min(260px, 30vw); height: 15px; background: var(--light); border: var(--rule); overflow: hidden; }
.ward-bar > div { position: absolute; left: 0; top: 0; bottom: 0; }
.ward-fill { background: repeating-linear-gradient(135deg, rgba(58, 42, 30, 0.28) 0 1px, transparent 1px 4px), #6f9a6a; transition: width 0.2s ease-out; }
.ward-bar span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 10.5px; font-style: normal; letter-spacing: 1px; color: var(--ink); text-shadow: 0 0 3px var(--light), 0 0 3px var(--light); }
.ward-bar.low { animation: pulse 0.7s ease-in-out infinite; }
.ward-bar.low .ward-fill { background-color: var(--red); }
.clock.survive { color: #5a2d5e; }
.clock.survive .clock-bar div { background: #7a4b6a; }
.shield-bar { position: relative; height: 13px; }
.shield-bar div { height: 100%; background: #a9bdcb; transition: width 0.2s ease-out; }
.shield-bar small { position: absolute; inset: 0; display: grid; place-items: center; font-size: 9.5px; letter-spacing: 2px; text-transform: uppercase; }
.shield-bar.broken small { color: var(--red); }
.shield-bar.pierced div { background: repeating-linear-gradient(120deg, #b9c6ee 0 6px, #dfe5f7 6px 12px); }
.shield-bar.pierced small { color: #34508f; letter-spacing: 1px; }

.clock { display: grid; justify-items: center; gap: 3px; margin-top: 5px; padding: 3px 14px 7px; color: var(--red); background: var(--light); border: var(--rule); box-shadow: 2px 2px 0 rgba(58, 42, 30, 0.25); }
.clock small { font-style: italic; font-size: 14px; font-weight: bold; }
.clock-bar { width: min(260px, 30vw); height: 9px; background: var(--light); border: var(--rule); overflow: hidden; }
.clock-bar div { height: 100%; background: var(--red); }
.clock.late { animation: tick 0.5s steps(2) infinite; }
@keyframes tick { 50% { opacity: 0.45; } }

/* Minimap: a tiny floor plan. Only rooms you have entered or seen a door to. */
.map { position: absolute; right: 14px; top: 12px; border: 1px solid rgba(58, 42, 30, 0.35); background: rgba(251, 244, 226, 0.6); }
.map i { position: absolute; width: 20px; height: 14px; border: 1.2px solid var(--ink); background: #cdb892; }
.map i.seen { background: transparent; border-style: dashed; }
.map i.shop { background: var(--ochre); }
.map i.boss { background: var(--red); }
.map i.seen.shop { opacity: 0.6; border-style: solid; }
.map i.seen.boss { border-style: solid; animation: beacon 1.1s ease-in-out infinite; z-index: 1; }
.map i.boss::after { content: ''; position: absolute; inset: 2px 4px; background: var(--light); clip-path: polygon(0 100%, 0 12%, 26% 55%, 50% 0, 74% 55%, 100% 12%, 100% 100%); }
@keyframes beacon { 50% { box-shadow: 0 0 0 4px rgba(181, 84, 74, 0.4); } }
.setting { display: grid; grid-template-columns: 6.5em auto 3.2em; align-items: center; gap: 12px; }
.setting span { text-align: right; }
.setting input { width: min(240px, 46vw); accent-color: var(--red); }
.setting b { min-width: 3.2em; text-align: left; font-variant-numeric: tabular-nums; }
.setting-hint { font-size: 13.5px; max-width: 420px; }
.build-list { display: grid; gap: 6px; justify-items: center; width: 100%; border-top: 1px solid rgba(58, 42, 30, 0.4); padding-top: 10px; }
.build-list ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 5px 6px; }
.build-list li { font-size: 12.5px; padding: 2px 9px; border: 1.5px solid #4f7a68; background: #e4efe6; border-radius: 3px; }
.build-list li.boost { border-color: #b98a2f; background: #f8e8bd; }
.credit { opacity: 0.6; letter-spacing: 0.5px; }
.map i.current { background: var(--ink); outline: 2px solid var(--ink); outline-offset: 2px; z-index: 1; }
.map i.current.shop { background: var(--ochre); }
.map i.current.boss { background: var(--red); }

.squad-bar { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); display: flex; gap: 6px; }
.squad-bar.static { position: static; transform: none; }
.slot { position: relative; width: 42px; height: 42px; border: 1px dashed rgba(58, 42, 30, 0.5); background: rgba(251, 244, 226, 0.5); display: grid; place-items: center; }
.slot.filled { border: var(--rule); background: var(--light); }
.slot.evolved { border: 2px solid var(--ochre); background: #fff3d2; box-shadow: 0 0 0 2px rgba(201, 151, 58, 0.3); }
.slot i.evo { background: var(--ochre); color: var(--ink); font-size: 11px; letter-spacing: 0; }
.evolves { display: block; margin-top: 5px; padding: 2px 6px; font-size: 12.5px; font-weight: 400; font-style: italic; color: var(--ink); background: #fbe6b0; border: 1px solid var(--ochre); }
.slot img { width: 34px; height: 34px; }
.slot i { position: absolute; right: -5px; bottom: -6px; padding: 0 4px; background: var(--ink); color: var(--light); font-size: 10px; font-style: normal; letter-spacing: 1px; }

/* Screen washes */
.hurt { position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at center, transparent 50%, rgba(181, 84, 74, 0.6)); animation: wash 0.4s ease-out forwards; z-index: 1; }
.fade { position: fixed; inset: 0; pointer-events: none; background: var(--ground, var(--paper)); animation: wash 0.3s ease-out forwards; z-index: 1; }
/* Walking through a door slides the old page off the way you came in from. */
.fade.n, .fade.e, .fade.s, .fade.w { animation: leaf 0.42s cubic-bezier(0.3, 0.6, 0.2, 1) forwards; box-shadow: 0 0 40px rgba(58, 42, 30, 0.35); }
.fade.n { --to: translateY(100%); }
.fade.s { --to: translateY(-100%); }
.fade.e { --to: translateX(-100%); }
.fade.w { --to: translateX(100%); }
.flash { position: fixed; inset: 0; pointer-events: none; background: var(--light); animation: wash 0.5s ease-out forwards; opacity: 0; z-index: 1; }
.cine { position: fixed; inset: 0; pointer-events: none; z-index: 1; box-shadow: inset 0 0 22vmin 6vmin rgba(58, 42, 30, 0.5); }
.slow-enter-active { transition: opacity 0.7s ease-out; }
.slow-leave-active { transition: opacity 0.9s ease-in; }
.slow-enter-from, .slow-leave-to { opacity: 0; }
.clipwrap-enter-active { transition: opacity 0.4s ease-out; }
.clipwrap-leave-active { transition: opacity 0.35s ease-in; }
.clipwrap-enter-from, .clipwrap-leave-to { opacity: 0; }
@keyframes wash { from { opacity: 1; } to { opacity: 0; } }

/* Along the bottom, clear of the plate title and the boss bars. */
.toast { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); box-shadow: 2px 3px 0 rgba(58, 42, 30, 0.2); width: max-content; max-width: calc(100vw - 28px); text-align: center; background: var(--light); border: var(--rule); padding: 6px 16px; font-style: italic; z-index: 3; }

/* Boss title card */
.intro { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; text-align: center; background: var(--light); border: var(--rule); outline: 1px solid var(--ink); outline-offset: 4px; padding: 16px 34px; max-width: min(520px, calc(100vw - 40px)); pointer-events: none; animation: card 2.6s ease-in-out forwards; }
.chapter { position: fixed; inset: 0; z-index: 4; display: grid; place-items: center; padding: 22px; background: var(--wash); overflow: hidden; cursor: pointer; }
.chapter::before { content: ''; position: absolute; inset: 14px; border: var(--rule); outline: 1px solid var(--ink); outline-offset: 5px; pointer-events: none; }
.chapter::after { content: ''; position: absolute; left: 14px; right: 14px; bottom: 14px; height: 10px; background: var(--wall); border-top: var(--rule); pointer-events: none; }
.chapter-page { display: grid; justify-items: center; gap: 10px; text-align: center; max-width: 620px; animation: settle 0.7s 0.2s ease-out both; }
.chapter-plate { font-size: clamp(17px, 2.4vw, 22px); letter-spacing: 6px; text-transform: uppercase; color: var(--red); margin-top: 6px; }
.chapter-plate span { color: var(--ink); opacity: 0.55; letter-spacing: 3px; font-size: 0.75em; }
.chapter h2 { font-size: clamp(44px, 9vw, 92px); letter-spacing: clamp(4px, 1vw, 10px); text-transform: uppercase; line-height: 1; font-weight: 400; padding-bottom: 14px; border-bottom: 6px solid var(--wall); }
.chapter-blurb { font-style: italic; font-size: clamp(16px, 2.2vw, 20px); max-width: 30em; }
.route { list-style: none; display: flex; align-items: flex-start; gap: 0; margin: 14px 0 4px; padding: 0; }
.route li { display: grid; justify-items: center; gap: 5px; width: min(132px, calc(620px / var(--stops, 3)), calc(88vw / var(--stops, 3))); position: relative; font-size: 13px; letter-spacing: 1.5px; text-transform: uppercase; opacity: 0.45; }
.route li + li::before { content: ''; position: absolute; top: 15px; right: calc(50% + 19px); width: calc(100% - 38px); border-top: 1.5px dashed var(--ink); }
.route li.done + li::before { border-top-style: solid; }
.route i { width: 30px; height: 30px; display: grid; place-items: center; border: 1.5px solid var(--ink); border-radius: 50%; font-style: normal; font-size: 12px; letter-spacing: 0; background: var(--light); }
.route.long li { font-size: 10px; letter-spacing: 0.4px; }
.route li.done { opacity: 0.8; }
.route li.here { opacity: 1; font-weight: 700; color: var(--red); }
.route li.here i { background: var(--red); color: var(--light); border-color: var(--ink); box-shadow: 0 0 0 4px rgba(181, 84, 74, 0.25); animation: beacon 1.1s ease-in-out infinite; }
.chapter-note { font-size: 14.5px; }
/* The figure on an area's title page: you arriving, and three of the germs that live there. */
.chapter-fig { display: flex; align-items: flex-end; justify-content: center; gap: clamp(14px, 3.4vw, 38px); margin: 6px 0 4px; padding: 14px 32px 10px; background: var(--light); border: var(--rule); box-shadow: 3px 4px 0 rgba(58, 42, 30, 0.2); }
.chapter-fig img { display: block; height: clamp(46px, 9vh, 76px); width: auto; }
.chapter-fig .cf-you { align-self: center; animation: cf-roll 1s 0.5s cubic-bezier(0.2, 0.8, 0.3, 1) both; }
.chapter-fig .cf-arrow { align-self: center; width: clamp(22px, 5vw, 52px); border-top: 1.5px dashed var(--ink); opacity: 0.55; transform-origin: left; animation: unroll 0.5s 0.8s both; }
.chapter-fig figure { display: grid; justify-items: center; gap: 4px; margin: 0; animation: pop 0.5s var(--d) both; }
.chapter-fig figure img { animation: cf-bob 1.8s calc(var(--d) + 0.5s) ease-in-out infinite; }
.chapter-fig figcaption { font-style: italic; font-size: 13.5px; white-space: nowrap; }
.chapter-fig.breath { animation: cf-breath 3.2s ease-in-out infinite; }
.chapter-fig.beat { animation: cf-beat 1.1s ease-in-out infinite; }
.chapter-fig.red-zone { box-shadow: 3px 4px 0 rgba(58, 42, 30, 0.2), inset 0 0 26px rgba(181, 84, 74, 0.45); }
@keyframes cf-roll { from { opacity: 0; transform: translateX(-70px) rotate(-300deg); } }
@keyframes cf-bob { 50% { transform: translateY(-5px) rotate(4deg); } }
@keyframes cf-breath { 50% { transform: translateX(10px) scale(1.02); } }
@keyframes cf-beat { 12% { transform: scale(1.035); } 24% { transform: scale(1); } 36% { transform: scale(1.02); } 48% { transform: scale(1); } }
.chapter-skip { letter-spacing: 2.5px; text-transform: uppercase; font-size: 10.5px; opacity: 0.5; margin-top: 8px; }
.page-enter-active { animation: page-in 0.45s cubic-bezier(0.2, 0.7, 0.2, 1) both; }
.page-leave-active { animation: page-out 0.5s cubic-bezier(0.6, 0, 0.8, 0.4) both; }
@keyframes page-in { from { clip-path: inset(0 0 0 100%); } to { clip-path: inset(0 0 0 0); } }
@keyframes page-out { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 100% 0 0); } }
@keyframes settle { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .page-enter-active, .page-leave-active, .chapter-page { animation-duration: 0.01s; animation-delay: 0s; } }
.intro small { letter-spacing: 3px; text-transform: uppercase; display: block; animation: settle 0.5s 0.15s ease-out backwards; }
.intro hr { border: 0; border-top: var(--rule); margin: 0 auto 8px; width: 100%; animation: rule 0.7s 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.intro h2 { font-size: 38px; letter-spacing: 3px; text-transform: uppercase; margin: 2px 0 6px; color: var(--red); animation: announce 0.8s 0.1s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.intro p { font-style: italic; animation: settle 0.5s 0.45s ease-out backwards; }
@keyframes card { 0% { opacity: 0; transform: translate(-50%, -44%) scale(0.94); } 9%, 84% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -56%) scale(1.03); } }
@keyframes announce { from { opacity: 0; letter-spacing: 16px; } }
@keyframes rule { from { width: 0; opacity: 0; } }
@keyframes leaf { from { transform: none; opacity: 1; } 80% { opacity: 1; } to { transform: var(--to); opacity: 0; } }
@keyframes bump { from { transform: scale(1.45); color: var(--red); } }
@keyframes pulse { 50% { box-shadow: 0 0 0 4px rgba(181, 84, 74, 0.45); } }
@keyframes unroll { from { transform: scaleX(0); opacity: 0; } }
@keyframes pop { from { transform: scale(0.2); opacity: 0; } 60% { transform: scale(1.18); opacity: 1; } }
@keyframes deal { from { opacity: 0; transform: translateY(16px) rotate(-1.2deg); } }
@keyframes rise { from { opacity: 0; transform: translateY(12px); } }
@keyframes from-left { from { opacity: 0; transform: translateX(-40px); } }
@keyframes from-right { from { opacity: 0; transform: translateX(40px); } }
@keyframes from-top { from { opacity: 0; transform: translate(-50%, -30px); } }
@keyframes from-bottom { from { opacity: 0; transform: translate(-50%, 40px); } }
@keyframes toast-in { from { opacity: 0; transform: translate(-50%, 12px); } }
@keyframes toast-out { to { opacity: 0; transform: translate(-50%, -8px); } }
@keyframes stamp { from { opacity: 0; transform: scale(1.6) rotate(-4deg); } 60% { opacity: 1; transform: scale(0.96) rotate(-1deg); } }

.xp { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 2px 8px; max-width: 250px; }
.xp-bar { height: 7px; background: var(--light); border: 1px solid var(--ink); overflow: hidden; }
.xp-bar div { height: 100%; background: var(--ochre); transition: width 0.25s ease-out; }
.xp em { grid-column: 1 / -1; font-size: 12.5px; color: var(--red); font-weight: 700; animation: tick 1s steps(2) infinite; }
.xp.ready .xp-bar { box-shadow: 0 0 0 3px rgba(201, 151, 58, 0.4); }
.dread { position: fixed; inset: 0; pointer-events: none; z-index: 1; box-shadow: inset 0 0 26vmin 2vmin rgba(110, 20, 28, 0.5); animation: dread 3.2s ease-in-out infinite; }
@keyframes dread { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }
.danger { position: fixed; inset: 0; pointer-events: none; z-index: 1; box-shadow: inset 0 0 18vmin 3vmin rgba(181, 84, 74, 0.55); animation: throb 0.9s ease-in-out infinite; }
@keyframes throb { 50% { opacity: 0.45; } }
.mutate { max-width: 860px; }

/* The chain counter: grows and reddens as kills pile up. */
.combo { position: fixed; right: 18px; top: 46%; z-index: 1; pointer-events: none; display: grid; justify-items: end; line-height: 1; color: var(--ink); }
.combo b { display: inline-block; font-size: 38px; font-style: italic; animation: bump 0.2s ease-out; text-shadow: 0 0 6px var(--paper), 0 0 6px var(--paper); }
.combo.hot b { font-size: 50px; color: var(--ochre); -webkit-text-stroke: 1px var(--ink); }
.combo.wild b { font-size: 64px; color: var(--red); }
.combo small { opacity: 0.7; }
/* A rubber stamp slammed on the page for the big moments. */
.stamp-word { position: fixed; left: 50%; top: 30%; z-index: 3; pointer-events: none; white-space: nowrap; padding: 6px 26px 4px; font-size: clamp(28px, 5.4vw, 60px); font-weight: 700; letter-spacing: clamp(3px, 0.8vw, 9px); text-transform: uppercase; color: var(--red); border: 5px double var(--red); border-radius: 6px; background: rgba(251, 244, 226, 0.6); animation: slam 1.5s cubic-bezier(0.2, 0.9, 0.2, 1) forwards; }
@keyframes slam { 0% { opacity: 0; transform: translate(-50%, -50%) rotate(-7deg) scale(3); } 12% { opacity: 1; transform: translate(-50%, -50%) rotate(-7deg) scale(0.94); } 18% { transform: translate(-50%, -50%) rotate(-7deg) scale(1.04); } 24%, 78% { opacity: 1; transform: translate(-50%, -50%) rotate(-7deg) scale(1); } 100% { opacity: 0; transform: translate(-50%, -62%) rotate(-7deg) scale(1.05); } }

/* ---- the banner before a queen ---- */
.versus { position: fixed; inset: 0; z-index: 4; overflow: hidden; cursor: pointer; background: var(--ink); }
.vs-side { position: absolute; inset: 0; }
.vs-bg { position: absolute; inset: 0; }
.vs-you { clip-path: polygon(0 0, 59% 0, 41% 100%, 0 100%); animation: vs-left 0.42s cubic-bezier(0.2, 0.85, 0.25, 1) backwards; }
.vs-her { clip-path: polygon(59% 0, 100% 0, 100% 100%, 41% 100%); animation: vs-right 0.42s cubic-bezier(0.2, 0.85, 0.25, 1) backwards; }
/* Engraver's hatching, drifting, so both halves feel in motion. */
.vs-you .vs-bg { background: repeating-linear-gradient(115deg, rgba(58, 42, 30, 0.07) 0 2px, transparent 2px 13px), var(--light); background-size: 200% 200%; animation: vs-drift 6s linear infinite; }
.vs-her .vs-bg { background: repeating-linear-gradient(115deg, rgba(42, 21, 18, 0.2) 0 2px, transparent 2px 13px), radial-gradient(ellipse at 70% 45%, #c4645a, #8f3f37 75%); background-size: 200% 200%, 100% 100%; animation: vs-drift 6s linear infinite reverse; }
.vs-who { position: absolute; top: 46%; display: grid; justify-items: center; gap: clamp(8px, 2vh, 18px); width: 44%; transform: translateY(-50%); text-align: center; }
.vs-you .vs-who { left: 3%; animation: vs-in-left 0.6s 0.12s cubic-bezier(0.2, 0.9, 0.25, 1.1) backwards; }
.vs-her .vs-who { right: 3%; animation: vs-in-right 0.6s 0.2s cubic-bezier(0.2, 0.9, 0.25, 1.1) backwards; color: var(--light); }
.versus figure { width: min(30vw, 40vh, 300px); aspect-ratio: 1; display: grid; place-items: center; }
.versus figure img { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(5px 8px 0 rgba(42, 21, 18, 0.28)); animation: vs-float 2.6s ease-in-out infinite; }
.vs-her figure img { animation: vs-loom 2.2s ease-in-out infinite; }
.vs-name { display: grid; gap: 3px; justify-items: center; }
.vs-name small { opacity: 0.75; }
.vs-name b { white-space: nowrap; font-size: clamp(22px, 4.2vw, 58px); font-weight: 400; letter-spacing: clamp(2px, 0.6vw, 8px); text-transform: uppercase; line-height: 1; animation: announce 0.7s 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.vs-you .vs-name b { font-size: clamp(20px, 3.6vw, 48px); }
.vs-name i { font-size: clamp(14px, 1.9vw, 19px); opacity: 0.9; }
.vs-slash { position: absolute; inset: 0; background: var(--ink); clip-path: polygon(58.4% 0, 59.6% 0, 41.6% 100%, 40.4% 100%); animation: settle 0.3s 0.2s backwards; }
.vs-mark { position: absolute; left: 50%; top: 46%; width: clamp(84px, 13vw, 150px); aspect-ratio: 1; margin: calc(clamp(84px, 13vw, 150px) / -2) 0 0 calc(clamp(84px, 13vw, 150px) / -2); display: grid; place-items: center; border-radius: 50%; background: var(--light); border: 3px solid var(--ink); outline: 1.5px solid var(--ink); outline-offset: -9px; box-shadow: 4px 6px 0 rgba(42, 21, 18, 0.35); transform: rotate(-9deg); animation: vs-stamp 0.5s 0.42s cubic-bezier(0.2, 0.9, 0.25, 1.2) backwards; }
.vs-mark span { font-style: italic; font-size: clamp(18px, 3vw, 34px); color: var(--red); letter-spacing: 1px; }
.vs-fact { position: absolute; left: 50%; bottom: clamp(18px, 6vh, 56px); transform: translateX(-50%); width: max-content; max-width: min(640px, calc(100vw - 36px)); text-align: center; font-style: italic; font-size: clamp(15px, 2vw, 19px); background: var(--light); border: var(--rule); outline: 1px solid var(--ink); outline-offset: 4px; padding: 9px 22px; animation: toast-in 0.45s 0.75s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.vs-leave-active { transition: opacity 0.3s 0.1s; }
.vs-leave-active .vs-you { transition: transform 0.36s cubic-bezier(0.6, 0, 0.8, 0.4); transform: translateX(-70%); }
.vs-leave-active .vs-her { transition: transform 0.36s cubic-bezier(0.6, 0, 0.8, 0.4); transform: translateX(70%); }
.vs-leave-active .vs-mark, .vs-leave-active .vs-fact, .vs-leave-active .vs-slash { transition: opacity 0.15s; opacity: 0; }
.vs-leave-to { opacity: 0; }
.vs-leave-from .vs-you, .vs-leave-from .vs-her { transform: none; }
@keyframes vs-left { from { transform: translateX(-100%); } }
@keyframes vs-right { from { transform: translateX(100%); } }
@keyframes vs-in-left { from { opacity: 0; transform: translate(-60%, -50%); } }
@keyframes vs-in-right { from { opacity: 0; transform: translate(60%, -50%); } }
@keyframes vs-stamp { from { opacity: 0; transform: rotate(-30deg) scale(2.4); } }
@keyframes vs-drift { to { background-position: 60px 0, 0 0; } }
@keyframes vs-float { 50% { transform: translateY(-7px); } }
@keyframes vs-loom { 50% { transform: scale(1.05) rotate(1.5deg); } }

/* ---- motion ---- */
/* The HUD arrives from the edges when a run starts and leaves the same way. */
.hud-enter-active .vitals { animation: from-left 0.5s 0.1s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.hud-enter-active .map { animation: from-right 0.5s 0.16s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.hud-enter-active .area { animation: from-top 0.5s 0.22s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.hud-enter-active .squad-bar { animation: from-bottom 0.5s 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.hud-enter-active { transition: opacity 0.6s; }
.hud-leave-active { transition: opacity 0.3s; }
.hud-leave-to { opacity: 0; }
.drop-enter-active { transition: opacity 0.3s, transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1); }
.drop-leave-active { transition: opacity 0.2s, transform 0.2s; }
.drop-enter-from { opacity: 0; transform: translateY(-10px); }
.drop-leave-to { opacity: 0; transform: translateY(-6px); }
.toast-enter-active { animation: toast-in 0.26s cubic-bezier(0.2, 0.8, 0.2, 1); }
.toast-leave-active { animation: toast-out 0.16s ease-in forwards; }
.slot img { animation: pop 0.4s cubic-bezier(0.2, 0.8, 0.2, 1); }
.slot i { animation: pop 0.45s 0.1s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.slot { transition: background-color 0.3s, border-color 0.3s; }
.map { transition: width 0.3s ease-out, height 0.3s ease-out; }
.map i { transition: left 0.3s ease-out, top 0.3s ease-out, background-color 0.3s, outline-color 0.3s; animation: pop 0.35s ease-out; }
/* Menus: the backdrop fades, the sheet settles into place, and what is on it follows in order. */
.sheet-enter-active { transition: opacity 0.28s ease-out; }
.sheet-enter-active .panel { transition: transform 0.42s cubic-bezier(0.2, 0.9, 0.25, 1.12); }
.sheet-enter-from { opacity: 0; }
.sheet-enter-from .panel { transform: translateY(22px) scale(0.965); }
.sheet-leave-active { transition: opacity 0.2s ease-in; pointer-events: none; }
.sheet-leave-active .panel { transition: transform 0.2s ease-in; }
.sheet-leave-to { opacity: 0; }
.sheet-leave-to .panel { transform: translateY(-12px) scale(0.985); }
.sheet-enter-active .panel.center > * { animation: rise 0.45s ease-out backwards; animation-delay: calc(var(--d, 0s) + 0.06s); }
.sheet-enter-active .panel.center > :nth-child(2) { animation-delay: calc(var(--d, 0s) + 0.1s); }
.sheet-enter-active .panel.center > :nth-child(3) { animation-delay: calc(var(--d, 0s) + 0.14s); }
.sheet-enter-active .panel.center > :nth-child(4) { animation-delay: calc(var(--d, 0s) + 0.18s); }
.sheet-enter-active .panel.center > :nth-child(5) { animation-delay: calc(var(--d, 0s) + 0.22s); }
.sheet-enter-active .panel.center > :nth-child(6) { animation-delay: calc(var(--d, 0s) + 0.26s); }
.sheet-enter-active .panel.center > :nth-child(n + 7) { animation-delay: calc(var(--d, 0s) + 0.3s); }
/* The end screen waits a beat, so the last moment of the fight can be seen. */
.overlay.end { --d: 0.75s; }
.overlay.end.sheet-enter-active, .overlay.end.sheet-enter-active .panel { transition-delay: 0.75s; }
.card, .ledger .row { animation: deal 0.42s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.card, .ledger .row { transition: opacity 0.3s, border-color 0.2s, box-shadow 0.2s, transform 0.2s; }
.card:hover:not(.sold) { transform: translateY(-3px); box-shadow: 3px 6px 0 rgba(58, 42, 30, 0.18); }
.pips i { transition: background-color 0.3s; }
.pips i.on { animation: pop 0.4s cubic-bezier(0.2, 0.8, 0.2, 1); }
.summary .gain { font-variant-numeric: tabular-nums; }
.summary .stamp { animation: stamp 0.5s 2s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; color: var(--red); font-weight: 700; }
/* Narrow windows: a smaller vitality panel, so it never reaches the title, clock or queen's bar. */
@media (max-width: 960px) {
  .vitals .row { padding: 7px 10px; gap: 9px; }
  .face { width: 36px; height: 36px; }
  .hp-bar { width: 17vw; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01s !important; animation-delay: 0s !important; transition-duration: 0.01s !important; transition-delay: 0s !important; }
}

/* ---- overlays ----
   Flex with margin:auto centres the panel when it fits and lets the overlay
   scroll from the top when it does not, so nothing is ever clipped. */
.overlay { position: fixed; inset: 0; display: flex; background: rgba(58, 42, 30, 0.42); padding: 18px; overflow: auto; z-index: 2; }
.panel { margin: auto; width: 100%; min-width: 0; background: var(--paper); border: var(--rule); outline: 1px solid var(--ink); outline-offset: 5px; padding: clamp(18px, 3vw, 30px); box-shadow: 6px 8px 0 rgba(58, 42, 30, 0.3); }
.panel.center { max-width: 580px; text-align: center; display: grid; gap: 14px; justify-items: center; }
.lead { font-size: 17px; }
.hint { font-size: 13.5px; font-style: italic; opacity: 0.8; }
.lineup { display: flex; align-items: flex-end; justify-content: center; gap: 10px; flex-wrap: wrap; }
.lineup figure { display: grid; justify-items: center; gap: 2px; }
.lineup img { width: 50px; height: 50px; }
.lineup figcaption { font-size: 11px; font-style: italic; }
.hero img { width: 92px; height: 92px; }
.hero.fallen img { transform: rotate(160deg); filter: grayscale(0.8); opacity: 0.7; }

.severity { display: grid; gap: 6px; justify-items: center; width: 100%; border-top: 1px solid rgba(58, 42, 30, 0.4); border-bottom: 1px solid rgba(58, 42, 30, 0.4); padding: 10px 0; }
.severity p { font-size: 14px; font-style: italic; min-height: 2.8em; max-width: 46ch; }
.severity p b { font-style: normal; }
.steps { display: flex; gap: 6px; }
.steps button { min-width: 48px; padding: 6px 0 5px; box-shadow: none; letter-spacing: 1px; flex-direction: column; gap: 3px; }
.steps kbd { font-size: 9px; padding: 2px 4px 1px; }
.steps button.on { background: var(--red); color: var(--light); border-color: var(--ink); transform: translateY(-2px); box-shadow: 0 3px 0 rgba(58, 42, 30, 0.3); }
.swap { animation: settle 0.3s ease-out; }
.start-row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; align-items: center; }
.immune { display: flex; gap: 18px; justify-content: center; flex-wrap: wrap; }
.immune figure { display: grid; justify-items: center; gap: 2px; opacity: 0.35; filter: grayscale(1); }
.immune figure.known { opacity: 1; filter: none; }
.immune img { width: 40px; height: 40px; object-fit: contain; }
.immune figcaption { font-size: 11px; font-style: italic; }
/* The severity V plate. */
.panel.laurel { position: relative; max-width: 760px; gap: 9px; padding-block: 18px 16px; background: var(--light); outline-offset: 7px; box-shadow: 0 0 0 12px var(--paper), 0 0 0 13.5px var(--ink), 8px 12px 0 13px rgba(58, 42, 30, 0.3); }
.panel.laurel .grand { font-size: clamp(28px, 4.6vw, 44px); line-height: 1.05; margin: 0; letter-spacing: 0.5px; }
.panel.laurel .lead { max-width: 56ch; margin: 0; }
.cleared { position: absolute; top: 22px; right: 18px; transform: rotate(11deg); padding: 3px 12px 4px; border: 3px double var(--red); color: var(--red); font-size: 19px; letter-spacing: 5px; text-transform: uppercase; opacity: 0.85; animation: stamp-in 0.5s cubic-bezier(0.2, 1.4, 0.4, 1) 1.5s backwards; }
@keyframes stamp-in { from { opacity: 0; transform: rotate(11deg) scale(2.4); } }
.trophies { list-style: none; margin: 4px 0 0; padding: 0; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; width: 100%; }
.trophies li { display: grid; justify-items: center; gap: 1px; font-size: 12.5px; line-height: 1.2; animation: rise 0.4s ease-out backwards; animation-delay: calc(1s + var(--i) * 0.09s); }
.trophies figure { position: relative; margin: 0 0 3px; width: 100%; max-width: 64px; aspect-ratio: 1; border: var(--rule); background: var(--paper); display: grid; place-items: center; }
.trophies img { width: 88%; height: 88%; object-fit: contain; filter: grayscale(0.55); opacity: 0.85; }
.trophies figure::after { content: ''; position: absolute; inset: 8%; background: linear-gradient(to top right, transparent calc(50% - 1.5px), var(--red) calc(50% - 1.5px), var(--red) calc(50% + 1.5px), transparent calc(50% + 1.5px)); }
.trophies i { opacity: 0.7; font-size: 11.5px; }
.tally { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); width: 100%; margin: 2px 0 0; border-top: var(--rule); border-bottom: var(--rule); }
.tally div { padding: 6px 4px 7px; }
.tally div + div { border-left: 1px solid rgba(58, 42, 30, 0.35); }
.tally dt { font-size: 10.5px; letter-spacing: 2px; text-transform: uppercase; opacity: 0.75; }
.tally dd { margin: 2px 0 0; font-size: clamp(20px, 3.2vw, 28px); font-variant-numeric: tabular-nums; }
.lineup { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
.share { display: grid; gap: 7px; justify-items: center; width: 100%; padding: 10px 14px 8px; background: var(--paper); border: 1.5px dashed var(--ink); }
.share pre { margin: 0; width: 100%; padding: 10px 12px; text-align: left; white-space: pre-wrap; word-break: break-word; font: 13px/1.45 ui-monospace, 'SF Mono', Menlo, Consolas, monospace; background: var(--light); border: 1px solid rgba(58, 42, 30, 0.45); user-select: all; }
.share .hint { margin: 0; font-size: 13px; font-style: italic; opacity: 0.8; min-height: 1.4em; }
a.button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 8px 16px; border: var(--rule); border-radius: 2px; background: var(--light); color: var(--ink); font: inherit; text-decoration: none; white-space: nowrap; box-shadow: 3px 3px 0 rgba(58, 42, 30, 0.25); transition: background-color 0.16s, color 0.16s, transform 0.09s, box-shadow 0.09s; }
a.button:hover { background: var(--ink); color: var(--light); transform: translate(-1px, -1px); box-shadow: 4px 4px 0 rgba(58, 42, 30, 0.25); }
@media (max-width: 620px) {
  .trophies { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .tally { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tally div:nth-child(3) { border-left: 0; }
  .tally div:nth-child(n + 3) { border-top: 1px solid rgba(58, 42, 30, 0.35); }
  .cleared { position: static; transform: rotate(-3deg); }
}
.summary { display: grid; gap: 4px; width: 100%; border-top: 1px solid rgba(58, 42, 30, 0.4); border-bottom: 1px solid rgba(58, 42, 30, 0.4); padding: 10px 0; font-size: 14px; }
.summary .gain { font-size: 22px; color: var(--red); }
.summary .note { font-style: italic; }

.shop { max-width: 980px; display: grid; gap: clamp(12px, 2vw, 20px); }
.shop header, .shop footer { display: flex; justify-content: space-between; align-items: center; gap: 12px 16px; flex-wrap: wrap; }
.shop header { border-bottom: var(--rule); padding-bottom: 12px; }
.shop header em { font-size: 14px; }
.offers { display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 12px; }
.card { min-width: 0; background: var(--light); border: var(--rule); padding: 14px; display: grid; gap: 8px; grid-template-rows: auto auto 1fr auto; }
.card.sold { opacity: 0.45; }
/* Offer cards (lymph node and mutations) share one skeleton of four rows: band, picture and
   name, what it does, and the button. Everything else is in the tooltip. The rows are shared across
   the whole line of cards (subgrid), so every part sits level with its neighbours. */
.offers { grid-auto-rows: auto; }
.card.offer { --tone: var(--ink); --tint: #e9e4d6; position: relative; grid-row: span 4; grid-template-rows: subgrid; row-gap: 9px; padding: 0 14px 14px; border: 2px solid var(--tone); }
.band { margin: 0 -14px; height: 28px; padding: 0 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: var(--tone); color: var(--light); white-space: nowrap; overflow: hidden; }
.band b { text-transform: uppercase; letter-spacing: 1.8px; font-size: 11px; }
.band span { font-size: 11.5px; font-style: italic; opacity: 0.92; }
.offer .card-top { display: block; container-type: inline-size; }
.top-in { display: grid; grid-template-columns: 52px minmax(0, 1fr); align-items: center; gap: 10px; }
.offer .top-in img, .helix { width: 52px; height: 52px; box-sizing: border-box; background: var(--tint); border: 1.5px solid var(--tone); border-radius: 6px; padding: 3px; }
.offer .top-in h3 { font-size: 17.5px; line-height: 1.15; }
.helix { display: grid; place-items: center; font-size: 19px; letter-spacing: 1px; color: var(--tone); padding: 0; }
.offer .desc { align-self: start; min-height: 2.5em; }
/* The tooltip: what this means for your squad, and the biology behind it. Shown on hover or keyboard focus. */
.tip { position: absolute; left: 50%; bottom: calc(100% + 10px); z-index: 5; width: max(100%, 230px); max-width: 300px; transform: translate(-50%, 6px); display: grid; gap: 4px; padding: 9px 12px; background: var(--ink); color: var(--light); border-radius: 4px; box-shadow: 3px 4px 0 rgba(58, 42, 30, 0.3); font-size: 13px; line-height: 1.35; text-align: left; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.16s, transform 0.16s, visibility 0.16s; }
.tip::after { content: ''; position: absolute; left: 50%; top: 100%; margin-left: -7px; border: 7px solid transparent; border-top-color: var(--ink); }
.tip b { font-weight: 700; }
.tip i { opacity: 0.88; }
.card:hover > .tip, .card:focus-visible > .tip, .row:hover > .tip, .row:focus-visible > .tip { opacity: 1; visibility: visible; transform: translate(-50%, 0); transition-delay: 0.12s; }
.card:focus-visible, .row:focus-visible { outline: 2px solid var(--red); outline-offset: 2px; }
.ledger .row { position: relative; }
/* In the bone marrow list the tooltip sits in the row's own empty middle, so it never hides the row above. */
.ledger .row > .tip { left: auto; right: 176px; bottom: auto; top: 50%; width: min(300px, 46%); transform: translate(8px, -50%); }
.ledger .row:hover > .tip, .ledger .row:focus-visible > .tip { transform: translate(0, -50%); }
.ledger .row > .tip::after { left: 100%; top: 50%; margin: -7px 0 0; border-color: transparent; border-left-color: var(--ink); }
.keys { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 16px; font-size: 13.5px; }
.keys li { display: inline-flex; align-items: center; gap: 5px; }
.keys kbd { opacity: 1; background: var(--light); }
.kept { display: block; font-style: italic; font-size: 12.5px; opacity: 0.75; margin-top: -4px; }
.keys li.link { cursor: pointer; text-decoration: underline; text-decoration-color: rgba(58, 42, 30, 0.4); text-underline-offset: 3px; }
.offer button { align-self: end; }
/* A narrow card stacks the picture over the name. Every card in a row is the same width, so they all do it together. */
@container (max-width: 172px) {
  .top-in { grid-template-columns: minmax(0, 1fr); gap: 6px; align-items: start; }
}
.offer.cell { --tone: #4f6478; --tint: #e3e9ec; background: #f4f3ea; }
.offer.cell.new .band b::before { content: '✦ '; }
.offer.cell.more { --tone: #73889b; }
.offer.cell.clone { --tone: #7a4b6a; --tint: #eadde4; background: #f5eef0; }
.offer.cell.full { --tone: #8d857a; }
.offer.boost { --tone: #b98a2f; --tint: #f6e6bd; background: #fcf3da; }
.offer.boost .band { color: var(--ink); background: #dcb565; }
.offer.gene { --tone: #4f7a68; --tint: #dcebe3; background: #f1f5ec; cursor: pointer; }
.offer.gene:hover { box-shadow: 0 0 0 2px var(--tone), 3px 6px 0 rgba(58, 42, 30, 0.18); }
.ledger { display: grid; gap: 8px; }
.ledger .row { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto; align-items: center; gap: 6px 14px; background: var(--light); border: var(--rule); padding: 9px 14px; }
.ledger .row img { width: 46px; height: 46px; }
.ledger .row h3 { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ledger .row .desc { font-size: 14.5px; }
.ledger .row .why { font-size: 13px; }
.ledger .row button { min-width: 150px; white-space: nowrap; }
.pips { display: inline-flex; gap: 4px; }
.pips i { width: 9px; height: 9px; border: 1.5px solid var(--ink); border-radius: 50%; }
.pips i.on { background: var(--red); }
@media (max-width: 560px) { .ledger .row { grid-template-columns: 40px minmax(0, 1fr); } .ledger .row img { width: 40px; height: 40px; } .ledger .row button { grid-column: 1 / -1; } }
/* The name sits beside the portrait when there is room and drops below it when there is not. */
.card-top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.card-top img { width: 54px; height: 54px; flex: none; }
.card-top div { flex: 1 1 112px; min-width: 0; }
.kind { display: block; text-transform: uppercase; font-size: 10.5px; letter-spacing: 1.5px; white-space: nowrap; }
.desc { color: var(--red); font-weight: 700; line-height: 1.25; }
.why { font-size: 13.5px; font-style: italic; line-height: 1.35; }
.card button { width: 100%; }
.build { display: flex; align-items: center; gap: 12px 18px; flex-wrap: wrap; }
.stats { list-style: none; margin: 0; padding: 0; display: flex; gap: 4px 14px; flex-wrap: wrap; font-size: 13px; font-style: italic; }
.actions { display: flex; gap: 12px; align-items: center; margin-left: auto; }

@media (max-width: 560px) {
  .slot { width: 34px; height: 34px; }
  .slot img { width: 26px; height: 26px; }
  .why { display: none; }
  .area em { display: none; }
}
</style>
