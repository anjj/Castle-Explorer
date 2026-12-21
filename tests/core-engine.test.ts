import { describe, expect, it } from 'vitest';
import {
  ARMOR_K_BASE,
  ARMOR_K_GROWTH,
  BOSS_FLOOR_SWARM_SCALE,
  BOSS_HP_LATE_RAMP_BONUS,
  CASTLE_BUILDING_IDS,
  CASTLE_BUILDING_LIST,
  ENEMY_ARCHETYPES,
  GEAR_SET_LIST,
  HERO_IDS,
  HERO_LIST,
  HERO_SKINS_BY_HERO,
  HERO_SKIN_IDS,
  MOB_ATK_BASE,
  MOB_ATK_GROWTH,
  MOB_ATK_LATE_RAMP_BONUS,
  MOB_ATK_SCALE_WEIGHT,
  MOB_HP_BASE,
  MOB_HP_GROWTH,
  MOB_HP_SCALE_WEIGHT,
  POTION_LIST,
  RARITY_CONFIG,
  RARITY_ORDER,
  SKIN_THEMES,
  TALENT_NODES,
  TOTAL_ENEMIES_BOSS,
  TOTAL_ENEMIES_STANDARD,
  getArmorKLateRampMult,
  getCombatStatScale,
  getHeroBranchTalents,
  getHeroPortraitPath,
  getHeroSkinDef,
  getHeroSkins,
  getHeroSpritePath,
  getSetByBossFloor,
  getTotalEnemiesForFloor,
  getTotalEnemiesForFloorType,
  getWavesForFloorType,
  isValidHeroSkinId,
} from '../src/data';
import {
  ACTIVE_BOSS_SET_MATERIAL_DROP,
  ARCHETYPE_STAT_POOLS,
  IDLE_BOSS_SET_MATERIAL_DROP,
  ITEM_ARCHETYPES,
  SET_ARCHETYPE_MAP,
  SET_CRAFT_BOSS_MATERIAL_COST,
  addSetMaterials,
  allocateTalentNode,
  applySoftPctCap,
  canAllocateTalentNode,
  canUpgradeBuilding,
  canEvolveDungeon,
  collectIdleLoot,
  computeAllIdleMetrics,
  computeArmorMitigation,
  computeHeroStats,
  computeIdleMetrics,
  computeOfflineProgress,
  computePartyGearScore,
  craftSetItem,
  craftStandardItem,
  createInitialSave,
  deallocateTalentNode,
  evolveDungeon,
  formatDurationShort,
  formatMultiplier,
  formatNumber,
  formatPercent,
  formatTime,
  generateGearItem,
  getBagCapacity,
  getBaseMats,
  getBuildingLevel,
  getBuildingUpgradeCost,
  getBuildingUpgradeSpendMultiplier,
  getCastleUnlockFlags,
  getFloorType,
  getForgeCost,
  getForgeCostSpendMultiplier,
  getForgeRarityWeights,
  getGearReq,
  getMaxPresets,
  getOfflineCapHours,
  getPotionCharges,
  getPotionCooldownMult,
  getPotionPotencyMult,
  getSetCraftCost,
  getSetCraftRarityWeights,
  getSpentTalentPoints,
  getTotalTalentPoints,
  getUnlockedPotions,
  getWingName,
  parseAndValidateSave,
  resetHeroTalents,
  resolveBossRecipeRoll,
  rollActiveCombatRewards,
  salvageItem,
  serializeSave,
  shouldAutoSalvage,
  simulateIdleClears,
  subtractSetMaterial,
  switchHeroBranch,
  upgradeBuilding,
  zeroSetMaterials,
} from '../src/engine';
import { createCombatState } from '../src/engine/combat';
import { useGameStore } from '../src/store/gameStore';
import type {
  BranchId,
  GearSlot,
  ItemArchetype,
  PartyPreset,
  Rarity,
  SaveDataV1,
  SetId,
} from '../src/types/game';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('Static Data Tables (Heroes, 60 Talents, 5 Sets, Castle, Potions, Waves)', () => {
  it('defines all 5 fixed heroes with distinct IDs, genders, roles, branches, and 4 skills', () => {
    expect(HERO_LIST).toHaveLength(5);
    expect(HERO_LIST.map((h) => h.id)).toEqual([
      'valeria',
      'lyra',
      'kael',
      'sylva',
      'morgana',
    ]);
    expect(HERO_LIST.find((h) => h.id === 'kael')?.gender).toBe('M');
    expect(HERO_LIST.filter((h) => h.gender === 'F')).toHaveLength(4);
    for (const hero of HERO_LIST) {
      expect(hero.branches.A.name.length).toBeGreaterThan(0);
      expect(hero.branches.B.name.length).toBeGreaterThan(0);
      expect(Object.keys(hero.skills)).toEqual([
        'basic',
        'skill1',
        'skill2',
        'ultimate',
      ]);
    }
  });

  it('defines all 60 WoW talent nodes cleanly (5 heroes x 2 branches x 6 nodes across 4 tiers)', () => {
    expect(TALENT_NODES).toHaveLength(60);
    const ids = new Set(TALENT_NODES.map((n) => n.id));
    expect(ids.size).toBe(60);

    const branches: BranchId[] = ['A', 'B'];
    for (const heroId of HERO_IDS) {
      for (const branch of branches) {
        const nodes = getHeroBranchTalents(heroId, branch);
        expect(nodes).toHaveLength(6);

        const t1 = nodes.filter((n) => n.tier === 1);
        const t2 = nodes.filter((n) => n.tier === 2);
        const t3 = nodes.filter((n) => n.tier === 3);
        const t4 = nodes.filter((n) => n.tier === 4);

        expect(t1).toHaveLength(2);
        expect(t2).toHaveLength(1);
        expect(t3).toHaveLength(2);
        expect(t4).toHaveLength(1);

        for (const n of t1) {
          expect(n.pointsRequiredInBranch).toBe(0);
          expect(n.maxRank).toBe(3);
        }
        expect(t2[0].pointsRequiredInBranch).toBe(3);
        expect(t2[0].maxRank).toBe(1);
        for (const n of t3) {
          expect(n.pointsRequiredInBranch).toBe(4);
          expect(n.maxRank).toBe(2);
        }
        expect(t4[0].pointsRequiredInBranch).toBe(8);
        expect(t4[0].maxRank).toBe(1);

        // Total ranks per branch = 12 (with 10-point MVP cap forcing choices)
        const totalRanks = nodes.reduce((sum, n) => sum + n.maxRank, 0);
        expect(totalRanks).toBe(12);

        for (const node of nodes) {
          expect(node.descriptionByRank).toHaveLength(node.maxRank);
          if (node.statModifiers) {
            for (const values of Object.values(node.statModifiers)) {
              expect(values).toHaveLength(node.maxRank);
            }
          }
        }
      }
    }
  });

  it('defines all 5 Gear Sets across Floors 10..50 with 2-piece stat modifiers and 3-piece effect IDs', () => {
    expect(GEAR_SET_LIST).toHaveLength(5);
    expect(GEAR_SET_LIST.map((s) => s.bossFloor)).toEqual([10, 20, 30, 40, 50]);
    expect(getSetByBossFloor(10)?.id).toBe('bastions_aegis');
    expect(getSetByBossFloor(10)?.materialName).toBe('Bastion Seal');
    expect(getSetByBossFloor(20)?.id).toBe('sacred_dawn');
    expect(getSetByBossFloor(20)?.materialName).toBe('Dawn Relic');
    expect(getSetByBossFloor(30)?.id).toBe('crimson_fang');
    expect(getSetByBossFloor(30)?.materialName).toBe('Crimson Trophy');
    expect(getSetByBossFloor(40)?.id).toBe('arcane_ash');
    expect(getSetByBossFloor(40)?.materialName).toBe('Ash Ember');
    expect(getSetByBossFloor(50)?.id).toBe('sovereigns_banner');
    expect(getSetByBossFloor(50)?.materialName).toBe('Sovereign Crest');
    expect(getSetByBossFloor(15)).toBeNull();

    for (const setDef of GEAR_SET_LIST) {
      expect(setDef.bonus2Modifiers.length).toBeGreaterThanOrEqual(2);
      expect(setDef.bonus3EffectId.length).toBeGreaterThan(0);
    }
  });

  it('defines 4 Castle buildings, 3 Potions, and strictly 75/75/100-enemy wave schedules (10/10/12 waves) for all floor types', () => {
    expect(CASTLE_BUILDING_LIST).toHaveLength(4);
    expect(POTION_LIST).toHaveLength(3);
    expect(POTION_LIST.map((p) => p.baseCooldownSec)).toEqual([18, 22, 25]);

    expect(TOTAL_ENEMIES_STANDARD).toBe(75);
    expect(TOTAL_ENEMIES_BOSS).toBe(100);
    expect(getTotalEnemiesForFloorType('standard')).toBe(75);
    expect(getTotalEnemiesForFloorType('vanguard')).toBe(75);
    expect(getTotalEnemiesForFloorType('boss')).toBe(100);
    expect(getTotalEnemiesForFloor(1)).toBe(75);
    expect(getTotalEnemiesForFloor(5)).toBe(75);
    expect(getTotalEnemiesForFloor(10)).toBe(100);
    expect(getTotalEnemiesForFloor(20)).toBe(100);

    const expectedByType = {
      standard: {
        waveCount: 10,
        lastTimeSec: 165,
        total: 75,
        normals: 68,
        melee: 45,
        ranged: 23,
        elites: 6,
        bossKind: 'boss' as const,
      },
      vanguard: {
        waveCount: 10,
        lastTimeSec: 165,
        total: 75,
        normals: 66,
        melee: 44,
        ranged: 22,
        elites: 8,
        bossKind: 'boss' as const,
      },
      boss: {
        waveCount: 12,
        lastTimeSec: 168,
        total: 100,
        normals: 89,
        melee: 56,
        ranged: 33,
        elites: 10,
        bossKind: 'great_boss' as const,
      },
    };

    for (const floorType of ['standard', 'vanguard', 'boss'] as const) {
      const exp = expectedByType[floorType];
      const waves = getWavesForFloorType(floorType);
      expect(waves).toHaveLength(exp.waveCount);
      expect(waves[0].timeSec).toBe(0);
      expect(waves[waves.length - 1].timeSec).toBe(exp.lastTimeSec);

      let total = 0;
      let melee = 0;
      let ranged = 0;
      let elites = 0;
      let bosses = 0;
      for (let i = 0; i < waves.length; i += 1) {
        const w = waves[i];
        expect(w.waveNumber).toBe(i + 1);
        if (i > 0) {
          expect(w.timeSec).toBeGreaterThan(waves[i - 1].timeSec);
        }
        expect(w.timeSec).toBeLessThan(180);
        for (const e of w.entries) {
          total += e.count;
          if (e.kind === 'normal_melee') melee += e.count;
          if (e.kind === 'normal_ranged') ranged += e.count;
          if (e.kind === 'elite') elites += e.count;
          if (e.kind === exp.bossKind) bosses += e.count;
        }
      }
      expect(total).toBe(exp.total);
      expect(total).toBe(getTotalEnemiesForFloorType(floorType));
      expect(melee).toBe(exp.melee);
      expect(ranged).toBe(exp.ranged);
      expect(melee + ranged).toBe(exp.normals);
      expect(elites).toBe(exp.elites);
      expect(bosses).toBe(1);
    }
  });
});

