import {
  ARMOR_K_BASE,
  BARRACKS_STAT_BONUS_PER_LEVEL,
  GEAR_SETS_BY_ID,
  HERO_IDS,
  HEROES_BY_ID,
  HP_PER_STAMINA,
  MAX_MVP_TALENT_POINTS,
  MAX_SPEED_MULTIPLIER,
  SET_IDS,
  TALENT_BARRACKS_MILESTONES,
  TALENT_FLOOR_MILESTONES,
  TALENT_NODES_BY_ID,
  getArmorKLateRampMult,
  getCombatStatScale,
  getHeroBranchTalents,
  normalizeEvolution,
} from '../data';
import type {
  BranchId,
  ComputedHeroStats,
  GearItem,
  HeroId,
  HeroSaveState,
  SaveDataV1,
  SetId,
  StatKey,
} from '../types/game';

export const SOFT_PCT_CAP_THRESHOLD = 0.45;
export const SOFT_PCT_CAP_EXCESS_RATE = 0.5;

/**
 * Soft diminishing returns on stacked percentage stats above +45%
 * so high-rarity / evolved gear multipliers stay exciting without exploding.
 */
export function applySoftPctCap(rawPct: number): number {
  if (rawPct <= SOFT_PCT_CAP_THRESHOLD) return rawPct;
  return (
    SOFT_PCT_CAP_THRESHOLD +
    (rawPct - SOFT_PCT_CAP_THRESHOLD) * SOFT_PCT_CAP_EXCESS_RATE
  );
}

/**
 * Barracks global stat multiplier (+4% Base STA/AD/SD/PH/ARM per level above 1).
 */
export function getBarracksStatMultiplier(barracksLevel: number): number {
  return 1 + BARRACKS_STAT_BONUS_PER_LEVEL * Math.max(0, Math.floor(barracksLevel) - 1);
}

/**
 * Asymptotic armor mitigation scaled with floor & evolution:
 * Armor / (Armor + ARMOR_K_BASE * combatStatScale * armorKLateRamp).
 */
export function computeArmorMitigation(
  armor: number,
  floor: number,
  evolution = 0,
): number {
  const effectiveArmor = Math.max(0, armor);
  const k =
    ARMOR_K_BASE *
    getCombatStatScale(floor, evolution) *
    getArmorKLateRampMult(floor, evolution);
  const denom = effectiveArmor + k;
  return denom > 0 ? effectiveArmor / denom : 0;
}

/**
 * Total global Talent Points shared across all 5 heroes.
 * Sources: Floor milestones (1, 5, 10, 20, 30) + Barracks milestones (2, 5, 8, 12, 16), capped at 10.
 * Evolved dungeons (evolution >= 1) permanently retain all 5 floor milestones.
 */
export function getTotalTalentPoints(
  highestClearedFloor: number,
  barracksLevel: number,
  evolution = 0,
): number {
  const floorPts =
    normalizeEvolution(evolution) >= 1
      ? TALENT_FLOOR_MILESTONES.length
      : TALENT_FLOOR_MILESTONES.filter((m) => highestClearedFloor >= m).length;
  const barracksPts = TALENT_BARRACKS_MILESTONES.filter(
    (m) => barracksLevel >= m,
  ).length;
  return Math.min(MAX_MVP_TALENT_POINTS, floorPts + barracksPts);
}

/**
 * Counts spent talent points in a hero's specified branch.
 */
export function getSpentTalentPoints(
  allocatedTalents: Record<string, number>,
  heroId: HeroId,
  branch: BranchId,
): number {
  const branchNodes = getHeroBranchTalents(heroId, branch);
  let total = 0;
  for (const node of branchNodes) {
    total += Math.max(0, Math.floor(allocatedTalents[node.id] ?? 0));
  }
  return total;
}

/**
 * Validates whether a point can be allocated into `nodeId` for the hero's active branch.
 */
