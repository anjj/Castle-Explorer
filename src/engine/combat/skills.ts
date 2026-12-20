/**
 * Core combat resolution:
 * - All 5 heroes' Basic + Skill 1 + Skill 2 + Ultimate
 * - All 60 WoW talent nodes across 10 exclusive branches (docs/02b)
 * - All 5 Gear Set 3-piece combat effects (docs/04)
 * - All 14 StatusEffectTypes with stacking rules (docs/02b)
 * - All 3 Potions (healing, bastion, fury) with Alchemy Lab scaling (docs/05)
 * - Projectiles, GroundZones, Telegraphs, and FloatingTexts
 */

import type {
  ArenaBounds,
  CombatEnemy,
  CombatHero,
  CombatState,
  FloatingTextKind,
  GroundZone,
  HeroId,
  Projectile,
  SetId,
  StatusEffect,
  StatusEffectType,
  Vec2,
} from '../../types/game';
import {
  ARENA_PADDING_PX,
  BOSS_SLOW_EFFECTIVENESS,
  HERO_COMBAT_CONFIGS,
  MAX_SHIELD_HP_RATIO,
  MAX_SPEED_MULTIPLIER,
  MAX_VULNERABILITY_BONUS,
  POTION_COMBAT_CONFIGS,
  computeArmorMitigation,
} from './constants';
import { getCombatRuntime, nextCombatId } from './rng';

const MAX_FLOATING_TEXTS = 64;

// ============================================================================
// Geometry & Floating Text Helpers
// ============================================================================

export function distSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.sqrt(distSq(a, b));
}

export function angleBetween(from: Vec2, to: Vec2): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clampToArena(pos: Vec2, arena: ArenaBounds): Vec2 {
  return {
    x: Math.max(ARENA_PADDING_PX, Math.min(arena.width - ARENA_PADDING_PX, pos.x)),
    y: Math.max(ARENA_PADDING_PX, Math.min(arena.height - ARENA_PADDING_PX, pos.y)),
  };
}

function formatCombatNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs < 10_000) return `${Math.round(value)}`;
  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let tier = 0;
  let scaled = abs;
  while (scaled >= 1000 && tier < suffixes.length - 1) {
    scaled /= 1000;
    tier += 1;
  }
  const formatted =
    scaled >= 100
      ? Math.round(scaled).toString()
      : scaled >= 10
        ? scaled.toFixed(1).replace(/\.0$/, '')
        : scaled.toFixed(2).replace(/\.?0+$/, '');
  return `${value < 0 ? '-' : ''}${formatted}${suffixes[tier]}`;
}

export function pushFloatingText(
  state: CombatState,
  text: string,
  kind: FloatingTextKind,
  pos: Vec2,
  durationSec = 0.85,
): void {
  const rt = getCombatRuntime(state);
  if (state.floatingTexts.length >= MAX_FLOATING_TEXTS) {
    state.floatingTexts.shift();
  }
  state.floatingTexts.push({
    id: nextCombatId(state, 'ft'),
    text,
    kind,
    pos: {
      x: pos.x + rt.rng.range(-10, 10),
      y: pos.y + rt.rng.range(-6, 4),
    },
    elapsedSec: 0,
    durationSec,
  });
}

// ============================================================================
// Talent, Set & Effective Stat Queries
// ============================================================================

/** Returns allocated rank for a talent node, strictly gated to the hero's active branch */
export function getTalentRank(hero: CombatHero, nodeId: string): number {
  const branchTag = hero.activeBranch === 'A' ? '_a_' : '_b_';
  if (!nodeId.includes(branchTag)) return 0;
  return hero.stats.talentRanks[nodeId] ?? 0;
}

export function hasSet3(hero: CombatHero, setId: SetId): boolean {
  return (hero.stats.activeSets[setId] ?? 0) >= 3;
}

export function hasPartySovereignsBanner(state: CombatState): boolean {
  return state.heroes.some(
    (h) => h.alive && hasSet3(h, 'sovereigns_banner'),
  );
}

export function getInspiringLeadershipBonus(state: CombatState): number {
  const valeria = state.heroes.find((h) => h.id === 'valeria' && h.alive);
  if (!valeria) return 0;
  return getTalentRank(valeria, 'val_b_3b') * 0.05;
}

function sumUniqueBuff(statuses: StatusEffect[], type: StatusEffectType): number {
  const bySource = new Map<string, number>();
  for (const s of statuses) {
    if (s.type !== type) continue;
    const key = s.sourceTag ?? s.id;
    const prev = bySource.get(key) ?? 0;
    if (s.value > prev) {
      bySource.set(key, s.value);
    }
  }
  let total = 0;
  for (const v of bySource.values()) total += v;
  return total;
}

function maxStatusValue(statuses: StatusEffect[], type: StatusEffectType): number {
  let best = 0;
  for (const s of statuses) {
    if (s.type === type && s.value > best) {
      best = s.value;
    }
  }
  return best;
}

function getPartyPowerBuffBonus(state: CombatState, hero: CombatHero): number {
  let bonus = sumUniqueBuff(hero.statuses, 'ad_buff');
  if (hasPartySovereignsBanner(state)) {
    bonus += 0.12;
  }
  return bonus;
}

export function getEffectiveHeroAD(state: CombatState, hero: CombatHero): number {
  return hero.stats.attackDamage * (1 + getPartyPowerBuffBonus(state, hero));
}

export function getEffectiveHeroSpellDamage(
  state: CombatState,
  hero: CombatHero,
): number {
  return hero.stats.spellDamage * (1 + getPartyPowerBuffBonus(state, hero));
}

export function getEffectiveHeroPlusHealing(
  state: CombatState,
  hero: CombatHero,
): number {
  return hero.stats.plusHealing * (1 + getPartyPowerBuffBonus(state, hero));
}

/** Skill & Healing power: role primary power stat seeded by 65% of Weapon Damage implicit */
export function getEffectiveSkillPower(state: CombatState, hero: CombatHero): number {
  const powerBonus = getPartyPowerBuffBonus(state, hero);
  const basePower =
    hero.role === 'dps_mage'
      ? hero.stats.spellDamage
      : hero.role === 'healer'
        ? hero.stats.plusHealing
        : hero.stats.attackDamage;
  return (basePower + hero.stats.weaponDamage * 0.65) * (1 + powerBonus);
}

export function getEffectiveHeroArmor(state: CombatState, hero: CombatHero): number {
  let armBonus = sumUniqueBuff(hero.statuses, 'armor_buff');
  if (hasPartySovereignsBanner(state)) {
    armBonus += 0.1;
  }
  return hero.stats.armor * (1 + armBonus);
}

function getMeleeEnemiesNear(state: CombatState, pos: Vec2, radius: number): number {
  const r2 = radius * radius;
  let count = 0;
  for (const e of state.enemies) {
    if (e.alive && distSq(pos, e.pos) <= r2) {
      count += 1;
    }
  }
  return count;
}

export function getEffectiveHeroAS(state: CombatState, hero: CombatHero): number {
  let bonus = sumUniqueBuff(hero.statuses, 'haste_buff');
  bonus += getInspiringLeadershipBonus(state);

  // Kael Branch B T3b: Wave Adrenaline (+4%/+8% AS per melee enemy, max 5)
  if (hero.id === 'kael') {
    const rank = getTalentRank(hero, 'kae_b_3b');
    if (rank > 0) {
      const nearby = Math.min(5, getMeleeEnemiesNear(state, hero.pos, 92));
      bonus += nearby * rank * 0.04;
    }
  }

  // Sylva Branch A Capstone: Phoenix Shot (+45% AS for 6s)
  if (hero.id === 'sylva' && hero.phoenixBuffSec > 0) {
    bonus += 0.45;
  }

  const mult = Math.max(0.4, Math.min(MAX_SPEED_MULTIPLIER, 1 + bonus));
  return Math.min(MAX_SPEED_MULTIPLIER * 1.4, hero.stats.attackSpeed * mult);
}

export function getEffectiveHeroCS(state: CombatState, hero: CombatHero): number {
  let bonus = sumUniqueBuff(hero.statuses, 'haste_buff');
  bonus += getInspiringLeadershipBonus(state);

  // Morgana Branch A T3b: Relentless Embers (+4%/+8% CS per burning enemy, max 6)
  if (hero.id === 'morgana') {
    const rank = getTalentRank(hero, 'mor_a_3b');
    if (rank > 0) {
      let burning = 0;
      for (const e of state.enemies) {
        if (e.alive && e.statuses.some((s) => s.type === 'burn')) {
          burning += 1;
        }
      }
      bonus += Math.min(6, burning) * rank * 0.04;
    }
  }

  const mult = Math.max(0.4, Math.min(MAX_SPEED_MULTIPLIER, 1 + bonus));
  return Math.min(MAX_SPEED_MULTIPLIER, hero.stats.castingSpeed * mult);
}

export function getHeroDamageReduction(hero: CombatHero): number {
  let remaining = 1;
  const bySource = new Map<string, number>();
  for (const s of hero.statuses) {
    if (s.type !== 'dr_buff') continue;
    const key = s.sourceTag ?? s.id;
    const prev = bySource.get(key) ?? 0;
    if (s.value > prev) bySource.set(key, s.value);
  }
  for (const dr of bySource.values()) {
    remaining *= 1 - Math.min(0.75, Math.max(0, dr));
  }

  // Valeria Branch A T2: Shield Wall (take 15% less damage while shield holds)
  if (hero.id === 'valeria' && hero.shield > 0 && getTalentRank(hero, 'val_a_2') > 0) {
    remaining *= 0.85;
  }

  return Math.min(0.8, 1 - remaining);
}

export function getEnemyEffectiveArmor(enemy: CombatEnemy): number {
  const shred = Math.min(0.75, maxStatusValue(enemy.statuses, 'armor_shred'));
  return Math.max(0, enemy.armor * (1 - shred));
}

export function getEnemyVulnerabilityMult(enemy: CombatEnemy): number {
  const totalVuln = Math.min(
    MAX_VULNERABILITY_BONUS,
    sumUniqueBuff(enemy.statuses, 'vulnerability'),
  );
  return 1 + totalVuln;
}

export function isEnemySlowed(enemy: CombatEnemy): boolean {
  return enemy.statuses.some(
    (s) => s.type === 'slow' && s.sourceTag !== 'unyielding_presence',
  );
}

export function getEnemyMoveSpeedFactor(enemy: CombatEnemy): number {
  let maxSlow = 0;
  for (const s of enemy.statuses) {
    if (s.type === 'slow' && s.sourceTag !== 'unyielding_presence') {
      if (s.value > maxSlow) maxSlow = s.value;
    }
  }
  const isBoss = enemy.kind === 'boss' || enemy.kind === 'great_boss';
  const effectiveSlow = Math.min(
    0.7,
    maxSlow * (isBoss ? BOSS_SLOW_EFFECTIVENESS : 1.0),
  );
  return Math.max(0.25, 1 - effectiveSlow);
}

export function getEnemyAttackSpeedFactor(
  state: CombatState,
  enemy: CombatEnemy,
): number {
  let asSlow = 0;
  // Valeria val_a_3b Unyielding Presence (-12% / -24% AS)
  for (const s of enemy.statuses) {
    if (s.type === 'slow' && s.sourceTag === 'unyielding_presence') {
      asSlow = Math.max(asSlow, s.value);
    }
  }
  // Sylva syl_b_3b Hunting Net (slowed enemies attack 15% / 30% slower)
  if (isEnemySlowed(enemy)) {
    const sylva = state.heroes.find((h) => h.id === 'sylva' && h.alive);
    if (sylva) {
      const netRank = getTalentRank(sylva, 'syl_b_3b');
      if (netRank > 0) {
        asSlow = Math.max(asSlow, netRank * 0.15);
      }
    }
  }
  return Math.max(0.35, 1 - asSlow);
}

export function getEnemyDamageFactor(enemy: CombatEnemy): number {
  const down = Math.min(0.6, maxStatusValue(enemy.statuses, 'dmg_down'));
  return Math.max(0.4, 1 - down);
}

export function getEffectiveCooldown(
  state: CombatState,
  hero: CombatHero,
  baseCd: number,
  scaling: 'none' | 'attackSpeed' | 'castingSpeed',
): number {
  if (scaling === 'castingSpeed') {
    const cs = getEffectiveHeroCS(state, hero);
    return Math.max(1.2, baseCd / Math.max(0.5, cs));
  }
  if (scaling === 'attackSpeed') {
    const asRatio = getEffectiveHeroAS(state, hero) / Math.max(0.5, hero.stats.attackSpeed);
    const totalAsFactor = Math.max(0.6, Math.min(2.2, hero.stats.attackSpeed * asRatio));
    return Math.max(1.5, baseCd / Math.max(0.75, 0.5 + 0.5 * totalAsFactor));
  }
  return baseCd;
}

