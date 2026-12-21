import {
  BLACKSMITH_RARITY_SHIFT_PER_LEVEL,
  BLACKSMITH_SALVAGE_BONUS_LEVEL,
  BLACKSMITH_SALVAGE_BONUS_MULT,
  FLOOR_RARITY_TIERS,
  GEAR_SETS_BY_ID,
  HERO_IDS,
  ITEM_GS_BASE,
  RARITY_CONFIG,
  RARITY_ORDER,
  SET_ITEM_GS_FACTOR,
  formatEvolutionTag,
  getBaseMats,
  getCombatStatScale,
  getEffectiveFloor,
  getEvolutionGearFlatMult,
  getEvolutionGearPctMult,
  getEvolutionRarityShift,
  normalizeEvolution,
} from '../data';
import type {
  FloorType,
  GearImplicit,
  GearItem,
  GearSlot,
  HeroId,
  HeroRole,
  ItemArchetype,
  MaterialsMap,
  Rarity,
  RarityWeights,
  SaveDataV1,
  SetId,
  StatKey,
  StatModifier,
} from '../types/game';

export type RngFn = () => number;

export const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'armor', 'trinket'];

export const STAT_KEYS: readonly StatKey[] = [
  'attackDamage',
  'spellDamage',
  'plusHealing',
  'stamina',
  'attackSpeed',
  'castingSpeed',
  'armor',
];

export const ITEM_ARCHETYPES: readonly ItemArchetype[] = [
  'tank',
  'healer',
  'melee',
  'ranged',
  'caster',
];

export const HERO_ARCHETYPE_BY_ROLE: Record<HeroRole, ItemArchetype> = {
  tank: 'tank',
  healer: 'healer',
  dps_melee: 'melee',
  dps_ranged: 'ranged',
  dps_mage: 'caster',
};

export const HERO_ARCHETYPE_BY_ID: Record<HeroId, ItemArchetype> = {
  valeria: 'tank',
  lyra: 'healer',
  kael: 'melee',
  sylva: 'ranged',
  morgana: 'caster',
};

export const HERO_ID_BY_ARCHETYPE: Record<ItemArchetype, HeroId> = {
  tank: 'valeria',
  healer: 'lyra',
  melee: 'kael',
  ranged: 'sylva',
  caster: 'morgana',
};

export function getHeroArchetype(role: HeroRole): ItemArchetype {
  return HERO_ARCHETYPE_BY_ROLE[role];
}

export function getHeroArchetypeById(heroId: HeroId): ItemArchetype {
  return HERO_ARCHETYPE_BY_ID[heroId];
}

export function getHeroIdForArchetype(archetype: ItemArchetype): HeroId {
  return HERO_ID_BY_ARCHETYPE[archetype];
}

export function canHeroEquipItem(
  heroId: HeroId,
  item: Pick<GearItem, 'archetype'>,
): boolean {
  if (!item.archetype) return true;
  return HERO_ARCHETYPE_BY_ID[heroId] === item.archetype;
}

export function getEligibleHeroIdsForItem(
  item: Pick<GearItem, 'archetype'>,
): readonly HeroId[] {
  if (item.archetype) {
    return [HERO_ID_BY_ARCHETYPE[item.archetype]];
  }
  return HERO_IDS;
}

export interface ArchetypeStatPool {
  allowed: readonly StatKey[];
  primary: readonly StatKey[];
  forbidden: readonly StatKey[];
}

/**
 * Archetype-pure stat pools.
 * `stamina` is shared across all 5 classes, while offensive/defensive stats remain
 * strictly segregated by class archetype:
 * - `armor` is Tank-only
 * - `attackDamage` is Tank/Melee/Ranged-only
 * - `attackSpeed` is Melee/Ranged-only
 * - `spellDamage` is Caster-only
 * - `plusHealing` is Healer-only
 * - `castingSpeed` is Caster/Healer-only
 */
