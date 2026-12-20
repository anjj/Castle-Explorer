/**
 * Strict 3-minute (180s) dynamic wave spawner:
 * - Standard & Vanguard (x5) floors: 10 waves, strictly 75 enemies
 * - Castle Boss (x10) floors: 12 waves, strictly 100 enemies
 * Enters cleanupPhase at elapsedSec >= 180 with spawns permanently stopped
 * and unlimited time to finish remaining enemies until killedCount >= state.totalEnemies or party defeat.
 */

import type {
  BossArchetype,
  CombatEnemy,
  CombatState,
  EnemyKind,
  HeroId,
  Vec2,
} from '../../types/game';
import {
  ALL_HERO_IDS,
  ARENA_PADDING_PX,
  BOSS_FLOOR_SWARM_SCALE,
  BOSS_NAMES_BY_ARCHETYPE,
  BOSS_TITLES_BY_WING,
  ENEMY_ARCHETYPES,
  MOB_ATK_BASE,
  MOB_HP_BASE,
  SPAWN_DURATION_SEC,
  WING_NAMES,
  getBiomeBossArchetypeForFloor,
  getBossHpLateRampMult,
  getCombatStatScale,
  getMobAtkScale,
  getMobHpScale,
  getWavesForFloorType,
} from './constants';
import { getCombatRuntime, nextCombatId } from './rng';

function createEmptyThreatTable(): Record<HeroId, number> {
  const table = {} as Record<HeroId, number>;
  for (const id of ALL_HERO_IDS) {
    table[id] = 0;
  }
  return table;
}

function getEnemyDisplayName(
  kind: EnemyKind,
  floor: number,
  wingName: string,
  evolution = 0,
): string {
  if (kind === 'great_boss' || kind === 'boss') {
    const baseWing =
      WING_NAMES.find((w) => wingName.startsWith(w)) ?? 'Catacombs';
    const title = BOSS_TITLES_BY_WING[baseWing] ?? ENEMY_ARCHETYPES[kind].baseName;
    if (kind === 'great_boss') {
      return evolution > 0
        ? `${title} (F${floor} +${evolution})`
        : `${title} (Floor ${floor})`;
    }
    return title;
  }
  return ENEMY_ARCHETYPES[kind].baseName;
}

export interface SpawnEnemyOptions {
  isSummoned?: boolean;
  bossArchetype?: BossArchetype;
  statMult?: number;
  hpOverride?: number;
}

function initBiomeBossFields(
  enemy: CombatEnemy,
  archetype: BossArchetype,
): void {
  enemy.bossArchetype = archetype;
  switch (archetype) {
    case 'orc_warlord':
      enemy.ability1TimerSec = 7.5; // Random Charge + Stun to ranged hero
      break;
    case 'shadow_rogue':
      enemy.invisibleSec = 0;
      enemy.invulnerableSec = 0;
      enemy.ability1TimerSec = 5.0; // Vanish + 2 daggers (20% Max HP)
      enemy.ability2TimerSec = 30.0; // 2s Invuln + 40% Max HP skill
      break;
    case 'summoner':
      enemy.summonThresholdsTriggered = 0;
      enemy.ability1TimerSec = 10.0;
      break;
    case 'pyro_mage':
      enemy.ability1TimerSec = 5.0; // Blink + AoE
      enemy.ability2TimerSec = 30.0; // Mana Shield
      enemy.ability3TimerSec = 12.0; // Full-arena Fire Wave (60% Max HP)
      break;
    case 'cauldron':
      enemy.cauldronPhase = 'summoning';
      enemy.cauldronStage = 0;
      enemy.invulnerableSec = 9999; // Protected while avatars are active
      enemy.enrageTimerSec = 30.0;
      break;
  }
}