// ============================================================================
// Status Effects Management
// ============================================================================

export function syncHeroShield(hero: CombatHero): void {
  let total = 0;
  for (const s of hero.statuses) {
    if (s.type === 'shield' && s.value > 0) {
      total += s.value;
    }
  }
  const cap = hero.maxHp * MAX_SHIELD_HP_RATIO;
  hero.shield = Math.min(cap, total);
}

export function applyHeroStatus(
  state: CombatState,
  hero: CombatHero,
  input: Omit<StatusEffect, 'id'>,
): void {
  if (!hero.alive) return;

  // Kael is immune to Slow during Steel Tempest
  if (input.type === 'slow' && hero.id === 'kael' && hero.whirlwindChannelSec > 0) {
    return;
  }

  if (input.type === 'shield') {
    // Replace same sourceTag shield if exists, else stack up to 50% Max HP cap
    if (input.sourceTag) {
      const existing = hero.statuses.find(
        (s) => s.type === 'shield' && s.sourceTag === input.sourceTag,
      );
      if (existing) {
        existing.value = Math.max(existing.value, input.value);
        existing.remainingSec = input.durationSec;
        existing.durationSec = input.durationSec;
        syncHeroShield(hero);
        return;
      }
    }
    const cap = hero.maxHp * MAX_SHIELD_HP_RATIO;
    const headroom = Math.max(0, cap - hero.shield);
    const applied = Math.min(input.value, headroom > 0 ? headroom : input.value * 0.25);
    hero.statuses.push({
      ...input,
      id: nextCombatId(state, 'st'),
      value: Math.max(1, applied),
    });
    syncHeroShield(hero);
    return;
  }

  if (input.type === 'hot') {
    const key = input.sourceTag ?? `${input.sourceId}_hot`;
    const existing = hero.statuses.find(
      (s) => s.type === 'hot' && (s.sourceTag ?? `${s.sourceId}_hot`) === key,
    );
    if (existing) {
      existing.remainingSec = input.durationSec;
      existing.durationSec = input.durationSec;
      existing.value = Math.max(existing.value, input.value);
      return;
    }
    hero.statuses.push({
      ...input,
      id: nextCombatId(state, 'st'),
      sourceTag: key,
      tickTimerSec: 0,
    });
    return;
  }

  // Unique per sourceTag buffs (ad_buff, haste_buff, armor_buff, dr_buff, atonement)
  const match = hero.statuses.find(
    (s) =>
      s.type === input.type &&
      (input.sourceTag ? s.sourceTag === input.sourceTag : s.sourceId === input.sourceId),
  );
  if (match) {
    match.remainingSec = Math.max(match.remainingSec, input.durationSec);
    match.durationSec = Math.max(match.durationSec, input.durationSec);
    match.value = Math.max(match.value, input.value);
    return;
  }

  hero.statuses.push({
    ...input,
    id: nextCombatId(state, 'st'),
  });
}

export function applyEnemyStatus(
  state: CombatState,
  enemy: CombatEnemy,
  input: Omit<StatusEffect, 'id'>,
): void {
  if (!enemy.alive) return;

  if (input.type === 'taunt') {
    const existing = enemy.statuses.find((s) => s.type === 'taunt');
    if (existing) {
      existing.remainingSec = input.durationSec;
      existing.durationSec = input.durationSec;
      existing.tauntTargetId = input.tauntTargetId;
      existing.sourceId = input.sourceId;
    } else {
      enemy.statuses.push({
        ...input,
        id: nextCombatId(state, 'st'),
      });
    }
    if (input.tauntTargetId) {
      enemy.targetHeroId = input.tauntTargetId;
      // Classic RPG Taunt threat snap: match highest threat + buffer so Tank holds aggro after Taunt expires
      let maxThreat = 0;
      for (const val of Object.values(enemy.threatTable)) {
        if (val > maxThreat) maxThreat = val;
      }
      enemy.threatTable[input.tauntTargetId] = Math.max(
        enemy.threatTable[input.tauntTargetId] ?? 0,
        maxThreat * 1.15 + 35,
      );
    }
    return;
  }

  if (input.type === 'bleed') {
    const existing = enemy.statuses.find((s) => s.type === 'bleed');
    if (existing) {
      existing.remainingSec = input.durationSec;
      existing.durationSec = input.durationSec;
      existing.stacks = Math.min(2, (existing.stacks ?? 1) + 1);
      existing.value = Math.max(existing.value, input.value);
      existing.sourceId = input.sourceId;
    } else {
      enemy.statuses.push({
        ...input,
        id: nextCombatId(state, 'st'),
        stacks: 1,
        tickTimerSec: 0,
      });
    }
    return;
  }

  if (input.type === 'burn') {
    const existing = enemy.statuses.find((s) => s.type === 'burn');
    if (existing) {
      existing.remainingSec = Math.max(existing.remainingSec, input.durationSec);
      existing.durationSec = Math.max(existing.durationSec, input.durationSec);
      if (input.value >= existing.value) {
        existing.value = input.value;
        existing.sourceId = input.sourceId;
      }
    } else {
      enemy.statuses.push({
        ...input,
        id: nextCombatId(state, 'st'),
        tickTimerSec: 0,
      });
    }
    return;
  }

  // Refresh same sourceTag for debuffs (armor_shred, vulnerability, slow, dmg_down)
  const existing = enemy.statuses.find(
    (s) =>
      s.type === input.type &&
      (input.sourceTag ? s.sourceTag === input.sourceTag : s.sourceId === input.sourceId),
  );
  if (existing) {
    existing.remainingSec = Math.max(existing.remainingSec, input.durationSec);
    existing.durationSec = Math.max(existing.durationSec, input.durationSec);
    existing.value = Math.max(existing.value, input.value);
    return;
  }

  enemy.statuses.push({
    ...input,
    id: nextCombatId(state, 'st'),
  });
}

export function tickHeroStatuses(
  state: CombatState,
  hero: CombatHero,
  dt: number,
): void {
  if (!hero.alive) return;
  const kept: StatusEffect[] = [];

  for (const s of hero.statuses) {
    s.remainingSec -= dt;

    if (s.type === 'hot') {
      s.tickTimerSec = (s.tickTimerSec ?? 0) + dt;
      while (s.tickTimerSec >= 1.0) {
        s.tickTimerSec -= 1.0;
        const sourceHero = state.heroes.find((h) => h.id === s.sourceId);
        healHero(state, hero, s.value, sourceHero, false);
      }
    }

    if (s.remainingSec > 0 && (s.type !== 'shield' || s.value > 0.1)) {
      kept.push(s);
    }
  }

  hero.statuses = kept;
  syncHeroShield(hero);
}

export function tickEnemyStatuses(
  state: CombatState,
  enemy: CombatEnemy,
  dt: number,
): void {
  if (!enemy.alive) return;
  if (enemy.invisibleSec && enemy.invisibleSec > 0) {
    enemy.invisibleSec = Math.max(0, enemy.invisibleSec - dt);
  }
  if (enemy.invulnerableSec && enemy.invulnerableSec > 0) {
    enemy.invulnerableSec = Math.max(0, enemy.invulnerableSec - dt);
  }
  const kept: StatusEffect[] = [];

  for (const s of enemy.statuses) {
    s.remainingSec -= dt;

    if ((s.type === 'bleed' || s.type === 'burn') && enemy.alive) {
      s.tickTimerSec = (s.tickTimerSec ?? 0) + dt;
      while (s.tickTimerSec >= 1.0 && enemy.alive) {
        s.tickTimerSec -= 1.0;
        const sourceHero =
          state.heroes.find((h) => h.id === s.sourceId) ??
          state.heroes.find((h) => h.alive);
        if (sourceHero) {
          const stacks = s.type === 'bleed' ? s.stacks ?? 1 : 1;
          let leechPct = 0;
          if (s.type === 'bleed' && sourceHero.id === 'kael') {
            leechPct = getTalentRank(sourceHero, 'kae_a_3b') * 0.06;
          }
          damageEnemy(state, sourceHero, enemy, s.value * stacks, {
            isDot: true,
            leechPct,
            allowAtonement: false,
          });
        }
      }
    }

    if (s.remainingSec > 0) {
      kept.push(s);
    }
  }

  enemy.statuses = kept;
}

// ============================================================================
// Damage, Healing, Energy & Death Pipeline
// ============================================================================

export function addHeroEnergy(hero: CombatHero, rawAmount: number): void {
  if (!hero.alive || rawAmount <= 0) return;
  const gain = rawAmount * (1 + Math.max(0, hero.stats.ultGenPct));
  hero.energy = Math.min(hero.maxEnergy, hero.energy + gain);
}

export function findLowestHpAlly(
  state: CombatState,
  count = 1,
): CombatHero[] {
  const living = state.heroes
    .filter((h) => h.alive)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  return living.slice(0, count);
}

export function healHero(
  state: CombatState,
  target: CombatHero,
  rawAmount: number,
  sourceHero?: CombatHero,
  isFromPotion = false,
): number {
  if (!target.alive || rawAmount <= 0) return 0;
  const amount = Math.max(1, Math.round(rawAmount));
  const missing = Math.max(0, target.maxHp - target.hp);
  const actual = Math.min(missing, amount);
  target.hp += actual;

  if (sourceHero) {
    state.heroSummaries[sourceHero.id].healingDone += actual > 0 ? actual : amount * 0.1;

    // Sacred Dawn 3/3: heals grant a Shield equal to 20% of amount healed + 10% AS for 4s
    if (!isFromPotion && hasSet3(sourceHero, 'sacred_dawn')) {
      const shieldVal = Math.max(1, Math.round(amount * 0.2));
      applyHeroStatus(state, target, {
        type: 'shield',
        sourceId: sourceHero.id,
        sourceTag: 'sacred_dawn_shield',
        remainingSec: 4,
        durationSec: 4,
        value: shieldVal,
      });
      applyHeroStatus(state, target, {
        type: 'haste_buff',
        sourceId: sourceHero.id,
        sourceTag: 'sacred_dawn_3pc',
        remainingSec: 4,
        durationSec: 4,
        value: 0.1,
      });
    }
  }

  if (actual >= 1) {
    pushFloatingText(state, `+${formatCombatNumber(actual)}`, 'heal', {
      x: target.pos.x,
      y: target.pos.y - target.radius - 4,
    });
  }

  return actual;
}

export function damageHero(
  state: CombatState,
  hero: CombatHero,
  rawDamage: number,
  sourceEnemy?: CombatEnemy,
): number {
  if (!hero.alive || rawDamage <= 0) return 0;

  const enemyDmgFactor = sourceEnemy ? getEnemyDamageFactor(sourceEnemy) : 1;
  const armor = getEffectiveHeroArmor(state, hero);
  const mitigation = computeArmorMitigation(armor, state.floor, state.evolution);
  const dr = getHeroDamageReduction(hero);

  const mitigated = Math.max(
    1,
    rawDamage * enemyDmgFactor * (1 - mitigation) * (1 - dr),
  );
  const totalDamage = Math.round(mitigated);

  let remaining = totalDamage;

  // Absorb from shields first
  if (hero.shield > 0) {
    for (const s of hero.statuses) {
      if (s.type !== 'shield' || s.value <= 0 || remaining <= 0) continue;
      const absorbed = Math.min(s.value, remaining);
      s.value -= absorbed;
      remaining -= absorbed;
    }
    hero.statuses = hero.statuses.filter(
      (s) => s.type !== 'shield' || s.value > 0.1,
    );
    syncHeroShield(hero);
  }

  if (remaining > 0) {
    hero.hp -= remaining;
  }

  hero.lastHitAnimSec = 0;
  state.heroSummaries[hero.id].damageTaken += totalDamage;

  // Generate energy on taking damage
  const energyFromHit = Math.max(
    1.5,
    Math.min(10, (totalDamage / Math.max(1, hero.maxHp)) * 22),
  );
  addHeroEnergy(hero, energyFromHit);

  if (remaining > 0) {
    pushFloatingText(state, `-${formatCombatNumber(remaining)}`, 'enemy_damage', {
      x: hero.pos.x,
      y: hero.pos.y - hero.radius - 2,
    });
  } else {
    pushFloatingText(state, 'ABSORB', 'shield', {
      x: hero.pos.x,
      y: hero.pos.y - hero.radius - 2,
    }, 0.6);
  }

  // Valeria Branch A T3a: Heavy Counter (reflect 15%/30% Armor as melee AoE, 1.5s ICD)
  if (hero.id === 'valeria' && hero.counterInternalCdSec <= 0) {
    const rank = getTalentRank(hero, 'val_a_3a');
    if (rank > 0) {
      hero.counterInternalCdSec = 1.5;
      const reflectDmg = armor * (rank * 0.15);
      for (const e of state.enemies) {
        if (e.alive && dist(hero.pos, e.pos) <= 92) {
          damageEnemy(state, hero, e, reflectDmg, {
            isSkill: true,
            threatMult: 1.8,
          });
        }
      }
    }
  }

  // Lethal blow check -> Lyra Guardian Angel (lyr_a_4) once-per-run save
  if (hero.hp <= 0) {
    const lyra = state.heroes.find(
      (h) =>
        h.id === 'lyra' &&
        h.alive &&
        getTalentRank(h, 'lyr_a_4') > 0 &&
        !h.guardianAngelUsed,
    );
    if (lyra) {
      lyra.guardianAngelUsed = true;
      const restoredHp = Math.max(1, Math.round(hero.maxHp * 0.25));
      hero.hp = restoredHp;
      state.heroSummaries[lyra.id].healingDone += restoredHp;
      applyHeroStatus(state, hero, {
        type: 'shield',
        sourceId: lyra.id,
        sourceTag: 'guardian_angel_shield',
        remainingSec: 2.0,
        durationSec: 2.0,
        value: Math.round(hero.maxHp * 0.25),
      });
      pushFloatingText(
        state,
        'GUARDIAN ANGEL!',
        'shield',
        { x: hero.pos.x, y: hero.pos.y - hero.radius - 14 },
        1.5,
      );
      return totalDamage;
    }

    hero.hp = 0;
    hero.alive = false;
    hero.shield = 0;
    hero.statuses = [];
    pushFloatingText(
      state,
      'FALLEN',
      'enemy_damage',
      { x: hero.pos.x, y: hero.pos.y - hero.radius - 10 },
      1.3,
    );
  }

  return totalDamage;
}

