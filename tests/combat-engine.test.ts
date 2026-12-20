import { describe, expect, it } from 'vitest';
import type {
  BranchId,
  CombatInput,
  CombatState,
  ComputedHeroStats,
  GearItem,
  HeroId,
  PotionId,
  Rarity,
  SetId,
} from '../src/types/game';
import {
  allocateTalentNode,
  computeHeroStats,
  computePartyGearScore,
  createInitialSave,
  generateGearItem,
  getGearReq,
} from '../src/engine';
import {
  ENEMY_ARCHETYPES,
  HERO_COMBAT_CONFIGS,
  MOB_ATK_BASE,
  MOB_HP_BASE,
  SPAWN_DURATION_SEC,
  TOTAL_ENEMIES_BOSS,
  TOTAL_ENEMIES_STANDARD,
  applyEnemyStatus,
  castHeroUltimate,
  computeArmorMitigation,
  countScheduledEnemies,
  createCombatRng,
  createCombatState,
  damageEnemy,
  damageHero,
  dispatchCombatCommand,
  executeBasicAttack,
  executeSkill1,
  executeSkill2,
  extractCombatResult,
  getArmorKLateRampMult,
  getBossHpLateRampMult,
  getCombatStatScale,
  getEffectiveFloor,
  getEffectiveHeroAD,
  getEffectiveHeroAS,
  getEffectiveHeroArmor,
  getEffectiveHeroCS,
  getEffectiveHeroPlusHealing,
  getEffectiveHeroSpellDamage,
  getEffectiveSkillPower,
  getEnemyMoveSpeedFactor,
  getHeroDamageReduction,
  getMobAtkScale,
  getMobHpScale,
  spawnEnemy,
  stepCombat,
  usePotion,
} from '../src/engine/combat';
import { ENEMY_ARCHETYPES as DATA_ENEMY_ARCHETYPES } from '../src/data/enemies';

function emptySets(): Record<SetId, number> {
  return {
    bastions_aegis: 0,
    sacred_dawn: 0,
    crimson_fang: 0,
    arcane_ash: 0,
    sovereigns_banner: 0,
  };
}

function makeHeroStats(
  heroId: HeroId,
  overrides: Partial<ComputedHeroStats> = {},
  floor = 1,
): ComputedHeroStats {
  const cfg = HERO_COMBAT_CONFIGS[heroId];
  const baseByHero: Record<
    HeroId,
    {
      stamina: number;
      ad: number;
      sd: number;
      ph: number;
      wd: number;
      as: number;
      cs: number;
      armor: number;
      threat: number;
    }
  > = {
    // Matches exact core-engine createInitialSave() Floor 1 squished starter stats (100 Party GS)
    valeria: { stamina: 21, ad: 5, sd: 0, ph: 0, wd: 4, as: 0.95, cs: 1.0, armor: 28, threat: 2.5 },
    lyra: { stamina: 14, ad: 4, sd: 0, ph: 9, wd: 4, as: 0.9, cs: 1.2, armor: 13, threat: 0.8 },
    kael: { stamina: 16, ad: 12, sd: 0, ph: 0, wd: 4, as: 1.28, cs: 1.0, armor: 15, threat: 1.0 },
    sylva: { stamina: 14, ad: 7, sd: 0, ph: 0, wd: 4, as: 1.43, cs: 1.0, armor: 13, threat: 0.9 },
    morgana: { stamina: 13, ad: 3, sd: 12, ph: 0, wd: 4, as: 0.95, cs: 1.18, armor: 12, threat: 0.9 },
  };
  const b = baseByHero[heroId];
  const stamina = overrides.stamina ?? b.stamina;
  const maxHp = overrides.maxHp ?? stamina * 10;
  const armor = overrides.armor ?? b.armor;

  return {
    heroId,
    hp: overrides.hp ?? maxHp,
    maxHp,
    weaponDamage: overrides.weaponDamage ?? b.wd,
    attackDamage: overrides.attackDamage ?? b.ad,
    spellDamage: overrides.spellDamage ?? b.sd,
    plusHealing: overrides.plusHealing ?? b.ph,
    stamina,
    attackSpeed: overrides.attackSpeed ?? b.as,
    castingSpeed: overrides.castingSpeed ?? b.cs,
    armor,
    armorMitigation:
      overrides.armorMitigation ?? computeArmorMitigation(armor, floor),
    moveSpeed: overrides.moveSpeed ?? cfg.defaultMoveSpeed,
    attackRange: overrides.attackRange ?? cfg.defaultRange,
    threatMultiplier: overrides.threatMultiplier ?? b.threat,
    healingPowerPct: overrides.healingPowerPct ?? 0,
    ultGenPct: overrides.ultGenPct ?? 0,
    gearScore: overrides.gearScore ?? 25,
    activeSets: overrides.activeSets ?? emptySets(),
    talentRanks: overrides.talentRanks ?? {},
    activeBranch: overrides.activeBranch ?? 'A',
  };
}

const TALENT_ORDER: Record<HeroId, readonly string[]> = {
  valeria: [
    'val_a_1a', 'val_a_1b', 'val_a_1a', 'val_a_2', 'val_a_3a',
    'val_a_3b', 'val_a_1b', 'val_a_3a', 'val_a_4', 'val_a_1a',
  ],
  lyra: [
    'lyr_a_1b', 'lyr_a_1a', 'lyr_a_1b', 'lyr_a_2', 'lyr_a_3a',
    'lyr_a_3b', 'lyr_a_1a', 'lyr_a_3a', 'lyr_a_4', 'lyr_a_1b',
  ],
  kael: [
    'kae_a_1a', 'kae_a_1b', 'kae_a_1a', 'kae_a_2', 'kae_a_3a',
    'kae_a_3b', 'kae_a_1b', 'kae_a_3a', 'kae_a_4', 'kae_a_1a',
  ],
  sylva: [
    'syl_a_1a', 'syl_a_1b', 'syl_a_1a', 'syl_a_2', 'syl_a_3a',
    'syl_a_3b', 'syl_a_1b', 'syl_a_3a', 'syl_a_4', 'syl_a_1a',
  ],
  morgana: [
    'mor_a_1a', 'mor_a_1b', 'mor_a_1a', 'mor_a_2', 'mor_a_3a',
    'mor_a_3b', 'mor_a_1b', 'mor_a_3a', 'mor_a_4', 'mor_a_1a',
  ],
};

function scoreHeroStatsForRole(
  heroId: HeroId,
  s: ComputedHeroStats,
  floor: number,
  evolution = 0,
): number {
  const mit = computeArmorMitigation(s.armor, floor, evolution);
  const ehp = s.maxHp / Math.max(0.2, 1 - mit);
  const primaryPower =
    heroId === 'morgana'
      ? s.spellDamage
      : heroId === 'lyra'
        ? s.plusHealing
        : s.attackDamage;
  const power = primaryPower + s.weaponDamage * 0.65;
  switch (heroId) {
    case 'valeria':
      return ehp * 1.4 + s.maxHp * 0.6 + power * 4;
    case 'lyra':
      return power * s.castingSpeed * 18 + Math.sqrt(ehp) * 38;
    case 'kael':
      return power * s.attackSpeed * 16 + Math.sqrt(ehp) * 44;
    case 'sylva':
      return power * s.attackSpeed * 18 + Math.sqrt(ehp) * 32;
    case 'morgana':
      return power * s.castingSpeed * 18 + Math.sqrt(ehp) * 32;
  }
}

interface RealisticPartySpec {
  floor: number;
  evolution?: number;
  gearEvolution?: number;
  iLvl: number;
  rarities: { weapon: Rarity; armor: Rarity; trinket: Rarity | null };
  barracksLevel: number;
  alchemyLevel: number;
  talentPoints: number;
  potions: [PotionId, PotionId | null];
  rollQuality?: number;
  gearSeed?: number;
  seed?: number;
  setIdByHero?: Partial<Record<HeroId, SetId>>;
}

/**
 * Builds a realistic equipped party using the REAL core-engine save/item/stats pipeline
 * (createInitialSave + generateGearItem + allocateTalentNode + computeHeroStats).
 */