describe('Item Generation, Rarity Rules, Salvage & Gear Score Calibration', () => {
  it('enforces exact slot implicit rules, archetype purity, and affix counts across all 4 rarities', () => {
    const rng = createSeededRng(42);
    const slots: GearSlot[] = ['weapon', 'armor', 'trinket'];

    for (const slot of slots) {
      for (const rarity of RARITY_ORDER) {
        const expectedAffixes = RARITY_CONFIG[rarity].affixCount;
        for (let trial = 0; trial < 20; trial += 1) {
          const item = generateGearItem({ iLvl: 15, slot, rarity, rng });
          expect(item.archetype).toBeDefined();
          expect(ITEM_ARCHETYPES).toContain(item.archetype);
          expect(item.affixes).toHaveLength(expectedAffixes);

          const pool = ARCHETYPE_STAT_POOLS[item.archetype!];
          for (const affix of item.affixes) {
            expect(pool.allowed).toContain(affix.stat);
            expect(pool.forbidden).not.toContain(affix.stat);
          }

          if (slot === 'weapon') {
            expect(item.implicit?.stat).toBe('weaponDamage');
            expect(item.implicit!.value).toBeGreaterThan(0);
            // Weapon never duplicates a (stat, mode) pair even at Mystic (5 affixes from 6 pairs)
            const pairKeys = item.affixes.map((a) => `${a.stat}:${a.mode}`);
            expect(new Set(pairKeys).size).toBe(pairKeys.length);
            expect(item.affixes.some((a) => pool.primary.includes(a.stat))).toBe(true);
          } else if (slot === 'armor') {
            expect(item.implicit?.stat).toBe('baseArmor');
            expect(item.implicit!.value).toBeGreaterThan(0);
            // Armor never duplicates a (stat, mode) pair even at Mystic (5 affixes from 6 pairs)
            const pairKeys = item.affixes.map((a) => `${a.stat}:${a.mode}`);
            expect(new Set(pairKeys).size).toBe(pairKeys.length);
            expect(item.affixes.some((a) => pool.primary.includes(a.stat))).toBe(true);
          } else {
            // Trinket: NO implicit, mixed flat & pct affixes from archetype's 6 (stat, mode) pairs
            expect(item.implicit).toBeUndefined();
            const pairKeys = item.affixes.map((a) => `${a.stat}:${a.mode}`);
            expect(new Set(pairKeys).size).toBe(pairKeys.length);
            expect(item.affixes.some((a) => pool.primary.includes(a.stat))).toBe(true);
            for (const affix of item.affixes) {
              if (affix.mode === 'pct') {
                expect(affix.value).toBeGreaterThanOrEqual(0.07);
              } else {
                expect(affix.value).toBeGreaterThanOrEqual(1);
              }
            }
            if (rarity === 'legendary' || rarity === 'mystic') {
              // With only 3 allowed stats per mode, 4-5 affixes always contain both flat and pct
              expect(item.affixes.some((a) => a.mode === 'flat')).toBe(true);
              expect(item.affixes.some((a) => a.mode === 'pct')).toBe(true);
            }
          }
        }
      }
    }
  });

  it('strictly enforces archetype stat segregation across 480+ randomized items and all 5 Gear Sets', () => {
    const rng = createSeededRng(2026);
    const slots: GearSlot[] = ['weapon', 'armor', 'trinket'];

    const forbiddenByArchetype: Record<ItemArchetype, readonly string[]> = {
      tank: ['spellDamage', 'plusHealing', 'attackSpeed', 'castingSpeed'],
      melee: ['spellDamage', 'plusHealing', 'armor', 'castingSpeed'],
      ranged: ['spellDamage', 'plusHealing', 'armor', 'castingSpeed'],
      caster: ['attackDamage', 'plusHealing', 'armor', 'attackSpeed'],
      healer: ['attackDamage', 'spellDamage', 'armor', 'attackSpeed'],
    };

    // 5 archetypes x 3 slots x 4 rarities x 10 trials = 600 targeted archetype rolls
    for (const archetype of ITEM_ARCHETYPES) {
      const pool = ARCHETYPE_STAT_POOLS[archetype];
      const forbidden = forbiddenByArchetype[archetype];
      expect(pool.forbidden).toEqual(forbidden);

      for (const slot of slots) {
        for (const rarity of RARITY_ORDER) {
          for (let trial = 0; trial < 10; trial += 1) {
            const item = generateGearItem({
              iLvl: 20,
              slot,
              rarity,
              archetype,
              rng,
            });
            expect(item.archetype).toBe(archetype);
            expect(item.affixes).toHaveLength(RARITY_CONFIG[rarity].affixCount);

            for (const affix of item.affixes) {
              expect(pool.allowed).toContain(affix.stat);
              expect(forbidden).not.toContain(affix.stat);
            }

            const pairKeys = item.affixes.map((a) => `${a.stat}:${a.mode}`);
            expect(new Set(pairKeys).size).toBe(pairKeys.length);
            expect(item.affixes.some((a) => pool.primary.includes(a.stat))).toBe(true);
          }
        }
      }
    }

    // 250 random-archetype drops: must hit all 5 archetypes and stay 100% pure per item
    const rolledCounts: Record<ItemArchetype, number> = {
      tank: 0,
      healer: 0,
      melee: 0,
      ranged: 0,
      caster: 0,
    };
    for (let i = 0; i < 250; i += 1) {
      const item = generateGearItem({ iLvl: 30, rng });
      expect(item.archetype).toBeDefined();
      const arch = item.archetype!;
      rolledCounts[arch] += 1;
      const pool = ARCHETYPE_STAT_POOLS[arch];
      for (const affix of item.affixes) {
        expect(pool.allowed).toContain(affix.stat);
        expect(forbiddenByArchetype[arch]).not.toContain(affix.stat);
      }
    }
    for (const arch of ITEM_ARCHETYPES) {
      expect(rolledCounts[arch]).toBeGreaterThan(20);
    }

    // Single-class bound Gear Sets strictly roll their matching archetype & stat pool
    const boundSets: Array<{ setId: SetId; expected: ItemArchetype }> = [
      { setId: 'bastions_aegis', expected: 'tank' },
      { setId: 'sacred_dawn', expected: 'healer' },
      { setId: 'arcane_ash', expected: 'caster' },
    ];
    for (const { setId, expected } of boundSets) {
      expect(SET_ARCHETYPE_MAP[setId]).toBe(expected);
      const pool = ARCHETYPE_STAT_POOLS[expected];
      for (const slot of slots) {
        for (const rarity of ['epic', 'legendary', 'mystic'] as const) {
          for (let trial = 0; trial < 5; trial += 1) {
            const setItem = generateGearItem({ iLvl: 25, slot, rarity, setId, rng });
            expect(setItem.setId).toBe(setId);
            expect(setItem.archetype).toBe(expected);
            for (const affix of setItem.affixes) {
              expect(pool.allowed).toContain(affix.stat);
              expect(forbiddenByArchetype[expected]).not.toContain(affix.stat);
            }
          }
        }
      }
    }

    // Dual-class DPS set `crimson_fang` rolls exclusively melee or ranged cleanly
    expect(SET_ARCHETYPE_MAP.crimson_fang).toBeUndefined();
    const crimsonSeen = new Set<ItemArchetype>();
    for (let trial = 0; trial < 30; trial += 1) {
      const slot = slots[trial % slots.length];
      const rarity = (['epic', 'legendary', 'mystic'] as const)[trial % 3];
      const cfItem = generateGearItem({
        iLvl: 30,
        slot,
        rarity,
        setId: 'crimson_fang',
        rng,
      });
      expect(['melee', 'ranged']).toContain(cfItem.archetype);
      crimsonSeen.add(cfItem.archetype!);
      const pool = ARCHETYPE_STAT_POOLS[cfItem.archetype!];
      for (const affix of cfItem.affixes) {
        expect(pool.allowed).toContain(affix.stat);
        expect(forbiddenByArchetype[cfItem.archetype!]).not.toContain(affix.stat);
      }
    }
    expect(crimsonSeen.size).toBe(2);

    // Flex set `sovereigns_banner` rolls any of the 5 archetypes cleanly and stays 100% pure to it
    expect(SET_ARCHETYPE_MAP.sovereigns_banner).toBeUndefined();
    const flexSeen = new Set<ItemArchetype>();
    for (let trial = 0; trial < 60; trial += 1) {
      const slot = slots[trial % slots.length];
      const rarity = (['epic', 'legendary', 'mystic'] as const)[trial % 3];
      const flexItem = generateGearItem({
        iLvl: 50,
        slot,
        rarity,
        setId: 'sovereigns_banner',
        rng,
      });
      expect(flexItem.archetype).toBeDefined();
      const arch = flexItem.archetype!;
      flexSeen.add(arch);
      const pool = ARCHETYPE_STAT_POOLS[arch];
      for (const affix of flexItem.affixes) {
        expect(pool.allowed).toContain(affix.stat);
        expect(forbiddenByArchetype[arch]).not.toContain(affix.stat);
      }
    }
    expect(flexSeen.size).toBe(5);
  });

  it('tags starter gear with each hero matching archetype and pure archetype affixes', () => {
    const save = createInitialSave(1_700_000_000_000);
    const expectedArchetypeByHero: Record<(typeof HERO_IDS)[number], ItemArchetype> = {
      valeria: 'tank',
      lyra: 'healer',
      kael: 'melee',
      sylva: 'ranged',
      morgana: 'caster',
    };

    for (const heroId of HERO_IDS) {
      const expectedArch = expectedArchetypeByHero[heroId];
      const pool = ARCHETYPE_STAT_POOLS[expectedArch];
      const eq = save.heroes[heroId].equipment;
      const weapon = save.inventory.find((i) => i.id === eq.weaponId);
      const armor = save.inventory.find((i) => i.id === eq.armorId);

      expect(weapon?.archetype).toBe(expectedArch);
      expect(armor?.archetype).toBe(expectedArch);
      for (const item of [weapon!, armor!]) {
        for (const affix of item.affixes) {
          expect(pool.allowed).toContain(affix.stat);
          expect(pool.forbidden).not.toContain(affix.stat);
        }
      }
    }
  });

  it('calibrates Starter Party GS to ~100 === GearReq(1) and aligns Floor N gear with GearReq(N) up to Floor 50', () => {
    const initial = createInitialSave(1_700_000_000_000);
    const starterGS = computePartyGearScore(initial);
    expect(starterGS).toBe(100);
    expect(starterGS).toBe(getGearReq(1));

    // Check Floor 1, 10, 20, 30, 50 alignment for a 4-hero party equipped with 12 Blue items at iLvl L
    for (const floor of [1, 10, 20, 30, 50]) {
      const save = createInitialSave(1_700_000_000_000);
      save.inventory = [];
      for (const heroId of save.party.activeHeroIds) {
        const w = generateGearItem({
          iLvl: floor,
          slot: 'weapon',
          rarity: 'blue',
          rollQualityOverride: 1.0,
          id: `${heroId}_w_${floor}`,
        });
        const a = generateGearItem({
          iLvl: floor,
          slot: 'armor',
          rarity: 'blue',
          rollQualityOverride: 1.0,
          id: `${heroId}_a_${floor}`,
        });
        const t = generateGearItem({
          iLvl: floor,
          slot: 'trinket',
          rarity: 'blue',
          rollQualityOverride: 1.0,
          id: `${heroId}_t_${floor}`,
        });
        save.inventory.push(w, a, t);
        save.heroes[heroId].equipment = {
          weaponId: w.id,
          armorId: a.id,
          trinketId: t.id,
        };
      }

      const partyGS = computePartyGearScore(save);
      const req = getGearReq(floor);
      const ratio = partyGS / req;
      // 12 Blue items at iLvl L should sit cleanly around 1.44x GearReq(L) across the entire infinite curve
      expect(ratio).toBeGreaterThan(1.35);
      expect(ratio).toBeLessThan(1.55);
    }
  });

  it('returns ~35-45% of base iLvl 1 Forge craft cost on Salvage, prevents exploit loops at high levels, and adds +10% at Blacksmith Lv 10', () => {
    // Starter iLvl 1 calibration: salvage stays ~35-45% of base Forge cost
    const blue1 = generateGearItem({ iLvl: 1, slot: 'weapon', rarity: 'blue' });
    const epic1 = generateGearItem({ iLvl: 1, slot: 'armor', rarity: 'epic' });
    const leg1 = generateGearItem({ iLvl: 1, slot: 'trinket', rarity: 'legendary' });

    const stdCost1 = getForgeCost('standard', 1, 1);
    const refCost1 = getForgeCost('refined', 1, 1);
    const mstCost1 = getForgeCost('master', 1, 1);

    const blueSalvage1 = salvageItem(blue1, 1);
    const epicSalvage1 = salvageItem(epic1, 1);
    const legSalvage1 = salvageItem(leg1, 1);

    expect(blueSalvage1.ironShards / stdCost1.ironShards).toBeGreaterThanOrEqual(0.35);
    expect(blueSalvage1.ironShards / stdCost1.ironShards).toBeLessThanOrEqual(0.45);
    expect(epicSalvage1.arcaneDust / refCost1.arcaneDust).toBeGreaterThanOrEqual(0.35);
    expect(epicSalvage1.arcaneDust / refCost1.arcaneDust).toBeLessThanOrEqual(0.45);
    expect(legSalvage1.starCores / mstCost1.starCores).toBeGreaterThanOrEqual(0.35);
    expect(legSalvage1.starCores / mstCost1.starCores).toBeLessThanOrEqual(0.45);

    // Higher iLvl: salvage scales with baseMats and gains +10% at Blacksmith Lv 10,
    // yet remains strictly below escalated Forge costs even for Mystic at Blacksmith Lv 40 (max -35% discount)
    const iLvl = 20;
    const blue20 = generateGearItem({ iLvl, slot: 'weapon', rarity: 'blue' });
    const blueSalvage20 = salvageItem(blue20, 1);
    const lv10Salvage = salvageItem(blue20, 10);
    expect(blueSalvage20.ironShards).toBeGreaterThan(blueSalvage1.ironShards);
    expect(lv10Salvage.ironShards).toBeGreaterThan(blueSalvage20.ironShards);

    const mystic20 = generateGearItem({ iLvl, slot: 'weapon', rarity: 'mystic' });
    const mysticSalvageLv40 = salvageItem(mystic20, 40);
    const mstCostLv40 = getForgeCost('master', iLvl, 40);
    expect(mysticSalvageLv40.arcaneDust).toBeLessThan(mstCostLv40.arcaneDust);
    expect(mysticSalvageLv40.starCores).toBeLessThan(mstCostLv40.starCores);
  });
});

describe('Hero Stats, Barracks, Gear Sets & WoW Talent Rules', () => {
  it('applies Barracks scaling, 1 STA = 10 HP, armor mitigation, 2-piece Set bonus, and active branch exclusivity', () => {
    const save = createInitialSave(1_700_000_000_000);
    const baseValeria = computeHeroStats('valeria', save, 1);
    expect(baseValeria.maxHp).toBe(baseValeria.stamina * 10);
    expect(baseValeria.weaponDamage).toBeGreaterThan(0);
    expect(baseValeria.armorMitigation).toBeCloseTo(
      computeArmorMitigation(baseValeria.armor, 1),
      6,
    );

    // Squished armor mitigation curve k = 42 * getCombatStatScale * getArmorKLateRampMult stays honest across high floors & evolutions
    expect(ARMOR_K_BASE).toBe(42);
    expect(ARMOR_K_GROWTH).toBe(1.1);
    expect(computeArmorMitigation(42, 1)).toBeCloseTo(0.5, 5);
    expect(
      computeArmorMitigation(
        42 * getCombatStatScale(8) * getArmorKLateRampMult(8),
        8,
      ),
    ).toBeCloseTo(0.5, 5);
    expect(
      computeArmorMitigation(
        42 * getCombatStatScale(20) * getArmorKLateRampMult(20),
        20,
      ),
    ).toBeCloseTo(0.5, 5);
    expect(computeArmorMitigation(100, 20)).toBeLessThan(0.25);

    // At extreme evolution (Floor 50 +40), matching-scale tank armor stays honest instead of collapsing to 0%
    const k50Evo40 = 42 * getCombatStatScale(50, 40) * getArmorKLateRampMult(50, 40);
    expect(computeArmorMitigation(k50Evo40, 50, 40)).toBeCloseTo(0.5, 5);

    // Calibrated enemy scaling constants & archetypes parity with combat-engine (#109)
    expect(MOB_HP_BASE).toBe(95);
    expect(MOB_HP_GROWTH).toBe(1.1);
    expect(MOB_HP_SCALE_WEIGHT).toBe(0.72);
    expect(BOSS_HP_LATE_RAMP_BONUS).toBe(0.85);
    expect(MOB_ATK_BASE).toBe(17);
    expect(MOB_ATK_GROWTH).toBe(1.1);
    expect(MOB_ATK_SCALE_WEIGHT).toBe(0.56);
    expect(MOB_ATK_LATE_RAMP_BONUS).toBe(0.8);
    expect(BOSS_FLOOR_SWARM_SCALE).toBe(0.84);
    expect(ENEMY_ARCHETYPES.normal_melee).toMatchObject({
      hpMult: 0.92,
      atkMult: 0.92,
      armorBase: 5,
    });
    expect(ENEMY_ARCHETYPES.normal_ranged).toMatchObject({
      hpMult: 0.74,
      atkMult: 0.84,
      armorBase: 3,
    });
    expect(ENEMY_ARCHETYPES.elite).toMatchObject({
      hpMult: 5.0,
      atkMult: 1.75,
      armorBase: 10,
    });
    expect(ENEMY_ARCHETYPES.boss).toMatchObject({
      hpMult: 36.0,
      atkMult: 3.0,
      armorBase: 15,
    });
    expect(ENEMY_ARCHETYPES.great_boss).toMatchObject({
      hpMult: 40.0,
      atkMult: 3.15,
      armorBase: 18,
    });

    // Upgrade Barracks to Lv 6 (+20% base stats)
    save.castle.barracksLevel = 6;
    const trainedValeria = computeHeroStats('valeria', save, 1);
    expect(trainedValeria.stamina).toBeGreaterThan(baseValeria.stamina);
    expect(trainedValeria.armor).toBeGreaterThan(baseValeria.armor);

    // Equip 2 pieces of Bastion's Aegis (+20% Armor, +15% Stamina)
    const setWeapon = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'epic',
      setId: 'bastions_aegis',
      forcedAffixes: [
        { stat: 'attackDamage', mode: 'flat', value: 20 },
        { stat: 'stamina', mode: 'flat', value: 15 },
        { stat: 'armor', mode: 'flat', value: 15 },
      ],
    });
    const setArmor = generateGearItem({
      iLvl: 10,
      slot: 'armor',
      rarity: 'epic',
      setId: 'bastions_aegis',
      forcedAffixes: [
        { stat: 'attackDamage', mode: 'flat', value: 10 },
        { stat: 'stamina', mode: 'flat', value: 15 },
        { stat: 'armor', mode: 'flat', value: 20 },
      ],
    });
    save.inventory.push(setWeapon, setArmor);
    save.heroes.valeria.equipment.weaponId = setWeapon.id;
    save.heroes.valeria.equipment.armorId = setArmor.id;

    const withSet = computeHeroStats('valeria', save, 10);
    expect(withSet.activeSets.bastions_aegis).toBe(2);

    // Compare against identical items without setId to isolate 2-piece bonus
    const cloneSave: SaveDataV1 = structuredClone(save);
    for (const item of cloneSave.inventory) {
      if (item.id === setWeapon.id || item.id === setArmor.id) {
        delete item.setId;
      }
    }
    const withoutSet = computeHeroStats('valeria', cloneSave, 10);
    expect(withSet.armor).toBeGreaterThan(withoutSet.armor);
    expect(withSet.stamina).toBeGreaterThan(withoutSet.stamina);

    // Talent points budget & strict tier gating + branch exclusivity
    expect(getTotalTalentPoints(0, 1)).toBe(0);
    expect(getTotalTalentPoints(1, 1)).toBe(1);
    expect(getTotalTalentPoints(30, 16)).toBe(10);

    let valState = save.heroes.valeria;
    // Cannot allocate Tier 2 before spending 3 pts in Tier 1
    expect(canAllocateTalentNode('val_a_2', valState, 10).allowed).toBe(false);

    valState = allocateTalentNode(valState, 'val_a_1a', 10);
    valState = allocateTalentNode(valState, 'val_a_1a', 10);
    valState = allocateTalentNode(valState, 'val_a_1a', 10);
    expect(getSpentTalentPoints(valState.allocatedTalents, 'valeria', 'A')).toBe(3);

    // Now Tier 2 unlocks!
    expect(canAllocateTalentNode('val_a_2', valState, 10).allowed).toBe(true);
    valState = allocateTalentNode(valState, 'val_a_2', 10);
    expect(getSpentTalentPoints(valState.allocatedTalents, 'valeria', 'A')).toBe(4);

    // Cannot deallocate T1 point while T2 depends on 3 pts in T1
    const triedDealloc = deallocateTalentNode(valState, 'val_a_1a');
    expect(triedDealloc.allocatedTalents.val_a_1a).toBe(3);

    // Allocate up to 8 pts to unlock Tier 4 Capstone
    valState = allocateTalentNode(valState, 'val_a_1b', 10);
    valState = allocateTalentNode(valState, 'val_a_1b', 10);
    valState = allocateTalentNode(valState, 'val_a_3a', 10);
    valState = allocateTalentNode(valState, 'val_a_3a', 10);
    expect(canAllocateTalentNode('val_a_4', valState, 10).allowed).toBe(true);
    valState = allocateTalentNode(valState, 'val_a_4', 10);

    save.heroes.valeria = valState;
    const branchAStats = computeHeroStats('valeria', save, 10);
    expect(branchAStats.talentRanks.val_a_4).toBe(1);
    expect(branchAStats.armor).toBeGreaterThan(withSet.armor); // +24% Steel Skin

    // Switch to Branch B -> Branch A bonuses must NOT apply!
    save.heroes.valeria = switchHeroBranch(valState, 'B');
    const branchBStats = computeHeroStats('valeria', save, 10);
    expect(branchBStats.activeBranch).toBe('B');
    expect(branchBStats.talentRanks.val_a_4).toBeUndefined();
    expect(branchBStats.armor).toBe(withSet.armor);

    // Free respec clears active branch
    save.heroes.valeria = switchHeroBranch(save.heroes.valeria, 'A');
    save.heroes.valeria = resetHeroTalents(save.heroes.valeria, 'valeria');
    expect(
      getSpentTalentPoints(save.heroes.valeria.allocatedTalents, 'valeria', 'A'),
    ).toBe(0);
  });
});