export function spawnEnemy(
  state: CombatState,
  kind: EnemyKind,
  portalIndex: number,
  overridePos?: Vec2,
  opts?: SpawnEnemyOptions,
): CombatEnemy {
  const rt = getCombatRuntime(state);
  const arch = ENEMY_ARCHETYPES[kind];
  const hpScale = getMobHpScale(state.floor, state.evolution);
  const atkScale = getMobAtkScale(state.floor, state.evolution);

  const portal =
    state.spawnPortals[portalIndex % state.spawnPortals.length] ?? {
      x: state.arena.width / 2,
      y: 28,
    };

  // Compute inward doorway step and perpendicular threshold jitter from the gate's cardinal wall
  const cx = state.arena.width / 2;
  const cy = state.arena.height / 2;
  const dxCenter = cx - portal.x;
  const dyCenter = cy - portal.y;
  const isVerticalWall = Math.abs(dxCenter) > Math.abs(dyCenter);

  let spawnX = portal.x;
  let spawnY = portal.y;
  let initialFacingRad = Math.atan2(dyCenter, dxCenter);

  if (!overridePos) {
    const inwardStep = rt.rng.range(8, 20);
    const doorJitter = rt.rng.range(-18, 18);
    if (isVerticalWall) {
      // East or West gate: step inward along X, jitter along Y doorway width
      const dirX = dxCenter >= 0 ? 1 : -1;
      spawnX = portal.x + dirX * inwardStep;
      spawnY = portal.y + doorJitter;
      initialFacingRad = dirX > 0 ? 0 : Math.PI;
    } else {
      // North or South gate: step inward along Y, jitter along X doorway width
      const dirY = dyCenter >= 0 ? 1 : -1;
      spawnX = portal.x + doorJitter;
      spawnY = portal.y + dirY * inwardStep;
      initialFacingRad = dirY > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  }

  const pos: Vec2 = overridePos
    ? { x: overridePos.x, y: overridePos.y }
    : {
        x: Math.max(
          ARENA_PADDING_PX,
          Math.min(state.arena.width - ARENA_PADDING_PX, spawnX),
        ),
        y: Math.max(
          ARENA_PADDING_PX,
          Math.min(state.arena.height - ARENA_PADDING_PX, spawnY),
        ),
      };

  const isBoss = kind === 'boss' || kind === 'great_boss';
  const statMult = opts?.statMult ?? 1.0;
  const bossArchetype =
    opts?.bossArchetype ??
    (kind === 'great_boss'
      ? getBiomeBossArchetypeForFloor(state.floor)
      : undefined);
  const swarmScale =
    state.floorType === 'boss' && !isBoss ? BOSS_FLOOR_SWARM_SCALE : 1.0;
  const bossHpRamp = isBoss
    ? getBossHpLateRampMult(state.floor, state.evolution)
    : 1.0;

  const computedMaxHp = Math.max(
    1,
    Math.round(
      MOB_HP_BASE * arch.hpMult * hpScale * swarmScale * bossHpRamp * statMult,
    ),
  );
  const maxHp = opts?.hpOverride
    ? Math.max(1, Math.round(opts.hpOverride))
    : computedMaxHp;
  const attackDamage =
    MOB_ATK_BASE * arch.atkMult * atkScale * swarmScale * statMult;
  const armor = Math.round(
    arch.armorBase * getCombatStatScale(state.floor, state.evolution) * statMult,
  );
  const baseName =
    bossArchetype && opts?.isSummoned
      ? `${BOSS_NAMES_BY_ARCHETYPE[bossArchetype]} (Avatar)`
      : bossArchetype
        ? `${BOSS_NAMES_BY_ARCHETYPE[bossArchetype]}${state.evolution > 0 ? ` (F${state.floor} +${state.evolution})` : ` (Floor ${state.floor})`}`
        : getEnemyDisplayName(kind, state.floor, state.wingName, state.evolution);
  const enemy: CombatEnemy = {
    id: nextCombatId(state, 'enemy'),
    kind,
    name: baseName,
    alive: true,
    pos,
    facingRad: initialFacingRad,
    radius: arch.radius,
    hp: maxHp,
    maxHp,
    shield: 0,
    attackDamage,
    armor,
    attackSpeed: arch.attackSpeed,
    moveSpeed: arch.moveSpeed,
    attackRange: arch.attackRange,
    attackTimerSec: rt.rng.range(0.25, 0.75),
    specialCooldownSec: kind === 'elite' ? 4.5 : isBoss ? 5.0 : 999,
    special2CooldownSec: isBoss ? 9.5 : 999,
    targetHeroId: null,
    threatTable: createEmptyThreatTable(),
    statuses: [],
    lastAttackAnimSec: 99,
    lastHitAnimSec: 99,
    isCastingTelegraph: false,
    isSummoned: opts?.isSummoned || undefined,
  };

  if (bossArchetype) {
    initBiomeBossFields(enemy, bossArchetype);
  }

  state.enemies.push(enemy);
  if (!opts?.isSummoned) {
    state.spawnedCount += 1;
  }

  if (isBoss && !opts?.isSummoned) {
    state.bossId = enemy.id;
    if (kind === 'great_boss' && bossArchetype !== 'cauldron' && bossArchetype !== 'pyro_mage') {
      rt.greatBossShieldTimers[enemy.id] = 16.0;
    }
    state.floatingTexts.push({
      id: nextCombatId(state, 'ft'),
      text: bossArchetype ? `${BOSS_NAMES_BY_ARCHETYPE[bossArchetype].toUpperCase()}!` : kind === 'great_boss' ? 'GREAT BOSS!' : 'FLOOR BOSS!',
      kind: 'status',
      pos: { x: enemy.pos.x, y: enemy.pos.y - enemy.radius - 10 },
      elapsedSec: 0,
      durationSec: 1.8,
    });
  }

  return enemy;
}

/**
 * Advances the wave timeline and drains due spawns.
 * Guarantees strictly state.totalEnemies (75 Standard/Vanguard, 100 Boss x10)
 * spawn across 0..180s and zero spawns after cleanupPhase starts at elapsedSec >= 180.
 */
export function updateSpawner(state: CombatState): void {
  if (state.cleanupPhase) {
    return;
  }

  const rt = getCombatRuntime(state);
  const waves = getWavesForFloorType(state.floorType);

  // Queue any waves whose scheduled time has arrived
  while (rt.nextWaveIdx < waves.length) {
    const wave = waves[rt.nextWaveIdx];
    if (state.elapsedSec + 1e-6 < wave.timeSec) {
      break;
    }
    rt.nextWaveIdx += 1;
    state.currentWave = wave.waveNumber;

    let offsetIndex = 0;
    for (const entry of wave.entries) {
      for (let i = 0; i < entry.count; i++) {
        const isBoss = entry.kind === 'boss' || entry.kind === 'great_boss';
        // Boss / Great Boss always marches in from the North Gate (index 0);
        // normal & elite waves distribute evenly across all 4 cardinal gates (N, S, E, W).
        const portalIndex = isBoss
          ? 0
          : (wave.waveNumber - 1 + offsetIndex) % state.spawnPortals.length;
        const dueSec = Math.min(
          SPAWN_DURATION_SEC - 0.5,
          wave.timeSec + offsetIndex * 0.35,
        );
        rt.pendingSpawns.push({
          dueSec,
          kind: entry.kind,
          portalIndex,
        });
        offsetIndex += 1;
      }
    }
  }

  const reachingCleanup = state.elapsedSec >= SPAWN_DURATION_SEC;

  // Spawn due enemies (or flush any remaining queued final-wave spawns right as 180s hits)
  if (rt.pendingSpawns.length > 0) {
    const remaining: typeof rt.pendingSpawns = [];
    for (const item of rt.pendingSpawns) {
      if (
        (reachingCleanup || state.elapsedSec + 1e-6 >= item.dueSec) &&
        state.spawnedCount < state.totalEnemies
      ) {
        spawnEnemy(state, item.kind, item.portalIndex);
      } else if (!reachingCleanup) {
        remaining.push(item);
      }
    }
    rt.pendingSpawns = remaining;
  }

  if (reachingCleanup) {
    state.cleanupPhase = true;
    rt.pendingSpawns = [];
  }
}

/** Utility helper to sum total enemies & wave count across a floor type's wave schedule */
export function countScheduledEnemies(floorType: CombatState['floorType']): {
  total: number;
  normals: number;
  elites: number;
  bosses: number;
  waveCount: number;
} {
  const waves = getWavesForFloorType(floorType);
  let normals = 0;
  let elites = 0;
  let bosses = 0;
  for (const w of waves) {
    for (const e of w.entries) {
      if (e.kind === 'normal_melee' || e.kind === 'normal_ranged') {
        normals += e.count;
      } else if (e.kind === 'elite') {
        elites += e.count;
      } else {
        bosses += e.count;
      }
    }
  }
  return {
    total: normals + elites + bosses,
    normals,
    elites,
    bosses,
    waveCount: waves.length,
  };
}
