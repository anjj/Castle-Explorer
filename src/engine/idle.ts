import {
  ACTIVE_MATS_MULT,
  ACTIVE_RECIPE_DROP_CHANCE,
  ACTIVE_RECIPE_PITY_STEP,
  EVOLUTION_MAX_FLOOR,
  FIRST_CLEAR_MATS_BONUS_MULT,
  FLOOR_TYPE_MATS_MULT,
  GEAR_REQ_BASE,
  IDLE_BASE_CLEAR_SEC,
  IDLE_ITEM_DROP_CHANCE,
  IDLE_RECIPE_DROP_CHANCE,
  IDLE_RECIPE_PITY_STEP,
  IDLE_SPEED_EXPONENT,
  IDLE_SPEED_MAX,
  IDLE_SPEED_MIN,
  RECIPE_PITY_THRESHOLD,
  TALENT_FLOOR_MILESTONES,
  VAULT_IDLE_MATS_PER_LEVEL,
  VAULT_IDLE_SPEED_PER_LEVEL,
  WING_NAMES,
  getBaseMats,
  getCombatStatScale,
  getEffectiveFloor,
  getEvolutionGearReqMult,
  getSetByBossFloor,
  normalizeEvolution,
} from '../data';
import type {
  CombatRewards,
  FloorType,
  GearItem,
  IdleLootBuffer,
  IdleMetrics,
  MaterialsMap,
  OfflineSummary,
  SaveDataV1,
  SetId,
  SetMaterialsMap,
} from '../types/game';
import { getBagCapacity, getOfflineCapHours } from './castle';
import {
  ACTIVE_BOSS_SET_MATERIAL_DROP,
  IDLE_BOSS_SET_MATERIAL_DROP,
  addMaterials,
  addSetMaterials,
  zeroSetMaterials,
} from './crafting';
import {
  type RngFn,
  generateGearItem,
  getUnequippedItemCount,
  salvageItem,
  shouldAutoSalvage,
} from './items';
import { computePartyGearScore } from './stats';

function zeroMaterials(): MaterialsMap {
  return {
    ironShards: 0,
    arcaneDust: 0,
    starCores: 0,
    bossEssence: 0,
  };
}