describe('Idle Clear Speed, Sweet Spot, Offline Catch-up & Boss x10 Recipe Pity', () => {
  it('matches docs/03 scaling reference table and Wing name cycles', () => {
    expect(getGearReq(1)).toBe(100);
    expect(getGearReq(5)).toBe(146);
    expect(getGearReq(10)).toBe(236);
    expect(getGearReq(20)).toBe(612);
    expect(getGearReq(30)).toBe(1586);
    expect(getGearReq(50)).toBe(10672);
    expect(formatNumber(getGearReq(50))).toBe('10.7K');

    expect(getBaseMats(1)).toBe(10);
    expect(getBaseMats(10)).toBe(15);
    expect(getBaseMats(50, 0)).toBe(35);
    expect(getBaseMats(1, 1)).toBe(36);
    expect(getBaseMats(50, 2)).toBe(87);
    expect(getBaseMats(50, 50)).toBe(1335);
    expect(getBaseMats(50, 50)).toBeLessThan(5000);

    expect(getFloorType(1)).toBe('standard');
    expect(getFloorType(5)).toBe('vanguard');
    expect(getFloorType(10)).toBe('boss');

    expect(getWingName(1)).toBe('Catacombs');
    expect(getWingName(10)).toBe('Catacombs');
    expect(getWingName(11)).toBe('Garrison');
    expect(getWingName(21)).toBe('Arcane Spire');
    expect(getWingName(31)).toBe('Blood Crypt');
    expect(getWingName(41)).toBe('Obsidian Keep');
    expect(getWingName(51)).toBe('Catacombs II');
    expect(getWingName(101)).toBe('Catacombs III');
  });

  it('computes Idle Clear Speed with clamp [0.4, 6.0] and identifies a true mid-tier Sweet Spot', () => {
    // At R=1.0, Vault Lv 1 -> 180s clear, 20 clears/h
    const m1 = computeIdleMetrics(100, 1, 1);
    expect(m1.powerRatio).toBeCloseTo(1.0, 5);
    expect(m1.speedFactor).toBeCloseTo(1.0, 5);
    expect(m1.clearTimeSec).toBeCloseTo(180, 5);
    expect(m1.clearsPerHour).toBeCloseTo(20, 5);

    // Floor clamp min (0.4x -> 450s) and max (6.0x -> 30s)
    const slow = computeIdleMetrics(10, 10, 1);
    expect(slow.speedFactor).toBeCloseTo(0.4, 5);
    expect(slow.clearTimeSec).toBeCloseTo(450, 5);

    const capped = computeIdleMetrics(100_000, 1, 1);
    expect(capped.speedFactor).toBeCloseTo(6.0, 5);
    expect(capped.clearTimeSec).toBeCloseTo(30, 5);

    // Mid-game sweet spot test: PartyGS = getGearReq(20) (just cleared Floor 20)
    // Should peak strictly below Floor 20 and above Floor 1!
    const all = computeAllIdleMetrics(getGearReq(20), 20, 1);
    const sweetSpots = all.filter((m) => m.isSweetSpot);
    expect(sweetSpots).toHaveLength(1);
    expect(sweetSpots[0].floor).toBeGreaterThan(1);
    expect(sweetSpots[0].floor).toBeLessThanOrEqual(20);
  });

  it('guarantees Boss x10 Recipe drop via Pity within 4 Active clears and 13 Idle clears', () => {
    const worstLuck = () => 0.999;

    // Active mode: 25% base / +25 pity -> unlocks on 4th clear
    let pity: Record<string, number> = {};
    const unlocked: ('bastions_aegis')[] = [];
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = resolveBossRecipeRoll(10, 'active', unlocked, pity, worstLuck);
      if (attempt < 4) {
        expect(res.unlocked).toBeNull();
        expect(res.pityAfter).toBe(attempt * 25);
        pity = { ...pity, bastions_aegis: res.pityAfter };
      } else {
        expect(res.unlocked).toBe('bastions_aegis');
        expect(res.pityAfter).toBe(100);
      }
    }

    // Idle mode: 8% base / +8 pity -> unlocks on 13th clear
    let idlePity: Record<string, number> = {};
    for (let attempt = 1; attempt <= 13; attempt += 1) {
      const res = resolveBossRecipeRoll(20, 'idle', [], idlePity, worstLuck);
      if (attempt < 13) {
        expect(res.unlocked).toBeNull();
        expect(res.pityAfter).toBe(attempt * 8);
        idlePity = { ...idlePity, sacred_dawn: res.pityAfter };
      } else {
        expect(res.unlocked).toBe('sacred_dawn');
        expect(res.pityAfter).toBe(100);
      }
    }
  });

  it('enforces Offline cap (4h -> 24h), simulates clears, and collects idle loot cleanly', () => {
    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0);
    save.progression.highestClearedFloor = 5;
    save.progression.activeIdleFloor = 1;

    // Away for 10 hours with Vault Lv 1 (6h cap)
    const tenHoursLater = t0 + 10 * 3600 * 1000;
    const offline = computeOfflineProgress(save, tenHoursLater, createSeededRng(7));
    expect(offline).not.toBeNull();
    expect(offline!.summary.offlineCapSec).toBe(6 * 3600);
    expect(offline!.summary.effectiveSec).toBe(6 * 3600);
    // At R=1.0 -> 180s/clear -> 6h = 120 clears!
    expect(offline!.summary.clears).toBe(120);
    // With 35% Idle item drop rate, items kept are far fewer than 120 clears and within 60-slot bag cap
    expect(offline!.summary.itemsKept.length).toBeGreaterThan(0);
    expect(offline!.summary.itemsKept.length).toBeLessThan(offline!.summary.clears);
    expect(offline!.summary.itemsKept.length).toBeLessThanOrEqual(60);

    const collected = collectIdleLoot(offline!.nextSave);
    expect(collected.pendingIdleLoot.clears).toBe(0);
    expect(collected.materials.ironShards).toBeGreaterThan(save.materials.ironShards);
    expect(collected.inventory.length).toBe(
      save.inventory.length + offline!.summary.itemsKept.length,
    );

    // Overflow salvage still protects bag capacity when free slots are tight
    const tightSave = createInitialSave(t0);
    tightSave.progression.highestClearedFloor = 5;
    tightSave.progression.activeIdleFloor = 1;
    for (let k = 0; k < 58; k += 1) {
      tightSave.inventory.push(generateGearItem({ iLvl: 1, slot: 'trinket', rarity: 'blue', id: `filler_${k}` }));
    }
    const overflowOffline = computeOfflineProgress(tightSave, tenHoursLater, createSeededRng(7));
    expect(overflowOffline).not.toBeNull();
    expect(overflowOffline!.summary.itemsKept.length).toBeLessThanOrEqual(2);
    expect(overflowOffline!.summary.bagOverflowSalvagedCount).toBeGreaterThan(0);
  });

  it('awards First Clear bonuses, guaranteed Floor 1 Trinket, Talent Point milestones, and unlocks Idle Floor 1', () => {
    const save = createInitialSave(1_700_000_000_000);
    const { rewards, nextSave } = rollActiveCombatRewards(
      save,
      1,
      createSeededRng(11),
    );
    expect(rewards.isFirstClear).toBe(true);
    expect(rewards.talentPointEarned).toBe(true);
    expect(rewards.items.some((i) => i.slot === 'trinket')).toBe(true);
    expect(nextSave.progression.highestClearedFloor).toBe(1);
    expect(nextSave.progression.activeIdleFloor).toBe(1);
  });

  it('drops Boss Set Materials strictly on matching Boss floors ONLY after recipe unlock (+3 Active / +1 Idle)', () => {
    const worstLuck = () => 0.999;

    // 1. Active Floor 10 BEFORE recipe unlock -> 0 Bastion Seal, including on the clear that unlocks the recipe
    let activeSave = createInitialSave(1_700_000_000_000);
    activeSave.progression.highestClearedFloor = 10;
    for (let clear = 1; clear <= 4; clear += 1) {
      const res = rollActiveCombatRewards(activeSave, 10, worstLuck);
      expect(res.rewards.setMaterials).toEqual(zeroSetMaterials());
      expect(res.nextSave.setMaterials).toEqual(zeroSetMaterials());
      if (clear < 4) {
        expect(res.rewards.recipeUnlocked).toBeNull();
      } else {
        expect(res.rewards.recipeUnlocked).toBe('bastions_aegis');
      }
      activeSave = res.nextSave;
    }

    // 2. Active Floor 10 AFTER recipe unlock -> +3 Bastion Seal per clear, other set materials stay 0
    const postUnlockActive = rollActiveCombatRewards(activeSave, 10, worstLuck);
    expect(postUnlockActive.rewards.recipeUnlocked).toBeNull();
    expect(postUnlockActive.rewards.setMaterials.bastions_aegis).toBe(
      ACTIVE_BOSS_SET_MATERIAL_DROP,
    );
    expect(postUnlockActive.rewards.setMaterials.sacred_dawn).toBe(0);
    expect(postUnlockActive.nextSave.setMaterials.bastions_aegis).toBe(3);

    // 3. Active Floor 20 drops sacred_dawn ONLY after sacred_dawn is unlocked (never bastions_aegis)
    const f20Locked = rollActiveCombatRewards(postUnlockActive.nextSave, 20, worstLuck);
    expect(f20Locked.rewards.setMaterials).toEqual(zeroSetMaterials());
    expect(f20Locked.nextSave.setMaterials.bastions_aegis).toBe(3);
    expect(f20Locked.nextSave.setMaterials.sacred_dawn).toBe(0);

    const f20UnlockedSave = structuredClone(f20Locked.nextSave);
    f20UnlockedSave.progression.unlockedSetRecipes.push('sacred_dawn');
    const f20PostUnlock = rollActiveCombatRewards(f20UnlockedSave, 20, worstLuck);
    expect(f20PostUnlock.rewards.setMaterials.sacred_dawn).toBe(
      ACTIVE_BOSS_SET_MATERIAL_DROP,
    );
    expect(f20PostUnlock.rewards.setMaterials.bastions_aegis).toBe(0);
    expect(f20PostUnlock.nextSave.setMaterials.bastions_aegis).toBe(3);
    expect(f20PostUnlock.nextSave.setMaterials.sacred_dawn).toBe(3);

    // 4. Idle Floor 10: 13 clears unlock recipe via pity with 0 Bastion Seals; clears 14..16 yield +1 each = 3
    const idleSave = createInitialSave(1_700_000_000_000);
    idleSave.progression.highestClearedFloor = 10;
    idleSave.progression.activeIdleFloor = 10;

    const sim16 = simulateIdleClears(idleSave, 16, worstLuck);
    expect(sim16.unlockedRecipes).toEqual(['bastions_aegis']);
    expect(sim16.setMaterials.bastions_aegis).toBe(3 * IDLE_BOSS_SET_MATERIAL_DROP);
    expect(sim16.setMaterials.sacred_dawn).toBe(0);
    expect(sim16.nextSave.pendingIdleLoot.setMaterials.bastions_aegis).toBe(3);

    // Collecting idle loot transfers setMaterials into save.setMaterials and resets buffer
    const collected = collectIdleLoot(sim16.nextSave);
    expect(collected.setMaterials.bastions_aegis).toBe(3);
    expect(collected.pendingIdleLoot.setMaterials).toEqual(zeroSetMaterials());

    // 5. Idle Floor 20 with sacred_dawn unlocked drops sacred_dawn only, never bastions_aegis
    const f20IdleSave = structuredClone(collected);
    f20IdleSave.progression.highestClearedFloor = 20;
    f20IdleSave.progression.activeIdleFloor = 20;
    f20IdleSave.progression.unlockedSetRecipes.push('sacred_dawn');
    const simF20 = simulateIdleClears(f20IdleSave, 5, worstLuck);
    expect(simF20.setMaterials.sacred_dawn).toBe(5 * IDLE_BOSS_SET_MATERIAL_DROP);
    expect(simF20.setMaterials.bastions_aegis).toBe(0);

    // 6. Offline catch-up also propagates Boss Set Materials cleanly
    const t0 = 1_700_000_000_000;
    const offlineSave = createInitialSave(t0);
    offlineSave.progression.highestClearedFloor = 10;
    offlineSave.progression.activeIdleFloor = 10;
    offlineSave.progression.unlockedSetRecipes = ['bastions_aegis'];
    const offline = computeOfflineProgress(
      offlineSave,
      t0 + 2 * 3600 * 1000,
      createSeededRng(21),
    );
    expect(offline).not.toBeNull();
    expect(offline!.summary.setMaterials.bastions_aegis).toBe(
      offline!.summary.clears * IDLE_BOSS_SET_MATERIAL_DROP,
    );
    expect(offline!.nextSave.pendingIdleLoot.setMaterials.bastions_aegis).toBe(
      offline!.summary.clears * IDLE_BOSS_SET_MATERIAL_DROP,
    );
    const afterOfflineCollect = collectIdleLoot(offline!.nextSave);
    expect(afterOfflineCollect.setMaterials.bastions_aegis).toBe(
      offline!.summary.clears * IDLE_BOSS_SET_MATERIAL_DROP,
    );
  });
});

