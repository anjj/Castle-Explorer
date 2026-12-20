/**
 * Castle Explorer — Zero-Dependency Procedural Web Audio RPG Sound Engine
 *
 * Pure Web Audio API synthesizer crafted for a crisp, warm, cel-shaded fantasy
 * RPG feel (wood pops, bright steel slashes, bowstring twangs, sparkling heals,
 * anvil clangs with rarity-scaled reward chords, and heroic brass/chime swells).
 *
 * Guarantees:
 * - 100% safe no-op in headless / Node / Vitest environments without AudioContext.
 * - Soft master gain + DynamicsCompressorNode prevents clipping in 50-mob combat.
 * - Per-effect cooldown throttling keeps dense active combat lively without spam.
 * - Persists mute preference in localStorage under `castle_explorer_muted_v1`.
 */

export const AUDIO_MUTE_STORAGE_KEY = 'castle_explorer_muted_v1';

export type ForgeRarity = 'blue' | 'epic' | 'legendary' | 'mystic';

export type MuteListener = (muted: boolean) => void;

export type SoundEffectKey =
  | 'click'
  | 'tabSwitch'
  | 'swordHit'
  | 'arrowShot'
  | 'spellCast'
  | 'healChime'
  | 'critImpact'
  | 'ultimate'
  | 'potion'
  | 'forgeClang'
  | 'claimLoot'
  | 'upgrade'
  | 'talentPoint'
  | 'victory'
  | 'defeat';

/**
 * Per-effect minimum spacing (ms) between consecutive triggers.
 * Combat hits sit in the 70-90ms sweet spot so 50-mob waves stay tactile and crisp.
 */
export const SFX_COOLDOWNS_MS: Readonly<Record<SoundEffectKey, number>> = {
  click: 45,
  tabSwitch: 60,
  swordHit: 75,
  arrowShot: 75,
  spellCast: 85,
  healChime: 110,
  critImpact: 90,
  ultimate: 250,
  potion: 140,
  forgeClang: 120,
  claimLoot: 150,
  upgrade: 160,
  talentPoint: 90,
  victory: 400,
  defeat: 400,
};

const MASTER_GAIN = 0.72;
const GAIN_FLOOR = 0.0001;
const NOISE_BUFFER_DURATION_SEC = 0.35;

type AudioContextCtor = new () => AudioContext;

interface GlobalWithAudio {
  AudioContext?: AudioContextCtor;
  webkitAudioContext?: AudioContextCtor;
  localStorage?: Storage;
}

interface PlaybackEnv {
  ctx: AudioContext;
  dest: AudioNode;
  now: number;
}

interface ToneOptions {
  type: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  freqMid?: { at: number; value: number };
  startOffset?: number;
  attack?: number;
  duration: number;
  gain: number;
  detune?: number;
  filter?: {
    type: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
  };
}

interface NoiseOptions {
  startOffset?: number;
  attack?: number;
  duration: number;
  gain: number;
  filterType: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  freqMid?: { at: number; value: number };
  q?: number;
}

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window !== 'undefined') {
    const win = window as unknown as GlobalWithAudio;
    if (typeof win.AudioContext === 'function') return win.AudioContext;
    if (typeof win.webkitAudioContext === 'function') return win.webkitAudioContext;
  }
  if (typeof globalThis !== 'undefined') {
    const g = globalThis as unknown as GlobalWithAudio;
    if (typeof g.AudioContext === 'function') return g.AudioContext;
    if (typeof g.webkitAudioContext === 'function') return g.webkitAudioContext;
  }
  return null;
}

function isStorageLike(value: unknown): value is Storage {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Storage).getItem === 'function' &&
    typeof (value as Storage).setItem === 'function'
  );
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined') {
      const storage = window.localStorage;
      if (isStorageLike(storage)) return storage;
    }
  } catch {
    return null;
  }
  try {
    // Avoid invoking Node's experimental globalThis.localStorage getter when window is absent,
    // while still supporting explicit test stubs (e.g. vi.stubGlobal('localStorage', mock)).
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    if (desc && 'value' in desc && isStorageLike(desc.value)) {
      return desc.value;
    }
  } catch {
    return null;
  }
  return null;
}

function readPersistedMuted(): boolean {
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    const raw = storage.getItem(AUDIO_MUTE_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

function writePersistedMuted(muted: boolean): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(AUDIO_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully.
  }
}

function setParam(param: AudioParam | undefined, value: number, time: number): void {
  if (!param) return;
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(value, time);
  } else {
    param.value = value;
  }
}