export function canAllocateTalentNode(
  nodeId: string,
  heroState: HeroSaveState,
  totalTalentPoints: number,
): { allowed: boolean; reason?: string } {
  const node = TALENT_NODES_BY_ID[nodeId];
  if (!node) {
    return { allowed: false, reason: 'Unknown talent node.' };
  }
  if (node.branch !== heroState.activeBranch) {
    return { allowed: false, reason: 'Node belongs to inactive branch.' };
  }
  const currentRank = Math.max(0, Math.floor(heroState.allocatedTalents[nodeId] ?? 0));
  if (currentRank >= node.maxRank) {
    return { allowed: false, reason: 'Talent node is already at max rank.' };
  }
  const spent = getSpentTalentPoints(
    heroState.allocatedTalents,
    node.heroId,
    heroState.activeBranch,
  );
  if (spent >= totalTalentPoints) {
    return { allowed: false, reason: 'No unspent talent points available.' };
  }
  if (spent < node.pointsRequiredInBranch) {
    return {
      allowed: false,
      reason: `Requires ${node.pointsRequiredInBranch} points spent in this branch.`,
    };
  }
  return { allowed: true };
}

/**
 * Immutably allocates 1 point into `nodeId` if valid; returns unchanged state otherwise.
 */
export function allocateTalentNode(
  heroState: HeroSaveState,
  nodeId: string,
  totalTalentPoints: number,
): HeroSaveState {
  const check = canAllocateTalentNode(nodeId, heroState, totalTalentPoints);
  if (!check.allowed) {
    return heroState;
  }
  const currentRank = Math.max(0, Math.floor(heroState.allocatedTalents[nodeId] ?? 0));
  return {
    ...heroState,
    allocatedTalents: {
      ...heroState.allocatedTalents,
      [nodeId]: currentRank + 1,
    },
  };
}

/**
 * Immutably removes 1 point from `nodeId` if doing so does not break higher-tier prerequisites.
 */
export function deallocateTalentNode(
  heroState: HeroSaveState,
  nodeId: string,
): HeroSaveState {
  const node = TALENT_NODES_BY_ID[nodeId];
  if (!node || node.branch !== heroState.activeBranch) {
    return heroState;
  }
  const currentRank = Math.max(0, Math.floor(heroState.allocatedTalents[nodeId] ?? 0));
  if (currentRank <= 0) {
    return heroState;
  }

  const nextAllocated = { ...heroState.allocatedTalents };
  if (currentRank === 1) {
    delete nextAllocated[nodeId];
  } else {
    nextAllocated[nodeId] = currentRank - 1;
  }

  // Verify every remaining invested node in this branch still meets its tier prerequisite
  // (counting points spent in strictly lower tiers).
  const branchNodes = getHeroBranchTalents(node.heroId, heroState.activeBranch);
  for (const other of branchNodes) {
    const rank = nextAllocated[other.id] ?? 0;
    if (rank > 0 && other.pointsRequiredInBranch > 0) {
      let pointsBelow = 0;
      for (const candidate of branchNodes) {
        if (candidate.tier < other.tier) {
          pointsBelow += nextAllocated[candidate.id] ?? 0;
        }
      }
      if (pointsBelow < other.pointsRequiredInBranch) {
        return heroState;
      }
    }
  }

  return {
    ...heroState,
    allocatedTalents: nextAllocated,
  };
}

/**
 * Free respec: clears allocated talents in the hero's active branch (or all if heroId omitted).
 */
export function resetHeroTalents(
  heroState: HeroSaveState,
  heroId?: HeroId,
): HeroSaveState {
  if (!heroId) {
    return {
      ...heroState,
      allocatedTalents: {},
    };
  }
  const branchNodeIds = new Set(
    getHeroBranchTalents(heroId, heroState.activeBranch).map((n) => n.id),
  );
  const nextAllocated: Record<string, number> = {};
  for (const [id, rank] of Object.entries(heroState.allocatedTalents)) {
    if (!branchNodeIds.has(id) && rank > 0) {
      nextAllocated[id] = rank;
    }
  }
  return {
    ...heroState,
    allocatedTalents: nextAllocated,
  };
}

/**
 * Switches a hero's active WoW talent branch (free outside combat).
 * Exclusivity is enforced at stat/combat evaluation time so only the active branch applies.
 */
export function switchHeroBranch(
  heroState: HeroSaveState,
  branch: BranchId,
): HeroSaveState {
  if (heroState.activeBranch === branch) {
    return heroState;
  }
  return {
    ...heroState,
    activeBranch: branch,
  };
}

export function getHeroEquippedItems(
  heroId: HeroId,
  save: SaveDataV1,
): GearItem[] {
  const eq = save.heroes[heroId].equipment;
  const ids = [eq.weaponId, eq.armorId, eq.trinketId].filter(
    (id): id is string => id !== null,
  );
  if (ids.length === 0) return [];
  const byId = new Map(save.inventory.map((item) => [item.id, item]));
  const items: GearItem[] = [];
  for (const id of ids) {
    const found = byId.get(id);
    if (found) items.push(found);
  }
  return items;
}

