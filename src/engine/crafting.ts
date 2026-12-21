import {
  BLACKSMITH_COST_DISCOUNT_CAP,
  BLACKSMITH_COST_DISCOUNT_PER_LEVEL,
  BLACKSMITH_RARITY_SHIFT_PER_LEVEL,
  FORGE_COST_SPEND_MULT_PER_EVO,
  FORGE_COST_SPEND_MULT_PER_LEVEL,
  GEAR_SETS_BY_ID,
  getBaseMats,
  getEffectiveFloor,
  normalizeEvolution,
} from '../data';
import type {
  ForgeTier,
  GearItem,
  GearSlot,
  ItemArchetype,
  MaterialsMap,
  Rarity,
  RarityWeights,
  SaveDataV1,
  SetId,
  SetMaterialsMap,
} from '../types/game';
import { getBagCapacity, hasEnoughMaterials } from './castle';
import {
  type RngFn,
  SET_ALLOWED_ARCHETYPES,
  generateGearItem,
  getUnequippedItemCount,
  pickRarityFromWeights,
  shiftRarityWeightsUp,
} from './items';

const BASE_FORGE_WEIGHTS: Record<ForgeTier, RarityWeights> = {
  standard: { blue: 0.72, epic: 0.23, legendary: 0.05, mystic: 0.0 },
  refined: { blue: 0.0, epic: 0.68, legendary: 0.26, mystic: 0.06 },
  master: { blue: 0.0, epic: 0.0, legendary: 0.78, mystic: 0.22 },
};

const MIN_RARITY_BY_TIER: Record<ForgeTier, Rarity> = {
  standard: 'blue',
  refined: 'epic',
  master: 'legendary',
};

export const SET_CRAFT_BOSS_MATERIAL_COST = 3;
export const ACTIVE_BOSS_SET_MATERIAL_DROP = 3;
export const IDLE_BOSS_SET_MATERIAL_DROP = 1;

export function zeroSetMaterials(): SetMaterialsMap {
  return {
    bastions_aegis: 0,
    sacred_dawn: 0,
    crimson_fang: 0,
    arcane_ash: 0,
    sovereigns_banner: 0,
  };
}

export function addSetMaterials(
  a: SetMaterialsMap,
  b: SetMaterialsMap,
): SetMaterialsMap {
  return {
    bastions_aegis: (a.bastions_aegis ?? 0) + (b.bastions_aegis ?? 0),
    sacred_dawn: (a.sacred_dawn ?? 0) + (b.sacred_dawn ?? 0),
    crimson_fang: (a.crimson_fang ?? 0) + (b.crimson_fang ?? 0),
    arcane_ash: (a.arcane_ash ?? 0) + (b.arcane_ash ?? 0),
    sovereigns_banner: (a.sovereigns_banner ?? 0) + (b.sovereigns_banner ?? 0),
  };
}

export function subtractSetMaterial(
  available: SetMaterialsMap,
  setId: SetId,
  amount: number,
): SetMaterialsMap {
  return {
    bastions_aegis: available.bastions_aegis ?? 0,
    sacred_dawn: available.sacred_dawn ?? 0,
    crimson_fang: available.crimson_fang ?? 0,
    arcane_ash: available.arcane_ash ?? 0,
    sovereigns_banner: available.sovereigns_banner ?? 0,
    [setId]: Math.max(0, (available[setId] ?? 0) - Math.max(0, amount)),
  };
}

export function addMaterials(a: MaterialsMap, b: MaterialsMap): MaterialsMap {
  return {
    ironShards: a.ironShards + b.ironShards,
    arcaneDust: a.arcaneDust + b.arcaneDust,
    starCores: a.starCores + b.starCores,
    bossEssence: a.bossEssence + b.bossEssence,
  };
}

export function subtractMaterials(
  available: MaterialsMap,
  cost: MaterialsMap,
): MaterialsMap {
  return {
    ironShards: Math.max(0, available.ironShards - cost.ironShards),
    arcaneDust: Math.max(0, available.arcaneDust - cost.arcaneDust),
    starCores: Math.max(0, available.starCores - cost.starCores),
    bossEssence: Math.max(0, available.bossEssence - cost.bossEssence),
  };
}

export function canAffordMaterials(
  available: MaterialsMap,
  cost: MaterialsMap,
): boolean {
  return hasEnoughMaterials(available, cost);
}

