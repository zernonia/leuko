<script setup lang="ts">
// Short animated scenes, drawn from the game's own art: the opening before the first run
// and the ending after the last queen. Each scene moves on by itself; Space or a click
// moves on sooner and Esc skips the lot. The game waits behind.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ENEMIES, type EnemyId } from './game/data';
import { sound } from './game/audio';
import { ui } from './game/store';

const props = defineProps<{ clip: { id: 'opening' | 'ending'; queen?: string } }>();
const emit = defineEmits<{ done: [] }>();

interface Scene {
  id: string;
  time: number; // seconds on screen before it moves on by itself
  kicker: string;
  line: string;
  sub?: string;
}

// The queens are all bacteria that live on healthy people without harm. That is the opening.
const RESIDENTS = [
  { id: 'strep', name: 'Streptococcus', where: 'throat', x: 13, y: 36, s: 1 },
  { id: 'staph', name: 'Staphylococcus', where: 'nose and skin', x: 31, y: 60, s: 0.92 },
  { id: 'pneumo', name: 'Pneumococcus', where: 'nose', x: 50, y: 34, s: 0.86 },
  { id: 'coliq', name: 'E. coli', where: 'gut', x: 69, y: 60, s: 1 },
  { id: 'meningo', name: 'Meningococcus', where: 'nose and throat', x: 87, y: 36, s: 0.9 },
];
// Where the daughters land as the one that got in divides: 1, 2, 4, 8.
const DAUGHTERS = [
  { x: 43, y: 74, d: 2.5 },
  { x: 58, y: 80, d: 3.1 },
  { x: 36, y: 86, d: 3.1 },
  { x: 65, y: 70, d: 3.7 },
  { x: 28, y: 74, d: 3.7 },
  { x: 50, y: 90, d: 3.7 },
  { x: 73, y: 86, d: 3.7 },
];
const HORDE = [
  { x: 70, y: 30 },
  { x: 82, y: 44 },
  { x: 68, y: 56 },
  { x: 86, y: 68 },
  { x: 74, y: 76 },
  { x: 92, y: 26 },
  { x: 60, y: 40 },
];
const SQUAD = ['macrophage', 'neutrophil', 'bcell'];
const MEMORY = [
  { id: 'bcell', label: 'memory B cell' },
  { id: 'helper', label: 'memory T cell' },
  { id: 'bcell', label: 'memory B cell' },
  { id: 'helper', label: 'memory T cell' },
  { id: 'bcell', label: 'memory B cell' },
];

const OPENING: Scene[] = [
  { id: 'residents', time: 6.5, kicker: 'Before the infection', line: 'You have never been alone.', sub: 'Bacteria live in your nose, your throat and your gut by the trillion. Most of them never cause any trouble.' },
  { id: 'peace', time: 5, kicker: 'What they would tell you', line: '“We come in peace.”' },
  { id: 'breach', time: 7.5, kicker: 'Then, one day', line: 'One of them crosses the wall.', sub: 'A cold, a scratch, a tired week. Past the lining it finds warmth and food, and it starts to divide.' },
  { id: 'alarm', time: 7, kicker: 'The alarm goes out', line: 'You are one white blood cell.', sub: 'A leucocyte. Raise a squad and clear the infection area by area, before it reaches the brain.' },
];

const queen = computed(() => (props.clip.queen && props.clip.queen in ENEMIES ? ENEMIES[props.clip.queen as EnemyId] : null));
const scenes = computed<Scene[]>(() =>
  props.clip.id === 'opening'
    ? OPENING
    : [
        { id: 'falls', time: 5.5, kicker: 'The last chamber', line: `The ${queen.value?.name ?? 'queen'} falls.`, sub: 'Her colony breaks up without her. Your squad clears what is left.' },
        { id: 'fever', time: 7, kicker: 'Meanwhile, the whole body', line: 'The fever breaks.', sub: 'The heat was your own doing: the body turns its temperature up to slow invaders down. Now it can let go.' },
        { id: 'memory', time: 7.5, kicker: 'What stays behind', line: 'Your body remembers.', sub: 'A few of your cells live on as memory cells. If she ever comes back, they will know her on sight.' },
      ],
);

