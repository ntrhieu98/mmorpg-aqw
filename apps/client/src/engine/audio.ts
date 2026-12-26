// Original music and sound effects, synthesized with Web Audio so there are no audio files to load or license.
import { WORLD_MAPS } from '@aethelore/shared';
import { gameClient, type CombatEventPayload } from '../net/game-client.js';
import { useGameStore, type GameStoreState } from '../store/game-store.js';

interface Theme {
  /** MIDI note of the scale root. */
  root: number;
  scale: number[];
  bpm: number;
  /** Scale degree of the chord in each of the four bars. */
  chords: number[];
  lead: OscillatorType;
  seed: number;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN_DOMINANT = [0, 1, 4, 5, 7, 8, 10];

const HUB: Theme = { root: 55, scale: MAJOR, bpm: 84, chords: [0, 4, 3, 1], lead: 'triangle', seed: 11 };
const THEMES: Record<string, Theme> = {
  hub: HUB,
  forest: { root: 50, scale: DORIAN, bpm: 92, chords: [0, 3, 6, 0], lead: 'triangle', seed: 23 },
  citadel: { root: 53, scale: MAJOR, bpm: 96, chords: [0, 5, 1, 4], lead: 'square', seed: 31 },
  crypt: { root: 45, scale: MINOR, bpm: 72, chords: [0, 5, 0, 1], lead: 'sine', seed: 47 },
  rift: { root: 47, scale: PHRYGIAN_DOMINANT, bpm: 108, chords: [0, 1, 0, 6], lead: 'sawtooth', seed: 53 },
  harbor: { root: 52, scale: DORIAN, bpm: 104, chords: [0, 6, 3, 0], lead: 'square', seed: 67 },
  desert: { root: 50, scale: PHRYGIAN_DOMINANT, bpm: 88, chords: [0, 1, 3, 0], lead: 'triangle', seed: 71 },
  snow: { root: 57, scale: MINOR, bpm: 68, chords: [0, 2, 5, 6], lead: 'sine', seed: 83 },
  volcano: { root: 43, scale: MINOR, bpm: 112, chords: [0, 0, 5, 6], lead: 'sawtooth', seed: 97 },
};

const BARS = 8;
const STEPS_PER_BAR = 8;

/** Scale degrees, or null for a rest. The same theme always gives the same tune. */
export function composeLead(theme: Theme): Array<number | null> {
  let a = theme.seed;
  const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  rnd();
  let degree = 7;
  return Array.from({ length: BARS * STEPS_PER_BAR }, (_, step) => {
    const chord = theme.chords[Math.floor(step / STEPS_PER_BAR) % theme.chords.length]!;
    if (step % STEPS_PER_BAR === 0) return (degree = 7 + chord + (rnd() < 0.5 ? 0 : 2));
    if (rnd() < (step % 2 ? 0.7 : 0.4)) return null;
    degree = Math.max(4, Math.min(15, degree + Math.round((rnd() - 0.5) * 4)));
    return degree;
  });
}

const hz = (theme: Theme, degree: number): number => {
  const n = theme.scale.length;
  return 440 * 2 ** ((theme.root + theme.scale[((degree % n) + n) % n]! + 12 * Math.floor(degree / n) - 69) / 12);
};

export interface AudioSettings {
  music: boolean;
  sfx: boolean;
}
const SETTINGS_KEY = 'aethelore_audio';

export function loadAudioSettings(): AudioSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<AudioSettings>;
    return { music: saved.music !== false, sfx: saved.sfx !== false };
  } catch {
    return { music: true, sfx: true };
  }
}

class GameAudio {
  private ctx: AudioContext | null = null;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private settings = loadAudioSettings();
  private theme = HUB;
  private lead = composeLead(HUB);
  private step = 0;
  private nextStepAt = 0;
  private lastSwingAt = 0;

