/**
 * Tactical AI for heroes and enemies:
 * - Soft separation so units never collapse to a single pixel
 * - Threat/Aggro table with Tank 2.5x multiplier and Taunt priority
 * - Tank interception, Melee flanking, Ranged/Mage/Healer range maintenance & kiting
 * - Elite, Boss, and Great Boss telegraphed circle & cone attacks (1.3s-1.8s windup)
 */

import type {
  BossArchetype,
  CombatEnemy,
  CombatHero,
  CombatState,
  HeroId,
  Telegraph,
  Vec2,
} from '../../types/game';
import { getCombatRuntime, nextCombatId } from './rng';
import {
  angleBetween,
  applyHeroStatus,
  clampToArena,
  damageHero,
  damageHeroTruePct,
  dist,
  distSq,
  executeBasicAttack,
  executeSkill1,
  executeSkill2,
  getEffectiveHeroAS,
  getEnemyAttackSpeedFactor,
  getEnemyMoveSpeedFactor,
  normalizeAngle,
  pushFloatingText,
} from './skills';
import { spawnEnemy } from './spawner';

// ============================================================================
// Target Selection
// ============================================================================

function enemyPriorityScore(kind: CombatEnemy['kind']): number {
  switch (kind) {
    case 'great_boss':
      return 4;
    case 'boss':
      return 3;
    case 'elite':
      return 2;
    case 'normal_ranged':
      return 1.1;
    case 'normal_melee':
    default:
      return 1;
  }
}

export function selectHeroTarget(
  state: CombatState,
  hero: CombatHero,
): CombatEnemy | null {
  const visible = state.enemies.filter(
    (e) => e.alive && (e.invisibleSec ?? 0) <= 0,
  );
  if (visible.length === 0) return null;
  const vulnerable = visible.filter((e) => (e.invulnerableSec ?? 0) <= 0);
  const living = vulnerable.length > 0 ? vulnerable : visible;

  if (hero.role === 'tank') {
    // Prioritize enemies currently targeting non-tank allies (peel/intercept)
    const leaking = living.filter(
      (e) => e.targetHeroId !== null && e.targetHeroId !== hero.id,
    );
    const pool = leaking.length > 0 ? leaking : living;
    pool.sort((a, b) => {
      const pDiff = enemyPriorityScore(b.kind) - enemyPriorityScore(a.kind);
      if (Math.abs(pDiff) > 0.5) return pDiff;
      return distSq(hero.pos, a.pos) - distSq(hero.pos, b.pos);
    });
    return pool[0];
  }

  if (hero.role === 'dps_melee') {
    // Prioritize Boss/Elite or marked/vulnerable targets, else nearest
    living.sort((a, b) => {
      const aScore =
        enemyPriorityScore(a.kind) * 120 - dist(hero.pos, a.pos);
      const bScore =
        enemyPriorityScore(b.kind) * 120 - dist(hero.pos, b.pos);
      return bScore - aScore;
    });
    return living[0];
  }

  // Ranged, Mage, Healer: prefer Boss/Elite in reasonable range, else nearest
  living.sort((a, b) => {
    const aDist = dist(hero.pos, a.pos);
    const bDist = dist(hero.pos, b.pos);
    const aBonus = enemyPriorityScore(a.kind) >= 2 ? 70 : 0;
    const bBonus = enemyPriorityScore(b.kind) >= 2 ? 70 : 0;
    return bBonus - bDist - (aBonus - aDist);
  });
  return living[0];
}

export function selectEnemyTarget(
  state: CombatState,
  enemy: CombatEnemy,
): CombatHero | null {
  const livingHeroes = state.heroes.filter((h) => h.alive);
  if (livingHeroes.length === 0) return null;

  // 1. Active Taunt overrides everything if caster is alive
  const taunt = enemy.statuses.find((s) => s.type === 'taunt');
  if (taunt && taunt.tauntTargetId) {
    const taunter = livingHeroes.find((h) => h.id === taunt.tauntTargetId);
    if (taunter) {
      enemy.targetHeroId = taunter.id;
      return taunter;
    }
  }

  // 2. Highest threat on threatTable (with classic RPG 1.25x Tank aggro stickiness)
  const livingTank = livingHeroes.find((h) => h.role === 'tank') ?? null;
  const currentTank =
    livingTank && enemy.targetHeroId === livingTank.id ? livingTank : null;
  const tankThreat = livingTank ? (enemy.threatTable[livingTank.id] ?? 0) : 0;

  let bestHero: CombatHero | null = null;
  let bestThreat = 0;
  for (const h of livingHeroes) {
    const t = enemy.threatTable[h.id] ?? 0;
    if (t > bestThreat) {
      bestThreat = t;
      bestHero = h;
    }
  }
  if (bestHero && bestThreat > 0) {
    if (
      currentTank &&
      bestHero.id !== currentTank.id &&
      tankThreat > 0 &&
      bestThreat < tankThreat * 1.25
    ) {
      enemy.targetHeroId = currentTank.id;
      return currentTank;
    }
    enemy.targetHeroId = bestHero.id;
    return bestHero;
  }

  // 3. No threat yet (fresh spawn): gravitate toward Tank vanguard in courtyard defense
  let closest: CombatHero = livingHeroes[0];
  let bestScore = Infinity;
  for (const h of livingHeroes) {
    const d = dist(enemy.pos, h.pos) - (h.role === 'tank' ? 145 : 0);
    if (d < bestScore) {
      bestScore = d;
      closest = h;
    }
  }
  enemy.targetHeroId = closest.id;
  return closest;
}