export interface DamageEnemyOptions {
  isSkill?: boolean;
  isCrit?: boolean;
  armorIgnorePct?: number;
  threatMult?: number;
  leechPct?: number;
  isDot?: boolean;
  allowAtonement?: boolean;
  explosionDepth?: number;
}

export function damageHeroTruePct(
  state: CombatState,
  hero: CombatHero,
  maxHpPct: number,
  sourceEnemy?: CombatEnemy,
): number {
  if (!hero.alive || maxHpPct <= 0) return 0;
  const totalDamage = Math.max(1, Math.round(hero.maxHp * maxHpPct));
  let remaining = totalDamage;

  if (hero.shield > 0) {
    for (const s of hero.statuses) {
      if (s.type !== 'shield' || s.value <= 0 || remaining <= 0) continue;
      const absorbed = Math.min(s.value, remaining);
      s.value -= absorbed;
      remaining -= absorbed;
    }
    hero.statuses = hero.statuses.filter(
      (s) => s.type !== 'shield' || s.value > 0.1,
    );
    syncHeroShield(hero);
  }

  if (remaining > 0) {
    hero.hp -= remaining;
  }

  hero.lastHitAnimSec = 0;
  state.heroSummaries[hero.id].damageTaken += totalDamage;
  addHeroEnergy(hero, Math.max(2, Math.min(10, maxHpPct * 22)));

  if (remaining > 0) {
    pushFloatingText(state, `-${formatCombatNumber(remaining)}`, 'enemy_damage', {
      x: hero.pos.x,
      y: hero.pos.y - hero.radius - 2,
    });
  } else {
    pushFloatingText(state, 'ABSORB', 'shield', {
      x: hero.pos.x,
      y: hero.pos.y - hero.radius - 2,
    }, 0.6);
  }

  if (sourceEnemy && hero.hp <= 0) {
    // Allow Lyra Guardian Angel to intercept lethal % HP hits
    const lyra = state.heroes.find(
      (h) =>
        h.id === 'lyra' &&
        h.alive &&
        getTalentRank(h, 'lyr_a_4') > 0 &&
        !h.guardianAngelUsed,
    );
    if (lyra) {
      lyra.guardianAngelUsed = true;
      const restoredHp = Math.max(1, Math.round(hero.maxHp * 0.25));
      hero.hp = restoredHp;
      state.heroSummaries[lyra.id].healingDone += restoredHp;
      applyHeroStatus(state, hero, {
        type: 'shield',
        sourceId: lyra.id,
        sourceTag: 'guardian_angel_shield',
        remainingSec: 2.0,
        durationSec: 2.0,
        value: Math.round(hero.maxHp * 0.25),
      });
      pushFloatingText(
        state,
        'GUARDIAN ANGEL!',
        'shield',
        { x: hero.pos.x, y: hero.pos.y - hero.radius - 14 },
        1.5,
      );
      return totalDamage;
    }

    hero.hp = 0;
    hero.alive = false;
    hero.shield = 0;
    hero.statuses = [];
    pushFloatingText(
      state,
      'FALLEN',
      'enemy_damage',
      { x: hero.pos.x, y: hero.pos.y - hero.radius - 10 },
      1.3,
    );
  }
  return totalDamage;
}

export function damageEnemy(
  state: CombatState,
  sourceHero: CombatHero,
  enemy: CombatEnemy,
  rawDamage: number,
  opts: DamageEnemyOptions = {},
): number {
  if (!enemy.alive || rawDamage <= 0) return 0;

  if ((enemy.invulnerableSec ?? 0) > 0) {
    if (state.floatingTexts.every((ft) => ft.text !== 'IMMUNE')) {
      pushFloatingText(
        state,
        'IMMUNE',
        'status',
        { x: enemy.pos.x, y: enemy.pos.y - enemy.radius - 8 },
        0.55,
      );
    }
    return 0;
  }

  let dmg = rawDamage;

  // Sylva Branch B T3b: Hunting Net (+10% / +20% damage from Sylva to slowed enemies)
  if (sourceHero.id === 'sylva' && isEnemySlowed(enemy)) {
    const netRank = getTalentRank(sourceHero, 'syl_b_3b');
    if (netRank > 0) {
      dmg *= 1 + netRank * 0.1;
    }
  }

  // Vulnerability multiplier (capped at +35%)
  dmg *= getEnemyVulnerabilityMult(enemy);

  // Enemy Armor mitigation (with optional armor ignore e.g. Piercing Arrow 35%)
  const armorIgnore = Math.min(1, Math.max(0, opts.armorIgnorePct ?? 0));
  const effArmor = getEnemyEffectiveArmor(enemy) * (1 - armorIgnore);
  const enemyMit = computeArmorMitigation(effArmor, state.floor, state.evolution);
  dmg *= 1 - enemyMit;

  const finalDmg = Math.max(1, Math.round(dmg));
  let remaining = finalDmg;

  // Absorb from enemy shield first (e.g. Great Boss periodic shield)
  if (enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remaining);
    enemy.shield -= absorbed;
    remaining -= absorbed;
  }

  if (remaining > 0) {
    enemy.hp -= remaining;
  }
  enemy.lastHitAnimSec = 0;

  // Threat accumulation
  const threat =
    finalDmg * sourceHero.stats.threatMultiplier * (opts.threatMult ?? 1.0);
  enemy.threatTable[sourceHero.id] =
    (enemy.threatTable[sourceHero.id] ?? 0) + threat;

  state.heroSummaries[sourceHero.id].damageDealt += finalDmg;

  // Floating combat text (throttle tiny DoT spam slightly if needed, still crisp)
  pushFloatingText(
    state,
    opts.isCrit ? `${formatCombatNumber(finalDmg)}!` : formatCombatNumber(finalDmg),
    opts.isCrit ? 'crit' : 'damage',
    { x: enemy.pos.x, y: enemy.pos.y - enemy.radius - 4 },
    opts.isCrit ? 1.0 : 0.72,
  );

  // Leech healing (explicit leech + Kael Wave Adrenaline)
  let totalLeech = opts.leechPct ?? 0;
  if (sourceHero.id === 'kael' && !opts.isDot) {
    const waveAdrRank = getTalentRank(sourceHero, 'kae_b_3b');
    if (waveAdrRank > 0) {
      const nearby = Math.min(5, getMeleeEnemiesNear(state, sourceHero.pos, 92));
      totalLeech += nearby * waveAdrRank * 0.03;
    }
  }
  if (totalLeech > 0 && sourceHero.alive) {
    healHero(state, sourceHero, finalDmg * totalLeech, sourceHero, false);
  }

  // Valeria Branch B Capstone: Assault Banner hit-heal (5% of dmg heals lowest ally)
  if (
    sourceHero.id === 'valeria' &&
    !opts.isDot &&
    getTalentRank(sourceHero, 'val_b_4') > 0 &&
    state.groundZones.some((z) => z.kind === 'war_banner')
  ) {
    const [lowest] = findLowestHpAlly(state, 1);
    if (lowest) {
      healHero(state, lowest, finalDmg * 0.05, sourceHero, false);
    }
  }

  // Lyra Branch B T2: Atonement (65% of damage dealt heals lowest-HP ally)
  if (
    sourceHero.id === 'lyra' &&
    !opts.isDot &&
    opts.allowAtonement !== false &&
    sourceHero.statuses.some((s) => s.type === 'atonement')
  ) {
    const [lowest] = findLowestHpAlly(state, 1);
    if (lowest) {
      const healAmt =
        finalDmg * 0.65 * (1 + Math.max(0, sourceHero.stats.healingPowerPct));
      healHero(state, lowest, healAmt, sourceHero, false);
    }
  }

  // Arcane Ash 3/3: Skills apply Burn (35% AD over 3s)
  if (opts.isSkill && !opts.isDot && hasSet3(sourceHero, 'arcane_ash')) {
    const ad = getEffectiveSkillPower(state, sourceHero);
    applyEnemyStatus(state, enemy, {
      type: 'burn',
      sourceId: sourceHero.id,
      sourceTag: 'arcane_ash_burn',
      remainingSec: 3.0,
      durationSec: 3.0,
      value: (ad * 0.35) / 3,
    });
  }

  // Check enemy death
  if (enemy.hp <= 0 && enemy.alive) {
    const wasBurning = enemy.statuses.some((s) => s.type === 'burn');
    const deathPos = { x: enemy.pos.x, y: enemy.pos.y };

    enemy.hp = 0;
    enemy.alive = false;
    enemy.shield = 0;
    enemy.statuses = [];
    if (!enemy.isSummoned) {
      state.killedCount += 1;
    }
    state.heroSummaries[sourceHero.id].kills += 1;

    if (state.bossId === enemy.id) {
      state.bossId = null;
    }

    // If a Summoner boss dies, dismiss its remaining summoned minions
    if (enemy.bossArchetype === 'summoner') {
      for (const add of state.enemies) {
        if (add.alive && add.isSummoned && !add.bossArchetype) {
          add.hp = 0;
          add.alive = false;
          add.statuses = [];
        }
      }
    }

    // Cataclysm (mor_a_4) / Arcane Ash 3/3 burn death explosion
    const depth = opts.explosionDepth ?? 0;
    if (wasBurning && depth < 3) {
      triggerBurnDeathExplosion(state, deathPos, depth + 1);
    }
  }

  return finalDmg;
}

function triggerBurnDeathExplosion(
  state: CombatState,
  origin: Vec2,
  explosionDepth: number,
): void {
  const morgana = state.heroes.find(
    (h) => h.id === 'morgana' && h.alive && getTalentRank(h, 'mor_a_4') > 0,
  );
  if (morgana) {
    const ad = getEffectiveSkillPower(state, morgana);
    const shockwaveRank = getTalentRank(morgana, 'mor_a_3a');
    const radius = 95 * (1 + shockwaveRank * 0.15);
    const dmg = ad * 1.4 * (1 + shockwaveRank * 0.08);
    pushFloatingText(state, 'CATACLYSM!', 'status', {
      x: origin.x,
      y: origin.y - 16,
    }, 0.9);

    for (const other of state.enemies) {
      if (!other.alive) continue;
      if (dist(origin, other.pos) <= radius) {
        applyEnemyStatus(state, other, {
          type: 'burn',
          sourceId: morgana.id,
          sourceTag: 'cataclysm_burn',
          remainingSec: 4.0,
          durationSec: 4.0,
          value: (ad * 1.0) / 4,
        });
        damageEnemy(state, morgana, other, dmg, {
          isSkill: true,
          explosionDepth,
        });
      }
    }
    return;
  }

  const ashWearer = state.heroes.find(
    (h) => h.alive && hasSet3(h, 'arcane_ash'),
  );
  if (ashWearer) {
    const ad = getEffectiveSkillPower(state, ashWearer);
    const dmg = ad * 0.9;
    pushFloatingText(state, 'ASH BLAST!', 'status', {
      x: origin.x,
      y: origin.y - 16,
    }, 0.8);
    for (const other of state.enemies) {
      if (other.alive && dist(origin, other.pos) <= 85) {
        damageEnemy(state, ashWearer, other, dmg, {
          isSkill: true,
          explosionDepth,
        });
      }
    }
  }
}

