import {
  HERO_IDS,
  ITEM_GS_BASE,
  POTION_IDS,
  RARITY_CONFIG,
  RARITY_ORDER,
  SET_IDS,
  SET_ITEM_GS_FACTOR,
  STAT_SQUISH_BASE_DIVISOR,
  getCombatStatScale,
  getEffectiveFloor,
  getEvolutionGearFlatMult,
  isValidHeroSkinId,
  normalizeEvolution,
} from '../data';
import type {
  BranchId,
  FormationPos,
  GearItem,
  GearSlot,
  HeroId,
  HeroSaveState,
  IdleLootBuffer,
  ItemArchetype,
  MaterialsMap,
  PartyPreset,
  PotionId,
  Rarity,
  SaveDataV1,
  SetId,
  SetMaterialsMap,
  StatKey,
  StatModifier,
} from '../types/game';
import { zeroSetMaterials } from './crafting';
import {
  GEAR_SLOTS,
  ITEM_ARCHETYPES,
  STAT_KEYS,
  canHeroEquipItem,
  generateGearItem,
} from './items';
import { computePartyGearScore } from './stats';

export const SAVE_STORAGE_KEY = 'castle_explorer_save_v1';
export const ACTIVE_SLOT_STORAGE_KEY = 'castle_explorer_active_slot_v1';
export const CURRENT_STAT_SQUISH_VERSION = 2;

export type SaveSlotId = 1 | 2 | 3;
export const SAVE_SLOT_IDS: readonly SaveSlotId[] = [1, 2, 3];

export interface SaveSlotSummary {
  slot: SaveSlotId;
  occupied: boolean;
  savedAt: number | null;
  highestClearedFloor: number;
  evolution: number;
  partyGS: number;
  totalCastleLevel: number;
  inventoryCount: number;
}

export function createEmptyMaterials(): MaterialsMap {
  return {
    ironShards: 0,
    arcaneDust: 0,
    starCores: 0,
    bossEssence: 0,
  };
}

export function createEmptyIdleLootBuffer(): IdleLootBuffer {
  return {
    clears: 0,
    materials: createEmptyMaterials(),
    setMaterials: zeroSetMaterials(),
    items: [],
    autoSalvagedCount: 0,
    autoSalvagedMaterials: createEmptyMaterials(),
    unlockedRecipes: [],
  };
}

interface StarterGearBlueprint {
  archetype: ItemArchetype;
  weaponName: string;
  weaponAffixes: StatModifier[];
  armorName: string;
  armorAffixes: StatModifier[];
}

const STARTER_BLUEPRINTS: Record<HeroId, StarterGearBlueprint> = {
  valeria: {
    archetype: 'tank',
    weaponName: 'Recruit Kite Blade',
    weaponAffixes: [
      { stat: 'stamina', mode: 'flat', value: 3 },
      { stat: 'armor', mode: 'pct', value: 0.06 },
    ],
    armorName: 'Recruit Bastion Plate',
    armorAffixes: [
      { stat: 'stamina', mode: 'pct', value: 0.07 },
      { stat: 'armor', mode: 'flat', value: 5 },
    ],
  },
  lyra: {
    archetype: 'healer',
    weaponName: 'Novice Light Rod',
    weaponAffixes: [
      { stat: 'plusHealing', mode: 'flat', value: 3 },
      { stat: 'castingSpeed', mode: 'pct', value: 0.07 },
    ],
    armorName: 'Novice Oracle Vestments',
    armorAffixes: [
      { stat: 'stamina', mode: 'flat', value: 3 },
      { stat: 'castingSpeed', mode: 'flat', value: 5 },
    ],
  },
  kael: {
    archetype: 'melee',
    weaponName: 'Ironfang Dirk',
    weaponAffixes: [
      { stat: 'attackDamage', mode: 'flat', value: 3 },
      { stat: 'attackSpeed', mode: 'pct', value: 0.07 },
    ],
    armorName: 'Shadowstep Hauberk',
    armorAffixes: [
      { stat: 'stamina', mode: 'flat', value: 3 },
      { stat: 'attackDamage', mode: 'pct', value: 0.06 },
    ],
  },
  sylva: {
    archetype: 'ranged',
    weaponName: 'Ashwood Shortbow',
    weaponAffixes: [
      { stat: 'attackSpeed', mode: 'flat', value: 5 },
      { stat: 'attackDamage', mode: 'pct', value: 0.07 },
    ],
    armorName: 'Scout Leather Brigandine',
    armorAffixes: [
      { stat: 'stamina', mode: 'flat', value: 3 },
      { stat: 'attackSpeed', mode: 'pct', value: 0.06 },
    ],
  },
  morgana: {
    archetype: 'caster',
    weaponName: 'Ember Focus Staff',
    weaponAffixes: [
      { stat: 'spellDamage', mode: 'flat', value: 3 },
      { stat: 'castingSpeed', mode: 'pct', value: 0.07 },
    ],
    armorName: 'Apprentice Arcane Robe',
    armorAffixes: [
      { stat: 'stamina', mode: 'flat', value: 3 },
      { stat: 'spellDamage', mode: 'pct', value: 0.06 },
    ],
  },
};