const n = ref(0);
const scene = computed(() => scenes.value[n.value]!);
let timer = 0;
let born = 0;

function arm() {
  window.clearTimeout(timer);
  born = performance.now();
  timer = window.setTimeout(next, scene.value.time * 1000);
  if (scene.value.id === 'alarm') sound.play('alarm', 0.7);
  else sound.play('page', 0.8, 0.9);
}
function finish() {
  window.clearTimeout(timer);
  emit('done');
}
function next() {
  if (n.value >= scenes.value.length - 1) return finish();
  n.value++;
  arm();
}
/** A key or a click moves on, once the scene has been up long enough to register. */
function tap() {
  if (performance.now() - born > 400) next();
}
const onKey = (e: KeyboardEvent) => {
  if (e.repeat) return;
  if (e.code === 'Escape') {
    e.preventDefault();
    finish();
  } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
    e.preventDefault();
    tap();
  }
};
onMounted(() => {
  window.addEventListener('keydown', onKey);
  arm();
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  window.clearTimeout(timer);
});

// The fever chart: degrees Celsius over the days of the infection.
const FEVER = [37, 37.2, 38.1, 38.9, 39.4, 39.1, 39.8, 39.6, 39.9, 39.2, 38.3, 37.6, 37.1, 37];
const feverPath = FEVER.map((t, i) => `${i ? 'L' : 'M'}${(60 + (i * 500) / (FEVER.length - 1)).toFixed(1)} ${(230 - (t - 36.5) * 55).toFixed(1)}`).join(' ');
const earned = computed(() => ui.summary?.earned ?? 0);
</script>

