import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_MUTE_STORAGE_KEY,
  SFX_COOLDOWNS_MS,
  SoundEngine,
  SoundFX,
  isMuted,
  setMuted,
  subscribeMuted,
  toggleMuted,
  unlockAudio,
  type ForgeRarity,
} from '../src/engine/audio';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
  expTargets: number[];
}

function createMockAudioParam(initial = 0): MockAudioParam {
  const expTargets: number[] = [];
  const param: MockAudioParam = {
    value: initial,
    expTargets,
    setValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      if (val <= 0) {
        throw new RangeError(`exponentialRampToValueAtTime target must be > 0, got ${val}`);
      }
      expTargets.push(val);
      param.value = val;
    }),
    setTargetAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

class MockAudioNode {
  public readonly connections: unknown[] = [];
  public connect = vi.fn((dest: unknown) => {
    this.connections.push(dest);
    return dest;
  });
}

class MockGainNode extends MockAudioNode {
  public readonly gain = createMockAudioParam(1);
}

class MockDynamicsCompressorNode extends MockAudioNode {
  public readonly threshold = createMockAudioParam(-24);
  public readonly knee = createMockAudioParam(30);
  public readonly ratio = createMockAudioParam(12);
  public readonly attack = createMockAudioParam(0.003);
  public readonly release = createMockAudioParam(0.25);
}

class MockBiquadFilterNode extends MockAudioNode {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency = createMockAudioParam(350);
  public readonly Q = createMockAudioParam(1);
}

class MockOscillatorNode extends MockAudioNode {
  public type: OscillatorType = 'sine';
  public readonly frequency = createMockAudioParam(440);
  public readonly detune = createMockAudioParam(0);
  public startTime: number | null = null;
  public stopTime: number | null = null;
  public start = vi.fn((when = 0) => {
    this.startTime = when;
  });
  public stop = vi.fn((when = 0) => {
    this.stopTime = when;
  });
}

class MockBufferSourceNode extends MockAudioNode {
  public buffer: AudioBuffer | null = null;
  public startTime: number | null = null;
  public stopTime: number | null = null;
  public start = vi.fn((when = 0) => {
    this.startTime = when;
  });
  public stop = vi.fn((when = 0) => {
    this.stopTime = when;
  });
}

class MockAudioBuffer {
  public readonly numberOfChannels: number;
  public readonly length: number;
  public readonly sampleRate: number;
  private readonly channels: Float32Array[];

  constructor(channels: number, length: number, sampleRate: number) {
    this.numberOfChannels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: channels }, () => new Float32Array(length));
  }

  public getChannelData(channel: number): Float32Array {
    return this.channels[channel];
  }
}

class MockAudioContext {
  public static instances: MockAudioContext[] = [];

  public state: AudioContextState = 'suspended';
  public currentTime = 0;
  public sampleRate = 44100;
  public readonly destination = new MockAudioNode();

  public readonly gainNodes: MockGainNode[] = [];
  public readonly compressors: MockDynamicsCompressorNode[] = [];
  public readonly filters: MockBiquadFilterNode[] = [];
  public readonly oscillators: MockOscillatorNode[] = [];
  public readonly bufferSources: MockBufferSourceNode[] = [];
  public readonly buffers: MockAudioBuffer[] = [];

  public resume = vi.fn(() => {
    this.state = 'running';
    return Promise.resolve();
  });

  public close = vi.fn(() => {
    this.state = 'closed';
    return Promise.resolve();
  });

  constructor() {
    MockAudioContext.instances.push(this);
  }

  public createGain = vi.fn(() => {
    const node = new MockGainNode();
    this.gainNodes.push(node);
    return node;
  });

  public createDynamicsCompressor = vi.fn(() => {
    const node = new MockDynamicsCompressorNode();
    this.compressors.push(node);
    return node;
  });

  public createBiquadFilter = vi.fn(() => {
    const node = new MockBiquadFilterNode();
    this.filters.push(node);
    return node;
  });

  public createOscillator = vi.fn(() => {
    const node = new MockOscillatorNode();
    this.oscillators.push(node);
    return node;
  });

  public createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
    const buf = new MockAudioBuffer(channels, length, sampleRate);
    this.buffers.push(buf);
    return buf;
  });

  public createBufferSource = vi.fn(() => {
    const node = new MockBufferSourceNode();
    this.bufferSources.push(node);
    return node;
  });
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: vi.fn(() => {
      store.clear();
    }),
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, String(value));
    }),
  };
}

