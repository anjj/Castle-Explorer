#!/usr/bin/env node
/**
 * Castle Explorer — Full 50-Floor + Evolution Progression Simulation Battery
 *
 * Usage:
 *   pnpm run sim              # Runs all 50 floors + Evolution samples (+1, +2, +5, +40)
 *   node scripts/sim-progression.mjs --seeds 1   # Faster single-seed sweep
 *   node scripts/sim-progression.mjs --boss-only # Floors 10, 20, 30, 40, 50 + Evolutions
 */

import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');

function loadJitiModuleUrl() {
  const pnpmDir = join(rootDir, 'node_modules', '.pnpm');
  const entry = readdirSync(pnpmDir).find((name) => name.startsWith('jiti@'));
  if (!entry) {
    throw new Error('Could not find jiti in node_modules/.pnpm');
  }
  return pathToFileURL(join(pnpmDir, entry, 'node_modules', 'jiti', 'lib', 'jiti.mjs')).href;
}

const args = process.argv.slice(2);
const bossOnly = args.includes('--boss-only');
const seedsIdx = args.indexOf('--seeds');
const seedCount = seedsIdx >= 0 ? Math.max(1, Number(args[seedsIdx + 1]) || 1) : 1;
const seeds = Array.from({ length: seedCount }, (_, i) => 42 + i * 59);

const { createJiti } = await import(loadJitiModuleUrl());
const jiti = createJiti(import.meta.url);
const eng = await jiti.import(join(rootDir, 'src', 'engine', 'index.ts'));
const cbt = await jiti.import(join(rootDir, 'src', 'engine', 'combat', 'index.ts'));

const TALENT_ORDER = {
  valeria: ['val_a_1a','val_a_1b','val_a_1a','val_a_2','val_a_3a','val_a_3b','val_a_1b','val_a_3a','val_a_4','val_a_1a'],
  lyra: ['lyr_a_1b','lyr_a_1a','lyr_a_1b','lyr_a_2','lyr_a_3a','lyr_a_3b','lyr_a_1a','lyr_a_3a','lyr_a_4','lyr_a_1b'],
  kael: ['kae_a_1a','kae_a_1b','kae_a_1a','kae_a_2','kae_a_3a','kae_a_3b','kae_a_1b','kae_a_3a','kae_a_4','kae_a_1a'],
  morgana: ['mor_a_1a','mor_a_1b','mor_a_1a','mor_a_2','mor_a_3a','mor_a_3b','mor_a_1b','mor_a_3a','mor_a_4','mor_a_1a'],
};
const SETS_ALL = {
  valeria: 'bastions_aegis',
  lyra: 'sacred_dawn',
  kael: 'crimson_fang',
  morgana: 'arcane_ash',
};

function scoreHeroStats(heroId, s, floor, evolution) {
  const mit = cbt.computeArmorMitigation(s.armor, floor, evolution);
  const ehp = s.maxHp / Math.max(0.2, 1 - mit);
  const primary =
    heroId === 'morgana'
      ? s.spellDamage
      : heroId === 'lyra'
        ? s.plusHealing
        : s.attackDamage;
  const pwr = primary + s.weaponDamage * 0.65;
  switch (heroId) {
    case 'valeria': return ehp * 1.4 + s.maxHp * 0.6 + pwr * 4;
    case 'lyra': return pwr * s.castingSpeed * 18 + Math.sqrt(ehp) * 38;
    case 'kael': return pwr * s.attackSpeed * 16 + Math.sqrt(ehp) * 44;
    default: return pwr * s.castingSpeed * 18 + Math.sqrt(ehp) * 32;
  }
}