export const ARCHETYPE_STAT_POOLS: Record<ItemArchetype, ArchetypeStatPool> = {
  tank: {
    allowed: ['armor', 'stamina', 'attackDamage'],
    primary: ['armor', 'stamina'],
    forbidden: ['spellDamage', 'plusHealing', 'attackSpeed', 'castingSpeed'],
  },
  healer: {
    allowed: ['castingSpeed', 'plusHealing', 'stamina'],
    primary: ['castingSpeed', 'plusHealing'],
    forbidden: ['attackDamage', 'spellDamage', 'armor', 'attackSpeed'],
  },
  melee: {
    allowed: ['attackDamage', 'attackSpeed', 'stamina'],
    primary: ['attackDamage', 'attackSpeed'],
    forbidden: ['spellDamage', 'plusHealing', 'armor', 'castingSpeed'],
  },
  ranged: {
    allowed: ['attackDamage', 'attackSpeed', 'stamina'],
    primary: ['attackDamage', 'attackSpeed'],
    forbidden: ['spellDamage', 'plusHealing', 'armor', 'castingSpeed'],
  },
  caster: {
    allowed: ['spellDamage', 'castingSpeed', 'stamina'],
    primary: ['spellDamage', 'castingSpeed'],
    forbidden: ['attackDamage', 'plusHealing', 'armor', 'attackSpeed'],
  },
};

export const SET_ALLOWED_ARCHETYPES: Record<SetId, readonly ItemArchetype[]> = {
  bastions_aegis: ['tank'],
  sacred_dawn: ['healer'],
  crimson_fang: ['melee', 'ranged'],
  arcane_ash: ['caster'],
  sovereigns_banner: ['tank', 'healer', 'melee', 'ranged', 'caster'],
};

/**
 * Maps role-specific Gear Sets to their single canonical archetype when unique.
 * `crimson_fang` (`melee` | `ranged`) and `sovereigns_banner` (all 5 classes)
 * resolve to `undefined` so set drops/crafts select uniformly from `SET_ALLOWED_ARCHETYPES`.
 */
export const SET_ARCHETYPE_MAP: Partial<Record<SetId, ItemArchetype>> = {
  bastions_aegis: 'tank',
  sacred_dawn: 'healer',
  crimson_fang: undefined,
  arcane_ash: 'caster',
  sovereigns_banner: undefined,
};

export function pickRandomArchetype(rng: RngFn = Math.random): ItemArchetype {
  return ITEM_ARCHETYPES[
    Math.floor(rng() * ITEM_ARCHETYPES.length) % ITEM_ARCHETYPES.length
  ];
}

const FLAT_BASE_BY_STAT: Record<StatKey, number> = {
  attackDamage: 8 / 3,
  spellDamage: 8 / 3,
  plusHealing: 8 / 3,
  stamina: 10 / 3,
  attackSpeed: 14 / 3,
  castingSpeed: 14 / 3,
  armor: 14 / 3,
};

const RARITY_PREFIXES: Record<Rarity, readonly string[]> = {
  blue: ['Tempered', 'Forged', 'Stalwart', 'Honed', 'Vanguard'],
  epic: ['Runed', 'Arcane', 'Dread', 'Oathbound', 'Gilded'],
  legendary: ['Sovereign', 'Radiant', 'Dragonbone', 'Astral', 'Eternal'],
  mystic: ['Prismatic', 'Mythic', 'Celestial', 'Cataclysm', 'Primordial'],
};

const ARCHETYPE_SLOT_NOUNS: Record<
  ItemArchetype,
  Record<GearSlot, readonly string[]>