describe('Auto-Salvage, Forge Crafting, Castle Upgrades & Save JSON Round-Trip', () => {
  it('protects upgrades, Mystic items, Set items, and respects Blacksmith level gates for Auto-Salvage', () => {
    const save = createInitialSave(1_700_000_000_000);
    save.castle.autoSalvage = {
      enabled: true,
      rarities: ['blue', 'epic'],
      keepUpgrades: true,
    };

    const lowWeapon = generateGearItem({
      iLvl: 1,
      slot: 'weapon',
      rarity: 'blue',
      rollQualityOverride: 0.85, // 10 GS (< starter 13 GS)
    });
    const highWeapon = generateGearItem({
      iLvl: 3,
      slot: 'weapon',
      rarity: 'blue',
      rollQualityOverride: 1.0, // > starter 13 GS
    });
    const trinket = generateGearItem({
      iLvl: 1,
      slot: 'trinket',
      rarity: 'blue', // Active heroes have empty trinket slots (0 GS) -> upgrade!
    });
    const epicArmor = generateGearItem({
      iLvl: 1,
      slot: 'armor',
      rarity: 'epic',
      rollQualityOverride: 0.85,
    });
    const mysticWeapon = generateGearItem({
      iLvl: 1,
      slot: 'weapon',
      rarity: 'mystic',
    });
    const setArmor = generateGearItem({
      iLvl: 1,
      slot: 'armor',
      rarity: 'epic',
      setId: 'bastions_aegis',
    });

    // Blacksmith Lv 1: Auto-Salvage not unlocked yet
    expect(shouldAutoSalvage(lowWeapon, save)).toBe(false);

    // Blacksmith Lv 2: Blue auto-salvage unlocked, but Epic is NOT yet unlocked (needs Lv 6)
    save.castle.blacksmithLevel = 2;
    expect(shouldAutoSalvage(lowWeapon, save)).toBe(true);
    expect(shouldAutoSalvage(highWeapon, save)).toBe(false); // Protected by keepUpgrades!
    expect(shouldAutoSalvage(trinket, save)).toBe(false); // Protected because trinket slot is empty!
    expect(shouldAutoSalvage(epicArmor, save)).toBe(false); // Epic filter needs Blacksmith Lv 6

    // Blacksmith Lv 6 with keepUpgrades off: Epic non-set low piece salvaged, Mystic & Set still protected
    save.castle.blacksmithLevel = 6;
    save.castle.autoSalvage.keepUpgrades = false;
    expect(shouldAutoSalvage(epicArmor, save)).toBe(true);
    expect(shouldAutoSalvage(mysticWeapon, save)).toBe(false);
    expect(shouldAutoSalvage(setArmor, save)).toBe(false);

    // Verify simulateIdleClears integrates auto-salvage cleanly with 35% item drop rate
    save.progression.highestClearedFloor = 1;
    save.progression.activeIdleFloor = 1;
    save.castle.autoSalvage.rarities = ['blue'];
    save.castle.autoSalvage.keepUpgrades = false;
    const sim = simulateIdleClears(save, 25, createSeededRng(99));
    expect(sim.clears).toBe(25);
    expect(sim.autoSalvagedCount).toBeGreaterThan(0);
    expect(sim.autoSalvagedCount + sim.itemsKept.length).toBeLessThan(25);
    expect(sim.autoSalvagedMaterials.ironShards).toBeGreaterThan(0);
  });

  it('enforces Forge tier unlocks, Legendary-only Master Set crafting, Boss Set Materials, and iLvl scaling', () => {
    const save = createInitialSave(1_700_000_000_000);
    save.progression.highestClearedFloor = 24;
    save.materials = {
      ironShards: 100_000,
      arcaneDust: 50_000,
      starCores: 10_000,
      bossEssence: 10,
    };

    // Refined locked at Blacksmith Lv 1
    expect(craftStandardItem(save, 'weapon', 'refined').ok).toBe(false);

    // Standard craft succeeds at iLvl 24
    const std = craftStandardItem(save, 'trinket', 'standard', createSeededRng(3));
    expect(std.ok).toBe(true);
    if (std.ok) {
      expect(std.item.iLvl).toBe(24);
      expect(std.item.slot).toBe('trinket');
      expect(std.item.implicit).toBeUndefined();
      const pairKeys = std.item.affixes.map((a) => `${a.stat}:${a.mode}`);
      expect(new Set(pairKeys).size).toBe(pairKeys.length);
    }

    // Set crafting blocked below Blacksmith Lv 8 even if recipe & set materials are present
    const lowBsSave = structuredClone(save);
    lowBsSave.castle.blacksmithLevel = 7;
    lowBsSave.progression.unlockedSetRecipes.push('bastions_aegis');
    lowBsSave.setMaterials.bastions_aegis = 6;
    expect(craftSetItem(lowBsSave, 'bastions_aegis', 'armor').ok).toBe(false);

    // Master forge unlocked at Lv 8 guarantees Legendary+
    save.castle.blacksmithLevel = 8;
    const mstWeights = getForgeRarityWeights('master', 8);
    expect(mstWeights.blue).toBe(0);
    expect(mstWeights.epic).toBe(0);
    expect(mstWeights.legendary + mstWeights.mystic).toBeCloseTo(1, 5);
    expect(getSetCraftRarityWeights(8)).toEqual(mstWeights);
    expect(getSetCraftCost(24, 8)).toEqual(getForgeCost('master', 24, 8));

    const mst = craftStandardItem(save, 'weapon', 'master', createSeededRng(4));
    expect(mst.ok).toBe(true);
    if (mst.ok) {
      expect(['legendary', 'mystic']).toContain(mst.item.rarity);
    }

    // Set craft blocked before recipe unlocked
    expect(craftSetItem(save, 'bastions_aegis', 'armor').ok).toBe(false);

    // Unlock Bastion's Aegis recipe, still blocked without 3 Bastion Seals
    save.progression.unlockedSetRecipes.push('bastions_aegis');
    save.setMaterials.bastions_aegis = 2;
    save.setMaterials.sacred_dawn = 10; // Wrong boss set material must not substitute
    expect(craftSetItem(save, 'bastions_aegis', 'armor').ok).toBe(false);

    // Grant 6 Bastion Seals and craft via craftSetItem -> Master cost + 3 Bastion Seals, strictly Legendary/Mystic!
    save.setMaterials.bastions_aegis = 6;
    const expectedMasterCost = getForgeCost('master', 24, 8);
    const setCraft = craftSetItem(
      save,
      'bastions_aegis',
      'armor',
      createSeededRng(5),
    );
    expect(setCraft.ok).toBe(true);
    if (setCraft.ok) {
      expect(setCraft.item.setId).toBe('bastions_aegis');
      expect(setCraft.item.archetype).toBe('tank');
      for (const affix of setCraft.item.affixes) {
        expect(ARCHETYPE_STAT_POOLS.tank.allowed).toContain(affix.stat);
      }
      expect(setCraft.item.iLvl).toBe(24);
      expect(['legendary', 'mystic'] as Rarity[]).toContain(
        setCraft.item.rarity,
      );
      expect(setCraft.cost).toEqual(expectedMasterCost);
      expect(setCraft.setMaterialCost).toEqual({
        setId: 'bastions_aegis',
        amount: SET_CRAFT_BOSS_MATERIAL_COST,
      });
      expect(setCraft.nextSave.materials.arcaneDust).toBe(
        save.materials.arcaneDust - expectedMasterCost.arcaneDust,
      );
      expect(setCraft.nextSave.materials.starCores).toBe(
        save.materials.starCores - expectedMasterCost.starCores,
      );
      expect(setCraft.nextSave.setMaterials.bastions_aegis).toBe(
        6 - SET_CRAFT_BOSS_MATERIAL_COST,
      );
      expect(setCraft.nextSave.setMaterials.sacred_dawn).toBe(10);
    }

    // craftStandardItem rejects setId on 'standard' and 'refined', succeeds on 'master'
    const stdWithSet = craftStandardItem(
      save,
      'weapon',
      'standard',
      createSeededRng(6),
      undefined,
      'bastions_aegis',
    );
    expect(stdWithSet.ok).toBe(false);

    const refWithSet = craftStandardItem(
      save,
      'weapon',
      'refined',
      createSeededRng(7),
      undefined,
      'bastions_aegis',
    );
    expect(refWithSet.ok).toBe(false);

    const mstWithSet = craftStandardItem(
      save,
      'weapon',
      'master',
      createSeededRng(8),
      undefined,
      'bastions_aegis',
    );
    expect(mstWithSet.ok).toBe(true);
    if (mstWithSet.ok) {
      expect(mstWithSet.item.setId).toBe('bastions_aegis');
      expect(['legendary', 'mystic'] as Rarity[]).toContain(
        mstWithSet.item.rarity,
      );
      expect(mstWithSet.cost).toEqual(expectedMasterCost);
      expect(mstWithSet.setMaterialCost).toEqual({
        setId: 'bastions_aegis',
        amount: SET_CRAFT_BOSS_MATERIAL_COST,
      });
      expect(mstWithSet.nextSave.materials.arcaneDust).toBe(
        save.materials.arcaneDust - expectedMasterCost.arcaneDust,
      );
      expect(mstWithSet.nextSave.materials.starCores).toBe(
        save.materials.starCores - expectedMasterCost.starCores,
      );
      expect(mstWithSet.nextSave.setMaterials.bastions_aegis).toBe(
        6 - SET_CRAFT_BOSS_MATERIAL_COST,
      );
    }

    // Verify helper arithmetic for setMaterials
    const added = addSetMaterials(
      { ...zeroSetMaterials(), bastions_aegis: 2 },
      { ...zeroSetMaterials(), bastions_aegis: 3, sacred_dawn: 1 },
    );
    expect(added.bastions_aegis).toBe(5);
    expect(added.sacred_dawn).toBe(1);
    const subtracted = subtractSetMaterial(added, 'bastions_aegis', 3);
    expect(subtracted.bastions_aegis).toBe(2);
    expect(subtracted.sacred_dawn).toBe(1);

    // Standard craft supports optional archetype targeting cleanly
    const casterCraft = craftStandardItem(
      save,
      'weapon',
      'refined',
      createSeededRng(12),
      'caster',
    );
    expect(casterCraft.ok).toBe(true);
    if (casterCraft.ok) {
      expect(casterCraft.item.archetype).toBe('caster');
      for (const affix of casterCraft.item.affixes) {
        expect(ARCHETYPE_STAT_POOLS.caster.allowed).toContain(affix.stat);
        expect(ARCHETYPE_STAT_POOLS.caster.forbidden).not.toContain(affix.stat);
      }
    }
  });

  it('verifies Castle building upgrade curves, milestones, Vault caps, Barracks presets, and Alchemy stats', () => {
    // Cost curves: Lv 1..4 Iron only, Lv 5..9 Iron+Dust (+Boss Essence on milestones), Lv 10+ Dust+Cores+Boss Essence
    const lv1Cost = getBuildingUpgradeCost('blacksmith', 1);
    expect(lv1Cost.ironShards).toBe(40);
    expect(lv1Cost.arcaneDust).toBe(0);
    expect(lv1Cost.starCores).toBe(0);
    expect(lv1Cost.bossEssence).toBe(0);

    const lv5Cost = getBuildingUpgradeCost('blacksmith', 5);
    expect(lv5Cost.ironShards).toBeGreaterThan(0);
    expect(lv5Cost.arcaneDust).toBeGreaterThan(0);
    expect(lv5Cost.starCores).toBe(0);
    expect(lv5Cost.bossEssence).toBe(0);

    const lv10BlacksmithCost = getBuildingUpgradeCost('blacksmith', 10); // Lv 10 -> 11
    expect(lv10BlacksmithCost.ironShards).toBe(0);
    expect(lv10BlacksmithCost.arcaneDust).toBeGreaterThan(0);
    expect(lv10BlacksmithCost.starCores).toBeGreaterThan(0);
    expect(lv10BlacksmithCost.bossEssence).toBe(2);

    const lv11BarracksCost = getBuildingUpgradeCost('barracks', 11); // target Lv 12 milestone (+2)
    expect(lv11BarracksCost.arcaneDust).toBeGreaterThan(0);
    expect(lv11BarracksCost.starCores).toBeGreaterThan(0);
    expect(lv11BarracksCost.bossEssence).toBe(4);

    const lv12VaultCost = getBuildingUpgradeCost('vault', 12); // Lv 12 -> 13
    expect(lv12VaultCost.bossEssence).toBe(3);

    const lv14AlchemyCost = getBuildingUpgradeCost('alchemy', 14); // Lv 14 -> 15
    expect(lv14AlchemyCost.bossEssence).toBe(4);

    // Vault offline cap & bag capacity milestones
    expect(getOfflineCapHours(1)).toBe(6);
    expect(getOfflineCapHours(3)).toBe(10);
    expect(getOfflineCapHours(6)).toBe(16);
    expect(getOfflineCapHours(9)).toBe(24);
    expect(getOfflineCapHours(12)).toBe(36);
    expect(getOfflineCapHours(16)).toBe(48);
    expect(getOfflineCapHours(20)).toBe(72);
    expect(getBagCapacity(1)).toBe(60);
    expect(getBagCapacity(3)).toBe(90);
    expect(getBagCapacity(6)).toBe(120);
    expect(getBagCapacity(9)).toBe(160);
    expect(getBagCapacity(12)).toBe(200);
    expect(getBagCapacity(16)).toBe(240);
    expect(getBagCapacity(20)).toBe(300);

    // Barracks presets
    expect(getMaxPresets(1)).toBe(1);
    expect(getMaxPresets(3)).toBe(2);
    expect(getMaxPresets(7)).toBe(3);

    // Alchemy potions, charges, potency, cooldown cap
    expect(getUnlockedPotions(1)).toEqual(['healing']);
    expect(getUnlockedPotions(4)).toEqual(['healing', 'bastion']);
    expect(getUnlockedPotions(6)).toEqual(['healing', 'bastion', 'fury']);
    expect(getPotionCharges(1)).toBe(2);
    expect(getPotionCharges(8)).toBe(3);
    expect(getPotionPotencyMult(5)).toBeCloseTo(1.2, 5);
    expect(getPotionCooldownMult(25)).toBeCloseTo(0.7, 5); // Capped at -30%

    const save = createInitialSave();
    save.materials.ironShards = 100;
    expect(canUpgradeBuilding(save, 'blacksmith')).toBe(true);
    const up = upgradeBuilding(save, 'blacksmith');
    expect(up.ok).toBe(true);
    if (up.ok) {
      expect(up.newLevel).toBe(2);
      expect(getCastleUnlockFlags(up.nextSave.castle).autoSalvageBlue).toBe(true);
    }
  });

  it('enforces Boss Essence on all 4 Castle buildings at Lv. 10+ (rejects when short, deducts all 3 materials when sufficient)', () => {
    for (const buildingId of CASTLE_BUILDING_IDS) {
      for (const startLevel of [10, 11, 12]) {
        const cost = getBuildingUpgradeCost(buildingId, startLevel);
        expect(cost.ironShards).toBe(0);
        expect(cost.arcaneDust).toBeGreaterThan(0);
        expect(cost.starCores).toBeGreaterThan(0);
        expect(cost.bossEssence).toBeGreaterThan(0);

        const baseSave = createInitialSave();
        baseSave.castle = {
          ...baseSave.castle,
          blacksmithLevel: startLevel,
          barracksLevel: startLevel,
          vaultLevel: startLevel,
          alchemyLevel: startLevel,
        };

        // Abundant Dust & Cores, but 1 Boss Essence short -> MUST fail without mutating save
        const shortSave: SaveDataV1 = {
          ...baseSave,
          materials: {
            ironShards: 500,
            arcaneDust: cost.arcaneDust + 10_000,
            starCores: cost.starCores + 10_000,
            bossEssence: cost.bossEssence - 1,
          },
        };
        const shortSnapshot = structuredClone(shortSave);
        expect(canUpgradeBuilding(shortSave, buildingId)).toBe(false);
        const failRes = upgradeBuilding(shortSave, buildingId);
        expect(failRes.ok).toBe(false);
        expect(shortSave).toEqual(shortSnapshot);

        // Zero Boss Essence with abundant Dust & Cores -> MUST also fail
        const zeroEssenceSave: SaveDataV1 = {
          ...shortSave,
          materials: { ...shortSave.materials, bossEssence: 0 },
        };
        expect(canUpgradeBuilding(zeroEssenceSave, buildingId)).toBe(false);
        expect(upgradeBuilding(zeroEssenceSave, buildingId).ok).toBe(false);

        // Sufficient Dust, Cores & Boss Essence -> MUST succeed and deduct all 3 accurately
        const richSave: SaveDataV1 = {
          ...baseSave,
          materials: {
            ironShards: 500,
            arcaneDust: cost.arcaneDust + 250,
            starCores: cost.starCores + 40,
            bossEssence: cost.bossEssence + 5,
          },
        };
        expect(canUpgradeBuilding(richSave, buildingId)).toBe(true);
        const okRes = upgradeBuilding(richSave, buildingId);
        expect(okRes.ok).toBe(true);
        if (okRes.ok) {
          expect(okRes.newLevel).toBe(startLevel + 1);
          expect(getBuildingLevel(okRes.nextSave.castle, buildingId)).toBe(
            startLevel + 1,
          );
          expect(okRes.nextSave.materials).toEqual({
            ironShards: 500,
            arcaneDust: 250,
            starCores: 40,
            bossEssence: 5,
          });
        }
      }
    }
  });

  it('enables autoUltimate by default and autoPlay disabled by default on new saves', () => {
    const save = createInitialSave(1_700_000_000_000);
    expect(save.party.autoUltimate).toBe(true);
    expect(save.party.autoPlay).toBe(false);
  });

  it('applies soft diminishing returns on stacked percentage stats above +45% and persists autoPlay / speedMultiplier', () => {
    expect(applySoftPctCap(0)).toBe(0);
    expect(applySoftPctCap(0.25)).toBeCloseTo(0.25, 6);
    expect(applySoftPctCap(0.45)).toBeCloseTo(0.45, 6);
    expect(applySoftPctCap(0.85)).toBeCloseTo(0.65, 6);
    expect(applySoftPctCap(1.45)).toBeCloseTo(0.95, 6);

    // SaveDataV1 autoPlay round-trip, legacy migration & invalid type rejection
    const save = createInitialSave(1_700_000_000_000);
    save.party.autoPlay = true;
    const rt = parseAndValidateSave(serializeSave(save));
    expect(rt.ok).toBe(true);
    if (rt.ok) {
      expect(rt.save.party.autoPlay).toBe(true);
    }

    const legacy = JSON.parse(serializeSave(save)) as { party: Record<string, unknown> };
    delete legacy.party.autoPlay;
    const migrated = parseAndValidateSave(JSON.stringify(legacy));
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      expect(migrated.save.party.autoPlay).toBe(false);
    }

    const bad = JSON.parse(serializeSave(save)) as { party: Record<string, unknown> };
    bad.party.autoPlay = 'yes';
    expect(parseAndValidateSave(JSON.stringify(bad)).ok).toBe(false);

    // gameStore autoPlay & combatSpeedMultiplier propagation to startCombat
    useGameStore.getState().resetSave();
    expect(useGameStore.getState().save.party.autoPlay).toBe(false);
    expect(useGameStore.getState().combatSpeedMultiplier).toBe(1);

    useGameStore.getState().setCombatToggles({ autoPlay: true });
    useGameStore.getState().setCombatSpeedMultiplier(2);
    expect(useGameStore.getState().save.party.autoPlay).toBe(true);
    const input = useGameStore.getState().startCombat(1);
    expect(input.speedMultiplier).toBe(2);
    useGameStore.getState().exitCombat();
    useGameStore.getState().resetSave();
    expect(useGameStore.getState().combatSpeedMultiplier).toBe(1);
  });

  it('round-trips SaveDataV1 via JSON export/import and rejects invalid payloads cleanly', () => {
    const original = createInitialSave(1_700_000_123_456);
    original.progression.highestClearedFloor = 12;
    original.progression.activeIdleFloor = 8;
    original.progression.unlockedSetRecipes = ['bastions_aegis'];
    original.progression.recipePity = { sacred_dawn: 50 };
    original.setMaterials = {
      bastions_aegis: 9,
      sacred_dawn: 4,
      crimson_fang: 0,
      arcane_ash: 2,
      sovereigns_banner: 1,
    };
    original.pendingIdleLoot.setMaterials = {
      bastions_aegis: 3,
      sacred_dawn: 0,
      crimson_fang: 0,
      arcane_ash: 0,
      sovereigns_banner: 0,
    };

    const json = serializeSave(original);
    const parsed = parseAndValidateSave(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.save).toEqual(original);
    }

    // Legacy SaveDataV1 missing `setMaterials` and `pendingIdleLoot.setMaterials` migrates cleanly to all zeros
    const legacyNoSetMats = JSON.parse(serializeSave(original)) as Record<string, unknown>;
    delete legacyNoSetMats.setMaterials;
    delete (legacyNoSetMats.pendingIdleLoot as Record<string, unknown>).setMaterials;
    const migrated = parseAndValidateSave(JSON.stringify(legacyNoSetMats));
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      expect(migrated.save.setMaterials).toEqual(zeroSetMaterials());
      expect(migrated.save.pendingIdleLoot.setMaterials).toEqual(zeroSetMaterials());
    }

    // Reject invalid setMaterials payloads (non-object, negative, non-integer, missing keys)
    const nonObjSetMats = JSON.parse(serializeSave(original)) as Record<string, unknown>;
    nonObjSetMats.setMaterials = 'invalid';
    expect(parseAndValidateSave(JSON.stringify(nonObjSetMats)).ok).toBe(false);

    const negSetMats = JSON.parse(serializeSave(original)) as {
      setMaterials: Record<string, number>;
    };
    negSetMats.setMaterials.bastions_aegis = -1;
    expect(parseAndValidateSave(JSON.stringify(negSetMats)).ok).toBe(false);

    const floatSetMats = JSON.parse(serializeSave(original)) as {
      setMaterials: Record<string, number>;
    };
    floatSetMats.setMaterials.sacred_dawn = 1.5;
    expect(parseAndValidateSave(JSON.stringify(floatSetMats)).ok).toBe(false);

    const badPendingSetMats = JSON.parse(serializeSave(original)) as {
      pendingIdleLoot: { setMaterials: Record<string, number> };
    };
    badPendingSetMats.pendingIdleLoot.setMaterials.crimson_fang = -3;
    expect(parseAndValidateSave(JSON.stringify(badPendingSetMats)).ok).toBe(false);

    expect(parseAndValidateSave('{not-valid-json').ok).toBe(false);
    expect(parseAndValidateSave(JSON.stringify({ version: 99 })).ok).toBe(false);

    const brokenParty = structuredClone(original);
    brokenParty.party.activeHeroIds = ['valeria', 'valeria', 'kael', 'lyra'];
    expect(parseAndValidateSave(JSON.stringify(brokenParty)).ok).toBe(false);

    // Legacy saves without `archetype` on items still import cleanly
    const legacy = structuredClone(original);
    legacy.pendingIdleLoot.items.push(
      generateGearItem({ iLvl: 5, slot: 'trinket', rarity: 'blue', rng: createSeededRng(77) }),
    );
    for (const item of legacy.inventory) {
      delete item.archetype;
    }
    for (const item of legacy.pendingIdleLoot.items) {
      delete item.archetype;
    }
    const legacyParsed = parseAndValidateSave(JSON.stringify(legacy));
    expect(legacyParsed.ok).toBe(true);
    if (legacyParsed.ok) {
      expect(legacyParsed.save.inventory.every((i) => i.archetype === undefined)).toBe(true);
      expect(
        legacyParsed.save.pendingIdleLoot.items.every((i) => i.archetype === undefined),
      ).toBe(true);
    }

    // Invalid archetype strings on imported saves are sanitized to undefined cleanly
    const invalidArchetypePayload = JSON.parse(serializeSave(original)) as {
      inventory: Array<Record<string, unknown>>;
      pendingIdleLoot: { items: Array<Record<string, unknown>> };
    };
    invalidArchetypePayload.inventory[0].archetype = 'rogue_unknown';
    invalidArchetypePayload.pendingIdleLoot.items = [
      { ...invalidArchetypePayload.inventory[1], id: 'pending_bad_arch', archetype: 'wizard' },
    ];
    const sanitized = parseAndValidateSave(JSON.stringify(invalidArchetypePayload));
    expect(sanitized.ok).toBe(true);
    if (sanitized.ok) {
      expect(sanitized.save.inventory[0].archetype).toBeUndefined();
      expect(sanitized.save.inventory[1].archetype).toBeDefined();
      expect(sanitized.save.pendingIdleLoot.items[0].archetype).toBeUndefined();
    }
  });

  it('formats RPG numbers, timers, durations, and percentages cleanly', () => {
    expect(formatNumber(420)).toBe('420');
    expect(formatNumber(1420)).toBe('1.42K');
    expect(formatNumber(45800)).toBe('45.8K');
    expect(formatNumber(144156)).toBe('144K');
    expect(formatNumber(23_800_000)).toBe('23.8M');
    expect(formatNumber(1_250_000_000)).toBe('1.25B');
    expect(formatTime(102)).toBe('01:42');
    expect(formatTime(180)).toBe('03:00');
    expect(formatDurationShort(45)).toBe('45s');
    expect(formatDurationShort(135)).toBe('2m 15s');
    expect(formatDurationShort(4 * 3600 + 12 * 60)).toBe('4h 12m');
    expect(formatPercent(0.15)).toBe('15%');
    expect(formatMultiplier(1)).toBe('×1');
    expect(formatMultiplier(1.4)).toBe('×1.4');
    expect(formatMultiplier(10)).toBe('×10');
    expect(formatMultiplier(11.78)).toBe('×11.8');
    expect(formatMultiplier(1255)).toBe('×1.25K');
  });

  it('scales Forge and Castle upgrade costs gently without million/quadrillion inflation up to Evolution +50', () => {
    // Forge spend multiplier stays flat (1.0x) across Floors 1..50 and ramps gently by +3% per Evolution
    expect(getForgeCostSpendMultiplier(1, 0)).toBe(1);
    expect(getForgeCostSpendMultiplier(50, 0)).toBe(1);
    expect(getForgeCostSpendMultiplier(50, 50)).toBeCloseTo(2.5, 4);
    expect(getForgeCost('standard', 1, 1, 0).ironShards).toBe(20);

    const forgeCheckpoints: Array<[number, number]> = [
      [1, 0],
      [10, 0],
      [20, 0],
      [30, 0],
      [50, 0],
      [1, 1],
      [50, 1],
      [50, 2],
      [50, 8],
      [50, 50],
    ];
    let prevMasterDust = 0;
    let prevMasterCore = 0;
    for (const [iLvl, evo] of forgeCheckpoints) {
      const mult = getForgeCostSpendMultiplier(iLvl, evo);
      const mst = getForgeCost('master', iLvl, 1, evo);
      expect(mult).toBeGreaterThanOrEqual(1);
      expect(mult).toBeLessThanOrEqual(3.0);
      expect(Number.isFinite(mst.arcaneDust) && Number.isInteger(mst.arcaneDust)).toBe(true);
      expect(Number.isFinite(mst.starCores) && Number.isInteger(mst.starCores)).toBe(true);
      expect(mst.arcaneDust).toBeGreaterThan(prevMasterDust);
      expect(mst.starCores).toBeGreaterThan(prevMasterCore);
      expect(mst.arcaneDust).toBeLessThan(10_000);
      expect(mst.starCores).toBeLessThan(5_000);
      prevMasterDust = mst.arcaneDust;
      prevMasterCore = mst.starCores;
    }

    // Castle upgrade spend multiplier baseline & gentle monotonic growth across Lv 1..40
    expect(getBuildingUpgradeSpendMultiplier(1)).toBe(1);
    expect(getBuildingUpgradeCost('blacksmith', 1).ironShards).toBe(40);

    const bldgLevels = [1, 5, 9, 10, 15, 20, 30, 40];
    let prevBldgMult = 0;
    let prevDust = -1;
    let prevCores = -1;
    for (const lv of bldgLevels) {
      const mult = getBuildingUpgradeSpendMultiplier(lv);
      const cost = getBuildingUpgradeCost('blacksmith', lv);
      expect(mult).toBeGreaterThan(prevBldgMult);
      expect(Number.isFinite(cost.ironShards) && Number.isInteger(cost.ironShards)).toBe(true);
      expect(Number.isFinite(cost.arcaneDust) && Number.isInteger(cost.arcaneDust)).toBe(true);
      expect(Number.isFinite(cost.starCores) && Number.isInteger(cost.starCores)).toBe(true);
      if (lv >= 10) {
        expect(cost.ironShards).toBe(0);
        expect(cost.bossEssence).toBe(2 + Math.floor((lv - 10) / 2));
        expect(cost.arcaneDust).toBeGreaterThan(prevDust);
        expect(cost.starCores).toBeGreaterThan(prevCores);
      }
      prevBldgMult = mult;
      prevDust = cost.arcaneDust;
      prevCores = cost.starCores;
    }
    expect(getBuildingUpgradeCost('blacksmith', 40).arcaneDust).toBeLessThan(150_000);
  });
});