export function getForgeCostDiscountMult(blacksmithLevel: number): number {
  const discount = Math.min(
    BLACKSMITH_COST_DISCOUNT_CAP,
    BLACKSMITH_COST_DISCOUNT_PER_LEVEL * Math.max(0, Math.floor(blacksmithLevel) - 1),
  );
  return Number((1 - discount).toFixed(4));
}

export function isForgeTierUnlocked(
  tier: ForgeTier,
  blacksmithLevel: number,
): boolean {
  const lv = Math.max(1, Math.floor(blacksmithLevel));
  if (tier === 'standard') return true;
  if (tier === 'refined') return lv >= 4;
  return lv >= 8;
}

export function getForgeRarityWeights(
  tier: ForgeTier,
  blacksmithLevel = 1,
): RarityWeights {
  const shift =
    Math.max(0, Math.floor(blacksmithLevel) - 1) *
    BLACKSMITH_RARITY_SHIFT_PER_LEVEL;
  return shiftRarityWeightsUp(
    BASE_FORGE_WEIGHTS[tier],
    shift,
    MIN_RARITY_BY_TIER[tier],
  );
}

export function getSetCraftRarityWeights(blacksmithLevel = 1): RarityWeights {
  return getForgeRarityWeights('master', blacksmithLevel);
}

export function getForgeCostSpendMultiplier(
  iLvl: number,
  evolution = 0,
): number {
  const safeLevel = Math.max(1, Math.round(iLvl));
  const evo = normalizeEvolution(evolution);
  const effectiveDelta = Math.max(0, getEffectiveFloor(safeLevel, evo) - 1);
  const floorMult = 1 + FORGE_COST_SPEND_MULT_PER_LEVEL * effectiveDelta;
  const evoMult = 1 + FORGE_COST_SPEND_MULT_PER_EVO * evo;
  return Number((floorMult * evoMult).toFixed(4));
}

export function getForgeCost(
  tier: ForgeTier,
  iLvl: number,
  blacksmithLevel = 1,
  evolution = 0,
): MaterialsMap {
  const safeLevel = Math.max(1, Math.round(iLvl));
  const evo = normalizeEvolution(evolution);
  const baseMats = getBaseMats(safeLevel, evo);
  const spendMult = getForgeCostSpendMultiplier(safeLevel, evo);
  const discount = getForgeCostDiscountMult(blacksmithLevel);

  switch (tier) {
    case 'standard':
      return {
        ironShards: Math.max(10, Math.round(2.0 * baseMats * spendMult * discount)),
        arcaneDust: 0,
        starCores: 0,
        bossEssence: 0,
      };
    case 'refined':
      return {
        ironShards: Math.max(10, Math.round(2.0 * baseMats * spendMult * discount)),
        arcaneDust: Math.max(4, Math.round(0.8 * baseMats * spendMult * discount)),
        starCores: 0,
        bossEssence: 0,
      };
    case 'master':
      return {
        ironShards: 0,
        arcaneDust: Math.max(6, Math.round(1.3 * baseMats * spendMult * discount)),
        starCores: Math.max(3, Math.round(0.45 * baseMats * spendMult * discount)),
        bossEssence: 0,
      };
  }
}

export function getSetCraftCost(
  iLvl: number,
  blacksmithLevel = 1,
  evolution = 0,
): MaterialsMap {
  return getForgeCost('master', iLvl, blacksmithLevel, evolution);
}

export type CraftResult =
  | {
      ok: true;
      item: GearItem;
      cost: MaterialsMap;
      setMaterialCost?: { setId: SetId; amount: number };
      nextSave: SaveDataV1;
    }
  | { ok: false; error: string };

/**
 * Crafts a slot-targeted item at current progression iLvl (`max(1, highestClearedFloor)`).
 * When `setId` is provided, requires Master (Legendary+) tier and delegates to Set crafting.
 */