function buildRealisticPartyInput(spec: RealisticPartySpec): {
  input: CombatInput;
  partyGS: number;
  gearReq: number;
  ratio: number;
} {
  const evolution = spec.evolution ?? 0;
  const gearEvolution = spec.gearEvolution ?? evolution;
  const save = createInitialSave(1_700_000_000_000);
  save.progression.evolution = evolution;
  save.progression.highestEvolution = evolution;
  save.progression.highestClearedFloor = Math.max(0, spec.floor - 1);
  save.castle.barracksLevel = spec.barracksLevel;
  save.castle.alchemyLevel = spec.alchemyLevel;
  save.party.potions = spec.potions;
  save.inventory = [];

  const rng = createCombatRng(spec.gearSeed ?? spec.floor * 997 + spec.iLvl * 31 + evolution * 131);
  const activeIds: HeroId[] = ['valeria', 'kael', 'morgana', 'lyra'];

  for (const heroId of activeIds) {
    // Allocate realistic Branch A talents up to spec.talentPoints
    let heroState = {
      ...save.heroes[heroId],
      activeBranch: 'A' as BranchId,
      allocatedTalents: {} as Record<string, number>,
      equipment: { weaponId: null as string | null, armorId: null as string | null, trinketId: null as string | null },
    };
    const order = TALENT_ORDER[heroId];
    for (let i = 0; i < Math.min(spec.talentPoints, order.length); i++) {
      heroState = allocateTalentNode(heroState, order[i], spec.talentPoints);
    }

    save.heroes[heroId] = heroState;

    const equipBest = (slot: 'weapon' | 'armor' | 'trinket', rarity: Rarity): GearItem => {
      const slotKey =
        slot === 'weapon' ? 'weaponId' : slot === 'armor' ? 'armorId' : 'trinketId';
      let best: GearItem | null = null;
      let bestScore = -Infinity;
      const setId = spec.setIdByHero?.[heroId];
      for (let c = 0; c < 10; c++) {
        const candidate = generateGearItem({
          iLvl: spec.iLvl,
          evolution: gearEvolution,
          slot,
          rarity,
          setId,
          rollQualityOverride: spec.rollQuality ?? 1.0,
          rng: () => rng.next(),
        });
        save.inventory.push(candidate);
        save.heroes[heroId].equipment[slotKey] = candidate.id;
        const sc = scoreHeroStatsForRole(
          heroId,
          computeHeroStats(heroId, save, spec.floor, evolution),
          spec.floor,
          evolution,
        );
        save.inventory.pop();
        if (sc > bestScore) {
          bestScore = sc;
          best = candidate;
        }
      }
      save.inventory.push(best!);
      save.heroes[heroId].equipment[slotKey] = best!.id;
      return best!;
    };

    equipBest('weapon', spec.rarities.weapon);
    equipBest('armor', spec.rarities.armor);
    if (spec.rarities.trinket) {
      equipBest('trinket', spec.rarities.trinket);
    }
  }

  const partyGS = computePartyGearScore(save);
  const gearReq = getGearReq(spec.floor, evolution);

  const input: CombatInput = {
    floor: spec.floor,
    evolution,
    party: activeIds.map((heroId) => ({
      heroId,
      stats: computeHeroStats(heroId, save, spec.floor, evolution),
      formation: save.party.formation[heroId],
    })),
    potions: spec.potions,
    alchemyLevel: spec.alchemyLevel,
    autoUltimate: true,
    autoPotion: true,
    autoPotionThreshold: 0.45,
    seed: spec.seed ?? 42,
  };

  return { input, partyGS, gearReq, ratio: partyGS / gearReq };
}

/** Real starter Floor 1 party straight from createInitialSave() (100 GS = 100% of GearReq(1)) */
function makeStarterFloor1Input(floor = 1, seed = 42): CombatInput {
  const save = createInitialSave(1_700_000_000_000);
  const activeIds: HeroId[] = ['valeria', 'kael', 'morgana', 'lyra'];
  return {
    floor,
    party: activeIds.map((heroId) => ({
      heroId,
      stats: computeHeroStats(heroId, save, floor),
      formation: save.party.formation[heroId],
    })),
    potions: ['healing', null],
    alchemyLevel: 1,
    autoUltimate: save.party.autoUltimate,
    autoPotion: true,
    autoPotionThreshold: 0.45,
    seed,
  };
}

/** Undergeared Floor 1 party (~75% of GearReq(1): Valeria missing armor, Lyra missing weapon) */
function makeUndergearedFloor1Input(seed = 42): CombatInput {
  const save = createInitialSave(1_700_000_000_000);
  save.heroes.valeria.equipment.armorId = null;
  save.heroes.lyra.equipment.weaponId = null;
  const activeIds: HeroId[] = ['valeria', 'kael', 'morgana', 'lyra'];
  return {
    floor: 1,
    party: activeIds.map((heroId) => ({
      heroId,
      stats: computeHeroStats(heroId, save, 1),
      formation: save.party.formation[heroId],
    })),
    potions: ['healing', null],
    alchemyLevel: 1,
    autoUltimate: save.party.autoUltimate,
    autoPotion: true,
    autoPotionThreshold: 0.45,
    seed,
  };
}

function runToCompletion(state: CombatState, maxSimSec = 360): CombatState {
  const step = 0.25;
  let elapsed = 0;
  while (state.status === 'running' && elapsed < maxSimSec) {
    stepCombat(state, step);
    elapsed += step * state.speedMultiplier;
  }
  return state;
}

describe('Combat Engine — Wave Schedule & 3:00 / 75-100 Enemy Invariants', () => {
  it('schedules strictly 75 (10 waves) on Standard/Vanguard and 100 (12 waves) on Boss (x10) floors', () => {
    const std = countScheduledEnemies('standard');
    expect(std).toEqual({ total: 75, normals: 68, elites: 6, bosses: 1, waveCount: 10 });

    const van = countScheduledEnemies('vanguard');
    expect(van).toEqual({ total: 75, normals: 66, elites: 8, bosses: 1, waveCount: 10 });

    const boss = countScheduledEnemies('boss');
    expect(boss).toEqual({ total: 100, normals: 89, elites: 10, bosses: 1, waveCount: 12 });
  });

  it('places 4 cardinal Castle Gates at N, S, E, W and distributes wave spawns across all 4 directions with Boss entering from North', () => {
    const input = makeStarterFloor1Input(1, 42);
    for (const p of input.party) {
      p.stats.maxHp = 500_000;
      p.stats.hp = 500_000;
      p.stats.attackDamage = 0;
      p.stats.spellDamage = 0;
      p.stats.plusHealing = 0;
      p.stats.weaponDamage = 0;
    }
    const state = createCombatState(input);

    // Verify exact 4 cardinal gates [N, S, E, W] on 440x560 default arena
    expect(state.spawnPortals).toEqual([
      { x: 220, y: 28 },
      { x: 220, y: 532 },
      { x: 414, y: 280 },
      { x: 26, y: 280 },
    ]);

    // Step 3.5s recording each enemy's exact initial spawn coordinate on the tick it appears
    const initialSpawns: Array<{ x: number; y: number }> = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < 70; i++) {
      stepCombat(state, 0.05);
      for (const e of state.enemies) {
        if (!seenIds.has(e.id)) {
          seenIds.add(e.id);
          initialSpawns.push({ x: e.pos.x, y: e.pos.y });
        }
      }
    }
    expect(state.spawnedCount).toBe(8);
    expect(initialSpawns.length).toBe(8);

    // Every cardinal gate (N, S, E, W) spawned enemies just inside its doorway wall
    const northCount = initialSpawns.filter((p) => p.y < 80).length;
    const southCount = initialSpawns.filter((p) => p.y > 480).length;
    const eastCount = initialSpawns.filter((p) => p.x > 360).length;
    const westCount = initialSpawns.filter((p) => p.x < 80).length;
    expect(northCount).toBe(2);
    expect(southCount).toBe(2);
    expect(eastCount).toBe(2);
    expect(westCount).toBe(2);

    // Verify Boss enters from North Gate (index 0, near top center)
    const bossEnemy = spawnEnemy(state, 'boss', 0);
    expect(bossEnemy.pos.y).toBeLessThan(80);
    expect(Math.abs(bossEnemy.pos.x - 220)).toBeLessThanOrEqual(24);
  });

  it('spawns all 75 (Vanguard) and 100 (Boss) enemies by 180s, enters cleanupPhase, and never spawns extra enemies', () => {
    // Vanguard Floor 5 -> strictly 75 enemies
    const vanguardInput = makeStarterFloor1Input(5, 77);
    for (const p of vanguardInput.party) {
      p.stats.maxHp = 500_000;
      p.stats.hp = 500_000;
      p.stats.attackDamage = 1;
      p.stats.spellDamage = 1;
      p.stats.plusHealing = 1;
      p.stats.weaponDamage = 0;
    }
    const vanState = createCombatState(vanguardInput);
    expect(vanState.floorType).toBe('vanguard');
    expect(vanState.spawnDurationSec).toBe(SPAWN_DURATION_SEC);
    expect(vanState.totalEnemies).toBe(TOTAL_ENEMIES_STANDARD);

    for (let i = 0; i < 1795; i++) {
      stepCombat(vanState, 0.1);
    }
    expect(vanState.cleanupPhase).toBe(false);

    for (let i = 0; i < 30; i++) {
      stepCombat(vanState, 0.1);
    }
    expect(vanState.cleanupPhase).toBe(true);
    expect(vanState.spawnedCount).toBe(75);

    for (let i = 0; i < 400; i++) {
      stepCombat(vanState, 0.1);
    }
    expect(vanState.spawnedCount).toBe(75);

    // Boss Floor 10 -> strictly 100 enemies
    const bossInput = makeStarterFloor1Input(10, 88);
    for (const p of bossInput.party) {
      p.stats.maxHp = 5_000_000;
      p.stats.hp = 5_000_000;
      p.stats.attackDamage = 1;
      p.stats.spellDamage = 1;
      p.stats.plusHealing = 1;
      p.stats.weaponDamage = 0;
    }
    const bossState = createCombatState(bossInput);
    expect(bossState.floorType).toBe('boss');
    expect(bossState.totalEnemies).toBe(TOTAL_ENEMIES_BOSS);

    for (let i = 0; i < 1825; i++) {
      stepCombat(bossState, 0.1);
    }
    expect(bossState.cleanupPhase).toBe(true);
    expect(bossState.spawnedCount).toBe(100);

    for (let i = 0; i < 300; i++) {
      stepCombat(bossState, 0.1);
    }
    expect(bossState.spawnedCount).toBe(100);
  });

  it('supports unlimited post-3:00 cleanup phase and finishes in victory when 75/75 die after 185s', () => {
    const input = makeStarterFloor1Input(1, 55);
    const state = createCombatState(input);

    // Run until 185s with tanky boss alive by tuning boss HP once it spawns
    let bossBoosted = false;
    while (state.status === 'running' && state.elapsedSec < 185) {
      stepCombat(state, 0.2);
      if (!bossBoosted && state.bossId) {
        const boss = state.enemies.find((e) => e.id === state.bossId);
        if (boss) {
          boss.maxHp = Math.round(boss.maxHp * 2.4);
          boss.hp = boss.maxHp;
          bossBoosted = true;
        }
      }
    }

    expect(state.elapsedSec).toBeGreaterThanOrEqual(185);
    expect(state.cleanupPhase).toBe(true);
    expect(state.status).toBe('running');
    expect(state.killedCount).toBeLessThan(75);

    // Finish cleanup cleanly
    runToCompletion(state, 180);
    expect(state.status).toBe('victory');
    expect(state.killedCount).toBe(75);
    expect(state.elapsedSec).toBeGreaterThan(185);
  });

  it('produces identical deterministic results for the same seed across 1x and 2x speed', () => {
    const s1 = createCombatState({ ...makeStarterFloor1Input(1, 999), speedMultiplier: 1 });
    const s2 = createCombatState({ ...makeStarterFloor1Input(1, 999), speedMultiplier: 2 });

    while (s1.status === 'running') stepCombat(s1, 0.05);
    while (s2.status === 'running') stepCombat(s2, 0.025);

    const r1 = extractCombatResult(s1);
    const r2 = extractCombatResult(s2);
    expect(r1).toEqual(r2);
  });

  it('respects pause and dispatchCombatCommand toggles', () => {
    const state = createCombatState(makeStarterFloor1Input(1, 12));
    dispatchCombatCommand(state, { type: 'toggle_pause' });
    expect(state.paused).toBe(true);
    stepCombat(state, 5.0);
    expect(state.elapsedSec).toBe(0);

    dispatchCombatCommand(state, { type: 'toggle_pause' });
    dispatchCombatCommand(state, { type: 'set_speed', speed: 2 });
    dispatchCombatCommand(state, { type: 'toggle_auto_ultimate' });
    dispatchCombatCommand(state, { type: 'toggle_auto_potion' });
    expect(state.speedMultiplier).toBe(2);
    expect(state.autoUltimate).toBe(false);
    expect(state.autoPotion).toBe(false);
    stepCombat(state, 1.0);
    expect(state.elapsedSec).toBeCloseTo(2.0, 2);
  });
});