// ============================================================================
// Hero Movement & Ability AI
// ============================================================================

function moveToward(
  pos: Vec2,
  dest: Vec2,
  maxStep: number,
  arena: CombatState['arena'],
): Vec2 {
  const dx = dest.x - pos.x;
  const dy = dest.y - pos.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= 0.001) return pos;
  const step = Math.min(d, maxStep);
  return clampToArena(
    {
      x: pos.x + (dx / d) * step,
      y: pos.y + (dy / d) * step,
    },
    arena,
  );
}

// ============================================================================
// Ranged Auto-Avoid (Mage, Hunter & Healer Telegraph + Boss/Elite Spacing)
// ============================================================================

export function isPointInsideTelegraph(
  point: Vec2,
  heroRadius: number,
  telegraph: Telegraph,
  marginPx = 0,
): boolean {
  if (telegraph.shape === 'line' && telegraph.endPos) {
    const vx = telegraph.endPos.x - telegraph.origin.x;
    const vy = telegraph.endPos.y - telegraph.origin.y;
    const lenSq = vx * vx + vy * vy;
    const t =
      lenSq <= 0.0001
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((point.x - telegraph.origin.x) * vx +
                (point.y - telegraph.origin.y) * vy) /
                lenSq,
            ),
          );
    const closestX = telegraph.origin.x + t * vx;
    const closestY = telegraph.origin.y + t * vy;
    const dLine = Math.hypot(point.x - closestX, point.y - closestY);
    return dLine <= (telegraph.widthPx ?? 48) * 0.5 + heroRadius + marginPx;
  }
  const d = dist(telegraph.origin, point);
  if (d > telegraph.radius + heroRadius + marginPx) return false;
  if (telegraph.shape === 'cone') {
    const ang = angleBetween(telegraph.origin, point);
    const diff = Math.abs(normalizeAngle(ang - (telegraph.angleRad ?? 0)));
    const angleMargin = marginPx > 0 ? 0.14 : 0;
    return diff <= (telegraph.coneHalfAngleRad ?? 0.6) + angleMargin;
  }
  return true;
}

export function getRangedDangerRadius(
  hero: CombatHero,
  enemy: CombatEnemy,
): number {
  switch (enemy.kind) {
    case 'great_boss':
      // Stay outside Cataclysmic Pulse (160 + heroRadius) & melee reach
      return 180;
    case 'boss':
      // Stay outside Shockwave (145 + heroRadius) & melee reach
      return 166;
    case 'elite':
      // Stay outside Heavy Cleave (95 + heroRadius) & melee reach
      return 118;
    case 'normal_melee':
      return hero.role === 'healer' ? 74 : 60;
    case 'normal_ranged':
    default:
      return hero.role === 'healer' ? 66 : 52;
  }
}

function getEnemyDangerWeight(kind: CombatEnemy['kind']): number {
  switch (kind) {
    case 'great_boss':
      return 8.5;
    case 'boss':
      return 7.5;
    case 'elite':
      return 5.5;
    case 'normal_melee':
      return 2.4;
    case 'normal_ranged':
    default:
      return 1.4;
  }
}

