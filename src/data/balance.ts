import type { FloorType, Rarity, RarityWeights } from '../types/game';

/**
 * Central balance constants & progression curves for Castle Explorer MVP.
 * All numbers trace directly to docs/03, docs/04, and docs/05.
 */

// Floor progression & infinite scaling curves
export const GEAR_REQ_BASE = 100;

export const BASE_MATS_BASE = 10;
export const BASE_MATS_PER_EFFECTIVE_FLOOR = 0.5;
export const BASE_MATS_EVO_FLAT_BONUS = 1;

export const STAT_SQUISH_BASE_DIVISOR = 3;
export const COMBAT_STAT_GROWTH = 1.10;
export const COMBAT_STAT_PIVOT = 49;
export const COMBAT_STAT_EVO_EXPONENT = 1.2;
export const ARMOR_K_LATE_RAMP_BONUS = 0.5;
export const GEAR_REQ_GROWTH = COMBAT_STAT_GROWTH;

export const MOB_HP_BASE = 95;
export const MOB_HP_GROWTH = COMBAT_STAT_GROWTH;
export const MOB_HP_SCALE_WEIGHT = 0.72;
export const BOSS_HP_LATE_RAMP_START = 25;
export const BOSS_HP_LATE_RAMP_END = 65;
export const BOSS_HP_LATE_RAMP_BONUS = 0.85;
export const MOB_ATK_BASE = 17;
export const MOB_ATK_GROWTH = COMBAT_STAT_GROWTH;
export const MOB_ATK_SCALE_WEIGHT = 0.56;
export const MOB_ATK_LATE_RAMP_START = 18;
export const MOB_ATK_LATE_RAMP_END = 50;
export const MOB_ATK_LATE_RAMP_BONUS = 0.8;
export const BOSS_FLOOR_SWARM_SCALE = 0.84;
export const ITEM_STAT_GROWTH = COMBAT_STAT_GROWTH;

// Gear Score calibration:
// Starter party equips 4x Weapon (13 GS) + 4x Armor (12 GS) = 100 GS === GearReq(1).
// Full 12 Blue items at iLvl N yields ~1.44x GearReq(N), scaling cleanly along 1.16^(iLvl-1).
export const ITEM_GS_BASE = 12;
export const SET_ITEM_GS_FACTOR = 1.08;

// Idle Clear Speed curve (docs/03 section 4.2 refined sweet-spot parameters)
export const IDLE_BASE_CLEAR_SEC = 180;
export const IDLE_SPEED_EXPONENT = 1.2;
export const IDLE_SPEED_MIN = 0.4;
export const IDLE_SPEED_MAX = 6.0;
export const IDLE_ITEM_DROP_CHANCE = 0.35;

// Combat & Hero stat formulas
// Armor Mitigation: Armor / (Armor + ARMOR_K_BASE * combatStatScale * armorKLateRamp)
export const HP_PER_STAMINA = 10;
export const ARMOR_K_BASE = 42;
export const ARMOR_K_GROWTH = COMBAT_STAT_GROWTH;
export const MAX_SPEED_MULTIPLIER = 3.0;

// Encounter invariants
export const COMBAT_SPAWN_DURATION_SEC = 180;
export const TOTAL_ENEMIES_STANDARD = 75;
export const TOTAL_ENEMIES_BOSS = 100;
export const COMBAT_TOTAL_ENEMIES = TOTAL_ENEMIES_STANDARD;

export function getTotalEnemiesForFloorType(floorType: FloorType): number {
  return floorType === 'boss' ? TOTAL_ENEMIES_BOSS : TOTAL_ENEMIES_STANDARD;
}

export function getTotalEnemiesForFloor(floor: number): number {
  const safe = Math.max(1, Math.floor(floor));
  return safe % 10 === 0 ? TOTAL_ENEMIES_BOSS : TOTAL_ENEMIES_STANDARD;
}

// Boss x10 Set Recipe drops & Pity protection
export const ACTIVE_RECIPE_DROP_CHANCE = 0.25;
export const ACTIVE_RECIPE_PITY_STEP = 25;
export const IDLE_RECIPE_DROP_CHANCE = 0.08;
export const IDLE_RECIPE_PITY_STEP = 8;
export const RECIPE_PITY_THRESHOLD = 100;

// Talent Point milestones (MVP cap: 10 shared across all 5 heroes)
export const TALENT_FLOOR_MILESTONES: readonly number[] = [1, 5, 10, 20, 30];
export const TALENT_BARRACKS_MILESTONES: readonly number[] = [2, 5, 8, 12, 16];
export const MAX_MVP_TALENT_POINTS = 10;

// Castle wing themes cycling every 10 floors (with Roman numerals II, III...)
export const WING_NAMES: readonly string[] = [
  'Catacombs',
  'Garrison',
  'Arcane Spire',
  'Blood Crypt',
  'Obsidian Keep',
];