describe('Infinite Dungeon Evolution System (+1, +2, +8...)', () => {
  it('gates Evolution behind Floor 50, auto-collects pending idle loot, resets floors, preserves gear/castle/presets/talents, and scales uncapped to +8', () => {
    const save = createInitialSave(1_700_000_000_000);
    expect(canEvolveDungeon(save)).toBe(false);
    expect(evolveDungeon(save).ok).toBe(false);

    save.progression.highestClearedFloor = 49;
    expect(canEvolveDungeon(save)).toBe(false);
    expect(evolveDungeon(save).ok).toBe(false);

    // Prepare a rich Floor 50 save with pending idle loot, castle upgrades, recipes, and party presets
    save.progression.highestClearedFloor = 50;
    save.progression.activeIdleFloor = 45;
    save.progression.idleAccumulatorSec = 95;
    save.progression.unlockedSetRecipes = ['bastions_aegis', 'sacred_dawn'];
    save.materials = {
      ironShards: 1200,
      arcaneDust: 450,
      starCores: 80,
      bossEssence: 12,
    };
    save.setMaterials.bastions_aegis = 7;
    save.castle = {
      ...save.castle,
      blacksmithLevel: 9,
      barracksLevel: 6,
      vaultLevel: 5,
      alchemyLevel: 7,
    };

    const preset: PartyPreset = {
      id: 'preset_boss',
      name: 'Boss Push',
      activeHeroIds: ['valeria', 'kael', 'sylva', 'lyra'],
      branches: {
        valeria: 'A',
        lyra: 'B',
        kael: 'A',
        sylva: 'B',
        morgana: 'A',
      },
      formation: structuredClone(save.party.formation),
      potions: ['healing', 'bastion'],
    };
    save.party.presets = [preset];

    const extraBagItem = generateGearItem({
      iLvl: 50,
      slot: 'trinket',
      rarity: 'legendary',
      rng: createSeededRng(101),
    });
    save.inventory.push(extraBagItem);

    const pendingItem = generateGearItem({
      iLvl: 45,
      slot: 'weapon',
      rarity: 'epic',
      rng: createSeededRng(202),
    });
    save.pendingIdleLoot = {
      clears: 4,
      materials: { ironShards: 300, arcaneDust: 90, starCores: 15, bossEssence: 1 },
      setMaterials: { ...zeroSetMaterials(), sacred_dawn: 3 },
      items: [pendingItem],
      autoSalvagedCount: 2,
      autoSalvagedMaterials: { ironShards: 50, arcaneDust: 10, starCores: 0, bossEssence: 0 },
      unlockedRecipes: [],
    };

    const initialInventoryCount = save.inventory.length;
    const equippedSnapshot = structuredClone(
      Object.fromEntries(
        HERO_IDS.map((id) => [id, save.heroes[id].equipment]),
      ),
    );

    expect(canEvolveDungeon(save)).toBe(true);
    const res1 = evolveDungeon(save);
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;

    const s1 = res1.nextSave;
    expect(res1.nextEvolution).toBe(1);
    expect(s1.progression.evolution).toBe(1);
    expect(s1.progression.highestEvolution).toBe(1);
    expect(s1.progression.highestClearedFloor).toBe(0);
    expect(s1.progression.activeIdleFloor).toBe(0);
    expect(s1.progression.idleAccumulatorSec).toBe(0);

    // Pending idle loot was auto-collected without losing a single material or item
    expect(s1.pendingIdleLoot.clears).toBe(0);
    expect(s1.pendingIdleLoot.items).toEqual([]);
    expect(s1.materials).toEqual({
      ironShards: 1200 + 300 + 50,
      arcaneDust: 450 + 90 + 10,
      starCores: 80 + 15,
      bossEssence: 12 + 1,
    });
    expect(s1.setMaterials.bastions_aegis).toBe(7);
    expect(s1.setMaterials.sacred_dawn).toBe(3);
    expect(s1.inventory.length).toBe(initialInventoryCount + 1);
    expect(s1.inventory.some((i) => i.id === extraBagItem.id)).toBe(true);
    expect(s1.inventory.some((i) => i.id === pendingItem.id)).toBe(true);

    // Equipped gear, recipes, castle buildings, and presets all preserved
    for (const id of HERO_IDS) {
      expect(s1.heroes[id].equipment).toEqual(equippedSnapshot[id]);
    }
    expect(s1.progression.unlockedSetRecipes).toEqual(['bastions_aegis', 'sacred_dawn']);
    expect(s1.castle.blacksmithLevel).toBe(9);
    expect(s1.castle.barracksLevel).toBe(6);
    expect(s1.castle.vaultLevel).toBe(5);
    expect(s1.castle.alchemyLevel).toBe(7);
    expect(s1.party.presets).toEqual([preset]);

    // Floor-milestone Talent Points (all 5) remain preserved at Floor 0 in Evolution +1
    expect(getTotalTalentPoints(0, 1, 1)).toBe(5);
    expect(getTotalTalentPoints(0, 1, 1)).toBe(getTotalTalentPoints(30, 1, 0));

    // Uncapped ascension loop: +1 -> +2 -> ... -> +8
    let cursor = s1;
    for (let targetEvo = 2; targetEvo <= 8; targetEvo += 1) {
      cursor.progression.highestClearedFloor = 50;
      const stepRes = evolveDungeon(cursor);
      expect(stepRes.ok).toBe(true);
      if (!stepRes.ok) return;
      expect(stepRes.nextEvolution).toBe(targetEvo);
      expect(stepRes.nextSave.progression.evolution).toBe(targetEvo);
      expect(stepRes.nextSave.progression.highestEvolution).toBe(targetEvo);
      expect(stepRes.nextSave.progression.highestClearedFloor).toBe(0);
      cursor = stepRes.nextSave;
    }
    expect(cursor.progression.evolution).toBe(8);
    expect(cursor.progression.highestEvolution).toBe(8);
  });

  it('scales gear GS, implicits, flat affixes, pct affixes, and salvage yields across +0, +1, +2, and +8 (and iLvl 1 +1 > iLvl 50 +0)', () => {
    const evos = [0, 1, 2, 8] as const;

    const weapons = evos.map((evolution) =>
      generateGearItem({
        iLvl: 15,
        evolution,
        slot: 'weapon',
        rarity: 'mystic',
        archetype: 'melee',
        rollQualityOverride: 1.0,
        rng: createSeededRng(777),
      }),
    );

    const armors = evos.map((evolution) =>
      generateGearItem({
        iLvl: 15,
        evolution,
        slot: 'armor',
        rarity: 'mystic',
        archetype: 'tank',
        rollQualityOverride: 1.0,
        rng: createSeededRng(888),
      }),
    );

    const trinkets = evos.map((evolution) =>
      generateGearItem({
        iLvl: 15,
        evolution,
        slot: 'trinket',
        rarity: 'mystic',
        archetype: 'caster',
        rollQualityOverride: 1.0,
        rng: createSeededRng(999),
      }),
    );

    // Tagging & evolution field invariants
    expect(weapons[0].evolution).toBeUndefined();
    expect(weapons[0].name).not.toMatch(/\+0$/);
    for (let idx = 1; idx < evos.length; idx += 1) {
      const evo = evos[idx];
      expect(weapons[idx].evolution).toBe(evo);
      expect(weapons[idx].name.endsWith(` +${evo}`)).toBe(true);
      expect(armors[idx].evolution).toBe(evo);
      expect(armors[idx].name.endsWith(` +${evo}`)).toBe(true);
      expect(trinkets[idx].evolution).toBe(evo);
      expect(trinkets[idx].name.endsWith(` +${evo}`)).toBe(true);
    }

    // Strict monotonic scaling (+0 < +1 < +2 < +8) for GS, implicits, flat affixes, and pct affixes
    for (let idx = 0; idx < evos.length - 1; idx += 1) {
      const loW = weapons[idx];
      const hiW = weapons[idx + 1];
      expect(hiW.gearScore).toBeGreaterThan(loW.gearScore);
      expect(hiW.implicit!.stat).toBe('weaponDamage');
      expect(hiW.implicit!.value).toBeGreaterThan(loW.implicit!.value);

      const loA = armors[idx];
      const hiA = armors[idx + 1];
      expect(hiA.gearScore).toBeGreaterThan(loA.gearScore);
      expect(hiA.implicit!.stat).toBe('baseArmor');
      expect(hiA.implicit!.value).toBeGreaterThan(loA.implicit!.value);

      const loFlatSum = loW.affixes
        .filter((a) => a.mode === 'flat')
        .reduce((acc, a) => acc + a.value, 0);
      const hiFlatSum = hiW.affixes
        .filter((a) => a.mode === 'flat')
        .reduce((acc, a) => acc + a.value, 0);
      expect(loFlatSum).toBeGreaterThan(0);
      expect(hiFlatSum).toBeGreaterThan(loFlatSum);

      // Every flat affix individually increases strictly
      for (let aIdx = 0; aIdx < loW.affixes.length; aIdx += 1) {
        if (loW.affixes[aIdx].mode === 'flat') {
          expect(hiW.affixes[aIdx].value).toBeGreaterThan(loW.affixes[aIdx].value);
        }
      }

      // Pct affixes on trinket & weapon strictly increase
      const loPctSum = trinkets[idx].affixes.reduce((acc, a) => acc + a.value, 0);
      const hiPctSum = trinkets[idx + 1].affixes.reduce((acc, a) => acc + a.value, 0);
      expect(hiPctSum).toBeGreaterThan(loPctSum);
      for (let aIdx = 0; aIdx < trinkets[idx].affixes.length; aIdx += 1) {
        expect(trinkets[idx + 1].affixes[aIdx].value).toBeGreaterThanOrEqual(
          trinkets[idx].affixes[aIdx].value,
        );
      }

      // Salvage material yields strictly increase with evolution
      const loSalvage = salvageItem(loW, 1);
      const hiSalvage = salvageItem(hiW, 1);
      expect(hiSalvage.ironShards).toBeGreaterThan(loSalvage.ironShards);
      expect(hiSalvage.arcaneDust).toBeGreaterThan(loSalvage.arcaneDust);
      expect(hiSalvage.starCores).toBeGreaterThan(loSalvage.starCores);
    }

    // iLvl 1 +1 is strictly stronger in GS and stats than iLvl 50 +0
    const f50Evo0 = generateGearItem({
      iLvl: 50,
      evolution: 0,
      slot: 'weapon',
      rarity: 'legendary',
      archetype: 'melee',
      rollQualityOverride: 1.0,
      rng: createSeededRng(5050),
    });
    const f1Evo1 = generateGearItem({
      iLvl: 1,
      evolution: 1,
      slot: 'weapon',
      rarity: 'legendary',
      archetype: 'melee',
      rollQualityOverride: 1.0,
      rng: createSeededRng(5050),
    });
    expect(f1Evo1.gearScore).toBeGreaterThan(f50Evo0.gearScore);
    expect(f1Evo1.implicit!.value).toBeGreaterThan(f50Evo0.implicit!.value);
    for (let aIdx = 0; aIdx < f50Evo0.affixes.length; aIdx += 1) {
      if (f50Evo0.affixes[aIdx].mode === 'flat') {
        expect(f1Evo1.affixes[aIdx].value).toBeGreaterThan(
          f50Evo0.affixes[aIdx].value,
        );
      } else {
        expect(f1Evo1.affixes[aIdx].value).toBeGreaterThanOrEqual(
          f50Evo0.affixes[aIdx].value,
        );
      }
    }

    const f50Evo0Trinket = generateGearItem({
      iLvl: 50,
      evolution: 0,
      slot: 'trinket',
      rarity: 'mystic',
      archetype: 'caster',
      rollQualityOverride: 1.0,
      rng: createSeededRng(5051),
    });
    const f1Evo1Trinket = generateGearItem({
      iLvl: 1,
      evolution: 1,
      slot: 'trinket',
      rarity: 'mystic',
      archetype: 'caster',
      rollQualityOverride: 1.0,
      rng: createSeededRng(5051),
    });
    expect(f1Evo1Trinket.gearScore).toBeGreaterThan(f50Evo0Trinket.gearScore);
    expect(
      f1Evo1Trinket.affixes.reduce((acc, a) => acc + a.value, 0),
    ).toBeGreaterThan(
      f50Evo0Trinket.affixes.reduce((acc, a) => acc + a.value, 0),
    );
  });

  it('produces evolved Forge items & scaled costs at +2, and drops +3 gear/materials without duplicate talent points at +3', () => {
    // 1. Forge crafting at Evolution +2
    const forgeSave = createInitialSave(1_700_000_000_000);
    forgeSave.progression.evolution = 2;
    forgeSave.progression.highestEvolution = 2;
    forgeSave.progression.highestClearedFloor = 12;
    forgeSave.progression.unlockedSetRecipes = ['bastions_aegis'];
    forgeSave.castle.blacksmithLevel = 8;
    forgeSave.materials = {
      ironShards: 1_000,
      arcaneDust: 1_000,
      starCores: 1_000,
      bossEssence: 100,
    };
    forgeSave.setMaterials.bastions_aegis = 10;

    const expectedStdCost = getForgeCost('standard', 12, 8, 2);
    expect(expectedStdCost.ironShards).toBeGreaterThan(
      getForgeCost('standard', 12, 8, 0).ironShards,
    );
    const stdRes = craftStandardItem(
      forgeSave,
      'weapon',
      'standard',
      createSeededRng(31),
    );
    expect(stdRes.ok).toBe(true);
    if (stdRes.ok) {
      expect(stdRes.item.evolution).toBe(2);
      expect(stdRes.item.name.endsWith(' +2')).toBe(true);
      expect(stdRes.cost).toEqual(expectedStdCost);
    }

    const expectedSetCost = getSetCraftCost(12, 8, 2);
    const setRes = craftSetItem(
      forgeSave,
      'bastions_aegis',
      'armor',
      createSeededRng(32),
    );
    expect(setRes.ok).toBe(true);
    if (setRes.ok) {
      expect(setRes.item.evolution).toBe(2);
      expect(setRes.item.name.endsWith(' +2')).toBe(true);
      expect(setRes.cost).toEqual(expectedSetCost);
    }

    // 2. Active combat rewards & Idle clears at Evolution +3
    const evo3Save = createInitialSave(1_700_000_000_000);
    evo3Save.progression.evolution = 3;
    evo3Save.progression.highestEvolution = 3;
    evo3Save.progression.highestClearedFloor = 0;

    const activeF1 = rollActiveCombatRewards(evo3Save, 1, createSeededRng(41));
    expect(activeF1.rewards.items.length).toBeGreaterThanOrEqual(2);
    expect(activeF1.rewards.items.every((i) => i.evolution === 3)).toBe(true);
    expect(activeF1.rewards.items.every((i) => i.name.endsWith(' +3'))).toBe(true);
    expect(activeF1.rewards.materials.ironShards).toBeGreaterThan(0);
    expect(activeF1.rewards.materials.arcaneDust).toBeGreaterThan(0);
    expect(activeF1.rewards.materials.starCores).toBeGreaterThan(0);
    expect(activeF1.rewards.talentPointEarned).toBe(false);
    expect(activeF1.nextSave.progression.highestClearedFloor).toBe(1);

    // Clearing Floor 50 caps highestClearedFloor at 50
    const nearCapSave = structuredClone(activeF1.nextSave);
    nearCapSave.progression.highestClearedFloor = 49;
    const activeF50 = rollActiveCombatRewards(nearCapSave, 50, createSeededRng(42));
    expect(activeF50.rewards.talentPointEarned).toBe(false);
    expect(activeF50.nextSave.progression.highestClearedFloor).toBe(50);

    // Idle clears on Floor 1 (+3) also drop +3 gear at ~35% rate and all three core materials
    const idleSave = structuredClone(activeF1.nextSave);
    idleSave.progression.activeIdleFloor = 1;
    const sim = simulateIdleClears(idleSave, 25, createSeededRng(43));
    expect(sim.itemsKept.length).toBeGreaterThan(0);
    expect(sim.itemsKept.length).toBeLessThan(25);
    expect(sim.itemsKept.every((i) => i.evolution === 3)).toBe(true);
    expect(sim.itemsKept.every((i) => i.name.endsWith(' +3'))).toBe(true);
    expect(sim.materials.ironShards).toBeGreaterThan(0);
    expect(sim.materials.arcaneDust).toBeGreaterThan(0);
    expect(sim.materials.starCores).toBeGreaterThan(0);
    expect(sim.nextSave.progression.highestClearedFloor).toBeLessThanOrEqual(50);
  });

  it('migrates legacy saves missing evolution fields, round-trips Evolution +8 saves, and rejects negative evolution values', () => {
    const base = createInitialSave(1_700_000_000_000);

    // Legacy SaveDataV1 without progression.evolution or progression.highestEvolution
    const legacyObj = JSON.parse(serializeSave(base)) as {
      progression: Record<string, unknown>;
    };
    delete legacyObj.progression.evolution;
    delete legacyObj.progression.highestEvolution;
    const legacyRes = parseAndValidateSave(JSON.stringify(legacyObj));
    expect(legacyRes.ok).toBe(true);
    if (legacyRes.ok) {
      expect(legacyRes.save.progression.evolution).toBe(0);
      expect(legacyRes.save.progression.highestEvolution).toBe(0);
    }

    // Round-trip Evolution +8 save with +8 gear
    const evo8 = createInitialSave(1_700_000_555_000);
    evo8.progression.evolution = 8;
    evo8.progression.highestEvolution = 8;
    evo8.progression.highestClearedFloor = 25;
    const evo8Item = generateGearItem({
      iLvl: 25,
      evolution: 8,
      slot: 'weapon',
      rarity: 'mystic',
      rng: createSeededRng(808),
    });
    evo8.inventory.push(evo8Item);
    const roundTripped = parseAndValidateSave(serializeSave(evo8));
    expect(roundTripped.ok).toBe(true);
    if (roundTripped.ok) {
      expect(roundTripped.save.progression.evolution).toBe(8);
      expect(roundTripped.save.progression.highestEvolution).toBe(8);
      const found = roundTripped.save.inventory.find((i) => i.id === evo8Item.id);
      expect(found?.evolution).toBe(8);
    }

    // Reject negative progression.evolution
    const negProgEvo = JSON.parse(serializeSave(evo8)) as {
      progression: { evolution: number };
    };
    negProgEvo.progression.evolution = -1;
    expect(parseAndValidateSave(JSON.stringify(negProgEvo)).ok).toBe(false);

    // Reject negative item.evolution
    const negItemEvo = JSON.parse(serializeSave(evo8)) as {
      inventory: Array<{ evolution?: number }>;
    };
    negItemEvo.inventory[0].evolution = -2;
    expect(parseAndValidateSave(JSON.stringify(negItemEvo)).ok).toBe(false);
  });

  it('formats large evolution numbers cleanly (Qa, Qi, Oc, and >= 1e36 scientific notation)', () => {
    expect(formatNumber(1e15)).toBe('1Qa');
    expect(formatNumber(1e18)).toBe('1Qi');
    expect(formatNumber(1e27)).toBe('1Oc');
    expect(formatNumber(1e36)).toBe('1.00e36');
    expect(formatNumber(1.234e42)).toBe('1.23e42');
    expect(formatNumber(1e36)).not.toContain('NaN');
    expect(formatNumber(Number.NaN)).toBe('0');
  });

  it('bounds getCombatStatScale smoothly across Evolutions +0..+40 and idempotently migrates legacy pre-squish saves', () => {
    expect(getCombatStatScale(1, 0)).toBeCloseTo(1, 6);
    expect(getCombatStatScale(50, 0)).toBeCloseTo(Math.pow(1.1, 49), 5);
    expect(getCombatStatScale(1, 1)).toBeGreaterThan(getCombatStatScale(50, 0));
    expect(getCombatStatScale(15, 1)).toBeGreaterThan(getCombatStatScale(1, 1));
    expect(getCombatStatScale(50, 40)).toBeGreaterThan(getCombatStatScale(50, 10));
    expect(getCombatStatScale(50, 40)).toBeLessThan(1_000_000);

    // Build a pre-squish save (missing statSquishVersion) with an iLvl 15 (+1) weapon rolled under 1.15^(eff-1)
    const legacySave = createInitialSave(1_700_000_000_000);
    const legacyItem = {
      id: 'legacy_squish_wep_15_evo1',
      name: 'Pre-Squish Blade +1',
      slot: 'weapon' as const,
      rarity: 'mystic' as const,
      iLvl: 15,
      evolution: 1,
      archetype: 'melee' as const,
      implicit: { stat: 'weaponDamage' as const, value: 120_000 },
      affixes: [
        { stat: 'attackDamage' as const, mode: 'flat' as const, value: 90_000 },
        { stat: 'attackDamage' as const, mode: 'pct' as const, value: 0.12 },
      ],
      gearScore: 123_456,
    };
    legacySave.inventory = [legacyItem];
    legacySave.pendingIdleLoot.items = [{ ...legacyItem, id: 'legacy_pending_wep' }];

    const raw = JSON.parse(serializeSave(legacySave)) as Record<string, unknown>;
    delete raw.statSquishVersion;

    const firstPass = parseAndValidateSave(JSON.stringify(raw));
    expect(firstPass.ok).toBe(true);
    if (!firstPass.ok) return;

    const expectedRatio = getCombatStatScale(15, 1) / (Math.pow(1.15, 64) * 3);
    expect(firstPass.save.statSquishVersion).toBe(2);
    const migrated = firstPass.save.inventory[0];
    expect(migrated.implicit?.value).toBe(
      Math.max(1, Math.round(120_000 * expectedRatio)),
    );
    expect(migrated.affixes[0].value).toBe(
      Math.max(1, Math.round(90_000 * expectedRatio)),
    );
    // % affixes stay untouched, and legacy 1.16^eff gearScore rescales cleanly onto bounded getCombatStatScale
    expect(migrated.affixes[1].value).toBe(0.12);
    const expectedGs = Math.max(
      1,
      Math.round(123_456 * (getCombatStatScale(15, 1) / Math.pow(1.16, 64))),
    );
    expect(migrated.gearScore).toBe(expectedGs);
    expect(firstPass.save.pendingIdleLoot.items[0].implicit?.value).toBe(
      migrated.implicit?.value,
    );

    // Second pass must be strictly idempotent
    const secondPass = parseAndValidateSave(serializeSave(firstPass.save));
    expect(secondPass.ok).toBe(true);
    if (!secondPass.ok) return;
    expect(secondPass.save.inventory[0]).toEqual(migrated);
    expect(secondPass.save.pendingIdleLoot.items[0]).toEqual(
      firstPass.save.pendingIdleLoot.items[0],
    );
  });
});