/**
 * Creates a clean brand-new SaveDataV1.
 * Every hero starts with a Blue iLvl 1 Weapon (13 GS) + Blue iLvl 1 Armor (12 GS) = 25 GS/hero,
 * giving the 4-hero starter party (Valeria, Lyra, Kael, Morgana) exactly 100 Party GS === GearReq(1).
 */
export function createInitialSave(nowMs: number = Date.now()): SaveDataV1 {
  const inventory: GearItem[] = [];
  const heroes = {} as Record<HeroId, HeroSaveState>;

  for (const heroId of HERO_IDS) {
    const bp = STARTER_BLUEPRINTS[heroId];
    const weaponId = `starter_${heroId}_weapon`;
    const armorId = `starter_${heroId}_armor`;

    const weapon = generateGearItem({
      id: weaponId,
      iLvl: 1,
      slot: 'weapon',
      rarity: 'blue',
      archetype: bp.archetype,
      rollQualityOverride: 1.05, // round(12 * 1.0 * 1.05) = 13 GS
      nameOverride: bp.weaponName,
      forcedAffixes: bp.weaponAffixes,
    });

    const armor = generateGearItem({
      id: armorId,
      iLvl: 1,
      slot: 'armor',
      rarity: 'blue',
      archetype: bp.archetype,
      rollQualityOverride: 1.0, // round(12 * 1.0 * 1.0) = 12 GS
      nameOverride: bp.armorName,
      forcedAffixes: bp.armorAffixes,
    });

    inventory.push(weapon, armor);
    heroes[heroId] = {
      activeBranch: 'A',
      allocatedTalents: {},
      equipment: {
        weaponId,
        armorId,
        trinketId: null,
      },
      activeSkin: 'classic',
    };
  }

  const formation: Record<HeroId, FormationPos> = {
    valeria: { row: 0, col: 1 }, // Vanguard center
    kael: { row: 1, col: 0 }, // Midline left flank
    sylva: { row: 2, col: 0 }, // Backline left
    morgana: { row: 2, col: 1 }, // Backline center
    lyra: { row: 2, col: 2 }, // Backline right
  };

  return {
    version: 1,
    statSquishVersion: CURRENT_STAT_SQUISH_VERSION,
    savedAt: nowMs,
    progression: {
      highestClearedFloor: 0,
      activeIdleFloor: 0,
      idleAccumulatorSec: 0,
      evolution: 0,
      highestEvolution: 0,
      unlockedSetRecipes: [],
      recipePity: {},
    },
    materials: {
      ironShards: 30,
      arcaneDust: 0,
      starCores: 0,
      bossEssence: 0,
    },
    setMaterials: zeroSetMaterials(),
    heroes,
    party: {
      activeHeroIds: ['valeria', 'lyra', 'kael', 'morgana'],
      formation,
      potions: ['healing', null],
      autoUltimate: true,
      autoPotion: false,
      autoPotionThreshold: 0.4,
      autoPlay: false,
      presets: [],
    },
    inventory,
    castle: {
      blacksmithLevel: 1,
      barracksLevel: 1,
      vaultLevel: 1,
      alchemyLevel: 1,
      autoSalvage: {
        enabled: false,
        rarities: ['blue'],
        keepUpgrades: true,
      },
    },
    pendingIdleLoot: createEmptyIdleLootBuffer(),
  };
}