  /** Browsers only allow sound after a click or a key press. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(limiter);
    this.sfxBus.connect(limiter);
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.nextStepAt = ctx.currentTime + 0.1;
    this.applySettings(this.settings);
  }

  applySettings(settings: AudioSettings): void {
    this.settings = settings;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(settings.music ? 0.32 : 0, this.ctx.currentTime, 0.1);
    this.sfxBus.gain.setTargetAtTime(settings.sfx ? 0.6 : 0, this.ctx.currentTime, 0.02);
  }

  setHidden(hidden: boolean): void {
    if (hidden) void this.ctx?.suspend();
    else void this.ctx?.resume();
  }

  setMap(mapId: string): void {
    const theme = THEMES[WORLD_MAPS[mapId]?.biome ?? 'hub'] ?? HUB;
    if (theme === this.theme) return;
    this.theme = theme;
    this.lead = composeLead(theme);
    this.step = 0;
  }

  private tone(bus: GainNode, at: number, from: number, to: number, dur: number, vol: number, type: OscillatorType, attack = 0.006): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(vol, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private noise(bus: GainNode, at: number, from: number, to: number, dur: number, vol: number, q = 1): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + dur);
    gain.gain.setValueAtTime(vol, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(gain).connect(bus);
    src.start(at, Math.random() * 0.3);
    src.stop(at + dur);
  }

  /** Queues the notes of the next moment; call it several times per second. */
  scheduleMusic(inCombat: boolean): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    // After a pause, continue from now instead of catching up
    if (this.nextStepAt < ctx.currentTime) this.nextStepAt = ctx.currentTime + 0.05;
    const { theme, musicBus: bus } = this;
    const stepSec = 30 / (theme.bpm * (inCombat ? 1.18 : 1));
    while (this.nextStepAt < ctx.currentTime + 0.4) {
      const at = this.nextStepAt;
      const inBar = this.step % STEPS_PER_BAR;
      const chord = theme.chords[Math.floor(this.step / STEPS_PER_BAR) % theme.chords.length]!;
      if (inBar === 0) {
        for (const d of [0, 2, 4]) {
          const f = hz(theme, chord + d);
          this.tone(bus, at, f, f, stepSec * STEPS_PER_BAR * 1.05, 0.1, 'triangle', stepSec * 1.5);
        }
      }
      if (inBar % (inCombat ? 2 : 4) === 0) {
        const f = hz(theme, chord - theme.scale.length);
        this.tone(bus, at, f, f, stepSec * 1.8, 0.26, 'triangle');
      }
      const note = this.lead[this.step]!;
      if (note !== null) {
        const f = hz(theme, note);
        this.tone(bus, at, f, f, stepSec * 2.2, theme.lead === 'sine' || theme.lead === 'triangle' ? 0.2 : 0.07, theme.lead, 0.012);
      }
      if (inCombat) {
        if (inBar % 4 === 0) this.tone(bus, at, 130, 42, 0.2, 0.6, 'sine');
        if (inBar % 4 === 2) this.noise(bus, at, 1900, 900, 0.12, 0.3);
        this.noise(bus, at, 7500, 7000, 0.035, 0.1, 2);
      }
      this.step = (this.step + 1) % this.lead.length;
      this.nextStepAt += stepSec;
    }
  }

  private arpeggio(notes: number[], gap: number, dur: number, vol: number): void {
    notes.forEach((n, i) => {
      const f = 440 * 2 ** ((n - 69) / 12);
      this.tone(this.sfxBus, this.ctx!.currentTime + i * gap, f, f, dur, vol, 'triangle');
    });
  }

  play(name: 'level_up' | 'quest' | 'loot' | 'death' | 'error' | 'click' | 'phase' | 'warning'): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const bus = this.sfxBus;
    if (name === 'level_up') this.arpeggio([60, 64, 67, 72, 76, 79], 0.08, 0.5, 0.35);
    else if (name === 'quest') this.arpeggio([67, 71, 74, 79], 0.1, 0.4, 0.3);
    else if (name === 'loot') this.arpeggio([76, 83], 0.07, 0.25, 0.25);
    else if (name === 'death') this.tone(bus, t, 330, 55, 1.1, 0.4, 'sawtooth');
    else if (name === 'error') this.tone(bus, t, 170, 130, 0.14, 0.18, 'square');
    else if (name === 'click') this.tone(bus, t, 900, 600, 0.05, 0.14, 'triangle');
    else if (name === 'warning') this.arpeggio([81, 81], 0.14, 0.12, 0.3);
    else {
      this.tone(bus, t, 90, 38, 1.3, 0.7, 'sawtooth', 0.05);
      this.noise(bus, t, 500, 120, 1.1, 0.5);
    }
  }

  combat(ev: CombatEventPayload): void {
    if (!this.ctx || ev.kind === 'dot' || ev.kind === 'mana') return;
    const t = this.ctx.currentTime;
    const bus = this.sfxBus;
    // An area skill sends one event per target
    const repeated = t - this.lastSwingAt < 0.03;
    if (!repeated) this.lastSwingAt = t;
    const vfx = ev.vfx ?? '';
    if (ev.kind === 'heal' || ev.kind === 'buff') {
      if (!repeated) this.arpeggio(ev.kind === 'heal' ? [72, 76, 81] : [64, 71], 0.06, 0.35, 0.16);
      return;
    }
    if (!repeated) {
      if (/bolt|star|rune|ice|holy/.test(vfx)) this.tone(bus, t, 420, 1500, 0.22, 0.16, 'sine');
      else if (/fire|explosion|burst/.test(vfx)) this.noise(bus, t, 300, 1400, 0.25, 0.45);
      else if (vfx === 'shock') this.noise(bus, t, 5200, 1800, 0.16, 0.4, 5);
      else this.noise(bus, t, 1200, 3600, 0.13, 0.32, 2);
    }
    if (ev.kind === 'dodge' || repeated) return;
    this.tone(bus, t + 0.07, ev.crit ? 210 : 160, 48, ev.crit ? 0.28 : 0.16, ev.crit ? 0.6 : 0.38, 'sine');
    this.noise(bus, t + 0.07, 2600, 500, ev.crit ? 0.2 : 0.1, ev.crit ? 0.5 : 0.25);
  }
}