describe('Hero Skins Catalog, Save Validation/Migration & Combat Propagation', () => {
  it('defines 3 skins (classic, winter, scifi) for all 5 heroes with expected sprite and portrait paths', () => {
    expect(HERO_SKIN_IDS).toEqual(['classic', 'winter', 'scifi']);
    expect(Object.keys(SKIN_THEMES)).toEqual(['classic', 'winter', 'scifi']);
    expect(isValidHeroSkinId('classic')).toBe(true);
    expect(isValidHeroSkinId('winter')).toBe(true);
    expect(isValidHeroSkinId('scifi')).toBe(true);
    expect(isValidHeroSkinId('retro')).toBe(false);

    for (const heroId of HERO_IDS) {
      const skins = getHeroSkins(heroId);
      expect(skins).toBe(HERO_SKINS_BY_HERO[heroId]);
      expect(skins.map((s) => s.id)).toEqual(['classic', 'winter', 'scifi']);

      for (const skin of skins) {
        expect(skin.heroId).toBe(heroId);
        const expectedSprite =
          skin.id === 'classic'
            ? `/assets/sprites/hero-${heroId}.png`
            : `/assets/sprites/hero-${heroId}-${skin.id}.png`;
        const expectedPortrait =
          skin.id === 'classic'
            ? `/assets/heroes/${heroId}.jpg`
            : `/assets/heroes/${heroId}-${skin.id}.jpg`;
        expect(skin.spritePath).toBe(expectedSprite);
        expect(skin.portraitPath).toBe(expectedPortrait);
        expect(getHeroSpritePath(heroId, skin.id)).toBe(expectedSprite);
        expect(getHeroPortraitPath(heroId, skin.id)).toBe(expectedPortrait);
        expect(getHeroSkinDef(heroId, skin.id)).toBe(skin);
      }

      expect(getHeroSkinDef(heroId, undefined).id).toBe('classic');
    }
  });

  it('migrates legacy saves missing activeSkin to classic, preserves winter/scifi, and rejects invalid activeSkin', () => {
    const base = createInitialSave(1_700_000_000_000);
    for (const heroId of HERO_IDS) {
      expect(base.heroes[heroId].activeSkin).toBe('classic');
    }

    // Legacy save without activeSkin migrates cleanly to 'classic'
    const legacyObj = JSON.parse(serializeSave(base)) as {
      heroes: Record<string, Record<string, unknown>>;
    };
    for (const heroId of HERO_IDS) {
      delete legacyObj.heroes[heroId].activeSkin;
    }
    const migrated = parseAndValidateSave(JSON.stringify(legacyObj));
    expect(migrated.ok).toBe(true);
    if (migrated.ok) {
      for (const heroId of HERO_IDS) {
        expect(migrated.save.heroes[heroId].activeSkin).toBe('classic');
      }
    }

    // Preserves winter & scifi skins
    base.heroes.valeria.activeSkin = 'winter';
    base.heroes.kael.activeSkin = 'scifi';
    const roundTripped = parseAndValidateSave(serializeSave(base));
    expect(roundTripped.ok).toBe(true);
    if (roundTripped.ok) {
      expect(roundTripped.save.heroes.valeria.activeSkin).toBe('winter');
      expect(roundTripped.save.heroes.kael.activeSkin).toBe('scifi');
      expect(roundTripped.save.heroes.lyra.activeSkin).toBe('classic');
    }

    // Rejects invalid activeSkin
    const badObj = JSON.parse(serializeSave(base)) as {
      heroes: Record<string, Record<string, unknown>>;
    };
    badObj.heroes.valeria.activeSkin = 'invalid_skin';
    expect(parseAndValidateSave(JSON.stringify(badObj)).ok).toBe(false);
  });

  it('preserves skinId on CombatHero in createCombatState, defaults omitted to classic, and propagates from gameStore', () => {
    const save = createInitialSave(1_700_000_000_000);
    const combatState = createCombatState({
      floor: 1,
      party: [
        {
          heroId: 'valeria',
          stats: computeHeroStats('valeria', save, 1),
          formation: save.party.formation.valeria,
          skinId: 'winter',
        },
        {
          heroId: 'lyra',
          stats: computeHeroStats('lyra', save, 1),
          formation: save.party.formation.lyra,
          skinId: 'scifi',
        },
        {
          heroId: 'kael',
          stats: computeHeroStats('kael', save, 1),
          formation: save.party.formation.kael,
        },
        {
          heroId: 'morgana',
          stats: computeHeroStats('morgana', save, 1),
          formation: save.party.formation.morgana,
          skinId: 'classic',
        },
      ],
      potions: save.party.potions,
      alchemyLevel: save.castle.alchemyLevel,
      autoUltimate: true,
      autoPotion: false,
      autoPotionThreshold: 0.4,
      seed: 1,
    });

    expect(combatState.heroes.find((h) => h.id === 'valeria')?.skinId).toBe('winter');
    expect(combatState.heroes.find((h) => h.id === 'lyra')?.skinId).toBe('scifi');
    expect(combatState.heroes.find((h) => h.id === 'kael')?.skinId).toBe('classic');
    expect(combatState.heroes.find((h) => h.id === 'morgana')?.skinId).toBe('classic');

    // Store skin actions + startCombat propagation
    useGameStore.getState().resetSave();
    useGameStore.getState().setHeroSkin('valeria', 'winter');
    useGameStore.getState().setHeroSkin('kael', 'scifi');
    expect(useGameStore.getState().save.heroes.valeria.activeSkin).toBe('winter');
    expect(useGameStore.getState().save.heroes.kael.activeSkin).toBe('scifi');

    const input = useGameStore.getState().startCombat(1);
    expect(input.party.find((p) => p.heroId === 'valeria')?.skinId).toBe('winter');
    expect(input.party.find((p) => p.heroId === 'kael')?.skinId).toBe('scifi');
    expect(input.party.find((p) => p.heroId === 'lyra')?.skinId).toBe('classic');

    useGameStore.getState().exitCombat();
    useGameStore.getState().setAllHeroSkins('scifi');
    for (const heroId of HERO_IDS) {
      expect(useGameStore.getState().save.heroes[heroId].activeSkin).toBe('scifi');
    }
    useGameStore.getState().resetSave();
  });
});