export function serializeSave(save: SaveDataV1): string {
  return JSON.stringify(save, null, 2);
}

// ============================================================================
// Strict SaveDataV1 JSON Validation (Export / Import)
// ============================================================================

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isHeroId(val: unknown): val is HeroId {
  return typeof val === 'string' && (HERO_IDS as readonly string[]).includes(val);
}

function isRarity(val: unknown): val is Rarity {
  return (
    typeof val === 'string' && (RARITY_ORDER as readonly string[]).includes(val)
  );
}

function isGearSlot(val: unknown): val is GearSlot {
  return (
    typeof val === 'string' && (GEAR_SLOTS as readonly string[]).includes(val)
  );
}

function isItemArchetype(val: unknown): val is ItemArchetype {
  return (
    typeof val === 'string' &&
    (ITEM_ARCHETYPES as readonly string[]).includes(val)
  );
}

function isSetId(val: unknown): val is SetId {
  return typeof val === 'string' && (SET_IDS as readonly string[]).includes(val);
}

function isPotionId(val: unknown): val is PotionId {
  return (
    typeof val === 'string' && (POTION_IDS as readonly string[]).includes(val)
  );
}

function isBranchId(val: unknown): val is BranchId {
  return val === 'A' || val === 'B';
}

function isValidMaterialsMap(val: unknown): val is MaterialsMap {
  if (!isRecord(val)) return false;
  return (
    isFiniteNum(val.ironShards) &&
    val.ironShards >= 0 &&
    isFiniteNum(val.arcaneDust) &&
    val.arcaneDust >= 0 &&
    isFiniteNum(val.starCores) &&
    val.starCores >= 0 &&
    isFiniteNum(val.bossEssence) &&
    val.bossEssence >= 0
  );
}

function isNonNegFiniteInt(val: unknown): val is number {
  return (
    typeof val === 'number' &&
    Number.isFinite(val) &&
    Number.isInteger(val) &&
    val >= 0
  );
}

function isValidSetMaterialsMap(val: unknown): val is SetMaterialsMap {
  if (!isRecord(val)) return false;
  for (const setId of SET_IDS) {
    if (!isNonNegFiniteInt(val[setId])) {
      return false;
    }
  }
  return true;
}

function cloneSetMaterialsMap(val: SetMaterialsMap): SetMaterialsMap {
  return {
    bastions_aegis: val.bastions_aegis,
    sacred_dawn: val.sacred_dawn,
    crimson_fang: val.crimson_fang,
    arcane_ash: val.arcane_ash,
    sovereigns_banner: val.sovereigns_banner,
  };
}

function isValidFormationPos(val: unknown): val is FormationPos {
  if (!isRecord(val)) return false;
  return (
    (val.row === 0 || val.row === 1 || val.row === 2) &&
    (val.col === 0 || val.col === 1 || val.col === 2)
  );
}

function isValidStatModifier(val: unknown): val is StatModifier {
  if (!isRecord(val)) return false;
  return (
    typeof val.stat === 'string' &&
    (STAT_KEYS as readonly string[]).includes(val.stat) &&
    (val.mode === 'flat' || val.mode === 'pct') &&
    isFiniteNum(val.value)
  );
}

function isValidGearItem(val: unknown): val is GearItem {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.length === 0) return false;
  if (typeof val.name !== 'string') return false;
  if (!isGearSlot(val.slot)) return false;
  if (!isRarity(val.rarity)) return false;
  if (!isFiniteNum(val.iLvl) || val.iLvl < 1) return false;
  if (!isFiniteNum(val.gearScore) || val.gearScore < 0) return false;
  if (!Array.isArray(val.affixes) || !val.affixes.every(isValidStatModifier)) {
    return false;
  }
  if (val.implicit !== undefined) {
    if (
      !isRecord(val.implicit) ||
      (val.implicit.stat !== 'weaponDamage' &&
        val.implicit.stat !== 'baseArmor') ||
      !isFiniteNum(val.implicit.value)
    ) {
      return false;
    }
  }
  if (val.archetype !== undefined && typeof val.archetype !== 'string') {
    return false;
  }
  if (val.setId !== undefined && !isSetId(val.setId)) {
    return false;
  }
  if (val.evolution !== undefined && !isNonNegFiniteInt(val.evolution)) {
    return false;
  }
  if (val.locked !== undefined && typeof val.locked !== 'boolean') {
    return false;
  }
  return true;
}

