import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Backpack,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  GEAR_SETS_BY_ID,
  HEROES_BY_ID,
  HERO_LIST,
  RARITY_ORDER,
  SET_IDS,
  getEffectiveFloor,
} from '../../data';
import {
  addMaterials,
  compareItemToHeroSlot,
  computeHeroStats,
  createEmptyMaterials,
  formatNumber,
  getBagCapacity,
  getEquippedItemIds,
  getHeroIdForArchetype,
  getUnequippedItemCount,
  salvageItem,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import type {
  AutoSalvageConfig,
  GearItem,
  GearSlot,
  HeroId,
  ItemArchetype,
  MaterialsMap,
  Rarity,
  SaveDataV1,
} from '../../types/game';
import {
  GearArtwork,
  GearCard,
  HeroPortrait,
  MaterialChips,
  RARITY_STYLES,
  SLOT_LABELS,
  SetCrestIcon,
  SlotIcon,
  formatItemLevelBadge,
} from '../shared';
import { ARCHETYPE_STYLES } from '../shared/GearCard';
import { GearCompareModal } from './GearCompareModal';

export interface InventoryTabProps {
  save: SaveDataV1;
  selectedHeroId: HeroId;
  onSelectHero: (id: HeroId) => void;
  onEquipItem: (heroId: HeroId, itemId: string) => void;
  onUnequipSlot: (heroId: HeroId, slot: GearSlot) => void;
  onSalvageItem: (itemId: string) => void;
  onBulkSalvageRarity: (rarity: Rarity) => void;
  onBulkSalvageItems?: (itemIds: string[]) => void;
  onToggleLockItem: (itemId: string) => void;
  onUpdateAutoSalvage: (cfg: AutoSalvageConfig) => void;
}

type SlotFilter = 'all' | GearSlot;
type RarityFilter = 'all' | Rarity;
type ArchetypeFilter = 'all' | ItemArchetype;
type SortKey = 'gearScore' | 'iLvl' | 'rarity';

const ARCHETYPE_FILTER_OPTIONS: ReadonlyArray<{
  archetype: ItemArchetype;
  label: string;
}> = [
  { archetype: 'tank', label: 'Tank' },
  { archetype: 'healer', label: 'Healer' },
  { archetype: 'melee', label: 'Melee' },
  { archetype: 'ranged', label: 'Ranged' },
  { archetype: 'caster', label: 'Mage' },
];

const RARITY_RANK: Record<Rarity, number> = {
  blue: 1,
  epic: 2,
  legendary: 3,
  mystic: 4,
};

const RARITY_GEM_HEX: Record<Rarity, string> = {
  blue: '#2563EB',
  epic: '#7E22CE',
  legendary: '#D97706',
  mystic: '#DB2777',
};

const AUTO_SALVAGE_RARITIES: readonly {
  rarity: Rarity;
  minBlacksmith: number;
}[] = [
  { rarity: 'blue', minBlacksmith: 2 },
  { rarity: 'epic', minBlacksmith: 6 },
  { rarity: 'legendary', minBlacksmith: 6 },
];

export function InventoryTab({
  save,
  selectedHeroId,
  onSelectHero,
  onEquipItem,
  onUnequipSlot,
  onSalvageItem,
  onBulkSalvageItems,
  onToggleLockItem,
  onUpdateAutoSalvage,
}: InventoryTabProps) {
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [rarityFilter, setRarityFilter] = useState<RarityFilter>('all');
  const [archetypeFilter, setArchetypeFilter] =
    useState<ArchetypeFilter>('all');
  const [setsOnly, setSetsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('gearScore');

  const [autoSalvageOpen, setAutoSalvageOpen] = useState(false);
  const [salvageModalOpen, setSalvageModalOpen] = useState(false);
  const [salvageSelectedIds, setSalvageSelectedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [salvageToast, setSalvageToast] = useState<{
    count: number;
    materials: MaterialsMap;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [inspected, setInspected] = useState<
    { kind: 'bag'; itemId: string } | { kind: 'equipped'; slot: GearSlot } | null
  >(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Close salvage modal on Escape (GearCompareModal handles its own Escape)
  useEffect(() => {
    if (!salvageModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSalvageModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [salvageModalOpen]);

  const inventoryById = useMemo(
    () => new Map(save.inventory.map((i) => [i.id, i])),
    [save.inventory],
  );

  const equippedIds = useMemo(() => getEquippedItemIds(save), [save]);
  const unequippedCount = useMemo(() => getUnequippedItemCount(save), [save]);
  const bagCapacity = getBagCapacity(save.castle.vaultLevel);
  const bagPct = Math.min(
    100,
    Math.round((unequippedCount / Math.max(1, bagCapacity)) * 100),
  );
  const isBagFull = unequippedCount >= bagCapacity;

  const selectedHeroDef = HEROES_BY_ID[selectedHeroId];
  const selectedHeroSave = save.heroes[selectedHeroId];
  const selectedHeroStats = useMemo(
    () => computeHeroStats(selectedHeroId, save),
    [selectedHeroId, save],
  );

  const activeHeroSet = useMemo(
    () => new Set(save.party.activeHeroIds),
    [save.party.activeHeroIds],
  );

  const unequippedItems = useMemo(
    () => save.inventory.filter((item) => !equippedIds.has(item.id)),
    [save.inventory, equippedIds],
  );

  // All unlocked unequipped bag items sorted Blue -> Epic -> Legendary -> Mystic (lowest GS first within tier)
  const salvageableItems = useMemo(() => {
    return unequippedItems
      .filter((item) => !item.locked)
      .sort((a, b) => {
        const rDiff = RARITY_RANK[a.rarity] - RARITY_RANK[b.rarity];
        if (rDiff !== 0) return rDiff;
        if (a.gearScore !== b.gearScore) return a.gearScore - b.gearScore;
        return a.iLvl - b.iLvl;
      });
  }, [unequippedItems]);

  const salvageableByRarity = useMemo(() => {
    const grouped: Record<Rarity, GearItem[]> = {
      blue: [],
      epic: [],
      legendary: [],
      mystic: [],
    };
    for (const item of salvageableItems) {
      grouped[item.rarity].push(item);
    }
    return grouped;
  }, [salvageableItems]);

  // Prune any stale IDs no longer in salvageableItems
  const effectiveSelectedSalvageItems = useMemo(() => {
    return salvageableItems.filter((item) => salvageSelectedIds.has(item.id));
  }, [salvageableItems, salvageSelectedIds]);

  const salvageSelectionSummary = useMemo(() => {
    let yieldMats: MaterialsMap = createEmptyMaterials();
    let highValueCount = 0;
    for (const item of effectiveSelectedSalvageItems) {
      yieldMats = addMaterials(
        yieldMats,
        salvageItem(item, save.castle.blacksmithLevel),
      );
      if (
        item.setId ||
        item.rarity === 'legendary' ||
        item.rarity === 'mystic'
      ) {
        highValueCount += 1;
      }
    }
    return {
      count: effectiveSelectedSalvageItems.length,
      yieldMats,
      highValueCount,
    };
  }, [effectiveSelectedSalvageItems, save.castle.blacksmithLevel]);

  const handleOpenSalvageModal = () => {
    SoundFX.playClick();
    // Auto-select Blue items if any exist; otherwise open ready for 1-tap tier toggles
    const defaultBlueIds = salvageableByRarity.blue.map((i) => i.id);
    setSalvageSelectedIds(new Set(defaultBlueIds));
    setSalvageModalOpen(true);
  };

  const handleToggleSalvageRarity = (rarity: Rarity) => {
    SoundFX.playClick();
    const tierItems = salvageableByRarity[rarity];
    if (tierItems.length === 0) return;

    setSalvageSelectedIds((prev) => {
      const next = new Set(prev);
      const allTierSelected = tierItems.every((it) => next.has(it.id));
      if (allTierSelected) {
        for (const it of tierItems) next.delete(it.id);
      } else {
        for (const it of tierItems) next.add(it.id);
      }
      return next;
    });
  };

  const handleToggleSalvageSingleItem = (itemId: string) => {
    SoundFX.playClick();
    setSalvageSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const handleSelectAllSalvageable = () => {
    SoundFX.playClick();
    setSalvageSelectedIds(new Set(salvageableItems.map((i) => i.id)));
  };

  const handleClearSalvageSelection = () => {
    SoundFX.playClick();
    setSalvageSelectedIds(new Set());
  };

  const handleConfirmBulkSalvage = () => {
    const ids = effectiveSelectedSalvageItems.map((i) => i.id);
    if (ids.length === 0) return;
    const summarySnapshot = {
      count: ids.length,
      materials: salvageSelectionSummary.yieldMats,
    };

    SoundFX.playClaimLoot();
    if (onBulkSalvageItems) {
      onBulkSalvageItems(ids);
    } else {
      for (const id of ids) {
        onSalvageItem(id);
      }
    }

    setSalvageSelectedIds(new Set());
    setSalvageModalOpen(false);
    setSalvageToast(summarySnapshot);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setSalvageToast(null);
      toastTimerRef.current = null;
    }, 3200);
  };

  // Filtered and sorted bag items
  const visibleItems = useMemo(() => {
    const filtered = unequippedItems.filter((item) => {
      if (slotFilter !== 'all' && item.slot !== slotFilter) return false;
      if (rarityFilter !== 'all' && item.rarity !== rarityFilter) return false;
      if (archetypeFilter !== 'all' && item.archetype !== archetypeFilter) {
        return false;
      }
      if (setsOnly && !item.setId) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'gearScore') {
        if (b.gearScore !== a.gearScore) return b.gearScore - a.gearScore;
        return b.iLvl - a.iLvl;
      }
      if (sortBy === 'iLvl') {
        const effDiff =
          getEffectiveFloor(b.iLvl, b.evolution ?? 0) -
          getEffectiveFloor(a.iLvl, a.evolution ?? 0);
        if (effDiff !== 0) return effDiff;
        return b.gearScore - a.gearScore;
      }
      const rDiff = RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity];
      if (rDiff !== 0) return rDiff;
      return b.gearScore - a.gearScore;
    });
  }, [
    unequippedItems,
    slotFilter,
    rarityFilter,
    archetypeFilter,
    setsOnly,
    sortBy,
  ]);

  // Resolve inspected item (handles disappearing item after salvage/equip)
  const inspectedItem: GearItem | null = useMemo(() => {
    if (!inspected) return null;
    if (inspected.kind === 'bag') {
      const found = inventoryById.get(inspected.itemId) ?? null;
      if (!found || equippedIds.has(found.id)) return null;
      return found;
    }
    const eq = selectedHeroSave.equipment;
    const eqId =
      inspected.slot === 'weapon'
        ? eq.weaponId
        : inspected.slot === 'armor'
          ? eq.armorId
          : eq.trinketId;
    return eqId ? (inventoryById.get(eqId) ?? null) : null;
  }, [inspected, inventoryById, equippedIds, selectedHeroSave]);

  const activeHeroSetsList = useMemo(() => {
    return SET_IDS.map((setId) => ({
      setDef: GEAR_SETS_BY_ID[setId],
      count: selectedHeroStats.activeSets[setId] ?? 0,
    })).filter((entry) => entry.count > 0);
  }, [selectedHeroStats]);

  const blacksmithLevel = save.castle.blacksmithLevel;
  const autoSalvageUnlocked = blacksmithLevel >= 2;
  const autoSalvageCfg = save.castle.autoSalvage;

  const handleToggleAutoSalvageRarity = (rarity: Rarity) => {
    SoundFX.playClick();
    const exists = autoSalvageCfg.rarities.includes(rarity);
    const nextRarities = exists
      ? autoSalvageCfg.rarities.filter((r) => r !== rarity)
      : [...autoSalvageCfg.rarities, rarity];
    onUpdateAutoSalvage({
      ...autoSalvageCfg,
      rarities: nextRarities,
    });
  };

  return (
    <section
      aria-label="Gear Inventory"
      className="mx-auto flex w-full max-w-2xl flex-col gap-3 pb-4"
    >
      {/* Header & Bag Capacity — Single Row with Salvage + Auto-Salvage Buttons */}
      <div className="rpg-card p-3 sm:p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E2436] bg-[#FBBF24] text-[#1E2436] shadow-[0_3px_0_#92400E]">
              <Backpack className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-extrabold tracking-wide text-[#1E2436] sm:text-base">
                Gear Bag
              </h1>
              <p className="text-[11px] font-semibold text-ink-secondary tabular-nums sm:text-xs">
                Bag:{' '}
                <span
                  className={`font-extrabold ${
                    isBagFull
                      ? 'text-red-700'
                      : bagPct >= 80
                        ? 'text-amber-800'
                        : 'text-[#1E2436]'
                  }`}
                >
                  {unequippedCount} / {bagCapacity}
                </span>
              </p>
            </div>
          </div>

          {/* Right Header Controls: [ Salvage ] [ Auto: OFF/ON ] */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenSalvageModal}
              aria-label={`Salvage gear (${salvageableItems.length} unlocked items)`}
              className="rpg-btn-crimson inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-[11px] font-extrabold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-accent-gold sm:px-2.5 sm:text-xs"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Salvage</span>
              {salvageableItems.length > 0 && (
                <span className="rounded-md bg-[#7F1D1D]/60 px-1 py-0.5 text-[10px] font-extrabold text-white tabular-nums leading-none">
                  {salvageableItems.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setAutoSalvageOpen((v) => !v);
              }}
              aria-expanded={autoSalvageOpen}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-[11px] font-extrabold whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-accent-gold sm:px-2.5 sm:text-xs ${
                !autoSalvageUnlocked
                  ? 'rpg-btn-stone text-ink-secondary'
                  : autoSalvageCfg.enabled
                    ? 'rpg-btn-emerald'
                    : 'rpg-btn-stone text-[#1E2436]'
              }`}
            >
              <Sparkles
                className={`h-3.5 w-3.5 shrink-0 ${
                  autoSalvageUnlocked && autoSalvageCfg.enabled
                    ? 'text-white'
                    : 'text-amber-700'
                }`}
                aria-hidden="true"
              />
              <span>
                {!autoSalvageUnlocked
                  ? 'Auto'
                  : autoSalvageCfg.enabled
                    ? 'Auto: ON'
                    : 'Auto: OFF'}
              </span>
              {autoSalvageOpen ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>

        {/* Flat Cel-Shaded Bag Capacity Track */}
        <div
          className="cel-bar mt-2.5 h-3 w-full rounded-full"
          role="progressbar"
          aria-valuenow={unequippedCount}
          aria-valuemin={0}
          aria-valuemax={bagCapacity}
          aria-label="Bag capacity"
        >
          <div
            className={`h-full rounded-full transition-all ${
              isBagFull
                ? 'bg-red-600'
                : bagPct >= 80
                  ? 'bg-amber-500'
                  : 'bg-[#D97706]'
            }`}
            style={{ width: `${bagPct}%` }}
          />
        </div>

        {/* Salvage Confirmation Feedback Banner */}
        {salvageToast && (
          <div
            role="status"
            className="anim-pop-in mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#1E2436] bg-emerald-100 px-3 py-2 text-xs font-extrabold text-emerald-950 shadow-[0_2px_0_#065F46]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check
                className="h-4 w-4 shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              Salvaged {salvageToast.count}{' '}
              {salvageToast.count === 1 ? 'item' : 'items'}!
            </span>
            <MaterialChips
              materials={salvageToast.materials}
              prefix="+"
              compact
            />
          </div>
        )}

        {/* Collapsible Auto-Salvage Panel */}
        {autoSalvageOpen && (
          <div className="rpg-panel anim-pop-in mt-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-extrabold tracking-wide text-[#1E2436] uppercase">
                  Auto-Salvage Rules
                </h2>
                <p className="text-[11px] font-semibold text-ink-secondary">
                  Mystic drops, locked gear, and Set pieces are never
                  auto-salvaged.
                </p>
              </div>
              {autoSalvageUnlocked && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSalvageCfg.enabled}
                  onClick={() => {
                    SoundFX.playClick();
                    onUpdateAutoSalvage({
                      ...autoSalvageCfg,
                      enabled: !autoSalvageCfg.enabled,
                    });
                  }}
                  className={`inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    autoSalvageCfg.enabled
                      ? 'rpg-btn-emerald'
                      : 'rpg-btn-stone text-ink-secondary'
                  }`}
                >
                  {autoSalvageCfg.enabled ? 'ENABLED' : 'OFF'}
                </button>
              )}
            </div>

            {!autoSalvageUnlocked ? (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border-[1.5px] border-[#1E2436] bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950 shadow-[0_2px_0_rgba(180,83,9,0.25)]">
                <Lock
                  className="h-4 w-4 shrink-0 text-amber-800"
                  aria-hidden="true"
                />
                <span>
                  Locked — Upgrade <strong>Blacksmith to Lv. 2</strong> in the
                  Castle tab to unlock Auto-Salvage.
                </span>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {AUTO_SALVAGE_RARITIES.map(({ rarity, minBlacksmith }) => {
                    const unlocked = blacksmithLevel >= minBlacksmith;
                    const checked = autoSalvageCfg.rarities.includes(rarity);
                    const style = RARITY_STYLES[rarity];

                    return (
                      <button
                        key={rarity}
                        type="button"
                        disabled={!unlocked}
                        aria-pressed={checked}
                        onClick={() => handleToggleAutoSalvageRarity(rarity)}
                        className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                          !unlocked
                            ? 'cursor-not-allowed border-castle-border-strong bg-castle-bg/80 text-ink-muted'
                            : checked
                              ? `border-[#1E2436] ${style.badgeClass} shadow-[0_3px_0_rgba(30,36,54,0.22)]`
                              : 'border-[#262C40]/60 bg-castle-surface text-[#1E2436] shadow-[0_2px_0_#CBBDA4] hover:bg-castle-elevated'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {unlocked ? (
                            <span
                              className={`flex h-3.5 w-3.5 items-center justify-center rounded border-[1.5px] ${
                                checked
                                  ? 'border-current bg-current/15'
                                  : 'border-[#1E2436] bg-white'
                              }`}
                            >
                              {checked && (
                                <Check
                                  className="h-2.5 w-2.5"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                          ) : (
                            <Lock className="h-3 w-3" aria-hidden="true" />
                          )}
                          {style.label}
                        </span>
                        {!unlocked && (
                          <span className="mt-0.5 text-[10px] font-bold text-ink-muted">
                            Smith Lv.{minBlacksmith}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Keep Upgrades Safety Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSalvageCfg.keepUpgrades}
                  onClick={() => {
                    SoundFX.playClick();
                    onUpdateAutoSalvage({
                      ...autoSalvageCfg,
                      keepUpgrades: !autoSalvageCfg.keepUpgrades,
                    });
                  }}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    autoSalvageCfg.keepUpgrades
                      ? 'border-[#1E2436] bg-amber-100 text-amber-950 shadow-[0_3px_0_#D97706]'
                      : 'border-[#262C40]/60 bg-castle-surface text-[#1E2436] shadow-[0_2px_0_#CBBDA4]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ShieldCheck
                      className={`h-4 w-4 shrink-0 ${
                        autoSalvageCfg.keepUpgrades
                          ? 'text-amber-800'
                          : 'text-ink-muted'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold">
                        Keep Upgrades Safety Lock
                      </div>
                      <div className="text-[11px] font-semibold text-ink-secondary">
                        Keep drops with higher GS than your active party&apos;s
                        lowest slot piece
                      </div>
                    </div>
                  </div>
                  <span
                    className={`cel-badge shrink-0 rounded-md px-2 py-0.5 text-[10px] uppercase ${
                      autoSalvageCfg.keepUpgrades
                        ? 'bg-amber-300 text-[#1E2436]'
                        : 'bg-castle-elevated text-ink-secondary'
                    }`}
                  >
                    {autoSalvageCfg.keepUpgrades ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hero Quick-Selector Strip (All 5 Heroes with Real HeroPortraits) */}
      <div className="rpg-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold tracking-wide text-ink-secondary uppercase">
            Hero Equipment
          </span>
          <span className="text-xs font-extrabold text-[#1E2436] tabular-nums">
            {selectedHeroDef.name} ·{' '}
            <span className="text-accent-gold-dark">
              {formatNumber(selectedHeroStats.gearScore)} GS
            </span>
          </span>
        </div>

        <div
          className="grid grid-cols-5 gap-1.5"
          role="tablist"
          aria-label="Select hero to inspect equipped gear"
        >
          {HERO_LIST.map((hero) => {
            const isSelected = hero.id === selectedHeroId;
            const inParty = activeHeroSet.has(hero.id);
            const eq = save.heroes[hero.id].equipment;
            const slotItems = [
              eq.weaponId ? inventoryById.get(eq.weaponId) : null,
              eq.armorId ? inventoryById.get(eq.armorId) : null,
              eq.trinketId ? inventoryById.get(eq.trinketId) : null,
            ];
            const setCounts: Partial<Record<string, number>> = {};
            let maxSetCount = 0;
            for (const it of slotItems) {
              if (it?.setId) {
                const next = (setCounts[it.setId] ?? 0) + 1;
                setCounts[it.setId] = next;
                if (next > maxSetCount) maxSetCount = next;
              }
            }

            return (
              <button
                key={hero.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  SoundFX.playClick();
                  onSelectHero(hero.id);
                }}
                className={`relative flex min-h-[78px] flex-col items-center justify-center rounded-xl border-2 px-1 py-1.5 transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  isSelected
                    ? 'border-[#1E2436] bg-[#FEF3C7] shadow-[0_3px_0_#92400E]'
                    : 'border-[#D4C5AA] bg-[#F4ECDC] shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-castle-surface'
                }`}
              >
                {maxSetCount >= 2 && (
                  <span
                    className={`cel-badge absolute top-0.5 left-0.5 z-10 rounded px-1 text-[9px] tabular-nums leading-tight ${
                      maxSetCount >= 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-emerald-700 text-white'
                    }`}
                    title={`${maxSetCount}/3 Gear Set active`}
                  >
                    {maxSetCount}/3
                  </span>
                )}
                {inParty && (
                  <span
                    className="absolute top-1 right-1 z-10 h-2.5 w-2.5 rounded-full border-[1.5px] border-[#1E2436] bg-emerald-500"
                    title="Active Party"
                  />
                )}
                <HeroPortrait
                  heroId={hero.id}
                  skinId={save.heroes[hero.id]?.activeSkin ?? 'classic'}
                  size="sm"
                  shape="circle"
                  active={isSelected}
                  dimmed={!inParty && !isSelected}
                />
                <span className="mt-1 w-full truncate text-center text-[11px] font-extrabold text-[#1E2436]">
                  {hero.name}
                </span>
                {/* 3 equipped slot rarity dots */}
                <span
                  className="mt-0.5 flex items-center gap-1"
                  aria-label="Equipped gear slots"
                >
                  {slotItems.map((it, idx) => (
                    <span
                      key={idx}
                      className={`h-1.5 w-2.5 rounded-sm border border-[#1E2436]/75 ${
                        it
                          ? RARITY_STYLES[it.rarity].dotClass
                          : 'bg-castle-surface'
                      }`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Hero 3 Equipped Slots Preview with Visual GearArtwork Mini-Tiles */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {(['weapon', 'armor', 'trinket'] as const).map((slot) => {
            const eqId =
              slot === 'weapon'
                ? selectedHeroSave.equipment.weaponId
                : slot === 'armor'
                  ? selectedHeroSave.equipment.armorId
                  : selectedHeroSave.equipment.trinketId;
            const item = eqId ? (inventoryById.get(eqId) ?? null) : null;
            const style = item ? RARITY_STYLES[item.rarity] : null;

            return (
              <button
                key={slot}
                type="button"
                disabled={!item}
                onClick={() => {
                  if (!item) return;
                  SoundFX.playClick();
                  setInspected({ kind: 'equipped', slot });
                }}
                aria-label={
                  item
                    ? `Inspect equipped ${SLOT_LABELS[slot]}: ${item.name}, iLvl ${formatItemLevelBadge(item.iLvl, item.evolution)}`
                    : `Empty ${SLOT_LABELS[slot]} slot`
                }
                className={`flex min-h-[68px] items-center gap-2 rounded-xl border-2 p-1.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  item && style
                    ? `${style.cardTintClass} ${style.borderClass} shadow-[0_3px_0_rgba(30,36,54,0.2)] hover:brightness-[0.98] active:translate-y-[2px]`
                    : 'cursor-default border-dashed border-[#C5B597] bg-[#F4ECDC]/75 text-ink-muted'
                }`}
              >
                {item ? (
                  <GearArtwork
                    slot={slot}
                    rarity={item.rarity}
                    archetype={item.archetype}
                    setId={item.setId}
                    iLvl={item.iLvl}
                    evolution={item.evolution}
                    size="sm"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#C5B597] bg-castle-surface/85 text-ink-muted">
                    <SlotIcon slot={slot} className="h-4 w-4" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="text-[9px] font-extrabold tracking-wide text-ink-secondary uppercase">
                    {SLOT_LABELS[slot]}
                  </div>
                  {item && style ? (
                    <>
                      <div
                        className={`truncate text-[11px] font-extrabold leading-tight ${style.textClass}`}
                      >
                        {item.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] font-extrabold text-[#1E2436] tabular-nums">
                        <span>{formatNumber(item.gearScore)} GS</span>
                        {(item.evolution ?? 0) > 0 && (
                          <span
                            title={`Evolved Gear +${item.evolution}`}
                            className="rounded border border-[#1E2436] bg-[#F3E8FF] px-1 py-[1px] text-[9px] font-extrabold text-[#6B21A8] leading-none"
                          >
                            +{item.evolution}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="mt-0.5 text-[11px] font-semibold italic text-ink-muted">
                      Empty
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Hero Active Set Badges */}
        {activeHeroSetsList.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeHeroSetsList.map(({ setDef, count }) => (
              <span
                key={setDef.id}
                className={`cel-badge gap-1 rounded-lg px-2 py-0.5 text-[11px] tabular-nums ${
                  count >= 3
                    ? 'bg-amber-200 text-amber-950'
                    : count === 2
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-castle-elevated text-ink-secondary'
                }`}
              >
                <SetCrestIcon setId={setDef.id} size={15} />
                {setDef.name} ({count}/3)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Compact Single-Line Icon-Only Filter Bar & Sort */}
      <div className="rpg-card space-y-2 p-2.5">
        {/* Single horizontal non-wrapping icon-only filter row (8 square icon toggles) */}
        <div
          role="group"
          aria-label="Filter gear by slot, rarity, and sets"
          className="flex flex-nowrap items-center justify-between gap-1"
        >
          {/* Group 1: Slot Toggles (Weapon / Armor / Trinket) */}
          {(['weapon', 'armor', 'trinket'] as const).map((slot) => {
            const active = slotFilter === slot;
            return (
              <button
                key={slot}
                type="button"
                aria-label={`Filter by ${SLOT_LABELS[slot]}`}
                title={SLOT_LABELS[slot]}
                aria-pressed={active}
                onClick={() => {
                  SoundFX.playClick();
                  setSlotFilter((prev) => (prev === slot ? 'all' : slot));
                }}
                className={`inline-flex h-9 min-w-[34px] max-w-[44px] flex-1 items-center justify-center rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  active
                    ? 'border-2 border-[#1E2436] bg-[#FDE68A] text-[#1E2436] shadow-[0_2px_0_#92400E]'
                    : 'border-[1.5px] border-[#C5B597] bg-[#F4ECDC] text-[#535C73] hover:border-[#262C40] hover:bg-castle-surface hover:text-[#1E2436]'
                }`}
              >
                <SlotIcon slot={slot} className="h-4 w-4 shrink-0" />
              </button>
            );
          })}

          <span
            className="mx-0.5 h-6 w-px shrink-0 bg-[#D3C5AC]"
            aria-hidden="true"
          />

          {/* Group 2: Rarity Toggles (Blue / Epic / Legendary / Mystic) */}
          {RARITY_ORDER.map((rarity) => {
            const active = rarityFilter === rarity;
            const style = RARITY_STYLES[rarity];
            return (
              <button
                key={rarity}
                type="button"
                aria-label={`Filter by ${style.label} rarity`}
                title={style.label}
                aria-pressed={active}
                onClick={() => {
                  SoundFX.playClick();
                  setRarityFilter((prev) => (prev === rarity ? 'all' : rarity));
                }}
                className={`inline-flex h-9 min-w-[34px] max-w-[44px] flex-1 items-center justify-center rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  active
                    ? `border-2 border-[#1E2436] ${style.badgeClass} shadow-[0_2px_0_#1E2436]`
                    : 'border-[1.5px] border-[#C5B597] bg-[#F4ECDC] hover:border-[#262C40] hover:bg-castle-surface'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rotate-45 rounded-[3px] border-[1.5px] border-[#1E2436]"
                  style={{ backgroundColor: RARITY_GEM_HEX[rarity] }}
                  aria-hidden="true"
                />
              </button>
            );
          })}

          <span
            className="mx-0.5 h-6 w-px shrink-0 bg-[#D3C5AC]"
            aria-hidden="true"
          />

          {/* Group 3: Sets Only Toggle (Crown icon) */}
          <button
            type="button"
            aria-label="Filter Sets Only"
            title="Sets Only"
            aria-pressed={setsOnly}
            onClick={() => {
              SoundFX.playClick();
              setSetsOnly((v) => !v);
            }}
            className={`inline-flex h-9 min-w-[34px] max-w-[44px] flex-1 items-center justify-center rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
              setsOnly
                ? 'border-2 border-[#1E2436] bg-[#FDE68A] text-[#92400E] shadow-[0_2px_0_#92400E]'
                : 'border-[1.5px] border-[#C5B597] bg-[#F4ECDC] text-[#535C73] hover:border-[#262C40] hover:bg-castle-surface hover:text-[#1E2436]'
            }`}
          >
            <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {/* Single-line 5-Class Filter Strip */}
        <div
          role="group"
          aria-label="Filter gear by class"
          className="flex flex-nowrap items-center gap-1 border-t-[1.5px] border-[#D4C5AA] pt-1.5"
        >
          {ARCHETYPE_FILTER_OPTIONS.map(({ archetype, label }) => {
            const active = archetypeFilter === archetype;
            const style = ARCHETYPE_STYLES[archetype];
            return (
              <button
                key={archetype}
                type="button"
                aria-pressed={active}
                title={style.title}
                onClick={() => {
                  SoundFX.playClick();
                  setArchetypeFilter((prev) =>
                    prev === archetype ? 'all' : archetype,
                  );
                }}
                className={`inline-flex h-8 min-w-0 flex-1 items-center justify-center rounded-lg px-1 text-[10px] font-extrabold whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  active
                    ? `border-2 border-[#1E2436] ${style.badgeClass} shadow-[0_2px_0_#1E2436]`
                    : 'border-[1.5px] border-[#C5B597] bg-[#F4ECDC] text-[#535C73] hover:border-[#262C40] hover:bg-castle-surface hover:text-[#1E2436]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Compact Result Count & Sort Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-[1.5px] border-[#D4C5AA] pt-1.5">
          <span className="text-[11px] font-semibold text-ink-secondary tabular-nums">
            Showing{' '}
            <strong className="text-[#1E2436]">{visibleItems.length}</strong>{' '}
            of {unequippedItems.length}
          </span>

          <div className="flex items-center gap-1">
            <ArrowDownUp
              className="h-3 w-3 text-ink-secondary"
              aria-hidden="true"
            />
            {(
              [
                { id: 'gearScore', label: 'GS' },
                { id: 'iLvl', label: 'iLvl' },
                { id: 'rarity', label: 'Rarity' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={sortBy === opt.id}
                onClick={() => {
                  SoundFX.playClick();
                  setSortBy(opt.id);
                }}
                className={`h-8 rounded-lg border-[1.5px] px-2 text-[11px] font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  sortBy === opt.id
                    ? 'border-[#1E2436] bg-[#FDE68A] text-[#1E2436] shadow-[0_2px_0_#92400E]'
                    : 'border-[#C5B597] bg-[#F4ECDC] text-ink-secondary hover:border-[#262C40] hover:text-[#1E2436]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bag Items List */}
      {visibleItems.length === 0 ? (
        <div className="rpg-card border-dashed px-4 py-10 text-center">
          <Backpack
            className="mx-auto h-9 w-9 text-ink-muted"
            aria-hidden="true"
          />
          <p className="font-display mt-2 text-sm font-extrabold text-[#1E2436]">
            {unequippedItems.length === 0
              ? 'Your bag is empty'
              : 'No items match your active filters'}
          </p>
          <p className="mt-1 text-xs font-semibold text-ink-secondary">
            {unequippedItems.length === 0
              ? 'Clear dungeon floors, collect Idle loot, or forge gear to fill your arsenal.'
              : 'Try clearing a slot, rarity, class, or Sets Only filter.'}
          </p>
          {(slotFilter !== 'all' ||
            rarityFilter !== 'all' ||
            archetypeFilter !== 'all' ||
            setsOnly) && (
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setSlotFilter('all');
                setRarityFilter('all');
                setArchetypeFilter('all');
                setSetsOnly(false);
              }}
              className="rpg-btn-gold mt-3 inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-xs"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 items-stretch">
          {visibleItems.map((item) => {
            const compareHeroId = item.archetype
              ? getHeroIdForArchetype(item.archetype)
              : selectedHeroId;
            const compareHeroDef = HEROES_BY_ID[compareHeroId];
            const { gsDelta } = compareItemToHeroSlot(
              item,
              compareHeroId,
              save,
            );
            const isSelected =
              inspected?.kind === 'bag' && inspected.itemId === item.id;

            return (
              <GearCard
                key={item.id}
                item={item}
                compact
                selected={isSelected}
                gsDelta={gsDelta}
                comparisonLabel={`vs ${compareHeroDef.name}'s ${SLOT_LABELS[item.slot]}`}
                onSelect={() => {
                  SoundFX.playClick();
                  setInspected({ kind: 'bag', itemId: item.id });
                }}
              />
            );
          })}
        </div>
      )}

      {/* ================================================================ */}
      {/* 4-TIER VISUAL SALVAGE POPUP MODAL                                */}
      {/* ================================================================ */}
      {salvageModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E2436]/55 p-2 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="salvage-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              SoundFX.playClick();
              setSalvageModalOpen(false);
            }
          }}
        >
          <div className="anim-pop-in flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#1E2436] bg-castle-bg shadow-[0_8px_0_#262C40]">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#1E2436] bg-castle-surface px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E2436] bg-[#EF4444] text-white shadow-[0_2px_0_#991B1B]">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="salvage-modal-title"
                    className="font-display truncate text-base font-extrabold text-[#1E2436]"
                  >
                    Salvage Gear
                  </h2>
                  <p className="text-[11px] font-semibold text-ink-secondary">
                    Equipped &amp; locked items stay protected
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Salvage Gear modal"
                onClick={() => {
                  SoundFX.playClick();
                  setSalvageModalOpen(false);
                }}
                className="rpg-btn-stone flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Rarity Tier Selector Bar (Blue / Epic / Legendary / Mystic) */}
            <div className="border-b-[1.5px] border-[#D4C5AA] bg-castle-surface/90 px-3.5 py-3">
              <div className="grid grid-cols-4 gap-1.5">
                {RARITY_ORDER.map((rarity) => {
                  const style = RARITY_STYLES[rarity];
                  const tierItems = salvageableByRarity[rarity];
                  const selectedInTier = tierItems.filter((it) =>
                    salvageSelectedIds.has(it.id),
                  ).length;
                  const allSelected =
                    tierItems.length > 0 &&
                    selectedInTier === tierItems.length;
                  const someSelected = selectedInTier > 0 && !allSelected;

                  return (
                    <button
                      key={rarity}
                      type="button"
                      disabled={tierItems.length === 0}
                      aria-pressed={allSelected}
                      onClick={() => handleToggleSalvageRarity(rarity)}
                      className={`relative flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-1.5 py-1.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                        tierItems.length === 0
                          ? 'cursor-not-allowed border-[#D4C5AA] bg-castle-bg/70 text-ink-muted opacity-60'
                          : allSelected
                            ? `border-[#1E2436] ${style.badgeClass} shadow-[0_3px_0_rgba(30,36,54,0.3)]`
                            : someSelected
                              ? `border-[#1E2436] ${style.cardTintClass} ${style.textClass} shadow-[0_2px_0_#CBBDA4]`
                              : 'border-[#C5B597] bg-[#F4ECDC] text-[#1E2436] shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold leading-tight">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full border border-[#1E2436]/60 ${style.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{style.label}</span>
                      </span>
                      <span className="mt-0.5 text-[11px] font-extrabold tabular-nums">
                        {someSelected
                          ? `${selectedInTier}/${tierItems.length}`
                          : `(${tierItems.length})`}
                      </span>
                      {allSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full border-[1.5px] border-[#1E2436] bg-emerald-600 text-white"
                        >
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink-secondary tabular-nums">
                  Selected:{' '}
                  <strong className="text-[#1E2436]">
                    {salvageSelectionSummary.count}
                  </strong>{' '}
                  / {salvageableItems.length} unlocked items
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={salvageableItems.length === 0}
                    onClick={handleSelectAllSalvageable}
                    className="min-h-[36px] rounded-lg px-2 text-xs font-extrabold text-amber-900 underline decoration-amber-500 underline-offset-2 hover:text-amber-950 disabled:opacity-40"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    disabled={salvageSelectionSummary.count === 0}
                    onClick={handleClearSalvageSelection}
                    className="min-h-[36px] rounded-lg px-2 text-xs font-extrabold text-ink-secondary underline decoration-[#C5B597] underline-offset-2 hover:text-[#1E2436] disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>

            {/* Visual Grid of Salvageable Items (GearArtwork Tiles) */}
            <div className="flex-1 overflow-y-auto p-3.5">
              {salvageableItems.length === 0 ? (
                <div className="rpg-panel flex flex-col items-center justify-center border-dashed py-10 text-center">
                  <Backpack
                    className="h-8 w-8 text-ink-muted"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-sm font-extrabold text-[#1E2436]">
                    No unlocked bag items to salvage
                  </p>
                  <p className="mt-1 text-xs font-semibold text-ink-secondary">
                    Unlock items or farm more dungeon loot first.
                  </p>
                </div>
              ) : (
                <>
                  <p className="mb-2 text-[11px] font-semibold text-ink-secondary">
                    Tap any tier above or tap individual items to include or
                    exclude them:
                  </p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {salvageableItems.map((item) => {
                      const isPicked = salvageSelectedIds.has(item.id);
                      const style = RARITY_STYLES[item.rarity];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={isPicked}
                          aria-label={`${isPicked ? 'Deselect' : 'Select'} ${style.label} ${item.name}, GS ${item.gearScore}, iLvl ${formatItemLevelBadge(item.iLvl, item.evolution)}`}
                          onClick={() => handleToggleSalvageSingleItem(item.id)}
                          className={`relative flex flex-col items-center rounded-xl border-2 p-1.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                            isPicked
                              ? `${style.borderClass} ${style.cardTintClass} shadow-[0_3px_0_rgba(30,36,54,0.28)]`
                              : 'border-[#D4C5AA] bg-[#F4ECDC]/70 opacity-55 hover:opacity-85'
                          }`}
                        >
                          {/* Selection Check Badge (top-left to keep top-right clear for item level badge) */}
                          <span
                            aria-hidden="true"
                            className={`absolute -top-1.5 -left-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border-[1.5px] border-[#1E2436] ${
                              isPicked
                                ? 'bg-red-600 text-white'
                                : 'bg-castle-surface text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                          </span>

                          <GearArtwork
                            slot={item.slot}
                            rarity={item.rarity}
                            archetype={item.archetype}
                            setId={item.setId}
                            iLvl={item.iLvl}
                            evolution={item.evolution}
                            size="sm"
                          />

                          <span
                            className={`mt-1 text-[11px] font-extrabold tabular-nums leading-none ${
                              isPicked ? 'text-[#1E2436]' : 'text-ink-secondary'
                            }`}
                          >
                            {formatNumber(item.gearScore)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Yield Summary & Action Footer */}
            <div className="space-y-2.5 border-t-2 border-[#1E2436] bg-castle-surface p-3.5">
              {salvageSelectionSummary.highValueCount > 0 && (
                <div className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-amber-700 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-950">
                  <AlertTriangle
                    className="h-3.5 w-3.5 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>
                    Includes {salvageSelectionSummary.highValueCount}{' '}
                    Legendary, Mystic, or Set{' '}
                    {salvageSelectionSummary.highValueCount === 1
                      ? 'item'
                      : 'items'}
                    . Tap an icon above to exclude.
                  </span>
                </div>
              )}

              <div className="rpg-panel px-3 py-2">
                <div className="mb-1 text-[11px] font-extrabold text-ink-secondary">
                  Total Salvage Yield
                </div>
                {salvageSelectionSummary.count > 0 ? (
                  <MaterialChips
                    materials={salvageSelectionSummary.yieldMats}
                    prefix="+"
                  />
                ) : (
                  <span className="text-xs font-semibold text-ink-muted">
                    Select items above to preview material yield
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={salvageSelectionSummary.count === 0}
                onClick={handleConfirmBulkSalvage}
                className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-[#1E2436] ${
                  salvageSelectionSummary.count > 0
                    ? 'rpg-btn-crimson'
                    : 'rpg-btn-stone cursor-not-allowed text-ink-muted'
                }`}
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  Salvage All ({salvageSelectionSummary.count})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Item Detail & Comparison Modal */}
      {inspected && inspectedItem && (
        <GearCompareModal
          mode={inspected.kind}
          item={inspectedItem}
          save={save}
          selectedHeroId={selectedHeroId}
          onSelectHero={onSelectHero}
          onEquipItem={onEquipItem}
          onUnequipSlot={onUnequipSlot}
          onSalvageItem={onSalvageItem}
          onToggleLockItem={onToggleLockItem}
          onClose={() => setInspected(null)}
          isBagFull={isBagFull}
          unequippedCount={unequippedCount}
          bagCapacity={bagCapacity}
        />
      )}
    </section>
  );
}