/**
 * Computes full final stats for a hero, combining:
 * - Hero base stats x Barracks multiplier
 * - Equipped Weapon/Armor/Trinket implicits + affixes
 * - Active 2/3 Gear Set stat bonuses
 * - Active Talent branch stat modifiers (strictly 1 branch active)
 * Formula: StatFinal = (BaseHero * BarracksMult + sumFlat) * (1 + sumPct), 1 STA = 10 HP.
 */
export function computeHeroStats(
  heroId: HeroId,
  save: SaveDataV1,
  referenceFloor?: number,
  referenceEvolution?: number,
): ComputedHeroStats {
  const def = HEROES_BY_ID[heroId];
  const heroState = save.heroes[heroId];
  const floor = Math.max(
    1,
    referenceFloor ?? (save.progression.highestClearedFloor || 1),
  );
  const evolution = normalizeEvolution(
    referenceEvolution ?? save.progression.evolution,
  );
  const barracksMult = getBarracksStatMultiplier(save.castle.barracksLevel);

  const flat: Record<StatKey, number> = {
    attackDamage: 0,
    spellDamage: 0,
    plusHealing: 0,
    stamina: 0,
    attackSpeed: 0,
    castingSpeed: 0,
    armor: 0,
  };
  const pct: Record<StatKey, number> = {
    attackDamage: 0,
    spellDamage: 0,
    plusHealing: 0,
    stamina: 0,
    attackSpeed: 0,
    castingSpeed: 0,
    armor: 0,
  };

  let weaponDamage = 0;
  let gearScore = 0;
  let healingPowerPct = 0;
  let ultGenPct = 0;
  let moveSpeedPct = 0;

  const activeSets: Record<SetId, number> = {
    bastions_aegis: 0,
    sacred_dawn: 0,
    crimson_fang: 0,
    arcane_ash: 0,
    sovereigns_banner: 0,
  };

  const equipped = getHeroEquippedItems(heroId, save);
  for (const item of equipped) {
    gearScore += item.gearScore;
    if (item.setId) {
      activeSets[item.setId] += 1;
    }
    if (item.implicit) {
      if (item.implicit.stat === 'weaponDamage') {
        weaponDamage += item.implicit.value;
      } else if (item.implicit.stat === 'baseArmor') {
        flat.armor += item.implicit.value;
      }
    }
    for (const affix of item.affixes) {
      if (affix.mode === 'flat') {
        flat[affix.stat] += affix.value;
      } else {
        pct[affix.stat] += affix.value;
      }
    }
  }

  // Apply 2-piece Gear Set stat bonuses
  for (const setId of SET_IDS) {
    if (activeSets[setId] >= 2) {
      const setDef = GEAR_SETS_BY_ID[setId];
      for (const mod of setDef.bonus2Modifiers) {
        if (mod.mode === 'flat') {
          flat[mod.stat] += mod.value;
        } else {
          pct[mod.stat] += mod.value;
        }
      }
    }
  }

  // Apply active talent branch passive modifiers ONLY
  const talentRanks: Record<string, number> = {};
  const branchNodes = getHeroBranchTalents(heroId, heroState.activeBranch);
  for (const node of branchNodes) {
    const rank = Math.min(
      node.maxRank,
      Math.max(0, Math.floor(heroState.allocatedTalents[node.id] ?? 0)),
    );
    if (rank <= 0) continue;
    talentRanks[node.id] = rank;
    if (!node.statModifiers) continue;
    const idx = rank - 1;
    if (node.statModifiers.adPct) pct.attackDamage += node.statModifiers.adPct[idx] ?? 0;
    if (node.statModifiers.sdPct) pct.spellDamage += node.statModifiers.sdPct[idx] ?? 0;
    if (node.statModifiers.phPct) pct.plusHealing += node.statModifiers.phPct[idx] ?? 0;
    if (node.statModifiers.staPct) pct.stamina += node.statModifiers.staPct[idx] ?? 0;
    if (node.statModifiers.asPct) pct.attackSpeed += node.statModifiers.asPct[idx] ?? 0;
    if (node.statModifiers.csPct) pct.castingSpeed += node.statModifiers.csPct[idx] ?? 0;
    if (node.statModifiers.armPct) pct.armor += node.statModifiers.armPct[idx] ?? 0;
    if (node.statModifiers.healPct) healingPowerPct += node.statModifiers.healPct[idx] ?? 0;
    if (node.statModifiers.ultGenPct) ultGenPct += node.statModifiers.ultGenPct[idx] ?? 0;
    if (node.statModifiers.moveSpeedPct) {
      moveSpeedPct += node.statModifiers.moveSpeedPct[idx] ?? 0;
    }
  }

  const baseAD = def.baseStats.attackDamage * barracksMult;
  const baseSD = def.baseStats.spellDamage * barracksMult;
  const basePH = def.baseStats.plusHealing * barracksMult;
  const baseSTA = def.baseStats.stamina * barracksMult;
  const baseARM = def.baseStats.armor * barracksMult;

  const attackDamage = Math.max(
    1,
    Math.round((baseAD + flat.attackDamage) * (1 + applySoftPctCap(pct.attackDamage))),
  );
  const spellDamage = Math.max(
    0,
    Math.round((baseSD + flat.spellDamage) * (1 + applySoftPctCap(pct.spellDamage))),
  );
  const plusHealing = Math.max(
    0,
    Math.round((basePH + flat.plusHealing) * (1 + applySoftPctCap(pct.plusHealing))),
  );
  const stamina = Math.max(
    1,
    Math.round((baseSTA + flat.stamina) * (1 + applySoftPctCap(pct.stamina))),
  );
  const maxHp = Math.max(10, Math.round(stamina * HP_PER_STAMINA));
  const armor = Math.max(
    0,
    Math.round((baseARM + flat.armor) * (1 + applySoftPctCap(pct.armor))),
  );
  const armorMitigation = computeArmorMitigation(armor, floor, evolution);

  // Speed rating converts to % bonus with smooth diminishing returns; capped at 3.0x base
  const ratingScale = 50 * getCombatStatScale(floor, evolution);
  const asFromRating =
    flat.attackSpeed > 0
      ? (flat.attackSpeed / (flat.attackSpeed + ratingScale)) * 0.85
      : 0;
  const csFromRating =
    flat.castingSpeed > 0
      ? (flat.castingSpeed / (flat.castingSpeed + ratingScale)) * 0.85
      : 0;

  const asMult = Math.min(MAX_SPEED_MULTIPLIER, 1 + asFromRating + pct.attackSpeed);
  const csMult = Math.min(MAX_SPEED_MULTIPLIER, 1 + csFromRating + pct.castingSpeed);

  const attackSpeed = Number((def.baseStats.attackSpeed * asMult).toFixed(2));
  const castingSpeed = Number((def.baseStats.castingSpeed * csMult).toFixed(2));
  const moveSpeed = Math.round(def.baseStats.moveSpeed * (1 + moveSpeedPct));

  return {
    heroId,
    hp: maxHp,
    maxHp,
    weaponDamage,
    attackDamage,
    spellDamage,
    plusHealing,
    stamina,
    attackSpeed,
    castingSpeed,
    armor,
    armorMitigation,
    moveSpeed,
    attackRange: def.baseStats.attackRange,
    threatMultiplier: def.baseStats.threatMultiplier,
    healingPowerPct,
    ultGenPct,
    gearScore,
    activeSets,
    talentRanks,
    activeBranch: heroState.activeBranch,
  };
}

/**
 * Computes stats for all 5 heroes in the roster.
 */
export function computePartyStats(
  save: SaveDataV1,
  referenceFloor?: number,
  referenceEvolution?: number,
): Record<HeroId, ComputedHeroStats> {
  const result = {} as Record<HeroId, ComputedHeroStats>;
  for (const heroId of HERO_IDS) {
    result[heroId] = computeHeroStats(
      heroId,
      save,
      referenceFloor,
      referenceEvolution,
    );
  }
  return result;
}

/**
 * Sums the Gear Score of the 4 active party members.
 */
export function computePartyGearScore(save: SaveDataV1): number {
  const byId = new Map(save.inventory.map((item) => [item.id, item]));
  let totalGS = 0;
  for (const heroId of save.party.activeHeroIds) {
    const eq = save.heroes[heroId]?.equipment;
    if (!eq) continue;
    for (const itemId of [eq.weaponId, eq.armorId, eq.trinketId]) {
      if (itemId) {
        const item = byId.get(itemId);
        if (item) totalGS += item.gearScore;
      }
    }
  }
  return totalGS;
}
