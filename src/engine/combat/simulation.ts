/**
 * Deterministic real-time Active Combat simulation loop.
 *
 * Pure TypeScript (zero React/DOM dependencies) with fixed 0.05s internal
 * sub-stepping so 1x/2x speed, variable frame rates, and headless Vitest runs
 * produce identical deterministic outcomes.
 */

import type {
  CombatCommand,
  CombatHero,
  CombatHeroStatsSummary,
  CombatInput,
  CombatPotionSlot,
  CombatResult,
  CombatState,
  HeroId,
  PotionId,
} from '../../types/game';
import {
  ALL_HERO_IDS,
  DEFAULT_ARENA_BOUNDS,
  FIXED_STEP_SEC,
  HERO_COMBAT_CONFIGS,
  POTION_COMBAT_CONFIGS,
  SPAWN_DURATION_SEC,
  formationToVec2,
  getFloorType,
  getPotionCooldownMult,
  getPotionMaxCharges,
  getPotionPotencyMult,
  getSpawnPortals,
  getTotalEnemiesForFloorType,
  getWingName,
  normalizeEvolution,
} from './constants';
import { applySoftSeparation, updateEnemyAI, updateHeroAI } from './ai';
import { getCombatRuntime, initCombatRuntime } from './rng';
import {
  castHeroUltimate,
  tickEnemyStatuses,
  tickHeroCombatTimers,
  tickHeroStatuses,
  updateFloatingTexts,
  updateGroundZones,
  updateProjectiles,
  updateTelegraphs,
  usePotion,
} from './skills';
import { updateSpawner } from './spawner';

function createPotionSlot(
  potionId: PotionId | null,
  alchemyLevel: number,
): CombatPotionSlot | null {
  if (!potionId) return null;
  const cfg = POTION_COMBAT_CONFIGS[potionId];
  const maxCharges = getPotionMaxCharges(alchemyLevel);
  const potencyMult = getPotionPotencyMult(alchemyLevel);
  const maxCooldownSec = cfg.baseCooldownSec * getPotionCooldownMult(alchemyLevel);
  return {
    potionId,
    charges: maxCharges,
    maxCharges,
    cooldownSec: 0,
    maxCooldownSec,
    potencyMult,
  };
}

function createInitialSummaries(): Record<HeroId, CombatHeroStatsSummary> {
  const map = {} as Record<HeroId, CombatHeroStatsSummary>;
  for (const id of ALL_HERO_IDS) {
    map[id] = {
      heroId: id,
      damageDealt: 0,
      healingDone: 0,
      damageTaken: 0,
      kills: 0,
    };
  }
  return map;
}

export function createCombatState(input: CombatInput): CombatState {
  const floor = Math.max(1, Math.floor(input.floor));
  const evolution = normalizeEvolution(input.evolution);
  const floorType = getFloorType(floor);
  const wingName = getWingName(floor);
  const arena = input.arena
    ? { width: input.arena.width, height: input.arena.height }
    : { ...DEFAULT_ARENA_BOUNDS };
  const spawnPortals = getSpawnPortals(arena);

  const heroes: CombatHero[] = input.party.map((entry) => {
    const cfg = HERO_COMBAT_CONFIGS[entry.heroId];
    const maxHp = Math.max(1, Math.round(entry.stats.maxHp));
    const startHp = Math.max(1, Math.min(maxHp, Math.round(entry.stats.hp || maxHp)));
    const pos = formationToVec2(entry.formation, arena);

    return {
      id: entry.heroId,
      name: cfg.name,
      role: cfg.role,
      accentColor: cfg.accentColor,
      skinId: entry.skinId ?? 'classic',
      alive: true,
      pos,
      facingRad: -Math.PI / 2,
      radius: cfg.radius,
      hp: startHp,
      maxHp,
      shield: 0,
      energy: 0,
      maxEnergy: 100,
      stats: {
        ...entry.stats,
        moveSpeed: entry.stats.moveSpeed || cfg.defaultMoveSpeed,
        attackRange: entry.stats.attackRange || cfg.defaultRange,
        activeSets: { ...entry.stats.activeSets },
        talentRanks: { ...entry.stats.talentRanks },
      },
      activeBranch: entry.stats.activeBranch,
      basicAttackTimerSec: 0.15,
      skill1CooldownSec: 0.6,
      skill1MaxCooldownSec: cfg.skill1CooldownSec,
      skill2CooldownSec: 1.2,
      skill2MaxCooldownSec: cfg.skill2CooldownSec,
      targetId: null,
      statuses: [],
      lastAttackAnimSec: 99,
      lastHitAnimSec: 99,
      lastUltAnimSec: 99,
      basicAttackCount: 0,
      steadyFocusTargetId: null,
      steadyFocusStacks: 0,
      phoenixBuffSec: 0,
      whirlwindChannelSec: 0,
      counterInternalCdSec: 0,
      aetherBubbleTimerSec: 5.0,
      bastionSetTimerSec: 1.0,
      guardianAngelUsed: false,
    };
  });

  const primaryPotion =
    createPotionSlot(input.potions[0], input.alchemyLevel) ??
    createPotionSlot('healing', input.alchemyLevel)!;
  const secondaryPotion = createPotionSlot(input.potions[1], input.alchemyLevel);

  const state: CombatState = {
    floor,
    evolution,
    floorType,
    wingName,
    arena,
    spawnPortals,
    elapsedSec: 0,
    spawnDurationSec: SPAWN_DURATION_SEC,
    cleanupPhase: false,
    totalEnemies: getTotalEnemiesForFloorType(floorType),
    spawnedCount: 0,
    killedCount: 0,
    currentWave: 0,
    bossId: null,
    status: 'running',
    speedMultiplier: input.speedMultiplier ?? 1,
    paused: false,
    autoUltimate: input.autoUltimate,
    autoPotion: input.autoPotion,
    autoPotionThreshold: input.autoPotionThreshold,
    heroes,
    enemies: [],
    telegraphs: [],
    projectiles: [],
    groundZones: [],
    floatingTexts: [],
    potions: [primaryPotion, secondaryPotion],
    heroSummaries: createInitialSummaries(),
  };

  initCombatRuntime(state, input.seed);
  return state;
}