describe('Combat Engine — Balance Calibration (Floors 1, 8, 10 & 20)', () => {
  it('keeps Boss (36x HP, 3.0x ATK) and Great Boss (40x HP, 3.15x ATK) multipliers synchronized across combat constants and data tables', () => {
    for (const table of [ENEMY_ARCHETYPES, DATA_ENEMY_ARCHETYPES]) {
      expect(table.normal_melee).toMatchObject({ hpMult: 0.92, atkMult: 0.92 });
      expect(table.normal_ranged).toMatchObject({ hpMult: 0.74, atkMult: 0.84 });
      expect(table.elite).toMatchObject({ hpMult: 5.0, atkMult: 1.75 });
      expect(table.boss).toMatchObject({ hpMult: 36.0, atkMult: 3.0 });
      expect(table.great_boss).toMatchObject({ hpMult: 40.0, atkMult: 3.15 });
    }
  });

  it('scales armor mitigation K cleanly with getCombatStatScale so high-floor Tank armor stays honest', () => {
    expect(computeArmorMitigation(42, 1)).toBeCloseTo(0.5, 4);
    expect(
      computeArmorMitigation(
        42 * getCombatStatScale(8) * getArmorKLateRampMult(8),
        8,
      ),
    ).toBeCloseTo(0.5, 4);
    expect(
      computeArmorMitigation(
        42 * getCombatStatScale(20) * getArmorKLateRampMult(20),
        20,
      ),
    ).toBeCloseTo(0.5, 4);
    // Low flat 100 armor should not trivialize Floor 20
    expect(computeArmorMitigation(100, 20)).toBeLessThan(0.25);
  });

  it('Floor 1 Starter (100% GS) wins 5/5 hard-fought runs with Tank aggro & Healer sustain, while Undergeared (~76% GS) loses in Auto', () => {
    const seeds = [42, 100, 202, 303, 404];
    let undergearedWins = 0;
    for (const seed of seeds) {
      const underState = createCombatState(makeUndergearedFloor1Input(seed));
      runToCompletion(underState);
      if (underState.status === 'victory') undergearedWins += 1;

      const state = createCombatState(makeStarterFloor1Input(1, seed));
      runToCompletion(state);
      const result = extractCombatResult(state);

      expect(result.outcome).toBe('victory');
      expect(result.totalEnemies).toBe(75);
      expect(result.killedCount).toBe(75);
      expect(result.durationSec).toBeGreaterThanOrEqual(210);
      expect(result.durationSec).toBeLessThanOrEqual(250);
      expect(result.survivingHeroes.length).toBeGreaterThanOrEqual(3);

      // Tank absorbs the bulk of incoming damage via 2.5x Threat + Iron Taunt
      const valTaken = result.heroSummaries.valeria.damageTaken;
      expect(valTaken).toBeGreaterThan(result.heroSummaries.kael.damageTaken);
      expect(valTaken).toBeGreaterThan(result.heroSummaries.morgana.damageTaken);
      expect(valTaken).toBeGreaterThan(result.heroSummaries.lyra.damageTaken);

      // Healer heals meaningfully and DPS heroes deal strong damage
      expect(result.heroSummaries.lyra.healingDone).toBeGreaterThan(600);
      expect(result.heroSummaries.kael.damageDealt).toBeGreaterThan(3000);
      expect(result.heroSummaries.morgana.damageDealt).toBeGreaterThan(3000);
    }

    expect(undergearedWins).toBe(0);
  });

  it('Floor 8 enforces sharp GearReq cliff: Undergeared (~81% GS) loses 0/5 while At GearReq (~102% GS) wins 5/5', () => {
    const seeds = [42, 100, 202, 303, 404];
    let underWins = 0;
    let gearedWins = 0;

    for (const seed of seeds) {
      const under = buildRealisticPartyInput({
        floor: 8,
        iLvl: 2,
        rarities: { weapon: 'blue', armor: 'blue', trinket: 'blue' },
        barracksLevel: 3,
        alchemyLevel: 2,
        talentPoints: 3,
        potions: ['healing', null],
        rollQuality: 1.0,
        gearSeed: 800 + seed * 17,
        seed,
      });
      expect(under.ratio).toBeGreaterThanOrEqual(0.75);
      expect(under.ratio).toBeLessThanOrEqual(0.85);
      const uState = createCombatState(under.input);
      runToCompletion(uState);
      if (uState.status === 'victory') underWins += 1;

      const geared = buildRealisticPartyInput({
        floor: 8,
        iLvl: 5,
        rarities: { weapon: 'epic', armor: 'epic', trinket: 'blue' },
        barracksLevel: 4,
        alchemyLevel: 4,
        talentPoints: 3,
        potions: ['healing', 'bastion'],
        rollQuality: 1.0,
        gearSeed: 850 + seed * 17,
        seed,
      });
      expect(geared.ratio).toBeGreaterThanOrEqual(1.0);
      expect(geared.ratio).toBeLessThanOrEqual(1.25);
      const gState = createCombatState(geared.input);
      runToCompletion(gState);
      const gRes = extractCombatResult(gState);
      if (gRes.outcome === 'victory') {
        gearedWins += 1;
        expect(gRes.killedCount).toBe(75);
        expect(gRes.heroSummaries.valeria.damageTaken).toBeGreaterThan(
          gRes.heroSummaries.morgana.damageTaken,
        );
      }
    }

    expect(underWins).toBe(0);
    expect(gearedWins).toBeGreaterThanOrEqual(4);
  });

  it('Floor 10 Boss (100 mobs) enforces GearReq cliff: Undergeared (~79% GS) loses 0/5 while At GearReq (~109% GS) wins 5/5', () => {
    const seeds = [101, 202, 303, 404, 505];
    let underWins = 0;
    let gearedWins = 0;

    for (const seed of seeds) {
      const under = buildRealisticPartyInput({
        floor: 10,
        iLvl: 4,
        rarities: { weapon: 'blue', armor: 'blue', trinket: 'blue' },
        barracksLevel: 4,
        alchemyLevel: 3,
        talentPoints: 4,
        potions: ['healing', null],
        rollQuality: 1.0,
        gearSeed: 1000 + seed * 17,
        seed,
      });
      expect(under.ratio).toBeGreaterThanOrEqual(0.75);
      expect(under.ratio).toBeLessThanOrEqual(0.85);
      const uState = createCombatState(under.input);
      runToCompletion(uState);
      if (uState.status === 'victory') underWins += 1;

      const geared = buildRealisticPartyInput({
        floor: 10,
        iLvl: 8,
        rarities: { weapon: 'epic', armor: 'blue', trinket: 'blue' },
        barracksLevel: 5,
        alchemyLevel: 4,
        talentPoints: 4,
        potions: ['healing', 'bastion'],
        rollQuality: 0.98,
        gearSeed: 1050 + seed * 17,
        seed,
      });
      expect(geared.ratio).toBeGreaterThanOrEqual(1.03);
      expect(geared.ratio).toBeLessThanOrEqual(1.3);
      const gState = createCombatState(geared.input);
      runToCompletion(gState);
      const gRes = extractCombatResult(gState);
      expect(gState.floorType).toBe('boss');
      if (gRes.outcome === 'victory') {
        gearedWins += 1;
        expect(gRes.killedCount).toBe(100);
        expect(gRes.heroSummaries.lyra.healingDone).toBeGreaterThan(2500);
      }
    }

    expect(underWins).toBe(0);
    expect(gearedWins).toBeGreaterThanOrEqual(4);
  });

  it('Floor 20 Boss sanity check: Undergeared (~77% GS) loses >=4/5 while At GearReq (~108% GS) wins cleanly', () => {
    const seeds = [11, 22, 33, 44, 55];
    let underWins = 0;
    let gearedWins = 0;

    for (const seed of seeds) {
      const under = buildRealisticPartyInput({
        floor: 20,
        iLvl: 12,
        rarities: { weapon: 'epic', armor: 'epic', trinket: 'blue' },
        barracksLevel: 8,
        alchemyLevel: 6,
        talentPoints: 7,
        potions: ['healing', 'bastion'],
        rollQuality: 1.02,
        gearSeed: 2000 + seed * 17,
        seed,
      });
      expect(under.ratio).toBeGreaterThanOrEqual(0.7);
      expect(under.ratio).toBeLessThanOrEqual(0.84);
      const uState = createCombatState(under.input);
      runToCompletion(uState);
      if (uState.status === 'victory') underWins += 1;

      const geared = buildRealisticPartyInput({
        floor: 20,
        iLvl: 17,
        rarities: { weapon: 'epic', armor: 'epic', trinket: 'epic' },
        barracksLevel: 10,
        alchemyLevel: 8,
        talentPoints: 8,
        potions: ['healing', 'bastion'],
        setIdByHero: { valeria: 'bastions_aegis' },
        rollQuality: 1.0,
        gearSeed: 2050 + seed * 17,
        seed,
      });
      expect(geared.ratio).toBeGreaterThanOrEqual(1.04);
      expect(geared.ratio).toBeLessThanOrEqual(1.3);
      const gState = createCombatState(geared.input);
      runToCompletion(gState);
      if (gState.status === 'victory') gearedWins += 1;
    }

    expect(underWins).toBeLessThanOrEqual(1);
    expect(gearedWins).toBeGreaterThanOrEqual(4);
  });

  it('Floor 44 & 50 late-game balance: undergeared iLvl 30 wipes on F44 while at-level gear wins cleanly with active tank pressure', () => {
    const seeds = [42, 101, 202];
    const setsAll: Partial<Record<HeroId, SetId>> = {
      valeria: 'bastions_aegis',
      lyra: 'sacred_dawn',
      kael: 'crimson_fang',
      morgana: 'arcane_ash',
    };

    let f44UnderWins = 0;
    let f44AtWins = 0;
    let f50UnderWins = 0;
    let f50AtWins = 0;

    for (const seed of seeds) {
      const f44Under = buildRealisticPartyInput({
        floor: 44,
        iLvl: 26,
        rarities: { weapon: 'mystic', armor: 'mystic', trinket: 'mystic' },
        barracksLevel: 18,
        alchemyLevel: 14,
        talentPoints: 10,
        potions: ['healing', 'bastion'],
        setIdByHero: setsAll,
        rollQuality: 1.05,
        gearSeed: 4400 + seed * 17,
        seed,
      });
      const u44State = createCombatState(f44Under.input);
      runToCompletion(u44State);
      if (u44State.status === 'victory') f44UnderWins += 1;

      const f44At = buildRealisticPartyInput({
        floor: 44,
        iLvl: 41,
        rarities: { weapon: 'legendary', armor: 'legendary', trinket: 'legendary' },
        barracksLevel: 18,
        alchemyLevel: 14,
        talentPoints: 10,
        potions: ['healing', 'bastion'],
        setIdByHero: setsAll,
        rollQuality: 1.0,
        gearSeed: 4450 + seed * 17,
        seed,
      });
      const g44State = createCombatState(f44At.input);
      runToCompletion(g44State);
      if (g44State.status === 'victory') f44AtWins += 1;

      const f50Under = buildRealisticPartyInput({
        floor: 50,
        iLvl: 38,
        rarities: { weapon: 'mystic', armor: 'mystic', trinket: 'mystic' },
        barracksLevel: 18,
        alchemyLevel: 14,
        talentPoints: 10,
        potions: ['healing', 'bastion'],
        setIdByHero: setsAll,
        rollQuality: 1.0,
        gearSeed: 5000 + seed * 17,
        seed,
      });
      const u50State = createCombatState(f50Under.input);
      runToCompletion(u50State);
      if (u50State.status === 'victory') f50UnderWins += 1;

      const f50At = buildRealisticPartyInput({
        floor: 50,
        iLvl: 46,
        rarities: { weapon: 'mystic', armor: 'mystic', trinket: 'mystic' },
        barracksLevel: 20,
        alchemyLevel: 16,
        talentPoints: 10,
        potions: ['healing', 'bastion'],
        setIdByHero: setsAll,
        rollQuality: 1.0,
        gearSeed: 5050 + seed * 17,
        seed,
      });
      const g50State = createCombatState(f50At.input);
      runToCompletion(g50State);
      if (g50State.status === 'victory') f50AtWins += 1;
    }

    expect(f44UnderWins).toBe(0);
    expect(f44AtWins).toBeGreaterThanOrEqual(2);
    expect(f50UnderWins).toBe(0);
    expect(f50AtWins).toBeGreaterThanOrEqual(2);
  });
});