> = {
  tank: {
    weapon: [
      'Bulwark Blade',
      'Bastion Blade',
      'Vanguard Greatsword',
      'Sentinel Broadsword',
      'Oathkeeper Sword',
    ],
    armor: [
      'Aegis Plate',
      'Bastion Cuirass',
      'Fortress Plate',
      'Bulwark Cuirass',
      'Ironwall Plate',
    ],
    trinket: [
      'Sentinel Crest',
      'Bastion Shield',
      'Oathbound Aegis',
      'Ironheart Crest',
      'Vanguard Emblem',
    ],
  },
  healer: {
    weapon: [
      'Sunstaff',
      'Oracle Scepter',
      'Dawnlight Staff',
      'Seraphic Rod',
      'Sanctuary Staff',
    ],
    armor: [
      'Cleric Vestments',
      'Oracle Robes',
      'Sunweave Mantle',
      'Sanctuary Raiment',
      'Dawnlight Cassock',
    ],
    trinket: [
      'Sacred Chalice',
      'Oracle Grail',
      'Dawnlight Chalice',
      'Sanctuary Cup',
      'Seraphic Chalice',
    ],
  },
  melee: {
    weapon: [
      'Twin Fang',
      'Shadow Dirk',
      'Nightblade',
      'Viper Kris',
      'Crimson Daggers',
    ],
    armor: [
      'Shadowstep Hauberk',
      'Stalker Leather',
      'Nightblade Jerkin',
      'Assassin Brigandine',
      'Phantom Coat',
    ],
    trinket: [
      'Fang Talisman',
      'Shadow Claw',
      'Venomstone Relic',
      'Predator Fang',
      'Nightstalker Charm',
    ],
  },
  ranged: {
    weapon: [
      'Longbow',
      'Hunter Recurve',
      'Windstrike Bow',
      'Thornwood Warbow',
      'Marksman Greatbow',
    ],
    armor: [
      'Ranger Tunic',
      'Scout Brigandine',
      'Woodland Cloak',
      'Huntress Coat',
      'Pathfinder Leather',
    ],
    trinket: [
      'Hunter Quiver',
      'Feather Quiver',
      'Sharpshot Quiver',
      'Gale Arrowcase',
      'Stalker Quiver',
    ],
  },
  caster: {
    weapon: [
      'Runestaff',
      'Crystal Staff',
      'Astral Rod',
      'Pyre Scepter',
      'Arcane Staff',
    ],
    armor: [
      'Arcanist Vestments',
      'Spellweave Robe',
      'Runecaster Mantle',
      'Astral Raiment',
      'Embercloth Shroud',
    ],
    trinket: [
      'Arcane Grimoire',
      'Spellbound Tome',
      'Astral Codex',
      'Runic Grimoire',
      'Starlight Codex',
    ],
  },
};

const SET_SLOT_SUFFIX: Record<GearSlot, string> = {
  weapon: 'Edge',
  armor: 'Plate',
  trinket: 'Crest',
};

let generatedIdCounter = 0;

function createItemId(rng: RngFn): string {
  generatedIdCounter += 1;
  const rand = Math.floor(rng() * 0xffffff)
    .toString(36)
    .padStart(5, '0');
  return `item_${Date.now().toString(36)}_${generatedIdCounter.toString(36)}_${rand}`;
}

export function normalizeWeights(weights: RarityWeights): RarityWeights {
  const sum =
    weights.blue + weights.epic + weights.legendary + weights.mystic;
  if (sum <= 0) {
    return { blue: 1, epic: 0, legendary: 0, mystic: 0 };
  }
  return {
    blue: weights.blue / sum,
    epic: weights.epic / sum,
    legendary: weights.legendary / sum,
    mystic: weights.mystic / sum,
  };
}

/**
 * Shifts weight upward from lower rarities into higher rarities by `shift` (0..0.5)
 * while respecting a minimum rarity floor.
 */
export function shiftRarityWeightsUp(
  base: RarityWeights,
  shift: number,
  minRarity: Rarity = 'blue',
): RarityWeights {
  const w: RarityWeights = { ...base };
  const minIdx = RARITY_ORDER.indexOf(minRarity);
  for (let i = 0; i < minIdx; i += 1) {
    w[RARITY_ORDER[i]] = 0;
  }
  let normalized = normalizeWeights(w);
  const clampedShift = Math.max(0, Math.min(0.45, shift));
  if (clampedShift <= 0) return normalized;

  // Cascade upward from lowest active rarity tier
  const out: RarityWeights = { ...normalized };
  for (let i = minIdx; i < RARITY_ORDER.length - 1; i += 1) {
    const current = RARITY_ORDER[i];
    const next = RARITY_ORDER[i + 1];
    const movable = Math.min(out[current] * 0.7, clampedShift * (i === minIdx ? 1 : 0.45));
    out[current] -= movable;
    out[next] += movable;
  }
  normalized = normalizeWeights(out);
  return normalized;
}

