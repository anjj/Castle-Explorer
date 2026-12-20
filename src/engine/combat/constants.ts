/**
 * Self-contained Active Combat constants, wave schedules, enemy archetypes,
 * hero kit configs, and potion formulas.
 *
 * Strictly aligned with docs/02, docs/02b, docs/03, docs/04, and docs/05 so
 * the combat engine compiles and runs headlessly with zero external dependencies.
 */

import type {
  ArenaBounds,
  BossArchetype,
  EnemyArchetypeDef,
  EnemyKind,
  FloorType,
  FormationPos,
  HeroId,
  HeroRole,
  PotionId,
  SkillCooldownScaling,
  Vec2,
  WaveDef,
} from '../../types/game';

export const DEFAULT_ARENA_BOUNDS: ArenaBounds = {
  width: 440,
  height: 560,
};

export const SPAWN_DURATION_SEC = 180;
export const TOTAL_ENEMIES_STANDARD = 75;
export const TOTAL_ENEMIES_BOSS = 100;
/** Default standard/vanguard mob total (use getTotalEnemiesForFloorType for floor-specific total) */
export const TOTAL_ENEMIES = TOTAL_ENEMIES_STANDARD;
export const FIXED_STEP_SEC = 0.05; // 20 Hz deterministic sub-stepping
export const ARENA_PADDING_PX = 24;
export const MAX_SHIELD_HP_RATIO = 0.5;
export const MAX_SPEED_MULTIPLIER = 3.0;
export const MAX_VULNERABILITY_BONUS = 0.35;
export const BOSS_SLOW_EFFECTIVENESS = 0.6;

export const ALL_HERO_IDS: readonly HeroId[] = [
  'valeria',
  'lyra',
  'kael',
  'sylva',
  'morgana',
];

/** 4 cardinal Castle Gate entrances aligned to North, South, East, West walls */
export const DEFAULT_SPAWN_PORTALS: readonly Vec2[] = [
  { x: 220, y: 28 },  // Index 0: North Gate
  { x: 220, y: 532 }, // Index 1: South Gate
  { x: 414, y: 280 }, // Index 2: East Gate
  { x: 26, y: 280 },  // Index 3: West Gate
];

/** 4 cardinal gate entrances scaled to arena bounds (ordered [N, S, E, W]) */
export function getSpawnPortals(arena: ArenaBounds): Vec2[] {
  const sx = arena.width / DEFAULT_ARENA_BOUNDS.width;
  const sy = arena.height / DEFAULT_ARENA_BOUNDS.height;
  return [
    { x: Math.round(220 * sx), y: Math.round(28 * sy) },
    { x: Math.round(220 * sx), y: Math.round(532 * sy) },
    { x: Math.round(414 * sx), y: Math.round(280 * sy) },
    { x: Math.round(26 * sx), y: Math.round(280 * sy) },
  ];
}

/** 3x3 tactical formation grid centered in the courtyard compass to defend against N/S/E/W gates */
export function formationToVec2(pos: FormationPos, arena: ArenaBounds): Vec2 {
  const colRatios = [0.32, 0.5, 0.68] as const;
  const rowRatios = [0.38, 0.5, 0.62] as const;
  return {
    x: Math.round(arena.width * colRatios[pos.col]),
    y: Math.round(arena.height * rowRatios[pos.row]),
  };
}

// ============================================================================
// Wings & Floor Scaling (docs/03)
// ============================================================================

export const WING_NAMES = [
  'Catacombs',
  'Garrison',
  'Arcane Spire',
  'Blood Crypt',
  'Obsidian Keep',
] as const;