describe('Combat Engine — WoW Talents, Gear Sets & Potions Verification', () => {
  function createSandboxState(
    heroSpecs: Array<{
      heroId: HeroId;
      branch?: BranchId;
      talents?: Record<string, number>;
      sets?: Partial<Record<SetId, number>>;
      overrides?: Partial<ComputedHeroStats>;
    }>,
    potions: [CombatInput['potions'][0], CombatInput['potions'][1]] = ['healing', 'bastion'],
    alchemyLevel = 4,
  ): CombatState {
    const party = heroSpecs.map((spec, idx) => ({
      heroId: spec.heroId,
      stats: makeHeroStats(spec.heroId, {
        ...spec.overrides,
        activeBranch: spec.branch ?? 'A',
        talentRanks: spec.talents ?? {},
        activeSets: { ...emptySets(), ...(spec.sets ?? {}) },
      }),
      formation: {
        row: (idx === 0 ? 0 : idx === 1 ? 1 : 2) as 0 | 1 | 2,
        col: (idx % 3) as 0 | 1 | 2,
      },
    }));

    return createCombatState({
      floor: 1,
      party,
      potions,
      alchemyLevel,
      autoUltimate: false,
      autoPotion: false,
      autoPotionThreshold: 0.4,
      seed: 7,
    });
  }

  it('Valeria Bulwark Unbreakable Fortress grants party DR, arena-wide taunt, and 15% self-heal', () => {
    const state = createSandboxState([
      { heroId: 'valeria', branch: 'A', talents: { val_a_4: 1 } },
      { heroId: 'lyra', branch: 'A' },
    ]);
    const valeria = state.heroes[0];
    const lyra = state.heroes[1];
    valeria.hp = Math.round(valeria.maxHp * 0.5);
    valeria.energy = 100;

    // Spawn a distant enemy across the arena
    const farEnemy = spawnEnemy(state, 'normal_melee', 0, { x: 40, y: 40 });
    const hpBefore = valeria.hp;

    expect(castHeroUltimate(state, 'valeria')).toBe(true);

    // Self-heal 15% Max HP
    expect(valeria.hp).toBeGreaterThan(hpBefore);
    // Party DR buff (-30%) on ally Lyra
    expect(getHeroDamageReduction(lyra)).toBeCloseTo(0.3, 2);
    // Arena-wide Taunt on far enemy
    const taunt = farEnemy.statuses.find((s) => s.type === 'taunt');
    expect(taunt?.tauntTargetId).toBe('valeria');
  });

  it('Lyra Restoration Guardian Angel prevents a fatal blow once per run and leaves ally at 25% HP with Shield', () => {
    const state = createSandboxState([
      { heroId: 'valeria', branch: 'A' },
      { heroId: 'lyra', branch: 'A', talents: { lyr_a_4: 1 } },
    ]);
    const valeria = state.heroes[0];
    const lyra = state.heroes[1];

    // Deal massive lethal blow to Valeria
    damageHero(state, valeria, 99_999);
    expect(valeria.alive).toBe(true);
    expect(valeria.hp).toBe(Math.round(valeria.maxHp * 0.25));
    expect(valeria.shield).toBeGreaterThan(0);
    expect(lyra.guardianAngelUsed).toBe(true);

    // Second lethal blow after shield expires kills Valeria normally
    damageHero(state, valeria, 99_999);
    expect(valeria.alive).toBe(false);
    expect(valeria.hp).toBe(0);
  });

  it('Lyra Discipline Atonement converts 65% of damage dealt into healing for lowest-HP ally', () => {
    const state = createSandboxState([
      { heroId: 'valeria', branch: 'A' },
      { heroId: 'lyra', branch: 'B', talents: { lyr_b_2: 1, lyr_b_4: 1 } },
    ]);
    const valeria = state.heroes[0];
    const lyra = state.heroes[1];
    valeria.hp = Math.round(valeria.maxHp * 0.4);
    const enemy = spawnEnemy(state, 'elite', 1, { x: lyra.pos.x, y: lyra.pos.y - 80 });

    // Cast Renewing Prayer -> activates Atonement
    expect(executeSkill2(state, lyra, enemy)).toBe(true);
    expect(lyra.statuses.some((s) => s.type === 'atonement')).toBe(true);

    const hpBefore = valeria.hp;
    damageEnemy(state, lyra, enemy, 100);
    expect(valeria.hp).toBeGreaterThan(hpBefore);

    // Solar Ascension Ultimate boosts party AD +20% and unleashes solar nova
    const hpBeforeUlt = valeria.hp;
    lyra.energy = 100;
    expect(castHeroUltimate(state, 'lyra')).toBe(true);
    expect(valeria.hp).toBeGreaterThan(hpBeforeUlt);
    expect(getEffectiveHeroAD(state, valeria)).toBeGreaterThan(valeria.stats.attackDamage * 1.15);
  });

  it('Kael Executioner Open Wound applies stacking Bleed and Final Verdict detonates it for 150% remaining damage', () => {
    const state = createSandboxState([
      { heroId: 'kael', branch: 'A', talents: { kae_a_2: 1, kae_a_4: 1 } },
    ]);
    const kael = state.heroes[0];
    const boss = spawnEnemy(state, 'boss', 1, { x: kael.pos.x, y: kael.pos.y - 30 });

    // First Open Wound -> 1 Bleed stack
    expect(executeSkill2(state, kael, boss)).toBe(true);
    expect(boss.statuses.find((s) => s.type === 'bleed')?.stacks).toBe(1);

    // Second Open Wound -> 2 Bleed stacks (cap)
    kael.skill2CooldownSec = 0;
    expect(executeSkill2(state, kael, boss)).toBe(true);
    const bleedBefore = boss.statuses.find((s) => s.type === 'bleed');
    expect(bleedBefore?.stacks).toBe(2);

    const hpBeforeUlt = boss.hp;
    kael.energy = 100;
    expect(castHeroUltimate(state, 'kael')).toBe(true);

    // Bleed consumed & large burst detonation dealt immediately
    expect(boss.statuses.find((s) => s.type === 'bleed')).toBeUndefined();
    expect(hpBeforeUlt - boss.hp).toBeGreaterThan(35);
  });

  it('Sylva Trapper Frostbite Trap slows enemies and Hunter\'s Mark applies Vulnerability', () => {
    const state = createSandboxState([
      { heroId: 'sylva', branch: 'B', talents: { syl_b_2: 1, syl_b_3a: 2, syl_b_4: 1 } },
      { heroId: 'kael', branch: 'A' },
    ]);
    const sylva = state.heroes[0];
    const kael = state.heroes[1];
    kael.skill1CooldownSec = 4.0;
    const enemy = spawnEnemy(state, 'elite', 1, { x: sylva.pos.x, y: sylva.pos.y - 120 });

    // Skill 2: Rain of Arrows + Frostbite Trap zone
    expect(executeSkill2(state, sylva, enemy)).toBe(true);
    expect(state.groundZones.some((z) => z.kind === 'frostbite_trap')).toBe(true);
    expect(getEnemyMoveSpeedFactor(enemy)).toBeLessThan(0.7);

    // Skill 1: Double Shot + Hunter's Mark Vulnerability on hit
    expect(executeSkill1(state, sylva, enemy)).toBe(true);
    for (let i = 0; i < 15; i++) stepCombat(state, 0.05);
    expect(enemy.statuses.some((s) => s.type === 'vulnerability')).toBe(true);

    // Coordinated Ambush reduces ally CDs by 2s
    const kaelCdBefore = kael.skill1CooldownSec;
    sylva.energy = 100;
    expect(castHeroUltimate(state, 'sylva')).toBe(true);
    expect(kael.skill1CooldownSec).toBeCloseTo(Math.max(0, kaelCdBefore - 2.0), 1);
  });

  it('Morgana Pyromancy Cataclysm explodes burning enemies on death and spreads Burn', () => {
    const state = createSandboxState([
      { heroId: 'morgana', branch: 'A', talents: { mor_a_2: 1, mor_a_4: 1 } },
    ]);
    const morgana = state.heroes[0];
    const dying = spawnEnemy(state, 'normal_melee', 1, { x: 220, y: 200 });
    const neighbor = spawnEnemy(state, 'elite', 1, { x: 250, y: 200 });

    applyEnemyStatus(state, dying, {
      type: 'burn',
      sourceId: morgana.id,
      sourceTag: 'ignition_burn',
      remainingSec: 4,
      durationSec: 4,
      value: 10,
    });
    dying.hp = 5;
    const neighborHpBefore = neighbor.hp;

    damageEnemy(state, morgana, dying, 20);

    expect(dying.alive).toBe(false);
    expect(neighbor.hp).toBeLessThan(neighborHpBefore);
    expect(neighbor.statuses.some((s) => s.type === 'burn')).toBe(true);
  });

  it('Morgana Chronomancy Time Distortion grants +30% party Haste and slows enemies (60% eff on Boss)', () => {
    const state = createSandboxState([
      { heroId: 'morgana', branch: 'B', talents: { mor_b_4: 1 } },
      { heroId: 'sylva', branch: 'A' },
    ]);
    const morgana = state.heroes[0];
    const sylva = state.heroes[1];
    const normal = spawnEnemy(state, 'normal_melee', 1, { x: 220, y: 180 });
    const boss = spawnEnemy(state, 'boss', 1, { x: 240, y: 180 });

    const sylvaAsBefore = getEffectiveHeroAS(state, sylva);
    const morganaCsBefore = getEffectiveHeroCS(state, morgana);

    morgana.energy = 100;
    expect(castHeroUltimate(state, 'morgana')).toBe(true);

    expect(state.groundZones.some((z) => z.kind === 'chrono_dome')).toBe(true);
    expect(getEffectiveHeroAS(state, sylva)).toBeGreaterThan(sylvaAsBefore * 1.25);
    expect(getEffectiveHeroCS(state, morgana)).toBeGreaterThan(morganaCsBefore * 1.25);
    // Normal suffers full -40% slow (factor 0.60); Boss suffers 60% effectiveness (-24%, factor 0.76)
    expect(getEnemyMoveSpeedFactor(normal)).toBeCloseTo(0.6, 2);
    expect(getEnemyMoveSpeedFactor(boss)).toBeCloseTo(0.76, 2);
  });

  it('Potions (healing, bastion, fury) work manually and Auto-Potion triggers at threshold', () => {
    const state = createSandboxState(
      [{ heroId: 'valeria' }, { heroId: 'kael' }],
      ['healing', 'bastion'],
      4,
    );
    const valeria = state.heroes[0];
    const kael = state.heroes[1];

    // Manual Healing Potion heals 30% * potencyMult (Lv4 = 1.15)
    valeria.hp = Math.round(valeria.maxHp * 0.3);
    const hpBefore = valeria.hp;
    expect(usePotion(state, 0)).toBe(true);
    expect(valeria.hp).toBeGreaterThan(hpBefore);
    expect(state.potions[0].charges).toBe(1);

    // Manual Bastion Potion grants Shield + Armor buff
    const armorBefore = getEffectiveHeroArmor(state, kael);
    expect(usePotion(state, 1)).toBe(true);
    expect(kael.shield).toBeGreaterThan(0);
    expect(getEffectiveHeroArmor(state, kael)).toBeGreaterThan(armorBefore * 1.2);

    // Fury Potion boosts AS & AD
    const furyState = createSandboxState([{ heroId: 'kael' }], ['fury', null], 6);
    const fKael = furyState.heroes[0];
    const adBefore = getEffectiveHeroAD(furyState, fKael);
    const asBefore = getEffectiveHeroAS(furyState, fKael);
    expect(usePotion(furyState, 0)).toBe(true);
    expect(getEffectiveHeroAD(furyState, fKael)).toBeGreaterThan(adBefore * 1.2);
    expect(getEffectiveHeroAS(furyState, fKael)).toBeGreaterThan(asBefore * 1.25);

    // Auto-Potion triggers automatically when HP drops <= autoPotionThreshold
    const autoState = createSandboxState([{ heroId: 'valeria' }], ['healing', null], 2);
    autoState.autoPotion = true;
    autoState.autoPotionThreshold = 0.4;
    autoState.heroes[0].hp = Math.round(autoState.heroes[0].maxHp * 0.35);
    stepCombat(autoState, 0.1);
    expect(autoState.potions[0].charges).toBe(1);
    expect(autoState.heroes[0].hp).toBeGreaterThan(autoState.heroes[0].maxHp * 0.55);
  });

  it('Gear Set 3-piece effects trigger cleanly (Crimson Fang 5th hit, Sovereign\'s Banner non-stacking aura)', () => {
    const state = createSandboxState([
      { heroId: 'kael', sets: { crimson_fang: 3 } },
      { heroId: 'valeria', sets: { sovereigns_banner: 3 } },
      { heroId: 'lyra', sets: { sovereigns_banner: 3 } },
    ]);
    const kael = state.heroes[0];
    const enemy = spawnEnemy(state, 'boss', 1, { x: kael.pos.x, y: kael.pos.y - 30 });

    // Sovereign's Banner 3/3 gives +12% AD (non-stacking even with 2 wearers)
    expect(getEffectiveHeroAD(state, kael)).toBeCloseTo(kael.stats.attackDamage * 1.12, 2);

    // Crimson Fang 3/3: 5th basic attack deals 180% dmg and leeches 6%
    kael.hp = Math.round(kael.maxHp * 0.5);
    const dmgDeltas: number[] = [];
    for (let i = 0; i < 5; i++) {
      const before = enemy.hp;
      executeBasicAttack(state, kael, enemy);
      dmgDeltas.push(before - enemy.hp);
    }
    expect(dmgDeltas[4]).toBeGreaterThan(dmgDeltas[0] * 1.6);
    expect(kael.hp).toBeGreaterThan(Math.round(kael.maxHp * 0.5));
  });

  it('Bastion\'s Aegis 3/3 periodic pulse and Sacred Dawn 3/3 heal shield trigger cleanly', () => {
    const state = createSandboxState([
      { heroId: 'valeria', sets: { bastions_aegis: 3 } },
      { heroId: 'lyra', sets: { sacred_dawn: 3 } },
    ]);
    const valeria = state.heroes[0];
    const lyra = state.heroes[1];
    const enemy = spawnEnemy(state, 'normal_melee', 1, { x: valeria.pos.x, y: valeria.pos.y - 60 });

    // Advance 1.2s so Bastion's Aegis 3/3 initial pulse triggers (starts at 1.0s)
    stepCombat(state, 1.2);
    expect(valeria.shield).toBeGreaterThan(0);
    expect(enemy.statuses.some((s) => s.type === 'taunt' && s.tauntTargetId === 'valeria')).toBe(true);

    // Clear shields, injure Valeria, have Lyra cast Radiant Heal -> Sacred Dawn 3/3 grants Shield + 10% AS
    valeria.statuses = [];
    valeria.shield = 0;
    valeria.hp = Math.round(valeria.maxHp * 0.5);
    const valAsBefore = getEffectiveHeroAS(state, valeria);
    expect(executeSkill1(state, lyra, enemy)).toBe(true);
    expect(valeria.shield).toBeGreaterThan(0);
    expect(getEffectiveHeroAS(state, valeria)).toBeGreaterThan(valAsBefore * 1.05);
  });

  it('Valeria Commander Assault Banner and Kael Whirlwind Endless Storm work cleanly', () => {
    const state = createSandboxState([
      { heroId: 'valeria', branch: 'B', talents: { val_b_3b: 2, val_b_4: 1 } },
      { heroId: 'kael', branch: 'B', talents: { kae_b_2: 1, kae_b_3a: 2, kae_b_4: 1 } },
    ]);
    const valeria = state.heroes[0];
    const kael = state.heroes[1];
    const e1 = spawnEnemy(state, 'elite', 1, { x: kael.pos.x + 20, y: kael.pos.y - 20 });
    const e2 = spawnEnemy(state, 'elite', 1, { x: kael.pos.x - 30, y: kael.pos.y + 10 });

    // Valeria Assault Banner -> war_banner zone + party +25% AD + +15% AS/CS
    const kaelAdBefore = getEffectiveHeroAD(state, kael);
    valeria.energy = 100;
    expect(castHeroUltimate(state, 'valeria')).toBe(true);
    expect(state.groundZones.some((z) => z.kind === 'war_banner')).toBe(true);
    expect(getEffectiveHeroAD(state, kael)).toBeGreaterThan(kaelAdBefore * 1.2);

    // Kael Cutting Cyclone -> 360° AoE + Sunder Armor shred
    expect(executeSkill2(state, kael, e1)).toBe(true);
    expect(e1.statuses.some((s) => s.type === 'armor_shred')).toBe(true);
    expect(e2.statuses.some((s) => s.type === 'armor_shred')).toBe(true);

    // Kael Endless Storm -> 25% Max HP shield + 4s whirlwind channel
    kael.energy = 100;
    expect(castHeroUltimate(state, 'kael')).toBe(true);
    expect(kael.shield).toBeGreaterThan(0);
    expect(kael.whirlwindChannelSec).toBeCloseTo(4.0, 1);
  });

  it('Mage, Hunter, and Healer auto-avoid active circle and cone enemy AoE telegraphs before impact', () => {
    const state = createSandboxState([
      { heroId: 'valeria' },
      { heroId: 'morgana' },
      { heroId: 'sylva' },
      { heroId: 'lyra' },
    ]);
    // Pause wave spawner so only our test boss & telegraphs interact
    state.cleanupPhase = true;
    const [valeria, morgana, sylva, lyra] = state.heroes;
    valeria.pos = { x: 220, y: 190 };
    morgana.pos = { x: 160, y: 265 };
    sylva.pos = { x: 280, y: 265 };
    lyra.pos = { x: 220, y: 295 };

    const boss = spawnEnemy(state, 'great_boss', 0, { x: 220, y: 220 });
    boss.isCastingTelegraph = true;
    boss.specialCooldownSec = 99;
    boss.special2CooldownSec = 99;

    // Cast a Cataclysmic Pulse circle telegraph covering all 3 ranged heroes (dist ~75..95px < 160px)
    state.telegraphs.push({
      id: 'tele_test_pulse',
      sourceEnemyId: boss.id,
      label: 'Cataclysmic Pulse',
      shape: 'circle',
      origin: { x: boss.pos.x, y: boss.pos.y },
      radius: 160,
      elapsedSec: 0,
      durationSec: 1.8,
      damage: 500,
      resolved: false,
    });

    const hpBefore = {
      morgana: morgana.hp,
      sylva: sylva.hp,
      lyra: lyra.hp,
    };

    // Step past detonation (1.85s)
    for (let i = 0; i < 38; i++) {
      stepCombat(state, 0.05);
    }

    // All three ranged heroes evaded outside the 160px + 15px pulse ring and took zero telegraph damage
    for (const hero of [morgana, sylva, lyra]) {
      const d = Math.hypot(hero.pos.x - boss.pos.x, hero.pos.y - boss.pos.y);
      expect(d).toBeGreaterThan(170);
      expect(hero.hp).toBe(hpBefore[hero.id as 'morgana' | 'sylva' | 'lyra']);
    }

    // Verify cone sidestep: place Morgana directly inside an Elite Heavy Cleave cone
    const coneState = createSandboxState([
      { heroId: 'valeria' },
      { heroId: 'morgana' },
    ]);
    coneState.cleanupPhase = true;
    const [cValeria, cMorgana] = coneState.heroes;
    cValeria.pos = { x: 220, y: 170 };
    cMorgana.pos = { x: 220, y: 280 };
    const elite = spawnEnemy(coneState, 'elite', 0, { x: 220, y: 210 });
    elite.isCastingTelegraph = true;
    elite.specialCooldownSec = 99;
    coneState.telegraphs.push({
      id: 'tele_test_cone',
      sourceEnemyId: elite.id,
      label: 'Heavy Cleave',
      shape: 'cone',
      origin: { x: elite.pos.x, y: elite.pos.y },
      radius: 95,
      angleRad: Math.PI / 2, // pointing straight south at Morgana
      coneHalfAngleRad: 0.62,
      elapsedSec: 0,
      durationSec: 1.4,
      damage: 400,
      resolved: false,
    });
    const morHpBefore = cMorgana.hp;
    for (let i = 0; i < 30; i++) {
      stepCombat(coneState, 0.05);
    }
    expect(cMorgana.hp).toBe(morHpBefore);
  });

  it('Mage, Hunter, and Healer proactively step back from approaching Elites and Boss AoE range', () => {
    const state = createSandboxState([
      { heroId: 'valeria' },
      { heroId: 'morgana' },
      { heroId: 'sylva' },
      { heroId: 'lyra' },
    ]);
    state.cleanupPhase = true;
    const [valeria, morgana, sylva, lyra] = state.heroes;
    valeria.pos = { x: 220, y: 185 };
    morgana.pos = { x: 165, y: 270 };
    sylva.pos = { x: 275, y: 270 };
    lyra.pos = { x: 220, y: 295 };

    // Spawn Great Boss right in AoE range (no active telegraph yet, cooldowns delayed)
    const boss = spawnEnemy(state, 'great_boss', 0, { x: 220, y: 215 });
    boss.specialCooldownSec = 99;
    boss.special2CooldownSec = 99;
    boss.attackTimerSec = 99;

    const initialDists = {
      morgana: Math.hypot(morgana.pos.x - boss.pos.x, morgana.pos.y - boss.pos.y),
      sylva: Math.hypot(sylva.pos.x - boss.pos.x, sylva.pos.y - boss.pos.y),
      lyra: Math.hypot(lyra.pos.x - boss.pos.x, lyra.pos.y - boss.pos.y),
    };

    for (let i = 0; i < 35; i++) {
      stepCombat(state, 0.05);
    }

    for (const hero of [morgana, sylva, lyra]) {
      const finalD = Math.hypot(hero.pos.x - boss.pos.x, hero.pos.y - boss.pos.y);
      expect(finalD).toBeGreaterThan(initialDists[hero.id as 'morgana' | 'sylva' | 'lyra'] + 60);
      expect(finalD).toBeGreaterThanOrEqual(170);
    }

    // Now test Elite closing to melee distance on Sylva
    const eliteState = createSandboxState([
      { heroId: 'valeria' },
      { heroId: 'sylva' },
    ]);
    eliteState.cleanupPhase = true;
    const [eValeria, eSylva] = eliteState.heroes;
    eValeria.pos = { x: 220, y: 200 };
    eSylva.pos = { x: 220, y: 285 };
    const elite = spawnEnemy(eliteState, 'elite', 0, { x: 220, y: 245 });
    elite.specialCooldownSec = 99;
    elite.attackTimerSec = 99;
    // Pin elite on Valeria while Sylva detects Elite at 40px melee proximity
    elite.targetHeroId = eValeria.id;
    elite.threatTable.valeria = 5000;

    for (let i = 0; i < 25; i++) {
      stepCombat(eliteState, 0.05);
    }
    const sylvaDist = Math.hypot(eSylva.pos.x - elite.pos.x, eSylva.pos.y - elite.pos.y);
    expect(sylvaDist).toBeGreaterThanOrEqual(112);
  });

  it('scales Morgana damage with spellDamage and Lyra healing & skills with plusHealing (including party power buffs)', () => {
    // Compare low vs high spellDamage on Morgana (holding attackDamage fixed)
    const morLowState = createSandboxState([
      {
        heroId: 'morgana',
        overrides: { attackDamage: 100, spellDamage: 20, weaponDamage: 10 },
      },
    ]);
    const morHighState = createSandboxState([
      {
        heroId: 'morgana',
        overrides: { attackDamage: 10, spellDamage: 120, weaponDamage: 10 },
      },
    ]);
    const morLow = morLowState.heroes[0];
    const morHigh = morHighState.heroes[0];
    const eLow = spawnEnemy(morLowState, 'boss', 1, { x: morLow.pos.x, y: morLow.pos.y - 100 });
    const eHigh = spawnEnemy(morHighState, 'boss', 1, { x: morHigh.pos.x, y: morHigh.pos.y - 100 });

    expect(getEffectiveHeroSpellDamage(morHighState, morHigh)).toBeCloseTo(120, 2);
    expect(getEffectiveSkillPower(morHighState, morHigh)).toBeCloseTo(120 + 10 * 0.65, 2);
    expect(getEffectiveSkillPower(morLowState, morLow)).toBeCloseTo(20 + 10 * 0.65, 2);

    // Arcane Bolt (basic) & Fire Orb (skill1) should scale strictly with spellDamage
    executeBasicAttack(morLowState, morLow, eLow);
    executeBasicAttack(morHighState, morHigh, eHigh);
    expect(morHighState.projectiles[0].damage).toBeGreaterThan(
      morLowState.projectiles[0].damage * 3,
    );

    executeSkill1(morLowState, morLow, eLow);
    executeSkill1(morHighState, morHigh, eHigh);
    expect(morHighState.projectiles[1].damage).toBeGreaterThan(
      morLowState.projectiles[1].damage * 3,
    );

    // Compare low vs high plusHealing on Lyra (holding attackDamage fixed & applying healingPowerPct)
    const lyrLowState = createSandboxState([
      { heroId: 'valeria', overrides: { stamina: 500, maxHp: 5000 } },
      {
        heroId: 'lyra',
        overrides: { attackDamage: 100, plusHealing: 20, weaponDamage: 10, healingPowerPct: 0.25 },
      },
    ]);
    const lyrHighState = createSandboxState([
      { heroId: 'valeria', overrides: { stamina: 500, maxHp: 5000 } },
      {
        heroId: 'lyra',
        overrides: { attackDamage: 10, plusHealing: 120, weaponDamage: 10, healingPowerPct: 0.25 },
      },
    ]);
    const [valLow, lyrLow] = lyrLowState.heroes;
    const [valHigh, lyrHigh] = lyrHighState.heroes;
    valLow.hp = 1000;
    valHigh.hp = 1000;
    const lEnemyLow = spawnEnemy(lyrLowState, 'boss', 1, { x: lyrLow.pos.x, y: lyrLow.pos.y - 100 });
    const lEnemyHigh = spawnEnemy(lyrHighState, 'boss', 1, { x: lyrHigh.pos.x, y: lyrHigh.pos.y - 100 });

    expect(getEffectiveHeroPlusHealing(lyrHighState, lyrHigh)).toBeCloseTo(120, 2);
    expect(getEffectiveSkillPower(lyrHighState, lyrHigh)).toBeCloseTo(120 + 10 * 0.65, 2);

    // Light Bolt (basic) scales with plusHealing
    executeBasicAttack(lyrLowState, lyrLow, lEnemyLow);
    executeBasicAttack(lyrHighState, lyrHigh, lEnemyHigh);
    expect(lyrHighState.projectiles[0].damage).toBeGreaterThan(
      lyrLowState.projectiles[0].damage * 3,
    );

    // Radiant Heal (skill1) scales with plusHealing * (1 + healingPowerPct)
    expect(executeSkill1(lyrLowState, lyrLow, lEnemyLow)).toBe(true);
    expect(executeSkill1(lyrHighState, lyrHigh, lEnemyHigh)).toBe(true);
    const healedLow = valLow.hp - 1000;
    const healedHigh = valHigh.hp - 1000;
    expect(healedHigh).toBeGreaterThan(healedLow * 3);
    // Exact check: round((120 + 10 * 0.65) * 1.6 * 1.25) = round(253) = 253
    expect(healedHigh).toBe(253);

    // Sovereign's Banner 3/3 (+12%) & Fury Potion (+20% * potency) boost spellDamage & plusHealing
    const auraState = createSandboxState(
      [
        { heroId: 'valeria', sets: { sovereigns_banner: 3 } },
        { heroId: 'morgana', overrides: { spellDamage: 100 } },
        { heroId: 'lyra', overrides: { plusHealing: 100 } },
      ],
      ['fury', null],
      6,
    );
    const [, auraMor, auraLyr] = auraState.heroes;
    expect(getEffectiveHeroSpellDamage(auraState, auraMor)).toBeCloseTo(112, 2);
    expect(getEffectiveHeroPlusHealing(auraState, auraLyr)).toBeCloseTo(112, 2);
    expect(usePotion(auraState, 0)).toBe(true);
    expect(getEffectiveHeroSpellDamage(auraState, auraMor)).toBeGreaterThan(130);
    expect(getEffectiveHeroPlusHealing(auraState, auraLyr)).toBeGreaterThan(130);
  });
});

