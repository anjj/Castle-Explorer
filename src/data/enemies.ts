import type {
  EnemyArchetypeDef,
  EnemyKind,
  FloorType,
  WaveDef,
} from '../types/game';

/**
 * Enemy archetypes and canonical wave schedules across the 180s (3:00) spawn window:
 * - Standard Floor: 10 waves (0..165s), strictly 75 enemies (68 Normals + 6 Elites + 1 Boss)
 * - Vanguard Floor (x5): 10 waves (0..165s), strictly 75 enemies (66 Normals + 8 Elites + 1 Boss)
 * - Boss Floor (x10): 12 waves (0..168s), strictly 100 enemies (89 Normals + 10 Elites + 1 Great Boss)
 */

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetypeDef> = {
  normal_melee: {
    kind: 'normal_melee',
    baseName: 'Crypt Footman',
    hpMult: 0.92,
    atkMult: 0.92,
    armorBase: 5,
    attackSpeed: 0.9,
    moveSpeed: 74,
    attackRange: 34,
    radius: 13,
    color: '#94A3B8',
  },
  normal_ranged: {
    kind: 'normal_ranged',
    baseName: 'Cult Acolyte',
    hpMult: 0.74,
    atkMult: 0.84,
    armorBase: 3,
    attackSpeed: 0.78,
    moveSpeed: 64,
    attackRange: 165,
    radius: 12,
    color: '#C084FC',
  },
  elite: {
    kind: 'elite',
    baseName: 'Dread Executioner',
    hpMult: 5.0,
    atkMult: 1.75,
    armorBase: 10,
    attackSpeed: 0.85,
    moveSpeed: 68,
    attackRange: 44,
    radius: 19,
    color: '#F59E0B',
  },
  boss: {
    kind: 'boss',
    baseName: 'Floor Warden',
    hpMult: 36.0,
    atkMult: 3.0,
    armorBase: 15,
    attackSpeed: 0.8,
    moveSpeed: 60,
    attackRange: 54,
    radius: 26,
    color: '#EF4444',
  },
  great_boss: {
    kind: 'great_boss',
    baseName: 'Castle Overlord',
    hpMult: 40.0,
    atkMult: 3.15,
    armorBase: 18,
    attackSpeed: 0.82,
    moveSpeed: 58,
    attackRange: 58,
    radius: 30,
    color: '#EC4899',
  },
};

// Standard Floor: 10 waves (0..165s), 45M + 23R = 68 Normals + 6 Elites + 1 Boss = 75 total
export const STANDARD_FLOOR_WAVES: readonly WaveDef[] = [
  {
    waveNumber: 1,
    timeSec: 0,
    entries: [
      { kind: 'normal_melee', count: 6 },
      { kind: 'normal_ranged', count: 2 },
    ],
  },
  {
    waveNumber: 2,
    timeSec: 18,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
    ],
  },
  {
    waveNumber: 3,
    timeSec: 36,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 4,
    timeSec: 54,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
    ],
  },
  {
    waveNumber: 5,
    timeSec: 72,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 6,
    timeSec: 90,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 7,
    timeSec: 108,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 8,
    timeSec: 126,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 9,
    timeSec: 144,
    entries: [
      { kind: 'normal_melee', count: 3 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 10,
    timeSec: 165,
    entries: [
      { kind: 'normal_melee', count: 3 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'boss', count: 1 },
    ],
  },
];

// Vanguard Floor (multiples of 5, not 10): 10 waves (0..165s), 44M + 22R = 66 Normals + 8 Elites + 1 Boss = 75 total
export const VANGUARD_FLOOR_WAVES: readonly WaveDef[] = [
  {
    waveNumber: 1,
    timeSec: 0,
    entries: [
      { kind: 'normal_melee', count: 6 },
      { kind: 'normal_ranged', count: 2 },
    ],
  },
  {
    waveNumber: 2,
    timeSec: 18,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 3,
    timeSec: 36,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 4,
    timeSec: 54,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 5,
    timeSec: 72,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 6,
    timeSec: 90,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 7,
    timeSec: 108,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 8,
    timeSec: 126,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 9,
    timeSec: 144,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 10,
    timeSec: 165,
    entries: [
      { kind: 'normal_melee', count: 3 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'boss', count: 1 },
    ],
  },
];

// Castle Boss Floor (multiples of 10): 12 waves (0..168s), 56M + 33R = 89 Normals + 10 Elites + 1 Great Boss = 100 total
export const BOSS_FLOOR_WAVES: readonly WaveDef[] = [
  {
    waveNumber: 1,
    timeSec: 0,
    entries: [
      { kind: 'normal_melee', count: 6 },
      { kind: 'normal_ranged', count: 3 },
    ],
  },
  {
    waveNumber: 2,
    timeSec: 15,
    entries: [
      { kind: 'normal_melee', count: 6 },
      { kind: 'normal_ranged', count: 3 },
    ],
  },
  {
    waveNumber: 3,
    timeSec: 30,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 4,
    timeSec: 45,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 5,
    timeSec: 60,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 6,
    timeSec: 75,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 7,
    timeSec: 90,
    entries: [
      { kind: 'normal_melee', count: 5 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 8,
    timeSec: 105,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 9,
    timeSec: 120,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 3 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 10,
    timeSec: 135,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 1 },
    ],
  },
  {
    waveNumber: 11,
    timeSec: 150,
    entries: [
      { kind: 'normal_melee', count: 4 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'elite', count: 2 },
    ],
  },
  {
    waveNumber: 12,
    timeSec: 168,
    entries: [
      { kind: 'normal_melee', count: 3 },
      { kind: 'normal_ranged', count: 2 },
      { kind: 'great_boss', count: 1 },
    ],
  },
];

export const WAVES_BY_FLOOR_TYPE: Record<FloorType, readonly WaveDef[]> = {
  standard: STANDARD_FLOOR_WAVES,
  vanguard: VANGUARD_FLOOR_WAVES,
  boss: BOSS_FLOOR_WAVES,
};

export function getWavesForFloorType(floorType: FloorType): readonly WaveDef[] {
  return WAVES_BY_FLOOR_TYPE[floorType];
}