export interface RarityConfig {
  id: Rarity;
  label: string;
  color: string;
  affixCount: number;
  rollQualityMult: number;
  flatStatMult: number;
  pctAffixMult: number;
}

export const RARITY_ORDER: readonly Rarity[] = [
  'blue',
  'epic',
  'legendary',
  'mystic',
];

export const RARITY_CONFIG: Record<Rarity, RarityConfig> = {
  blue: {
    id: 'blue',
    label: 'Blue',
    color: '#3B82F6',
    affixCount: 2,
    rollQualityMult: 1.0,
    flatStatMult: 1.0,
    pctAffixMult: 1.0,
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    color: '#A855F7',
    affixCount: 3,
    rollQualityMult: 1.15,
    flatStatMult: 1.1,
    pctAffixMult: 1.08,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    color: '#F59E0B',
    affixCount: 4,
    rollQualityMult: 1.35,
    flatStatMult: 1.22,
    pctAffixMult: 1.18,
  },
  mystic: {
    id: 'mystic',
    label: 'Mystic',
    color: '#EC4899',
    affixCount: 5,
    rollQualityMult: 1.6,
    flatStatMult: 1.34,
    pctAffixMult: 1.28,
  },
};

export interface FloorRarityTier {
  minFloor: number;
  maxFloor: number;
  weights: RarityWeights;
}

// Base drop rarity distribution by floor range (docs/04 section 3)
export const FLOOR_RARITY_TIERS: readonly FloorRarityTier[] = [
  {
    minFloor: 1,
    maxFloor: 9,
    weights: { blue: 0.75, epic: 0.22, legendary: 0.03, mystic: 0.0 },
  },
  {
    minFloor: 10,
    maxFloor: 19,
    weights: { blue: 0.55, epic: 0.32, legendary: 0.11, mystic: 0.02 },
  },
  {
    minFloor: 20,
    maxFloor: 39,
    weights: { blue: 0.35, epic: 0.38, legendary: 0.21, mystic: 0.06 },
  },
  {
    minFloor: 40,
    maxFloor: Number.POSITIVE_INFINITY,
    weights: { blue: 0.2, epic: 0.35, legendary: 0.3, mystic: 0.15 },
  },
];

// Floor type material bonus multipliers
export const FLOOR_TYPE_MATS_MULT: Record<FloorType, number> = {
  standard: 1.0,
  vanguard: 1.25,
  boss: 1.35,
};

// Active mode gives 150% of BaseMats(L) compared to Idle's 100%
export const ACTIVE_MATS_MULT = 1.5;
export const FIRST_CLEAR_MATS_BONUS_MULT = 1.5;

// Castle per-level scaling coefficients (docs/05)
export const BLACKSMITH_RARITY_SHIFT_PER_LEVEL = 0.015; // +1.5% per level
export const BLACKSMITH_COST_DISCOUNT_PER_LEVEL = 0.01; // -1% per level
export const BLACKSMITH_COST_DISCOUNT_CAP = 0.35; // max -35%
export const BLACKSMITH_SALVAGE_BONUS_LEVEL = 10;
export const BLACKSMITH_SALVAGE_BONUS_MULT = 1.1; // +10% salvage yield

// Forge crafting spend multiplier (flat across floors; gentle ramp per Evolution only)
export const FORGE_COST_SPEND_MULT_PER_LEVEL = 0;
export const FORGE_COST_SPEND_MULT_PER_EVO = 0.03;

export const BARRACKS_STAT_BONUS_PER_LEVEL = 0.04; // +4% base STA/AD/ARM per level

export const VAULT_IDLE_SPEED_PER_LEVEL = 0.03; // +3% Idle clear speed per level
export const VAULT_IDLE_MATS_PER_LEVEL = 0.03; // +3% Idle materials per level

export const ALCHEMY_POTENCY_PER_LEVEL = 0.05; // +5% potency per level
export const ALCHEMY_CD_REDUCTION_PER_LEVEL = 0.02; // -2% cooldown per level
export const ALCHEMY_CD_REDUCTION_CAP = 0.3; // max -30%

// Infinite Dungeon Evolution Path (+0, +1, +2, ... +∞)
export const EVOLUTION_MAX_FLOOR = 50;
export const EVOLUTION_ENEMY_HP_BONUS = 0.14;
export const EVOLUTION_ENEMY_ATK_BONUS = 0.07;
export const EVOLUTION_GEAR_REQ_BONUS = 0.06;
export const EVOLUTION_RARITY_SHIFT = 0.03;
export const EVOLUTION_GEAR_FLAT_BONUS = 0.06;
export const EVOLUTION_GEAR_PCT_BONUS = 0.02;

export function normalizeEvolution(evolution?: number): number {
  return Math.max(
    0,
    Math.floor(Number.isFinite(evolution ?? 0) ? (evolution ?? 0) : 0),
  );
}

