import type { SetDef, SetId } from '../types/game';

/**
 * 5 craftable Gear Sets unlocked via Floor x10 Boss Recipes (docs/04 section 5.3).
 */

export const SET_IDS: readonly SetId[] = [
  'bastions_aegis',
  'sacred_dawn',
  'crimson_fang',
  'arcane_ash',
  'sovereigns_banner',
];

export const GEAR_SETS_BY_ID: Record<SetId, SetDef> = {
  bastions_aegis: {
    id: 'bastions_aegis',
    name: "Bastion's Aegis",
    materialName: 'Bastion Seal',
    bossFloor: 10,
    idealRole: 'Tank / Off-Tank',
    bonus2Description: '+20% Armor and +15% Stamina.',
    bonus3Description:
      'Every 8s in combat, gain a 15% Max HP Shield and emit an AoE Taunt pulse.',
    bonus2Modifiers: [
      { stat: 'armor', mode: 'pct', value: 0.2 },
      { stat: 'stamina', mode: 'pct', value: 0.15 },
    ],
    bonus3EffectId: 'set_bastions_aegis_3',
  },

  sacred_dawn: {
    id: 'sacred_dawn',
    name: 'Sacred Dawn',
    materialName: 'Dawn Relic',
    bossFloor: 20,
    idealRole: 'Healer / Support',
    bonus2Description: '+18% Casting Speed and +15% Plus Healing.',
    bonus3Description:
      'Heals grant a Shield equal to 20% of the amount healed and +10% Attack Speed for 4s.',
    bonus2Modifiers: [
      { stat: 'castingSpeed', mode: 'pct', value: 0.18 },
      { stat: 'plusHealing', mode: 'pct', value: 0.15 },
    ],
    bonus3EffectId: 'set_sacred_dawn_3',
  },

  crimson_fang: {
    id: 'crimson_fang',
    name: 'Crimson Fang',
    materialName: 'Crimson Trophy',
    bossFloor: 30,
    idealRole: 'Melee / Ranged DPS',
    bonus2Description: '+20% Attack Speed and +15% Attack Damage.',
    bonus3Description:
      'Every 5th attack deals 180% damage and heals the wearer for 6% of damage dealt.',
    bonus2Modifiers: [
      { stat: 'attackSpeed', mode: 'pct', value: 0.2 },
      { stat: 'attackDamage', mode: 'pct', value: 0.15 },
    ],
    bonus3EffectId: 'set_crimson_fang_3',
  },

  arcane_ash: {
    id: 'arcane_ash',
    name: 'Arcane Ash',
    materialName: 'Ash Ember',
    bossFloor: 40,
    idealRole: 'Mage / AoE DPS',
    bonus2Description: '+20% Casting Speed and +18% Spell Damage.',
    bonus3Description:
      'Skills apply Burn (35% Spell DMG over 3s); burning enemies explode in AoE on death.',
    bonus2Modifiers: [
      { stat: 'castingSpeed', mode: 'pct', value: 0.2 },
      { stat: 'spellDamage', mode: 'pct', value: 0.18 },
    ],
    bonus3EffectId: 'set_arcane_ash_3',
  },

  sovereigns_banner: {
    id: 'sovereigns_banner',
    name: "Sovereign's Banner",
    materialName: 'Sovereign Crest',
    bossFloor: 50,
    idealRole: 'Flex Support / Party Aura',
    bonus2Description: '+15% Stamina and +15% Attack & Casting Speed.',
    bonus3Description:
      'Party Aura: All allies gain +12% Attack, Spell & Healing Power and +10% Armor (does not stack).',
    bonus2Modifiers: [
      { stat: 'stamina', mode: 'pct', value: 0.15 },
      { stat: 'attackSpeed', mode: 'pct', value: 0.15 },
      { stat: 'castingSpeed', mode: 'pct', value: 0.15 },
    ],
    bonus3EffectId: 'set_sovereigns_banner_3',
  },
};

export const GEAR_SET_LIST: readonly SetDef[] = SET_IDS.map(
  (id) => GEAR_SETS_BY_ID[id],
);

export function getSetByBossFloor(floor: number): SetDef | null {
  return GEAR_SET_LIST.find((s) => s.bossFloor === floor) ?? null;
}