function inferLegacyDpsArchetype(
  item: GearItem,
  equippedHeroId?: HeroId,
): 'melee' | 'ranged' {
  if (equippedHeroId === 'kael') return 'melee';
  if (equippedHeroId === 'sylva') return 'ranged';

  const lower = item.name.toLowerCase();
  if (
    /\b(bow|shortbow|longbow|warbow|greatbow|recurve|quiver|arrow|ranger|scout|hunter|huntress|sharpshot|marksman)\b/.test(
      lower,
    )
  ) {
    return 'ranged';
  }
  if (
    /\b(dirk|dagger|blade|warblade|fang|kris|shadow|shadowstep|stalker|duelist|assassin|venom|skirmisher)\b/.test(
      lower,
    )
  ) {
    return 'melee';
  }

  let sum = 0;
  for (let i = 0; i < item.id.length; i += 1) {
    sum += item.id.charCodeAt(i);
  }
  return sum % 2 === 0 ? 'melee' : 'ranged';
}

function sanitizeGearItem(item: GearItem, equippedHeroId?: HeroId): GearItem {
  let cleanItem = item;
  if ((cleanItem.archetype as string | undefined) === 'dps') {
    cleanItem = {
      ...cleanItem,
      archetype: inferLegacyDpsArchetype(cleanItem, equippedHeroId),
    };
  } else if (
    cleanItem.archetype !== undefined &&
    !isItemArchetype(cleanItem.archetype)
  ) {
    const { archetype: _invalidArchetype, ...rest } = cleanItem;
    cleanItem = rest;
  }

  // Migrate legacy Caster / Healer items whose attackDamage affixes now map to
  // spellDamage (caster) or plusHealing (healer). Untagged items stay untouched.
  if (cleanItem.archetype === 'caster' || cleanItem.archetype === 'healer') {
    const hasLegacyAd = cleanItem.affixes.some((a) => a.stat === 'attackDamage');
    if (hasLegacyAd) {
      const targetStat: StatKey =
        cleanItem.archetype === 'caster' ? 'spellDamage' : 'plusHealing';
      const preExistingTargetModes = new Set<'flat' | 'pct'>(
        cleanItem.affixes
          .filter((a) => a.stat === targetStat)
          .map((a) => a.mode),
      );
      const emittedTargetModes = new Set<'flat' | 'pct'>(preExistingTargetModes);
      const migratedAffixes: StatModifier[] = [];

      for (const affix of cleanItem.affixes) {
        if (affix.stat !== 'attackDamage') {
          migratedAffixes.push(affix);
          continue;
        }
        if (preExistingTargetModes.has(affix.mode)) {
          continue;
        }
        if (cleanItem.slot !== 'trinket' && emittedTargetModes.has(affix.mode)) {
          continue;
        }
        emittedTargetModes.add(affix.mode);
        migratedAffixes.push({ ...affix, stat: targetStat });
      }

      return { ...cleanItem, affixes: migratedAffixes };
    }
  }

  return cleanItem;
}

function getV1CombatStatScale(effectiveFloor: number): number {
  const d = Math.max(0, effectiveFloor - 1);
  if (d <= 49) return Math.pow(1.125, d);
  const pivotVal = Math.pow(1.125, 49);
  const slope = Math.log(1.125) / 1.4;
  return pivotVal * Math.pow(1 + slope * (d - 49), 1.4);
}