export const gameAudio = new GameAudio();

function onStoreChange(next: GameStoreState, prev: GameStoreState): void {
  if (next.mapId !== prev.mapId) gameAudio.setMap(next.mapId);
  if (next.bossBanner && next.bossBanner !== prev.bossBanner) gameAudio.play('phase');
  if (next.toast?.tone === 'error' && next.toast !== prev.toast) gameAudio.play('error');
  if (next.activeModal !== prev.activeModal) gameAudio.play('click');
  if (Object.keys(next.telegraphs).some((id) => !prev.telegraphs[id])) gameAudio.play('warning');

  const dead = (s: GameStoreState) => s.players[s.mySessionId ?? '']?.dead ?? false;
  if (dead(next) && !dead(prev)) gameAudio.play('death');

  const a = prev.privateData;
  const b = next.privateData;
  if (!a || !b || a === b || a.characterId !== b.characterId) return;
  if (b.level > a.level) gameAudio.play('level_up');
  else if (Object.entries(b.quests).some(([id, q]) => q.completedCount > (a.quests[id]?.completedCount ?? 0))) gameAudio.play('quest');
  else if (b.pendingDrops.length > a.pendingDrops.length) gameAudio.play('loot');
}

/** Connects sound to the running game. Returns the function that disconnects it. */
export function startGameAudio(): () => void {
  const unlock = () => gameAudio.unlock();
  const onVisibility = () => gameAudio.setHidden(document.hidden);
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('visibilitychange', onVisibility);
  gameAudio.setMap(useGameStore.getState().mapId);
  const offStore = useGameStore.subscribe(onStoreChange);
  const offCombat = gameClient.onCombatEvent((ev) => gameAudio.combat(ev));
  const timer = window.setInterval(() => {
    const s = useGameStore.getState();
    gameAudio.scheduleMusic(s.players[s.mySessionId ?? '']?.inCombat ?? false);
  }, 100);
  return () => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    document.removeEventListener('visibilitychange', onVisibility);
    offStore();
    offCombat();
    window.clearInterval(timer);
    gameAudio.setHidden(true);
  };
}