// ============================================================================
// Densest Enemy Cluster Finder (for AoE targeting)
// ============================================================================

export function findDensestEnemyCenter(
  state: CombatState,
  radius: number,
  fallbackTarget?: CombatEnemy | null,
): Vec2 | null {
  const living = state.enemies.filter((e) => e.alive);
  if (living.length === 0) return null;

  let bestEnemy = fallbackTarget && fallbackTarget.alive ? fallbackTarget : living[0];
  let bestCount = -1;
  const r2 = radius * radius;

  for (const candidate of living) {
    let count = 0;
    for (const other of living) {
      if (distSq(candidate.pos, other.pos) <= r2) {
        count += 1;
      }
    }
    // Slightly prioritize bosses/elites on ties
    const weight =
      count +
      (candidate.kind === 'great_boss' || candidate.kind === 'boss'
        ? 0.5
        : candidate.kind === 'elite'
          ? 0.25
          : 0);
    if (weight > bestCount) {
      bestCount = weight;
      bestEnemy = candidate;
    }
  }

  return { x: bestEnemy.pos.x, y: bestEnemy.pos.y };
}

function reducePartyCooldowns(state: CombatState, seconds: number): void {
  if (seconds <= 0) return;
  for (const ally of state.heroes) {
    if (!ally.alive) continue;
    ally.skill1CooldownSec = Math.max(0, ally.skill1CooldownSec - seconds);
    ally.skill2CooldownSec = Math.max(0, ally.skill2CooldownSec - seconds);
  }
}

// ============================================================================
// Basic Attack, Skill 1, Skill 2, and Ultimate Resolution (All 5 Heroes)
// ============================================================================

export function executeBasicAttack(
  state: CombatState,
  hero: CombatHero,
  target: CombatEnemy,
): void {
  if (!hero.alive || !target.alive) return;
  const rt = getCombatRuntime(state);
  const cfg = HERO_COMBAT_CONFIGS[hero.id];
  const ad = getEffectiveHeroAD(state, hero);
  const wd = hero.stats.weaponDamage;

  hero.facingRad = angleBetween(hero.pos, target.pos);
  hero.lastAttackAnimSec = 0;
  hero.basicAttackCount += 1;
  addHeroEnergy(hero, cfg.basicEnergyGain);

  // Crimson Fang 3/3: every 5th basic attack deals 180% dmg + 6% Leech
  const isCrimsonProc =
    hasSet3(hero, 'crimson_fang') && hero.basicAttackCount % 5 === 0;
  const crimsonMult = isCrimsonProc ? 1.8 : 1.0;
  const crimsonLeech = isCrimsonProc ? 0.06 : 0;

  if (hero.id === 'valeria') {
    const raw = (ad * 1.0 + wd) * crimsonMult;
    damageEnemy(state, hero, target, raw, {
      isCrit: isCrimsonProc,
      leechPct: crimsonLeech,
    });
    return;
  }

  if (hero.id === 'kael') {
    let raw = (ad * 1.05 + wd) * crimsonMult;
    let isCrit = isCrimsonProc;
    const execRank = getTalentRank(hero, 'kae_a_3a');
    if (
      execRank > 0 &&
      (target.kind === 'elite' ||
        target.kind === 'boss' ||
        target.kind === 'great_boss' ||
        target.hp / target.maxHp < 0.5)
    ) {
      if (rt.rng.chance(execRank * 0.15)) {
        raw *= 1.75;
        isCrit = true;
      }
    }
    damageEnemy(state, hero, target, raw, {
      isCrit,
      leechPct: crimsonLeech,
    });
    return;
  }

  if (hero.id === 'lyra') {
    const ph = getEffectiveHeroPlusHealing(state, hero);
    const raw = (ph * 0.8 + wd) * crimsonMult;
    const vulnRank = getTalentRank(hero, 'lyr_b_3a');
    state.projectiles.push({
      id: nextCombatId(state, 'proj'),
      faction: 'hero',
      sourceId: hero.id,
      pos: { x: hero.pos.x, y: hero.pos.y },
      targetPos: { x: target.pos.x, y: target.pos.y },
      targetId: target.id,
      speedPxPerSec: 340,
      radius: 5,
      color: '#34D399',
      damage: raw,
      isCrit: isCrimsonProc,
      kind: 'light_bolt',
      onHitEffect: vulnRank > 0 ? 'vulnerability' : undefined,
      onHitValue: vulnRank > 0 ? vulnRank * 0.08 : undefined,
      onHitDurationSec: vulnRank > 0 ? 4.0 : undefined,
      elapsedSec: 0,
      maxLifetimeSec: 2.0,
    });
    if (crimsonLeech > 0) {
      healHero(state, hero, raw * crimsonLeech, hero, false);
    }
    return;
  }

  if (hero.id === 'sylva') {
    // Steady Focus (syl_a_3b): consecutive hits on same target +4%/+8% per stack (max 5)
    if (hero.steadyFocusTargetId === target.id) {
      hero.steadyFocusStacks = Math.min(5, hero.steadyFocusStacks + 1);
    } else {
      hero.steadyFocusTargetId = target.id;
      hero.steadyFocusStacks = 1;
    }
    const steadyRank = getTalentRank(hero, 'syl_a_3b');
    const steadyMult = 1 + hero.steadyFocusStacks * steadyRank * 0.04;

    // Hawkeye (syl_a_3a): every 4th basic attack is guaranteed crit (160%/190%)
    const hawkeyeRank = getTalentRank(hero, 'syl_a_3a');
    const isHawkeye = hawkeyeRank > 0 && hero.basicAttackCount % 4 === 0;
    const hawkeyeMult = isHawkeye ? (hawkeyeRank === 1 ? 1.6 : 1.9) : 1.0;

    const raw = (ad * 1.0 + wd) * steadyMult * hawkeyeMult * crimsonMult;
    const isCrit = isHawkeye || isCrimsonProc;

    state.projectiles.push({
      id: nextCombatId(state, 'proj'),
      faction: 'hero',
      sourceId: hero.id,
      pos: { x: hero.pos.x, y: hero.pos.y },
      targetPos: { x: target.pos.x, y: target.pos.y },
      targetId: target.id,
      speedPxPerSec: 400,
      radius: 4,
      color: isCrit ? '#FDE047' : '#F59E0B',
      damage: raw,
      isCrit,
      kind: 'arrow',
      elapsedSec: 0,
      maxLifetimeSec: 2.0,
    });

    // Phoenix Shot (syl_a_4): split arrow at another nearby enemy for 60% damage
    if (hero.phoenixBuffSec > 0) {
      const secondary = state.enemies.find(
        (e) => e.alive && e.id !== target.id && dist(target.pos, e.pos) <= 180,
      );
      if (secondary) {
        state.projectiles.push({
          id: nextCombatId(state, 'proj'),
          faction: 'hero',
          sourceId: hero.id,
          pos: { x: hero.pos.x, y: hero.pos.y },
          targetPos: { x: secondary.pos.x, y: secondary.pos.y },
          targetId: secondary.id,
          speedPxPerSec: 400,
          radius: 4,
          color: '#FB923C',
          damage: raw * 0.6,
          isCrit: false,
          kind: 'arrow',
          elapsedSec: 0,
          maxLifetimeSec: 2.0,
        });
      }
    }

    if (crimsonLeech > 0) {
      healHero(state, hero, raw * crimsonLeech, hero, false);
    }
    return;
  }

  if (hero.id === 'morgana') {
    const sd = getEffectiveHeroSpellDamage(state, hero);
    const raw = (sd * 0.95 + wd) * crimsonMult;
    state.projectiles.push({
      id: nextCombatId(state, 'proj'),
      faction: 'hero',
      sourceId: hero.id,
      pos: { x: hero.pos.x, y: hero.pos.y },
      targetPos: { x: target.pos.x, y: target.pos.y },
      targetId: target.id,
      speedPxPerSec: 320,
      radius: 5,
      color: '#C084FC',
      damage: raw,
      isCrit: isCrimsonProc,
      kind: 'bolt',
      elapsedSec: 0,
      maxLifetimeSec: 2.0,
    });
    if (crimsonLeech > 0) {
      healHero(state, hero, raw * crimsonLeech, hero, false);
    }
  }
}