<template>
  <div class="clip" :class="'clip-' + clip.id" @pointerdown="tap">
    <Transition name="clipfade" mode="out-in">
      <div :key="scene.id" class="clip-scene" :class="'scene-' + scene.id">
        <div class="clip-stage">
          <!-- Opening 1: the residents, floating like specimens on a plate. -->
          <template v-if="scene.id === 'residents'">
            <figure v-for="(r, i) in RESIDENTS" :key="r.id" class="spec" :style="{ left: r.x + '%', top: r.y + '%', '--s': r.s, '--d': i * 0.3 + 's' }">
              <img :src="ui.portraits[r.id]" alt="" />
              <figcaption><b>{{ r.name }}</b><i>{{ r.where }}</i></figcaption>
            </figure>
          </template>

          <!-- Opening 2: all in a row, flags up. -->
          <template v-else-if="scene.id === 'peace'">
            <figure v-for="(r, i) in RESIDENTS" :key="r.id" class="spec polite" :style="{ left: 14 + i * 18 + '%', top: '52%', '--s': r.s * 0.9, '--d': i * 0.12 + 's' }">
              <i class="flag" />
              <img :src="ui.portraits[r.id]" alt="" />
            </figure>
            <div class="clip-stamp">(Probably.)</div>
          </template>

          <!-- Opening 3: one slips through the lining and divides. -->
          <template v-else-if="scene.id === 'breach'">
            <div class="inside" />
            <small class="caps side out">Outside</small>
            <small class="caps side in">Inside</small>
            <div class="wall left" />
            <div class="wall right" />
            <figure v-for="(r, i) in RESIDENTS.slice(1)" :key="r.id" class="spec polite small" :style="{ left: [10, 28, 72, 90][i] + '%', top: '20%', '--s': r.s * 0.62, '--d': '0s' }">
              <i class="flag" />
              <img :src="ui.portraits[r.id]" alt="" />
            </figure>
            <i class="flag dropped" />
            <img class="invader" :src="ui.portraits.strep" alt="" />
            <img v-for="(d, i) in DAUGHTERS" :key="i" class="daughter" :src="ui.portraits.strep" alt="" :style="{ left: d.x + '%', top: d.y + '%', '--d': d.d + 's', '--r': (i * 47) % 360 + 'deg' }" />
          </template>

          <!-- Opening 4: the signal goes out and you roll in. -->
          <template v-else-if="scene.id === 'alarm'">
            <div class="inside on" />
            <i v-for="k in 3" :key="k" class="signal" :style="{ '--d': (k - 1) * 0.5 + 's' }" />
            <img v-for="(h, i) in HORDE" :key="i" class="horde" :src="ui.portraits.strep" alt="" :style="{ left: h.x + '%', top: h.y + '%', '--d': i * 0.13 + 's', '--r': (i * 61) % 360 + 'deg' }" />
            <img class="hero" :src="ui.portraits.player" alt="" />
            <img v-for="(id, i) in SQUAD" :key="id" class="mate" :src="ui.icons[id]" alt="" :style="{ '--i': i, '--d': 1.5 + i * 0.35 + 's' }" />
          </template>

          <!-- Ending 1: she tips over. -->
          <template v-else-if="scene.id === 'falls'">
            <img class="hero won" :src="ui.portraits.player" alt="" />
            <img v-for="(id, i) in SQUAD" :key="id" class="mate won" :src="ui.icons[id]" alt="" :style="{ '--i': i, '--d': 0.2 + i * 0.15 + 's' }" />
            <img class="fallen" :src="ui.portraits[clip.queen ?? 'strep']" alt="" />
            <div class="clip-stamp cleared">Cleared</div>
          </template>

          <!-- Ending 2: the temperature chart comes down. -->
          <template v-else-if="scene.id === 'fever'">
            <svg class="chart" viewBox="0 0 620 270" aria-hidden="true">
              <text x="60" y="26" class="chart-title">TEMPERATURE CHART</text>
              <g v-for="t in [37, 38, 39, 40]" :key="t">
                <line :x1="60" :x2="560" :y1="230 - (t - 36.5) * 55" :y2="230 - (t - 36.5) * 55" class="grid" :class="{ normal: t === 37 }" />
                <text x="48" :y="234 - (t - 36.5) * 55" class="deg">{{ t }}°</text>
              </g>
              <text v-for="d in 7" :key="d" :x="60 + ((d - 1) * 500) / 6" y="256" class="day">day {{ d }}</text>
              <path :d="feverPath" class="temp" pathLength="1" />
              <g class="normal-mark">
                <circle cx="560" :cy="230 - 0.5 * 55" r="6" />
                <text x="572" :y="235 - 0.5 * 55">37.0°</text>
              </g>
            </svg>
          </template>

          <!-- Ending 3: a few cells stay on the shelf. -->
          <template v-else-if="scene.id === 'memory'">
            <figure v-for="(m, i) in MEMORY" :key="i" class="keeper" :style="{ left: 18 + i * 16 + '%', '--d': 0.3 + i * 0.28 + 's' }">
              <img :src="ui.icons[m.id]" alt="" />
              <figcaption>{{ m.label }}</figcaption>
            </figure>
            <div class="shelf" />
            <div v-if="earned" class="banked">+{{ earned }} memory cells</div>
            <div class="clip-stamp again">Peace again. (Probably.)</div>
          </template>
        </div>

        <div class="clip-words">
          <small class="caps">{{ scene.kicker }}</small>
          <h2>{{ scene.line }}</h2>
          <p v-if="scene.sub">{{ scene.sub }}</p>
        </div>
      </div>
    </Transition>

    <div class="clip-foot">
      <span class="clip-dots"><i v-for="(s, i) in scenes" :key="s.id" :class="{ on: i <= n }" /></span>
      <small class="caps"><kbd>Space</kbd> next <kbd>Esc</kbd> skip</small>
    </div>
  </div>
</template>