function toRoman(num: number): string {
  const table: readonly [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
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
  let n = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function getFloorType(floor: number): FloorType {
  const safe = Math.max(1, Math.floor(floor));
  if (safe % 10 === 0) return 'boss';
  if (safe % 5 === 0) return 'vanguard';
  return 'standard';
}

export function getWingName(floor: number): string {
  const safe = Math.max(1, Math.floor(floor));
  const wingIndex = Math.floor((safe - 1) / 10);
  const baseName = WING_NAMES[wingIndex % WING_NAMES.length];
  const cycle = Math.floor(wingIndex / WING_NAMES.length) + 1;
  return cycle === 1 ? baseName : `${baseName} ${toRoman(cycle)}`;
}

export function getGearReq(floor: number, evolution = 0): number {
  return Math.round(
    GEAR_REQ_BASE *
      getCombatStatScale(floor, evolution) *
      getEvolutionGearReqMult(evolution),
  );
}

export { getBaseMats };

export function getFloorClearMaterials(
  floor: number,
  mode: 'idle' | 'active',
  vaultLevel = 1,
  evolution = 0,
): MaterialsMap {
  const safe = Math.max(1, Math.floor(floor));
  const evo = normalizeEvolution(evolution);
  const effectiveFloor = getEffectiveFloor(safe, evo);
  const floorType = getFloorType(safe);
  const base = getBaseMats(safe, evo);
  const typeMult = FLOOR_TYPE_MATS_MULT[floorType];
  const modeMult =
    mode === 'active'
      ? ACTIVE_MATS_MULT
      : 1 + VAULT_IDLE_MATS_PER_LEVEL * Math.max(0, Math.floor(vaultLevel) - 1);

  return {
    ironShards: Math.max(1, Math.round(base * typeMult * modeMult)),
    arcaneDust:
      effectiveFloor >= 10
        ? Math.max(1, Math.round(base * 0.35 * typeMult * modeMult))
        : 0,
    starCores:
      effectiveFloor >= 20
        ? Math.max(1, Math.round(base * 0.12 * typeMult * modeMult))
        : 0,
    bossEssence:
      floorType === 'boss'
        ? mode === 'active'
          ? 3
          : 1
        : floorType === 'vanguard' && mode === 'active'
          ? 1
          : 0,
  };
}

/**
 * Computes Idle Clear Speed and hourly yield estimates for a single floor.
 * SpeedFactor = clamp(R^1.20, 0.4, 6.0) * (1 + 0.03 * (vaultLevel - 1))
 * ClearTime = 180 / SpeedFactor
 */
export function computeIdleMetrics(
  partyGS: number,
  floor: number,
  vaultLevel = 1,
  evolution = 0,
): IdleMetrics {
  const safeFloor = Math.max(1, Math.floor(floor));
  const evo = normalizeEvolution(evolution);
  const gearReq = getGearReq(safeFloor, evo);
  const powerRatio = Math.max(0, partyGS) / gearReq;
  const clampedBase = Math.max(
    IDLE_SPEED_MIN,
    Math.min(
      IDLE_SPEED_MAX,
      Math.pow(Math.max(0.01, powerRatio), IDLE_SPEED_EXPONENT),
    ),
  );
  const vaultSpeedMult =
    1 + VAULT_IDLE_SPEED_PER_LEVEL * Math.max(0, Math.floor(vaultLevel) - 1);
  const speedFactor = clampedBase * vaultSpeedMult;
  const clearTimeSec = IDLE_BASE_CLEAR_SEC / speedFactor;
  const clearsPerHour = 3600 / clearTimeSec;

  const matsPerClear = getFloorClearMaterials(safeFloor, 'idle', vaultLevel, evo);
  const totalMatsPerClear =
    matsPerClear.ironShards +
    matsPerClear.arcaneDust +
    matsPerClear.starCores +
    matsPerClear.bossEssence;

  const matsPerHour = clearsPerHour * totalMatsPerClear;
  const itemsPerHour = clearsPerHour * IDLE_ITEM_DROP_CHANCE;

  return {
    floor: safeFloor,
    evolution: evo,
    gearReq,
    powerRatio,
    speedFactor,
    clearTimeSec,
    clearsPerHour,
    matsPerHour,
    itemsPerHour,
    isSweetSpot: false,
  };
}

/**
 * Computes IdleMetrics for every unlocked floor (1..highestClearedFloor)
 * and tags the highest Mats/h floor with `isSweetSpot: true`.
 */
export function computeAllIdleMetrics(
  partyGS: number,
  highestClearedFloor: number,
  vaultLevel = 1,
  evolution = 0,
): IdleMetrics[] {
  const maxFloor = Math.max(0, Math.floor(highestClearedFloor));
  if (maxFloor === 0) return [];

  const list: IdleMetrics[] = [];
  let bestIdx = 0;
  let bestMatsPerHour = -1;

  for (let floor = 1; floor <= maxFloor; floor += 1) {
    const metrics = computeIdleMetrics(partyGS, floor, vaultLevel, evolution);
    list.push(metrics);
    // Strict >= tie-break prefers higher floor (better iLvl & rarity)
    if (metrics.matsPerHour >= bestMatsPerHour) {
      bestMatsPerHour = metrics.matsPerHour;
      bestIdx = list.length - 1;
    }
  }

  list[bestIdx] = { ...list[bestIdx], isSweetSpot: true };
  return list;
}

export interface RecipeRollOutcome {
  unlocked: SetId | null;
  pityAfter: number;
  setId: SetId | null;
}

/**
 * Resolves Boss x10 Set Recipe drop + Pity protection.
 * Active: 25% drop chance, +25 pity on miss -> guaranteed within 4 clears max.
 * Idle: 8% drop chance, +8 pity on miss -> guaranteed within 13 clears max.
 */
export function resolveBossRecipeRoll(
  floor: number,
  mode: 'active' | 'idle',
  unlockedSetRecipes: readonly SetId[],
  recipePity: Record<string, number>,
  rng: RngFn = Math.random,
): RecipeRollOutcome {
  const setDef = getSetByBossFloor(floor);
  if (!setDef) {
    return { unlocked: null, pityAfter: 0, setId: null };
  }
  if (unlockedSetRecipes.includes(setDef.id)) {
    return { unlocked: null, pityAfter: 100, setId: setDef.id };
  }

  const baseChance =
    mode === 'active' ? ACTIVE_RECIPE_DROP_CHANCE : IDLE_RECIPE_DROP_CHANCE;
  const pityStep =
    mode === 'active' ? ACTIVE_RECIPE_PITY_STEP : IDLE_RECIPE_PITY_STEP;
  const currentPity = Math.max(0, recipePity[setDef.id] ?? 0);

  // Guaranteed if pity reaches 100% on this clear (max 4 active / 13 idle clears)
  if (currentPity + pityStep >= RECIPE_PITY_THRESHOLD || rng() < baseChance) {
    return { unlocked: setDef.id, pityAfter: 100, setId: setDef.id };
  }

  return {
    unlocked: null,
    pityAfter: Math.min(RECIPE_PITY_THRESHOLD, currentPity + pityStep),
    setId: setDef.id,
  };
}

function trimItemsToCapacity(
  incomingItems: GearItem[],
  availableSlots: number,
  blacksmithLevel: number,
): {
  kept: GearItem[];
  overflowCount: number;
  overflowMaterials: MaterialsMap;
} {
  const slots = Math.max(0, Math.floor(availableSlots));
  if (incomingItems.length <= slots) {
    return {
      kept: incomingItems,
      overflowCount: 0,
      overflowMaterials: zeroMaterials(),
    };
  }

  // Keep highest-priority items (Mystic/Set/highest GS first) and salvage overflow
  const sorted = [...incomingItems].sort((a, b) => {
    const aPriority = (a.rarity === 'mystic' ? 2 : 0) + (a.setId ? 1 : 0);
    const bPriority = (b.rarity === 'mystic' ? 2 : 0) + (b.setId ? 1 : 0);
    if (bPriority !== aPriority) return bPriority - aPriority;
    return b.gearScore - a.gearScore;
  });

  const kept = sorted.slice(0, slots);
  const overflow = sorted.slice(slots);
  let overflowMaterials = zeroMaterials();
  for (const item of overflow) {
    overflowMaterials = addMaterials(
      overflowMaterials,
      salvageItem(item, blacksmithLevel),
    );
  }

  return {
    kept,
    overflowCount: overflow.length,
    overflowMaterials,
  };
}

export interface IdleSimulationResult {
  clears: number;
  materials: MaterialsMap;
  setMaterials: SetMaterialsMap;
  itemsKept: GearItem[];
  autoSalvagedCount: number;
  autoSalvagedMaterials: MaterialsMap;
  unlockedRecipes: SetId[];
  nextSave: SaveDataV1;
}

/**
 * Simulates `clearCount` Idle clears on `save.progression.activeIdleFloor`,
 * accumulating rewards into `pendingIdleLoot` and updating Boss x10 Recipe Pity.
 */
export function simulateIdleClears(
  save: SaveDataV1,
  clearCount: number,
  rng: RngFn = Math.random,
): IdleSimulationResult {
  const clears = Math.max(0, Math.floor(clearCount));
  const floor = save.progression.activeIdleFloor;

  if (clears === 0 || floor < 1) {
    return {
      clears: 0,
      materials: zeroMaterials(),
      setMaterials: zeroSetMaterials(),
      itemsKept: [],
      autoSalvagedCount: 0,
      autoSalvagedMaterials: zeroMaterials(),
      unlockedRecipes: [],
      nextSave: save,
    };
  }

  const evolution = normalizeEvolution(save.progression.evolution);
  const floorType = getFloorType(floor);
  let materials = zeroMaterials();
  const setMaterials = zeroSetMaterials();
  const itemsKept: GearItem[] = [];
  let autoSalvagedCount = 0;
  let autoSalvagedMaterials = zeroMaterials();
  const unlockedRecipes: SetId[] = [];

  const nextUnlocked = [...save.progression.unlockedSetRecipes];
  const nextPity: Record<string, number> = { ...save.progression.recipePity };

  const perClearMats = getFloorClearMaterials(
    floor,
    'idle',
    save.castle.vaultLevel,
    evolution,
  );

  for (let i = 0; i < clears; i += 1) {
    materials = addMaterials(materials, perClearMats);

    if (rng() < IDLE_ITEM_DROP_CHANCE) {
      const drop = generateGearItem({
        iLvl: floor,
        evolution,
        floor,
        floorType,
        isActiveDrop: false,
        blacksmithLevel: save.castle.blacksmithLevel,
        rng,
      });

      if (shouldAutoSalvage(drop, save)) {
        autoSalvagedCount += 1;
        autoSalvagedMaterials = addMaterials(
          autoSalvagedMaterials,
          salvageItem(drop, save.castle.blacksmithLevel),
        );
      } else {
        itemsKept.push(drop);
      }
    }

    if (floorType === 'boss') {
      const bossSet = getSetByBossFloor(floor);
      const alreadyHadRecipe = bossSet
        ? nextUnlocked.includes(bossSet.id)
        : false;
      if (bossSet && alreadyHadRecipe) {
        setMaterials[bossSet.id] += IDLE_BOSS_SET_MATERIAL_DROP;
      }

      const recipeRoll = resolveBossRecipeRoll(
        floor,
        'idle',
        nextUnlocked,
        nextPity,
        rng,
      );
      if (recipeRoll.setId) {
        nextPity[recipeRoll.setId] = recipeRoll.pityAfter;
      }
      if (recipeRoll.unlocked) {
        nextUnlocked.push(recipeRoll.unlocked);
        unlockedRecipes.push(recipeRoll.unlocked);
      }
    }
  }

  const prevBuffer = save.pendingIdleLoot;
  const bagCap = getBagCapacity(save.castle.vaultLevel);
  const freeBagSlots = Math.max(0, bagCap - getUnequippedItemCount(save));
  const combinedItems = [...prevBuffer.items, ...itemsKept];
  const trimmed = trimItemsToCapacity(
    combinedItems,
    freeBagSlots,
    save.castle.blacksmithLevel,
  );

  const nextBuffer: IdleLootBuffer = {
    clears: prevBuffer.clears + clears,
    materials: addMaterials(prevBuffer.materials, materials),
    setMaterials: addSetMaterials(prevBuffer.setMaterials, setMaterials),
    items: trimmed.kept,
    autoSalvagedCount:
      prevBuffer.autoSalvagedCount + autoSalvagedCount + trimmed.overflowCount,
    autoSalvagedMaterials: addMaterials(
      addMaterials(prevBuffer.autoSalvagedMaterials, autoSalvagedMaterials),
      trimmed.overflowMaterials,
    ),
    unlockedRecipes: Array.from(
      new Set([...prevBuffer.unlockedRecipes, ...unlockedRecipes]),
    ),
  };

  const nextSave: SaveDataV1 = {
    ...save,
    progression: {
      ...save.progression,
      unlockedSetRecipes: nextUnlocked,
      recipePity: nextPity,
    },
    pendingIdleLoot: nextBuffer,
  };

  return {
    clears,
    materials,
    setMaterials,
    itemsKept,
    autoSalvagedCount,
    autoSalvagedMaterials,
    unlockedRecipes,
    nextSave,
  };
}

/**
 * Calculates offline catch-up progress capped by Idle Vault OfflineCap (6h..72h).
 * Returns null if no Idle floor is active or zero clears completed while away.
 */
export function computeOfflineProgress(
  save: SaveDataV1,
  nowMs: number,
  rng: RngFn = Math.random,
): { summary: OfflineSummary; nextSave: SaveDataV1 } | null {
  const floor = save.progression.activeIdleFloor;
  if (floor < 1 || nowMs <= save.savedAt) {
    return null;
  }

  const elapsedSec = Math.max(0, (nowMs - save.savedAt) / 1000);
  const offlineCapSec = getOfflineCapHours(save.castle.vaultLevel) * 3600;
  const effectiveSec = Math.min(elapsedSec, offlineCapSec);

  const evolution = normalizeEvolution(save.progression.evolution);
  const partyGS = computePartyGearScore(save);
  const metrics = computeIdleMetrics(
    partyGS,
    floor,
    save.castle.vaultLevel,
    evolution,
  );
  const totalAvailableSec = save.progression.idleAccumulatorSec + effectiveSec;
  const clears = Math.floor(totalAvailableSec / metrics.clearTimeSec);
  const remainingAccumulator = totalAvailableSec - clears * metrics.clearTimeSec;

  if (clears <= 0) {
    return null;
  }

  const bagCap = getBagCapacity(save.castle.vaultLevel);
  const freeBagSlots = Math.max(
    0,
    bagCap - getUnequippedItemCount(save) - save.pendingIdleLoot.items.length,
  );

  // Run clear simulation with a fresh view of pending items so we can report exact overflow for this offline session
  const sim = simulateIdleClears(
    {
      ...save,
      pendingIdleLoot: {
        clears: 0,
        materials: zeroMaterials(),
        setMaterials: zeroSetMaterials(),
        items: [],
        autoSalvagedCount: 0,
        autoSalvagedMaterials: zeroMaterials(),
        unlockedRecipes: [],
      },
    },
    clears,
    rng,
  );

  const trimmed = trimItemsToCapacity(
    sim.itemsKept,
    freeBagSlots,
    save.castle.blacksmithLevel,
  );

  const totalAutoSalvageMats = addMaterials(
    sim.autoSalvagedMaterials,
    trimmed.overflowMaterials,
  );

  const summary: OfflineSummary = {
    elapsedSec,
    effectiveSec,
    offlineCapSec,
    floor,
    evolution,
    clears,
    materials: sim.materials,
    setMaterials: sim.setMaterials,
    itemsKept: trimmed.kept,
    autoSalvagedCount: sim.autoSalvagedCount,
    autoSalvagedMaterials: totalAutoSalvageMats,
    unlockedRecipes: sim.unlockedRecipes,
    bagOverflowSalvagedCount: trimmed.overflowCount,
  };

  const mergedPending: IdleLootBuffer = {
    clears: save.pendingIdleLoot.clears + clears,
    materials: addMaterials(save.pendingIdleLoot.materials, sim.materials),
    setMaterials: addSetMaterials(
      save.pendingIdleLoot.setMaterials,
      sim.setMaterials,
    ),
    items: [...save.pendingIdleLoot.items, ...trimmed.kept],
    autoSalvagedCount:
      save.pendingIdleLoot.autoSalvagedCount +
      sim.autoSalvagedCount +
      trimmed.overflowCount,
    autoSalvagedMaterials: addMaterials(
      save.pendingIdleLoot.autoSalvagedMaterials,
      totalAutoSalvageMats,
    ),
    unlockedRecipes: Array.from(
      new Set([...save.pendingIdleLoot.unlockedRecipes, ...sim.unlockedRecipes]),
    ),
  };

  const nextSave: SaveDataV1 = {
    ...save,
    savedAt: nowMs,
    progression: {
      ...sim.nextSave.progression,
      idleAccumulatorSec: remainingAccumulator,
    },
    pendingIdleLoot: mergedPending,
  };

  return { summary, nextSave };
}

/**
 * Collects all accumulated `pendingIdleLoot` into player materials and inventory.
 */
export function collectIdleLoot(save: SaveDataV1): SaveDataV1 {
  const buf = save.pendingIdleLoot;
  const bagCap = getBagCapacity(save.castle.vaultLevel);
  const freeBagSlots = Math.max(0, bagCap - getUnequippedItemCount(save));
  const trimmed = trimItemsToCapacity(
    buf.items,
    freeBagSlots,
    save.castle.blacksmithLevel,
  );

  const totalMats = addMaterials(
    addMaterials(buf.materials, buf.autoSalvagedMaterials),
    trimmed.overflowMaterials,
  );

  return {
    ...save,
    materials: addMaterials(save.materials, totalMats),
    setMaterials: addSetMaterials(save.setMaterials, buf.setMaterials),
    inventory: [...save.inventory, ...trimmed.kept],
    pendingIdleLoot: {
      clears: 0,
      materials: zeroMaterials(),
      setMaterials: zeroSetMaterials(),
      items: [],
      autoSalvagedCount: 0,
      autoSalvagedMaterials: zeroMaterials(),
      unlockedRecipes: [],
    },
  };
}

/**
 * Resolves Active Combat victory rewards (materials, 2-3 gear drops, First Clear bonuses,
 * Talent Point milestones, Boss x10 Set Recipe + Pity) and returns updated SaveDataV1.
 */
export function rollActiveCombatRewards(
  save: SaveDataV1,
  floor: number,
  rng: RngFn = Math.random,
): { rewards: CombatRewards; nextSave: SaveDataV1 } {
  const safeFloor = Math.max(1, Math.floor(floor));
  const evolution = normalizeEvolution(save.progression.evolution);
  const floorType = getFloorType(safeFloor);
  const isFirstClear = safeFloor > save.progression.highestClearedFloor;

  const baseActiveMats = getFloorClearMaterials(
    safeFloor,
    'active',
    save.castle.vaultLevel,
    evolution,
  );
  const materials: MaterialsMap = isFirstClear
    ? {
        ironShards: Math.round(
          baseActiveMats.ironShards * FIRST_CLEAR_MATS_BONUS_MULT,
        ),
        arcaneDust: Math.round(
          baseActiveMats.arcaneDust * FIRST_CLEAR_MATS_BONUS_MULT,
        ),
        starCores: Math.round(
          baseActiveMats.starCores * FIRST_CLEAR_MATS_BONUS_MULT,
        ),
        bossEssence: baseActiveMats.bossEssence,
      }
    : baseActiveMats;

  // 2-3 gear pieces at iLvl = floor (3 on Boss or First Clear, 2 otherwise)
  const dropCount = floorType === 'boss' || isFirstClear ? 3 : 2;
  const rawDrops: GearItem[] = [];
  for (let i = 0; i < dropCount; i += 1) {
    // First clear of Floor 1 guarantees a Trinket so players immediately experience all 3 slots
    const forcedSlot =
      isFirstClear && safeFloor === 1 && i === 0 ? 'trinket' : undefined;
    rawDrops.push(
      generateGearItem({
        iLvl: safeFloor,
        evolution,
        slot: forcedSlot,
        floor: safeFloor,
        floorType,
        isActiveDrop: true,
        blacksmithLevel: save.castle.blacksmithLevel,
        rng,
      }),
    );
  }

  let autoSalvagedCount = 0;
  let autoSalvagedMaterials = zeroMaterials();
  const keptCandidates: GearItem[] = [];

  for (const item of rawDrops) {
    if (shouldAutoSalvage(item, save)) {
      autoSalvagedCount += 1;
      autoSalvagedMaterials = addMaterials(
        autoSalvagedMaterials,
        salvageItem(item, save.castle.blacksmithLevel),
      );
    } else {
      keptCandidates.push(item);
    }
  }

  const bagCap = getBagCapacity(save.castle.vaultLevel);
  const freeBagSlots = Math.max(0, bagCap - getUnequippedItemCount(save));
  const trimmed = trimItemsToCapacity(
    keptCandidates,
    freeBagSlots,
    save.castle.blacksmithLevel,
  );
  autoSalvagedCount += trimmed.overflowCount;
  autoSalvagedMaterials = addMaterials(
    autoSalvagedMaterials,
    trimmed.overflowMaterials,
  );

  // Boss x10 Recipe drop + Pity & post-recipe Boss Set Material drop
  const bossSet = floorType === 'boss' ? getSetByBossFloor(safeFloor) : null;
  const alreadyHadRecipe = bossSet
    ? save.progression.unlockedSetRecipes.includes(bossSet.id)
    : false;
  const setMaterials = zeroSetMaterials();
  if (bossSet && alreadyHadRecipe) {
    setMaterials[bossSet.id] = ACTIVE_BOSS_SET_MATERIAL_DROP;
  }

  const nextUnlocked = [...save.progression.unlockedSetRecipes];
  const nextPity: Record<string, number> = { ...save.progression.recipePity };
  let recipeUnlocked: SetId | null = null;
  let recipePityAfter: number | undefined;

  if (floorType === 'boss') {
    const roll = resolveBossRecipeRoll(
      safeFloor,
      'active',
      nextUnlocked,
      nextPity,
      rng,
    );
    if (roll.setId) {
      nextPity[roll.setId] = roll.pityAfter;
      recipePityAfter = roll.pityAfter;
    }
    if (roll.unlocked) {
      nextUnlocked.push(roll.unlocked);
      recipeUnlocked = roll.unlocked;
    }
  }

  const talentPointEarned =
    isFirstClear &&
    evolution === 0 &&
    TALENT_FLOOR_MILESTONES.includes(safeFloor);

  const nextHighestFloor =
    safeFloor <= EVOLUTION_MAX_FLOOR
      ? Math.min(
          EVOLUTION_MAX_FLOOR,
          Math.max(save.progression.highestClearedFloor, safeFloor),
        )
      : Math.max(save.progression.highestClearedFloor, safeFloor);
  const nextActiveIdleFloor =
    save.progression.activeIdleFloor === 0
      ? nextHighestFloor
      : save.progression.activeIdleFloor;

  const totalMatsToAdd = addMaterials(materials, autoSalvagedMaterials);

  const nextSave: SaveDataV1 = {
    ...save,
    progression: {
      ...save.progression,
      highestClearedFloor: nextHighestFloor,
      activeIdleFloor: nextActiveIdleFloor,
      unlockedSetRecipes: nextUnlocked,
      recipePity: nextPity,
    },
    materials: addMaterials(save.materials, totalMatsToAdd),
    setMaterials: addSetMaterials(save.setMaterials, setMaterials),
    inventory: [...save.inventory, ...trimmed.kept],
  };

  const rewards: CombatRewards = {
    isFirstClear,
    materials,
    setMaterials,
    items: trimmed.kept,
    autoSalvagedCount,
    autoSalvagedMaterials,
    recipeUnlocked,
    recipePityAfter,
    talentPointEarned,
  };

  return { rewards, nextSave };
}

export function canEvolveDungeon(save: SaveDataV1): boolean {
  return save.progression.highestClearedFloor >= EVOLUTION_MAX_FLOOR;
}

export type EvolveDungeonResult =
  | { ok: true; nextEvolution: number; nextSave: SaveDataV1 }
  | { ok: false; error: string };

/**
 * Advances the dungeon to the next Evolution tier (+1, +2, ... +∞) after Floor 50 is cleared.
 * Collects any pending Idle loot first and resets only floor progression while preserving
 * all materials, set materials, heroes, talents, party, inventory, castle, and unlocked recipes.
 */
export function evolveDungeon(save: SaveDataV1): EvolveDungeonResult {
  if (!canEvolveDungeon(save)) {
    return {
      ok: false,
      error: 'Clear Floor 50 to unlock Dungeon Evolution.',
    };
  }

  const collected = collectIdleLoot(save);
  const nextEvolution = normalizeEvolution(collected.progression.evolution) + 1;
  const highestEvolution = Math.max(
    normalizeEvolution(collected.progression.highestEvolution),
    nextEvolution,
  );

  const nextSave: SaveDataV1 = {
    ...collected,
    progression: {
      ...collected.progression,
      evolution: nextEvolution,
      highestEvolution,
      highestClearedFloor: 0,
      activeIdleFloor: 0,
      idleAccumulatorSec: 0,
    },
  };

  return { ok: true, nextEvolution, nextSave };
}