function handleAutoAutomation(state: CombatState): void {
  const livingHeroes = state.heroes.filter((h) => h.alive);
  if (livingHeroes.length === 0) return;

  const hasLivingEnemies = state.enemies.some((e) => e.alive);

  // Auto-Potion
  if (state.autoPotion) {
    let minHpRatio = 1;
    for (const h of livingHeroes) {
      const ratio = h.hp / h.maxHp;
      if (ratio < minHpRatio) minHpRatio = ratio;
    }

    if (minHpRatio <= state.autoPotionThreshold) {
      // Prefer Healing Potion first, then Bastion Potion
      const healIdx = state.potions.findIndex(
        (p) => p !== null && p.potionId === 'healing' && p.charges > 0 && p.cooldownSec <= 0,
      );
      if (healIdx === 0 || healIdx === 1) {
        usePotion(state, healIdx);
      } else {
        const bastionIdx = state.potions.findIndex(
          (p) => p !== null && p.potionId === 'bastion' && p.charges > 0 && p.cooldownSec <= 0,
        );
        if (bastionIdx === 0 || bastionIdx === 1) {
          usePotion(state, bastionIdx);
        }
      }
    }

    // Use Fury Potion automatically on Elite/Boss pressure once waves ramp up
    if (hasLivingEnemies && state.elapsedSec >= 45) {
      const hasHighPriority = state.enemies.some(
        (e) =>
          e.alive &&
          (e.kind === 'elite' || e.kind === 'boss' || e.kind === 'great_boss'),
      );
      if (hasHighPriority) {
        const furyIdx = state.potions.findIndex(
          (p) => p !== null && p.potionId === 'fury' && p.charges > 0 && p.cooldownSec <= 0,
        );
        if (furyIdx === 0 || furyIdx === 1) {
          usePotion(state, furyIdx);
        }
      }
    }
  }

  // Auto-Ultimate
  if (state.autoUltimate && hasLivingEnemies) {
    for (const hero of livingHeroes) {
      if (hero.energy < hero.maxEnergy) continue;
      if (hero.id === 'lyra') {
        // Cast Divine Sanctuary when someone is meaningfully injured or Solar Ascension is active
        const needsHeal = livingHeroes.some((h) => h.hp / h.maxHp < 0.8);
        const hasSolar =
          hero.activeBranch === 'B' && (hero.stats.talentRanks['lyr_b_4'] ?? 0) > 0;
        if (!needsHeal && !hasSolar) continue;
      }
      castHeroUltimate(state, hero.id);
    }
  }
}