function squishLegacyGearItem(item: GearItem, fromVersion: number): GearItem {
  const evo = normalizeEvolution(item.evolution);
  const effectiveILvl = getEffectiveFloor(item.iLvl, evo);
  const oldScale =
    fromVersion >= 1
      ? getV1CombatStatScale(effectiveILvl)
      : Math.pow(1.15, Math.max(0, effectiveILvl - 1)) * STAT_SQUISH_BASE_DIVISOR;
  const newScale = getCombatStatScale(item.iLvl, evo);
  const ratio = newScale / oldScale;
  const nextImplicit = item.implicit
    ? {
        ...item.implicit,
        value: Math.max(1, Math.round(item.implicit.value * ratio)),
      }
    : undefined;
  const nextAffixes = item.affixes.map((affix) =>
    affix.mode === 'flat'
      ? { ...affix, value: Math.max(1, Math.round(affix.value * ratio)) }
      : affix,
  );
  // Rescale gearScore from legacy 1.16^(eff-1) onto bounded getCombatStatScale
  const oldGsBase = Math.pow(1.16, Math.max(0, effectiveILvl - 1));
  const minValidGs =
    ITEM_GS_BASE *
    newScale *
    getEvolutionGearFlatMult(evo) *
    RARITY_CONFIG[item.rarity].rollQualityMult *
    (item.setId ? SET_ITEM_GS_FACTOR : 1.0);
  const rescaledGs = Number.isFinite(oldGsBase) && oldGsBase > 0
    ? Math.max(1, Math.round(item.gearScore * (newScale / oldGsBase)))
    : Math.max(1, Math.round(minValidGs));

  const out: GearItem = { ...item, affixes: nextAffixes, gearScore: rescaledGs };
  if (nextImplicit) {
    out.implicit = nextImplicit;
  }
  return out;
}

function isValidPreset(val: unknown): val is PartyPreset {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || typeof val.name !== 'string') return false;
  if (
    !Array.isArray(val.activeHeroIds) ||
    val.activeHeroIds.length !== 4 ||
    !val.activeHeroIds.every(isHeroId)
  ) {
    return false;
  }
  if (!isRecord(val.branches) || !isRecord(val.formation)) return false;
  for (const h of HERO_IDS) {
    if (!isBranchId(val.branches[h])) return false;
    if (!isValidFormationPos(val.formation[h])) return false;
  }
  if (
    !Array.isArray(val.potions) ||
    val.potions.length !== 2 ||
    !isPotionId(val.potions[0]) ||
    (val.potions[1] !== null && !isPotionId(val.potions[1]))
  ) {
    return false;
  }
  return true;
}

function isValidIdleLootBuffer(val: unknown): val is IdleLootBuffer {
  if (!isRecord(val)) return false;
  if (
    val.setMaterials !== undefined &&
    !isValidSetMaterialsMap(val.setMaterials)
  ) {
    return false;
  }
  return (
    isFiniteNum(val.clears) &&
    val.clears >= 0 &&
    isValidMaterialsMap(val.materials) &&
    Array.isArray(val.items) &&
    val.items.every(isValidGearItem) &&
    isFiniteNum(val.autoSalvagedCount) &&
    val.autoSalvagedCount >= 0 &&
    isValidMaterialsMap(val.autoSalvagedMaterials) &&
    Array.isArray(val.unlockedRecipes) &&
    val.unlockedRecipes.every(isSetId)
  );
}

export type ParseSaveResult =
  | { ok: true; save: SaveDataV1 }
  | { ok: false; error: string };

/**
 * Parses and strictly validates an exported or stored SaveDataV1 JSON string.
 */