export function getFloorDropRarityWeights(
  floor: number,
  floorType: FloorType = 'standard',
  isActiveDrop = false,
  blacksmithLevel = 1,
  evolution = 0,
): RarityWeights {
  const effectiveFloor = getEffectiveFloor(floor, evolution);
  const tier =
    FLOOR_RARITY_TIERS.find(
      (t) => effectiveFloor >= t.minFloor && effectiveFloor <= t.maxFloor,
    ) ?? FLOOR_RARITY_TIERS[FLOOR_RARITY_TIERS.length - 1];

  const w: RarityWeights = { ...tier.weights };

  // Bonus rarity shift on Vanguard (x5), Boss (x10), Active victory drops, and Evolution
  let bonusShift = 0;
  if (floorType === 'vanguard') bonusShift += 0.05;
  if (floorType === 'boss') bonusShift += 0.1;
  if (isActiveDrop) bonusShift += 0.05;
  bonusShift +=
    Math.max(0, blacksmithLevel - 1) * (BLACKSMITH_RARITY_SHIFT_PER_LEVEL * 0.35);
  bonusShift += getEvolutionRarityShift(evolution);

  const shifted = shiftRarityWeightsUp(w, bonusShift, 'blue');
  // Preserve 0% mystic on effective floors 1..9 for strict adherence to docs/04 table
  if (effectiveFloor < 10 && tier.weights.mystic === 0) {
    const mysticCarry = shifted.mystic;
    shifted.mystic = 0;
    shifted.legendary += mysticCarry;
    return normalizeWeights(shifted);
  }
  return shifted;
}

export function pickRarityFromWeights(
  weights: RarityWeights,
  rng: RngFn = Math.random,
): Rarity {
  const norm = normalizeWeights(weights);
  const roll = rng();
  let acc = 0;
  for (const rarity of RARITY_ORDER) {
    acc += norm[rarity];
    if (roll < acc) return rarity;
  }
  return 'mystic';
}

export function calculateItemGearScore(
  iLvl: number,
  rarity: Rarity,
  rollQuality: number,
  setId?: SetId,
  evolution = 0,
): number {
  const safeLevel = Math.max(1, Math.round(iLvl));
  const basePower =
    ITEM_GS_BASE *
    getCombatStatScale(safeLevel, evolution) *
    getEvolutionGearFlatMult(evolution);
  const rarityMult = RARITY_CONFIG[rarity].rollQualityMult;
  const setFactor = setId ? SET_ITEM_GS_FACTOR : 1.0;
  return Math.max(1, Math.round(basePower * rarityMult * rollQuality * setFactor));
}

export interface GenerateGearItemOptions {
  iLvl: number;
  evolution?: number;
  slot?: GearSlot;
  rarity?: Rarity;
  archetype?: ItemArchetype;
  setId?: SetId;
  floor?: number;
  floorType?: FloorType;
  blacksmithLevel?: number;
  isActiveDrop?: boolean;
  rollQualityOverride?: number;
  forcedAffixes?: StatModifier[];
  nameOverride?: string;
  id?: string;
  rng?: RngFn;
}

function buildItemName(
  slot: GearSlot,
  rarity: Rarity,
  archetype: ItemArchetype,
  setId: SetId | undefined,
  rng: RngFn,
): string {
  if (setId) {
    const setDef = GEAR_SETS_BY_ID[setId];
    return `${setDef.name} ${SET_SLOT_SUFFIX[slot]}`;
  }
  const prefixes = RARITY_PREFIXES[rarity];
  const nouns = ARCHETYPE_SLOT_NOUNS[archetype][slot];
  const prefix = prefixes[Math.floor(rng() * prefixes.length) % prefixes.length];
  const noun = nouns[Math.floor(rng() * nouns.length) % nouns.length];
  return `${prefix} ${noun}`;
}

function pickWeighted<T>(
  candidates: readonly T[],
  getWeight: (candidate: T) => number,
  rng: RngFn,
): T {
  let totalWeight = 0;
  for (const c of candidates) {
    totalWeight += getWeight(c);
  }
  if (totalWeight <= 0) {
    return candidates[Math.floor(rng() * candidates.length) % candidates.length];
  }
  let roll = rng() * totalWeight;
  for (const c of candidates) {
    roll -= getWeight(c);
    if (roll < 0) return c;
  }
  return candidates[candidates.length - 1];
}

