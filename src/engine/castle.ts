import {
  ALCHEMY_CD_REDUCTION_CAP,
  ALCHEMY_CD_REDUCTION_PER_LEVEL,
  ALCHEMY_POTENCY_PER_LEVEL,
  BOSS_ESSENCE_MILESTONE_LEVELS,
  BUILDING_CORES_LATE_BASE,
  BUILDING_CORES_LATE_GROWTH,
  BUILDING_DUST_LATE_BASE,
  BUILDING_DUST_LATE_GROWTH,
  BUILDING_DUST_MID_BASE,
  BUILDING_DUST_MID_GROWTH,
  BUILDING_IRON_BASE,
  BUILDING_IRON_GROWTH,
  BUILDING_SPEND_MULT_LATE_BASE,
  BUILDING_SPEND_MULT_LATE_GROWTH,
  BUILDING_SPEND_MULT_MID_LINEAR,
  BUILDING_SPEND_MULT_MID_QUAD,
  POTION_LIST,
  VAULT_CAPACITY_TIERS,
} from '../data';
import type {
  CastleBuildingId,
  CastleState,
  MaterialsMap,
  PotionId,
  SaveDataV1,
} from '../types/game';

export interface CastleUnlockFlags {
  autoSalvageBlue: boolean;
  refinedForge: boolean;
  autoSalvageFilter: boolean;
  masterForge: boolean;
  batchCraft5: boolean;
  salvageBonus10: boolean;
  autoPotion: boolean;
  bastionPotion: boolean;
  furyPotion: boolean;
  extraPotionCharge: boolean;
  maxPresets: number;
  offlineCapHours: number;
  bagCapacity: number;
}

export function getBuildingLevel(
  castle: CastleState,
  buildingId: CastleBuildingId,
): number {
  switch (buildingId) {
    case 'blacksmith':
      return castle.blacksmithLevel;
    case 'barracks':
      return castle.barracksLevel;
    case 'vault':
      return castle.vaultLevel;
    case 'alchemy':
      return castle.alchemyLevel;
  }
}

export function getBuildingUpgradeSpendMultiplier(
  currentLevel: number,
): number {
  const level = Math.max(1, Math.floor(currentLevel));
  if (level <= 1) return 1;
  if (level <= 9) {
    const d = level - 1;
    return Number(
      (
        1 +
        BUILDING_SPEND_MULT_MID_LINEAR * d +
        BUILDING_SPEND_MULT_MID_QUAD * d * d
      ).toFixed(4),
    );
  }
  return Number(
    (
      BUILDING_SPEND_MULT_LATE_BASE *
      Math.pow(BUILDING_SPEND_MULT_LATE_GROWTH, level - 10)
    ).toFixed(4),
  );
}

/**
 * Computes material cost to upgrade a Castle building from `currentLevel` to `currentLevel + 1`.
 * Applies `getBuildingUpgradeSpendMultiplier(level)` to Iron Shards, Arcane Dust, and Star Cores:
 * - Lv 1..4: Iron Shards only (`40 * 1.32^(B-1) * spendMult`)
 * - Lv 5..9: Iron Shards + Arcane Dust (+ Boss Essence on major milestone target levels)
 * - Lv 10+: Arcane Dust + Star Cores + Boss Essence (`2 + floor((B - 10) / 2)`, +2 on milestone target levels)
 */
export function getBuildingUpgradeCost(
  buildingId: CastleBuildingId,
  currentLevel: number,
): MaterialsMap {
  const level = Math.max(1, Math.floor(currentLevel));
  const targetLevel = level + 1;
  const spendMult = getBuildingUpgradeSpendMultiplier(level);

  if (level <= 4) {
    return {
      ironShards: Math.round(
        BUILDING_IRON_BASE *
          Math.pow(BUILDING_IRON_GROWTH, level - 1) *
          spendMult,
      ),
      arcaneDust: 0,
      starCores: 0,
      bossEssence: 0,
    };
  }

  if (level <= 9) {
    const needsBossEssence =
      BOSS_ESSENCE_MILESTONE_LEVELS[buildingId].includes(targetLevel);
    return {
      ironShards: Math.round(
        BUILDING_IRON_BASE *
          Math.pow(BUILDING_IRON_GROWTH, level - 1) *
          spendMult,
      ),
      arcaneDust: Math.round(
        BUILDING_DUST_MID_BASE *
          Math.pow(BUILDING_DUST_MID_GROWTH, level - 5) *
          spendMult,
      ),
      starCores: 0,
      bossEssence: needsBossEssence ? 2 : 0,
    };
  }

  const needsBossEssence =
    BOSS_ESSENCE_MILESTONE_LEVELS[buildingId].includes(targetLevel);
  const baseBossEssence = 2 + Math.floor((level - 10) / 2);
  return {
    ironShards: 0,
    arcaneDust: Math.round(
      BUILDING_DUST_LATE_BASE *
        Math.pow(BUILDING_DUST_LATE_GROWTH, level - 10) *
        spendMult,
    ),
    starCores: Math.round(
      BUILDING_CORES_LATE_BASE *
        Math.pow(BUILDING_CORES_LATE_GROWTH, level - 10) *
        spendMult,
    ),
    bossEssence: baseBossEssence + (needsBossEssence ? 2 : 0),
  };
}