function computeRangedAutoAvoid(
  state: CombatState,
  hero: CombatHero,
  livingEnemies: CombatEnemy[],
  target: CombatEnemy | null,
): { dest: Vec2; speedMult: number } | null {
  let activeTelegraphs: Telegraph[] | null = null;
  let primaryTelegraph: Telegraph | null = null;
  for (const t of state.telegraphs) {
    if (t.resolved) continue;
    if (!activeTelegraphs) activeTelegraphs = [];
    activeTelegraphs.push(t);
    if (!primaryTelegraph && isPointInsideTelegraph(hero.pos, hero.radius, t, 12)) {
      primaryTelegraph = t;
    }
  }

  let primaryEnemyThreat: CombatEnemy | null = null;
  let maxEnemyUrgency = 0;
  for (const e of livingEnemies) {
    const dangerR = getRangedDangerRadius(hero, e);
    const dx = hero.pos.x - e.pos.x;
    const dy = hero.pos.y - e.pos.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < dangerR * dangerR) {
      const d = Math.sqrt(dSq);
      const urgency = (dangerR - d) * getEnemyDangerWeight(e.kind);
      if (urgency > maxEnemyUrgency) {
        maxEnemyUrgency = urgency;
        primaryEnemyThreat = e;
      }
    }
  }

  const urgentTelegraph = primaryTelegraph !== null;
  if (!urgentTelegraph && !primaryEnemyThreat) {
    return null;
  }

  const minX = 52;
  const maxX = Math.max(minX, state.arena.width - 52);
  const minY = 56;
  const maxY = Math.max(minY, state.arena.height - 56);
  const center: Vec2 = { x: state.arena.width * 0.5, y: state.arena.height * 0.5 };
  // Short-horizon lookahead (~0.25-0.3s) guarantees steepest immediate escape gradient
  // and prevents left/right ping-pong oscillation across circular AoE boundaries.
  const stepR = urgentTelegraph ? 28 : 24;

  // Keep only the top 6 highest-urgency nearby threats (Bosses/Elites always win priority),
  // keeping Auto-Avoid O(1) even in 100-mob swarm stress tests.
  const relevantEnemies: Array<{ enemy: CombatEnemy; dangerR: number; weight: number; score: number }> = [];
  for (const e of livingEnemies) {
    const dangerR = getRangedDangerRadius(hero, e);
    const maxCheck = dangerR + stepR + 2;
    const dx = hero.pos.x - e.pos.x;
    const dy = hero.pos.y - e.pos.y;
    const dSq = dx * dx + dy * dy;
    if (dSq <= maxCheck * maxCheck) {
      const weight = getEnemyDangerWeight(e.kind);
      const score = (maxCheck - Math.sqrt(dSq)) * weight;
      if (relevantEnemies.length < 6) {
        relevantEnemies.push({ enemy: e, dangerR, weight, score });
      } else {
        let minIdx = 0;
        for (let k = 1; k < 6; k++) {
          if (relevantEnemies[k].score < relevantEnemies[minIdx].score) minIdx = k;
        }
        if (score > relevantEnemies[minIdx].score) {
          relevantEnemies[minIdx] = { enemy: e, dangerR, weight, score };
        }
      }
    }
  }

  const clampSafe = (x: number, y: number): Vec2 => ({
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  });

  // Build candidate escape directions: 8 compass points + direct radial/tangent escapes
  const candidates: Vec2[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    candidates.push(
      clampSafe(hero.pos.x + Math.cos(ang) * stepR, hero.pos.y + Math.sin(ang) * stepR),
    );
  }

  if (primaryTelegraph) {
    const t = primaryTelegraph;
    const away = angleBetween(t.origin, hero.pos);
    candidates.push(
      clampSafe(hero.pos.x + Math.cos(away) * stepR, hero.pos.y + Math.sin(away) * stepR),
    );
    if (t.shape === 'cone') {
      // Sidestepping perpendicular to a frontal cone exits it much faster than backpedaling
      const coneAxis = t.angleRad ?? away;
      for (const side of [-1, 1]) {
        const perp = coneAxis + side * (Math.PI * 0.5);
        candidates.push(
          clampSafe(
            hero.pos.x + Math.cos(perp) * stepR,
            hero.pos.y + Math.sin(perp) * stepR,
          ),
        );
      }
    }
  } else if (primaryEnemyThreat) {
    const away = angleBetween(primaryEnemyThreat.pos, hero.pos);
    for (const offset of [0, 0.65, -0.65]) {
      const ang = away + offset;
      candidates.push(
        clampSafe(hero.pos.x + Math.cos(ang) * stepR, hero.pos.y + Math.sin(ang) * stepR),
      );
    }
  }

  const scorePoint = (p: Vec2): number => {
    let cost = 0;

    // 1. Active telegraphed AoEs (highest priority)
    if (activeTelegraphs) {
      for (const t of activeTelegraphs) {
        if (isPointInsideTelegraph(p, hero.radius, t, 10)) {
          const d = dist(t.origin, p);
          const depth = Math.max(0, t.radius + hero.radius + 10 - d);
          cost += 10_000 + depth * 22;
          if (t.shape === 'cone') {
            const ang = angleBetween(t.origin, p);
            const diff = Math.abs(normalizeAngle(ang - (t.angleRad ?? 0)));
            const angDepth = Math.max(0, (t.coneHalfAngleRad ?? 0.6) + 0.14 - diff);
            cost += angDepth * 320;
          }
        }
      }
    }

    // 2. Boss AoE range, Elite melee/cleave proximity, and close flankers
    for (const item of relevantEnemies) {
      const dx = p.x - item.enemy.pos.x;
      const dy = p.y - item.enemy.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < item.dangerR * item.dangerR) {
        cost += (item.dangerR - Math.sqrt(dSq)) * item.weight;
      }
    }

    // 3. Soft preference to stay within firing range (DPS) and courtyard interior (avoid gate walls)
    if (target && hero.role !== 'healer') {
      const maxFireDist = hero.stats.attackRange + target.radius;
      const dTarget = dist(p, target.pos);
      if (dTarget > maxFireDist) {
        cost += (dTarget - maxFireDist) * 0.4;
      }
    }
    cost += dist(p, center) * 0.04;

    return cost;
  };

  const currentCost = scorePoint(hero.pos);
  let bestPos: Vec2 | null = null;
  let bestCost = currentCost;

  for (const cand of candidates) {
    if (dist(hero.pos, cand) < 2) continue;
    const c = scorePoint(cand);
    if (c < bestCost) {
      bestCost = c;
      bestPos = cand;
    }
  }

  if (!bestPos) return null;
  // Require meaningful safety improvement when spacing proactively to prevent micro-jitter
  if (!urgentTelegraph && currentCost - bestCost < 4) {
    return null;
  }

  const isHeavyThreat =
    primaryEnemyThreat !== null &&
    (primaryEnemyThreat.kind === 'elite' ||
      primaryEnemyThreat.kind === 'boss' ||
      primaryEnemyThreat.kind === 'great_boss');

  return {
    dest: bestPos,
    speedMult: urgentTelegraph ? 1.15 : isHeavyThreat ? 0.98 : 0.88,
  };
}