function stepSingleTick(state: CombatState, dt: number): void {
  if (state.status !== 'running') return;

  state.elapsedSec += dt;

  // 1. Potion cooldown ticks
  for (const p of state.potions) {
    if (p && p.cooldownSec > 0) {
      p.cooldownSec = Math.max(0, p.cooldownSec - dt);
    }
  }

  // 2. Wave spawner (strictly 180s / 75 or 100 mobs -> cleanupPhase)
  updateSpawner(state);

  // 3. Auto-Ultimate & Auto-Potion checks
  handleAutoAutomation(state);

  // 4. Hero status ticks, passive timers, and tactical AI
  for (const hero of state.heroes) {
    tickHeroCombatTimers(state, hero, dt);
    tickHeroStatuses(state, hero, dt);
  }
  for (const hero of state.heroes) {
    updateHeroAI(state, hero, dt);
  }

  // 5. Enemy status ticks & AI (movement, attacks, telegraphs)
  for (const enemy of state.enemies) {
    tickEnemyStatuses(state, enemy, dt);
  }
  for (const enemy of state.enemies) {
    updateEnemyAI(state, enemy, dt);
  }

  // 6. Soft unit separation so units stay legible on Canvas
  applySoftSeparation(state, dt);

  // 7. Resolve Telegraphs, Projectiles, GroundZones, and FloatingTexts
  updateTelegraphs(state, dt);
  updateProjectiles(state, dt);
  updateGroundZones(state, dt);
  updateFloatingTexts(state, dt);

  // 8. Prune dead enemies from active list
  if (state.enemies.some((e) => !e.alive)) {
    state.enemies = state.enemies.filter((e) => e.alive);
  }

  // 9. Victory / Defeat detection
  const anyHeroAlive = state.heroes.some((h) => h.alive);
  if (!anyHeroAlive) {
    state.status = 'defeat';
    return;
  }

  if (state.killedCount >= state.totalEnemies) {
    state.status = 'victory';
  }
}

/**
 * Advances combat by `dtSec` real seconds (scaled by `state.speedMultiplier`),
 * using fixed 0.05s internal sub-steps for deterministic stability.
 */
export function stepCombat(state: CombatState, dtSec: number): CombatState {
  if (state.paused || state.status !== 'running' || dtSec <= 0) {
    return state;
  }

  const rt = getCombatRuntime(state);
  const scaledDt = dtSec * state.speedMultiplier;
  rt.substepCarrySec += scaledDt;

  while (rt.substepCarrySec + 1e-9 >= FIXED_STEP_SEC && state.status === 'running') {
    rt.substepCarrySec = Math.max(0, rt.substepCarrySec - FIXED_STEP_SEC);
    stepSingleTick(state, FIXED_STEP_SEC);
  }

  return state;
}

export function dispatchCombatCommand(
  state: CombatState,
  cmd: CombatCommand,
): void {
  switch (cmd.type) {
    case 'toggle_pause':
      state.paused = !state.paused;
      return;
    case 'set_speed':
      state.speedMultiplier = cmd.speed;
      return;
    case 'toggle_auto_ultimate':
      state.autoUltimate = !state.autoUltimate;
      return;
    case 'toggle_auto_potion':
      state.autoPotion = !state.autoPotion;
      return;
    case 'cast_ultimate':
      if (!state.paused && state.status === 'running') {
        castHeroUltimate(state, cmd.heroId);
      }
      return;
    case 'use_potion':
      if (!state.paused && state.status === 'running') {
        usePotion(state, cmd.slotIndex);
      }
      return;
  }
}

export function extractCombatResult(state: CombatState): CombatResult {
  const summaries = {} as Record<HeroId, CombatHeroStatsSummary>;
  for (const id of ALL_HERO_IDS) {
    const s = state.heroSummaries[id];
    summaries[id] = {
      heroId: id,
      damageDealt: Math.round(s.damageDealt),
      healingDone: Math.round(s.healingDone),
      damageTaken: Math.round(s.damageTaken),
      kills: s.kills,
    };
  }

  return {
    floor: state.floor,
    evolution: state.evolution,
    floorType: state.floorType,
    wingName: state.wingName,
    outcome: state.status === 'victory' ? 'victory' : 'defeat',
    durationSec: Number(state.elapsedSec.toFixed(2)),
    killedCount: state.killedCount,
    totalEnemies: state.totalEnemies,
    survivingHeroes: state.heroes.filter((h) => h.alive).map((h) => h.id),
    heroSummaries: summaries,
  };
}