export function executeSkill1(
  state: CombatState,
  hero: CombatHero,
  target: CombatEnemy | null,
): boolean {
  if (!hero.alive) return false;
  const cfg = HERO_COMBAT_CONFIGS[hero.id];
  const ad = getEffectiveSkillPower(state, hero);

  // Lyra Skill 1: Radiant Heal (targets lowest % HP ally)
  if (hero.id === 'lyra') {
    const [ally] = findLowestHpAlly(state, 1);
    if (!ally) return false;
    // Don't waste heal if everyone is at 100% HP and no enemies alive
    if (ally.hp >= ally.maxHp && !state.enemies.some((e) => e.alive)) return false;

    let healAmt = ad * 1.6 * (1 + Math.max(0, hero.stats.healingPowerPct));
    const emergRank = getTalentRank(hero, 'lyr_a_3a');
    if (emergRank > 0 && ally.hp / ally.maxHp < 0.45) {
      healAmt *= 1 + emergRank * 0.2;
    }

    healHero(state, ally, healAmt, hero, false);

    // Blessed Mantle (lyr_a_3b): +10%/+20% Armor for 4s
    const mantleRank = getTalentRank(hero, 'lyr_a_3b');
    if (mantleRank > 0) {
      applyHeroStatus(state, ally, {
        type: 'armor_buff',
        sourceId: hero.id,
        sourceTag: 'blessed_mantle',
        remainingSec: 4.0,
        durationSec: 4.0,
        value: mantleRank * 0.1,
      });
    }

    // Battle Hymn (lyr_b_3b): +10%/+20% AS & CS for 4s
    const hymnRank = getTalentRank(hero, 'lyr_b_3b');
    if (hymnRank > 0) {
      applyHeroStatus(state, ally, {
        type: 'haste_buff',
        sourceId: hero.id,
        sourceTag: 'battle_hymn',
        remainingSec: 4.0,
        durationSec: 4.0,
        value: hymnRank * 0.1,
      });
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill1EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill1CooldownSec, cfg.skill1Scaling);
    hero.skill1CooldownSec = cd;
    hero.skill1MaxCooldownSec = cd;
    return true;
  }

  if (!target || !target.alive) return false;

  // Valeria Skill 1: Iron Taunt (frontal cone, 140% AD + 4s Taunt)
  if (hero.id === 'valeria') {
    const hasShieldWall = getTalentRank(hero, 'val_a_2') > 0 && hero.shield > 0;
    const coneRadius = 115 * (hasShieldWall ? 1.4 : 1.0);
    const facing = angleBetween(hero.pos, target.pos);
    hero.facingRad = facing;

    const unyieldingRank = getTalentRank(hero, 'val_a_3b');
    const breakRanks = getTalentRank(hero, 'val_b_3a');

    let hitAny = false;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const d = dist(hero.pos, e.pos);
      if (d > coneRadius) continue;
      const angleDiff = Math.abs(normalizeAngle(angleBetween(hero.pos, e.pos) - facing));
      if (d <= 55 || angleDiff <= 1.05) {
        hitAny = true;
        damageEnemy(state, hero, e, ad * 1.4, {
          isSkill: true,
          threatMult: 2.2,
        });
        applyEnemyStatus(state, e, {
          type: 'taunt',
          sourceId: hero.id,
          sourceTag: 'iron_taunt',
          remainingSec: 4.0,
          durationSec: 4.0,
          value: 1,
          tauntTargetId: hero.id,
        });
        if (unyieldingRank > 0) {
          applyEnemyStatus(state, e, {
            type: 'slow',
            sourceId: hero.id,
            sourceTag: 'unyielding_presence',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: unyieldingRank * 0.12,
          });
        }
        if (breakRanks > 0) {
          applyEnemyStatus(state, e, {
            type: 'armor_shred',
            sourceId: hero.id,
            sourceTag: 'break_ranks',
            remainingSec: 5.0,
            durationSec: 5.0,
            value: breakRanks * 0.15,
          });
        }
      }
    }

    if (!hitAny) return false;
    pushFloatingText(state, 'TAUNT!', 'status', {
      x: hero.pos.x,
      y: hero.pos.y - hero.radius - 10,
    }, 0.8);
    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill1EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill1CooldownSec, cfg.skill1Scaling);
    hero.skill1CooldownSec = cd;
    hero.skill1MaxCooldownSec = cd;
    return true;
  }

  // Kael Skill 1: Lethal Thrust (180% AD to priority melee target)
  if (hero.id === 'kael') {
    if (dist(hero.pos, target.pos) > hero.stats.attackRange + target.radius + 16) {
      return false;
    }
    const rt = getCombatRuntime(state);
    hero.facingRad = angleBetween(hero.pos, target.pos);
    let raw = ad * 1.8;
    let isCrit = false;
    const execRank = getTalentRank(hero, 'kae_a_3a');
    if (
      execRank > 0 &&
      (target.kind === 'elite' ||
        target.kind === 'boss' ||
        target.kind === 'great_boss' ||
        target.hp / target.maxHp < 0.5) &&
      rt.rng.chance(execRank * 0.15)
    ) {
      raw *= 1.75;
      isCrit = true;
    }
    const leechPct = getTalentRank(hero, 'kae_a_3b') * 0.06;
    damageEnemy(state, hero, target, raw, {
      isSkill: true,
      isCrit,
      leechPct,
    });
    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill1EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill1CooldownSec, cfg.skill1Scaling);
    hero.skill1CooldownSec = cd;
    hero.skill1MaxCooldownSec = cd;
    return true;
  }

  // Sylva Skill 1: Double Shot (2 x 110% AD + Hunter's Mark Vulnerability)
  if (hero.id === 'sylva') {
    if (dist(hero.pos, target.pos) > hero.stats.attackRange + 50) return false;
    hero.facingRad = angleBetween(hero.pos, target.pos);
    const markRank = getTalentRank(hero, 'syl_b_3a');
    const steadyRank = getTalentRank(hero, 'syl_a_3b');
    const steadyMult =
      hero.steadyFocusTargetId === target.id
        ? 1 + hero.steadyFocusStacks * steadyRank * 0.04
        : 1;

    for (let i = 0; i < 2; i++) {
      state.projectiles.push({
        id: nextCombatId(state, 'proj'),
        faction: 'hero',
        sourceId: hero.id,
        pos: {
          x: hero.pos.x + (i === 0 ? -4 : 4),
          y: hero.pos.y + (i === 0 ? -2 : 2),
        },
        targetPos: { x: target.pos.x, y: target.pos.y },
        targetId: target.id,
        speedPxPerSec: 430,
        radius: 4.5,
        color: '#FBBF24',
        damage: ad * 1.1 * steadyMult,
        kind: 'arrow',
        onHitEffect: markRank > 0 ? 'vulnerability' : undefined,
        onHitValue: markRank > 0 ? markRank * 0.1 : undefined,
        onHitDurationSec: markRank > 0 ? 5.0 : undefined,
        elapsedSec: 0,
        maxLifetimeSec: 2.0,
      });
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill1EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill1CooldownSec, cfg.skill1Scaling);
    hero.skill1CooldownSec = cd;
    hero.skill1MaxCooldownSec = cd;
    return true;
  }

  // Morgana Skill 1: Fire Orb (small AoE 155% AD, Ignition Burn, Shockwave, Echo of Time)
  if (hero.id === 'morgana') {
    if (dist(hero.pos, target.pos) > hero.stats.attackRange + 55) return false;
    hero.facingRad = angleBetween(hero.pos, target.pos);

    const shockwaveRank = getTalentRank(hero, 'mor_a_3a');
    const ignition = getTalentRank(hero, 'mor_a_2') > 0;
    const aoeRadius = 68 * (1 + shockwaveRank * 0.15);
    const raw = ad * 1.55 * (1 + shockwaveRank * 0.08);

    state.projectiles.push({
      id: nextCombatId(state, 'proj'),
      faction: 'hero',
      sourceId: hero.id,
      pos: { x: hero.pos.x, y: hero.pos.y },
      targetPos: { x: target.pos.x, y: target.pos.y },
      targetId: target.id,
      speedPxPerSec: 290,
      radius: 7,
      color: '#F97316',
      aoeRadius,
      damage: raw,
      kind: 'fire_orb',
      onHitEffect: ignition ? 'burn' : undefined,
      onHitValue: ignition ? (ad * 1.0) / 4 : undefined,
      onHitDurationSec: ignition ? 4.0 : undefined,
      elapsedSec: 0,
      maxLifetimeSec: 2.5,
    });

    // Echo of Time (mor_b_3a): reduces active skill cooldowns of entire party by 0.5s / 1.0s
    const echoRank = getTalentRank(hero, 'mor_b_3a');
    if (echoRank > 0) {
      reducePartyCooldowns(state, echoRank * 0.5);
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill1EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill1CooldownSec, cfg.skill1Scaling);
    hero.skill1CooldownSec = cd;
    hero.skill1MaxCooldownSec = cd;
    return true;
  }

  return false;
}

export function executeSkill2(
  state: CombatState,
  hero: CombatHero,
  target: CombatEnemy | null,
): boolean {
  if (!hero.alive) return false;
  const cfg = HERO_COMBAT_CONFIGS[hero.id];
  const ad = getEffectiveSkillPower(state, hero);

  // Valeria Skill 2: Sacred Aegis (18% Max HP shield, 5s) / War Cry (val_b_2)
  if (hero.id === 'valeria') {
    const hasWarCry = getTalentRank(hero, 'val_b_2') > 0;
    const shieldPct = hasWarCry ? 0.12 : 0.18;
    const shieldVal = Math.round(hero.maxHp * shieldPct);
    applyHeroStatus(state, hero, {
      type: 'shield',
      sourceId: hero.id,
      sourceTag: 'sacred_aegis',
      remainingSec: 5.0,
      durationSec: 5.0,
      value: shieldVal,
    });

    if (hasWarCry) {
      for (const ally of state.heroes) {
        if (!ally.alive) continue;
        applyHeroStatus(state, ally, {
          type: 'ad_buff',
          sourceId: hero.id,
          sourceTag: 'war_cry',
          remainingSec: 6.0,
          durationSec: 6.0,
          value: 0.15,
        });
      }
      pushFloatingText(state, 'WAR CRY!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - hero.radius - 12,
      });
    } else {
      pushFloatingText(state, `+${shieldVal} SHD`, 'shield', {
        x: hero.pos.x,
        y: hero.pos.y - hero.radius - 10,
      });
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill2EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill2CooldownSec, cfg.skill2Scaling);
    hero.skill2CooldownSec = cd;
    hero.skill2MaxCooldownSec = cd;
    return true;
  }

  // Lyra Skill 2: Renewing Prayer (HoT 180% AD over 6s) / Protective Halo / Atonement
  if (hero.id === 'lyra') {
    const hasAtonement = getTalentRank(hero, 'lyr_b_2') > 0;
    if (hasAtonement) {
      applyHeroStatus(state, hero, {
        type: 'atonement',
        sourceId: hero.id,
        sourceTag: 'atonement',
        remainingSec: 8.0,
        durationSec: 8.0,
        value: 0.65,
      });
      pushFloatingText(state, 'ATONEMENT', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - hero.radius - 10,
      });
    } else {
      const hasHalo = getTalentRank(hero, 'lyr_a_2') > 0;
      const targets = findLowestHpAlly(state, hasHalo ? 2 : 1);
      if (targets.length === 0) return false;
      const tickHeal =
        ((ad * 1.8) / 6) * (1 + Math.max(0, hero.stats.healingPowerPct));
      for (const ally of targets) {
        applyHeroStatus(state, ally, {
          type: 'hot',
          sourceId: hero.id,
          sourceTag: 'renewing_prayer',
          remainingSec: 6.0,
          durationSec: 6.0,
          value: tickHeal,
        });
        if (hasHalo) {
          applyHeroStatus(state, ally, {
            type: 'shield',
            sourceId: hero.id,
            sourceTag: 'protective_halo',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: Math.round(ally.maxHp * 0.1),
          });
        }
      }
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill2EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill2CooldownSec, cfg.skill2Scaling);
    hero.skill2CooldownSec = cd;
    hero.skill2MaxCooldownSec = cd;
    return true;
  }

  if (!target || !target.alive) return false;

  // Kael Skill 2: Blade Dance / Open Wound (kae_a_2) / Cutting Cyclone (kae_b_2)
  if (hero.id === 'kael') {
    const hasOpenWound = getTalentRank(hero, 'kae_a_2') > 0;
    const hasCyclone = getTalentRank(hero, 'kae_b_2') > 0;
    const radius = hasCyclone ? 112 : 86;

    if (dist(hero.pos, target.pos) > radius + target.radius) return false;

    const facing = angleBetween(hero.pos, target.pos);
    hero.facingRad = facing;
    const rt = getCombatRuntime(state);
    const execRank = getTalentRank(hero, 'kae_a_3a');

    if (hasOpenWound) {
      // Focuses all 3 strikes on single target + applies Bleed (180% AD over 5s, stacks to 2)
      for (let i = 0; i < 3; i++) {
        if (!target.alive) break;
        let raw = ad * 0.85;
        let isCrit = false;
        if (
          execRank > 0 &&
          (target.kind === 'elite' ||
            target.kind === 'boss' ||
            target.kind === 'great_boss' ||
            target.hp / target.maxHp < 0.5) &&
          rt.rng.chance(execRank * 0.15)
        ) {
          raw *= 1.75;
          isCrit = true;
        }
        damageEnemy(state, hero, target, raw, { isSkill: true, isCrit });
      }
      if (target.alive) {
        applyEnemyStatus(state, target, {
          type: 'bleed',
          sourceId: hero.id,
          sourceTag: 'open_wound',
          remainingSec: 5.0,
          durationSec: 5.0,
          value: (ad * 1.8) / 5,
        });
      }
    } else if (hasCyclone) {
      // Full 360° circle (+30% radius), -2s CD, Sunder Armor shred
      const shredRank = getTalentRank(hero, 'kae_b_3a');
      for (const e of state.enemies) {
        if (!e.alive || dist(hero.pos, e.pos) > radius + e.radius) continue;
        damageEnemy(state, hero, e, ad * 2.55, { isSkill: true });
        if (e.alive && shredRank > 0) {
          applyEnemyStatus(state, e, {
            type: 'armor_shred',
            sourceId: hero.id,
            sourceTag: 'sunder_armor',
            remainingSec: 5.0,
            durationSec: 5.0,
            value: shredRank * 0.1,
          });
        }
      }
    } else {
      // Base Blade Dance: frontal arc 3 x 85% AD
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = dist(hero.pos, e.pos);
        if (d > radius + e.radius) continue;
        const angleDiff = Math.abs(normalizeAngle(angleBetween(hero.pos, e.pos) - facing));
        if (d <= 45 || angleDiff <= 1.1) {
          damageEnemy(state, hero, e, ad * 2.55, { isSkill: true });
        }
      }
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill2EnergyGain);
    const baseCd = hasCyclone ? cfg.skill2CooldownSec - 2.0 : cfg.skill2CooldownSec;
    const cd = getEffectiveCooldown(state, hero, baseCd, cfg.skill2Scaling);
    hero.skill2CooldownSec = cd;
    hero.skill2MaxCooldownSec = cd;
    return true;
  }

  // Sylva Skill 2: Rain of Arrows / Piercing Arrow (syl_a_2) / Frostbite Trap (syl_b_2)
  if (hero.id === 'sylva') {
    const hasPiercing = getTalentRank(hero, 'syl_a_2') > 0;
    const hasFrostbite = getTalentRank(hero, 'syl_b_2') > 0;
    hero.facingRad = angleBetween(hero.pos, target.pos);

    if (hasPiercing) {
      // Linear piercing shot ignoring 35% Armor (260% AD)
      const dir = angleBetween(hero.pos, target.pos);
      const endPos: Vec2 = {
        x: hero.pos.x + Math.cos(dir) * 460,
        y: hero.pos.y + Math.sin(dir) * 460,
      };
      state.projectiles.push({
        id: nextCombatId(state, 'proj'),
        faction: 'hero',
        sourceId: hero.id,
        pos: { x: hero.pos.x, y: hero.pos.y },
        targetPos: endPos,
        speedPxPerSec: 500,
        radius: 12,
        color: '#38BDF8',
        piercing: true,
        hitEntityIds: [],
        damage: ad * 2.6,
        isCrit: false,
        kind: 'piercing_arrow',
        elapsedSec: 0,
        maxLifetimeSec: 1.2,
      });
    } else {
      const center = findDensestEnemyCenter(state, 90, target) ?? target.pos;
      const radius = 90;
      for (const e of state.enemies) {
        if (e.alive && dist(center, e.pos) <= radius + e.radius) {
          damageEnemy(state, hero, e, ad * 1.7, { isSkill: true });
        }
      }

      if (hasFrostbite) {
        state.groundZones.push({
          id: nextCombatId(state, 'zone'),
          kind: 'frostbite_trap',
          sourceHeroId: hero.id,
          pos: { x: center.x, y: center.y },
          radius: 92,
          elapsedSec: 0,
          durationSec: 5.0,
          tickTimerSec: 0,
          value: (ad * 1.2) / 5, // 120% AD over 5s
          color: '#38BDF8',
        });
        // Apply immediate initial slow to enemies inside trap
        for (const e of state.enemies) {
          if (e.alive && dist(center, e.pos) <= 92 + e.radius) {
            applyEnemyStatus(state, e, {
              type: 'slow',
              sourceId: hero.id,
              sourceTag: 'frostbite_trap',
              remainingSec: 2.0,
              durationSec: 2.0,
              value: 0.35,
            });
          }
        }
      }
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill2EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill2CooldownSec, cfg.skill2Scaling);
    hero.skill2CooldownSec = cd;
    hero.skill2MaxCooldownSec = cd;
    return true;
  }

  // Morgana Skill 2: Elemental Nova / Ignition Burn / Stasis Field (mor_b_2)
  if (hero.id === 'morgana') {
    const hasStasis = getTalentRank(hero, 'mor_b_2') > 0;
    const shockwaveRank = getTalentRank(hero, 'mor_a_3a');
    const ignition = getTalentRank(hero, 'mor_a_2') > 0;

    const baseRadius = hasStasis ? 115 : 98;
    const radius = baseRadius * (1 + shockwaveRank * 0.15);
    const center = findDensestEnemyCenter(state, radius, target) ?? target.pos;
    const dmgMult = hasStasis ? 1.5 : 2.1;
    const raw = ad * dmgMult * (1 + shockwaveRank * 0.08);

    for (const e of state.enemies) {
      if (!e.alive || dist(center, e.pos) > radius + e.radius) continue;
      damageEnemy(state, hero, e, raw, { isSkill: true });
      if (!e.alive) continue;
      if (ignition) {
        applyEnemyStatus(state, e, {
          type: 'burn',
          sourceId: hero.id,
          sourceTag: 'ignition_burn',
          remainingSec: 4.0,
          durationSec: 4.0,
          value: (ad * 1.0) / 4,
        });
      }
      if (hasStasis) {
        applyEnemyStatus(state, e, {
          type: 'slow',
          sourceId: hero.id,
          sourceTag: 'stasis_field',
          remainingSec: 4.0,
          durationSec: 4.0,
          value: 0.45,
        });
        applyEnemyStatus(state, e, {
          type: 'dmg_down',
          sourceId: hero.id,
          sourceTag: 'stasis_field',
          remainingSec: 4.0,
          durationSec: 4.0,
          value: 0.2,
        });
      }
    }

    // Echo of Time (mor_b_3a): reduces active skill cooldowns of entire party by 0.5s / 1.0s
    const echoRank = getTalentRank(hero, 'mor_b_3a');
    if (echoRank > 0) {
      reducePartyCooldowns(state, echoRank * 0.5);
    }

    hero.lastAttackAnimSec = 0;
    addHeroEnergy(hero, cfg.skill2EnergyGain);
    const cd = getEffectiveCooldown(state, hero, cfg.skill2CooldownSec, cfg.skill2Scaling);
    hero.skill2CooldownSec = cd;
    hero.skill2MaxCooldownSec = cd;
    return true;
  }

  return false;
}