export function updateHeroAI(
  state: CombatState,
  hero: CombatHero,
  dt: number,
): void {
  if (!hero.alive) return;
  if (hero.statuses.some((s) => s.type === 'stun')) return;

  const target = selectHeroTarget(state, hero);
  hero.targetId = target ? target.id : null;

  const moveStep = hero.stats.moveSpeed * dt;
  const range = hero.stats.attackRange;
  const livingEnemies = state.enemies.filter((e) => e.alive);

  // Movement logic by role (skip normal movement if Kael is channeling Steel Tempest)
  let isRangedRepositioning = false;
  if (!(hero.id === 'kael' && hero.whirlwindChannelSec > 0)) {
    if (hero.role === 'tank') {
      if (target) {
        const desiredDist = range + target.radius - 6;
        const isPeeling = target.targetHeroId !== null && target.targetHeroId !== hero.id;
        if (dist(hero.pos, target.pos) > desiredDist) {
          hero.pos = moveToward(
            hero.pos,
            target.pos,
            moveStep * (isPeeling ? 1.18 : 1.0),
            state.arena,
          );
        }
        hero.facingRad = angleBetween(hero.pos, target.pos);
      } else {
        // Hold courtyard center guard position between waves
        const guardSpot = { x: state.arena.width * 0.5, y: state.arena.height * 0.5 };
        if (dist(hero.pos, guardSpot) > 12) {
          hero.pos = moveToward(hero.pos, guardSpot, moveStep * 0.75, state.arena);
        }
      }
    } else if (hero.role === 'dps_melee') {
      if (target) {
        const tank = state.heroes.find((h) => h.role === 'tank' && h.alive);
        const desiredDist = range + target.radius - 6;
        // Flank beside/behind target relative to the Tank to avoid Boss frontal cones
        let dest = target.pos;
        if (tank) {
          const tankAngle = angleBetween(target.pos, tank.pos);
          const flankAngle = tankAngle + 1.35;
          dest = clampToArena(
            {
              x: target.pos.x + Math.cos(flankAngle) * (desiredDist * 0.85),
              y: target.pos.y + Math.sin(flankAngle) * (desiredDist * 0.85),
            },
            state.arena,
          );
        }
        if (dist(hero.pos, target.pos) > desiredDist || dist(hero.pos, dest) > 16) {
          hero.pos = moveToward(hero.pos, dest, moveStep, state.arena);
        }
        hero.facingRad = angleBetween(hero.pos, target.pos);
      }
    } else {
      // Mage (dps_mage), Hunter (dps_ranged), and Healer (healer):
      // Auto-Avoid active enemy AoE telegraphs, Boss AoE ranges, and approaching Elites/flankers
      const avoid = computeRangedAutoAvoid(state, hero, livingEnemies, target);
      if (avoid) {
        const prevX = hero.pos.x;
        const prevY = hero.pos.y;
        hero.pos = moveToward(hero.pos, avoid.dest, moveStep * avoid.speedMult, state.arena);
        if (Math.hypot(hero.pos.x - prevX, hero.pos.y - prevY) > 0.5) {
          isRangedRepositioning = true;
        }
      } else if (target) {
        const d = dist(hero.pos, target.pos);
        if (d > range + target.radius) {
          hero.pos = moveToward(hero.pos, target.pos, moveStep, state.arena);
        }
      }

      if (target) {
        hero.facingRad = angleBetween(hero.pos, target.pos);
      }
    }
  }

  // Ability execution
  // Healer can heal allies even between waves if someone is injured
  if (hero.role === 'healer') {
    const anyInjured = state.heroes.some((h) => h.alive && h.hp < h.maxHp * 0.96);
    if (hero.skill2CooldownSec <= 0 && (anyInjured || livingEnemies.length > 0)) {
      if (executeSkill2(state, hero, target)) return;
    }
    if (hero.skill1CooldownSec <= 0 && anyInjured) {
      if (executeSkill1(state, hero, target)) return;
    }
  } else {
    // Tank & DPS use skills when enemies are active
    if (hero.skill2CooldownSec <= 0 && livingEnemies.length > 0) {
      const canUseSkill2 =
        hero.role === 'tank'
          ? livingEnemies.some((e) => dist(hero.pos, e.pos) <= 180)
          : target !== null;
      if (canUseSkill2 && executeSkill2(state, hero, target)) {
        return;
      }
    }
    if (hero.skill1CooldownSec <= 0 && target) {
      if (executeSkill1(state, hero, target)) {
        return;
      }
    }
  }

  // Basic attack when off timer and target in range (ranged heroes pause autos during active evade steps)
  if (
    target &&
    hero.basicAttackTimerSec <= 0 &&
    !isRangedRepositioning &&
    !(hero.id === 'kael' && hero.whirlwindChannelSec > 0)
  ) {
    const d = dist(hero.pos, target.pos);
    if (d <= range + target.radius + 8) {
      executeBasicAttack(state, hero, target);
      const effAs = getEffectiveHeroAS(state, hero);
      hero.basicAttackTimerSec = 1 / Math.max(0.25, effAs);
    }
  }
}

