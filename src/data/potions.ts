import type { PotionDef, PotionId } from '../types/game';

/**
 * Tactical Potions for Active Combat (docs/05 section 2.4).
 */

export const POTION_IDS: readonly PotionId[] = ['healing', 'bastion', 'fury'];

export const POTIONS_BY_ID: Record<PotionId, PotionDef> = {
  healing: {
    id: 'healing',
    name: 'Healing Potion',
    description: 'Restores 30% Max HP to all living party members.',
    baseCooldownSec: 18,
    unlockAlchemyLevel: 1,
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion Potion',
    description:
      'Grants a 25% Max HP Shield and +25% Armor to the entire party for 6s.',
    baseCooldownSec: 22,
    unlockAlchemyLevel: 4,
  },
  fury: {
    id: 'fury',
    name: 'Fury Potion',
    description:
      'Grants +25% Attack/Casting Speed and +20% Attack, Spell & Healing Power to the entire party for 8s.',
    baseCooldownSec: 25,
    unlockAlchemyLevel: 6,
  },
};

export const POTION_LIST: readonly PotionDef[] = POTION_IDS.map(
  (id) => POTIONS_BY_ID[id],
);