export function castHeroUltimate(state: CombatState, heroId: HeroId): boolean {
  const hero = state.heroes.find((h) => h.id === heroId);
  if (!hero || !hero.alive || hero.energy < hero.maxEnergy) {
    return false;
  }

  const ad = getEffectiveSkillPower(state, hero);
  hero.energy = 0;
  hero.lastUltAnimSec = 0;
  hero.lastAttackAnimSec = 0;

  // 1. VALERIA — Immortal Bastion
  if (hero.id === 'valeria') {
    const hasFortress = getTalentRank(hero, 'val_a_4') > 0;
    const hasBanner = getTalentRank(hero, 'val_b_4') > 0;

    applyHeroStatus(state, hero, {
      type: 'dr_buff',
      sourceId: hero.id,
      sourceTag: 'immortal_bastion',
      remainingSec: 6.0,
      durationSec: 6.0,
      value: 0.45,
    });

    const pulseRadius =
      185 * (getTalentRank(hero, 'val_a_2') > 0 && hero.shield > 0 ? 1.4 : 1.0);
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (hasFortress || dist(hero.pos, e.pos) <= pulseRadius) {
        damageEnemy(state, hero, e, ad * 2.2, {
          isSkill: true,
          threatMult: 4.0,
        });
        if (hasFortress && e.alive) {
          applyEnemyStatus(state, e, {
            type: 'taunt',
            sourceId: hero.id,
            sourceTag: 'unbreakable_fortress',
            remainingSec: 6.0,
            durationSec: 6.0,
            value: 1,
            tauntTargetId: hero.id,
          });
        }
      }
    }

    if (hasFortress) {
      for (const ally of state.heroes) {
        if (!ally.alive || ally.id === hero.id) continue;
        applyHeroStatus(state, ally, {
          type: 'dr_buff',
          sourceId: hero.id,
          sourceTag: 'unbreakable_fortress_party',
          remainingSec: 6.0,
          durationSec: 6.0,
          value: 0.3,
        });
      }
      healHero(state, hero, hero.maxHp * 0.15, hero, false);
      pushFloatingText(state, 'UNBREAKABLE FORTRESS!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else if (hasBanner) {
      state.groundZones.push({
        id: nextCombatId(state, 'zone'),
        kind: 'war_banner',
        sourceHeroId: hero.id,
        pos: { x: hero.pos.x, y: hero.pos.y },
        radius: 210,
        elapsedSec: 0,
        durationSec: 8.0,
        tickTimerSec: 0,
        value: 0.25,
        color: '#EAB308',
      });
      for (const ally of state.heroes) {
        if (!ally.alive) continue;
        applyHeroStatus(state, ally, {
          type: 'ad_buff',
          sourceId: hero.id,
          sourceTag: 'assault_banner_ad',
          remainingSec: 8.0,
          durationSec: 8.0,
          value: 0.25,
        });
        applyHeroStatus(state, ally, {
          type: 'haste_buff',
          sourceId: hero.id,
          sourceTag: 'assault_banner_haste',
          remainingSec: 8.0,
          durationSec: 8.0,
          value: 0.15,
        });
      }
      pushFloatingText(state, 'ASSAULT BANNER!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else {
      pushFloatingText(state, 'IMMORTAL BASTION!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 24,
      }, 1.2);
    }
    return true;
  }

  // 2. LYRA — Divine Sanctuary
  if (hero.id === 'lyra') {
    const healMult = 1 + Math.max(0, hero.stats.healingPowerPct);
    const hasGuardian = getTalentRank(hero, 'lyr_a_4') > 0;
    const hasSolar = getTalentRank(hero, 'lyr_b_4') > 0;

    for (const ally of state.heroes) {
      if (!ally.alive) continue;
      // Cleanse slows
      ally.statuses = ally.statuses.filter((s) => s.type !== 'slow');
      healHero(state, ally, ad * 2.4 * healMult, hero, false);
      if (hasSolar) {
        applyHeroStatus(state, ally, {
          type: 'ad_buff',
          sourceId: hero.id,
          sourceTag: 'solar_ascension',
          remainingSec: 8.0,
          durationSec: 8.0,
          value: 0.2,
        });
      }
    }

    if (hasGuardian) {
      const tank = state.heroes.find((h) => h.id === 'valeria' && h.alive) ?? hero;
      state.groundZones.push({
        id: nextCombatId(state, 'zone'),
        kind: 'sacred_ground',
        sourceHeroId: hero.id,
        pos: { x: tank.pos.x, y: tank.pos.y },
        radius: 170,
        elapsedSec: 0,
        durationSec: 6.0,
        tickTimerSec: 0,
        value: ad * 0.4 * healMult,
        color: '#22C55E',
      });
    }

    if (hasSolar) {
      // Solar Nova: 250% AD AoE damage (triggering Atonement if lyr_b_2 learned)
      const hasAtonementTalent = getTalentRank(hero, 'lyr_b_2') > 0;
      const alreadyAtoning = hero.statuses.some((s) => s.type === 'atonement');
      let novaTotal = 0;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (dist(hero.pos, e.pos) <= 280) {
          novaTotal += damageEnemy(state, hero, e, ad * 2.5, {
            isSkill: true,
            allowAtonement: alreadyAtoning,
          });
        }
      }
      if (hasAtonementTalent && !alreadyAtoning && novaTotal > 0) {
        const [lowest] = findLowestHpAlly(state, 1);
        if (lowest) {
          healHero(state, lowest, novaTotal * 0.65 * healMult, hero, false);
        }
      }
      pushFloatingText(state, 'SOLAR ASCENSION!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else {
      pushFloatingText(state, 'DIVINE SANCTUARY!', 'heal', {
        x: hero.pos.x,
        y: hero.pos.y - 24,
      }, 1.2);
    }
    return true;
  }

  // 3. KAEL — Steel Tempest / Final Verdict / Endless Storm
  if (hero.id === 'kael') {
    const rt = getCombatRuntime(state);
    const hasFinalVerdict = getTalentRank(hero, 'kae_a_4') > 0;
    const hasEndlessStorm = getTalentRank(hero, 'kae_b_4') > 0;

    // Cleanse slow on activation
    hero.statuses = hero.statuses.filter((s) => s.type !== 'slow');

    // Pick priority target (Great Boss > Boss > Elite > nearest)
    const living = state.enemies.filter((e) => e.alive);
    const priorityTarget =
      living.sort((a, b) => {
        const rank = (k: CombatEnemy['kind']) =>
          k === 'great_boss' ? 4 : k === 'boss' ? 3 : k === 'elite' ? 2 : 1;
        const diff = rank(b.kind) - rank(a.kind);
        if (diff !== 0) return diff;
        return distSq(hero.pos, a.pos) - distSq(hero.pos, b.pos);
      })[0] ?? null;

    if (priorityTarget) {
      // Dash next to priority target
      const dir = angleBetween(priorityTarget.pos, hero.pos);
      const offset = priorityTarget.radius + hero.radius + 6;
      hero.pos = clampToArena(
        {
          x: priorityTarget.pos.x + Math.cos(dir) * offset,
          y: priorityTarget.pos.y + Math.sin(dir) * offset,
        },
        state.arena,
      );
      hero.targetId = priorityTarget.id;
      hero.facingRad = angleBetween(hero.pos, priorityTarget.pos);
    }

    if (hasEndlessStorm) {
      hero.whirlwindChannelSec = 4.0;
      rt.channelTickCarry[hero.id] = 0;
      applyHeroStatus(state, hero, {
        type: 'shield',
        sourceId: hero.id,
        sourceTag: 'endless_storm_shield',
        remainingSec: 5.0,
        durationSec: 5.0,
        value: Math.round(hero.maxHp * 0.25),
      });
      pushFloatingText(state, 'ENDLESS STORM!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else {
      hero.whirlwindChannelSec = 2.5;
      rt.channelTickCarry[hero.id] = 0;
      rt.steelTempestTargetId = priorityTarget ? priorityTarget.id : null;

      // Final Verdict (kae_a_4): immediately detonate active Bleed stacks for 150% remaining damage
      if (hasFinalVerdict && priorityTarget && priorityTarget.alive) {
        const bleedIdx = priorityTarget.statuses.findIndex(
          (s) => s.type === 'bleed',
        );
        if (bleedIdx >= 0) {
          const bleed = priorityTarget.statuses[bleedIdx];
          const stacks = bleed.stacks ?? 1;
          const remainingDmg =
            Math.max(1, bleed.remainingSec) * bleed.value * stacks * 1.5;
          priorityTarget.statuses.splice(bleedIdx, 1);
          const leechPct = getTalentRank(hero, 'kae_a_3b') * 0.06;
          damageEnemy(state, hero, priorityTarget, remainingDmg, {
            isSkill: true,
            isCrit: true,
            leechPct,
          });
          pushFloatingText(state, 'BLEED DETONATE!', 'crit', {
            x: priorityTarget.pos.x,
            y: priorityTarget.pos.y - priorityTarget.radius - 16,
          }, 1.2);
        }
      }

      pushFloatingText(
        state,
        hasFinalVerdict ? 'FINAL VERDICT!' : 'STEEL TEMPEST!',
        'status',
        { x: hero.pos.x, y: hero.pos.y - 24 },
        1.2,
      );
    }
    return true;
  }

  // 4. SYLVA — Huntress Barrage / Phoenix Shot / Coordinated Ambush
  if (hero.id === 'sylva') {
    const hasPhoenix = getTalentRank(hero, 'syl_a_4') > 0;
    const hasAmbush = getTalentRank(hero, 'syl_b_4') > 0;

    const living = state.enemies
      .filter((e) => e.alive)
      .sort((a, b) => {
        const rank = (k: CombatEnemy['kind']) =>
          k === 'great_boss' ? 4 : k === 'boss' ? 3 : k === 'elite' ? 2 : 1;
        const diff = rank(b.kind) - rank(a.kind);
        if (diff !== 0) return diff;
        return distSq(hero.pos, a.pos) - distSq(hero.pos, b.pos);
      });

    // Fire 8 rapid piercing arrows at priority targets (cycling across top targets)
    for (let i = 0; i < 8; i++) {
      const t = living.length > 0 ? living[i % living.length] : null;
      if (!t) break;
      const spread = (i - 3.5) * 0.05;
      const dir = angleBetween(hero.pos, t.pos) + spread;
      const endPos: Vec2 = {
        x: hero.pos.x + Math.cos(dir) * 440,
        y: hero.pos.y + Math.sin(dir) * 440,
      };
      state.projectiles.push({
        id: nextCombatId(state, 'proj'),
        faction: 'hero',
        sourceId: hero.id,
        pos: { x: hero.pos.x, y: hero.pos.y },
        targetPos: endPos,
        targetId: t.id,
        speedPxPerSec: 470,
        radius: 5,
        color: hasPhoenix ? '#FB923C' : '#FACC15',
        piercing: true,
        hitEntityIds: [],
        damage: ad * 0.65,
        isCrit: false,
        kind: 'piercing_arrow',
        elapsedSec: 0,
        maxLifetimeSec: 1.1,
      });

      // Coordinated Ambush (syl_b_4): Prime Prey (+25% dmg taken + Slow -40% for 7s)
      if (hasAmbush) {
        applyEnemyStatus(state, t, {
          type: 'vulnerability',
          sourceId: hero.id,
          sourceTag: 'prime_prey',
          remainingSec: 7.0,
          durationSec: 7.0,
          value: 0.25,
        });
        applyEnemyStatus(state, t, {
          type: 'slow',
          sourceId: hero.id,
          sourceTag: 'prime_prey_slow',
          remainingSec: 7.0,
          durationSec: 7.0,
          value: 0.4,
        });
      }
    }

    if (hasPhoenix) {
      hero.phoenixBuffSec = 6.0;
      pushFloatingText(state, 'PHOENIX SHOT!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.2);
    } else if (hasAmbush) {
      reducePartyCooldowns(state, 2.0);
      pushFloatingText(state, 'COORDINATED AMBUSH!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else {
      pushFloatingText(state, 'HUNTRESS BARRAGE!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 24,
      }, 1.2);
    }
    return true;
  }

  // 5. MORGANA — Arcane Meteor / Cataclysm / Time Distortion
  if (hero.id === 'morgana') {
    const shockwaveRank = getTalentRank(hero, 'mor_a_3a');
    const hasTimeDistortion = getTalentRank(hero, 'mor_b_4') > 0;
    const radius = 122 * (1 + shockwaveRank * 0.15);
    const center =
      findDensestEnemyCenter(state, radius) ?? {
        x: state.arena.width / 2,
        y: state.arena.height * 0.4,
      };

    // 0.6s delayed Arcane Meteor strike zone
    state.groundZones.push({
      id: nextCombatId(state, 'zone'),
      kind: 'meteor_strike',
      sourceHeroId: hero.id,
      pos: { x: center.x, y: center.y },
      radius,
      elapsedSec: 0,
      durationSec: 0.6,
      tickTimerSec: 0,
      value: ad * 3.8 * (1 + shockwaveRank * 0.08),
      color: '#F97316',
    });

    if (hasTimeDistortion) {
      state.groundZones.push({
        id: nextCombatId(state, 'zone'),
        kind: 'chrono_dome',
        sourceHeroId: hero.id,
        pos: { x: state.arena.width / 2, y: state.arena.height * 0.52 },
        radius: 230,
        elapsedSec: 0,
        durationSec: 8.0,
        tickTimerSec: 0,
        value: 0.3,
        color: '#38BDF8',
      });
      // Immediately apply party haste + enemy slow for responsive feel
      for (const ally of state.heroes) {
        if (!ally.alive) continue;
        applyHeroStatus(state, ally, {
          type: 'haste_buff',
          sourceId: hero.id,
          sourceTag: 'time_distortion',
          remainingSec: 8.0,
          durationSec: 8.0,
          value: 0.3,
        });
      }
      for (const e of state.enemies) {
        if (!e.alive) continue;
        applyEnemyStatus(state, e, {
          type: 'slow',
          sourceId: hero.id,
          sourceTag: 'time_distortion_slow',
          remainingSec: 8.0,
          durationSec: 8.0,
          value: 0.4,
        });
      }
      pushFloatingText(state, 'TIME DISTORTION!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 26,
      }, 1.3);
    } else {
      pushFloatingText(state, 'ARCANE METEOR!', 'status', {
        x: hero.pos.x,
        y: hero.pos.y - 24,
      }, 1.2);
    }
    return true;
  }

  return false;
}

// ============================================================================
// Periodic Hero Passives, Channels, and Set Triggers
// ============================================================================

export function tickHeroCombatTimers(
  state: CombatState,
  hero: CombatHero,
  dt: number,
): void {
  hero.lastAttackAnimSec += dt;
  hero.lastHitAnimSec += dt;
  hero.lastUltAnimSec += dt;

  if (!hero.alive) return;

  hero.basicAttackTimerSec = Math.max(0, hero.basicAttackTimerSec - dt);
  hero.skill1CooldownSec = Math.max(0, hero.skill1CooldownSec - dt);
  hero.skill2CooldownSec = Math.max(0, hero.skill2CooldownSec - dt);
  hero.counterInternalCdSec = Math.max(0, hero.counterInternalCdSec - dt);
  hero.phoenixBuffSec = Math.max(0, hero.phoenixBuffSec - dt);

  // Bastion's Aegis 3/3: every 8s gain 15% Max HP shield + AoE Taunt pulse
  if (hasSet3(hero, 'bastions_aegis')) {
    hero.bastionSetTimerSec -= dt;
    if (hero.bastionSetTimerSec <= 0) {
      hero.bastionSetTimerSec = 8.0;
      applyHeroStatus(state, hero, {
        type: 'shield',
        sourceId: hero.id,
        sourceTag: 'bastions_aegis_3pc',
        remainingSec: 5.0,
        durationSec: 5.0,
        value: Math.round(hero.maxHp * 0.15),
      });
      for (const e of state.enemies) {
        if (e.alive && dist(hero.pos, e.pos) <= 155) {
          applyEnemyStatus(state, e, {
            type: 'taunt',
            sourceId: hero.id,
            sourceTag: 'bastions_aegis_taunt',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: 1,
            tauntTargetId: hero.id,
          });
        }
      }
      pushFloatingText(state, 'AEGIS PULSE!', 'shield', {
        x: hero.pos.x,
        y: hero.pos.y - hero.radius - 12,
      }, 0.8);
    }
  }

  // Morgana Branch B T3b: Aether Bubble (every 10s, Shield + Haste to lowest-HP ally)
  if (hero.id === 'morgana') {
    const bubbleRank = getTalentRank(hero, 'mor_b_3b');
    if (bubbleRank > 0) {
      hero.aetherBubbleTimerSec -= dt;
      if (hero.aetherBubbleTimerSec <= 0) {
        hero.aetherBubbleTimerSec = 10.0;
        const [lowest] = findLowestHpAlly(state, 1);
        if (lowest) {
          const shieldPct = bubbleRank === 1 ? 0.1 : 0.18;
          applyHeroStatus(state, lowest, {
            type: 'shield',
            sourceId: hero.id,
            sourceTag: 'aether_bubble',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: Math.round(hero.maxHp * shieldPct),
          });
          applyHeroStatus(state, lowest, {
            type: 'haste_buff',
            sourceId: hero.id,
            sourceTag: 'aether_bubble_haste',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: bubbleRank * 0.1,
          });
        }
      }
    }
  }

  // Kael Steel Tempest / Endless Storm channel ticks
  if (hero.id === 'kael' && hero.whirlwindChannelSec > 0) {
    const rt = getCombatRuntime(state);
    hero.whirlwindChannelSec = Math.max(0, hero.whirlwindChannelSec - dt);
    rt.channelTickCarry[hero.id] = (rt.channelTickCarry[hero.id] ?? 0) + dt;

    const tickInterval = 0.5;
    while (rt.channelTickCarry[hero.id] >= tickInterval) {
      rt.channelTickCarry[hero.id] -= tickInterval;
      const ad = getEffectiveSkillPower(state, hero);
      const hasEndless = getTalentRank(hero, 'kae_b_4') > 0;
      const hasFinalVerdict = getTalentRank(hero, 'kae_a_4') > 0;

      if (hasEndless) {
        // 8 ticks over 4.0s -> 480% AD total = 60% AD per tick in 360° AoE + light pull
        const tickDmg = ad * 0.6;
        for (const e of state.enemies) {
          if (!e.alive) continue;
          const d = dist(hero.pos, e.pos);
          if (d <= 120 + e.radius) {
            damageEnemy(state, hero, e, tickDmg, { isSkill: true });
            // Lightly pull normal mobs toward Kael
            if (
              e.alive &&
              (e.kind === 'normal_melee' || e.kind === 'normal_ranged') &&
              d > hero.radius + e.radius + 4
            ) {
              const pullAngle = angleBetween(e.pos, hero.pos);
              e.pos = clampToArena(
                {
                  x: e.pos.x + Math.cos(pullAngle) * 18,
                  y: e.pos.y + Math.sin(pullAngle) * 18,
                },
                state.arena,
              );
            }
          }
        }
      } else {
        // 5 ticks over 2.5s -> 420% AD total = 84% AD per tick on priority target
        let target = state.enemies.find(
          (e) => e.alive && e.id === rt.steelTempestTargetId,
        );
        if (!target) {
          target = state.enemies
            .filter((e) => e.alive)
            .sort((a, b) => distSq(hero.pos, a.pos) - distSq(hero.pos, b.pos))[0];
          rt.steelTempestTargetId = target ? target.id : null;
        }
        if (target) {
          let tickDmg = ad * 0.84;
          const isHighValue =
            target.kind === 'elite' ||
            target.kind === 'boss' ||
            target.kind === 'great_boss';
          if (hasFinalVerdict && isHighValue) {
            tickDmg *= 1.5;
          }
          // Stay glued to target during Steel Tempest
          const dir = angleBetween(target.pos, hero.pos);
          const desired = target.radius + hero.radius + 6;
          if (dist(hero.pos, target.pos) > desired + 12) {
            hero.pos = clampToArena(
              {
                x: target.pos.x + Math.cos(dir) * desired,
                y: target.pos.y + Math.sin(dir) * desired,
              },
              state.arena,
            );
          }
          damageEnemy(state, hero, target, tickDmg, { isSkill: true });
        }
      }
    }
  }
}

// ============================================================================
// Projectiles, GroundZones & Telegraphs
// ============================================================================

export function updateProjectiles(state: CombatState, dt: number): void {
  const kept: Projectile[] = [];

  for (const p of state.projectiles) {
    p.elapsedSec += dt;
    if (p.elapsedSec >= p.maxLifetimeSec) continue;

    // Homing update for non-piercing targeted projectiles
    if (!p.piercing && p.targetId) {
      if (p.faction === 'hero') {
        const target = state.enemies.find((e) => e.id === p.targetId && e.alive);
        if (target) {
          p.targetPos = { x: target.pos.x, y: target.pos.y };
        }
      } else {
        const target = state.heroes.find((h) => h.id === p.targetId && h.alive);
        if (target) {
          p.targetPos = { x: target.pos.x, y: target.pos.y };
        }
      }
    }

    const dx = p.targetPos.x - p.pos.x;
    const dy = p.targetPos.y - p.pos.y;
    const remainingDist = Math.sqrt(dx * dx + dy * dy);
    const stepDist = p.speedPxPerSec * dt;

    if (p.piercing && p.faction === 'hero') {
      const sourceHero = state.heroes.find((h) => h.id === p.sourceId);
      const nx = remainingDist > 0.001 ? dx / remainingDist : 0;
      const ny = remainingDist > 0.001 ? dy / remainingDist : -1;
      p.pos.x += nx * stepDist;
      p.pos.y += ny * stepDist;

      if (sourceHero) {
        const hitSet = p.hitEntityIds ?? (p.hitEntityIds = []);
        const isPiercingTalent =
          sourceHero.id === 'sylva' &&
          getTalentRank(sourceHero, 'syl_a_2') > 0 &&
          p.kind === 'piercing_arrow';
        for (const e of state.enemies) {
          if (!e.alive || hitSet.includes(e.id)) continue;
          if (dist(p.pos, e.pos) <= p.radius + e.radius + 6) {
            hitSet.push(e.id);
            damageEnemy(state, sourceHero, e, p.damage, {
              isSkill: true,
              isCrit: p.isCrit,
              armorIgnorePct: isPiercingTalent ? 0.35 : 0,
            });
          }
        }
      }

      if (
        p.pos.x >= -20 &&
        p.pos.x <= state.arena.width + 20 &&
        p.pos.y >= -20 &&
        p.pos.y <= state.arena.height + 20 &&
        remainingDist > stepDist
      ) {
        kept.push(p);
      }
      continue;
    }

    if (remainingDist <= stepDist + 6) {
      // Impact!
      p.pos.x = p.targetPos.x;
      p.pos.y = p.targetPos.y;
      resolveProjectileImpact(state, p);
      continue;
    }

    p.pos.x += (dx / remainingDist) * stepDist;
    p.pos.y += (dy / remainingDist) * stepDist;
    kept.push(p);
  }

  state.projectiles = kept;
}

function resolveProjectileImpact(state: CombatState, p: Projectile): void {
  if (p.faction === 'enemy') {
    const sourceEnemy = state.enemies.find((e) => e.id === p.sourceId);
    const targetHero =
      state.heroes.find((h) => h.id === p.targetId && h.alive) ??
      state.heroes.find((h) => h.alive && dist(h.pos, p.pos) <= h.radius + 16);
    if (targetHero) {
      damageHero(state, targetHero, p.damage, sourceEnemy);
    }
    return;
  }

  const sourceHero = state.heroes.find((h) => h.id === p.sourceId);
  if (!sourceHero) return;

  const isSkillProj = p.kind === 'fire_orb' || p.kind === 'piercing_arrow';

  if (p.aoeRadius && p.aoeRadius > 0) {
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (dist(p.pos, e.pos) <= p.aoeRadius + e.radius) {
        damageEnemy(state, sourceHero, e, p.damage, {
          isSkill: isSkillProj,
          isCrit: p.isCrit,
        });
        applyProjectileOnHit(state, sourceHero, e, p);
      }
    }
    return;
  }

  const target =
    state.enemies.find((e) => e.id === p.targetId && e.alive) ??
    state.enemies.find((e) => e.alive && dist(e.pos, p.pos) <= e.radius + 18);
  if (target) {
    damageEnemy(state, sourceHero, target, p.damage, {
      isSkill: isSkillProj,
      isCrit: p.isCrit,
    });
    applyProjectileOnHit(state, sourceHero, target, p);
  }
}

