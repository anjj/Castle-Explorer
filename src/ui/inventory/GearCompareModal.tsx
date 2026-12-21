import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Lock,
  PlusCircle,
  Repeat2,
  Shield,
  Sword,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { GEAR_SETS_BY_ID, HEROES_BY_ID, HERO_LIST } from '../../data';
import {
  canHeroEquipItem,
  compareItemToHeroSlot,
  computeHeroStats,
  formatNumber,
  formatPercent,
  getHeroArchetype,
  getHeroIdForArchetype,
  salvageItem,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import type {
  ComputedHeroStats,
  GearItem,
  GearSlot,
  HeroEquipmentSlots,
  HeroId,
  HeroRole,
  SaveDataV1,
  SetDef,
  SetId,
  StatKey,
  StatModifier,
} from '../../types/game';
import {
  GearArtwork,
  HeroPortrait,
  MATERIAL_META,
  MaterialArtIcon,
  RARITY_STYLES,
  SLOT_LABELS,
  SetCrestIcon,
  SlotIcon,
  formatImplicitStat,
  formatStatModifier,
} from '../shared';
import { ARCHETYPE_STYLES } from '../shared/GearCard';

export interface GearCompareModalProps {
  mode: 'bag' | 'equipped';
  item: GearItem;
  save: SaveDataV1;
  selectedHeroId: HeroId;
  onSelectHero: (id: HeroId) => void;
  onEquipItem: (heroId: HeroId, itemId: string) => void;
  onUnequipSlot: (heroId: HeroId, slot: GearSlot) => void;
  onSalvageItem: (itemId: string) => void;
  onToggleLockItem: (itemId: string) => void;
  onClose: () => void;
  isBagFull: boolean;
  unequippedCount: number;
  bagCapacity: number;
}

const STAT_KEY_TO_ROW_KEY: Record<StatKey, string> = {
  stamina: 'maxHp',
  attackDamage: 'attackDamage',
  spellDamage: 'spellDamage',
  plusHealing: 'plusHealing',
  armor: 'armor',
  attackSpeed: 'attackSpeed',
  castingSpeed: 'castingSpeed',
};

function getItemStatRowKeys(gear: GearItem | null): Set<string> {
  const keys = new Set<string>();
  if (!gear) return keys;
  if (gear.implicit) {
    keys.add(gear.implicit.stat === 'weaponDamage' ? 'weaponDamage' : 'armor');
  }
  for (const affix of gear.affixes) {
    keys.add(STAT_KEY_TO_ROW_KEY[affix.stat]);
  }
  return keys;
}

type StatTrend = 'gain' | 'loss' | 'neutral';

interface StatComparisonRow {
  key: string;
  label: string;
  currentText: string;
  nextText: string;
  deltaText: string | null;
  trend: StatTrend;
  isPrimaryRow?: boolean;
}

function getPrimaryPowerStat(
  role: HeroRole,
): 'attackDamage' | 'spellDamage' | 'plusHealing' {
  switch (role) {
    case 'dps_mage':
      return 'spellDamage';
    case 'healer':
      return 'plusHealing';
    case 'tank':
    case 'dps_melee':
    case 'dps_ranged':
      return 'attackDamage';
  }
}

function getPrimarySpeedStat(role: HeroRole): 'attackSpeed' | 'castingSpeed' {
  return role === 'dps_mage' || role === 'healer'
    ? 'castingSpeed'
    : 'attackSpeed';
}

function buildStatComparisonRows(
  role: HeroRole,
  slot: GearSlot,
  before: ComputedHeroStats,
  after: ComputedHeroStats,
): StatComparisonRow[] {
  const rows: StatComparisonRow[] = [];
  const seen = new Set<string>();
  const primaryPower = getPrimaryPowerStat(role);
  const primarySpeed = getPrimarySpeedStat(role);

  const addIntegerRow = (
    key: string,
    label: string,
    prevVal: number,
    nextVal: number,
    alwaysShow: boolean,
    isPrimaryRow = false,
  ) => {
    if (seen.has(key)) return;
    const delta = Math.round(nextVal) - Math.round(prevVal);
    if (!alwaysShow && delta === 0) return;
    seen.add(key);
    rows.push({
      key,
      label,
      currentText: formatNumber(prevVal),
      nextText: formatNumber(nextVal),
      deltaText:
        delta > 0
          ? `+${formatNumber(delta)}`
          : delta < 0
            ? `-${formatNumber(Math.abs(delta))}`
            : null,
      trend: delta > 0 ? 'gain' : delta < 0 ? 'loss' : 'neutral',
      isPrimaryRow,
    });
  };

  const addDecimalRow = (
    key: string,
    label: string,
    prevVal: number,
    nextVal: number,
    suffix: string,
    alwaysShow: boolean,
  ) => {
    if (seen.has(key)) return;
    const delta = Number((nextVal - prevVal).toFixed(2));
    const isNeutral = Math.abs(delta) < 0.005;
    if (!alwaysShow && isNeutral) return;
    seen.add(key);
    rows.push({
      key,
      label,
      currentText: `${prevVal.toFixed(2)}${suffix}`,
      nextText: `${nextVal.toFixed(2)}${suffix}`,
      deltaText: isNeutral
        ? null
        : `${delta > 0 ? '+' : '-'}${Math.abs(delta).toFixed(2)}${suffix}`,
      trend: isNeutral ? 'neutral' : delta > 0 ? 'gain' : 'loss',
    });
  };

  const addPercentRow = (
    key: string,
    label: string,
    prevVal: number,
    nextVal: number,
    alwaysShow: boolean,
  ) => {
    if (seen.has(key)) return;
    const delta = nextVal - prevVal;
    const isNeutral = Math.abs(delta) < 0.0005;
    if (!alwaysShow && isNeutral) return;
    seen.add(key);
    rows.push({
      key,
      label,
      currentText: `+${formatPercent(prevVal, 1)}`,
      nextText: `+${formatPercent(nextVal, 1)}`,
      deltaText: isNeutral
        ? null
        : `${delta > 0 ? '+' : '-'}${formatPercent(Math.abs(delta), 1)}`,
      trend: isNeutral ? 'neutral' : delta > 0 ? 'gain' : 'loss',
    });
  };

  // Top anchor row: Hero Gear Score
  addIntegerRow(
    'gearScore',
    'Gear Score',
    before.gearScore,
    after.gearScore,
    true,
    true,
  );

  // Core survivability
  addIntegerRow('maxHp', 'Max HP', before.maxHp, after.maxHp, true);

  // Weapon DMG (shown when weapon slot OR changes)
  addIntegerRow(
    'weaponDamage',
    'Weapon DMG',
    before.weaponDamage,
    after.weaponDamage,
    slot === 'weapon',
  );

  // Primary power stat (always shown) + any non-core power stat that changes
  const powerSpecs: Array<{
    key: 'attackDamage' | 'spellDamage' | 'plusHealing';
    label: string;
    prev: number;
    next: number;
  }> = [
    {
      key: 'attackDamage',
      label: 'ATK DMG',
      prev: before.attackDamage,
      next: after.attackDamage,
    },
    {
      key: 'spellDamage',
      label: 'Spell DMG',
      prev: before.spellDamage,
      next: after.spellDamage,
    },
    {
      key: 'plusHealing',
      label: 'Plus Heal',
      prev: before.plusHealing,
      next: after.plusHealing,
    },
  ];
  const orderedPowerSpecs = [
    ...powerSpecs.filter((s) => s.key === primaryPower),
    ...powerSpecs.filter((s) => s.key !== primaryPower),
  ];
  for (const spec of orderedPowerSpecs) {
    addIntegerRow(
      spec.key,
      spec.label,
      spec.prev,
      spec.next,
      spec.key === primaryPower,
    );
  }

  // Core defense (includes baseArmor implicit + armor affixes)
  addIntegerRow('armor', 'Armor', before.armor, after.armor, true);

  // Primary speed stat (always shown) + non-core speed stat if changed
  const speedSpecs: Array<{
    key: 'attackSpeed' | 'castingSpeed';
    label: string;
    prev: number;
    next: number;
    suffix: string;
  }> = [
    {
      key: 'attackSpeed',
      label: 'ATK Spd',
      prev: before.attackSpeed,
      next: after.attackSpeed,
      suffix: '/s',
    },
    {
      key: 'castingSpeed',
      label: 'Cast Spd',
      prev: before.castingSpeed,
      next: after.castingSpeed,
      suffix: '×',
    },
  ];
  const orderedSpeedSpecs = [
    ...speedSpecs.filter((s) => s.key === primarySpeed),
    ...speedSpecs.filter((s) => s.key !== primarySpeed),
  ];
  for (const spec of orderedSpeedSpecs) {
    addDecimalRow(
      spec.key,
      spec.label,
      spec.prev,
      spec.next,
      spec.suffix,
      spec.key === primarySpeed,
    );
  }

  // Secondary percentage bonuses when changed (e.g. set bonuses)
  addPercentRow(
    'healingPowerPct',
    'Healing',
    before.healingPowerPct,
    after.healingPowerPct,
    false,
  );
  addPercentRow(
    'ultGenPct',
    'Ult Gain',
    before.ultGenPct,
    after.ultGenPct,
    false,
  );

  return rows;
}

type SetImpactTone = 'activate3' | 'activate2' | 'progress' | 'break' | 'drop';

interface SetImpactEntry {
  setDef: SetDef;
  beforeCount: number;
  afterCount: number;
  badgeText: string;
  summaryText: string;
  tone: SetImpactTone;
}

function buildSetImpacts(
  newItem: GearItem,
  equippedItem: GearItem | null,
  beforeStats: ComputedHeroStats,
  afterStats: ComputedHeroStats,
): SetImpactEntry[] {
  const candidateIds: SetId[] = [];
  if (newItem.setId) candidateIds.push(newItem.setId);
  if (equippedItem?.setId && !candidateIds.includes(equippedItem.setId)) {
    candidateIds.push(equippedItem.setId);
  }

  const impacts: SetImpactEntry[] = [];
  for (const setId of candidateIds) {
    const beforeCount = beforeStats.activeSets[setId] ?? 0;
    const afterCount = afterStats.activeSets[setId] ?? 0;
    if (beforeCount === afterCount) continue;

    const setDef = GEAR_SETS_BY_ID[setId];
    if (afterCount > beforeCount) {
      if (afterCount >= 3) {
        impacts.push({
          setDef,
          beforeCount,
          afterCount,
          badgeText: 'Activates 3/3',
          summaryText: setDef.bonus3Description,
          tone: 'activate3',
        });
      } else if (afterCount === 2) {
        impacts.push({
          setDef,
          beforeCount,
          afterCount,
          badgeText: 'Activates 2/3',
          summaryText: setDef.bonus2Description,
          tone: 'activate2',
        });
      } else {
        impacts.push({
          setDef,
          beforeCount,
          afterCount,
          badgeText: 'Set Progress',
          summaryText: `2/3 bonus: ${setDef.bonus2Description}`,
          tone: 'progress',
        });
      }
    } else if (beforeCount >= 3 && afterCount < 3) {
      impacts.push({
        setDef,
        beforeCount,
        afterCount,
        badgeText: 'Breaks 3/3',
        summaryText: `Loses 3/3: ${setDef.bonus3Description}`,
        tone: 'break',
      });
    } else if (beforeCount >= 2 && afterCount < 2) {
      impacts.push({
        setDef,
        beforeCount,
        afterCount,
        badgeText: 'Breaks 2/3',
        summaryText: `Loses 2/3: ${setDef.bonus2Description}`,
        tone: 'break',
      });
    } else {
      impacts.push({
        setDef,
        beforeCount,
        afterCount,
        badgeText: 'Drops Set',
        summaryText: `${beforeCount}/3 → ${afterCount}/3 pieces equipped`,
        tone: 'drop',
      });
    }
  }

  return impacts;
}

const SET_IMPACT_STYLES: Record<
  SetImpactTone,
  { container: string; badge: string }
> = {
  activate3: {
    container: 'border-amber-700 bg-amber-100/90 text-amber-950',
    badge: 'bg-amber-600 text-[#FFFDF8]',
  },
  activate2: {
    container: 'border-emerald-700 bg-emerald-100/85 text-emerald-950',
    badge: 'bg-emerald-700 text-[#FFFDF8]',
  },
  progress: {
    container: 'border-amber-700/55 bg-amber-50 text-amber-950',
    badge: 'bg-amber-200 text-amber-950',
  },
  break: {
    container: 'border-red-700 bg-red-50 text-red-950',
    badge: 'bg-red-600 text-[#FFFDF8]',
  },
  drop: {
    container: 'border-[#C5B597] bg-[#F4ECDC] text-ink-secondary',
    badge: 'bg-[#E6DAC4] text-[#535C73]',
  },
};

export function GearCompareModal({
  mode,
  item,
  save,
  selectedHeroId: initialHeroId,
  onSelectHero,
  onEquipItem,
  onUnequipSlot,
  onSalvageItem,
  onToggleLockItem,
  onClose,
  isBagFull,
  unequippedCount,
  bagCapacity,
}: GearCompareModalProps) {
  const [selectedHeroId, setSelectedHeroId] = useState<HeroId>(() =>
    mode === 'bag' && item.archetype
      ? getHeroIdForArchetype(item.archetype)
      : initialHeroId,
  );

  useEffect(() => {
    if (mode === 'bag') {
      setSelectedHeroId(
        item.archetype ? getHeroIdForArchetype(item.archetype) : initialHeroId,
      );
    } else {
      setSelectedHeroId(initialHeroId);
    }
  }, [item?.id, item?.archetype, mode, initialHeroId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedHeroDef = HEROES_BY_ID[selectedHeroId];
  const referenceFloor = Math.max(1, save.progression.highestClearedFloor || 1);

  const rarity = RARITY_STYLES[item.rarity];
  const archetypeStyle = item.archetype
    ? ARCHETYPE_STYLES[item.archetype]
    : null;
  const setDef = item.setId ? GEAR_SETS_BY_ID[item.setId] : null;
  const isWeaponImplicit = item.implicit?.stat === 'weaponDamage';

  const canSelectedHeroEquip = item
    ? canHeroEquipItem(selectedHeroId, item)
    : false;
  const ownerHero = item?.archetype
    ? HEROES_BY_ID[getHeroIdForArchetype(item.archetype)]
    : null;

  const activeHeroSet = useMemo(
    () => new Set(save.party.activeHeroIds),
    [save.party.activeHeroIds],
  );

  // Per-hero GS delta & class eligibility for the 5-hero quick-switcher strip
  const heroQuickOptions = useMemo(() => {
    if (mode !== 'bag') return [];
    return HERO_LIST.map((hero) => {
      const { gsDelta } = compareItemToHeroSlot(item, hero.id, save);
      const isEligible = canHeroEquipItem(hero.id, item);
      const isClassMatch = Boolean(
        item.archetype && getHeroArchetype(hero.role) === item.archetype,
      );
      return { hero, gsDelta, isEligible, isClassMatch };
    });
  }, [mode, item, save]);

  const currentHeroStats = useMemo(
    () => computeHeroStats(selectedHeroId, save, referenceFloor),
    [selectedHeroId, save, referenceFloor],
  );

  // Full bag comparison: equipped piece, GS delta, simulated hero stats, stat diffs, set impact, salvage yield
  const bagComparison = useMemo(() => {
    if (mode !== 'bag') return null;

    const { equipped, gsDelta } = compareItemToHeroSlot(
      item,
      selectedHeroId,
      save,
    );

    const slotKey: keyof HeroEquipmentSlots =
      item.slot === 'weapon'
        ? 'weaponId'
        : item.slot === 'armor'
          ? 'armorId'
          : 'trinketId';

    const hasItemInInventory = save.inventory.some((inv) => inv.id === item.id);
    const simulatedSave: SaveDataV1 = {
      ...save,
      inventory: hasItemInInventory ? save.inventory : [...save.inventory, item],
      heroes: {
        ...save.heroes,
        [selectedHeroId]: {
          ...save.heroes[selectedHeroId],
          equipment: {
            ...save.heroes[selectedHeroId].equipment,
            [slotKey]: item.id,
          },
        },
      },
    };

    const simulatedHeroStats = computeHeroStats(
      selectedHeroId,
      simulatedSave,
      referenceFloor,
    );

    const statRows = buildStatComparisonRows(
      selectedHeroDef.role,
      item.slot,
      currentHeroStats,
      simulatedHeroStats,
    );
    const setImpacts = buildSetImpacts(
      item,
      equipped,
      currentHeroStats,
      simulatedHeroStats,
    );

    const salvageYield = salvageItem(item, save.castle.blacksmithLevel);
    const salvageEntries = MATERIAL_META.filter(
      (meta) => salvageYield[meta.key] > 0,
    ).map((meta) => ({
      meta,
      amount: salvageYield[meta.key],
    }));

    return {
      equipped,
      gsDelta,
      statRows,
      setImpacts,
      salvageEntries,
    };
  }, [
    mode,
    item,
    selectedHeroId,
    selectedHeroDef.role,
    save,
    referenceFloor,
    currentHeroStats,
  ]);

  const equippedPiece = bagComparison?.equipped ?? null;
  const equippedRarity = equippedPiece
    ? RARITY_STYLES[equippedPiece.rarity]
    : null;

  const equippedAffixMap = useMemo(() => {
    const map = new Map<string, StatModifier>();
    if (!equippedPiece) return map;
    for (const affix of equippedPiece.affixes) {
      map.set(`${affix.stat}:${affix.mode}`, affix);
    }
    return map;
  }, [equippedPiece]);

  const equippedStatKeys = useMemo(
    () => getItemStatRowKeys(equippedPiece),
    [equippedPiece],
  );
  const candidateStatKeys = useMemo(() => getItemStatRowKeys(item), [item]);

  const isDowngrade =
    bagComparison !== null &&
    bagComparison.equipped !== null &&
    bagComparison.gsDelta < 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E2436]/55 p-2 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gear-compare-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          SoundFX.playClick();
          onClose();
        }
      }}
    >
      <div className="anim-pop-in flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#1E2436] bg-castle-bg shadow-[0_8px_0_#262C40]">
        {/* 1. Compact Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#1E2436] bg-castle-surface px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E2436] shadow-[0_2px_0_rgba(30,36,54,0.28)] ${rarity.badgeClass}`}
            >
              <SlotIcon slot={item.slot} className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="gear-compare-modal-title"
                className="font-display truncate text-sm font-extrabold tracking-wide text-[#1E2436] sm:text-base"
              >
                {mode === 'bag'
                  ? `Compare ${SLOT_LABELS[item.slot]}`
                  : `Equipped ${SLOT_LABELS[item.slot]}`}
              </h2>
              <p className="truncate text-[11px] font-semibold text-ink-secondary">
                {mode === 'bag'
                  ? `Comparing for ${selectedHeroDef.name} · ${selectedHeroDef.roleLabel}`
                  : `Equipped on ${selectedHeroDef.name} · ${selectedHeroDef.roleLabel}`}
                {` · iLvl ${item.iLvl}${(item.evolution ?? 0) > 0 ? ` · +${item.evolution}` : ''}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close item comparison"
            onClick={() => {
              SoundFX.playClick();
              onClose();
            }}
            className="rpg-btn-stone flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2. Class-Bound Owner Strip (or 5-Hero Quick-Switcher for legacy untagged items) */}
        {mode === 'bag' && (
          <div className="border-b-[1.5px] border-[#D4C5AA] bg-[#FAF4E8] px-3 py-2">
            {ownerHero && item.archetype ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <HeroPortrait
                    heroId={ownerHero.id}
                    skinId={save.heroes[ownerHero.id]?.activeSkin ?? 'classic'}
                    size="xs"
                    shape="circle"
                    active
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-extrabold text-[#1E2436]">
                        {ownerHero.name}
                      </span>
                      {archetypeStyle && (
                        <span
                          className={`cel-badge rounded px-1.5 py-0.5 text-[9px] tracking-wide uppercase ${archetypeStyle.badgeClass}`}
                        >
                          {archetypeStyle.label} ONLY
                        </span>
                      )}
                    </div>
                    <span className="block truncate text-[10px] font-semibold text-ink-secondary">
                      Comparing vs {ownerHero.name}&apos;s equipped{' '}
                      {SLOT_LABELS[item.slot].toLowerCase()}
                    </span>
                  </div>
                </div>
                {bagComparison && (
                  <span
                    className={`cel-badge shrink-0 rounded-md px-2 py-0.5 text-[11px] tabular-nums ${
                      bagComparison.gsDelta > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : bagComparison.gsDelta < 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-[#E6DAC4] text-ink-muted'
                    }`}
                  >
                    {bagComparison.gsDelta > 0
                      ? `▲ +${formatNumber(bagComparison.gsDelta)} GS`
                      : bagComparison.gsDelta < 0
                        ? `▼ -${formatNumber(Math.abs(bagComparison.gsDelta))} GS`
                        : '= 0 GS'}
                  </span>
                )}
              </div>
            ) : (
              <div
                className="grid grid-cols-5 gap-1"
                role="tablist"
                aria-label="Switch hero for item comparison"
              >
                {heroQuickOptions.map(({ hero, gsDelta, isEligible, isClassMatch }) => {
                  const isSelected = hero.id === selectedHeroId;
                  const inParty = activeHeroSet.has(hero.id);
                  const deltaStr =
                    gsDelta > 0
                      ? `+${formatNumber(gsDelta)}`
                      : gsDelta < 0
                        ? `-${formatNumber(Math.abs(gsDelta))}`
                        : '=0';

                  return (
                    <button
                      key={hero.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-label={`Compare for ${hero.name} (${hero.roleLabel}), ${deltaStr} GS${isClassMatch ? ', Class Match' : !isEligible ? ', Class Locked' : ''}`}
                      onClick={() => {
                        SoundFX.playClick();
                        setSelectedHeroId(hero.id);
                      }}
                      className={`relative flex min-w-0 flex-col items-center rounded-xl border-2 px-1 py-1.5 transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                        !isEligible ? 'opacity-45' : ''
                      } ${
                        isSelected
                          ? 'border-[#1E2436] bg-[#FEF3C7] shadow-[0_2.5px_0_#92400E]'
                          : isClassMatch
                            ? 'border-emerald-700/80 bg-[#ECFDF5] shadow-[0_2px_0_#6EE7B7] hover:border-[#1E2436]'
                            : 'border-[#D4C5AA] bg-[#F4ECDC] shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-castle-surface'
                      }`}
                    >
                      <HeroPortrait
                        heroId={hero.id}
                        skinId={save.heroes[hero.id]?.activeSkin ?? 'classic'}
                        size="xs"
                        shape="circle"
                        active={isSelected}
                        dimmed={!inParty && !isSelected}
                      />

                      <span className="mt-1 w-full truncate text-center text-[10px] font-extrabold text-[#1E2436] leading-tight">
                        {hero.name}
                      </span>

                      <span
                        className={`mt-0.5 rounded px-1 py-[1px] text-[10px] font-extrabold tabular-nums leading-none ${
                          gsDelta > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : gsDelta < 0
                              ? 'bg-red-100 text-red-700'
                              : 'bg-[#E6DAC4] text-ink-muted'
                        }`}
                      >
                        {deltaStr}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Scrollable Modal Body */}
        <div className="space-y-3 overflow-y-auto p-3">
          {/* 3. Side-by-Side Comparison Cards (Bag mode) or Single Card (Equipped mode) */}
          {mode === 'bag' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-1.5">
                {/* LEFT: Currently Equipped (Old) */}
                {equippedPiece && equippedRarity ? (
                  <article
                    className={`rpg-card relative flex min-w-0 flex-col overflow-hidden p-2 ${equippedRarity.cardTintClass} ${equippedRarity.borderClass}`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="cel-badge rounded bg-[#E6DAC4] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-ink-secondary">
                        Old
                      </span>
                      <span className="rounded-md border-[1.5px] border-[#1E2436] bg-[#F4ECDC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1E2436] tabular-nums leading-none">
                        GS {formatNumber(equippedPiece.gearScore)}
                      </span>
                    </div>

                    <div className="flex items-start gap-1.5">
                      <GearArtwork
                        slot={equippedPiece.slot}
                        rarity={equippedPiece.rarity}
                        archetype={equippedPiece.archetype}
                        setId={equippedPiece.setId}
                        iLvl={equippedPiece.iLvl}
                        evolution={equippedPiece.evolution}
                        size="sm"
                        className="shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h3
                          className={`line-clamp-2 text-[11px] font-extrabold leading-tight break-words ${equippedRarity.textClass}`}
                        >
                          {equippedPiece.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-0.5">
                          {(equippedPiece.evolution ?? 0) > 0 && (
                            <span className="cel-badge rounded bg-[#F3E8FF] px-1 py-0 text-[8px] text-[#6B21A8] tabular-nums">
                              +{equippedPiece.evolution}
                            </span>
                          )}
                          {equippedPiece.archetype && (
                            <span
                              className={`cel-badge rounded px-1 py-0 text-[8px] uppercase ${ARCHETYPE_STYLES[equippedPiece.archetype].badgeClass}`}
                            >
                              {ARCHETYPE_STYLES[equippedPiece.archetype].label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {equippedPiece.implicit && (
                      <div
                        className={`mt-1.5 inline-flex w-fit items-center gap-1 rounded-md border-[1.5px] border-[#1E2436] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none ${
                          equippedPiece.implicit.stat === 'weaponDamage'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#E0F2FE] text-[#075985]'
                        }`}
                      >
                        {equippedPiece.implicit.stat === 'weaponDamage' ? (
                          <Sword className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>+{formatNumber(equippedPiece.implicit.value)}</span>
                      </div>
                    )}

                    <ul className="mt-1.5 flex-1 space-y-0.5 border-t-[1.5px] border-[#D4C5AA] pt-1.5">
                      {equippedPiece.affixes.map((affix, idx) => (
                        <li
                          key={`eq-${affix.stat}-${affix.mode}-${idx}`}
                          className={`flex items-center gap-1 text-[10px] font-bold leading-tight tabular-nums ${
                            affix.mode === 'pct'
                              ? 'text-[#0369A1]'
                              : 'text-[#1E2436]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full border border-[#1E2436] ${
                              affix.mode === 'pct' ? 'bg-sky-500' : 'bg-amber-500'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {formatStatModifier(affix, true)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {equippedPiece.setId && (
                      <div className="mt-1.5 flex items-center gap-1 text-[9px] font-extrabold text-amber-950">
                        <SetCrestIcon setId={equippedPiece.setId} size={12} />
                        <span className="truncate">
                          {GEAR_SETS_BY_ID[equippedPiece.setId].name}
                        </span>
                      </div>
                    )}
                  </article>
                ) : (
                  <div className="flex min-w-0 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C5B597] bg-[#F4ECDC]/70 p-2 text-center">
                    <span className="cel-badge rounded bg-[#E6DAC4] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-ink-secondary">
                      Old
                    </span>
                    <span className="mt-1.5 text-[11px] font-extrabold text-ink-muted">
                      Empty {SLOT_LABELS[item.slot]}
                    </span>
                  </div>
                )}

                {/* CENTER: Transition Arrow */}
                <div className="flex items-center justify-center px-0.5">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1E2436] bg-[#FFFDF8] text-[#1E2436] shadow-[0_2px_0_#C5B597]"
                  >
                    <ArrowRight className="h-3.5 w-3.5 stroke-[2.6]" />
                  </span>
                </div>

                {/* RIGHT: Candidate Item (New) */}
                <article
                  className={`rpg-card relative flex min-w-0 flex-col overflow-hidden p-2 ${rarity.cardTintClass} ${rarity.borderClass} ${rarity.glowClass}`}
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span className="cel-badge rounded bg-emerald-100 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wider text-emerald-800">
                      New
                    </span>
                    <span className="rounded-md border-[1.5px] border-[#1E2436] bg-[#F4ECDC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1E2436] tabular-nums leading-none">
                      GS {formatNumber(item.gearScore)}
                    </span>
                  </div>

                  <div className="flex items-start gap-1.5">
                    <GearArtwork
                      slot={item.slot}
                      rarity={item.rarity}
                      archetype={item.archetype}
                      setId={item.setId}
                      iLvl={item.iLvl}
                      evolution={item.evolution}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h3
                        className={`line-clamp-2 text-[11px] font-extrabold leading-tight break-words ${rarity.textClass}`}
                      >
                        {item.name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-0.5">
                        {(item.evolution ?? 0) > 0 && (
                          <span className="cel-badge rounded bg-[#F3E8FF] px-1 py-0 text-[8px] text-[#6B21A8] tabular-nums">
                            +{item.evolution}
                          </span>
                        )}
                        {archetypeStyle && (
                          <span
                            title={archetypeStyle.title}
                            className={`cel-badge rounded px-1 py-0 text-[8px] uppercase ${archetypeStyle.badgeClass}`}
                          >
                            {archetypeStyle.label}
                          </span>
                        )}
                        {item.locked && (
                          <Lock
                            className="h-2.5 w-2.5 text-amber-800"
                            aria-label="Locked item"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {item.implicit && (
                    <div
                      className={`mt-1.5 inline-flex w-fit items-center gap-1 rounded-md border-[1.5px] border-[#1E2436] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none ${
                        isWeaponImplicit
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#E0F2FE] text-[#075985]'
                      }`}
                    >
                      {isWeaponImplicit ? (
                        <Sword className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>+{formatNumber(item.implicit.value)}</span>
                    </div>
                  )}

                  <ul className="mt-1.5 flex-1 space-y-0.5 border-t-[1.5px] border-[#D4C5AA] pt-1.5">
                    {item.affixes.map((affix, idx) => {
                      const matchedEquipped = equippedPiece
                        ? equippedAffixMap.get(`${affix.stat}:${affix.mode}`) ??
                          null
                        : null;
                      const diffDir =
                        matchedEquipped === null
                          ? null
                          : affix.value > matchedEquipped.value + 1e-6
                            ? 'up'
                            : affix.value < matchedEquipped.value - 1e-6
                              ? 'down'
                              : 'same';
                      const lineTitle = equippedPiece
                        ? matchedEquipped
                          ? `Already on equipped item: ${formatStatModifier(matchedEquipped, true)} → ${formatStatModifier(affix, true)}`
                          : 'New affix not present on equipped item'
                        : undefined;
                      return (
                        <li
                          key={`${affix.stat}-${affix.mode}-${idx}`}
                          title={lineTitle}
                          className={`flex items-center gap-1 text-[10px] font-bold leading-tight tabular-nums ${
                            affix.mode === 'pct'
                              ? 'text-[#0369A1]'
                              : 'text-[#1E2436]'
                          }`}
                        >
                          {equippedPiece ? (
                            matchedEquipped ? (
                              <Repeat2
                                className={`h-2.5 w-2.5 shrink-0 ${
                                  diffDir === 'up'
                                    ? 'text-emerald-700'
                                    : diffDir === 'down'
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                }`}
                                aria-label="Present on equipped item"
                              />
                            ) : (
                              <PlusCircle
                                className="h-2.5 w-2.5 shrink-0 text-emerald-700"
                                aria-label="New affix"
                              />
                            )
                          ) : (
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full border border-[#1E2436] ${
                                affix.mode === 'pct' ? 'bg-sky-500' : 'bg-amber-500'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">
                            {formatStatModifier(affix, true)}
                          </span>
                          {diffDir === 'up' && (
                            <span className="shrink-0 text-[9px] font-extrabold text-emerald-700">
                              ↑
                            </span>
                          )}
                          {diffDir === 'down' && (
                            <span className="shrink-0 text-[9px] font-extrabold text-rose-700">
                              ↓
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {setDef && (
                    <div className="mt-1.5 flex items-center gap-1 text-[9px] font-extrabold text-amber-950">
                      <SetCrestIcon setId={setDef.id} size={12} />
                      <span className="truncate">{setDef.name}</span>
                    </div>
                  )}
                </article>
              </div>

              {/* Class Restriction Banner (when selected hero cannot equip this class's gear) */}
              {!canSelectedHeroEquip && ownerHero && item.archetype && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-[1.5px] border-red-800/80 bg-red-50 px-2.5 py-2 text-[11px] font-bold text-red-950">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <Lock
                      className="h-3.5 w-3.5 shrink-0 text-red-700"
                      aria-hidden="true"
                    />
                    <span>
                      Class-Restricted: Only{' '}
                      <strong className="font-extrabold">{ownerHero.name}</strong>{' '}
                      ({ARCHETYPE_STYLES[item.archetype].label}) can equip this
                      item.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      setSelectedHeroId(ownerHero.id);
                    }}
                    className="inline-flex shrink-0 items-center rounded-lg border-[1.5px] border-[#1E2436] bg-[#FFFDF8] px-2 py-1 text-[10px] font-extrabold text-[#1E2436] shadow-[0_1.5px_0_#92400E] transition-colors hover:bg-amber-50 active:translate-y-[1px] focus-visible:outline-2 focus-visible:outline-accent-gold"
                  >
                    Switch to {ownerHero.name}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <article
              className={`rpg-card relative overflow-hidden p-3 ${rarity.cardTintClass} ${rarity.borderClass} ${rarity.glowClass}`}
            >
              <div className="flex items-start gap-2 sm:gap-2.5">
                <GearArtwork
                  slot={item.slot}
                  rarity={item.rarity}
                  archetype={item.archetype}
                  setId={item.setId}
                  iLvl={item.iLvl}
                  evolution={item.evolution}
                  size="md"
                  className="mt-0.5"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`min-w-0 flex-1 text-[15px] font-extrabold leading-snug break-words ${rarity.textClass}`}
                    >
                      {item.name}
                    </h3>

                    <div className="flex shrink-0 items-start gap-1.5">
                      <div className="rounded-xl border-2 border-[#1E2436] bg-[#F4ECDC] px-1.5 py-1 text-right shadow-[0_2px_0_#C5B597] sm:px-2">
                        <div className="text-[9px] font-extrabold tracking-wider text-ink-secondary uppercase leading-none">
                          GS
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-[#1E2436] tabular-nums leading-tight">
                          {formatNumber(item.gearScore)}
                        </div>
                      </div>

                      {item.implicit && (
                        <div
                          title={formatImplicitStat(item.implicit)}
                          aria-label={formatImplicitStat(item.implicit)}
                          className={`rounded-xl border-2 border-[#1E2436] px-1.5 py-1 text-right sm:px-2 ${
                            isWeaponImplicit
                              ? 'bg-[#FEF3C7] shadow-[0_2px_0_#D97706]'
                              : 'bg-[#E0F2FE] shadow-[0_2px_0_#0284C7]'
                          }`}
                        >
                          <div
                            className={`inline-flex items-center justify-end gap-0.5 text-[9px] font-extrabold tracking-wider uppercase leading-none ${
                              isWeaponImplicit
                                ? 'text-[#92400E]'
                                : 'text-[#075985]'
                            }`}
                          >
                            {isWeaponImplicit ? (
                              <Sword
                                className="h-2.5 w-2.5 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Shield
                                className="h-2.5 w-2.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>{isWeaponImplicit ? 'DMG' : 'ARM'}</span>
                          </div>
                          <div className="mt-0.5 text-sm font-extrabold text-[#1E2436] tabular-nums leading-tight">
                            +{formatNumber(item.implicit.value)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {(item.evolution ?? 0) > 0 && (
                      <span
                        title={`Evolved Gear +${item.evolution}`}
                        className="cel-badge rounded-md bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] text-[#6B21A8] tabular-nums"
                      >
                        +{item.evolution}
                      </span>
                    )}

                    {archetypeStyle && (
                      <span
                        title={archetypeStyle.title}
                        className={`cel-badge rounded-md px-1.5 py-0.5 text-[10px] tracking-wide uppercase ${archetypeStyle.badgeClass}`}
                      >
                        {archetypeStyle.label}
                      </span>
                    )}

                    {item.locked && (
                      <span
                        className="cel-badge gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900"
                        aria-label="Locked item"
                      >
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        Locked
                      </span>
                    )}

                    {setDef && (
                      <span className="cel-badge max-w-full gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-950">
                        <SetCrestIcon setId={setDef.id} size={13} />
                        <span className="truncate">Set: {setDef.name}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {!canSelectedHeroEquip && ownerHero && item.archetype && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-xl border-[1.5px] border-red-800/80 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-950">
                  <Lock
                    className="h-3.5 w-3.5 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>
                    Class-Restricted: Only{' '}
                    <strong className="font-extrabold">{ownerHero.name}</strong>{' '}
                    ({ARCHETYPE_STYLES[item.archetype].label}) can equip this
                    item.
                  </span>
                </div>
              )}

              <div className="mt-2.5 border-t-[1.5px] border-[#D4C5AA] pt-2">
                <ul className="grid grid-cols-1 gap-x-3 gap-y-1 min-[360px]:grid-cols-2">
                  {item.affixes.map((affix, idx) => (
                    <li
                      key={`${affix.stat}-${affix.mode}-${idx}`}
                      className={`flex items-center gap-1.5 text-xs font-bold leading-snug tabular-nums ${
                        affix.mode === 'pct'
                          ? 'text-[#0369A1]'
                          : 'text-[#1E2436]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full border border-[#1E2436] ${
                          affix.mode === 'pct' ? 'bg-sky-500' : 'bg-amber-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {formatStatModifier(affix, true)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          )}

          {/* Bag Mode: Side-by-Side Stat Equivalence Table */}
          {mode === 'bag' && bagComparison ? (
            <section
              aria-labelledby="stat-comparison-heading"
              className="rpg-card overflow-hidden bg-[#FFFDF8]"
            >
              {/* Compact Comparison Header + 1-line Replacing Context */}
              <div className="border-b-[1.5px] border-[#D4C5AA] bg-[#FAF4E8] px-3 py-2">
                <h3
                  id="stat-comparison-heading"
                  className="text-xs font-extrabold tracking-wide text-[#1E2436]"
                >
                  Stat Comparison · {selectedHeroDef.name}
                </h3>
                <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-semibold text-ink-secondary">
                  {equippedPiece && equippedRarity ? (
                    <>
                      <span className="shrink-0 text-ink-muted">vs.</span>
                      <span
                        className={`truncate font-bold ${equippedRarity.textClass}`}
                      >
                        {equippedPiece.name}
                        {(equippedPiece.evolution ?? 0) > 0 &&
                        !equippedPiece.name.endsWith(
                          ` +${equippedPiece.evolution}`,
                        )
                          ? ` +${equippedPiece.evolution}`
                          : ''}
                      </span>
                      <span className="shrink-0 text-ink-muted tabular-nums">
                        · GS {formatNumber(equippedPiece.gearScore)}
                      </span>
                    </>
                  ) : (
                    <span className="truncate font-bold text-emerald-800">
                      Empty {SLOT_LABELS[item.slot]} Slot · Direct Upgrade
                    </span>
                  )}
                </p>
              </div>

              {/* Semantic Stat Equivalence Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <caption className="sr-only">
                    Current versus new {selectedHeroDef.name} stats when
                    equipping {item.name}
                  </caption>
                  <thead className="border-b-[1.5px] border-[#D4C5AA] bg-[#F4ECDC]/80">
                    <tr>
                      <th
                        scope="col"
                        className="py-1.5 pl-3 pr-1.5 text-left text-[10px] font-extrabold tracking-wider text-ink-secondary uppercase sm:pr-2.5"
                      >
                        Stat
                      </th>
                      <th
                        scope="col"
                        className="px-1.5 py-1.5 text-right text-[10px] font-extrabold tracking-wider text-ink-secondary uppercase sm:px-2.5"
                      >
                        Current
                      </th>
                      <th
                        scope="col"
                        className="px-1.5 py-1.5 text-right text-[10px] font-extrabold tracking-wider text-[#1E2436] uppercase sm:px-2.5"
                      >
                        New
                      </th>
                      <th
                        scope="col"
                        className="py-1.5 pl-1.5 pr-3 text-right text-[10px] font-extrabold tracking-wider text-ink-secondary uppercase sm:pl-2.5"
                      >
                        Diff
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE0CE]">
                    {bagComparison.statRows.map((row) => {
                      const rowBgClass =
                        row.trend === 'gain'
                          ? 'bg-emerald-50/75'
                          : row.trend === 'loss'
                            ? 'bg-rose-50/80'
                            : 'bg-[#FFFDF8]';
                      const labelClass = row.isPrimaryRow
                        ? 'font-extrabold text-[#1E2436]'
                        : row.trend === 'neutral'
                          ? 'font-semibold text-ink-secondary'
                          : 'font-bold text-[#1E2436]';
                      const currentValClass = row.isPrimaryRow
                        ? 'font-bold text-ink-secondary'
                        : row.trend === 'neutral'
                          ? 'font-medium text-ink-muted'
                          : 'font-semibold text-ink-secondary';
                      const nextValClass =
                        row.trend === 'gain'
                          ? 'font-extrabold text-emerald-800'
                          : row.trend === 'loss'
                            ? 'font-extrabold text-rose-700'
                            : row.isPrimaryRow
                              ? 'font-extrabold text-[#1E2436]'
                              : 'font-medium text-ink-muted';
                      const cellPy = row.isPrimaryRow ? 'py-2' : 'py-1.5';

                      const onEquippedItem =
                        !row.isPrimaryRow &&
                        equippedPiece !== null &&
                        equippedStatKeys.has(row.key);
                      const onCandidateItem =
                        !row.isPrimaryRow && candidateStatKeys.has(row.key);

                      return (
                        <tr
                          key={row.key}
                          className={`${rowBgClass} ${
                            row.isPrimaryRow
                              ? 'border-b-[1.5px] border-[#D4C5AA]'
                              : ''
                          }`}
                        >
                          <th
                            scope="row"
                            className={`whitespace-nowrap pl-3 pr-1.5 text-left text-xs sm:pr-2.5 ${cellPy} ${labelClass}`}
                          >
                            {row.label}
                          </th>
                          <td
                            className={`whitespace-nowrap px-1.5 text-right text-xs tabular-nums sm:px-2.5 ${cellPy} ${currentValClass}`}
                          >
                            <span
                              className="inline-flex items-center justify-end gap-1"
                              title={
                                onEquippedItem
                                  ? 'Present on equipped item being replaced'
                                  : undefined
                              }
                            >
                              {onEquippedItem && (
                                <Repeat2
                                  className="h-3 w-3 shrink-0 text-amber-700"
                                  aria-label="Present on equipped item"
                                />
                              )}
                              <span>{row.currentText}</span>
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap px-1.5 text-right text-xs tabular-nums sm:px-2.5 ${cellPy} ${nextValClass}`}
                          >
                            <span
                              className="inline-flex items-center justify-end gap-1"
                              title={
                                onCandidateItem
                                  ? onEquippedItem
                                    ? 'Present on both equipped and new item'
                                    : 'New stat added by this item'
                                  : undefined
                              }
                            >
                              {onCandidateItem &&
                                (onEquippedItem ? (
                                  <Repeat2
                                    className={`h-3 w-3 shrink-0 ${
                                      row.trend === 'gain'
                                        ? 'text-emerald-700'
                                        : row.trend === 'loss'
                                          ? 'text-rose-700'
                                          : 'text-amber-700'
                                    }`}
                                    aria-label="Replaces stat from equipped item"
                                  />
                                ) : (
                                  <PlusCircle
                                    className="h-3 w-3 shrink-0 text-emerald-700"
                                    aria-label="New stat on this item"
                                  />
                                ))}
                              <span>{row.nextText}</span>
                            </span>
                          </td>
                          <td
                            className={`whitespace-nowrap pl-1.5 pr-3 text-right tabular-nums sm:pl-2.5 ${cellPy}`}
                          >
                            {row.deltaText ? (
                              <span
                                className={`inline-flex items-center justify-end rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold leading-none tabular-nums ${
                                  row.trend === 'gain'
                                    ? 'border-emerald-700/35 bg-emerald-100 text-emerald-800'
                                    : 'border-rose-700/35 bg-rose-100 text-rose-800'
                                }`}
                              >
                                {row.deltaText}
                              </span>
                            ) : (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-xs font-bold text-ink-muted/75"
                                >
                                  —
                                </span>
                                <span className="sr-only">No change</span>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Set Bonus Impact Banners (gains & breaks) */}
              {bagComparison.setImpacts.length > 0 && (
                <div className="space-y-1.5 border-t-[1.5px] border-[#D4C5AA] bg-[#FAF4E8]/60 p-2.5">
                  {bagComparison.setImpacts.map((impact) => {
                    const toneStyle = SET_IMPACT_STYLES[impact.tone];
                    return (
                      <div
                        key={impact.setDef.id}
                        className={`rounded-xl border-[1.5px] px-2.5 py-2 text-xs ${toneStyle.container}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1.5 font-extrabold">
                            <SetCrestIcon
                              setId={impact.setDef.id}
                              size={17}
                            />
                            <span>{impact.setDef.name}</span>
                            <span className="tabular-nums opacity-85">
                              ({impact.beforeCount}/3 → {impact.afterCount}/3)
                            </span>
                          </span>
                          <span
                            className={`cel-badge rounded-md px-1.5 py-0.5 text-[10px] tracking-wide uppercase ${toneStyle.badge}`}
                          >
                            {impact.badgeText}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] font-semibold leading-snug">
                          {impact.summaryText}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            /* Equipped Mode: Set Progress Panel + Bag Full Warning */
            <>
              {setDef && (
                <div className="rpg-card space-y-1.5 bg-[#FFFBF0] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-extrabold text-amber-950">
                    <span className="inline-flex items-center gap-1.5">
                      <SetCrestIcon setId={setDef.id} size={18} />
                      {setDef.name}
                    </span>
                    <span className="tabular-nums">
                      {currentHeroStats.activeSets[setDef.id]}/3 Equipped
                    </span>
                  </div>
                  <p
                    className={
                      currentHeroStats.activeSets[setDef.id] >= 2
                        ? 'font-bold text-emerald-800'
                        : 'font-medium text-ink-secondary'
                    }
                  >
                    <strong>(2/3):</strong> {setDef.bonus2Description}
                  </p>
                  <p
                    className={
                      currentHeroStats.activeSets[setDef.id] >= 3
                        ? 'font-bold text-amber-900'
                        : 'font-medium text-ink-secondary'
                    }
                  >
                    <strong>(3/3):</strong> {setDef.bonus3Description}
                  </p>
                </div>
              )}

              {isBagFull && (
                <div className="flex items-center gap-2 rounded-xl border-2 border-red-700 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <span>
                    Your bag is full ({unequippedCount}/{bagCapacity}). Salvage
                    an item before unequipping.
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* 6. Streamlined Action Footer */}
        <div className="border-t-2 border-[#1E2436] bg-castle-surface p-3">
          {mode === 'bag' && bagComparison ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={!canSelectedHeroEquip}
                onClick={() => {
                  if (!canSelectedHeroEquip) return;
                  SoundFX.playClick();
                  onSelectHero(selectedHeroId);
                  onEquipItem(selectedHeroId, item.id);
                  onClose();
                }}
                className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold focus-visible:outline-2 focus-visible:outline-[#1E2436] ${
                  !canSelectedHeroEquip
                    ? 'rpg-btn-stone cursor-not-allowed text-ink-muted opacity-75'
                    : isDowngrade
                      ? 'rpg-btn-stone !border-amber-600 shadow-[0_4px_0_#D97706]'
                      : 'rpg-btn-gold'
                }`}
              >
                {!canSelectedHeroEquip && ownerHero ? (
                  <>
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{ownerHero.name} Only</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Equip on {selectedHeroDef.name}</span>
                    <span
                      style={{ textShadow: 'none' }}
                      className={`rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums leading-none ${
                        bagComparison.gsDelta > 0
                          ? 'border-[#1E2436]/60 bg-[#065F46] text-[#ECFDF5]'
                          : bagComparison.gsDelta < 0
                            ? 'border-red-800/60 bg-red-100 text-red-800'
                            : 'border-[#1E2436]/40 bg-[#FFFDF8]/30 text-[#1E2436]'
                      }`}
                    >
                      {bagComparison.gsDelta > 0
                        ? `▲ +${formatNumber(bagComparison.gsDelta)} GS`
                        : bagComparison.gsDelta < 0
                          ? `▼ -${formatNumber(Math.abs(bagComparison.gsDelta))} GS`
                          : '= 0 GS'}
                    </span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-[minmax(96px,auto)_1fr] gap-2">
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    onToggleLockItem(item.id);
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    item.locked ? 'rpg-btn-gold' : 'rpg-btn-stone'
                  }`}
                >
                  {item.locked ? (
                    <>
                      <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Lock</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={Boolean(item.locked)}
                  onClick={() => {
                    SoundFX.playClaimLoot();
                    onSalvageItem(item.id);
                    onClose();
                  }}
                  className={`inline-flex min-h-[44px] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    item.locked
                      ? 'rpg-btn-stone cursor-not-allowed text-ink-muted'
                      : 'rpg-btn-crimson'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.locked ? 'Locked' : 'Salvage'}</span>
                  </span>

                  {!item.locked && bagComparison.salvageEntries.length > 0 && (
                    <span className="inline-flex flex-wrap items-center justify-center gap-1">
                      {bagComparison.salvageEntries.map(({ meta, amount }) => (
                        <span
                          key={meta.key}
                          title={`${meta.label}: +${formatNumber(amount)}`}
                          style={{ textShadow: 'none' }}
                          className="inline-flex items-center gap-0.5 rounded bg-[#7F1D1D]/55 px-1 py-0.5 text-[10px] font-extrabold text-[#FFFDF8] tabular-nums leading-none"
                        >
                          <MaterialArtIcon materialKey={meta.key} size={14} />
                          <span>+{formatNumber(amount)}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBagFull}
                onClick={() => {
                  SoundFX.playClick();
                  onUnequipSlot(selectedHeroId, item.slot);
                  onClose();
                }}
                className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  isBagFull
                    ? 'rpg-btn-stone cursor-not-allowed text-ink-muted'
                    : 'rpg-btn-gold'
                }`}
              >
                Unequip to Bag
              </button>

              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  onToggleLockItem(item.id);
                }}
                className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  item.locked ? 'rpg-btn-gold' : 'rpg-btn-stone'
                }`}
              >
                {item.locked ? (
                  <>
                    <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Unlock</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Lock</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