function rollAffixesForItem(
  slot: GearSlot,
  rarity: Rarity,
  iLvl: number,
  archetype: ItemArchetype,
  rng: RngFn,
  evolution = 0,
): StatModifier[] {
  const config = RARITY_CONFIG[rarity];
  const affixCount = config.affixCount;
  const evo = normalizeEvolution(evolution);
  const flatEvoMult = getEvolutionGearFlatMult(evo);
  const pctEvoMult = getEvolutionGearPctMult(evo);
  const levelScale = getCombatStatScale(iLvl, evo);
  const pool = ARCHETYPE_STAT_POOLS[archetype];
  const affixes: StatModifier[] = [];

  // All slots draw from the archetype's 3 allowed stats x 2 modes (6 distinct pairs),
  // so even Mystic (5 affixes) always has 0 duplicate (stat, mode) pairs and 0 forbidden stats.
  // Guarantees >= 1 primary affix on the first roll and biases primaries higher.
  // - Weapon & Armor: 60% flat / 40% pct (paired with implicit Weapon DMG / Base Armor)
  // - Trinket: 40% flat / 60% pct (standard flat rolls like other slots + elevated 7-12% base pct)
  const isTrinket = slot === 'trinket';
  const flatChance = isTrinket ? 0.4 : 0.6;
  const pctBase = isTrinket ? 0.07 : 0.04;
  const pctSpan = isTrinket ? 0.03 : 0.03;
  const pctMin = isTrinket ? 0.04 : 0.03;

  const usedPairs = new Set<string>();
  const allPairs: Array<{ stat: StatKey; mode: 'flat' | 'pct' }> = [];
  for (const stat of pool.allowed) {
    allPairs.push({ stat, mode: 'flat' });
    allPairs.push({ stat, mode: 'pct' });
  }

  for (let i = 0; i < affixCount; i += 1) {
    const preferredMode: 'flat' | 'pct' = rng() < flatChance ? 'flat' : 'pct';
    let candidates = allPairs.filter(
      (p) =>
        p.mode === preferredMode &&
        !usedPairs.has(`${p.stat}:${p.mode}`) &&
        (i > 0 || pool.primary.includes(p.stat)),
    );
    if (candidates.length === 0) {
      candidates = allPairs.filter(
        (p) =>
          !usedPairs.has(`${p.stat}:${p.mode}`) &&
          (i > 0 || pool.primary.includes(p.stat)),
      );
    }
    const picked = pickWeighted(
      candidates,
      (p) => (pool.primary.includes(p.stat) ? 1.8 : 1.0),
      rng,
    );
    usedPairs.add(`${picked.stat}:${picked.mode}`);

    if (picked.mode === 'flat') {
      const rollFactor = 0.85 + rng() * 0.3;
      const baseFlat = FLAT_BASE_BY_STAT[picked.stat];
      const value = Math.max(
        1,
        Math.round(baseFlat * levelScale * config.flatStatMult * rollFactor * flatEvoMult),
      );
      affixes.push({ stat: picked.stat, mode: 'flat', value });
    } else {
      const rawPct = (pctBase + rng() * pctSpan) * config.pctAffixMult * pctEvoMult;
      const value = Math.max(pctMin, Math.round(rawPct * 100) / 100);
      affixes.push({ stat: picked.stat, mode: 'pct', value });
    }
  }

  return affixes;
}

/**
 * Generates an archetype-pure GearItem strictly enforcing all itemization rules:
 * - Resolves a single ItemArchetype (`tank` | `healer` | `melee` | `ranged` | `caster`) via
 *   Gear Set allowed pool (`SET_ALLOWED_ARCHETYPES`) -> explicit override -> uniform 20% random roll.
 * - Weapon: +1 implicit Weapon Damage + N archetype-pure affixes (60% flat / 40% pct, no duplicate (stat, mode))
 * - Armor: +1 implicit Base Armor + N archetype-pure affixes (60% flat / 40% pct, no duplicate (stat, mode))
 * - Trinket: no implicit + N archetype-pure affixes (40% flat / 60% pct, standard flat rolls + elevated pct ranges, no duplicate (stat, mode))
 * - Blue=2, Epic=3, Legendary=4, Mystic=5 affixes
 */