function applyProjectileOnHit(
  state: CombatState,
  sourceHero: CombatHero,
  enemy: CombatEnemy,
  p: Projectile,
): void {
  if (!enemy.alive || !p.onHitEffect) return;
  if (p.onHitEffect === 'burn') {
    applyEnemyStatus(state, enemy, {
      type: 'burn',
      sourceId: sourceHero.id,
      sourceTag: 'ignition_burn',
      remainingSec: p.onHitDurationSec ?? 4.0,
      durationSec: p.onHitDurationSec ?? 4.0,
      value: p.onHitValue ?? 10,
    });
  } else if (p.onHitEffect === 'vulnerability') {
    const tag =
      sourceHero.id === 'lyra' ? 'luminous_judgment' : 'hunters_mark';
    applyEnemyStatus(state, enemy, {
      type: 'vulnerability',
      sourceId: sourceHero.id,
      sourceTag: tag,
      remainingSec: p.onHitDurationSec ?? 4.0,
      durationSec: p.onHitDurationSec ?? 4.0,
      value: p.onHitValue ?? 0.1,
    });
  } else if (p.onHitEffect === 'slow') {
    applyEnemyStatus(state, enemy, {
      type: 'slow',
      sourceId: sourceHero.id,
      sourceTag: 'proj_slow',
      remainingSec: p.onHitDurationSec ?? 3.0,
      durationSec: p.onHitDurationSec ?? 3.0,
      value: p.onHitValue ?? 0.3,
    });
  }
}