function invokeAllSoundMethods(): void {
  SoundFX.playClick();
  SoundFX.playTabSwitch();
  SoundFX.playSwordHit();
  SoundFX.playArrowShot();
  SoundFX.playSpellCast();
  SoundFX.playHealChime();
  SoundFX.playCritImpact();
  SoundFX.playUltimate();
  SoundFX.playPotion();
  SoundFX.playForgeClang('blue');
  SoundFX.playForgeClang('epic');
  SoundFX.playForgeClang('legendary');
  SoundFX.playForgeClang('mystic');
  SoundFX.playClaimLoot();
  SoundFX.playUpgrade();
  SoundFX.playTalentPoint();
  SoundFX.playVictory();
  SoundFX.playDefeat();
}

describe('Procedural Web Audio RPG Sound Engine (SoundFX)', () => {
  beforeEach(() => {
    MockAudioContext.instances = [];
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    vi.unstubAllGlobals();
    SoundFX.reset();
  });

  afterEach(() => {
    SoundFX.reset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  // ---------------------------------------------------------------------------
  // 1. Headless / Node / Vitest Safety
  // ---------------------------------------------------------------------------

  describe('Headless environment safety', () => {
    it('safely no-ops every sound method and lifecycle helper when window and AudioContext are absent', () => {
      expect(typeof window).toBe('undefined');
      expect(isMuted()).toBe(false);

      expect(() => unlockAudio()).not.toThrow();
      expect(() => invokeAllSoundMethods()).not.toThrow();

      expect(toggleMuted()).toBe(true);
      expect(isMuted()).toBe(true);
      expect(() => invokeAllSoundMethods()).not.toThrow();

      setMuted(false);
      expect(isMuted()).toBe(false);
    });

    it('gracefully handles AudioContext constructor failures without throwing', () => {
      const BrokenAudioContext = vi.fn(() => {
        throw new Error('AudioContext hardware limit exceeded');
      });
      vi.stubGlobal('AudioContext', BrokenAudioContext);

      expect(() => unlockAudio()).not.toThrow();
      expect(() => SoundFX.playClick()).not.toThrow();
      expect(() => SoundFX.playForgeClang('mystic')).not.toThrow();
      expect(BrokenAudioContext).toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Mute Persistence Toggle (castle_explorer_muted_v1)
  // ---------------------------------------------------------------------------

  describe('Mute persistence and toggle', () => {
    it('defaults to unmuted and persists toggleMuted / setMuted in localStorage under castle_explorer_muted_v1', () => {
      const storage = createMemoryStorage();
      vi.stubGlobal('localStorage', storage);
      SoundFX.reset();

      expect(AUDIO_MUTE_STORAGE_KEY).toBe('castle_explorer_muted_v1');
      expect(isMuted()).toBe(false);
      expect(SoundFX.isMuted()).toBe(false);

      // Toggle ON
      expect(toggleMuted()).toBe(true);
      expect(isMuted()).toBe(true);
      expect(storage.getItem('castle_explorer_muted_v1')).toBe('true');

      // Re-hydrating a fresh engine reads persisted muted state
      const hydrated = new SoundEngine();
      expect(hydrated.isMuted()).toBe(true);
      hydrated.reset();

      // Toggle OFF
      expect(toggleMuted()).toBe(false);
      expect(isMuted()).toBe(false);
      expect(storage.getItem('castle_explorer_muted_v1')).toBe('false');

      // Explicit setMuted
      setMuted(true);
      expect(isMuted()).toBe(true);
      expect(storage.getItem('castle_explorer_muted_v1')).toBe('true');
    });

    it('suppresses synthesis while muted and updates master gain smoothly when toggled', () => {
      const storage = createMemoryStorage();
      vi.stubGlobal('localStorage', storage);
      vi.stubGlobal('AudioContext', MockAudioContext);
      SoundFX.reset();

      // Muted before any play call: does not construct AudioContext or nodes
      setMuted(true);
      SoundFX.playSwordHit();
      SoundFX.playVictory();
      expect(MockAudioContext.instances.length).toBe(0);

      // Unmute and play -> initializes AudioContext and masterGain > 0
      setMuted(false);
      SoundFX.playClick();
      expect(MockAudioContext.instances.length).toBe(1);
      const ctx = MockAudioContext.instances[0];
      const masterGain = ctx.gainNodes[0];
      expect(masterGain.gain.value).toBeGreaterThan(0);
      expect(masterGain.gain.value).toBeLessThanOrEqual(0.8);

      const oscCountBeforeMute = ctx.oscillators.length;
      expect(oscCountBeforeMute).toBeGreaterThan(0);

      // Mute -> masterGain drops to 0 and subsequent play calls create zero nodes
      setMuted(true);
      expect(masterGain.gain.value).toBe(0);

      vi.advanceTimersByTime(500);
      SoundFX.playCritImpact();
      SoundFX.playForgeClang('legendary');
      expect(ctx.oscillators.length).toBe(oscCountBeforeMute);
    });

    it('survives hostile localStorage throwing SecurityError', () => {
      const brokenStorage = {
        getItem: vi.fn(() => {
          throw new Error('SecurityError');
        }),
        setItem: vi.fn(() => {
          throw new Error('QuotaExceededError');
        }),
      };
      vi.stubGlobal('localStorage', brokenStorage);

      expect(() => SoundFX.reset()).not.toThrow();
      expect(isMuted()).toBe(false);
      expect(() => setMuted(true)).not.toThrow();
      expect(isMuted()).toBe(true);
    });

    it('notifies subscribeMuted listeners on setMuted/toggleMuted changes and unsubscribes cleanly', () => {
      const storage = createMemoryStorage();
      vi.stubGlobal('localStorage', storage);
      SoundFX.reset();

      const observedA: boolean[] = [];
      const observedB: boolean[] = [];
      const throwingListener = vi.fn(() => {
        throw new Error('listener boom');
      });

      const unsubA = subscribeMuted((muted) => observedA.push(muted));
      const unsubThrow = subscribeMuted(throwingListener);
      const unsubB = SoundFX.subscribeMuted((muted) => observedB.push(muted));

      // No-op setMuted(false) when already false should NOT notify
      setMuted(false);
      expect(observedA).toEqual([]);
      expect(observedB).toEqual([]);

      // setMuted(true) notifies all subscribers despite one throwing
      expect(() => setMuted(true)).not.toThrow();
      expect(observedA).toEqual([true]);
      expect(observedB).toEqual([true]);
      expect(throwingListener).toHaveBeenCalledTimes(1);

      // Duplicate setMuted(true) does not re-notify
      setMuted(true);
      expect(observedA).toEqual([true]);

      // Unsubscribe A and throwing listener, then toggleMuted() -> false
      unsubA();
      unsubA(); // idempotent
      unsubThrow();
      expect(toggleMuted()).toBe(false);
      expect(observedA).toEqual([true]);
      expect(observedB).toEqual([true, false]);

      // Unsubscribe B -> no further updates
      unsubB();
      toggleMuted();
      expect(observedB).toEqual([true, false]);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Audio Graph, Unlock & Complete Sound Cue Synthesis
  // ---------------------------------------------------------------------------

  describe('Mocked AudioContext synthesis and master chain', () => {
    it('wires masterGain -> DynamicsCompressor -> destination and unlocks cleanly on first gesture', () => {
      const listeners = new Map<string, Set<EventListener>>();
      const mockWindow = {
        AudioContext: MockAudioContext,
        localStorage: createMemoryStorage(),
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type)?.add(fn);
        }),
        removeEventListener: vi.fn((type: string, fn: EventListener) => {
          listeners.get(type)?.delete(fn);
        }),
      };
      vi.stubGlobal('window', mockWindow);
      SoundFX.reset();

      // Gesture listeners registered for pointerdown, touchstart, keydown
      expect(listeners.get('pointerdown')?.size).toBe(1);
      expect(listeners.get('touchstart')?.size).toBe(1);
      expect(listeners.get('keydown')?.size).toBe(1);

      // Simulate first user gesture
      for (const fn of Array.from(listeners.get('pointerdown') ?? [])) {
        fn(new Event('pointerdown'));
      }

      expect(MockAudioContext.instances.length).toBe(1);
      const ctx = MockAudioContext.instances[0];
      expect(ctx.resume).toHaveBeenCalledTimes(1);
      expect(ctx.state).toBe('running');

      // Verify masterGain -> compressor -> destination chain
      expect(ctx.gainNodes.length).toBe(1);
      expect(ctx.compressors.length).toBe(1);
      expect(ctx.gainNodes[0].connections).toContain(ctx.compressors[0]);
      expect(ctx.compressors[0].connections).toContain(ctx.destination);
      expect(ctx.compressors[0].threshold.value).toBeLessThan(0);

      // Silent 1-sample warm-up buffer played once and gesture listeners cleaned up
      expect(ctx.bufferSources.length).toBe(1);
      expect(listeners.get('pointerdown')?.size).toBe(0);
      expect(listeners.get('touchstart')?.size).toBe(0);
      expect(listeners.get('keydown')?.size).toBe(0);
    });

    it('synthesizes every RPG sound cue cleanly with valid envelopes and stops all nodes', () => {
      vi.stubGlobal('AudioContext', MockAudioContext);
      SoundFX.reset();

      const cases: Array<{ label: string; trigger: () => void }> = [
        { label: 'playClick', trigger: () => SoundFX.playClick() },
        { label: 'playTabSwitch', trigger: () => SoundFX.playTabSwitch() },
        { label: 'playSwordHit', trigger: () => SoundFX.playSwordHit() },
        { label: 'playArrowShot', trigger: () => SoundFX.playArrowShot() },
        { label: 'playSpellCast', trigger: () => SoundFX.playSpellCast() },
        { label: 'playHealChime', trigger: () => SoundFX.playHealChime() },
        { label: 'playCritImpact', trigger: () => SoundFX.playCritImpact() },
        { label: 'playUltimate', trigger: () => SoundFX.playUltimate() },
        { label: 'playPotion', trigger: () => SoundFX.playPotion() },
        { label: 'playForgeClang(blue)', trigger: () => SoundFX.playForgeClang('blue') },
        { label: 'playForgeClang(epic)', trigger: () => SoundFX.playForgeClang('epic') },
        { label: 'playForgeClang(legendary)', trigger: () => SoundFX.playForgeClang('legendary') },
        { label: 'playForgeClang(mystic)', trigger: () => SoundFX.playForgeClang('mystic') },
        { label: 'playClaimLoot', trigger: () => SoundFX.playClaimLoot() },
        { label: 'playUpgrade', trigger: () => SoundFX.playUpgrade() },
        { label: 'playTalentPoint', trigger: () => SoundFX.playTalentPoint() },
        { label: 'playVictory', trigger: () => SoundFX.playVictory() },
        { label: 'playDefeat', trigger: () => SoundFX.playDefeat() },
      ];

      for (const testCase of cases) {
        // Advance past any cooldown between cues
        vi.advanceTimersByTime(1000);
        const beforeOsc = MockAudioContext.instances[0]?.oscillators.length ?? 0;

        expect(() => testCase.trigger(), `${testCase.label} should not throw`).not.toThrow();

        const ctx = MockAudioContext.instances[0];
        expect(ctx, `${testCase.label} should initialize AudioContext`).toBeDefined();

        const newOscs = ctx.oscillators.slice(beforeOsc);
        expect(
          newOscs.length,
          `${testCase.label} should schedule at least one oscillator`,
        ).toBeGreaterThan(0);

        for (const osc of newOscs) {
          expect(osc.start).toHaveBeenCalledTimes(1);
          expect(osc.stop).toHaveBeenCalledTimes(1);
          expect(osc.startTime).not.toBeNull();
          expect(osc.stopTime).not.toBeNull();
          expect(osc.stopTime!).toBeGreaterThan(osc.startTime!);
        }
      }

      // Noise buffer should be allocated at most once and cached across all noise effects
      const ctx = MockAudioContext.instances[0];
      expect(ctx.buffers.length).toBe(1);
    });

    it('scales playForgeClang richness and harmonic ceiling across blue < epic < legendary < mystic', () => {
      vi.stubGlobal('AudioContext', MockAudioContext);
      SoundFX.reset();

      const rarities: ForgeRarity[] = ['blue', 'epic', 'legendary', 'mystic'];
      const oscCounts: Record<ForgeRarity, number> = {
        blue: 0,
        epic: 0,
        legendary: 0,
        mystic: 0,
      };
      const peakFreqs: Record<ForgeRarity, number> = {
        blue: 0,
        epic: 0,
        legendary: 0,
        mystic: 0,
      };

      for (const rarity of rarities) {
        vi.advanceTimersByTime(500);
        const before = MockAudioContext.instances[0]?.oscillators.length ?? 0;
        SoundFX.playForgeClang(rarity);
        const ctx = MockAudioContext.instances[0];
        const spawned = ctx.oscillators.slice(before);
        oscCounts[rarity] = spawned.length;
        peakFreqs[rarity] = Math.max(...spawned.map((o) => o.frequency.value));
      }

      expect(oscCounts.epic).toBeGreaterThan(oscCounts.blue);
      expect(oscCounts.legendary).toBeGreaterThan(oscCounts.epic);
      expect(oscCounts.mystic).toBeGreaterThan(oscCounts.legendary);

      expect(peakFreqs.epic).toBeGreaterThan(peakFreqs.blue);
      expect(peakFreqs.legendary).toBeGreaterThan(peakFreqs.epic);
      expect(peakFreqs.mystic).toBeGreaterThan(peakFreqs.legendary);
    });

    it('gracefully falls back when createDynamicsCompressor is unavailable on minimal AudioContext', () => {
      class MinimalAudioContext extends MockAudioContext {
        public override createDynamicsCompressor = undefined as unknown as MockAudioContext['createDynamicsCompressor'];
      }
      vi.stubGlobal('AudioContext', MinimalAudioContext);
      SoundFX.reset();

      expect(() => SoundFX.playClick()).not.toThrow();
      const ctx = MockAudioContext.instances[0];
      expect(ctx.gainNodes[0].connections).toContain(ctx.destination);
    });

    it('supports webkitAudioContext fallback and keeps playUltimate swell around 0.35s', () => {
      vi.stubGlobal('window', {
        webkitAudioContext: MockAudioContext,
      });
      SoundFX.reset();

      SoundFX.playUltimate();
      expect(MockAudioContext.instances.length).toBe(1);
      const ctx = MockAudioContext.instances[0];
      expect(ctx.oscillators.length).toBeGreaterThanOrEqual(7);

      const maxStop = Math.max(...ctx.oscillators.map((o) => o.stopTime ?? 0));
      // 0.35s swell + tiny 15ms safety stop tail
      expect(maxStop).toBeGreaterThanOrEqual(0.35);
      expect(maxStop).toBeLessThanOrEqual(0.4);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Per-Effect Cooldown Throttling (50-Mob Active Combat Protection)
  // ---------------------------------------------------------------------------

  describe('Per-effect cooldown throttling', () => {
    it('throttles rapid 50-mob sword hit spam to 1 playback per cooldown window', () => {
      vi.stubGlobal('AudioContext', MockAudioContext);
      SoundFX.reset();

      // Simulate 50 melee hits firing on the same frame
      for (let i = 0; i < 50; i++) {
        SoundFX.playSwordHit();
      }

      const ctx = MockAudioContext.instances[0];
      const singleHitOscCount = ctx.oscillators.length;
      const singleHitNoiseCount = ctx.bufferSources.length;
      expect(singleHitOscCount).toBeGreaterThan(0);
      expect(singleHitNoiseCount).toBe(1);

      // Still inside cooldown (e.g. 50ms < 75ms) -> remains throttled
      vi.advanceTimersByTime(SFX_COOLDOWNS_MS.swordHit - 15);
      SoundFX.playSwordHit();
      expect(ctx.oscillators.length).toBe(singleHitOscCount);
      expect(ctx.bufferSources.length).toBe(singleHitNoiseCount);

      // Cross cooldown threshold -> fires a crisp second hit
      vi.advanceTimersByTime(20);
      SoundFX.playSwordHit();
      expect(ctx.oscillators.length).toBe(singleHitOscCount * 2);
      expect(ctx.bufferSources.length).toBe(singleHitNoiseCount * 2);
    });

    it('throttles arrow shots and crit impacts independently without cross-blocking different cues', () => {
      vi.stubGlobal('AudioContext', MockAudioContext);
      SoundFX.reset();

      // Trigger sword, arrow, and spell in the exact same millisecond
      SoundFX.playSwordHit();
      const afterSword = MockAudioContext.instances[0].oscillators.length;

      SoundFX.playArrowShot();
      const afterArrow = MockAudioContext.instances[0].oscillators.length;
      expect(afterArrow).toBeGreaterThan(afterSword);

      SoundFX.playSpellCast();
      const afterSpell = MockAudioContext.instances[0].oscillators.length;
      expect(afterSpell).toBeGreaterThan(afterArrow);

      // Immediate duplicate arrow shot is throttled
      SoundFX.playArrowShot();
      expect(MockAudioContext.instances[0].oscillators.length).toBe(afterSpell);

      // After arrow cooldown passes, arrow plays again while longer-cooldown victory is independent
      vi.advanceTimersByTime(SFX_COOLDOWNS_MS.arrowShot);
      SoundFX.playArrowShot();
      expect(MockAudioContext.instances[0].oscillators.length).toBeGreaterThan(afterSpell);
    });
  });
});