export function generateGearItem(options: GenerateGearItemOptions): GearItem {
  const rng = options.rng ?? Math.random;
  const iLvl = Math.max(1, Math.round(options.iLvl));
  const evolution = normalizeEvolution(options.evolution);
  const flatEvoMult = getEvolutionGearFlatMult(evolution);
  const slot: GearSlot =
    options.slot ?? GEAR_SLOTS[Math.floor(rng() * GEAR_SLOTS.length) % GEAR_SLOTS.length];

  let archetype: ItemArchetype;
  if (options.setId) {
    const allowed = SET_ALLOWED_ARCHETYPES[options.setId];
    archetype =
      options.archetype && allowed.includes(options.archetype)
        ? options.archetype
        : allowed[Math.floor(rng() * allowed.length) % allowed.length];
  } else {
    archetype = options.archetype ?? pickRandomArchetype(rng);
  }

  const rarity: Rarity =
    options.rarity ??
    pickRarityFromWeights(
      getFloorDropRarityWeights(
        options.floor ?? iLvl,
        options.floorType ?? 'standard',
        options.isActiveDrop ?? false,
        options.blacksmithLevel ?? 1,
        evolution,
      ),
      rng,
    );

  const rollQuality =
    options.rollQualityOverride !== undefined
      ? Math.max(0.85, Math.min(1.15, options.rollQualityOverride))
      : 0.85 + rng() * 0.3;

  const config = RARITY_CONFIG[rarity];
  const levelScale = getCombatStatScale(iLvl, evolution);

  let implicit: GearImplicit | undefined;
  if (slot === 'weapon') {
    implicit = {
      stat: 'weaponDamage',
      value: Math.max(
        1,
        Math.round(4 * levelScale * config.flatStatMult * rollQuality * flatEvoMult),
      ),
    };
  } else if (slot === 'armor') {
    implicit = {
      stat: 'baseArmor',
      value: Math.max(
        1,
        Math.round(6 * levelScale * config.flatStatMult * rollQuality * flatEvoMult),
      ),
    };
  }

  const affixes =
    options.forcedAffixes ??
    rollAffixesForItem(slot, rarity, iLvl, archetype, rng, evolution);

  const gearScore = calculateItemGearScore(
    iLvl,
    rarity,
    rollQuality,
    options.setId,
    evolution,
  );
  const baseName =
    options.nameOverride ?? buildItemName(slot, rarity, archetype, options.setId, rng);
  const evoSuffix = formatEvolutionTag(evolution);
  const name =
    evolution > 0 && !baseName.endsWith(` ${evoSuffix}`)
      ? `${baseName} ${evoSuffix}`
      : baseName;

  const item: GearItem = {
    id: options.id ?? createItemId(rng),
    name,
    slot,
    rarity,
    iLvl,
    archetype,
    affixes,
    gearScore,
  };

  if (evolution > 0) {
    item.evolution = evolution;
  }
  if (implicit) {
    item.implicit = implicit;
  }
  if (options.setId) {
    item.setId = options.setId;
  }

  return item;
}

/**
 * Computes material yield when dismantling an item.
 * Returns ~40% of base iLvl 1 Forge cost and scales strictly with rarity + iLvl (`baseMats`, never with Forge spend multipliers)
 * so Idle drops cannot inflate crafting loops. Gains +10% at Blacksmith Lv 10+.
 */
export function salvageItem(
  item: GearItem,
  blacksmithLevel = 1,
): MaterialsMap {
  const evolution = normalizeEvolution(item.evolution);
  const baseMats = getBaseMats(Math.max(1, item.iLvl), evolution);
  const bonusMult =
    blacksmithLevel >= BLACKSMITH_SALVAGE_BONUS_LEVEL
      ? BLACKSMITH_SALVAGE_BONUS_MULT
      : 1.0;

  switch (item.rarity) {
    case 'blue':
      return {
        ironShards: Math.max(2, Math.round(0.8 * baseMats * bonusMult)),
        arcaneDust: 0,
        starCores: 0,
        bossEssence: 0,
      };
    case 'epic':
      return {
        ironShards: Math.max(2, Math.round(0.8 * baseMats * bonusMult)),
        arcaneDust: Math.max(1, Math.round(0.32 * baseMats * bonusMult)),
        starCores: 0,
        bossEssence: 0,
      };
    case 'legendary':
      return {
        ironShards: Math.max(3, Math.round(0.85 * baseMats * bonusMult)),
        arcaneDust: Math.max(2, Math.round(0.52 * baseMats * bonusMult)),
        starCores: Math.max(1, Math.round(0.18 * baseMats * bonusMult)),
        bossEssence: 0,
      };
    case 'mystic':
      return {
        ironShards: Math.max(4, Math.round(1.0 * baseMats * bonusMult)),
        arcaneDust: Math.max(3, Math.round(0.68 * baseMats * bonusMult)),
        starCores: Math.max(2, Math.round(0.22 * baseMats * bonusMult)),
        bossEssence: 0,
      };
  }
}