export function parseAndValidateSave(rawJson: string): ParseSaveResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Save data must be a JSON object.' };
  }
  if (parsed.version !== 1) {
    return { ok: false, error: `Unsupported save version: ${String(parsed.version)}.` };
  }
  if (
    parsed.statSquishVersion !== undefined &&
    !isNonNegFiniteInt(parsed.statSquishVersion)
  ) {
    return { ok: false, error: 'Invalid statSquishVersion.' };
  }
  if (!isFiniteNum(parsed.savedAt) || parsed.savedAt < 0) {
    return { ok: false, error: 'Invalid savedAt timestamp.' };
  }

  // Progression
  if (!isRecord(parsed.progression)) {
    return { ok: false, error: 'Missing progression section.' };
  }
  const prog = parsed.progression;
  if (
    !isFiniteNum(prog.highestClearedFloor) ||
    prog.highestClearedFloor < 0 ||
    !isFiniteNum(prog.activeIdleFloor) ||
    prog.activeIdleFloor < 0 ||
    !isFiniteNum(prog.idleAccumulatorSec) ||
    prog.idleAccumulatorSec < 0 ||
    (prog.evolution !== undefined && !isNonNegFiniteInt(prog.evolution)) ||
    (prog.highestEvolution !== undefined &&
      !isNonNegFiniteInt(prog.highestEvolution)) ||
    !Array.isArray(prog.unlockedSetRecipes) ||
    !prog.unlockedSetRecipes.every(isSetId) ||
    !isRecord(prog.recipePity) ||
    !Object.values(prog.recipePity).every((v) => isFiniteNum(v) && v >= 0)
  ) {
    return { ok: false, error: 'Invalid progression fields.' };
  }

  // Materials
  if (!isValidMaterialsMap(parsed.materials)) {
    return { ok: false, error: 'Invalid materials map.' };
  }

  // Per-Boss Set Materials (gracefully migrate legacy saves missing setMaterials)
  let migratedSetMaterials: SetMaterialsMap;
  if (parsed.setMaterials === undefined) {
    migratedSetMaterials = zeroSetMaterials();
  } else if (!isValidSetMaterialsMap(parsed.setMaterials)) {
    return { ok: false, error: 'Invalid setMaterials map.' };
  } else {
    migratedSetMaterials = cloneSetMaterialsMap(parsed.setMaterials);
  }

  // Heroes
  if (!isRecord(parsed.heroes)) {
    return { ok: false, error: 'Missing heroes section.' };
  }
  for (const heroId of HERO_IDS) {
    const h = parsed.heroes[heroId];
    if (!isRecord(h)) {
      return { ok: false, error: `Missing hero state for ${heroId}.` };
    }
    if (!isBranchId(h.activeBranch)) {
      return { ok: false, error: `Invalid activeBranch for ${heroId}.` };
    }
    if (
      !isRecord(h.allocatedTalents) ||
      !Object.values(h.allocatedTalents).every((v) => isFiniteNum(v) && v >= 0)
    ) {
      return { ok: false, error: `Invalid allocatedTalents for ${heroId}.` };
    }
    if (
      !isRecord(h.equipment) ||
      (h.equipment.weaponId !== null && typeof h.equipment.weaponId !== 'string') ||
      (h.equipment.armorId !== null && typeof h.equipment.armorId !== 'string') ||
      (h.equipment.trinketId !== null && typeof h.equipment.trinketId !== 'string')
    ) {
      return { ok: false, error: `Invalid equipment slots for ${heroId}.` };
    }
    if (h.activeSkin !== undefined && !isValidHeroSkinId(h.activeSkin)) {
      return { ok: false, error: `Invalid activeSkin for ${heroId}.` };
    }
  }

  // Party
  if (!isRecord(parsed.party)) {
    return { ok: false, error: 'Missing party section.' };
  }
  const party = parsed.party;
  if (
    !Array.isArray(party.activeHeroIds) ||
    party.activeHeroIds.length !== 4 ||
    !party.activeHeroIds.every(isHeroId) ||
    new Set(party.activeHeroIds).size !== 4
  ) {
    return { ok: false, error: 'Party must contain exactly 4 distinct heroes.' };
  }
  if (!isRecord(party.formation)) {
    return { ok: false, error: 'Missing party formation.' };
  }
  for (const heroId of HERO_IDS) {
    if (!isValidFormationPos(party.formation[heroId])) {
      return { ok: false, error: `Invalid formation position for ${heroId}.` };
    }
  }
  if (
    !Array.isArray(party.potions) ||
    party.potions.length !== 2 ||
    !isPotionId(party.potions[0]) ||
    (party.potions[1] !== null && !isPotionId(party.potions[1]))
  ) {
    return { ok: false, error: 'Invalid potion belt configuration.' };
  }
  if (
    typeof party.autoUltimate !== 'boolean' ||
    typeof party.autoPotion !== 'boolean' ||
    (party.autoPlay !== undefined && typeof party.autoPlay !== 'boolean') ||
    !isFiniteNum(party.autoPotionThreshold) ||
    party.autoPotionThreshold < 0 ||
    party.autoPotionThreshold > 1
  ) {
    return { ok: false, error: 'Invalid party automation settings.' };
  }
  if (!Array.isArray(party.presets) || !party.presets.every(isValidPreset)) {
    return { ok: false, error: 'Invalid party presets.' };
  }

  // Inventory
  if (!Array.isArray(parsed.inventory) || !parsed.inventory.every(isValidGearItem)) {
    return { ok: false, error: 'Invalid inventory items.' };
  }

  // Castle
  if (!isRecord(parsed.castle)) {
    return { ok: false, error: 'Missing castle section.' };
  }
  const c = parsed.castle;
  if (
    !isFiniteNum(c.blacksmithLevel) ||
    c.blacksmithLevel < 1 ||
    !isFiniteNum(c.barracksLevel) ||
    c.barracksLevel < 1 ||
    !isFiniteNum(c.vaultLevel) ||
    c.vaultLevel < 1 ||
    !isFiniteNum(c.alchemyLevel) ||
    c.alchemyLevel < 1
  ) {
    return { ok: false, error: 'Invalid castle building levels.' };
  }
  if (
    !isRecord(c.autoSalvage) ||
    typeof c.autoSalvage.enabled !== 'boolean' ||
    !Array.isArray(c.autoSalvage.rarities) ||
    !c.autoSalvage.rarities.every(isRarity) ||
    typeof c.autoSalvage.keepUpgrades !== 'boolean'
  ) {
    return { ok: false, error: 'Invalid autoSalvage configuration.' };
  }

  // Pending Idle Loot
  if (!isValidIdleLootBuffer(parsed.pendingIdleLoot)) {
    return { ok: false, error: 'Invalid pendingIdleLoot buffer.' };
  }

  const save = parsed as unknown as SaveDataV1;
  const evolution =
    prog.evolution === undefined ? 0 : (prog.evolution as number);
  const highestEvolution = Math.max(
    evolution,
    prog.highestEvolution === undefined ? 0 : (prog.highestEvolution as number),
  );
  save.progression.evolution = evolution;
  save.progression.highestEvolution = highestEvolution;
  save.party.autoPlay =
    party.autoPlay === undefined ? false : (party.autoPlay as boolean);
  save.setMaterials = migratedSetMaterials;
  save.pendingIdleLoot.setMaterials =
    save.pendingIdleLoot.setMaterials === undefined
      ? zeroSetMaterials()
      : cloneSetMaterialsMap(save.pendingIdleLoot.setMaterials);
  const parsedSquishVersion =
    parsed.statSquishVersion === undefined
      ? 0
      : (parsed.statSquishVersion as number);
  const needsStatSquish = parsedSquishVersion < CURRENT_STAT_SQUISH_VERSION;

  save.statSquishVersion = Math.max(
    CURRENT_STAT_SQUISH_VERSION,
    parsedSquishVersion,
  );

  const equippedHeroByItemId = new Map<string, HeroId>();
  for (const heroId of HERO_IDS) {
    const eq = save.heroes[heroId].equipment;
    if (eq.weaponId) equippedHeroByItemId.set(eq.weaponId, heroId);
    if (eq.armorId) equippedHeroByItemId.set(eq.armorId, heroId);
    if (eq.trinketId) equippedHeroByItemId.set(eq.trinketId, heroId);
  }

  save.inventory = save.inventory.map((item) =>
    sanitizeGearItem(item, equippedHeroByItemId.get(item.id)),
  );
  save.pendingIdleLoot.items = save.pendingIdleLoot.items.map((item) =>
    sanitizeGearItem(item),
  );

  const inventoryById = new Map(save.inventory.map((i) => [i.id, i]));
  for (const heroId of HERO_IDS) {
    const eq = save.heroes[heroId].equipment;
    const weapon = eq.weaponId ? inventoryById.get(eq.weaponId) : undefined;
    if (weapon && !canHeroEquipItem(heroId, weapon)) {
      eq.weaponId = null;
    }
    const armor = eq.armorId ? inventoryById.get(eq.armorId) : undefined;
    if (armor && !canHeroEquipItem(heroId, armor)) {
      eq.armorId = null;
    }
    const trinket = eq.trinketId ? inventoryById.get(eq.trinketId) : undefined;
    if (trinket && !canHeroEquipItem(heroId, trinket)) {
      eq.trinketId = null;
    }
  }
  if (needsStatSquish) {
    save.inventory = save.inventory.map((it) =>
      squishLegacyGearItem(it, parsedSquishVersion),
    );
    save.pendingIdleLoot.items = save.pendingIdleLoot.items.map((it) =>
      squishLegacyGearItem(it, parsedSquishVersion),
    );
  }
  for (const heroId of HERO_IDS) {
    if (save.heroes[heroId].activeSkin === undefined) {
      save.heroes[heroId].activeSkin = 'classic';
    }
  }

  return { ok: true, save };
}