// ============================================================================
// Enemy Movement, Attacks & Telegraphs
// ============================================================================

const CAULDRON_SUMMON_ORDER: readonly BossArchetype[] = [
  'orc_warlord',
  'shadow_rogue',
  'summoner',
  'pyro_mage',
];

const SUMMONER_HP_THRESHOLDS: readonly number[] = [
  0.85, 0.7, 0.55, 0.4, 0.25, 0.1,
];

function updateBiomeBossAI(
  state: CombatState,
  enemy: CombatEnemy,
  target: CombatHero,
  dt: number,
): boolean {
  const arch = enemy.bossArchetype;
  if (!arch) return false;
  const rt = getCombatRuntime(state);

  if (arch === 'orc_warlord') {
    // Every 7.5s: Charge a random ranged hero, dealing heavy melee damage + Stun (1.6s)
    enemy.ability1TimerSec = (enemy.ability1TimerSec ?? 7.5) - dt;
    if (enemy.ability1TimerSec <= 0) {
      enemy.ability1TimerSec = 8.5;
      const livingHeroes = state.heroes.filter((h) => h.alive);
      const rangedPool = livingHeroes.filter(
        (h) =>
          h.role === 'dps_ranged' ||
          h.role === 'dps_mage' ||
          h.role === 'healer',
      );
      const chargeTarget =
        rangedPool.length > 0
          ? rt.rng.pick(rangedPool)
          : livingHeroes.sort(
              (a, b) => distSq(enemy.pos, b.pos) - distSq(enemy.pos, a.pos),
            )[0];
      if (chargeTarget) {
        const ang = angleBetween(chargeTarget.pos, enemy.pos);
        enemy.pos = clampToArena(
          {
            x: chargeTarget.pos.x + Math.cos(ang) * (enemy.radius + chargeTarget.radius + 4),
            y: chargeTarget.pos.y + Math.sin(ang) * (enemy.radius + chargeTarget.radius + 4),
          },
          state.arena,
        );
        enemy.facingRad = angleBetween(enemy.pos, chargeTarget.pos);
        enemy.lastAttackAnimSec = 0;
        damageHero(state, chargeTarget, enemy.attackDamage * 1.35, enemy);
        applyHeroStatus(state, chargeTarget, {
          type: 'stun',
          sourceId: enemy.id,
          sourceTag: 'orc_charge_stun',
          remainingSec: 1.6,
          durationSec: 1.6,
          value: 1,
        });
        pushFloatingText(state, 'CHARGE! STUN!', 'status', {
          x: chargeTarget.pos.x,
          y: chargeTarget.pos.y - chargeTarget.radius - 14,
        }, 1.2);
        return true;
      }
    }
    return false;
  }

  if (arch === 'shadow_rogue') {
    // Every 30s: 2s Invulnerable + 40% Max HP Crimson Lotus skill
    enemy.ability2TimerSec = (enemy.ability2TimerSec ?? 30.0) - dt;
    if (enemy.ability2TimerSec <= 0) {
      enemy.ability2TimerSec = 30.0;
      enemy.invulnerableSec = 2.0;
      enemy.isCastingTelegraph = true;
      pushFloatingText(state, 'SHADOW CLOAK!', 'status', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 16,
      }, 1.6);
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: 'Crimson Lotus',
        shape: 'circle',
        origin: { x: enemy.pos.x, y: enemy.pos.y },
        radius: 260,
        elapsedSec: 0,
        durationSec: 1.85,
        damage: 0,
        maxHpPctDamage: 0.4,
        resolved: false,
      });
      return true;
    }

    // Every 5s: Become invisible (1.25s) & throw 2 daggers at melee/nearest heroes (20% Max HP each)
    enemy.ability1TimerSec = (enemy.ability1TimerSec ?? 5.0) - dt;
    if (enemy.ability1TimerSec <= 0) {
      enemy.ability1TimerSec = 5.0;
      enemy.invisibleSec = 1.25;
      pushFloatingText(state, 'VANISH!', 'status', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 12,
      }, 1.0);
      const livingHeroes = state.heroes.filter((h) => h.alive);
      const meleeHeroes = livingHeroes.filter(
        (h) => h.role === 'tank' || h.role === 'dps_melee',
      );
      const pool = meleeHeroes.length > 0 ? meleeHeroes : livingHeroes;
      for (let i = 0; i < 2; i++) {
        if (pool.length === 0) break;
        const hitHero = pool[i % pool.length];
        damageHeroTruePct(state, hitHero, 0.2, enemy);
      }
      return true;
    }
    return false;
  }

  if (arch === 'summoner') {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    const triggered = enemy.summonThresholdsTriggered ?? 0;
    if (
      triggered < SUMMONER_HP_THRESHOLDS.length &&
      hpRatio <= SUMMONER_HP_THRESHOLDS[triggered]
    ) {
      enemy.summonThresholdsTriggered = triggered + 1;
      const pIdx = triggered % state.spawnPortals.length;
      spawnEnemy(state, 'normal_melee', pIdx, {
        x: enemy.pos.x - 28,
        y: enemy.pos.y + 18,
      }, { isSummoned: true });
      spawnEnemy(state, 'normal_ranged', (pIdx + 1) % state.spawnPortals.length, {
        x: enemy.pos.x + 28,
        y: enemy.pos.y + 18,
      }, { isSummoned: true });
      if (triggered === 2 || triggered === 4) {
        spawnEnemy(state, 'elite', (pIdx + 2) % state.spawnPortals.length, {
          x: enemy.pos.x,
          y: enemy.pos.y + 30,
        }, { isSummoned: true });
      }
      pushFloatingText(state, 'SUMMON MINIONS!', 'status', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 14,
      }, 1.2);
    }
    return false;
  }

  if (arch === 'pyro_mage') {
    // Every 30s: Mana Shield (18% maxHp)
    enemy.ability2TimerSec = (enemy.ability2TimerSec ?? 30.0) - dt;
    if (enemy.ability2TimerSec <= 0) {
      enemy.ability2TimerSec = 30.0;
      const shieldAmt = Math.round(enemy.maxHp * 0.18);
      enemy.shield = Math.min(Math.round(enemy.maxHp * 0.35), enemy.shield + shieldAmt);
      pushFloatingText(state, 'MANA SHIELD!', 'shield', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 14,
      }, 1.4);
    }

    // Every 12s: Full-arena Fire Wave (60% Max HP)
    enemy.ability3TimerSec = (enemy.ability3TimerSec ?? 12.0) - dt;
    if (enemy.ability3TimerSec <= 0) {
      enemy.ability3TimerSec = 12.5;
      enemy.isCastingTelegraph = true;
      const horizontal = rt.rng.chance(0.5);
      const y = target.pos.y;
      const x = target.pos.x;
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: 'Fire Wave',
        shape: 'line',
        origin: horizontal ? { x: 24, y } : { x, y: 24 },
        endPos: horizontal
          ? { x: state.arena.width - 24, y }
          : { x, y: state.arena.height - 24 },
        widthPx: 62,
        radius: 0,
        elapsedSec: 0,
        durationSec: 1.75,
        damage: 0,
        maxHpPctDamage: 0.6,
        resolved: false,
      });
      pushFloatingText(state, 'FIRE WAVE!', 'status', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 14,
      }, 1.3);
      return true;
    }

    // Every 5s: Blink to random courtyard position + cast AoE circle telegraph
    enemy.ability1TimerSec = (enemy.ability1TimerSec ?? 5.0) - dt;
    if (enemy.ability1TimerSec <= 0) {
      enemy.ability1TimerSec = 5.2;
      enemy.pos = clampToArena(
        {
          x: rt.rng.range(60, state.arena.width - 60),
          y: rt.rng.range(60, state.arena.height - 60),
        },
        state.arena,
      );
      pushFloatingText(state, 'BLINK!', 'status', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 10,
      }, 0.9);
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: 'Arcane Nova',
        shape: 'circle',
        origin: { x: target.pos.x, y: target.pos.y },
        radius: 78,
        elapsedSec: 0,
        durationSec: 1.5,
        damage: enemy.attackDamage * 1.4,
        resolved: false,
      });
      return true;
    }
    return false;
  }

  if (arch === 'cauldron') {
    if (enemy.cauldronPhase === 'summoning') {
      enemy.invulnerableSec = 999;
      const stage = enemy.cauldronStage ?? 0;
      const hasActiveAvatar = state.enemies.some(
        (e) => e.alive && e.isSummoned && e.bossArchetype !== undefined,
      );
      if (!hasActiveAvatar) {
        if (stage < CAULDRON_SUMMON_ORDER.length) {
          const nextArch = CAULDRON_SUMMON_ORDER[stage];
          const statMult = 1 + 0.1 * stage; // +10% per previous boss
          const avatarHp = Math.round(enemy.maxHp * 0.11 * statMult);
          spawnEnemy(state, 'boss', 0, {
            x: state.arena.width * 0.5,
            y: Math.min(state.arena.height - 100, enemy.pos.y + 62),
          }, {
            isSummoned: true,
            bossArchetype: nextArch,
            statMult,
            hpOverride: avatarHp,
          });
          enemy.cauldronStage = stage + 1;
          pushFloatingText(state, `SUMMONED ${stage + 1}/4!`, 'status', {
            x: enemy.pos.x,
            y: enemy.pos.y - enemy.radius - 16,
          }, 1.5);
        } else {
          // All 4 avatars defeated -> Cauldron opens with 30s enrage countdown!
          enemy.cauldronPhase = 'exposed';
          enemy.invulnerableSec = 0;
          enemy.enrageTimerSec = 30.0;
          const exposedHp = Math.max(1, Math.round(enemy.maxHp * 0.52));
          enemy.maxHp = exposedHp;
          enemy.hp = exposedHp;
          pushFloatingText(state, 'EXPOSED! 30s!', 'status', {
            x: enemy.pos.x,
            y: enemy.pos.y - enemy.radius - 18,
          }, 2.0);
        }
      }
      return true;
    }

    // Exposed phase: 30s enrage countdown
    enemy.enrageTimerSec = Math.max(0, (enemy.enrageTimerSec ?? 30.0) - dt);
    if (enemy.enrageTimerSec <= 0) {
      pushFloatingText(state, 'CAULDRON ERUPTION!', 'enemy_damage', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 20,
      }, 2.0);
      for (const h of state.heroes) {
        if (h.alive) {
          damageHeroTruePct(state, h, 10.0, enemy);
        }
      }
    }
    return true;
  }

  return false;
}

