import type { CastleBuildingDef, CastleBuildingId } from '../types/game';

/**
 * Castle Tycoon buildings, unlock milestones, and upgrade cost curves (docs/05).
 */

export const CASTLE_BUILDING_IDS: readonly CastleBuildingId[] = [
  'blacksmith',
  'barracks',
  'vault',
  'alchemy',
];

export const CASTLE_BUILDINGS_BY_ID: Record<
  CastleBuildingId,
  CastleBuildingDef
> = {
  blacksmith: {
    id: 'blacksmith',
    name: 'Blacksmith',
    subtitle: 'Forge Mastery',
    effectSummary:
      '+1.5% rarity upgrade chance on craft & -1% material cost per level (cap -35%).',
    milestones: [
      {
        level: 2,
        label: 'Auto-Salvage (Blue)',
        description: 'Unlocks automatic salvaging of Blue gear drops.',
      },
      {
        level: 4,
        label: 'Refined Forge',
        description: 'Unlocks Refined Forge guaranteeing Epic+ items.',
      },
      {
        level: 6,
        label: 'Smart Salvage Filter',
        description:
          'Unlocks Epic Auto-Salvage and Keep Upgrades GS protection.',
      },
      {
        level: 8,
        label: 'Master Forge',
        description: 'Unlocks Master Forge guaranteeing Legendary+ items.',
      },
      {
        level: 10,
        label: 'Batch Craft x5 & Salvage Yield',
        description: 'Unlocks 5x Batch Craft and +10% Salvage material yield.',
      },
    ],
  },

  barracks: {
    id: 'barracks',
    name: 'Barracks',
    subtitle: 'Global Training',
    effectSummary:
      '+4% Base Stamina, +4% Base Attack/Spell/Healing Power, and +4% Base Armor for all 5 heroes per level.',
    milestones: [
      {
        level: 2,
        label: '+1 Talent Point',
        description: 'Grants +1 Global Talent Point to all 5 heroes.',
      },
      {
        level: 3,
        label: '2 Party Presets',
        description: 'Unlocks saving and swapping between 2 Party Presets.',
      },
      {
        level: 5,
        label: '+1 Talent Point',
        description: 'Grants +1 Global Talent Point to all 5 heroes.',
      },
      {
        level: 7,
        label: '3rd Party Preset',
        description: 'Unlocks a 3rd Party Preset with 1-tap swap.',
      },
      {
        level: 8,
        label: '+1 Talent Point',
        description: 'Grants +1 Global Talent Point to all 5 heroes.',
      },
      {
        level: 12,
        label: '+1 Talent Point',
        description: 'Grants +1 Global Talent Point to all 5 heroes.',
      },
      {
        level: 16,
        label: '+1 Talent Point',
        description: 'Grants +1 Global Talent Point to all 5 heroes.',
      },
    ],
  },

  vault: {
    id: 'vault',
    name: 'Idle Vault',
    subtitle: 'Expedition Logistics',
    effectSummary: '+3% global Idle Clear Speed and +3% Idle Materials per level.',
    milestones: [
      {
        level: 1,
        label: '6h Offline · 60 Bag',
        description: 'Base 6-hour Offline cap and 60 inventory slots.',
      },
      {
        level: 3,
        label: '10h Offline · 90 Bag',
        description: 'Expands Offline cap to 10 hours and Bag to 90 slots.',
      },
      {
        level: 6,
        label: '16h Offline · 120 Bag',
        description: 'Expands Offline cap to 16 hours and Bag to 120 slots.',
      },
      {
        level: 9,
        label: '24h Offline · 160 Bag',
        description: 'Expands Offline cap to 24 hours and Bag to 160 slots.',
      },
      {
        level: 12,
        label: '36h Offline · 200 Bag',
        description: 'Expands Offline cap to 36 hours and Bag to 200 slots.',
      },
      {
        level: 16,
        label: '48h Offline · 240 Bag',
        description: 'Expands Offline cap to 48 hours and Bag to 240 slots.',
      },
      {
        level: 20,
        label: '72h Offline · 300 Bag',
        description: 'Expands Offline cap to 72 hours and Bag to 300 slots.',
      },
    ],
  },

  alchemy: {
    id: 'alchemy',
    name: 'Alchemy Lab',
    subtitle: 'Alchemical Mastery',
    effectSummary:
      '+5% Potion potency and -2% Potion cooldown per level (cap -30%).',
    milestones: [
      {
        level: 1,
        label: 'Healing Potion',
        description: 'Unlocks Healing Potion (2 charges/run, restores 30% HP).',
      },
      {
        level: 2,
        label: 'Auto-Potion',
        description: 'Unlocks configurable Auto-Potion HP threshold.',
      },
      {
        level: 4,
        label: 'Bastion Potion',
        description: 'Unlocks Bastion Potion (25% Max HP Shield + 25% Armor).',
      },
      {
        level: 6,
        label: 'Fury Potion',
        description: 'Unlocks Fury Potion (+25% AS/CS & +20% Power for 8s).',
      },
      {
        level: 8,
        label: '+1 Extra Charge',
        description: 'Increases both potion slots to 3 charges per run.',
      },
    ],
  },
};

export const CASTLE_BUILDING_LIST: readonly CastleBuildingDef[] =
  CASTLE_BUILDING_IDS.map((id) => CASTLE_BUILDINGS_BY_ID[id]);

// Building upgrade cost curve constants (human-scale curve aligned with linear material economy)
export const BUILDING_IRON_BASE = 40;
export const BUILDING_IRON_GROWTH = 1.32;
export const BUILDING_DUST_MID_BASE = 16;
export const BUILDING_DUST_MID_GROWTH = 1.28;
export const BUILDING_DUST_LATE_BASE = 90;
export const BUILDING_DUST_LATE_GROWTH = 1.18;
export const BUILDING_CORES_LATE_BASE = 28;
export const BUILDING_CORES_LATE_GROWTH = 1.18;

// Gentle building upgrade spend multiplier constants (Lv 1 = 1.0x)
export const BUILDING_SPEND_MULT_MID_LINEAR = 0.08;
export const BUILDING_SPEND_MULT_MID_QUAD = 0;
export const BUILDING_SPEND_MULT_LATE_BASE = 1.75;
export const BUILDING_SPEND_MULT_LATE_GROWTH = 1.04;

// Milestone levels >= 10 that require Boss Essence
export const BOSS_ESSENCE_MILESTONE_LEVELS: Record<
  CastleBuildingId,
  readonly number[]
> = {
  blacksmith: [10],
  barracks: [12, 16],
  vault: [12, 16, 20],
  alchemy: [10],
};

export const VAULT_CAPACITY_TIERS: readonly {
  minLevel: number;
  offlineHours: number;
  bagSlots: number;
}[] = [
  { minLevel: 20, offlineHours: 72, bagSlots: 300 },
  { minLevel: 16, offlineHours: 48, bagSlots: 240 },
  { minLevel: 12, offlineHours: 36, bagSlots: 200 },
  { minLevel: 9, offlineHours: 24, bagSlots: 160 },
  { minLevel: 6, offlineHours: 16, bagSlots: 120 },
  { minLevel: 3, offlineHours: 10, bagSlots: 90 },
  { minLevel: 1, offlineHours: 6, bagSlots: 60 },
];