export function loadSaveFromStorage(
  storageKey: string = SAVE_STORAGE_KEY,
): SaveDataV1 | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const res = parseAndValidateSave(raw);
    return res.ok ? res.save : null;
  } catch {
    return null;
  }
}

export function persistSaveToStorage(
  save: SaveDataV1,
  storageKey: string = SAVE_STORAGE_KEY,
): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(storageKey, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// 3-Slot Local Save Storage & Summaries
// Slot 1 reuses SAVE_STORAGE_KEY so existing saves migrate with zero data loss.
// ============================================================================

export function isValidSaveSlotId(val: unknown): val is SaveSlotId {
  return val === 1 || val === 2 || val === 3;
}

export function getSaveSlotStorageKey(slot: SaveSlotId): string {
  if (slot === 1) return SAVE_STORAGE_KEY;
  return `${SAVE_STORAGE_KEY}_slot${slot}`;
}

export function loadActiveSaveSlot(): SaveSlotId {
  try {
    if (typeof localStorage === 'undefined') return 1;
    const raw = localStorage.getItem(ACTIVE_SLOT_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = Number.parseInt(raw, 10);
    return isValidSaveSlotId(parsed) ? parsed : 1;
  } catch {
    return 1;
  }
}

export function persistActiveSaveSlot(slot: SaveSlotId): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(ACTIVE_SLOT_STORAGE_KEY, String(slot));
    return true;
  } catch {
    return false;
  }
}