export function updateEnemyAI(
  state: CombatState,
  enemy: CombatEnemy,
  dt: number,
): void {
  enemy.lastAttackAnimSec += dt;
  enemy.lastHitAnimSec += dt;

  if (!enemy.alive) return;

  if (!(enemy.isCastingTelegraph && (enemy.kind === 'boss' || enemy.kind === 'great_boss'))) {
    enemy.attackTimerSec = Math.max(0, enemy.attackTimerSec - dt);
  }
  enemy.specialCooldownSec = Math.max(0, enemy.specialCooldownSec - dt);
  enemy.special2CooldownSec = Math.max(0, enemy.special2CooldownSec - dt);

  // Generic Great Boss periodic signature shield (skip for Pyro Mage & Cauldron which have custom mechanics)
  if (
    enemy.kind === 'great_boss' &&
    enemy.bossArchetype !== 'pyro_mage' &&
    enemy.bossArchetype !== 'cauldron'
  ) {
    const rt = getCombatRuntime(state);
    const timer = (rt.greatBossShieldTimers[enemy.id] ?? 18.0) - dt;
    if (timer <= 0) {
      rt.greatBossShieldTimers[enemy.id] = 18.0;
      const shieldAmt = Math.round(enemy.maxHp * 0.06);
      enemy.shield = Math.min(Math.round(enemy.maxHp * 0.12), enemy.shield + shieldAmt);
      pushFloatingText(state, 'BOSS SHIELD!', 'shield', {
        x: enemy.pos.x,
        y: enemy.pos.y - enemy.radius - 14,
      }, 1.3);
    } else {
      rt.greatBossShieldTimers[enemy.id] = timer;
    }
  }

  // Pause movement/normal attacks while winding up a telegraphed AoE
  if (enemy.isCastingTelegraph) {
    return;
  }

  const target = selectEnemyTarget(state, enemy);
  if (!target) return;

  const d = dist(enemy.pos, target.pos);
  enemy.facingRad = angleBetween(enemy.pos, target.pos);

  // Biome Boss custom skills (Floors 10, 20, 30, 40, 50 & Cauldron avatars)
  if (enemy.bossArchetype && updateBiomeBossAI(state, enemy, target, dt)) {
    return;
  }

  // Check Elite / Boss / Great Boss telegraphed specials
  if (enemy.kind === 'elite' && enemy.specialCooldownSec <= 0 && d <= 130) {
    const rt = getCombatRuntime(state);
    const useCone = rt.rng.chance(0.5);
    enemy.isCastingTelegraph = true;
    enemy.specialCooldownSec = 7.8;

    if (useCone) {
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: 'Heavy Cleave',
        shape: 'cone',
        origin: { x: enemy.pos.x, y: enemy.pos.y },
        radius: 95,
        angleRad: enemy.facingRad,
        coneHalfAngleRad: 0.62,
        elapsedSec: 0,
        durationSec: 1.4,
        damage: enemy.attackDamage * 2.0,
        resolved: false,
      });
    } else {
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: 'Ground Slam',
        shape: 'circle',
        origin: { x: target.pos.x, y: target.pos.y },
        radius: 68,
        elapsedSec: 0,
        durationSec: 1.45,
        damage: enemy.attackDamage * 2.0,
        resolved: false,
      });
    }
    return;
  }

  if (enemy.kind === 'boss' || enemy.kind === 'great_boss') {
    const isGreat = enemy.kind === 'great_boss';
    if (enemy.special2CooldownSec <= 0 && d <= 190) {
      enemy.isCastingTelegraph = true;
      enemy.special2CooldownSec = isGreat ? 11.5 : 12.5;
      enemy.attackTimerSec = 1 / Math.max(0.2, enemy.attackSpeed * getEnemyAttackSpeedFactor(state, enemy));
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: isGreat ? 'Cataclysmic Pulse' : 'Shockwave',
        shape: 'circle',
        origin: { x: enemy.pos.x, y: enemy.pos.y },
        radius: isGreat ? 160 : 145,
        elapsedSec: 0,
        durationSec: 1.8,
        damage: enemy.attackDamage * (isGreat ? 0.95 : 0.9),
        resolved: false,
      });
      return;
    }

    if (enemy.specialCooldownSec <= 0 && d <= 140) {
      enemy.isCastingTelegraph = true;
      enemy.specialCooldownSec = isGreat ? 6.8 : 7.4;
      enemy.attackTimerSec = 1 / Math.max(0.2, enemy.attackSpeed * getEnemyAttackSpeedFactor(state, enemy));
      state.telegraphs.push({
        id: nextCombatId(state, 'tele'),
        sourceEnemyId: enemy.id,
        label: isGreat ? 'Sovereign Cleave' : 'Crushing Sweep',
        shape: 'cone',
        origin: { x: enemy.pos.x, y: enemy.pos.y },
        radius: isGreat ? 100 : 92,
        angleRad: enemy.facingRad,
        coneHalfAngleRad: 0.64,
        elapsedSec: 0,
        durationSec: 1.5,
        damage: enemy.attackDamage * (isGreat ? 1.65 : 1.55),
        resolved: false,
      });
      return;
    }
  }

  // Movement toward target hero
  const effRange = enemy.attackRange + target.radius;
  if (d > effRange) {
    const hasLivingTank = state.heroes.some((h) => h.alive && h.role === 'tank');
    const isHeavyPursuer =
      enemy.kind === 'elite' || enemy.kind === 'boss' || enemy.kind === 'great_boss';
    // Once the Tank falls, Elites/Bosses surge into Pursuit so solo ranged kiting cannot stall forever
    const pursuitMult = !hasLivingTank && isHeavyPursuer && target.role !== 'tank' ? 2.05 : 1.0;
    const moveSpeed = enemy.moveSpeed * getEnemyMoveSpeedFactor(enemy) * pursuitMult;
    enemy.pos = moveToward(enemy.pos, target.pos, moveSpeed * dt, state.arena);
    return;
  }

  // Execute enemy basic attack
  if (enemy.attackTimerSec <= 0) {
    enemy.lastAttackAnimSec = 0;
    const asFactor = getEnemyAttackSpeedFactor(state, enemy);
    enemy.attackTimerSec = 1 / Math.max(0.2, enemy.attackSpeed * asFactor);

    if (enemy.kind === 'normal_ranged') {
      state.projectiles.push({
        id: nextCombatId(state, 'proj'),
        faction: 'enemy',
        sourceId: enemy.id,
        pos: { x: enemy.pos.x, y: enemy.pos.y },
        targetPos: { x: target.pos.x, y: target.pos.y },
        targetId: target.id,
        speedPxPerSec: 240,
        radius: 4.5,
        color: '#E879F9',
        damage: enemy.attackDamage,
        kind: 'enemy_bolt',
        elapsedSec: 0,
        maxLifetimeSec: 2.2,
      });
    } else {
      damageHero(state, target, enemy.attackDamage, enemy);
    }
  }
}