export function updateGroundZones(state: CombatState, dt: number): void {
  const kept: GroundZone[] = [];
  const spawned: GroundZone[] = [];

  for (const z of state.groundZones) {
    z.elapsedSec += dt;

    // Delayed Arcane Meteor impact
    if (z.kind === 'meteor_strike') {
      if (z.elapsedSec >= z.durationSec) {
        const morgana = state.heroes.find((h) => h.id === z.sourceHeroId);
        if (morgana) {
          const ad = getEffectiveSkillPower(state, morgana);
          const hasCataclysm = getTalentRank(morgana, 'mor_a_4') > 0;
          const hasIgnition = getTalentRank(morgana, 'mor_a_2') > 0;
          for (const e of state.enemies) {
            if (!e.alive || dist(z.pos, e.pos) > z.radius + e.radius) continue;
            damageEnemy(state, morgana, e, z.value, { isSkill: true, isCrit: true });
            if (e.alive && (hasCataclysm || hasIgnition)) {
              applyEnemyStatus(state, e, {
                type: 'burn',
                sourceId: morgana.id,
                sourceTag: 'meteor_burn',
                remainingSec: 4.0,
                durationSec: 4.0,
                value: (ad * 1.0) / 4,
              });
            }
          }
          // Cataclysm leaves burning ground for 5s (200% AD total = 40% AD/s)
          if (hasCataclysm) {
            spawned.push({
              id: nextCombatId(state, 'zone'),
              kind: 'burning_ground',
              sourceHeroId: morgana.id,
              pos: { x: z.pos.x, y: z.pos.y },
              radius: z.radius,
              elapsedSec: 0,
              durationSec: 5.0,
              tickTimerSec: 0,
              value: ad * 0.4,
              color: '#EF4444',
            });
          }
        }
        continue;
      }
      kept.push(z);
      continue;
    }

    z.tickTimerSec += dt;
    while (z.tickTimerSec >= 1.0) {
      z.tickTimerSec -= 1.0;
      const sourceHero = state.heroes.find((h) => h.id === z.sourceHeroId);
      if (!sourceHero) break;

      if (z.kind === 'sacred_ground') {
        for (const ally of state.heroes) {
          if (ally.alive) {
            healHero(state, ally, z.value, sourceHero, false);
          }
        }
      } else if (z.kind === 'frostbite_trap') {
        for (const e of state.enemies) {
          if (!e.alive || dist(z.pos, e.pos) > z.radius + e.radius) continue;
          applyEnemyStatus(state, e, {
            type: 'slow',
            sourceId: sourceHero.id,
            sourceTag: 'frostbite_trap',
            remainingSec: 2.0,
            durationSec: 2.0,
            value: 0.35,
          });
          damageEnemy(state, sourceHero, e, z.value, { isSkill: true, isDot: true });
        }
      } else if (z.kind === 'burning_ground') {
        for (const e of state.enemies) {
          if (!e.alive || dist(z.pos, e.pos) > z.radius + e.radius) continue;
          applyEnemyStatus(state, e, {
            type: 'burn',
            sourceId: sourceHero.id,
            sourceTag: 'burning_ground_burn',
            remainingSec: 4.0,
            durationSec: 4.0,
            value: z.value * 0.65,
          });
          damageEnemy(state, sourceHero, e, z.value, { isSkill: true, isDot: true });
        }
      } else if (z.kind === 'chrono_dome') {
        // Refresh slow on newly spawned enemies while Chrono Dome lasts
        for (const e of state.enemies) {
          if (!e.alive) continue;
          applyEnemyStatus(state, e, {
            type: 'slow',
            sourceId: sourceHero.id,
            sourceTag: 'time_distortion_slow',
            remainingSec: 2.0,
            durationSec: 2.0,
            value: 0.4,
          });
        }
      }
    }

    if (z.elapsedSec < z.durationSec) {
      kept.push(z);
    }
  }

  state.groundZones = kept.concat(spawned);
}

function distPointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq));
  return dist(p, { x: a.x + t * vx, y: a.y + t * vy });
}

export function updateTelegraphs(state: CombatState, dt: number): void {
  const kept = [];

  for (const t of state.telegraphs) {
    t.elapsedSec += dt;
    const sourceEnemy = state.enemies.find((e) => e.id === t.sourceEnemyId);

    // Cancel telegraph if caster died before resolution
    if (!t.resolved && (!sourceEnemy || !sourceEnemy.alive)) {
      continue;
    }

    if (!t.resolved && t.elapsedSec >= t.durationSec) {
      t.resolved = true;
      if (sourceEnemy) {
        sourceEnemy.isCastingTelegraph = false;
      }

      for (const hero of state.heroes) {
        if (!hero.alive) continue;
        if (t.shape === 'line' && t.endPos) {
          const halfW = (t.widthPx ?? 48) * 0.5;
          if (distPointToSegment(hero.pos, t.origin, t.endPos) > halfW + hero.radius) {
            continue;
          }
        } else {
          const d = dist(t.origin, hero.pos);
          if (d > t.radius + hero.radius) continue;

          if (t.shape === 'cone') {
            const ang = angleBetween(t.origin, hero.pos);
            const diff = Math.abs(normalizeAngle(ang - (t.angleRad ?? 0)));
            if (diff > (t.coneHalfAngleRad ?? 0.6)) continue;
          }
        }

        if (t.maxHpPctDamage && t.maxHpPctDamage > 0) {
          damageHeroTruePct(state, hero, t.maxHpPctDamage, sourceEnemy);
        } else {
          damageHero(state, hero, t.damage, sourceEnemy);
        }
      }
    }

    // Keep resolved telegraphs for 0.15s flash before pruning
    if (!t.resolved || t.elapsedSec < t.durationSec + 0.15) {
      kept.push(t);
    }
  }

  state.telegraphs = kept;
}

export function updateFloatingTexts(state: CombatState, dt: number): void {
  const kept = [];
  for (const ft of state.floatingTexts) {
    ft.elapsedSec += dt;
    if (ft.elapsedSec < ft.durationSec) {
      kept.push(ft);
    }
  }
  state.floatingTexts = kept;
}

// ============================================================================
// Potions (Healing, Bastion, Fury)
// ============================================================================

export function usePotion(state: CombatState, slotIndex: 0 | 1): boolean {
  const slot = state.potions[slotIndex];
  if (!slot || slot.charges <= 0 || slot.cooldownSec > 0) {
    return false;
  }

  const living = state.heroes.filter((h) => h.alive);
  if (living.length === 0) return false;

  slot.charges -= 1;
  slot.cooldownSec = slot.maxCooldownSec;

  const potency = slot.potencyMult;
  const label = POTION_COMBAT_CONFIGS[slot.potionId].name.toUpperCase();

  if (slot.potionId === 'healing') {
    for (const h of living) {
      healHero(state, h, h.maxHp * 0.3 * potency, undefined, true);
    }
    pushFloatingText(state, label, 'heal', {
      x: state.arena.width / 2,
      y: state.arena.height * 0.62,
    }, 1.2);
    return true;
  }

  if (slot.potionId === 'bastion') {
    for (const h of living) {
      applyHeroStatus(state, h, {
        type: 'shield',
        sourceId: 'potion',
        sourceTag: 'bastion_potion_shield',
        remainingSec: 6.0,
        durationSec: 6.0,
        value: Math.round(h.maxHp * 0.25 * potency),
      });
      applyHeroStatus(state, h, {
        type: 'armor_buff',
        sourceId: 'potion',
        sourceTag: 'bastion_potion_armor',
        remainingSec: 6.0,
        durationSec: 6.0,
        value: 0.25 * potency,
      });
    }
    pushFloatingText(state, label, 'shield', {
      x: state.arena.width / 2,
      y: state.arena.height * 0.62,
    }, 1.2);
    return true;
  }

  if (slot.potionId === 'fury') {
    for (const h of living) {
      applyHeroStatus(state, h, {
        type: 'haste_buff',
        sourceId: 'potion',
        sourceTag: 'fury_potion_haste',
        remainingSec: 8.0,
        durationSec: 8.0,
        value: 0.25 * potency,
      });
      applyHeroStatus(state, h, {
        type: 'ad_buff',
        sourceId: 'potion',
        sourceTag: 'fury_potion_ad',
        remainingSec: 8.0,
        durationSec: 8.0,
        value: 0.2 * potency,
      });
    }
    pushFloatingText(state, label, 'status', {
      x: state.arena.width / 2,
      y: state.arena.height * 0.62,
    }, 1.2);
    return true;
  }

  return false;
}