export function getEquippedItemIds(save: SaveDataV1): Set<string> {
  const set = new Set<string>();
  for (const hero of Object.values(save.heroes)) {
    if (hero.equipment.weaponId) set.add(hero.equipment.weaponId);
    if (hero.equipment.armorId) set.add(hero.equipment.armorId);
    if (hero.equipment.trinketId) set.add(hero.equipment.trinketId);
  }
  return set;
}

export function getUnequippedItemCount(save: SaveDataV1): number {
  const equippedIds = getEquippedItemIds(save);
  let count = 0;
  for (const item of save.inventory) {
    if (!equippedIds.has(item.id)) count += 1;
  }
  return count;
}

/**
 * Evaluates whether a newly dropped GearItem should be automatically salvaged.
 * - Requires Blacksmith Lv 2+ (Lv 6+ for Epic/Legendary filters).
 * - Never auto-salvages Mystic items, locked items, or Gear Set pieces.
 * - When `keepUpgrades` is enabled, keeps any item whose GS exceeds the equipped piece
 *   of its matching class hero (or lowest equipped piece across active heroes if untagged).
 */
export function shouldAutoSalvage(item: GearItem, save: SaveDataV1): boolean {
  const cfg = save.castle.autoSalvage;
  if (!cfg.enabled) return false;
  if (save.castle.blacksmithLevel < 2) return false;
  if (item.locked) return false;
  if (item.rarity === 'mystic') return false;
  if (item.setId) return false;
  if (!cfg.rarities.includes(item.rarity)) return false;

  // Blacksmith Lv 2..5 only allows auto-salvaging Blue items
  if (save.castle.blacksmithLevel < 6 && item.rarity !== 'blue') {
    return false;
  }

  if (cfg.keepUpgrades) {
    const byId = new Map(save.inventory.map((i) => [i.id, i]));
    const targetHeroIds = item.archetype
      ? [getHeroIdForArchetype(item.archetype)]
      : save.party.activeHeroIds;
    let lowestEquippedGS = Number.POSITIVE_INFINITY;

    for (const heroId of targetHeroIds) {
      const eq = save.heroes[heroId]?.equipment;
      if (!eq) continue;
      const equippedId =
        item.slot === 'weapon'
          ? eq.weaponId
          : item.slot === 'armor'
            ? eq.armorId
            : eq.trinketId;
      const equippedGS = equippedId ? (byId.get(equippedId)?.gearScore ?? 0) : 0;
      if (equippedGS < lowestEquippedGS) {
        lowestEquippedGS = equippedGS;
      }
    }

    if (
      lowestEquippedGS !== Number.POSITIVE_INFINITY &&
      item.gearScore > lowestEquippedGS
    ) {
      return false;
    }
  }

  return true;
}

export function compareItemToHeroSlot(
  item: GearItem,
  heroId: HeroId,
  save: SaveDataV1,
): { equipped: GearItem | null; gsDelta: number } {
  const eq = save.heroes[heroId].equipment;
  const equippedId =
    item.slot === 'weapon'
      ? eq.weaponId
      : item.slot === 'armor'
        ? eq.armorId
        : eq.trinketId;
  const equipped = equippedId
    ? (save.inventory.find((i) => i.id === equippedId) ?? null)
    : null;
  const gsDelta = item.gearScore - (equipped?.gearScore ?? 0);
  return { equipped, gsDelta };
}