function toRoman(num: number): string {
  const map: Array<[number, string]> = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function getFloorType(floor: number): FloorType {
  if (floor % 10 === 0) return 'boss';
  if (floor % 5 === 0) return 'vanguard';
  return 'standard';
}

export function getTotalEnemiesForFloorType(floorType: FloorType): number {
  return floorType === 'boss' ? TOTAL_ENEMIES_BOSS : TOTAL_ENEMIES_STANDARD;
}

export function getTotalEnemiesForFloor(floor: number): number {
  return getTotalEnemiesForFloorType(getFloorType(floor));
}

export function getWingName(floor: number): string {
  const zeroBased = Math.max(0, floor - 1);
  const wingIdx = Math.floor(zeroBased / 10) % WING_NAMES.length;
  const tier = Math.floor(zeroBased / (WING_NAMES.length * 10)) + 1;
  const base = WING_NAMES[wingIdx];
  return tier > 1 ? `${base} ${toRoman(tier)}` : base;
}

/**
 * Mob HP & ATK scaling:
 * Calibrated to real role-built hero growth across Floors 1-50 and Evolution +∞:
 * - MobHP(L)  = MOB_HP_BASE * MOB_HP_GROWTH^(L - 1)
 * - MobATK(L) = MOB_ATK_BASE * ((1 - w) + w * MOB_ATK_GROWTH^(L - 1))
 *   The base + 1.15^(L-1) form mirrors hero stat scaling (baseStats + gear * 1.15^(L-1)),
 *   keeping Floors 1-20 gentle while preventing high floors & Evolution tiers from outscaling enemy ATK.
 * - Armor K   = 125 * 1.16^(L - 1) (keeps armor mitigation honest forever)
 */
export const COMBAT_STAT_GROWTH = 1.10;
export const COMBAT_STAT_PIVOT = 49;
export const COMBAT_STAT_EVO_EXPONENT = 1.2;
export const ARMOR_K_LATE_RAMP_BONUS = 0.5;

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

/** Density factor applied to Normal/Elite mobs on 100-mob Boss (x10) floors so 75-mob & 100-mob floors share the exact 100% GearReq cliff */
export const BOSS_FLOOR_SWARM_SCALE = 0.84;

/** Armor Mitigation: Armor / (Armor + ARMOR_K_BASE * combatStatScale * armorKLateRamp) */
export const ARMOR_K_BASE = 42;
export const ARMOR_K_GROWTH = COMBAT_STAT_GROWTH;

export const EVOLUTION_MAX_FLOOR = 50;
export const EVOLUTION_ENEMY_HP_BONUS = 0.14;
export const EVOLUTION_ENEMY_ATK_BONUS = 0.07;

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

export function computeArmorMitigation(
  armor: number,
  floor: number,
  evolution = 0,
): number {
  const clampedArmor = Math.max(0, armor);
  const k =
    ARMOR_K_BASE *
    getCombatStatScale(floor, evolution) *
    getArmorKLateRampMult(floor, evolution);
  const denom = clampedArmor + k;
  return denom > 0 ? clampedArmor / denom : 0;
}

export function getMobHpScale(floor: number, evolution = 0): number {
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

export function getMobAtkScale(floor: number, evolution = 0): number {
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

// ============================================================================
// Enemy Archetypes & Wave Schedules (75 Standard/Vanguard, 100 Boss x10)
// ============================================================================

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetypeDef> = {
  normal_melee: {
    kind: 'normal_melee',
    baseName: 'Crypt Raider',
    hpMult: 0.92,
    atkMult: 0.92,
    armorBase: 5,
    attackSpeed: 0.82,
    moveSpeed: 64,
    attackRange: 34,
    radius: 11,
    color: '#94A3B8',
  },
  normal_ranged: {
    kind: 'normal_ranged',
    baseName: 'Bone Acolyte',
    hpMult: 0.74,
    atkMult: 0.84,
    armorBase: 3,
    attackSpeed: 0.72,
    moveSpeed: 54,
    attackRange: 155,
    radius: 10,
    color: '#A78BFA',
  },
  elite: {
    kind: 'elite',
    baseName: 'Dread Brute',
    hpMult: 5.0,
    atkMult: 1.75,
    armorBase: 10,
    attackSpeed: 0.78,
    moveSpeed: 52,
    attackRange: 42,
    radius: 16,
    color: '#F59E0B',
  },
  boss: {
    kind: 'boss',
    baseName: 'Floor Warden',
    hpMult: 36.0,
    atkMult: 3.0,
    armorBase: 15,
    attackSpeed: 0.82,
    moveSpeed: 48,
    attackRange: 48,
    radius: 22,
    color: '#EF4444',
  },
  great_boss: {
    kind: 'great_boss',
    baseName: 'Castle Overlord',
    hpMult: 40.0,
    atkMult: 3.15,
    armorBase: 18,
    attackSpeed: 0.84,
    moveSpeed: 46,
    attackRange: 52,
    radius: 26,
    color: '#DC2626',
  },
};

export const BOSS_TITLES_BY_WING: Record<string, string> = {
  Catacombs: 'Orc Warlord',
  Garrison: 'Shadow Rogue',
  'Arcane Spire': 'Archon Summoner',
  'Blood Crypt': 'Pyro Mage',
  'Obsidian Keep': 'Obsidian Cauldron',
};

export const BIOME_BOSS_ORDER: readonly BossArchetype[] = [
  'orc_warlord',
  'shadow_rogue',
  'summoner',
  'pyro_mage',
  'cauldron',
];

export const BOSS_NAMES_BY_ARCHETYPE: Record<BossArchetype, string> = {
  orc_warlord: 'Orc Warlord',
  shadow_rogue: 'Shadow Rogue',
  summoner: 'Archon Summoner',
  pyro_mage: 'Pyro Mage',
  cauldron: 'Obsidian Cauldron',
};

export function getBiomeBossArchetypeForFloor(floor: number): BossArchetype {
  const safe = Math.max(10, Math.floor(floor));
  const idx = Math.floor((safe - 1) / 10) % BIOME_BOSS_ORDER.length;
  return BIOME_BOSS_ORDER[idx];
}

/** Standard Floor: 10 waves (0..165s), 68 Normals (45M + 23R) + 6 Elites + 1 Boss = 75 */
export const STANDARD_WAVES: readonly WaveDef[] = [
  { waveNumber: 1, timeSec: 0, entries: [{ kind: 'normal_melee', count: 6 }, { kind: 'normal_ranged', count: 2 }] },
  { waveNumber: 2, timeSec: 18, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }] },
  { waveNumber: 3, timeSec: 36, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 4, timeSec: 54, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }] },
  { waveNumber: 5, timeSec: 72, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 6, timeSec: 90, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 7, timeSec: 108, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 8, timeSec: 126, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 9, timeSec: 144, entries: [{ kind: 'normal_melee', count: 3 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 10, timeSec: 165, entries: [{ kind: 'normal_melee', count: 3 }, { kind: 'normal_ranged', count: 2 }, { kind: 'boss', count: 1 }] },
];

/** Vanguard Floor (x5): 10 waves (0..165s), 66 Normals (44M + 22R) + 8 Elites + 1 Boss = 75 */
export const VANGUARD_WAVES: readonly WaveDef[] = [
  { waveNumber: 1, timeSec: 0, entries: [{ kind: 'normal_melee', count: 6 }, { kind: 'normal_ranged', count: 2 }] },
  { waveNumber: 2, timeSec: 18, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 3, timeSec: 36, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 4, timeSec: 54, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 5, timeSec: 72, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 6, timeSec: 90, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 7, timeSec: 108, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 8, timeSec: 126, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 9, timeSec: 144, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 10, timeSec: 165, entries: [{ kind: 'normal_melee', count: 3 }, { kind: 'normal_ranged', count: 2 }, { kind: 'boss', count: 1 }] },
];

/** Castle Boss Floor (x10): 12 waves (0..168s), 89 Normals (56M + 33R) + 10 Elites + 1 Great Boss = 100 */
export const BOSS_WAVES: readonly WaveDef[] = [
  { waveNumber: 1, timeSec: 0, entries: [{ kind: 'normal_melee', count: 6 }, { kind: 'normal_ranged', count: 3 }] },
  { waveNumber: 2, timeSec: 15, entries: [{ kind: 'normal_melee', count: 6 }, { kind: 'normal_ranged', count: 3 }] },
  { waveNumber: 3, timeSec: 30, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 4, timeSec: 45, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 5, timeSec: 60, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 6, timeSec: 75, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 7, timeSec: 90, entries: [{ kind: 'normal_melee', count: 5 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 8, timeSec: 105, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 9, timeSec: 120, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 3 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 10, timeSec: 135, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 1 }] },
  { waveNumber: 11, timeSec: 150, entries: [{ kind: 'normal_melee', count: 4 }, { kind: 'normal_ranged', count: 2 }, { kind: 'elite', count: 2 }] },
  { waveNumber: 12, timeSec: 168, entries: [{ kind: 'normal_melee', count: 3 }, { kind: 'normal_ranged', count: 2 }, { kind: 'great_boss', count: 1 }] },
];

export function getWavesForFloorType(floorType: FloorType): readonly WaveDef[] {
  if (floorType === 'boss') return BOSS_WAVES;
  if (floorType === 'vanguard') return VANGUARD_WAVES;
  return STANDARD_WAVES;
}

// ============================================================================
// Hero Combat Metadata & Skill Configs (docs/02 & docs/02b)
// ============================================================================

export interface HeroCombatConfig {
  id: HeroId;
  name: string;
  role: HeroRole;
  accentColor: string;
  radius: number;
  defaultRange: number;
  defaultMoveSpeed: number;
  skill1Name: string;
  skill1CooldownSec: number;
  skill1Scaling: SkillCooldownScaling;
  skill2Name: string;
  skill2CooldownSec: number;
  skill2Scaling: SkillCooldownScaling;
  ultimateName: string;
  basicEnergyGain: number;
  skill1EnergyGain: number;
  skill2EnergyGain: number;
}

export const HERO_COMBAT_CONFIGS: Record<HeroId, HeroCombatConfig> = {
  valeria: {
    id: 'valeria',
    name: 'Valeria',
    role: 'tank',
    accentColor: '#3B82F6',
    radius: 17,
    defaultRange: 44,
    defaultMoveSpeed: 84,
    skill1Name: 'Iron Taunt',
    skill1CooldownSec: 6.0,
    skill1Scaling: 'none',
    skill2Name: 'Sacred Aegis',
    skill2CooldownSec: 12.0,
    skill2Scaling: 'none',
    ultimateName: 'Immortal Bastion',
    basicEnergyGain: 8,
    skill1EnergyGain: 14,
    skill2EnergyGain: 12,
  },
  lyra: {
    id: 'lyra',
    name: 'Lyra',
    role: 'healer',
    accentColor: '#10B981',
    radius: 15,
    defaultRange: 190,
    defaultMoveSpeed: 76,
    skill1Name: 'Radiant Heal',
    skill1CooldownSec: 4.5,
    skill1Scaling: 'castingSpeed',
    skill2Name: 'Renewing Prayer',
    skill2CooldownSec: 11.0,
    skill2Scaling: 'castingSpeed',
    ultimateName: 'Divine Sanctuary',
    basicEnergyGain: 8,
    skill1EnergyGain: 15,
    skill2EnergyGain: 14,
  },
  kael: {
    id: 'kael',
    name: 'Kael',
    role: 'dps_melee',
    accentColor: '#EF4444',
    radius: 16,
    defaultRange: 44,
    defaultMoveSpeed: 96,
    skill1Name: 'Lethal Thrust',
    skill1CooldownSec: 5.0,
    skill1Scaling: 'attackSpeed',
    skill2Name: 'Blade Dance',
    skill2CooldownSec: 10.0,
    skill2Scaling: 'none',
    ultimateName: 'Steel Tempest',
    basicEnergyGain: 8,
    skill1EnergyGain: 12,
    skill2EnergyGain: 14,
  },
  sylva: {
    id: 'sylva',
    name: 'Sylva',
    role: 'dps_ranged',
    accentColor: '#F59E0B',
    radius: 15,
    defaultRange: 215,
    defaultMoveSpeed: 86,
    skill1Name: 'Double Shot',
    skill1CooldownSec: 5.5,
    skill1Scaling: 'attackSpeed',
    skill2Name: 'Rain of Arrows',
    skill2CooldownSec: 11.0,
    skill2Scaling: 'none',
    ultimateName: 'Huntress Barrage',
    basicEnergyGain: 7,
    skill1EnergyGain: 12,
    skill2EnergyGain: 14,
  },
  morgana: {
    id: 'morgana',
    name: 'Morgana',
    role: 'dps_mage',
    accentColor: '#A855F7',
    radius: 15,
    defaultRange: 205,
    defaultMoveSpeed: 78,
    skill1Name: 'Fire Orb',
    skill1CooldownSec: 5.0,
    skill1Scaling: 'castingSpeed',
    skill2Name: 'Elemental Nova',
    skill2CooldownSec: 11.0,
    skill2Scaling: 'castingSpeed',
    ultimateName: 'Arcane Meteor',
    basicEnergyGain: 8,
    skill1EnergyGain: 13,
    skill2EnergyGain: 15,
  },
};

// ============================================================================
// Potions (docs/05 Section 2.4)
// ============================================================================

export interface PotionCombatConfig {
  id: PotionId;
  name: string;
  baseCooldownSec: number;
}

export const POTION_COMBAT_CONFIGS: Record<PotionId, PotionCombatConfig> = {
  healing: {
    id: 'healing',
    name: 'Healing Potion',
    baseCooldownSec: 18,
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion Potion',
    baseCooldownSec: 22,
  },
  fury: {
    id: 'fury',
    name: 'Fury Potion',
    baseCooldownSec: 25,
  },
};

export function getPotionMaxCharges(alchemyLevel: number): number {
  return alchemyLevel >= 8 ? 3 : 2;
}

export function getPotionPotencyMult(alchemyLevel: number): number {
  return 1 + Math.max(0, alchemyLevel - 1) * 0.05;
}

export function getPotionCooldownMult(alchemyLevel: number): number {
  return Math.max(0.7, 1 - Math.max(0, alchemyLevel - 1) * 0.02);
}