<!-- Scoped: these names (hero, fallen, side...) are also used by the title and end screens. -->
<style scoped>
.clip { position: fixed; inset: 0; z-index: 30; display: grid; grid-template-rows: 1fr auto; justify-items: center; align-items: center; padding: 34px 22px 26px; background: var(--paper); color: var(--ink); overflow: hidden; cursor: pointer; user-select: none; }
.clip::before { content: ''; position: absolute; inset: 14px; border: var(--rule); outline: 1px solid var(--ink); outline-offset: 5px; pointer-events: none; }
.clip-scene { display: grid; justify-items: center; gap: clamp(10px, 2.2vh, 22px); width: min(900px, 100%); }
.clip-stage { position: relative; width: 100%; aspect-ratio: 2.1 / 1; max-height: 52vh; container-type: inline-size; background: var(--light); border: var(--rule); box-shadow: 5px 6px 0 rgba(58, 42, 30, 0.22); overflow: hidden; }
.clip-stage img { position: absolute; pointer-events: none; }
.clip-words { display: grid; justify-items: center; gap: 6px; text-align: center; max-width: 720px; min-height: 124px; align-content: start; }
.clip-words small { color: var(--red); animation: rise 0.5s 0.15s both; }
.clip-words h2 { font-size: clamp(26px, 4.6vw, 46px); font-weight: 400; line-height: 1.08; animation: rise 0.6s 0.3s both; }
.clip-words p { font-style: italic; font-size: clamp(15px, 2vw, 19px); line-height: 1.4; max-width: 34em; animation: rise 0.6s 0.9s both; }
.clip-foot { display: flex; align-items: center; gap: 18px; margin-top: 10px; opacity: 0.75; }
.clip-foot small { display: flex; align-items: center; gap: 7px; font-size: 10.5px; }
.clip-dots { display: flex; gap: 7px; }
.clip-dots i { width: 9px; height: 9px; border-radius: 50%; background: rgba(58, 42, 30, 0.18); transition: background 0.3s; }
.clip-dots i.on { background: var(--red); }
.clipfade-enter-active { animation: clip-in 0.45s ease-out both; }
.clipfade-leave-active { animation: clip-in 0.25s ease-in reverse both; }
@keyframes clip-in { from { opacity: 0; transform: translateX(26px); } }

/* Specimens: a germ with its label underneath, as on a plate. */
.spec { position: absolute; width: calc(15cqw * var(--s, 1)); aspect-ratio: 1; margin: 0; translate: -50% -50%; animation: pop 0.6s var(--d, 0s) both; }
.spec img { inset: 0; width: 100%; height: 100%; object-fit: contain; animation: clip-float 4.2s calc(var(--d, 0s) * 2) ease-in-out infinite; }
.spec figcaption { position: absolute; left: 50%; top: 100%; transform: translateX(-50%); display: grid; justify-items: center; white-space: nowrap; font-size: clamp(9px, 1.75cqw, 15px); line-height: 1.25; padding-top: 0.6cqw; border-top: 1px solid var(--ink); margin-top: 0.8cqw; }
.spec figcaption b { font-weight: 400; font-style: italic; }
.spec figcaption i { font-style: normal; font-size: 0.78em; letter-spacing: 1.5px; text-transform: uppercase; opacity: 0.7; }
@keyframes clip-float { 50% { transform: translateY(-1.3cqw) rotate(3deg); } }