export function craftStandardItem(
  save: SaveDataV1,
  slot: GearSlot,
  tier: ForgeTier,
  rng: RngFn = Math.random,
  archetype?: ItemArchetype,
  setId?: SetId | null,
): CraftResult {
  if (setId) {
    if (tier !== 'master') {
      return {
        ok: false,
        error: 'Gear Sets can only be crafted on the Master (Legendary+) tier.',
      };
    }
    return craftSetItem(save, setId, slot, rng, archetype);
  }

  if (!isForgeTierUnlocked(tier, save.castle.blacksmithLevel)) {
    const reqLv = tier === 'refined' ? 4 : 8;
    return {
      ok: false,
      error: `Requires Blacksmith Lv. ${reqLv} to unlock ${tier} forging.`,
    };
  }

  const bagCapacity = getBagCapacity(save.castle.vaultLevel);
  if (getUnequippedItemCount(save) >= bagCapacity) {
    return {
      ok: false,
      error: 'Inventory is full. Salvage items or upgrade the Idle Vault.',
    };
  }

  const evolution = normalizeEvolution(save.progression.evolution);
  const craftILvl = Math.max(1, save.progression.highestClearedFloor);
  const cost = getForgeCost(
    tier,
    craftILvl,
    save.castle.blacksmithLevel,
    evolution,
  );
  if (!canAffordMaterials(save.materials, cost)) {
    return { ok: false, error: 'Insufficient materials to craft item.' };
  }

  const weights = getForgeRarityWeights(tier, save.castle.blacksmithLevel);
  const rarity = pickRarityFromWeights(weights, rng);
  const item = generateGearItem({
    iLvl: craftILvl,
    evolution,
    slot,
    rarity,
    archetype,
    blacksmithLevel: save.castle.blacksmithLevel,
    rng,
  });

  const nextSave: SaveDataV1 = {
    ...save,
    materials: subtractMaterials(save.materials, cost),
    inventory: [...save.inventory, item],
  };

  return { ok: true, item, cost, nextSave };
}

/**
 * Crafts a Gear Set piece from an unlocked recipe at current progression iLvl (`max(1, highestClearedFloor)`).
 * Requires Master (Legendary+) forge tier (Blacksmith Lv. 8), guarantees Legendary+ rarity,
 * and consumes Master crafting materials plus Boss-specific Set Materials.
 */
export function craftSetItem(
  save: SaveDataV1,
  setId: SetId,
  slot: GearSlot,
  rng: RngFn = Math.random,
  archetype?: ItemArchetype,
): CraftResult {
  if (!isForgeTierUnlocked('master', save.castle.blacksmithLevel)) {
    return {
      ok: false,
      error: 'Requires Blacksmith Lv. 8 to unlock Master (Legendary+) Set crafting.',
    };
  }

  if (!save.progression.unlockedSetRecipes.includes(setId)) {
    return {
      ok: false,
      error: 'Set recipe is locked. Defeat its Floor x10 Great Boss to unlock it.',
    };
  }

  const bagCapacity = getBagCapacity(save.castle.vaultLevel);
  if (getUnequippedItemCount(save) >= bagCapacity) {
    return {
      ok: false,
      error: 'Inventory is full. Salvage items or upgrade the Idle Vault.',
    };
  }

  const evolution = normalizeEvolution(save.progression.evolution);
  const craftILvl = Math.max(1, save.progression.highestClearedFloor);
  const cost = getForgeCost(
    'master',
    craftILvl,
    save.castle.blacksmithLevel,
    evolution,
  );
  if (!canAffordMaterials(save.materials, cost)) {
    return {
      ok: false,
      error: 'Insufficient Master materials to craft Set item.',
    };
  }

  const availableSetMat = save.setMaterials?.[setId] ?? 0;
  if (availableSetMat < SET_CRAFT_BOSS_MATERIAL_COST) {
    const setDef = GEAR_SETS_BY_ID[setId];
    return {
      ok: false,
      error: `Requires ${SET_CRAFT_BOSS_MATERIAL_COST} ${setDef.materialName} (drops on Floor ${setDef.bossFloor} after recipe unlock).`,
    };
  }

  const weights = getForgeRarityWeights('master', save.castle.blacksmithLevel);
  const rarity = pickRarityFromWeights(weights, rng);
  const allowed = SET_ALLOWED_ARCHETYPES[setId];
  const resolvedArchetype =
    archetype && allowed.includes(archetype) ? archetype : undefined;
  const item = generateGearItem({
    iLvl: craftILvl,
    evolution,
    slot,
    rarity,
    setId,
    archetype: resolvedArchetype,
    blacksmithLevel: save.castle.blacksmithLevel,
    rng,
  });

  const nextSave: SaveDataV1 = {
    ...save,
    materials: subtractMaterials(save.materials, cost),
    setMaterials: subtractSetMaterial(
      save.setMaterials,
      setId,
      SET_CRAFT_BOSS_MATERIAL_COST,
    ),
    inventory: [...save.inventory, item],
  };

  return {
    ok: true,
    item,
    cost,
    setMaterialCost: { setId, amount: SET_CRAFT_BOSS_MATERIAL_COST },
    nextSave,
  };
}