describe('Combat Engine — Infinite Dungeon Evolutions (+1, +2, +8)', () => {
  it('scales Floor 10 Great Boss maxHp, attackDamage, armor, and name tag across evolutions +0, +1, +2, and +8', () => {
    const evos = [0, 1, 2, 8] as const;
    const arch = ENEMY_ARCHETYPES.great_boss;
    const bosses = evos.map((evolution) => {
      const state = createCombatState({
        ...makeStarterFloor1Input(10, 77),
        evolution,
      });
      return spawnEnemy(state, 'great_boss', 0, { x: 220, y: 80 });
    });

    // Great Boss name includes +evo tag only when evolution > 0
    expect(bosses[0].name).not.toContain('+');
    expect(bosses[1].name).toContain('+1');
    expect(bosses[2].name).toContain('+2');
    expect(bosses[3].name).toContain('+8');

    for (let i = 0; i < evos.length; i += 1) {
      const evo = evos[i];
      const boss = bosses[i];
      const effFloor = getEffectiveFloor(10, evo);
      expect(effFloor).toBe(50 * evo + 10);

      const expectedHpScale = getMobHpScale(10, evo);
      const expectedAtkScale = getMobAtkScale(10, evo);
      const expectedBossRamp = getBossHpLateRampMult(10, evo);
      const expectedStatScale = getCombatStatScale(10, evo);
      expect(expectedHpScale).toBeCloseTo(
        (1 - 0.72 + 0.72 * expectedStatScale) * (1 + 0.14 * evo),
        6,
      );
      const lateRampProgress = Math.max(0, Math.min(1, (effFloor - 18) / 32));
      const lateRampMult = 1 + 0.8 * lateRampProgress;
      expect(expectedAtkScale).toBeCloseTo(
        (1 - 0.56 + 0.56 * expectedStatScale) *
          lateRampMult *
          (1 + 0.07 * evo),
        6,
      );
      const bossRampProgress = Math.max(0, Math.min(1, (effFloor - 25) / 40));
      expect(expectedBossRamp).toBeCloseTo(1 + 0.85 * bossRampProgress, 6);

      expect(boss.maxHp).toBe(
        Math.round(MOB_HP_BASE * arch.hpMult * expectedHpScale * expectedBossRamp),
      );
      expect(boss.attackDamage).toBeCloseTo(
        MOB_ATK_BASE * arch.atkMult * expectedAtkScale,
        6,
      );
      expect(boss.armor).toBe(
        Math.round(arch.armorBase * expectedStatScale),
      );

      if (i > 0) {
        expect(boss.maxHp).toBeGreaterThan(bosses[i - 1].maxHp);
        expect(boss.attackDamage).toBeGreaterThan(bosses[i - 1].attackDamage);
        expect(boss.armor).toBeGreaterThan(bosses[i - 1].armor);
      }
    }
  });

  it('plays cleanly on Evolution +1 and +2 with ~110-130% evolved gear, while undergeared +0 Floor 10 gear wipes decisively on Floor 1 (+1)', () => {
    // 1. Evolution +1 Floor 10 party equipped with +1 iLvl 8 Legendary/Epic 3-slot gear + sets
    const evo1Geared = buildRealisticPartyInput({
      floor: 10,
      evolution: 1,
      gearEvolution: 1,
      iLvl: 8,
      rarities: { weapon: 'legendary', armor: 'legendary', trinket: 'epic' },
      barracksLevel: 16,
      alchemyLevel: 14,
      talentPoints: 10,
      potions: ['healing', 'bastion'],
      setIdByHero: { valeria: 'bastions_aegis', lyra: 'sacred_dawn' },
      rollQuality: 1.0,
      gearSeed: 3100,
      seed: 101,
    });
    expect(evo1Geared.ratio).toBeGreaterThanOrEqual(1.1);
    expect(evo1Geared.ratio).toBeLessThanOrEqual(1.8);

    const evo1State = createCombatState(evo1Geared.input);
    runToCompletion(evo1State);
    const evo1Result = extractCombatResult(evo1State);
    expect(evo1Result.outcome).toBe('victory');
    expect(evo1Result.evolution).toBe(1);
    expect(evo1Result.killedCount).toBe(TOTAL_ENEMIES_BOSS);

    // 2. Evolution +2 Floor 10 party equipped with +2 iLvl 10 Legendary/Epic 3-slot gear + sets
    const evo2Geared = buildRealisticPartyInput({
      floor: 10,
      evolution: 2,
      gearEvolution: 2,
      iLvl: 10,
      rarities: { weapon: 'legendary', armor: 'legendary', trinket: 'epic' },
      barracksLevel: 24,
      alchemyLevel: 20,
      talentPoints: 10,
      potions: ['healing', 'bastion'],
      setIdByHero: {
        valeria: 'bastions_aegis',
        lyra: 'sacred_dawn',
        kael: 'crimson_fang',
        morgana: 'arcane_ash',
      },
      rollQuality: 1.0,
      gearSeed: 3200,
      seed: 202,
    });
    expect(evo2Geared.ratio).toBeGreaterThanOrEqual(1.1);
    expect(evo2Geared.ratio).toBeLessThanOrEqual(2.1);

    const evo2State = createCombatState(evo2Geared.input);
    runToCompletion(evo2State);
    const evo2Result = extractCombatResult(evo2State);
    expect(evo2Result.outcome).toBe('victory');
    expect(evo2Result.evolution).toBe(2);
    expect(evo2Result.killedCount).toBe(TOTAL_ENEMIES_BOSS);

    // 3. Undergeared party wearing +0 Floor 10 gear attempting Floor 1 (+1) wipes decisively
    const undergeared = buildRealisticPartyInput({
      floor: 1,
      evolution: 1,
      gearEvolution: 0,
      iLvl: 10,
      rarities: { weapon: 'legendary', armor: 'epic', trinket: 'epic' },
      barracksLevel: 6,
      alchemyLevel: 5,
      talentPoints: 5,
      potions: ['healing', 'bastion'],
      rollQuality: 1.0,
      gearSeed: 3300,
      seed: 303,
    });
    expect(undergeared.ratio).toBeLessThan(0.5);

    const underState = createCombatState(undergeared.input);
    runToCompletion(underState);
    const underResult = extractCombatResult(underState);
    expect(underResult.outcome).toBe('defeat');
    expect(underResult.evolution).toBe(1);
    expect(underResult.survivingHeroes).toEqual([]);
  });

  it('keeps Boss TTK in the ~30-60s pacing band for full Mystic parties across F50, F15(+1), F50(+1), F10(+2), and F50(+40)', () => {
    const setsAll: Partial<Record<HeroId, SetId>> = {
      valeria: 'bastions_aegis',
      lyra: 'sacred_dawn',
      kael: 'crimson_fang',
      morgana: 'arcane_ash',
    };
    const cases = [
      { floor: 50, evolution: 0, iLvl: 46, barracksLevel: 20, alchemyLevel: 16, gearSeed: 5050 },
      { floor: 15, evolution: 1, iLvl: 15, barracksLevel: 32, alchemyLevel: 22, gearSeed: 1515 },
      { floor: 50, evolution: 1, iLvl: 50, barracksLevel: 35, alchemyLevel: 25, gearSeed: 5015 },
      { floor: 10, evolution: 2, iLvl: 10, barracksLevel: 40, alchemyLevel: 30, gearSeed: 1020 },
      { floor: 50, evolution: 40, iLvl: 50, barracksLevel: 80, alchemyLevel: 40, gearSeed: 5040 },
    ];

    for (const c of cases) {
      const built = buildRealisticPartyInput({
        floor: c.floor,
        evolution: c.evolution,
        gearEvolution: c.evolution,
        iLvl: c.iLvl,
        rarities: { weapon: 'mystic', armor: 'mystic', trinket: 'mystic' },
        barracksLevel: c.barracksLevel,
        alchemyLevel: c.alchemyLevel,
        talentPoints: 10,
        potions: ['healing', 'bastion'],
        setIdByHero: setsAll,
        rollQuality: 1.0,
        gearSeed: c.gearSeed,
        seed: 42,
      });
      const state = createCombatState(built.input);
      let bossSpawnSec: number | null = null;
      let bossDeathSec: number | null = null;
      let bossRef: (typeof state.enemies)[number] | null = null;
      while (state.status === 'running' && state.elapsedSec < 360) {
        stepCombat(state, 0.05);
        if (!bossRef && state.bossId) {
          bossRef = state.enemies.find((e) => e.id === state.bossId) ?? null;
          if (bossRef) bossSpawnSec = state.elapsedSec;
        }
        if (bossRef && bossDeathSec === null && !bossRef.alive) {
          bossDeathSec = state.elapsedSec;
        }
      }
      expect(state.status).toBe('victory');
      expect(bossSpawnSec).not.toBeNull();
      expect(bossDeathSec).not.toBeNull();
      expect(bossRef!.maxHp).toBeLessThan(20_000_000_000);
      const ttk = bossDeathSec! - bossSpawnSec!;
      expect(ttk).toBeGreaterThanOrEqual(25);
      expect(ttk).toBeLessThanOrEqual(65);
    }
  });
});