export function loadSaveSlot(slot: SaveSlotId): SaveDataV1 | null {
  return loadSaveFromStorage(getSaveSlotStorageKey(slot));
}

export function persistSaveSlot(slot: SaveSlotId, save: SaveDataV1): boolean {
  return persistSaveToStorage(save, getSaveSlotStorageKey(slot));
}

export function deleteSaveSlotFromStorage(slot: SaveSlotId): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.removeItem(getSaveSlotStorageKey(slot));
    return true;
  } catch {
    return false;
  }
}

export function summarizeSaveSlot(
  slot: SaveSlotId,
  save: SaveDataV1 | null,
): SaveSlotSummary {
  if (!save) {
    return {
      slot,
      occupied: false,
      savedAt: null,
      highestClearedFloor: 0,
      evolution: 0,
      partyGS: 0,
      totalCastleLevel: 0,
      inventoryCount: 0,
    };
  }

  return {
    slot,
    occupied: true,
    savedAt: save.savedAt,
    highestClearedFloor: save.progression.highestClearedFloor,
    evolution: save.progression.evolution ?? 0,
    partyGS: computePartyGearScore(save),
    totalCastleLevel:
      save.castle.blacksmithLevel +
      save.castle.barracksLevel +
      save.castle.vaultLevel +
      save.castle.alchemyLevel,
    inventoryCount: save.inventory.length,
  };
}

export function listSaveSlotSummaries(
  activeSlot?: SaveSlotId,
  liveActiveSave?: SaveDataV1,
): SaveSlotSummary[] {
  return SAVE_SLOT_IDS.map((slot) => {
    if (slot === activeSlot && liveActiveSave) {
      return summarizeSaveSlot(slot, liveActiveSave);
    }
    return summarizeSaveSlot(slot, loadSaveSlot(slot));
  });
}