function rampParamExp(param: AudioParam | undefined, value: number, endTime: number): void {
  if (!param) return;
  const safeVal = Math.max(GAIN_FLOOR, value);
  if (typeof param.exponentialRampToValueAtTime === 'function') {
    param.exponentialRampToValueAtTime(safeVal, endTime);
  } else if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(safeVal, endTime);
  } else {
    param.value = safeVal;
  }
}

function rampParamLin(param: AudioParam | undefined, value: number, endTime: number): void {
  if (!param) return;
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, endTime);
  } else {
    param.value = value;
  }
}

function safeResume(ctx: AudioContext): void {
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    try {
      const result = ctx.resume();
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // Ignore autoplay-policy rejections until the next user gesture.
        });
      }
    } catch {
      // Ignore synchronous resume failures.
    }
  }
}

function jitter(spread = 0.05): number {
  return 1 + (Math.random() * 2 - 1) * spread;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private unlocked = false;
  private gestureListenersBound = false;
  private readonly lastPlayedAt = new Map<SoundEffectKey, number>();
  private readonly muteListeners = new Set<MuteListener>();
  private readonly boundGestureUnlock: () => void;

  constructor() {
    this.muted = readPersistedMuted();
    this.boundGestureUnlock = () => {
      this.unlockAudio();
    };
    this.attachGestureListeners();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle, Mute Persistence & Gesture Unlock
  // ---------------------------------------------------------------------------

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    const next = Boolean(muted);
    const changed = next !== this.muted;
    this.muted = next;
    writePersistedMuted(this.muted);
    this.applyMasterGain();
    if (changed) {
      this.notifyMuteListeners();
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Subscribes to mute state changes triggered by `setMuted()` or `toggleMuted()`.
   * Returns an unsubscribe cleanup callback.
   */
  public subscribeMuted(listener: MuteListener): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  /**
   * Unlocks / resumes the Web Audio API context safely on a user gesture.
   * Safe no-op in headless environments.
   */
  public unlockAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    safeResume(ctx);

    if (!this.unlocked) {
      this.unlocked = true;
      // Classic WebKit/iOS Safari warm-up: play a 1-sample silent buffer once.
      if (
        typeof ctx.createBuffer === 'function' &&
        typeof ctx.createBufferSource === 'function'
      ) {
        try {
          const sampleRate = ctx.sampleRate || 44100;
          const silentBuffer = ctx.createBuffer(1, 1, sampleRate);
          const source = ctx.createBufferSource();
          source.buffer = silentBuffer;
          source.connect(ctx.destination);
          source.start(ctx.currentTime);
        } catch {
          // Non-fatal on restricted environments or minimal mocks.
        }
      }
      this.detachGestureListeners();
    }
  }

  /**
   * Resets internal audio graph, throttle state, and re-hydrates mute state
   * from localStorage. Intended for clean test isolation and teardown.
   */
  public reset(): void {
    this.detachGestureListeners();
    if (this.ctx && typeof this.ctx.close === 'function') {
      try {
        const res = this.ctx.close();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore close errors.
      }
    }
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.unlocked = false;
    this.lastPlayedAt.clear();
    this.muteListeners.clear();
    this.muted = readPersistedMuted();
    this.attachGestureListeners();
  }

  // ---------------------------------------------------------------------------
  // UI Sound Cues
  // ---------------------------------------------------------------------------

  /** Snappy warm wood/parchment pop. */
  public playClick(): void {
    const env = this.preparePlay('click');
    if (!env) return;

    const v = jitter(0.035);
    // Warm woody marimba-style tap
    this.playTone(env, {
      type: 'triangle',
      freqStart: 540 * v,
      freqEnd: 245 * v,
      attack: 0.003,
      duration: 0.04,
      gain: 0.22,
      filter: { type: 'lowpass', freqStart: 2200, freqEnd: 900, q: 0.9 },
    });
    // Crisp soft upper pop
    this.playTone(env, {
      type: 'sine',
      freqStart: 820 * v,
      freqEnd: 460 * v,
      attack: 0.002,
      duration: 0.024,
      gain: 0.1,
    });
    // Tiny parchment transient
    this.playNoise(env, {
      attack: 0.002,
      duration: 0.018,
      gain: 0.05,
      filterType: 'bandpass',
      freqStart: 1900,
      q: 1.8,
    });
  }

  /** Gentle crisp page flip / click. */
  public playTabSwitch(): void {
    const env = this.preparePlay('tabSwitch');
    if (!env) return;

    // Airy parchment page brush
    this.playNoise(env, {
      attack: 0.012,
      duration: 0.068,
      gain: 0.095,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 2900,
      q: 1.4,
    });
    // Soft wooden latch click
    this.playTone(env, {
      type: 'triangle',
      freqStart: 640,
      freqEnd: 390,
      startOffset: 0.012,
      attack: 0.003,
      duration: 0.032,
      gain: 0.12,
    });
  }

  // ---------------------------------------------------------------------------
  // Combat Sound Cues
  // ---------------------------------------------------------------------------

  /** Bright metallic slash + soft thump. */
  public playSwordHit(): void {
    const env = this.preparePlay('swordHit');
    if (!env) return;

    const v = jitter(0.06);
    // Blade air-whoosh
    this.playNoise(env, {
      attack: 0.005,
      duration: 0.078,
      gain: 0.145,
      filterType: 'bandpass',
      freqStart: 3500 * v,
      freqEnd: 1050 * v,
      q: 2.1,
    });
    // Bright metallic steel glint
    this.playTone(env, {
      type: 'triangle',
      freqStart: 1520 * v,
      freqEnd: 1120 * v,
      attack: 0.003,
      duration: 0.068,
      gain: 0.095,
    });
    this.playTone(env, {
      type: 'sine',
      freqStart: 2380 * v,
      freqEnd: 1840 * v,
      attack: 0.003,
      duration: 0.055,
      gain: 0.055,
    });
    // Soft punchy impact thump
    this.playTone(env, {
      type: 'sine',
      freqStart: 180 * v,
      freqEnd: 66,
      startOffset: 0.006,
      attack: 0.004,
      duration: 0.075,
      gain: 0.24,
    });
  }

  /** Quick bow twang + crisp air zip. */
  public playArrowShot(): void {
    const env = this.preparePlay('arrowShot');
    if (!env) return;

    const v = jitter(0.05);
    // Elastic bowstring twang
    this.playTone(env, {
      type: 'triangle',
      freqStart: 215 * v,
      freqMid: { at: 0.014, value: 305 * v },
      freqEnd: 162 * v,
      attack: 0.003,
      duration: 0.072,
      gain: 0.19,
      filter: { type: 'lowpass', freqStart: 1350, freqEnd: 520, q: 1.2 },
    });
    // Crisp feathered air zip
    this.playNoise(env, {
      startOffset: 0.008,
      attack: 0.012,
      duration: 0.092,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 1600 * v,
      freqMid: { at: 0.032, value: 4700 * v },
      freqEnd: 2100 * v,
      q: 2.8,
    });
  }

  /** Sparkling arcane shimmer sweep. */
  public playSpellCast(): void {
    const env = this.preparePlay('spellCast');
    if (!env) return;

    const v = jitter(0.04);
    // Silky rising arcane sweep + 5th harmonic
    this.playTone(env, {
      type: 'sine',
      freqStart: 480 * v,
      freqEnd: 1180 * v,
      attack: 0.012,
      duration: 0.145,
      gain: 0.13,
    });
    this.playTone(env, {
      type: 'triangle',
      freqStart: 720 * v,
      freqEnd: 1770 * v,
      attack: 0.015,
      duration: 0.135,
      gain: 0.065,
      filter: { type: 'lowpass', freqStart: 3200 },
    });
    // Crystalline sparkle motes
    const sparkles = [1318.51, 1567.98, 1975.53];
    sparkles.forEach((freq, idx) => {
      this.playTone(env, {
        type: 'sine',
        freqStart: freq * v,
        startOffset: 0.02 + idx * 0.034,
        attack: 0.004,
        duration: 0.078,
        gain: 0.075 - idx * 0.012,
      });
    });
    // Delicate airy shimmer tail
    this.playNoise(env, {
      attack: 0.018,
      duration: 0.12,
      gain: 0.045,
      filterType: 'highpass',
      freqStart: 2800,
      q: 0.8,
    });
  }

  /** Warm soft ascending crystal bell. */
  public playHealChime(): void {
    const env = this.preparePlay('healChime');
    if (!env) return;

    // Warm resonant undertone (C5)
    this.playTone(env, {
      type: 'sine',
      freqStart: 523.25,
      attack: 0.025,
      duration: 0.25,
      gain: 0.065,
    });

    // Ascending F5 -> A5 -> C6 crystal bell triad
    const notes = [698.46, 880.0, 1046.5];
    notes.forEach((freq, idx) => {
      const offset = idx * 0.055;
      this.playTone(env, {
        type: 'sine',
        freqStart: freq,
        startOffset: offset,
        attack: 0.01,
        duration: 0.21,
        gain: 0.135,
      });
      // Soft octave bell shimmer
      this.playTone(env, {
        type: 'triangle',
        freqStart: freq * 2,
        startOffset: offset + 0.004,
        attack: 0.008,
        duration: 0.13,
        gain: 0.04,
      });
    });
  }

  /** Punchy low-mid thud + bright metallic ring. */
  public playCritImpact(): void {
    const env = this.preparePlay('critImpact');
    if (!env) return;

    const v = jitter(0.035);
    // Heavy low-mid punch
    this.playTone(env, {
      type: 'sine',
      freqStart: 215,
      freqEnd: 52,
      attack: 0.003,
      duration: 0.115,
      gain: 0.35,
    });
    this.playTone(env, {
      type: 'triangle',
      freqStart: 155,
      freqEnd: 62,
      attack: 0.003,
      duration: 0.095,
      gain: 0.2,
      filter: { type: 'lowpass', freqStart: 750, freqEnd: 240 },
    });
    // Crisp impact snap
    this.playNoise(env, {
      attack: 0.002,
      duration: 0.045,
      gain: 0.17,
      filterType: 'bandpass',
      freqStart: 2250,
      q: 1.2,
    });
    // Bright celebratory steel ring
    const ringFreqs = [1046.5, 1567.98, 2637.02];
    const ringGains = [0.145, 0.105, 0.055];
    ringFreqs.forEach((freq, idx) => {
      this.playTone(env, {
        type: idx === 0 ? 'triangle' : 'sine',
        freqStart: freq * v,
        startOffset: 0.005,
        attack: 0.004,
        duration: 0.195 - idx * 0.025,
        gain: ringGains[idx],
      });
    });
  }

  /** Heroic rising brass/chime chord swell (0.35s). */
  public playUltimate(): void {
    const env = this.preparePlay('ultimate');
    if (!env) return;

    // Warm heroic brass chord (C4, G4, C5) with rising filter bloom over 0.35s
    const brassNotes = [261.63, 392.0, 523.25];
    brassNotes.forEach((freq, idx) => {
      this.playTone(env, {
        type: 'sawtooth',
        freqStart: freq * 0.985,
        freqMid: { at: 0.09, value: freq },
        freqEnd: freq,
        attack: 0.12,
        duration: 0.35,
        gain: idx === 0 ? 0.115 : 0.09,
        detune: idx === 1 ? 5 : idx === 2 ? -5 : 0,
        filter: {
          type: 'lowpass',
          freqStart: 420,
          freqEnd: 2300,
          q: 1.1,
        },
      });
    });

    // Rising heroic chime arpeggio crowning the swell
    const chimes = [783.99, 1046.5, 1318.51, 1567.98];
    chimes.forEach((freq, idx) => {
      const offset = 0.02 + idx * 0.058;
      this.playTone(env, {
        type: 'triangle',
        freqStart: freq,
        startOffset: offset,
        attack: 0.008,
        duration: 0.35 - offset,
        gain: 0.11,
      });
      this.playTone(env, {
        type: 'sine',
        freqStart: freq * 2,
        startOffset: offset + 0.005,
        attack: 0.006,
        duration: Math.max(0.08, 0.34 - offset),
        gain: 0.04,
      });
    });
  }

  /** Cheerful bubbly sparkle chime. */
  public playPotion(): void {
    const env = this.preparePlay('potion');
    if (!env) return;

    // 3 playful ascending bubble bloops
    const bubbles: Array<[number, number, number]> = [
      [0.0, 320, 640],
      [0.052, 420, 840],
      [0.104, 540, 1060],
    ];
    for (const [offset, fStart, fEnd] of bubbles) {
      this.playTone(env, {
        type: 'sine',
        freqStart: fStart,
        freqEnd: fEnd,
        startOffset: offset,
        attack: 0.008,
        duration: 0.056,
        gain: 0.16,
      });
    }

    // Refreshing sparkle chimes after the gulp
    const sparkles = [1318.51, 1760.0];
    sparkles.forEach((freq, idx) => {
      this.playTone(env, {
        type: 'sine',
        freqStart: freq,
        startOffset: 0.14 + idx * 0.048,
        attack: 0.005,
        duration: 0.145,
        gain: 0.11,
      });
      this.playTone(env, {
        type: 'triangle',
        freqStart: freq * 1.5,
        startOffset: 0.145 + idx * 0.048,
        attack: 0.005,
        duration: 0.1,
        gain: 0.04,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Forging, Loot & Progression Sound Cues
  // ---------------------------------------------------------------------------

  /**
   * Crisp metallic anvil CLANG + ascending magical reward chord
   * (progressively richer and higher harmonics for Epic, Legendary, and Mystic).
   */
  public playForgeClang(rarity: ForgeRarity = 'blue'): void {
    const env = this.preparePlay('forgeClang');
    if (!env) return;

    const rarityTier =
      rarity === 'mystic' ? 3 : rarity === 'legendary' ? 2 : rarity === 'epic' ? 1 : 0;

    // 1. Crisp metallic hammer-on-anvil CLANG
    this.playNoise(env, {
      attack: 0.002,
      duration: 0.036,
      gain: 0.16,
      filterType: 'highpass',
      freqStart: 2500,
      q: 0.9,
    });
    this.playTone(env, {
      type: 'triangle',
      freqStart: 315,
      freqEnd: 180,
      attack: 0.002,
      duration: 0.065,
      gain: 0.22,
    });

    // Inharmonic steel anvil overtones (D5 base)
    const anvilBase = 587.33;
    const anvilPartials: Array<[number, number, number]> = [
      [1.0, 0.15, 0.22 + rarityTier * 0.03],
      [1.51, 0.11, 0.19 + rarityTier * 0.03],
      [2.38, 0.075, 0.16 + rarityTier * 0.025],
      [3.42, 0.045, 0.13 + rarityTier * 0.02],
    ];
    for (const [ratio, gain, dur] of anvilPartials) {
      this.playTone(env, {
        type: ratio === 1.0 ? 'triangle' : 'sine',
        freqStart: anvilBase * ratio,
        attack: 0.002,
        duration: dur,
        gain,
      });
    }

    // 2. Ascending magical reward chord scaled by rarity
    // D major / D Lydian palette
    const chordMap: Record<ForgeRarity, number[]> = {
      blue: [587.33, 739.99, 880.0], // D5, F#5, A5
      epic: [587.33, 739.99, 880.0, 1174.66], // + D6
      legendary: [587.33, 739.99, 880.0, 1108.73, 1318.51, 1760.0], // D maj9 + A6
      mystic: [587.33, 739.99, 880.0, 1174.66, 1318.51, 1661.22, 1760.0, 2349.32], // Lydian celestial cascade
    };

    const notes = chordMap[rarity] ?? chordMap.blue;
    const step = rarityTier >= 2 ? 0.046 : 0.055;
    const baseDelay = 0.075;

    notes.forEach((freq, idx) => {
      const offset = baseDelay + idx * step;
      const noteDur = 0.2 + rarityTier * 0.055;
      this.playTone(env, {
        type: 'triangle',
        freqStart: freq,
        startOffset: offset,
        attack: 0.008,
        duration: noteDur,
        gain: 0.115,
      });
      // Epic+ adds bright octave crystalline harmonic
      if (rarityTier >= 1) {
        this.playTone(env, {
          type: 'sine',
          freqStart: freq * 2,
          startOffset: offset + 0.006,
          attack: 0.006,
          duration: noteDur * 0.78,
          gain: 0.032 + rarityTier * 0.008,
        });
      }
    });

    // Epic+ warm foundation pad; Legendary/Mystic add brassy golden bloom & chorus shimmer
    if (rarityTier >= 1) {
      this.playTone(env, {
        type: 'sine',
        freqStart: 293.66, // D4
        startOffset: baseDelay,
        attack: 0.03,
        duration: 0.3 + rarityTier * 0.1,
        gain: 0.1,
      });
    }
    if (rarityTier >= 2) {
      const glowFreqs = rarity === 'mystic' ? [293.66, 440.0, 587.33] : [293.66, 440.0];
      glowFreqs.forEach((freq, idx) => {
        this.playTone(env, {
          type: 'sawtooth',
          freqStart: freq,
          startOffset: baseDelay + 0.04,
          attack: 0.08,
          duration: 0.38 + (rarity === 'mystic' ? 0.14 : 0),
          gain: 0.06,
          detune: idx % 2 === 0 ? 6 : -6,
          filter: {
            type: 'lowpass',
            freqStart: 500,
            freqEnd: rarity === 'mystic' ? 2600 : 1850,
            q: 1.0,
          },
        });
      });
    }
    if (rarity === 'mystic') {
      // Celestial detuned double-bell crown on D7
      this.playTone(env, {
        type: 'sine',
        freqStart: 2349.32,
        startOffset: baseDelay + notes.length * step * 0.85,
        attack: 0.012,
        duration: 0.34,
        gain: 0.07,
        detune: 9,
      });
      this.playTone(env, {
        type: 'sine',
        freqStart: 2349.32,
        startOffset: baseDelay + notes.length * step * 0.85,
        attack: 0.012,
        duration: 0.34,
        gain: 0.07,
        detune: -9,
      });
    }
  }

  /** Bright cascading treasure/crystal arpeggio. */
  public playClaimLoot(): void {
    const env = this.preparePlay('claimLoot');
    if (!env) return;

    // Bright C-major pentatonic cascade (C6, D6, E6, G6, C7)
    const cascade = [1046.5, 1174.66, 1318.51, 1567.98, 2093.0];
    cascade.forEach((freq, idx) => {
      const offset = idx * 0.046;
      // Crystal bell tone
      this.playTone(env, {
        type: 'sine',
        freqStart: freq,
        startOffset: offset,
        attack: 0.004,
        duration: 0.165,
        gain: 0.115,
      });
      // Crisp metallic coin clink overtone
      this.playTone(env, {
        type: 'triangle',
        freqStart: freq * 2.75,
        startOffset: offset,
        attack: 0.002,
        duration: 0.032,
        gain: 0.035,
      });
    });

    // Warm shimmer base on climax
    this.playTone(env, {
      type: 'triangle',
      freqStart: 783.99, // G5
      startOffset: 0.18,
      attack: 0.01,
      duration: 0.2,
      gain: 0.085,
    });
  }

  /** Warm triumphant 3-note stronghold fanfare. */
  public playUpgrade(): void {
    const env = this.preparePlay('upgrade');
    if (!env) return;

    // Grounded stronghold placement thump
    this.playTone(env, {
      type: 'sine',
      freqStart: 135,
      freqEnd: 62,
      attack: 0.005,
      duration: 0.09,
      gain: 0.2,
    });

    // 3-note ascending fanfare: G4 -> C5 -> E5 (+ G5 harmony)
    const motif: Array<{ offset: number; freq: number; dur: number; harmony?: number }> = [
      { offset: 0.0, freq: 392.0, dur: 0.12 },
      { offset: 0.095, freq: 523.25, dur: 0.12 },
      { offset: 0.19, freq: 659.25, dur: 0.25, harmony: 783.99 },
    ];

    for (const step of motif) {
      this.playTone(env, {
        type: 'sawtooth',
        freqStart: step.freq,
        startOffset: step.offset,
        attack: 0.012,
        duration: step.dur,
        gain: 0.085,
        filter: { type: 'lowpass', freqStart: 1550, freqEnd: 1100, q: 0.9 },
      });
      this.playTone(env, {
        type: 'triangle',
        freqStart: step.freq * 2,
        startOffset: step.offset,
        attack: 0.006,
        duration: step.dur * 0.9,
        gain: 0.09,
      });
      if (step.harmony) {
        this.playTone(env, {
          type: 'triangle',
          freqStart: step.harmony,
          startOffset: step.offset,
          attack: 0.01,
          duration: step.dur,
          gain: 0.11,
        });
        this.playTone(env, {
          type: 'sine',
          freqStart: step.harmony * 2,
          startOffset: step.offset + 0.01,
          attack: 0.008,
          duration: step.dur * 0.85,
          gain: 0.045,
        });
      }
    }
  }

  /** Sparkling crystalline WoW-style talent ding. */
  public playTalentPoint(): void {
    const env = this.preparePlay('talentPoint');
    if (!env) return;

    // Warm resonant golden body (A4)
    this.playTone(env, {
      type: 'sine',
      freqStart: 440.0,
      attack: 0.006,
      duration: 0.2,
      gain: 0.12,
    });

    // Iconic luminous crystalline DING chord (A5, E6, A6, C#7)
    const dingNotes: Array<[number, number, number, OscillatorType]> = [
      [880.0, 0.15, 0.3, 'triangle'],
      [1318.51, 0.115, 0.28, 'sine'],
      [1760.0, 0.085, 0.25, 'sine'],
      [2217.46, 0.05, 0.2, 'sine'],
    ];
    for (const [freq, gain, dur, type] of dingNotes) {
      this.playTone(env, {
        type,
        freqStart: freq,
        attack: 0.004,
        duration: dur,
        gain,
      });
    }

    // Trailing upper stardust glint
    this.playTone(env, {
      type: 'sine',
      freqStart: 2637.02, // E7
      startOffset: 0.055,
      attack: 0.006,
      duration: 0.18,
      gain: 0.045,
    });
  }

  // ---------------------------------------------------------------------------
  // Outcome Fanfares
  // ---------------------------------------------------------------------------

  /** Upbeat 4-note heroic fanfare. */
  public playVictory(): void {
    const env = this.preparePlay('victory');
    if (!env) return;

    // 4-note heroic C major ascent: C5 -> E5 -> G5 -> C6!
    const fanfare: Array<{ offset: number; freq: number; dur: number }> = [
      { offset: 0.0, freq: 523.25, dur: 0.11 },
      { offset: 0.1, freq: 659.25, dur: 0.11 },
      { offset: 0.2, freq: 783.99, dur: 0.12 },
      { offset: 0.31, freq: 1046.5, dur: 0.32 },
    ];

    for (const note of fanfare) {
      this.playTone(env, {
        type: 'sawtooth',
        freqStart: note.freq * 0.5,
        startOffset: note.offset,
        attack: 0.01,
        duration: note.dur,
        gain: 0.08,
        filter: { type: 'lowpass', freqStart: 1950, freqEnd: 1200, q: 0.9 },
      });
      this.playTone(env, {
        type: 'triangle',
        freqStart: note.freq,
        startOffset: note.offset,
        attack: 0.006,
        duration: note.dur,
        gain: 0.13,
      });
    }

    // Triumphant final chord warmth + high sparkle
    const finaleChord = [261.63, 659.25, 783.99];
    for (const freq of finaleChord) {
      this.playTone(env, {
        type: 'sine',
        freqStart: freq,
        startOffset: 0.31,
        attack: 0.015,
        duration: 0.32,
        gain: 0.08,
      });
    }
    this.playTone(env, {
      type: 'sine',
      freqStart: 1567.98, // G6 sparkle
      startOffset: 0.34,
      attack: 0.008,
      duration: 0.24,
      gain: 0.055,
    });
  }

  /** Gentle descending minor cadence. */
  public playDefeat(): void {
    const env = this.preparePlay('defeat');
    if (!env) return;

    // Soft empathetic A-minor descent: E5 -> D5 -> C5 -> A4
    const cadence: Array<{ offset: number; freq: number; dur: number }> = [
      { offset: 0.0, freq: 659.25, dur: 0.16 },
      { offset: 0.14, freq: 587.33, dur: 0.16 },
      { offset: 0.28, freq: 523.25, dur: 0.17 },
      { offset: 0.42, freq: 440.0, dur: 0.28 },
    ];

    for (const note of cadence) {
      this.playTone(env, {
        type: 'triangle',
        freqStart: note.freq,
        startOffset: note.offset,
        attack: 0.016,
        duration: note.dur,
        gain: 0.115,
        filter: { type: 'lowpass', freqStart: 1150, freqEnd: 780, q: 0.7 },
      });
    }

    // Gentle warm low A3 resolution pad
    this.playTone(env, {
      type: 'sine',
      freqStart: 220.0,
      startOffset: 0.4,
      attack: 0.03,
      duration: 0.32,
      gain: 0.1,
    });
  }

  // ---------------------------------------------------------------------------
  // Internal Synthesis & Graph Helpers
  // ---------------------------------------------------------------------------

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }

    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      const initialGain = this.muted ? 0 : MASTER_GAIN;
      setParam(masterGain.gain, initialGain, ctx.currentTime);

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const compressor = ctx.createDynamicsCompressor();
        setParam(compressor.threshold, -14, ctx.currentTime);
        setParam(compressor.knee, 18, ctx.currentTime);
        setParam(compressor.ratio, 6, ctx.currentTime);
        setParam(compressor.attack, 0.004, ctx.currentTime);
        setParam(compressor.release, 0.14, ctx.currentTime);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } else {
        masterGain.connect(ctx.destination);
      }

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.noiseBuffer = null;
      return ctx;
    } catch {
      return null;
    }
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : MASTER_GAIN;
    const param = this.masterGain.gain;
    const now = this.ctx.currentTime;
    if (typeof param.cancelScheduledValues === 'function') {
      param.cancelScheduledValues(now);
    }
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(target, now, 0.012);
    } else if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(target, now);
    } else {
      param.value = target;
    }
  }

  private preparePlay(effect: SoundEffectKey): PlaybackEnv | null {
    if (this.muted) return null;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;

    const nowMs = Date.now();
    const cooldownMs = SFX_COOLDOWNS_MS[effect];
    const lastMs = this.lastPlayedAt.get(effect);
    if (lastMs !== undefined && nowMs - lastMs < cooldownMs) {
      return null;
    }
    this.lastPlayedAt.set(effect, nowMs);

    safeResume(ctx);

    return {
      ctx,
      dest: this.masterGain,
      now: ctx.currentTime,
    };
  }

  private playTone(env: PlaybackEnv, opts: ToneOptions): void {
    const { ctx, dest, now } = env;
    const t0 = now + (opts.startOffset ?? 0);
    const attack = Math.min(opts.attack ?? 0.005, opts.duration * 0.6);
    const tEnd = t0 + Math.max(0.015, opts.duration);

    const osc = ctx.createOscillator();
    osc.type = opts.type;
    setParam(osc.frequency, Math.max(20, opts.freqStart), t0);
    if (opts.freqMid) {
      rampParamExp(osc.frequency, Math.max(20, opts.freqMid.value), t0 + opts.freqMid.at);
    }
    if (opts.freqEnd !== undefined) {
      rampParamExp(osc.frequency, Math.max(20, opts.freqEnd), tEnd);
    }
    if (opts.detune !== undefined && osc.detune) {
      setParam(osc.detune, opts.detune, t0);
    }

    const gainNode = ctx.createGain();
    setParam(gainNode.gain, GAIN_FLOOR, t0);
    rampParamLin(gainNode.gain, Math.max(GAIN_FLOOR, opts.gain), t0 + attack);
    rampParamExp(gainNode.gain, GAIN_FLOOR, tEnd);

    let lastNode: AudioNode = osc;
    if (opts.filter && typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filter.type;
      setParam(filter.frequency, Math.max(40, opts.filter.freqStart), t0);
      if (opts.filter.freqEnd !== undefined) {
        rampParamExp(filter.frequency, Math.max(40, opts.filter.freqEnd), tEnd);
      }
      if (opts.filter.q !== undefined) {
        setParam(filter.Q, opts.filter.q, t0);
      }
      lastNode.connect(filter);
      lastNode = filter;
    }

    lastNode.connect(gainNode);
    gainNode.connect(dest);

    osc.start(t0);
    osc.stop(tEnd + 0.015);
  }

  private playNoise(env: PlaybackEnv, opts: NoiseOptions): void {
    const { ctx, dest, now } = env;
    if (
      typeof ctx.createBuffer !== 'function' ||
      typeof ctx.createBufferSource !== 'function'
    ) {
      return;
    }

    const buffer = this.getNoiseBuffer(ctx);
    if (!buffer) return;

    const t0 = now + (opts.startOffset ?? 0);
    const attack = Math.min(opts.attack ?? 0.005, opts.duration * 0.5);
    const tEnd = t0 + Math.max(0.015, opts.duration);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    setParam(gainNode.gain, GAIN_FLOOR, t0);
    rampParamLin(gainNode.gain, Math.max(GAIN_FLOOR, opts.gain), t0 + attack);
    rampParamExp(gainNode.gain, GAIN_FLOOR, tEnd);

    let lastNode: AudioNode = source;
    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = opts.filterType;
      setParam(filter.frequency, Math.max(60, opts.freqStart), t0);
      if (opts.freqMid) {
        rampParamExp(filter.frequency, Math.max(60, opts.freqMid.value), t0 + opts.freqMid.at);
      }
      if (opts.freqEnd !== undefined) {
        rampParamExp(filter.frequency, Math.max(60, opts.freqEnd), tEnd);
      }
      if (opts.q !== undefined) {
        setParam(filter.Q, opts.q, t0);
      }
      lastNode.connect(filter);
      lastNode = filter;
    }

    lastNode.connect(gainNode);
    gainNode.connect(dest);

    source.start(t0);
    source.stop(tEnd + 0.015);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer;

    try {
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate * NOISE_BUFFER_DURATION_SEC));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      if (typeof buffer.getChannelData === 'function') {
        const data = buffer.getChannelData(0);
        // Deterministic fast PRNG for crisp white noise without GC pressure
        let seed = 0x9e3779b9;
        for (let i = 0; i < data.length; i++) {
          seed ^= seed << 13;
          seed ^= seed >>> 17;
          seed ^= seed << 5;
          data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
        }
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private notifyMuteListeners(): void {
    for (const listener of Array.from(this.muteListeners)) {
      try {
        listener(this.muted);
      } catch {
        // Isolate subscriber errors so one UI listener never breaks others.
      }
    }
  }

  private attachGestureListeners(): void {
    if (
      this.gestureListenersBound ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener('pointerdown', this.boundGestureUnlock, opts);
    window.addEventListener('touchstart', this.boundGestureUnlock, opts);
    window.addEventListener('keydown', this.boundGestureUnlock, opts);
    this.gestureListenersBound = true;
  }

  private detachGestureListeners(): void {
    if (
      !this.gestureListenersBound ||
      typeof window === 'undefined' ||
      typeof window.removeEventListener !== 'function'
    ) {
      return;
    }
    const opts: EventListenerOptions = { capture: true };
    window.removeEventListener('pointerdown', this.boundGestureUnlock, opts);
    window.removeEventListener('touchstart', this.boundGestureUnlock, opts);
    window.removeEventListener('keydown', this.boundGestureUnlock, opts);
    this.gestureListenersBound = false;
  }
}

/** Singleton procedural Web Audio RPG sound engine for Castle Explorer. */
export const SoundFX = new SoundEngine();

export function isMuted(): boolean {
  return SoundFX.isMuted();
}

export function setMuted(muted: boolean): void {
  SoundFX.setMuted(muted);
}

export function toggleMuted(): boolean {
  return SoundFX.toggleMuted();
}

export function subscribeMuted(listener: MuteListener): () => void {
  return SoundFX.subscribeMuted(listener);
}

export function unlockAudio(): void {
  SoundFX.unlockAudio();
}