function buildPartyInput(spec) {
  const evo = spec.evolution ?? 0;
  const gearEvo = spec.gearEvolution ?? evo;
  const save = eng.createInitialSave(1_700_000_000_000);
  save.progression.evolution = evo;
  save.progression.highestEvolution = evo;
  save.castle.barracksLevel = spec.barracksLevel;
  save.castle.alchemyLevel = spec.alchemyLevel;
  save.party.potions = spec.potions;
  save.inventory = [];

  const activeIds = ['valeria', 'kael', 'morgana', 'lyra'];
  const rng = cbt.createCombatRng(spec.gearSeed);

  for (const heroId of activeIds) {
    let hs = {
      ...save.heroes[heroId],
      activeBranch: 'A',
      allocatedTalents: {},
      equipment: { weaponId: null, armorId: null, trinketId: null },
    };
    const order = TALENT_ORDER[heroId];
    for (let i = 0; i < Math.min(spec.talentPoints, order.length); i += 1) {
      hs = eng.allocateTalentNode(hs, order[i], spec.talentPoints);
    }
    save.heroes[heroId] = hs;

    const equipBest = (slot, rarity) => {
      const slotKey = slot === 'weapon' ? 'weaponId' : slot === 'armor' ? 'armorId' : 'trinketId';
      const setId = spec.setIdByHero?.[heroId];
      let best = null;
      let bestScore = -Infinity;
      for (let c = 0; c < 6; c += 1) {
        const cand = eng.generateGearItem({
          iLvl: spec.iLvl,
          evolution: gearEvo,
          slot,
          rarity,
          setId,
          rollQualityOverride: 1.0,
          rng: () => rng.next(),
        });
        save.inventory.push(cand);
        save.heroes[heroId].equipment[slotKey] = cand.id;
        const st = eng.computeHeroStats(heroId, save, spec.floor, evo);
        const sc = scoreHeroStats(heroId, st, spec.floor, evo);
        save.inventory.pop();
        if (sc > bestScore) {
          bestScore = sc;
          best = cand;
        }
      }
      save.inventory.push(best);
      save.heroes[heroId].equipment[slotKey] = best.id;
    };

    equipBest('weapon', spec.rarities.weapon);
    equipBest('armor', spec.rarities.armor);
    if (spec.rarities.trinket) {
      equipBest('trinket', spec.rarities.trinket);
    }
  }

  const partyGS = eng.computePartyGearScore(save);
  const gearReq = eng.getGearReq(spec.floor, evo);
  const input = {
    floor: spec.floor,
    evolution: evo,
    party: activeIds.map((heroId) => ({
      heroId,
      stats: eng.computeHeroStats(heroId, save, spec.floor, evo),
      formation: save.party.formation[heroId],
    })),
    potions: spec.potions,
    alchemyLevel: spec.alchemyLevel,
    autoUltimate: true,
    autoPotion: true,
    autoPotionThreshold: 0.45,
    seed: spec.seed,
  };
  return { input, partyGS, gearReq, ratio: partyGS / gearReq };
}

function runBattle(spec) {
  let wins = 0;
  let totalTtk = 0;
  let ttkCount = 0;
  let lastKaelAd = 0;
  let lastValHp = 0;
  let lastBossHp = 0;
  let lastRatio = 0;
  let lastGs = 0;

  for (const seed of seeds) {
    const built = buildPartyInput({ ...spec, seed, gearSeed: spec.gearSeed + seed * 13 });
    lastRatio = built.ratio;
    lastGs = built.partyGS;
    const kael = built.input.party.find((p) => p.heroId === 'kael').stats;
    const val = built.input.party.find((p) => p.heroId === 'valeria').stats;
    lastKaelAd = kael.attackDamage;
    lastValHp = val.maxHp;

    const state = cbt.createCombatState(built.input);
    let bossRef = null;
    let bossSpawnSec = null;
    let bossDeathSec = null;
    while (state.status === 'running' && state.elapsedSec < 360) {
      cbt.stepCombat(state, 0.05);
      if (!bossRef && state.bossId) {
        bossRef = state.enemies.find((e) => e.id === state.bossId) ?? null;
        if (bossRef) {
          bossSpawnSec = state.elapsedSec;
          lastBossHp = bossRef.maxHp;
        }
      }
      if (bossRef && bossDeathSec === null && !bossRef.alive) {
        bossDeathSec = state.elapsedSec;
      }
    }
    if (state.status === 'victory') wins += 1;
    if (bossSpawnSec !== null && bossDeathSec !== null) {
      totalTtk += bossDeathSec - bossSpawnSec;
      ttkCount += 1;
    }
  }

  return {
    wins,
    total: seeds.length,
    avgTtk: ttkCount > 0 ? totalTtk / ttkCount : null,
    kaelAd: lastKaelAd,
    valHp: lastValHp,
    bossHp: lastBossHp,
    gs: lastGs,
    ratio: lastRatio,
  };
}

function defaultTierForFloor(floor, evo) {
  if (evo > 0) {
    return {
      iLvl: Math.max(1, floor - 2),
      rarities: { weapon: 'legendary', armor: 'legendary', trinket: 'epic' },
      barracksLevel: Math.min(80, 20 + evo * 10 + Math.floor(floor / 5)),
      alchemyLevel: Math.min(40, 16 + evo * 4 + Math.floor(floor / 10)),
      talentPoints: 10,
      potions: ['healing', 'bastion'],
      setIdByHero: SETS_ALL,
    };
  }
  const rarity =
    floor < 8 ? 'blue' : floor < 24 ? 'epic' : floor < 44 ? 'legendary' : 'mystic';
  const hasSets = floor >= 20;
  return {
    iLvl: Math.max(1, floor === 1 ? 1 : floor - 3),
    rarities: {
      weapon: rarity,
      armor: rarity,
      trinket: floor === 1 ? null : rarity,
    },
    barracksLevel: Math.max(1, Math.floor(floor * 0.4)),
    alchemyLevel: Math.max(1, Math.floor(floor * 0.32)),
    talentPoints: Math.min(10, Math.floor(floor / 5) + 1),
    potions: floor >= 5 ? ['healing', 'bastion'] : ['healing', null],
    setIdByHero: hasSets ? SETS_ALL : undefined,
  };
}

