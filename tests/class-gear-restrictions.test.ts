import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_IDS, RARITY_ORDER } from '../src/data';
import {
  GEAR_SLOTS,
  ITEM_ARCHETYPES,
  SET_ALLOWED_ARCHETYPES,
  canHeroEquipItem,
  craftSetItem,
  createInitialSave,
  generateGearItem,
  getEligibleHeroIdsForItem,
  getHeroArchetypeById,
  getHeroIdForArchetype,
  parseAndValidateSave,
  serializeSave,
  shouldAutoSalvage,
  zeroSetMaterials,
} from '../src/engine';
import { useGameStore } from '../src/store/gameStore';
import { getGearArtworkPath } from '../src/ui/shared/GameArt';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('5-Class Gear Icons, Strict Class Restrictions & Save Migration', () => {
  it('provides all 60 class x slot x tier gear icon assets on disk and resolves paths accurately', () => {
    expect(ITEM_ARCHETYPES).toHaveLength(5);
    expect(GEAR_SLOTS).toHaveLength(3);
    expect(RARITY_ORDER).toHaveLength(4);

    const publicDir = path.resolve(process.cwd(), 'public');
    const seenPaths = new Set<string>();

    for (const archetype of ITEM_ARCHETYPES) {
      for (const slot of GEAR_SLOTS) {
        for (const rarity of RARITY_ORDER) {
          const urlPath = getGearArtworkPath(slot, rarity, archetype);
          expect(urlPath).toBe(`/assets/gear/${archetype}-${slot}-${rarity}.jpg`);
          seenPaths.add(urlPath);

          const diskPath = path.join(publicDir, urlPath.replace(/^\//, ''));
          expect(existsSync(diskPath), `Missing icon: ${diskPath}`).toBe(true);
          expect(statSync(diskPath).size).toBeGreaterThan(2000);
        }
      }
    }

    expect(seenPaths.size).toBe(60);

    // Fallback for legacy untagged items without archetype
    expect(getGearArtworkPath('weapon', 'blue', undefined)).toBe('/assets/gear/weapon.jpg');
    expect(getGearArtworkPath('armor', 'epic', undefined)).toBe('/assets/gear/armor.jpg');
    expect(getGearArtworkPath('trinket', 'mystic', undefined)).toBe('/assets/gear/trinket.jpg');
  });

  it('strictly restricts typed gear to its matching class hero in engine helpers and gameStore.equipItem', () => {
    const rng = createSeededRng(101);
    const save = createInitialSave(1_700_000_000_000);

    const healerStaff = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'epic',
      archetype: 'healer',
      rng,
    });
    const rangedBow = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'legendary',
      archetype: 'ranged',
      rng,
    });
    const meleeDaggers = generateGearItem({
      iLvl: 10,
      slot: 'weapon',
      rarity: 'mystic',
      archetype: 'melee',
      rng,
    });

    // Helper checks: strict 1-to-1 class mapping
    for (const heroId of HERO_IDS) {
      const heroArch = getHeroArchetypeById(heroId);
      expect(getHeroIdForArchetype(heroArch)).toBe(heroId);
      expect(canHeroEquipItem(heroId, healerStaff)).toBe(heroId === 'lyra');
      expect(canHeroEquipItem(heroId, rangedBow)).toBe(heroId === 'sylva');
      expect(canHeroEquipItem(heroId, meleeDaggers)).toBe(heroId === 'kael');
    }

    expect(getEligibleHeroIdsForItem(healerStaff)).toEqual(['lyra']);
    expect(getEligibleHeroIdsForItem(rangedBow)).toEqual(['sylva']);
    expect(getEligibleHeroIdsForItem(meleeDaggers)).toEqual(['kael']);

    // Store equipItem rejects cross-class equips and accepts matching-class equips
    save.inventory.push(healerStaff, rangedBow, meleeDaggers);
    useGameStore.setState({ save });

    const valeriaBefore = useGameStore.getState().save.heroes.valeria.equipment.weaponId;
    const kaelBefore = useGameStore.getState().save.heroes.kael.equipment.weaponId;
    const sylvaBefore = useGameStore.getState().save.heroes.sylva.equipment.weaponId;

    // Cross-class attempts must be rejected
    useGameStore.getState().equipItem('valeria', healerStaff.id);
    expect(useGameStore.getState().save.heroes.valeria.equipment.weaponId).toBe(valeriaBefore);

    useGameStore.getState().equipItem('kael', rangedBow.id);
    expect(useGameStore.getState().save.heroes.kael.equipment.weaponId).toBe(kaelBefore);

    useGameStore.getState().equipItem('sylva', meleeDaggers.id);
    expect(useGameStore.getState().save.heroes.sylva.equipment.weaponId).toBe(sylvaBefore);

    // Matching-class equips succeed
    useGameStore.getState().equipItem('lyra', healerStaff.id);
    expect(useGameStore.getState().save.heroes.lyra.equipment.weaponId).toBe(healerStaff.id);

    useGameStore.getState().equipItem('sylva', rangedBow.id);
    expect(useGameStore.getState().save.heroes.sylva.equipment.weaponId).toBe(rangedBow.id);

    useGameStore.getState().equipItem('kael', meleeDaggers.id);
    expect(useGameStore.getState().save.heroes.kael.equipment.weaponId).toBe(meleeDaggers.id);
  });

  it('migrates legacy dps items cleanly and unequips cross-class items on save load without losing inventory', () => {
    const base = createInitialSave(1_700_000_000_000);
    const raw = JSON.parse(serializeSave(base)) as {
      heroes: Record<string, { equipment: Record<string, string | null> }>;
      inventory: Array<Record<string, unknown>>;
    };

    // Simulate a legacy save where Kael & Sylva wore `archetype: 'dps'`
    const kaelWepId = raw.heroes.kael.equipment.weaponId!;
    const sylvaWepId = raw.heroes.sylva.equipment.weaponId!;
    const lyraWepId = raw.heroes.lyra.equipment.weaponId!;

    for (const item of raw.inventory) {
      if (item.id === kaelWepId || item.id === sylvaWepId) {
        item.archetype = 'dps';
      }
    }

    // Add unequipped legacy 'dps' items (ranged bow & melee dagger)
    raw.inventory.push(
      {
        id: 'legacy_dps_bow',
        name: 'Runed Hunter Recurve',
        slot: 'weapon',
        rarity: 'epic',
        iLvl: 12,
        archetype: 'dps',
        implicit: { stat: 'weaponDamage', value: 25 },
        affixes: [{ stat: 'attackDamage', mode: 'flat', value: 15 }],
        gearScore: 100,
      },
      {
        id: 'legacy_dps_dagger',
        name: 'Gilded Shadow Dirk',
        slot: 'weapon',
        rarity: 'epic',
        iLvl: 12,
        archetype: 'dps',
        implicit: { stat: 'weaponDamage', value: 25 },
        affixes: [{ stat: 'attackDamage', mode: 'flat', value: 15 }],
        gearScore: 100,
      },
    );

    // Simulate a legacy cross-class equip: Valeria wearing Lyra's healer weapon
    raw.heroes.valeria.equipment.weaponId = lyraWepId;

    const parsed = parseAndValidateSave(JSON.stringify(raw));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const { save } = parsed;
    const kaelWep = save.inventory.find((i) => i.id === kaelWepId);
    const sylvaWep = save.inventory.find((i) => i.id === sylvaWepId);
    const legacyBow = save.inventory.find((i) => i.id === 'legacy_dps_bow');
    const legacyDagger = save.inventory.find((i) => i.id === 'legacy_dps_dagger');
    const lyraWep = save.inventory.find((i) => i.id === lyraWepId);

    // Equipped legacy 'dps' items migrated based on wearer and remain equipped
    expect(kaelWep?.archetype).toBe('melee');
    expect(save.heroes.kael.equipment.weaponId).toBe(kaelWepId);
    expect(sylvaWep?.archetype).toBe('ranged');
    expect(save.heroes.sylva.equipment.weaponId).toBe(sylvaWepId);

    // Unequipped legacy 'dps' items migrated cleanly by name
    expect(legacyBow?.archetype).toBe('ranged');
    expect(legacyDagger?.archetype).toBe('melee');

    // Cross-class item automatically unequipped from Valeria, never deleted from inventory
    expect(save.heroes.valeria.equipment.weaponId).toBeNull();
    expect(lyraWep).toBeDefined();
    expect(save.heroes.lyra.equipment.weaponId).toBe(lyraWepId);
  });

  it('evaluates Auto-Salvage keepUpgrades per matching class hero instead of across mismatched classes', () => {
    const rng = createSeededRng(505);
    const save = createInitialSave(1_700_000_000_000);
    save.castle.blacksmithLevel = 6;
    save.castle.autoSalvage = {
      enabled: true,
      rarities: ['blue', 'epic'],
      keepUpgrades: true,
    };

    // Give Valeria a strong iLvl 20 Tank weapon while Lyra still has starter iLvl 1 weapon (13 GS)
    const strongTankWep = generateGearItem({
      iLvl: 20,
      slot: 'weapon',
      rarity: 'epic',
      archetype: 'tank',
      rng,
    });
    save.inventory.push(strongTankWep);
    save.heroes.valeria.equipment.weaponId = strongTankWep.id;

    // A mid-tier Tank weapon (> Lyra's 13 GS, but < Valeria's strongTankWep) must be auto-salvaged
    const weakTankWep = generateGearItem({
      iLvl: 5,
      slot: 'weapon',
      rarity: 'blue',
      archetype: 'tank',
      rng,
    });
    expect(weakTankWep.gearScore).toBeGreaterThan(13);
    expect(weakTankWep.gearScore).toBeLessThan(strongTankWep.gearScore);
    expect(shouldAutoSalvage(weakTankWep, save)).toBe(true);

    // A mid-tier Healer weapon (> Lyra's 13 GS) must be protected as an upgrade for Lyra
    const goodHealerWep = generateGearItem({
      iLvl: 5,
      slot: 'weapon',
      rarity: 'blue',
      archetype: 'healer',
      rng,
    });
    expect(shouldAutoSalvage(goodHealerWep, save)).toBe(false);
  });

  it('supports class-targeted Master Set crafting for multi-class sets and enforces single-class sets', () => {
    const rng = createSeededRng(707);
    const save = createInitialSave(1_700_000_000_000);
    save.progression.highestClearedFloor = 50;
    save.progression.unlockedSetRecipes = [
      'bastions_aegis',
      'crimson_fang',
      'sovereigns_banner',
    ];
    save.castle.blacksmithLevel = 10;
    save.materials = {
      ironShards: 100_000_000,
      arcaneDust: 100_000_000,
      starCores: 100_000_000,
      bossEssence: 1000,
    };
    save.setMaterials = {
      ...zeroSetMaterials(),
      bastions_aegis: 20,
      crimson_fang: 20,
      sovereigns_banner: 20,
    };

    expect(SET_ALLOWED_ARCHETYPES.crimson_fang).toEqual(['melee', 'ranged']);
    expect(SET_ALLOWED_ARCHETYPES.sovereigns_banner).toEqual(ITEM_ARCHETYPES);

    // Crimson Fang targeted to Ranged -> Sylva
    const cfRanged = craftSetItem(save, 'crimson_fang', 'weapon', rng, 'ranged');
    expect(cfRanged.ok).toBe(true);
    if (cfRanged.ok) expect(cfRanged.item.archetype).toBe('ranged');

    // Crimson Fang targeted to Melee -> Kael
    const cfMelee = craftSetItem(save, 'crimson_fang', 'trinket', rng, 'melee');
    expect(cfMelee.ok).toBe(true);
    if (cfMelee.ok) expect(cfMelee.item.archetype).toBe('melee');

    // Crimson Fang given an invalid class ('healer') still produces only melee or ranged
    const cfFallback = craftSetItem(save, 'crimson_fang', 'armor', rng, 'healer');
    expect(cfFallback.ok).toBe(true);
    if (cfFallback.ok) expect(['melee', 'ranged']).toContain(cfFallback.item.archetype);

    // Bastion's Aegis always binds to Tank even if another class is passed
    const bastion = craftSetItem(save, 'bastions_aegis', 'armor', rng, 'caster');
    expect(bastion.ok).toBe(true);
    if (bastion.ok) expect(bastion.item.archetype).toBe('tank');

    // Sovereign's Banner honors any of the 5 classes
    for (const arch of ITEM_ARCHETYPES) {
      const sov = craftSetItem(save, 'sovereigns_banner', 'trinket', rng, arch);
      expect(sov.ok).toBe(true);
      if (sov.ok) expect(sov.item.archetype).toBe(arch);
    }
  });
});