export function hasEnoughMaterials(
  available: MaterialsMap,
  cost: MaterialsMap,
): boolean {
  return (
    available.ironShards >= cost.ironShards &&
    available.arcaneDust >= cost.arcaneDust &&
    available.starCores >= cost.starCores &&
    available.bossEssence >= cost.bossEssence
  );
}

export function canUpgradeBuilding(
  save: SaveDataV1,
  buildingId: CastleBuildingId,
): boolean {
  const currentLevel = getBuildingLevel(save.castle, buildingId);
  const cost = getBuildingUpgradeCost(buildingId, currentLevel);
  return hasEnoughMaterials(save.materials, cost);
}

export function upgradeBuilding(
  save: SaveDataV1,
  buildingId: CastleBuildingId,
):
  | { ok: true; cost: MaterialsMap; newLevel: number; nextSave: SaveDataV1 }
  | { ok: false; error: string } {
  const currentLevel = getBuildingLevel(save.castle, buildingId);
  const cost = getBuildingUpgradeCost(buildingId, currentLevel);

  if (!hasEnoughMaterials(save.materials, cost)) {
    return { ok: false, error: 'Insufficient materials to upgrade building.' };
  }

  const newLevel = currentLevel + 1;
  const nextCastle: CastleState = {
    ...save.castle,
    blacksmithLevel:
      buildingId === 'blacksmith' ? newLevel : save.castle.blacksmithLevel,
    barracksLevel:
      buildingId === 'barracks' ? newLevel : save.castle.barracksLevel,
    vaultLevel: buildingId === 'vault' ? newLevel : save.castle.vaultLevel,
    alchemyLevel:
      buildingId === 'alchemy' ? newLevel : save.castle.alchemyLevel,
  };

  const nextSave: SaveDataV1 = {
    ...save,
    materials: {
      ironShards: save.materials.ironShards - cost.ironShards,
      arcaneDust: save.materials.arcaneDust - cost.arcaneDust,
      starCores: save.materials.starCores - cost.starCores,
      bossEssence: save.materials.bossEssence - cost.bossEssence,
    },
    castle: nextCastle,
  };

  return { ok: true, cost, newLevel, nextSave };
}

export function getOfflineCapHours(vaultLevel: number): number {
  const lv = Math.max(1, Math.floor(vaultLevel));
  for (const tier of VAULT_CAPACITY_TIERS) {
    if (lv >= tier.minLevel) return tier.offlineHours;
  }
  return 6;
}

export function getBagCapacity(vaultLevel: number): number {
  const lv = Math.max(1, Math.floor(vaultLevel));
  for (const tier of VAULT_CAPACITY_TIERS) {
    if (lv >= tier.minLevel) return tier.bagSlots;
  }
  return 60;
}

export function getMaxPresets(barracksLevel: number): number {
  const lv = Math.max(1, Math.floor(barracksLevel));
  if (lv >= 7) return 3;
  if (lv >= 3) return 2;
  return 1;
}

export function getUnlockedPotions(alchemyLevel: number): PotionId[] {
  const lv = Math.max(1, Math.floor(alchemyLevel));
  return POTION_LIST.filter((p) => lv >= p.unlockAlchemyLevel).map((p) => p.id);
}

export function getPotionCharges(alchemyLevel: number): number {
  return Math.max(1, Math.floor(alchemyLevel)) >= 8 ? 3 : 2;
}

export function getPotionPotencyMult(alchemyLevel: number): number {
  return 1 + ALCHEMY_POTENCY_PER_LEVEL * Math.max(0, Math.floor(alchemyLevel) - 1);
}

export function getPotionCooldownMult(alchemyLevel: number): number {
  const reduction = Math.min(
    ALCHEMY_CD_REDUCTION_CAP,
    ALCHEMY_CD_REDUCTION_PER_LEVEL * Math.max(0, Math.floor(alchemyLevel) - 1),
  );
  return Number((1 - reduction).toFixed(4));
}

export function getCastleUnlockFlags(castle: CastleState): CastleUnlockFlags {
  return {
    autoSalvageBlue: castle.blacksmithLevel >= 2,
    refinedForge: castle.blacksmithLevel >= 4,
    autoSalvageFilter: castle.blacksmithLevel >= 6,
    masterForge: castle.blacksmithLevel >= 8,
    batchCraft5: castle.blacksmithLevel >= 10,
    salvageBonus10: castle.blacksmithLevel >= 10,
    autoPotion: castle.alchemyLevel >= 2,
    bastionPotion: castle.alchemyLevel >= 4,
    furyPotion: castle.alchemyLevel >= 6,
    extraPotionCharge: castle.alchemyLevel >= 8,
    maxPresets: getMaxPresets(castle.barracksLevel),
    offlineCapHours: getOfflineCapHours(castle.vaultLevel),
    bagCapacity: getBagCapacity(castle.vaultLevel),
  };
}