const targets = [];
for (let f = 1; f <= 50; f += 1) {
  if (!bossOnly || f % 10 === 0 || f === 1) {
    targets.push({ floor: f, evolution: 0 });
  }
}
targets.push(
  { floor: 1, evolution: 1 },
  { floor: 15, evolution: 1 },
  { floor: 50, evolution: 1 },
  { floor: 1, evolution: 2 },
  { floor: 10, evolution: 2 },
  { floor: 50, evolution: 2 },
  { floor: 50, evolution: 5 },
  { floor: 50, evolution: 40 },
);

console.log(
  'Floor'.padEnd(9),
  'GS'.padEnd(8),
  'GS/Req'.padEnd(7),
  'Under'.padEnd(6),
  'At'.padEnd(6),
  'AtTTK'.padEnd(7),
  'Over'.padEnd(6),
  'OvTTK'.padEnd(7),
  'KaelAD'.padEnd(8),
  'ValHP'.padEnd(8),
  'BossHP'.padEnd(9),
  'Flags',
);
console.log('-'.repeat(102));

let issues = 0;
for (const { floor, evolution } of targets) {
  const base = defaultTierForFloor(floor, evolution);
  const label = evolution > 0 ? `F${floor} +${evolution}` : `F${floor}`;

  const under = runBattle({
    floor,
    evolution,
    gearEvolution: evolution === 0 || floor > 5 ? evolution : Math.max(0, evolution - 1),
    iLvl: Math.max(1, floor - 6),
    rarities:
      floor === 1 && evolution === 0
        ? { weapon: 'blue', armor: 'blue', trinket: null }
        : { weapon: 'blue', armor: 'blue', trinket: floor >= 2 ? 'blue' : null },
    barracksLevel: Math.max(1, base.barracksLevel - 3),
    alchemyLevel: Math.max(1, base.alchemyLevel - 2),
    talentPoints: Math.max(0, base.talentPoints - 2),
    potions: ['healing', null],
    gearSeed: 500 + floor * 19 + evolution * 131,
  });

  const at = runBattle({
    floor,
    evolution,
    gearEvolution: evolution,
    ...base,
    gearSeed: 1500 + floor * 19 + evolution * 131,
  });

  const over = runBattle({
    floor,
    evolution,
    gearEvolution: evolution,
    iLvl: floor,
    rarities: { weapon: 'mystic', armor: 'mystic', trinket: 'mystic' },
    barracksLevel: base.barracksLevel + 2,
    alchemyLevel: base.alchemyLevel + 2,
    talentPoints: 10,
    potions: ['healing', 'bastion'],
    setIdByHero: SETS_ALL,
    gearSeed: 2500 + floor * 19 + evolution * 131,
  });

  const flags = [];
  if (under.wins > 0 && !(floor <= 4 && evolution === 0)) flags.push('CLIFF_LEAK');
  if (at.wins < at.total) flags.push('AT_WALL');
  if (over.avgTtk !== null && over.avgTtk < 18) flags.push('OVER_ONESHOT');
  if (at.avgTtk !== null && at.avgTtk > 90) flags.push('AT_SPONGE');
  if (!Number.isFinite(over.gs) || over.gs > 1e12) flags.push('GS_BLOAT');
  if (!Number.isFinite(over.bossHp) || over.bossHp > 1e10) flags.push('HP_BLOAT');
  if (flags.length > 0) issues += 1;

  console.log(
    label.padEnd(9),
    eng.formatNumber(at.gs).padEnd(8),
    `${Math.round(at.ratio * 100)}%`.padEnd(7),
    `${under.wins}/${under.total}`.padEnd(6),
    `${at.wins}/${at.total}`.padEnd(6),
    (at.avgTtk !== null ? `${at.avgTtk.toFixed(1)}s` : '-').padEnd(7),
    `${over.wins}/${over.total}`.padEnd(6),
    (over.avgTtk !== null ? `${over.avgTtk.toFixed(1)}s` : '-').padEnd(7),
    eng.formatNumber(over.kaelAd).padEnd(8),
    eng.formatNumber(over.valHp).padEnd(8),
    eng.formatNumber(over.bossHp).padEnd(9),
    flags.join(', ') || 'OK',
  );
}

console.log('-'.repeat(102));
console.log(`Checked ${targets.length} floors/evolutions (${seedCount} seed(s) each). Flagged rows: ${issues}`);