// ============================================================================
// Soft Separation (Prevents overlapping clusters on a single pixel)
// ============================================================================

export function applySoftSeparation(state: CombatState, dt: number): void {
  const pushStrength = 110 * dt;

  // Separate heroes
  for (let i = 0; i < state.heroes.length; i++) {
    const a = state.heroes[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < state.heroes.length; j++) {
      const b = state.heroes[j];
      if (!b.alive) continue;
      const minDist = a.radius + b.radius + 6;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < minDist) {
        const nx = d > 0.01 ? dx / d : 1;
        const ny = d > 0.01 ? dy / d : 0;
        const push = Math.min((minDist - d) * 0.5, pushStrength);
        a.pos = clampToArena({ x: a.pos.x - nx * push, y: a.pos.y - ny * push }, state.arena);
        b.pos = clampToArena({ x: b.pos.x + nx * push, y: b.pos.y + ny * push }, state.arena);
      }
    }
  }

  // Separate living enemies
  const living = state.enemies.filter((e) => e.alive);
  for (let i = 0; i < living.length; i++) {
    const a = living[i];
    for (let j = i + 1; j < living.length; j++) {
      const b = living[j];
      const minDist = a.radius + b.radius + 3;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const nx = d > 0.01 ? dx / d : ((i + j) % 2 === 0 ? 1 : -1);
        const ny = d > 0.01 ? dy / d : 0.5;
        const push = Math.min((minDist - d) * 0.45, pushStrength);
        a.pos = clampToArena({ x: a.pos.x - nx * push, y: a.pos.y - ny * push }, state.arena);
        b.pos = clampToArena({ x: b.pos.x + nx * push, y: b.pos.y + ny * push }, state.arena);
      }
    }
  }
}

/** Utility export for tests to inspect current enemy target id */
export function getActiveTankHeroId(state: CombatState): HeroId | null {
  const tank = state.heroes.find((h) => h.role === 'tank' && h.alive);
  return tank ? tank.id : null;
}
