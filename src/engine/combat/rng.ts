/**
 * Lightweight deterministic seeded PRNG (Mulberry32) for reproducible
 * headless combat simulations and unit tests.
 */

import type { CombatState, EnemyKind } from '../../types/game';

export interface CombatRng {
  /** Uniform float in [0, 1) */
  next(): number;
  /** Uniform float in [min, max) */
  range(min: number, max: number): number;
  /** Uniform integer in [min, maxInclusive] */
  int(min: number, maxInclusive: number): number;
  /** True with probability prob (0..1) */
  chance(prob: number): boolean;
  /** Uniform random element from non-empty array */
  pick<T>(arr: readonly T[]): T;
}

export interface PendingSpawn {
  dueSec: number;
  kind: EnemyKind;
  portalIndex: number;
}

export interface CombatRuntime {
  rng: CombatRng;
  nextId: number;
  nextWaveIdx: number;
  pendingSpawns: PendingSpawn[];
  substepCarrySec: number;
  /** Internal timer for Kael Steel Tempest / Endless Storm channel ticks */
  channelTickCarry: Record<string, number>;
  /** Remaining ticks & total dmg for Steel Tempest base channel */
  steelTempestTargetId: string | null;
  /** Internal timer for Great Boss periodic shield (16s) */
  greatBossShieldTimers: Record<string, number>;
}

const runtimeMap = new WeakMap<CombatState, CombatRuntime>();

export function initCombatRuntime(
  state: CombatState,
  seed?: number,
): CombatRuntime {
  const rt: CombatRuntime = {
    rng: createCombatRng(seed ?? 1337 + state.floor * 7919),
    nextId: 1,
    nextWaveIdx: 0,
    pendingSpawns: [],
    substepCarrySec: 0,
    channelTickCarry: {},
    steelTempestTargetId: null,
    greatBossShieldTimers: {},
  };
  runtimeMap.set(state, rt);
  return rt;
}

export function getCombatRuntime(state: CombatState): CombatRuntime {
  let rt = runtimeMap.get(state);
  if (!rt) {
    rt = initCombatRuntime(state);
  }
  return rt;
}

export function nextCombatId(state: CombatState, prefix: string): string {
  const rt = getCombatRuntime(state);
  const id = rt.nextId++;
  return `${prefix}_${id}`;
}

export function createCombatRng(seed = 1337): CombatRng {
  let state = (seed >>> 0) || 1;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range(min: number, max: number): number {
      return min + next() * (max - min);
    },
    int(min: number, maxInclusive: number): number {
      return min + Math.floor(next() * (maxInclusive - min + 1));
    },
    chance(prob: number): boolean {
      if (prob <= 0) return false;
      if (prob >= 1) return true;
      return next() < prob;
    },
    pick<T>(arr: readonly T[]): T {
      const idx = Math.floor(next() * arr.length);
      return arr[Math.min(idx, arr.length - 1)];
    },
  };
}