describe('Caster (Spell Damage) & Healer (Plus Healing) Rolls, Stats & Save Migration', () => {
  it('rolls spellDamage on Caster items, plusHealing on Healer items, and strictly segregates them across drops and Forge crafting', () => {
    const rng = createSeededRng(777);
    let sawCasterSpellDmg = false;
    let sawHealerPlusHeal = false;

    for (let i = 0; i < 60; i += 1) {
      const slot = (['weapon', 'armor', 'trinket'] as const)[i % 3];
      const rarity = RARITY_ORDER[i % RARITY_ORDER.length];

      const casterItem = generateGearItem({ iLvl: 18, slot, rarity, archetype: 'caster', rng });
      for (const a of casterItem.affixes) {
        expect(['spellDamage', 'castingSpeed', 'stamina']).toContain(a.stat);
        expect(a.stat).not.toBe('attackDamage');
        expect(a.stat).not.toBe('plusHealing');
        if (a.stat === 'spellDamage') sawCasterSpellDmg = true;
      }

      const healerItem = generateGearItem({ iLvl: 18, slot, rarity, archetype: 'healer', rng });
      for (const a of healerItem.affixes) {
        expect(['castingSpeed', 'plusHealing', 'stamina']).toContain(a.stat);
        expect(a.stat).not.toBe('attackDamage');
        expect(a.stat).not.toBe('spellDamage');
        if (a.stat === 'plusHealing') sawHealerPlusHeal = true;
      }

      const tankItem = generateGearItem({ iLvl: 18, slot, rarity, archetype: 'tank', rng });
      for (const a of tankItem.affixes) {
        expect(a.stat).not.toBe('spellDamage');
        expect(a.stat).not.toBe('plusHealing');
      }

      const meleeItem = generateGearItem({ iLvl: 18, slot, rarity, archetype: 'melee', rng });
      for (const a of meleeItem.affixes) {
        expect(a.stat).not.toBe('spellDamage');
        expect(a.stat).not.toBe('plusHealing');
      }

      const rangedItem = generateGearItem({ iLvl: 18, slot, rarity, archetype: 'ranged', rng });
      for (const a of rangedItem.affixes) {
        expect(a.stat).not.toBe('spellDamage');
        expect(a.stat).not.toBe('plusHealing');
      }
    }

    expect(sawCasterSpellDmg).toBe(true);
    expect(sawHealerPlusHeal).toBe(true);

    // Forge crafting (standard + set) also enforces Caster & Healer stat segregation
    const save = createInitialSave(1_700_000_000_000);
    save.progression.highestClearedFloor = 40;
    save.progression.unlockedSetRecipes = ['arcane_ash', 'sacred_dawn'];
    save.castle.blacksmithLevel = 10;
    save.materials = {
      ironShards: 10_000_000,
      arcaneDust: 10_000_000,
      starCores: 10_000_000,
      bossEssence: 100,
    };
    save.setMaterials = {
      ...zeroSetMaterials(),
      arcane_ash: 10,
      sacred_dawn: 10,
    };

    const craftedCaster = craftStandardItem(save, 'weapon', 'refined', rng, 'caster');
    expect(craftedCaster.ok).toBe(true);
    if (craftedCaster.ok) {
      expect(craftedCaster.item.archetype).toBe('caster');
      expect(craftedCaster.item.affixes.every((a) => a.stat !== 'attackDamage' && a.stat !== 'plusHealing')).toBe(true);
    }

    const craftedAsh = craftSetItem(save, 'arcane_ash', 'weapon', rng);
    expect(craftedAsh.ok).toBe(true);
    if (craftedAsh.ok) {
      expect(craftedAsh.item.archetype).toBe('caster');
      expect(craftedAsh.item.affixes.every((a) => a.stat !== 'attackDamage' && a.stat !== 'plusHealing')).toBe(true);
    }

    const craftedDawn = craftSetItem(save, 'sacred_dawn', 'armor', rng);
    expect(craftedDawn.ok).toBe(true);
    if (craftedDawn.ok) {
      expect(craftedDawn.item.archetype).toBe('healer');
      expect(craftedDawn.item.affixes.every((a) => a.stat !== 'attackDamage' && a.stat !== 'spellDamage')).toBe(true);
    }
  });

  it('gives Morgana spellDamage starter gear, Lyra plusHealing starter gear, and migrates legacy saved caster/healer items cleanly', () => {
    const save = createInitialSave(1_700_000_000_000);

    const lyraWep = save.inventory.find((i) => i.id === save.heroes.lyra.equipment.weaponId)!;
    expect(lyraWep.affixes.some((a) => a.stat === 'plusHealing')).toBe(true);
    expect(lyraWep.affixes.some((a) => a.stat === 'attackDamage')).toBe(false);

    const morganaWep = save.inventory.find((i) => i.id === save.heroes.morgana.equipment.weaponId)!;
    const morganaArm = save.inventory.find((i) => i.id === save.heroes.morgana.equipment.armorId)!;
    expect(morganaWep.affixes.some((a) => a.stat === 'spellDamage')).toBe(true);
    expect(morganaWep.affixes.some((a) => a.stat === 'attackDamage')).toBe(false);
    expect(morganaArm.affixes.some((a) => a.stat === 'spellDamage')).toBe(true);
    expect(morganaArm.affixes.some((a) => a.stat === 'attackDamage')).toBe(false);

    // Build legacy save items to test sanitizeGearItem migration
    const legacyCasterWeapon = {
      id: 'legacy_caster_wep',
      name: 'Old Runestaff',
      slot: 'weapon' as const,
      rarity: 'epic' as const,
      iLvl: 10,
      archetype: 'caster' as const,
      implicit: { stat: 'weaponDamage' as const, value: 30 },
      affixes: [
        { stat: 'attackDamage' as const, mode: 'flat' as const, value: 20 },
        { stat: 'attackDamage' as const, mode: 'pct' as const, value: 0.1 },
        { stat: 'castingSpeed' as const, mode: 'pct' as const, value: 0.08 },
      ],
      gearScore: 100,
    };
    const legacyHealerArmor = {
      id: 'legacy_healer_arm',
      name: 'Old Oracle Robes',
      slot: 'armor' as const,
      rarity: 'blue' as const,
      iLvl: 10,
      archetype: 'healer' as const,
      implicit: { stat: 'baseArmor' as const, value: 40 },
      affixes: [
        { stat: 'attackDamage' as const, mode: 'flat' as const, value: 18 },
        { stat: 'stamina' as const, mode: 'flat' as const, value: 20 },
      ],
      gearScore: 90,
    };
    const untaggedLegacyWeapon = {
      id: 'legacy_untagged_wep',
      name: 'Ancient Blade',
      slot: 'weapon' as const,
      rarity: 'blue' as const,
      iLvl: 5,
      implicit: { stat: 'weaponDamage' as const, value: 20 },
      affixes: [{ stat: 'attackDamage' as const, mode: 'flat' as const, value: 12 }],
      gearScore: 40,
    };
    const dedupeCasterWeapon = {
      id: 'dedupe_caster_wep',
      name: 'Mixed Staff',
      slot: 'weapon' as const,
      rarity: 'blue' as const,
      iLvl: 5,
      archetype: 'caster' as const,
      implicit: { stat: 'weaponDamage' as const, value: 20 },
      affixes: [
        { stat: 'spellDamage' as const, mode: 'flat' as const, value: 15 },
        { stat: 'attackDamage' as const, mode: 'flat' as const, value: 10 },
      ],
      gearScore: 40,
    };
    const legacyCasterMysticTrinket = {
      id: 'legacy_caster_trinket',
      name: 'Old Astral Focus',
      slot: 'trinket' as const,
      rarity: 'mystic' as const,
      iLvl: 20,
      archetype: 'caster' as const,
      affixes: [
        { stat: 'attackDamage' as const, mode: 'pct' as const, value: 0.2 },
        { stat: 'castingSpeed' as const, mode: 'pct' as const, value: 0.2 },
        { stat: 'stamina' as const, mode: 'pct' as const, value: 0.18 },
        { stat: 'attackDamage' as const, mode: 'pct' as const, value: 0.19 },
        { stat: 'castingSpeed' as const, mode: 'pct' as const, value: 0.17 },
      ],
      gearScore: 500,
    };

    save.inventory.push(
      legacyCasterWeapon,
      legacyHealerArmor,
      untaggedLegacyWeapon,
      dedupeCasterWeapon,
    );
    save.pendingIdleLoot.items.push(legacyCasterMysticTrinket);

    const parsed = parseAndValidateSave(serializeSave(save));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const mCaster = parsed.save.inventory.find((i) => i.id === 'legacy_caster_wep')!;
      expect(mCaster.affixes).toEqual([
        { stat: 'spellDamage', mode: 'flat', value: 20 },
        { stat: 'spellDamage', mode: 'pct', value: 0.1 },
        { stat: 'castingSpeed', mode: 'pct', value: 0.08 },
      ]);

      const mHealer = parsed.save.inventory.find((i) => i.id === 'legacy_healer_arm')!;
      expect(mHealer.affixes).toEqual([
        { stat: 'plusHealing', mode: 'flat', value: 18 },
        { stat: 'stamina', mode: 'flat', value: 20 },
      ]);

      const mUntagged = parsed.save.inventory.find((i) => i.id === 'legacy_untagged_wep')!;
      expect(mUntagged.affixes).toEqual([
        { stat: 'attackDamage', mode: 'flat', value: 12 },
      ]);

      const mDedupe = parsed.save.inventory.find((i) => i.id === 'dedupe_caster_wep')!;
      expect(mDedupe.affixes).toEqual([
        { stat: 'spellDamage', mode: 'flat', value: 15 },
      ]);

      const mTrinket = parsed.save.pendingIdleLoot.items.find(
        (i) => i.id === 'legacy_caster_trinket',
      )!;
      expect(mTrinket.affixes).toHaveLength(5);
      expect(mTrinket.affixes.filter((a) => a.stat === 'spellDamage')).toHaveLength(2);
      expect(mTrinket.affixes.some((a) => a.stat === 'attackDamage')).toBe(false);
    }
  });

  it('computes spellDamage and plusHealing across base stats, Barracks, Gear Sets, and Talents', () => {
    const save = createInitialSave(1_700_000_000_000);

    // Starter Floor 1 squished stats:
    // Morgana: base SD 8 + 3 flat * (1 + 0.06) = round(11 * 1.06) = 12
    // Lyra: base PH 6 + 3 flat = 9
    // Valeria / Kael / Sylva: SD 0, PH 0
    const morStarter = computeHeroStats('morgana', save, 1);
    const lyrStarter = computeHeroStats('lyra', save, 1);
    const valStarter = computeHeroStats('valeria', save, 1);
    const kaeStarter = computeHeroStats('kael', save, 1);
    expect(morStarter.spellDamage).toBe(12);
    expect(morStarter.plusHealing).toBe(0);
    expect(lyrStarter.plusHealing).toBe(9);
    expect(lyrStarter.spellDamage).toBe(0);
    expect(valStarter.spellDamage).toBe(0);
    expect(valStarter.plusHealing).toBe(0);
    expect(kaeStarter.spellDamage).toBe(0);
    expect(kaeStarter.plusHealing).toBe(0);

    // Barracks Lv 6 (+20% base stats) scales Morgana spellDamage & Lyra plusHealing
    save.castle.barracksLevel = 6;
    const morBarracks = computeHeroStats('morgana', save, 1);
    const lyrBarracks = computeHeroStats('lyra', save, 1);
    expect(morBarracks.spellDamage).toBeGreaterThan(morStarter.spellDamage);
    expect(lyrBarracks.plusHealing).toBeGreaterThan(lyrStarter.plusHealing);

    // Arcane Ash 2/3 (+18% spellDamage) & Living Flame talent (sdPct +27% at rank 3)
    const ashWep = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'epic',
      setId: 'arcane_ash',
      forcedAffixes: [{ stat: 'spellDamage', mode: 'flat', value: 20 }],
    });
    const ashArm = generateGearItem({
      iLvl: 10,
      slot: 'armor',
      rarity: 'epic',
      setId: 'arcane_ash',
      forcedAffixes: [{ stat: 'stamina', mode: 'flat', value: 15 }],
    });
    save.inventory.push(ashWep, ashArm);
    save.heroes.morgana.equipment.weaponId = ashWep.id;
    save.heroes.morgana.equipment.armorId = ashArm.id;
    const morWithAsh = computeHeroStats('morgana', save, 10);
    // Base 8 * 1.2 = 9.6 + 20 flat = 29.6; * (1 + 0.18) = round(34.928) = 35
    expect(morWithAsh.spellDamage).toBe(35);

    save.heroes.morgana.allocatedTalents = { mor_a_1a: 3 };
    const morWithTalent = computeHeroStats('morgana', save, 10);
    // 29.6 * (1 + 0.18 + 0.27) = round(42.92) = 43
    expect(morWithTalent.spellDamage).toBe(43);

    // Switch Morgana to Branch B with Mana Barrier (mor_b_1b rank 3 -> +18% sdPct)
    save.heroes.morgana.activeBranch = 'B';
    save.heroes.morgana.allocatedTalents = { mor_b_1b: 3 };
    const morBranchB = computeHeroStats('morgana', save, 10);
    // 29.6 * (1 + 0.18 + 0.18) = round(40.256) = 40
    expect(morBranchB.spellDamage).toBe(40);

    // Sacred Dawn 2/3 (+15% plusHealing) & Sacred Smite (lyr_b_1a phPct +24% at rank 3)
    const dawnWep = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'epic',
      setId: 'sacred_dawn',
      forcedAffixes: [{ stat: 'plusHealing', mode: 'flat', value: 10 }],
    });
    const dawnArm = generateGearItem({
      iLvl: 10,
      slot: 'armor',
      rarity: 'epic',
      setId: 'sacred_dawn',
      forcedAffixes: [{ stat: 'stamina', mode: 'flat', value: 15 }],
    });
    save.inventory.push(dawnWep, dawnArm);
    save.heroes.lyra.equipment.weaponId = dawnWep.id;
    save.heroes.lyra.equipment.armorId = dawnArm.id;
    const lyrWithDawn = computeHeroStats('lyra', save, 10);
    // Base 6 * 1.2 = 7.2 + 10 = 17.2; * 1.15 = round(19.78) = 20
    expect(lyrWithDawn.plusHealing).toBe(20);

    save.heroes.lyra.activeBranch = 'B';
    save.heroes.lyra.allocatedTalents = { lyr_b_1a: 3 };
    const lyrWithSmite = computeHeroStats('lyra', save, 10);
    // 17.2 * (1 + 0.15 + 0.24) = round(23.908) = 24
    expect(lyrWithSmite.plusHealing).toBe(24);

    // Branch A Devout Heart (lyr_a_1b) keeps feeding healingPowerPct
    save.heroes.lyra.activeBranch = 'A';
    save.heroes.lyra.allocatedTalents = { lyr_a_1b: 3 };
    const lyrBranchA = computeHeroStats('lyra', save, 10);
    expect(lyrBranchA.plusHealing).toBe(20);
    expect(lyrBranchA.healingPowerPct).toBeCloseTo(0.24, 5);
  });
});