/* A small white flag on a pole. */
.flag { position: absolute; left: 78%; bottom: 62%; width: 1.5px; height: 6.5cqw; background: var(--ink); transform-origin: bottom; animation: flag-up 0.5s calc(0.5s + var(--d, 0s)) both, flag-wave 1.6s 1.7s ease-in-out infinite; }
.flag::after { content: ''; position: absolute; left: 1.5px; top: 0; width: 3.6cqw; height: 2.3cqw; background: #fff; border: 1.5px solid var(--ink); border-left: 0; clip-path: polygon(0 0, 100% 0, 82% 50%, 100% 100%, 0 100%); }
.spec.small .flag { height: 4.4cqw; animation: flag-wave 1.6s ease-in-out infinite; }
.spec.small .flag::after { width: 2.6cqw; height: 1.7cqw; }
@keyframes flag-up { from { transform: scaleY(0); opacity: 0; } }
@keyframes flag-wave { 50% { transform: rotate(7deg); } }

/* A rubber stamp across the scene. */
.clip-stamp { position: absolute; left: 50%; top: 18%; translate: -50% -50%; rotate: -5deg; padding: 0.6cqw 2.4cqw 0.9cqw; font-size: clamp(20px, 5.4cqw, 50px); letter-spacing: 0.2cqw; color: var(--red); border: 0.45cqw double var(--red); background: rgba(251, 244, 226, 0.9); white-space: nowrap; animation: clip-stamp 0.45s 2.1s cubic-bezier(0.2, 1.4, 0.4, 1) both; }
.clip-stamp.cleared { top: 24%; left: 70%; text-transform: uppercase; letter-spacing: 0.9cqw; animation-delay: 2.2s; }
.clip-stamp.again { top: 22%; font-size: clamp(16px, 3.8cqw, 36px); animation-delay: 3.6s; }
@keyframes clip-stamp { from { opacity: 0; transform: rotate(-8deg) scale(2.4); } }

/* The lining: a wall across the middle, with a gap that opens. */
.inside { position: absolute; left: 0; right: 0; top: 46%; bottom: 0; background: #f3e2cd; }
.inside::after { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 60%, rgba(181, 84, 74, 0.5), rgba(181, 84, 74, 0.12) 70%); opacity: 0; animation: redden 3.4s 2.6s ease-in both; }
.inside.on { top: 0; }
.inside.on::after { opacity: 1; animation: none; }
@keyframes redden { to { opacity: 1; } }
.side { position: absolute; left: 2.2cqw; opacity: 0.6; font-size: clamp(8px, 1.4cqw, 12px); }
.side.out { top: 4%; }
.side.in { bottom: 4%; }
.wall { position: absolute; top: 40%; height: 11%; width: 50%; background: repeating-linear-gradient(90deg, transparent 0 4.6cqw, rgba(58, 42, 30, 0.55) 4.6cqw calc(4.6cqw + 1.5px)), #d9a79a; border-top: var(--rule); border-bottom: var(--rule); }
.wall.left { left: 0; animation: gap-left 0.8s 0.9s ease-in-out both; }
.wall.right { right: 0; animation: gap-right 0.8s 0.9s ease-in-out both; }
@keyframes gap-left { to { transform: translateX(-5.5cqw); } }
@keyframes gap-right { to { transform: translateX(5.5cqw); } }
.invader { left: 50%; top: 20%; width: 9.5cqw; translate: -50% -50%; animation: slip 1.5s 1.2s cubic-bezier(0.6, 0, 0.3, 1) both; }
@keyframes slip { 45% { top: 45%; transform: rotate(90deg) scale(1.12, 0.62); } to { top: 70%; transform: rotate(170deg); } }
.flag.dropped { left: 55%; bottom: 76%; height: 4.4cqw; animation: flag-drop 1.3s 1.25s ease-in both; }
.flag.dropped::after { width: 2.6cqw; height: 1.7cqw; }
@keyframes flag-drop { 60% { opacity: 1; } to { transform: translate(5cqw, 5cqw) rotate(105deg); opacity: 0; } }
.daughter { width: 7.5cqw; translate: -50% -50%; rotate: var(--r); animation: divide 0.5s var(--d) cubic-bezier(0.2, 1.5, 0.4, 1) both; }
@keyframes divide { from { opacity: 0; transform: scale(0.1); } }

/* The alarm: rings going out from the infection, the horde on the right, you from the left. */
.signal { position: absolute; left: 76%; top: 52%; width: 10cqw; aspect-ratio: 1; margin: -5cqw 0 0 -5cqw; border: 2px solid var(--red); border-radius: 50%; opacity: 0; animation: signal 2.2s var(--d) ease-out infinite; }
@keyframes signal { from { opacity: 0.8; transform: scale(0.4); } to { opacity: 0; transform: scale(9); } }
.horde { width: 8cqw; translate: -50% -50%; rotate: var(--r); animation: jitter 0.5s var(--d) ease-in-out infinite; }
@keyframes jitter { 50% { transform: translate(0.5cqw, -0.4cqw) rotate(8deg); } }
.hero { left: 24%; top: 50%; width: 17cqw; translate: -50% -50%; animation: roll-in 1.5s 0.5s cubic-bezier(0.2, 0.8, 0.3, 1) both, clip-float 2.6s 2s ease-in-out infinite; }
@keyframes roll-in { from { left: -16%; transform: rotate(-340deg); } }
.mate { left: calc(7% + var(--i) * 5.5%); top: calc(26% + var(--i) * 24%); width: 7.5cqw; translate: -50% -50%; animation: mate-in 0.9s var(--d) cubic-bezier(0.2, 0.8, 0.3, 1) both, clip-float 2.2s calc(var(--d) + 1s) ease-in-out infinite; }
@keyframes mate-in { from { left: -10%; opacity: 0; } }

/* She falls. */
.hero.won { left: 26%; top: 54%; animation: hop 0.7s 0.3s ease-out 4 both; }
.mate.won { animation: hop 0.7s var(--d) ease-out 4 both; }
@keyframes hop { 40% { transform: translateY(-28%); } }
.fallen { left: 70%; top: 52%; width: 30cqw; translate: -50% -50%; transform-origin: 50% 90%; animation: topple 2.2s 0.5s cubic-bezier(0.5, 0, 0.8, 0.4) both; }
@keyframes topple { 12% { transform: rotate(-5deg); } 24% { transform: rotate(4deg); } to { transform: translate(0, 4%) rotate(84deg) scale(0.8); filter: grayscale(1); opacity: 0.5; } }

/* The temperature chart. */
.chart { position: absolute; inset: 3% 4%; width: 92%; height: 94%; font-family: Georgia, 'Times New Roman', serif; }
.chart .grid { stroke: rgba(58, 42, 30, 0.25); stroke-width: 1; }
.chart .grid.normal { stroke: var(--ink); stroke-dasharray: 5 4; }
.chart .deg { font-size: 12px; text-anchor: end; fill: var(--ink); }
.chart .day { font-size: 10px; text-anchor: middle; fill: var(--ink); opacity: 0.6; letter-spacing: 1px; text-transform: uppercase; }
.chart .chart-title { font-size: 11px; letter-spacing: 3px; fill: var(--ink); opacity: 0.7; }
.chart .temp { fill: none; stroke: var(--red); stroke-width: 3.5; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: draw 4s 0.5s cubic-bezier(0.4, 0, 0.5, 1) forwards; }
@keyframes draw { to { stroke-dashoffset: 0; } }
.chart .normal-mark { animation: rise 0.5s 4.5s both; }
.chart .normal-mark circle { fill: var(--light); stroke: var(--red); stroke-width: 3; }
.chart .normal-mark text { font-size: 15px; fill: var(--red); }

/* Memory cells settle on a shelf. */
.shelf { position: absolute; left: 8%; right: 8%; top: 74%; border-top: 2px solid var(--ink); }
.keeper { position: absolute; top: 74%; width: 9cqw; margin: 0; translate: -50% -100%; animation: settle-down 0.9s var(--d) cubic-bezier(0.3, 1.3, 0.5, 1) both; }
.keeper img { position: static; width: 100%; display: block; }
.keeper figcaption { position: absolute; left: 50%; top: calc(100% + 1.2cqw); transform: translateX(-50%); white-space: nowrap; font-style: italic; font-size: clamp(8px, 1.5cqw, 13px); }
@keyframes settle-down { from { opacity: 0; transform: translateY(-230%); } }
.banked { position: absolute; left: 50%; top: 9%; translate: -50% 0; padding: 0.4cqw 2cqw 0.6cqw; font-size: clamp(14px, 3cqw, 27px); background: #fbe6b0; border: 1.5px solid var(--ochre); white-space: nowrap; animation: pop 0.5s 2.2s both; }
.scene-memory .clip-stamp.again { top: 40%; }

@media (prefers-reduced-motion: reduce) { .clip-stage *, .clip-words * { animation-duration: 0.01s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; } }
</style>
