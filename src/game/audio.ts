// Sound. Every effect and both music loops were generated with ElevenLabs
// (sound effects v3, music v2.5), then trimmed and levelled with ffmpeg. The
// files live in src/audio and are bundled into the build: nothing is fetched
// and no API key is involved at run time.
//
// The game calls sound.play(name) and sound.scene(track, level). Everything is
// a no-op until the player has clicked or pressed a key, because browsers do
// not let a page make sound before that. That also keeps the balance bots,
// which call step() thousands of times a second, completely silent and free.

import { watch } from 'vue';
import { settings } from './meta';

export type Sfx =
  | 'shoot' | 'hit' | 'kill' | 'hurt' | 'pickup' | 'heal' | 'door' | 'clear' | 'click' | 'buy'
  | 'versus' | 'land' | 'fall' | 'bite' | 'alarm' | 'lose' | 'win' | 'clone' | 'page';
export type Track = 'explore' | 'queen' | 'deep' | 'deepqueen';

/** Seconds that must pass before the same effect may play again. Stops a crowd of hits turning into noise. */
const GAP: Partial<Record<Sfx, number>> = { shoot: 0.075, hit: 0.07, kill: 0.05, pickup: 0.045, bite: 0.09, hurt: 0.2, click: 0.03, page: 0.2, door: 0.2 };
/** Mix level per effect. The files are already levelled; this is the balance between them. */
const LEVEL: Record<Sfx, number> = {
  shoot: 0.3, hit: 0.28, kill: 0.5, hurt: 0.9, pickup: 0.38, heal: 0.7, door: 0.55, clear: 0.6, click: 0.5, buy: 0.8,
  versus: 0.95, land: 0.9, fall: 0.9, bite: 0.5, alarm: 0.7, lose: 0.8, win: 0.8, clone: 0.6, page: 0.5,
};
/** Effects that are pitched a little differently each time, so repeats do not sound mechanical. */
const VARIED = new Set<Sfx>(['shoot', 'hit', 'kill', 'pickup', 'bite', 'hurt', 'page']);
/** How each music file loops: `tail` seconds are dropped from the end (a fade-out), and passes overlap by `cross`. */
const LOOPS: Record<Track, { tail: number; cross: number }> = {
  explore: { tail: 3.4, cross: 2.2 },
  queen: { tail: 0.2, cross: 1.4 },
  deep: { tail: 1.6, cross: 1.6 }, // the last two areas
  deepqueen: { tail: 0.2, cross: 1.4 }, // and their queens
};

interface Loop {
  gain: GainNode;
  timer: ReturnType<typeof setTimeout> | null;
  sources: AudioBufferSourceNode[];
}

class Sound {
  ctx: AudioContext | null = null;
  ready = false; // effects decoded
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private analyser!: AnalyserNode;
  private buffers = new Map<string, AudioBuffer>();
  private last: Partial<Record<Sfx, number>> = {};
  private loops: Partial<Record<Track, Loop>> = {};
  private wanted: Track | null = null;
  private current: Track | null = null;
  private level = 1;
  private loading = false;

  /** Listen for the first click or key press, then switch sound on. */
  install() {
    const unlock = () => this.unlock();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    watch(settings, () => this.applyVolume());
  }

  private unlock() {
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = (this.ctx = new Ctx());
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 1024;
        this.analyser.connect(ctx.destination);
        this.sfxBus = ctx.createGain();
        this.musicBus = ctx.createGain();
        this.sfxBus.connect(this.analyser);
        this.musicBus.connect(this.analyser);
        this.applyVolume();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (!this.loading) void this.load();
    } catch {
      // No audio on this machine: the game plays on in silence.
    }
  }

  /** Decode the effects first, so they are ready within a moment, then the two music loops. */
  private async load() {
    this.loading = true;
    try {
      const { SFX, MUSIC } = await import('./audioData');
      const decode = async (name: string, uri: string) => {
        const bin = atob(uri.slice(uri.indexOf(',') + 1));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        this.buffers.set(name, await this.ctx!.decodeAudioData(bytes.buffer));
      };
      await Promise.all(Object.entries(SFX).map(([n, uri]) => decode(n, uri).catch(() => {})));
      this.ready = true;
      for (const [n, uri] of Object.entries(MUSIC)) {
        await decode('bgm-' + n, uri).catch(() => {});
        if (this.wanted === n && this.current !== n) this.switchTo(this.wanted);
      }
    } catch {
      // The sound chunk failed to load: stay silent.
    }
  }

  private applyVolume() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = settings.muted ? 0 : 1;
    this.sfxBus.gain.setTargetAtTime(on * settings.sfx, t, 0.03);
    this.musicBus.gain.setTargetAtTime(on * settings.music * 0.6 * this.level, t, 0.25);
  }

  /** Play an effect. `volume` and `rate` scale the defaults. */
  play(name: Sfx, volume = 1, rate = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const now = ctx.currentTime;
    const gap = GAP[name];
    if (gap && now - (this.last[name] ?? -1) < gap) return;
    this.last[name] = now;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (VARIED.has(name) ? 0.92 + Math.random() * 0.16 : 1);
    const g = ctx.createGain();
    g.gain.value = LEVEL[name] * volume;
    src.connect(g).connect(this.sfxBus);
    src.start();
  }

  /** Say which music should be playing and how loud (1 = full, 0 = silent). Cheap to call every frame. */
  scene(track: Track | null, level: number) {
    if (level !== this.level) {
      this.level = level;
      this.applyVolume();
    }
    if (track === this.wanted) return;
    this.wanted = track;
    if (this.ctx) this.switchTo(track);
  }

  private switchTo(track: Track | null) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (this.current && this.current !== track) {
      const old = this.loops[this.current];
      if (old) {
        if (old.timer) clearTimeout(old.timer);
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setTargetAtTime(0, now, 0.3);
        const sources = old.sources;
        setTimeout(() => sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } }), 1600);
        delete this.loops[this.current];
      }
      this.current = null;
    }
    if (!track || this.current === track) return;
    const buf = this.buffers.get('bgm-' + track);
    if (!buf) return; // not decoded yet: load() starts it when it is
    this.current = track;
    const gain = ctx.createGain();
    gain.connect(this.musicBus);
    const loop: Loop = (this.loops[track] = { gain, timer: null, sources: [] });
    const { tail, cross } = LOOPS[track];
    const len = buf.duration - tail;
    // Each pass fades in as the one before it fades out, so the join cannot be heard.
    const pass = (when: number, fadeIn: number) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(1, when + fadeIn);
      g.gain.setValueAtTime(1, when + len - cross);
      g.gain.linearRampToValueAtTime(0, when + len);
      src.connect(g).connect(gain);
      src.start(when);
      src.stop(when + len + 0.1);
      loop.sources.push(src);
      if (loop.sources.length > 3) loop.sources.shift();
      const next = when + len - cross;
      loop.timer = setTimeout(() => pass(next, cross), Math.max(0, (next - ctx.currentTime - 0.5) * 1000));
    };
    pass(now + 0.05, 0.8);
  }

  /** Output level right now, 0 to about 1. For tests: proves that sound is really being made. */
  meter() {
    if (!this.ctx) return 0;
    const data = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    return Math.sqrt(sum / data.length);
  }

  state() {
    return { context: this.ctx?.state ?? 'none', effects: [...this.buffers.keys()].filter((k) => !k.startsWith('bgm-')).length, music: [...this.buffers.keys()].filter((k) => k.startsWith('bgm-')), playing: this.current };
  }
}

export const sound = new Sound();