export function getEffectiveFloor(floor: number, evolution = 0): number {
  return (
    normalizeEvolution(evolution) * EVOLUTION_MAX_FLOOR +
    Math.max(1, Math.floor(floor))
  );
}

export function getEvolutionEnemyHpMult(evolution = 0): number {
  return 1 + EVOLUTION_ENEMY_HP_BONUS * normalizeEvolution(evolution);
}

export function getEvolutionEnemyAtkMult(evolution = 0): number {
  return 1 + EVOLUTION_ENEMY_ATK_BONUS * normalizeEvolution(evolution);
}

export function getEvolutionGearReqMult(evolution = 0): number {
  return 1 + EVOLUTION_GEAR_REQ_BONUS * normalizeEvolution(evolution);
}

/**
 * Linear material baseline shared across Idle/Active drops, Forge costs, and Salvage yields
 * so numbers stay clean and human-scale through Evolution +50 and beyond.
 */
export function getBaseMats(floor: number, evolution = 0): number {
  const evo = normalizeEvolution(evolution);
  const effectiveFloor = getEffectiveFloor(floor, evo);
  return Math.round(
    BASE_MATS_BASE +
      BASE_MATS_PER_EFFECTIVE_FLOOR * (effectiveFloor - 1) +
      BASE_MATS_EVO_FLAT_BONUS * evo,
  );
}

export function getEvolutionRarityShift(evolution = 0): number {
  return Math.min(0.3, EVOLUTION_RARITY_SHIFT * normalizeEvolution(evolution));
}

export function getEvolutionGearFlatMult(evolution = 0): number {
  return 1 + EVOLUTION_GEAR_FLAT_BONUS * normalizeEvolution(evolution);
}

export function getEvolutionGearPctMult(evolution = 0): number {
  return 1 + EVOLUTION_GEAR_PCT_BONUS * normalizeEvolution(evolution);
}

export function formatEvolutionTag(evolution = 0): string {
  const e = normalizeEvolution(evolution);
  return e > 0 ? `+${e}` : '';
}

// Pure helper curves exported here so data and engine stay in lockstep
export function getCombatStatScale(floor: number, evolution = 0): number {
  const effectiveFloor = getEffectiveFloor(floor, evolution);
  const d = Math.max(0, effectiveFloor - 1);
  if (d <= COMBAT_STAT_PIVOT) {
    return Math.pow(COMBAT_STAT_GROWTH, d);
  }
  const pivotVal = Math.pow(COMBAT_STAT_GROWTH, COMBAT_STAT_PIVOT);
  const slope = Math.log(COMBAT_STAT_GROWTH) / COMBAT_STAT_EVO_EXPONENT;
  return (
    pivotVal *
    Math.pow(1 + slope * (d - COMBAT_STAT_PIVOT), COMBAT_STAT_EVO_EXPONENT)
  );
}

export function getArmorKLateRampMult(floor: number, evolution = 0): number {
  const effectiveFloor = getEffectiveFloor(floor, evolution);
  const progress = Math.max(
    0,
    Math.min(1, (effectiveFloor - 1) / COMBAT_STAT_PIVOT),
  );
  return 1 + ARMOR_K_LATE_RAMP_BONUS * progress;
}

export function getMobHpMultiplier(floor: number, evolution = 0): number {
  const expTerm = getCombatStatScale(floor, evolution);
  return (
    (1 - MOB_HP_SCALE_WEIGHT + MOB_HP_SCALE_WEIGHT * expTerm) *
    getEvolutionEnemyHpMult(evolution)
  );
}

export function getBossHpLateRampMult(floor: number, evolution = 0): number {
  const effectiveFloor = getEffectiveFloor(floor, evolution);
  const progress = Math.max(
    0,
    Math.min(
      1,
      (effectiveFloor - BOSS_HP_LATE_RAMP_START) /
        (BOSS_HP_LATE_RAMP_END - BOSS_HP_LATE_RAMP_START),
    ),
  );
  return 1 + BOSS_HP_LATE_RAMP_BONUS * progress;
}

export function getMobAtkMultiplier(floor: number, evolution = 0): number {
  const effectiveFloor = getEffectiveFloor(floor, evolution);
  const expTerm = getCombatStatScale(floor, evolution);
  const lateRampProgress = Math.max(
    0,
    Math.min(
      1,
      (effectiveFloor - MOB_ATK_LATE_RAMP_START) /
        (MOB_ATK_LATE_RAMP_END - MOB_ATK_LATE_RAMP_START),
    ),
  );
  const lateRampMult = 1 + MOB_ATK_LATE_RAMP_BONUS * lateRampProgress;
  return (
    (1 - MOB_ATK_SCALE_WEIGHT + MOB_ATK_SCALE_WEIGHT * expTerm) *
    lateRampMult *
    getEvolutionEnemyAtkMult(evolution)
  );
}