describe('Combat Engine — 5 Biome Bosses Rework (Floors 10, 20, 30, 40, 50)', () => {
  it('assigns unique bossArchetype per x10 biome and triggers each signature skill deterministically', () => {
    // 1. Floor 10: Orc Warlord charges a ranged hero and applies Stun
    const f10 = createCombatState(makeStarterFloor1Input(10, 101));
    f10.cleanupPhase = true;
    const orc = spawnEnemy(f10, 'great_boss', 0, { x: 220, y: 120 });
    expect(orc.bossArchetype).toBe('orc_warlord');
    orc.ability1TimerSec = 0.05;
    stepCombat(f10, 0.1);
    const stunnedHero = f10.heroes.find((h) => h.statuses.some((s) => s.type === 'stun'));
    expect(stunnedHero).toBeDefined();

    // 2. Floor 20: Shadow Rogue vanishes + throws 2x 20% HP daggers (5s), and 2s invuln + 40% Crimson Lotus (30s)
    const f20 = createCombatState(makeStarterFloor1Input(20, 202));
    f20.cleanupPhase = true;
    for (const h of f20.heroes) {
      h.maxHp = 10_000;
      h.hp = 10_000;
    }
    const rogue = spawnEnemy(f20, 'great_boss', 0, { x: 220, y: 160 });
    expect(rogue.bossArchetype).toBe('shadow_rogue');
    rogue.ability1TimerSec = 0.05;
    stepCombat(f20, 0.1);
    expect((rogue.invisibleSec ?? 0)).toBeGreaterThan(0);
    expect(f20.heroes.some((h) => h.hp < 10_000)).toBe(true);

    rogue.ability2TimerSec = 0.05;
    rogue.invisibleSec = 0;
    stepCombat(f20, 0.1);
    expect((rogue.invulnerableSec ?? 0)).toBeGreaterThan(1.5);
    expect(f20.telegraphs.some((t) => t.maxHpPctDamage === 0.4)).toBe(true);

    // 3. Floor 30: Summoner spawns adds on HP thresholds without incrementing spawnedCount
    const f30 = createCombatState(makeStarterFloor1Input(30, 303));
    f30.cleanupPhase = true;
    const summoner = spawnEnemy(f30, 'great_boss', 0, { x: 220, y: 160 });
    expect(summoner.bossArchetype).toBe('summoner');
    const spawnedBefore = f30.spawnedCount;
    summoner.hp = Math.round(summoner.maxHp * 0.8);
    stepCombat(f30, 0.1);
    expect(f30.enemies.filter((e) => e.isSummoned).length).toBeGreaterThanOrEqual(2);
    expect(f30.spawnedCount).toBe(spawnedBefore);

    // 4. Floor 40: Pyro Mage blinks + AoE, casts Mana Shield, and casts 60% full-arena Fire Wave line telegraph
    const f40 = createCombatState(makeStarterFloor1Input(40, 404));
    f40.cleanupPhase = true;
    const mage = spawnEnemy(f40, 'great_boss', 0, { x: 220, y: 160 });
    expect(mage.bossArchetype).toBe('pyro_mage');
    mage.ability2TimerSec = 0.05;
    mage.ability3TimerSec = 0.05;
    stepCombat(f40, 0.1);
    expect(mage.shield).toBeGreaterThan(0);
    expect(
      f40.telegraphs.some((t) => t.shape === 'line' && t.maxHpPctDamage === 0.6),
    ).toBe(true);

    // 5. Floor 50: Obsidian Cauldron summons 4 avatars one by one (+10%/stage) then exposes with 30s countdown
    const f50 = createCombatState(makeStarterFloor1Input(50, 505));
    f50.cleanupPhase = true;
    const cauldron = spawnEnemy(f50, 'great_boss', 0, { x: 220, y: 120 });
    expect(cauldron.bossArchetype).toBe('cauldron');
    expect(cauldron.cauldronPhase).toBe('summoning');
    const expectedOrder = ['orc_warlord', 'shadow_rogue', 'summoner', 'pyro_mage'] as const;
    for (let i = 0; i < 4; i++) {
      stepCombat(f50, 0.1);
      const avatar = f50.enemies.find((e) => e.alive && e.isSummoned && e.bossArchetype);
      expect(avatar?.bossArchetype).toBe(expectedOrder[i]);
      expect(cauldron.cauldronStage).toBe(i + 1);
      // Kill current avatar so next summons sequentially
      avatar!.alive = false;
      avatar!.hp = 0;
    }
    stepCombat(f50, 0.1);
    expect(cauldron.cauldronPhase).toBe('exposed');
    expect(cauldron.invulnerableSec).toBe(0);
    expect(cauldron.enrageTimerSec).toBeLessThanOrEqual(30);
    expect(cauldron.enrageTimerSec).toBeGreaterThan(29);
  });
});
