import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crown,
  Flame,
  Hammer,
  Lock,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLACKSMITH_RARITY_SHIFT_PER_LEVEL,
  GEAR_SETS_BY_ID,
  GEAR_SET_LIST,
  HEROES_BY_ID,
  HERO_LIST,
  RARITY_ORDER,
} from '../../data';
import {
  SET_ALLOWED_ARCHETYPES,
  SET_CRAFT_BOSS_MATERIAL_COST,
  canAffordMaterials,
  canHeroEquipItem,
  compareItemToHeroSlot,
  formatMultiplier,
  formatNumber,
  formatPercent,
  getBagCapacity,
  getEligibleHeroIdsForItem,
  getForgeCost,
  getForgeCostDiscountMult,
  getForgeCostSpendMultiplier,
  getForgeRarityWeights,
  getHeroIdForArchetype,
  getUnequippedItemCount,
  isForgeTierUnlocked,
  salvageItem,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import type {
  ForgeTier,
  GearItem,
  GearSlot,
  HeroId,
  ItemArchetype,
  MaterialsMap,
  Rarity,
  RarityWeights,
  SaveDataV1,
  SetId,
} from '../../types/game';
import {
  ARCHETYPE_STYLES,
  CastleBanner,
  GearCard,
  HeroPortrait,
  MaterialChips,
  RARITY_STYLES,
  SLOT_LABELS,
  SetCrestIcon,
  SlotIcon,
} from '../shared';

export interface ForgeTabProps {
  save: SaveDataV1;
  onCraftStandard: (
    slot: GearSlot,
    tier: ForgeTier,
    count: 1 | 5,
    setId?: SetId | null,
    archetype?: ItemArchetype,
  ) => GearItem[];
  onEquipItem: (heroId: HeroId, itemId: string) => void;
  onSalvageItem: (itemId: string) => void;
}

const SHORT_SET_LABELS: Record<SetId, string> = {
  bastions_aegis: 'Bastion',
  sacred_dawn: 'Dawn',
  crimson_fang: 'Crimson',
  arcane_ash: 'Arcane Ash',
  sovereigns_banner: 'Sovereign',
};

const RARITY_SCORE: Record<Rarity, number> = {
  blue: 1,
  epic: 2,
  legendary: 3,
  mystic: 4,
};

function getHighestRarity(items: readonly GearItem[]): Rarity {
  let highest: Rarity = 'blue';
  for (const item of items) {
    if (RARITY_SCORE[item.rarity] > RARITY_SCORE[highest]) {
      highest = item.rarity;
    }
  }
  return highest;
}

const SLOT_OPTIONS: readonly {
  slot: GearSlot;
  hint: string;
}[] = [
  { slot: 'weapon', hint: '+Weapon DMG' },
  { slot: 'armor', hint: '+Base Armor' },
  { slot: 'trinket', hint: 'Flat & % Stats' },
];

const TIER_OPTIONS: readonly {
  tier: ForgeTier;
  label: string;
  minRarity: Rarity;
  minRarityLabel: string;
  unlockLevel: number;
}[] = [
  {
    tier: 'standard',
    label: 'Standard',
    minRarity: 'blue',
    minRarityLabel: 'Blue+',
    unlockLevel: 1,
  },
  {
    tier: 'refined',
    label: 'Refined',
    minRarity: 'epic',
    minRarityLabel: 'Epic+',
    unlockLevel: 4,
  },
  {
    tier: 'master',
    label: 'Master',
    minRarity: 'legendary',
    minRarityLabel: 'Legendary+',
    unlockLevel: 8,
  },
];

function RarityOddsBar({
  weights,
  label,
}: {
  weights: RarityWeights;
  label: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-extrabold text-[#1E2436]"
          title="Includes Blacksmith rarity bonus"
        >
          {label}
        </span>
      </div>

      {/* Flat Cel-Shaded Segmented Bar with Inline Percentages */}
      <div
        className="flex h-7 w-full overflow-hidden rounded-lg border-2 border-[#1E2436] bg-[#EAE0CE] tabular-nums shadow-[0_2px_0_#CBBDA4]"
        role="img"
        aria-label={`Rarity odds: Blue ${formatPercent(weights.blue, 1)}, Epic ${formatPercent(weights.epic, 1)}, Legendary ${formatPercent(weights.legendary, 1)}, Mystic ${formatPercent(weights.mystic, 1)}`}
      >
        {RARITY_ORDER.map((r) => {
          const pct = weights[r] * 100;
          if (pct <= 0.05) return null;
          const pctLabel = formatPercent(weights[r], 1);
          return (
            <div
              key={r}
              title={`${RARITY_STYLES[r].label}: ${pctLabel}`}
              className={`flex h-full items-center justify-center border-r border-[#1E2436]/55 px-0.5 transition-all last:border-r-0 ${RARITY_STYLES[r].barClass}`}
              style={{ flexGrow: pct, flexBasis: 0, minWidth: '30px' }}
            >
              <span className="text-[10px] leading-none font-extrabold whitespace-nowrap text-[#FFFDF8] [text-shadow:0_1px_0_rgba(30,36,54,0.55)]">
                {pctLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function getBestUpgradeHeroForItem(item: GearItem, save: SaveDataV1): HeroId {
  if (item.archetype) {
    return getHeroIdForArchetype(item.archetype);
  }

  let bestHero: HeroId = save.party.activeHeroIds[0] ?? 'valeria';
  let bestDelta = Number.NEGATIVE_INFINITY;

  const ordered: HeroId[] = [
    ...save.party.activeHeroIds,
    ...HERO_LIST.map((h) => h.id).filter(
      (id) => !save.party.activeHeroIds.includes(id),
    ),
  ].filter((heroId) => canHeroEquipItem(heroId, item));

  for (const heroId of ordered) {
    const { gsDelta } = compareItemToHeroSlot(item, heroId, save);
    if (gsDelta > bestDelta) {
      bestDelta = gsDelta;
      bestHero = heroId;
    }
  }
  return bestHero;
}

function findEquippedHeroName(itemId: string, save: SaveDataV1): string | null {
  for (const hero of HERO_LIST) {
    const eq = save.heroes[hero.id].equipment;
    if (
      eq.weaponId === itemId ||
      eq.armorId === itemId ||
      eq.trinketId === itemId
    ) {
      return hero.name;
    }
  }
  return null;
}

function ForgedShowcaseCard({
  item,
  save,
  delayMs = 0,
  onEquipItem,
  onSalvageItem,
}: {
  item: GearItem;
  save: SaveDataV1;
  delayMs?: number;
  onEquipItem: (heroId: HeroId, itemId: string) => void;
  onSalvageItem: (itemId: string) => void;
}) {
  const [targetHeroId, setTargetHeroId] = useState<HeroId>(() =>
    getBestUpgradeHeroForItem(item, save),
  );

  const existsInInventory = save.inventory.some((i) => i.id === item.id);
  const equippedByName = findEquippedHeroName(item.id, save);
  const eligibleHeroIds = getEligibleHeroIdsForItem(item);
  const effectiveTargetHeroId = canHeroEquipItem(targetHeroId, item)
    ? targetHeroId
    : (eligibleHeroIds[0] ?? targetHeroId);
  const comparison = compareItemToHeroSlot(item, effectiveTargetHeroId, save);
  const salvageYield = salvageItem(item, save.castle.blacksmithLevel);
  const ownerArchetypeMeta = item.archetype
    ? ARCHETYPE_STYLES[item.archetype]
    : null;

  return (
    <div
      className="anim-pop-in space-y-2"
      style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
    >
      <GearCard
        item={item}
        equippedBy={equippedByName ?? undefined}
        gsDelta={
          existsInInventory && !equippedByName ? comparison.gsDelta : undefined
        }
        comparisonLabel={`vs ${HEROES_BY_ID[effectiveTargetHeroId].name}'s ${SLOT_LABELS[item.slot]}`}
        actions={
          !existsInInventory ? (
            <span className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-extrabold text-ink-secondary">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Salvaged into materials
            </span>
          ) : equippedByName ? (
            <span className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-extrabold text-emerald-700">
              <Check className="h-4 w-4" aria-hidden="true" />
              Equipped on {equippedByName}
            </span>
          ) : (
            <div className="flex w-full flex-col gap-2">
              {eligibleHeroIds.length === 1 ? (
                /* Single class-bound hero strip */
                <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#1E2436] bg-amber-50/90 px-2.5 py-1.5 shadow-[0_2px_0_#CBBDA4]">
                  <div className="flex min-w-0 items-center gap-2">
                    <HeroPortrait
                      heroId={effectiveTargetHeroId}
                      skinId={
                        save.heroes[effectiveTargetHeroId]?.activeSkin ??
                        'classic'
                      }
                      size="xs"
                      shape="circle"
                      active
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-extrabold text-[#1E2436]">
                          {HEROES_BY_ID[effectiveTargetHeroId].name}
                        </span>
                        {ownerArchetypeMeta && (
                          <span
                            className={`cel-badge rounded px-1.5 py-0.5 text-[9px] tracking-wide uppercase ${ownerArchetypeMeta.badgeClass}`}
                          >
                            {ownerArchetypeMeta.label} ONLY
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold text-ink-secondary">
                        vs current {SLOT_LABELS[item.slot]}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-extrabold tabular-nums ${
                      comparison.gsDelta > 0
                        ? 'text-emerald-700'
                        : comparison.gsDelta < 0
                          ? 'text-red-700'
                          : 'text-ink-muted'
                    }`}
                  >
                    {comparison.gsDelta > 0
                      ? `+${formatNumber(comparison.gsDelta)} GS`
                      : comparison.gsDelta < 0
                        ? `-${formatNumber(Math.abs(comparison.gsDelta))} GS`
                        : '±0 GS'}
                  </span>
                </div>
              ) : (
                /* Hero quick-pick strip for legacy untagged items */
                <div className="grid grid-cols-5 gap-1">
                  {eligibleHeroIds.map((heroId) => {
                    const hero = HEROES_BY_ID[heroId];
                    const selected = hero.id === effectiveTargetHeroId;
                    const { gsDelta } = compareItemToHeroSlot(
                      item,
                      hero.id,
                      save,
                    );
                    return (
                      <button
                        key={hero.id}
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          setTargetHeroId(hero.id);
                        }}
                        aria-pressed={selected}
                        className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border-2 px-1 py-1 text-center transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                          selected
                            ? 'border-[#1E2436] bg-amber-100 text-[#1E2436] shadow-[0_2px_0_#92400E]'
                            : 'border-[#D4C5AA] bg-castle-surface text-ink-secondary hover:border-[#262C40]'
                        }`}
                      >
                        <HeroPortrait
                          heroId={hero.id}
                          skinId={save.heroes[hero.id]?.activeSkin ?? 'classic'}
                          size="xs"
                          shape="circle"
                          active={selected}
                        />
                        <span className="mt-0.5 w-full truncate text-[10px] font-extrabold text-[#1E2436]">
                          {hero.name}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold tabular-nums ${
                            gsDelta > 0
                              ? 'text-emerald-700'
                              : gsDelta < 0
                                ? 'text-red-700'
                                : 'text-ink-muted'
                          }`}
                        >
                          {gsDelta > 0
                            ? `+${formatNumber(gsDelta)}`
                            : gsDelta < 0
                              ? `-${formatNumber(Math.abs(gsDelta))}`
                              : '0'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    onEquipItem(effectiveTargetHeroId, item.id);
                  }}
                  className="rpg-btn-emerald inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Equip to {HEROES_BY_ID[effectiveTargetHeroId].name}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClaimLoot();
                    onSalvageItem(item.id);
                  }}
                  className="rpg-btn-crimson inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-accent-gold"
                >
                  <Trash2
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    Salvage (
                    {[
                      salvageYield.ironShards > 0
                        ? `+${formatNumber(salvageYield.ironShards)} Iron`
                        : null,
                      salvageYield.arcaneDust > 0
                        ? `+${formatNumber(salvageYield.arcaneDust)} Dust`
                        : null,
                      salvageYield.starCores > 0
                        ? `+${formatNumber(salvageYield.starCores)} Core`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    )
                  </span>
                </button>
              </div>
            </div>
          )
        }
      />
    </div>
  );
}

export function ForgeTab({
  save,
  onCraftStandard,
  onEquipItem,
  onSalvageItem,
}: ForgeTabProps) {
  const [selectedSlot, setSelectedSlot] = useState<GearSlot>('weapon');
  const [selectedTier, setSelectedTier] = useState<ForgeTier>('standard');
  const [selectedSetId, setSelectedSetId] = useState<SetId | null>(null);
  const [targetSetArchetype, setTargetSetArchetype] = useState<
    ItemArchetype | 'random'
  >('random');
  const [inspectedLockedSetId, setInspectedLockedSetId] =
    useState<SetId | null>(null);
  const [lastForged, setLastForged] = useState<{
    burstId: number;
    isSet: boolean;
    highestRarity: Rarity;
    items: GearItem[];
  } | null>(null);

  const blacksmithLevel = save.castle.blacksmithLevel;
  const evolution = save.progression.evolution ?? 0;
  const craftILvl = Math.max(1, save.progression.highestClearedFloor);
  const unequippedCount = useMemo(() => getUnequippedItemCount(save), [save]);
  const bagCapacity = getBagCapacity(save.castle.vaultLevel);
  const freeBagSlots = Math.max(0, bagCapacity - unequippedCount);

  const discountPct = Math.round(
    (1 - getForgeCostDiscountMult(blacksmithLevel)) * 100,
  );
  const rarityShiftPct = Number(
    (
      Math.max(0, blacksmithLevel - 1) *
      BLACKSMITH_RARITY_SHIFT_PER_LEVEL *
      100
    ).toFixed(1),
  );

  const unlockedRecipes = save.progression.unlockedSetRecipes;
  const unlockedRecipesCount = unlockedRecipes.length;

  // Sets can ONLY be armed on Master (Legendary+) tier and when unlocked
  const effectiveSelectedSetId: SetId | null =
    selectedTier === 'master' &&
    selectedSetId !== null &&
    unlockedRecipes.includes(selectedSetId)
      ? selectedSetId
      : null;
  const selectedSetDef = effectiveSelectedSetId
    ? GEAR_SETS_BY_ID[effectiveSelectedSetId]
    : null;
  const allowedSetArchetypes: readonly ItemArchetype[] = effectiveSelectedSetId
    ? SET_ALLOWED_ARCHETYPES[effectiveSelectedSetId]
    : [];
  const effectiveTargetArchetype: ItemArchetype | undefined =
    allowedSetArchetypes.length === 1
      ? allowedSetArchetypes[0]
      : allowedSetArchetypes.length > 1 &&
          targetSetArchetype !== 'random' &&
          allowedSetArchetypes.includes(targetSetArchetype)
        ? targetSetArchetype
        : undefined;
  const inspectedLockedSetDef =
    selectedTier === 'master' &&
    inspectedLockedSetId !== null &&
    !unlockedRecipes.includes(inspectedLockedSetId)
      ? GEAR_SETS_BY_ID[inspectedLockedSetId]
      : null;
  const inspectedPityPct = inspectedLockedSetDef
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            save.progression.recipePity[inspectedLockedSetDef.id] ??
              save.progression.recipePity[
                String(inspectedLockedSetDef.bossFloor)
              ] ??
              0,
          ),
        ),
      )
    : 0;

  // Forge calculations
  const tierUnlocked = isForgeTierUnlocked(selectedTier, blacksmithLevel);
  const masterTierUnlocked = isForgeTierUnlocked('master', blacksmithLevel);
  const batch5Unlocked = blacksmithLevel >= 10;
  const standardWeights = useMemo(
    () => getForgeRarityWeights(selectedTier, blacksmithLevel),
    [selectedTier, blacksmithLevel],
  );
  const forgeSpendMult = useMemo(
    () => getForgeCostSpendMultiplier(craftILvl, evolution),
    [craftILvl, evolution],
  );
  const unitCost = useMemo(
    () => getForgeCost(selectedTier, craftILvl, blacksmithLevel, evolution),
    [selectedTier, craftILvl, blacksmithLevel, evolution],
  );
  const batch5Cost: MaterialsMap = useMemo(
    () => ({
      ironShards: unitCost.ironShards * 5,
      arcaneDust: unitCost.arcaneDust * 5,
      starCores: unitCost.starCores * 5,
      bossEssence: unitCost.bossEssence * 5,
    }),
    [unitCost],
  );

  const ownedBossMat = selectedSetDef
    ? (save.setMaterials?.[selectedSetDef.id] ?? 0)
    : 0;
  const bossMatCost1 = selectedSetDef ? SET_CRAFT_BOSS_MATERIAL_COST : 0;
  const bossMatCost5 = selectedSetDef ? SET_CRAFT_BOSS_MATERIAL_COST * 5 : 0;
  const hasBaseMats1 = canAffordMaterials(save.materials, unitCost);
  const hasBaseMats5 = canAffordMaterials(save.materials, batch5Cost);
  const hasBossMat1 = !selectedSetDef || ownedBossMat >= bossMatCost1;
  const hasBossMat5 = !selectedSetDef || ownedBossMat >= bossMatCost5;

  const canCraft1 =
    tierUnlocked && freeBagSlots >= 1 && hasBaseMats1 && hasBossMat1;
  const canCraft5 =
    tierUnlocked &&
    batch5Unlocked &&
    freeBagSlots >= 5 &&
    hasBaseMats5 &&
    hasBossMat5;

  const handleSelectTier = (tier: ForgeTier) => {
    SoundFX.playClick();
    setSelectedTier(tier);
    if (tier !== 'master') {
      setSelectedSetId(null);
      setInspectedLockedSetId(null);
    }
  };

  const handleForge = (count: 1 | 5) => {
    const crafted = onCraftStandard(
      selectedSlot,
      selectedTier,
      count,
      effectiveSelectedSetId,
      effectiveTargetArchetype,
    );
    if (crafted.length > 0) {
      const highestRarity = getHighestRarity(crafted);
      SoundFX.playForgeClang(highestRarity);
      setLastForged((prev) => ({
        burstId: (prev?.burstId ?? 0) + 1,
        isSet: Boolean(effectiveSelectedSetId),
        highestRarity,
        items: crafted,
      }));
    }
  };

  const activeTierMeta =
    TIER_OPTIONS.find((t) => t.tier === selectedTier) ?? TIER_OPTIONS[0];

  const craft1DisabledHint = !tierUnlocked
    ? `Smith Lv. ${activeTierMeta.unlockLevel}`
    : freeBagSlots < 1
      ? 'Inventory full'
      : !hasBossMat1 && selectedSetDef
        ? `Need ${bossMatCost1} ${selectedSetDef.materialName}`
        : !hasBaseMats1
          ? 'Need mats'
          : null;

  const craft5Hint = !tierUnlocked
    ? `Smith Lv. ${activeTierMeta.unlockLevel}`
    : !batch5Unlocked
      ? 'Smith Lv. 10'
      : freeBagSlots < 5
        ? 'Need 5 slots'
        : !hasBossMat5 && selectedSetDef
          ? `Need ${bossMatCost5} ${selectedSetDef.materialName}`
          : !hasBaseMats5
            ? 'Need mats'
            : selectedSetDef
              ? `Batch ×5 (${bossMatCost5} ${selectedSetDef.materialName})`
              : 'Batch ×5';

  return (
    <section
      aria-label="The Forge"
      className="mx-auto flex w-full max-w-2xl flex-col gap-3 pb-4"
    >
      {/* Header Crowned by Cel-Shaded Painted Blacksmith CastleBanner */}
      <div className="rpg-card overflow-hidden">
        <CastleBanner
          buildingId="blacksmith"
          level={blacksmithLevel}
          title="Castle Forge"
          subtitle={`+${rarityShiftPct}% Rarity Shift · ${
            discountPct > 0 ? `-${discountPct}% Material Cost` : 'Base Cost'
          }`}
          heightClass="h-32 sm:h-36"
          badge={
            <div className="flex items-center gap-1.5 tabular-nums">
              <span className="cel-badge rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] text-[#92400E]">
                Output iLvl {craftILvl}
                {evolution > 0 ? ` · +${evolution}` : ''}
              </span>
              <span
                className={`cel-badge rounded-full px-2 py-0.5 text-[11px] ${
                  freeBagSlots === 0
                    ? '!border-red-800 bg-red-100 text-red-800'
                    : 'bg-[#FFFDF8] text-[#1E2436]'
                }`}
              >
                Bag {unequippedCount}/{bagCapacity}
              </span>
            </div>
          }
        />
      </div>

      {/* Bag Full Warning */}
      {freeBagSlots === 0 && (
        <div className="flex items-center gap-2 rounded-xl border-2 border-red-700 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-800 shadow-[0_3px_0_rgba(185,28,28,0.2)]">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <span>
            Inventory is full ({unequippedCount}/{bagCapacity}). Salvage items
            in the Gear tab or upgrade the Idle Vault before forging.
          </span>
        </div>
      )}

      {/* Horizontal Top Selector Bar: Gear Slot Icons | Divider | Forge Tier Gems */}
      <div className="rpg-card p-2">
        <div className="flex items-center gap-2">
          {/* Left: Gear Slot Icon Selector */}
          <div
            role="group"
            aria-label="Choose Gear Slot"
            className="grid flex-1 grid-cols-3 gap-1.5"
          >
            {SLOT_OPTIONS.map(({ slot, hint }) => {
              const active = selectedSlot === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${SLOT_LABELS[slot]} (${hint})`}
                  title={`${SLOT_LABELS[slot]} — ${hint}`}
                  onClick={() => {
                    SoundFX.playClick();
                    setSelectedSlot(slot);
                  }}
                  className={`flex h-11 min-w-0 items-center justify-center rounded-xl border-2 transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    active
                      ? 'border-[#1E2436] bg-[#FEF3C7] text-[#1E2436] shadow-[0_3px_0_#92400E]'
                      : 'border-[#D4C5AA] bg-[#F4ECDC] text-ink-secondary shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-castle-surface'
                  }`}
                >
                  <SlotIcon slot={slot} className="h-5 w-5 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Crisp Vertical Divider */}
          <div
            className="h-7 w-[1.5px] shrink-0 bg-[#D4C5AA]"
            aria-hidden="true"
          />

          {/* Right: Forge Tier Gem Selector */}
          <div
            role="group"
            aria-label="Choose Forge Tier"
            className="grid flex-1 grid-cols-3 gap-1.5"
          >
            {TIER_OPTIONS.map((opt) => {
              const unlocked = isForgeTierUnlocked(opt.tier, blacksmithLevel);
              const active = selectedTier === opt.tier;
              const rStyle = RARITY_STYLES[opt.minRarity];
              return (
                <button
                  key={opt.tier}
                  type="button"
                  aria-pressed={active}
                  aria-label={
                    unlocked
                      ? `${opt.label} tier (${opt.minRarityLabel})`
                      : `${opt.label} tier (${opt.minRarityLabel}), unlocks Blacksmith Lv. ${opt.unlockLevel}`
                  }
                  title={
                    unlocked
                      ? `${opt.label} (${opt.minRarityLabel})`
                      : `${opt.label} (${opt.minRarityLabel}) — Unlocks Blacksmith Lv. ${opt.unlockLevel}`
                  }
                  onClick={() => handleSelectTier(opt.tier)}
                  className={`relative flex h-11 min-w-0 items-center justify-center rounded-xl border-2 transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                    active
                      ? `${rStyle.cardTintClass} border-[#1E2436] shadow-[0_3px_0_#92400E]`
                      : 'border-[#D4C5AA] bg-[#F4ECDC] shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-castle-surface'
                  } ${!unlocked ? 'opacity-75' : ''}`}
                >
                  <span
                    className={`h-4 w-4 shrink-0 rotate-45 rounded-[3px] border-2 border-[#1E2436] ${rStyle.dotClass}`}
                    aria-hidden="true"
                  />
                  {!unlocked && (
                    <span
                      className="absolute top-1 right-1 flex h-3.5 w-3.5 items-center justify-center rounded border border-[#1E2436] bg-[#FEF3C7] text-[#92400E]"
                      aria-hidden="true"
                    >
                      <Lock className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Full-Width Craft Box */}
      <div className="rpg-card space-y-3 p-3.5">
        {/* Craft Header */}
        <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-[#D4C5AA] pb-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <SlotIcon
              slot={selectedSlot}
              className="h-4 w-4 shrink-0 text-accent-gold-dark"
            />
            <span className="font-display truncate text-sm font-extrabold text-[#1E2436]">
              {activeTierMeta.label} {SLOT_LABELS[selectedSlot]}
            </span>
            {selectedSetDef && (
              <span className="cel-badge gap-1 rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#92400E]">
                <SetCrestIcon setId={selectedSetDef.id} size={14} />
                <span className="truncate">{selectedSetDef.name}</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
            <span
              title={`Max Floor ${save.progression.highestClearedFloor}`}
              className="cel-badge shrink-0 rounded-lg bg-castle-elevated px-2 py-0.5 text-[11px] whitespace-nowrap text-[#1E2436]"
            >
              iLvl {craftILvl}
            </span>
            {evolution > 0 && (
              <span
                title={`Evolved Gear +${evolution}`}
                className="cel-badge shrink-0 rounded-lg bg-[#F3E8FF] px-2 py-0.5 text-[11px] whitespace-nowrap text-[#6B21A8]"
              >
                +{evolution}
              </span>
            )}
          </div>
        </div>

        {/* Locked Tier Warning */}
        {!tierUnlocked && (
          <div className="flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#1E2436] bg-amber-100 px-2.5 py-2 text-xs font-bold text-amber-950 shadow-[0_2px_0_rgba(180,83,9,0.22)]">
            <Lock
              className="h-3.5 w-3.5 shrink-0 text-amber-800"
              aria-hidden="true"
            />
            <span className="min-w-0 leading-tight">
              Unlocks at Blacksmith Lv. {activeTierMeta.unlockLevel} (Currently
              Lv. {blacksmithLevel})
            </span>
          </div>
        )}

        {/* Integrated Gear Set Imbue Section */}
        {selectedTier === 'master' ? (
          <div className="space-y-2">
            {/* Section Title Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Crown
                  className="h-3.5 w-3.5 shrink-0 text-[#D97706]"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-extrabold text-[#1E2436]">
                  Gear Set Imbue
                </span>
                <span className="cel-badge rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] text-[#92400E]">
                  Legendary+
                </span>
              </div>
              <span className="shrink-0 text-[11px] font-extrabold text-ink-secondary tabular-nums">
                {unlockedRecipesCount}/{GEAR_SET_LIST.length} Unlocked
              </span>
            </div>

            {/* Compact 6-Tile Grid: None + 5 Gear Sets */}
            <div
              role="group"
              aria-label="Select Gear Set Imbue"
              className="grid grid-cols-3 gap-1.5 sm:grid-cols-6"
            >
              {/* Tile 0: None (Plain Master Craft) */}
              <button
                type="button"
                aria-pressed={effectiveSelectedSetId === null}
                title="Plain Master craft — no Gear Set or Boss Set Material required"
                onClick={() => {
                  SoundFX.playClick();
                  setSelectedSetId(null);
                  setInspectedLockedSetId(null);
                }}
                className={`flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-1.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                  effectiveSelectedSetId === null
                    ? 'border-[#1E2436] bg-[#FEF3C7] text-[#1E2436] shadow-[0_3px_0_#92400E]'
                    : 'border-[#D4C5AA] bg-[#F4ECDC] text-ink-secondary shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-castle-surface'
                }`}
              >
                <span className="flex h-[22px] w-[22px] items-center justify-center">
                  <Hammer
                    className={`h-4 w-4 ${
                      effectiveSelectedSetId === null
                        ? 'text-[#92400E]'
                        : 'text-ink-secondary'
                    }`}
                    aria-hidden="true"
                  />
                </span>
                <span className="w-full truncate text-[10px] leading-tight font-extrabold">
                  None
                </span>
                <span className="rounded-md border border-[#C5B597] bg-[#FFFDF8] px-1.5 py-0.5 text-[9px] leading-none font-extrabold text-ink-secondary">
                  Plain
                </span>
              </button>

              {/* Tiles 1..5: All 5 Gear Sets */}
              {GEAR_SET_LIST.map((setDef) => {
                const isUnlocked = unlockedRecipes.includes(setDef.id);
                const isArmed = effectiveSelectedSetId === setDef.id;
                const isInspected = inspectedLockedSetDef?.id === setDef.id;
                const ownedMat = save.setMaterials?.[setDef.id] ?? 0;
                const affordableMat = ownedMat >= SET_CRAFT_BOSS_MATERIAL_COST;

                return (
                  <button
                    key={setDef.id}
                    type="button"
                    aria-pressed={isUnlocked ? isArmed : isInspected}
                    aria-label={
                      isUnlocked
                        ? `${setDef.name} (${ownedMat} of ${SET_CRAFT_BOSS_MATERIAL_COST} ${setDef.materialName})`
                        : `${setDef.name} (Locked — Floor ${setDef.bossFloor} Boss, inspect details)`
                    }
                    title={
                      isUnlocked
                        ? `${setDef.name} — ${ownedMat}/${SET_CRAFT_BOSS_MATERIAL_COST} ${setDef.materialName}`
                        : `${setDef.name} — Locked (Floor ${setDef.bossFloor} Great Boss)`
                    }
                    onClick={() => {
                      SoundFX.playClick();
                      if (isUnlocked) {
                        setSelectedSetId(setDef.id);
                        setInspectedLockedSetId(null);
                      } else {
                        setInspectedLockedSetId((prev) =>
                          prev === setDef.id ? null : setDef.id,
                        );
                      }
                    }}
                    className={`flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 px-1.5 py-1.5 text-center transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                      isUnlocked
                        ? isArmed
                          ? 'border-[#1E2436] bg-[#FEF3C7] text-[#1E2436] shadow-[0_3px_0_#92400E]'
                          : 'border-[#D4C5AA] bg-[#FFFDF8] text-[#1E2436] shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:bg-[#FEF9EE]'
                        : isInspected
                          ? 'border-[#1E2436] bg-[#FDE68A]/70 text-[#1E2436] shadow-[0_2px_0_#92400E]'
                          : 'border-[#D4C5AA] bg-[#EFE7D8] text-ink-secondary opacity-85 shadow-[0_2px_0_#CBBDA4] hover:border-[#262C40] hover:opacity-100'
                    }`}
                  >
                    <SetCrestIcon
                      setId={setDef.id}
                      size={22}
                      className={!isUnlocked ? 'opacity-65 grayscale-[40%]' : ''}
                    />
                    <span className="w-full truncate text-[10px] leading-tight font-extrabold">
                      {SHORT_SET_LABELS[setDef.id]}
                    </span>
                    {isUnlocked ? (
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[9px] leading-none font-extrabold tabular-nums ${
                          affordableMat
                            ? 'border-emerald-700 bg-emerald-100 text-emerald-900'
                            : 'border-amber-700/50 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {formatNumber(ownedMat)}/{SET_CRAFT_BOSS_MATERIAL_COST}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded-md border border-[#C5B597] bg-[#F8F2E6] px-1.5 py-0.5 text-[9px] leading-none font-extrabold text-ink-secondary tabular-nums">
                        <Lock
                          className="h-2.5 w-2.5 shrink-0"
                          aria-hidden="true"
                        />
                        F{setDef.bossFloor}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Unlocked Set Details Panel */}
            {selectedSetDef && (
              <div className="rpg-panel space-y-1.5 p-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <SetCrestIcon setId={selectedSetDef.id} size={18} />
                    <span className="font-extrabold text-[#1E2436]">
                      {selectedSetDef.name}
                    </span>
                    <span className="font-semibold text-ink-secondary">
                      · {selectedSetDef.idealRole}
                    </span>
                  </div>
                  {allowedSetArchetypes.length === 1 && (
                    <span
                      className={`cel-badge rounded px-1.5 py-0.5 text-[9px] tracking-wide uppercase ${
                        ARCHETYPE_STYLES[allowedSetArchetypes[0]].badgeClass
                      }`}
                    >
                      {HEROES_BY_ID[getHeroIdForArchetype(allowedSetArchetypes[0])].name}{' '}
                      · {ARCHETYPE_STYLES[allowedSetArchetypes[0]].label}
                    </span>
                  )}
                </div>

                {allowedSetArchetypes.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] font-extrabold text-ink-secondary uppercase">
                      Class:
                    </span>
                    <button
                      type="button"
                      aria-pressed={effectiveTargetArchetype === undefined}
                      onClick={() => {
                        SoundFX.playClick();
                        setTargetSetArchetype('random');
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition-all ${
                        effectiveTargetArchetype === undefined
                          ? 'border-[#1E2436] bg-[#FDE68A] text-[#1E2436] shadow-[0_1.5px_0_#92400E]'
                          : 'border-[#C5B597] bg-[#F4ECDC] text-ink-secondary hover:border-[#262C40]'
                      }`}
                    >
                      Random
                    </button>
                    {allowedSetArchetypes.map((arch) => {
                      const active = effectiveTargetArchetype === arch;
                      const meta = ARCHETYPE_STYLES[arch];
                      const owner = HEROES_BY_ID[getHeroIdForArchetype(arch)];
                      return (
                        <button
                          key={arch}
                          type="button"
                          aria-pressed={active}
                          title={`Craft for ${owner.name} (${meta.label})`}
                          onClick={() => {
                            SoundFX.playClick();
                            setTargetSetArchetype(arch);
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition-all ${
                            active
                              ? `border-[#1E2436] shadow-[0_1.5px_0_#1E2436] ${meta.badgeClass}`
                              : 'border-[#C5B597] bg-[#F4ECDC] text-ink-secondary hover:border-[#262C40]'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-start gap-1.5">
                  <span className="cel-badge mt-0.5 shrink-0 rounded bg-emerald-100 px-1 py-0.5 text-[9px] leading-none text-emerald-900 tabular-nums">
                    2/3
                  </span>
                  <span className="font-semibold text-[#1E2436]">
                    {selectedSetDef.bonus2Description}
                  </span>
                </div>

                <div className="flex items-start gap-1.5">
                  <span className="cel-badge mt-0.5 shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[9px] leading-none text-amber-950 tabular-nums">
                    3/3
                  </span>
                  <span className="font-semibold text-[#1E2436]">
                    {selectedSetDef.bonus3Description}
                  </span>
                </div>

                <p className="pt-0.5 text-[10px] font-bold text-[#92400E]">
                  Requires +{SET_CRAFT_BOSS_MATERIAL_COST}{' '}
                  {selectedSetDef.materialName} · Drops on Floor{' '}
                  {selectedSetDef.bossFloor} Boss after unlocking recipe
                </p>
              </div>
            )}

            {/* Inspected Locked Set Info Panel */}
            {inspectedLockedSetDef && (
              <div className="space-y-1.5 rounded-xl border-2 border-[#1E2436] bg-[#FEF3C7]/90 p-2.5 text-[11px] shadow-[0_2px_0_#D97706]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <SetCrestIcon setId={inspectedLockedSetDef.id} size={18} />
                    <span className="truncate font-extrabold text-[#78350F]">
                      {inspectedLockedSetDef.name} (Floor{' '}
                      {inspectedLockedSetDef.bossFloor} Great Boss)
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close locked set preview"
                    onClick={() => {
                      SoundFX.playClick();
                      setInspectedLockedSetId(null);
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#1E2436] bg-[#FFFDF8] text-[#1E2436] hover:bg-[#F4ECDC]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="font-bold text-[#92400E] tabular-nums">
                  Locked · Pity {inspectedPityPct}% ·{' '}
                  {inspectedLockedSetDef.materialName} drops on Floor{' '}
                  {inspectedLockedSetDef.bossFloor} after unlocking the recipe
                </p>

                <div className="space-y-1 rounded-lg border border-[#D4C5AA] bg-[#FFFDF8]/90 p-2">
                  <div className="flex items-start gap-1.5">
                    <span className="cel-badge mt-0.5 shrink-0 rounded bg-emerald-100 px-1 py-0.5 text-[9px] leading-none text-emerald-900 tabular-nums">
                      2/3
                    </span>
                    <span className="font-semibold text-[#1E2436]">
                      {inspectedLockedSetDef.bonus2Description}
                    </span>
                  </div>
                  <div className="flex items-start gap-1.5">
                    <span className="cel-badge mt-0.5 shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[9px] leading-none text-amber-950 tabular-nums">
                      3/3
                    </span>
                    <span className="font-semibold text-[#1E2436]">
                      {inspectedLockedSetDef.bonus3Description}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Slim 1-Line Prompt Strip on Standard / Refined Tiers */
          <div className="flex items-center justify-between gap-2 rounded-xl border-[1.5px] border-[#D4C5AA] bg-[#F4ECDC] px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Crown
                className="h-3.5 w-3.5 shrink-0 text-[#D97706]"
                aria-hidden="true"
              />
              <span className="text-[11px] leading-tight font-bold text-[#1E2436]">
                Set crafting is available on Master (Legendary+)
              </span>
            </div>
            {masterTierUnlocked ? (
              <button
                type="button"
                onClick={() => handleSelectTier('master')}
                className="cel-badge shrink-0 rounded-lg bg-[#FEF3C7] px-2 py-1 text-[11px] whitespace-nowrap text-[#92400E] transition-colors hover:bg-[#FDE68A] focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                Master →
              </button>
            ) : (
              <span className="cel-badge shrink-0 gap-1 rounded-lg bg-[#EAE0CE] px-2 py-1 text-[10px] whitespace-nowrap text-ink-secondary">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                Smith Lv. 8
              </span>
            )}
          </div>
        )}

        {/* In-Bar Rarity Odds */}
        <RarityOddsBar
          weights={standardWeights}
          label={selectedSetDef ? 'Set Rarity Odds' : 'Rarity Odds'}
        />

        {/* Unified Material Cost Box */}
        <div className="rpg-panel px-2.5 py-2">
          <div className="mb-1 flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="text-[11px] font-extrabold text-[#1E2436]">
                Cost (×1)
              </span>
              {forgeSpendMult > 1 && (
                <span
                  title="Gentle material cost scaling with Dungeon Evolution"
                  className="cel-badge rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] text-[#92400E] tabular-nums"
                >
                  {formatMultiplier(forgeSpendMult)} Scale
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold text-ink-secondary">
              Cost / Owned
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 [&>div]:contents">
            <MaterialChips
              materials={unitCost}
              owned={save.materials}
              showOwned
              compact
            />
            {selectedTier === 'master' && selectedSetDef && (
              <span
                title={`${selectedSetDef.materialName} — Drops on Floor ${selectedSetDef.bossFloor} Boss after recipe unlock`}
                className={`cel-badge gap-1 rounded-lg px-2 py-0.5 text-xs tabular-nums ${
                  ownedBossMat < SET_CRAFT_BOSS_MATERIAL_COST
                    ? '!border-red-700 bg-red-50 text-red-700'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                <SetCrestIcon setId={selectedSetDef.id} size={16} />
                <span>{SET_CRAFT_BOSS_MATERIAL_COST}</span>
                <span
                  className={`text-[11px] font-bold ${
                    ownedBossMat < SET_CRAFT_BOSS_MATERIAL_COST
                      ? 'text-red-600'
                      : 'text-ink-secondary'
                  }`}
                >
                  / {formatNumber(ownedBossMat)}
                </span>
                <span className="text-[11px] font-bold">
                  {selectedSetDef.materialName}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Full-Width Forge ×1 & Forge ×5 Buttons */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={!canCraft1}
            onClick={() => handleForge(1)}
            className={`inline-flex min-h-[48px] w-full flex-col items-center justify-center rounded-xl px-3 py-1.5 text-xs transition-all focus-visible:outline-2 focus-visible:outline-[#1E2436] sm:text-sm ${
              canCraft1
                ? 'rpg-btn-gold'
                : 'rpg-btn-stone cursor-not-allowed text-ink-muted'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 leading-tight font-extrabold">
              {selectedSetDef ? (
                <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{selectedSetDef ? 'Forge Set ×1' : 'Forge ×1'}</span>
            </span>
            {craft1DisabledHint && (
              <span className="text-[10px] leading-tight font-bold opacity-90">
                {craft1DisabledHint}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={!canCraft5}
            onClick={() => handleForge(5)}
            className={`inline-flex min-h-[48px] w-full flex-col items-center justify-center rounded-xl px-3 py-1.5 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
              !batch5Unlocked
                ? 'rpg-btn-stone cursor-not-allowed text-ink-muted'
                : canCraft5
                  ? 'rpg-btn-violet'
                  : 'rpg-btn-stone cursor-not-allowed text-ink-muted'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs leading-tight font-extrabold sm:text-sm">
              {batch5Unlocked ? (
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{selectedSetDef ? 'Forge Set ×5' : 'Forge ×5'}</span>
            </span>
            <span className="text-[10px] leading-tight font-bold opacity-90">
              {craft5Hint}
            </span>
          </button>
        </div>
      </div>

      {/* Last Forged Item Result Showcase with Anvil Burst + Shockwave */}
      {lastForged && (
        <div
          key={lastForged.burstId}
          className={`rpg-card anim-shake-sm space-y-2.5 bg-[#FFFBF0] p-3.5 ${
            RARITY_STYLES[lastForged.highestRarity].glowClass
          }`}
        >
          {/* Golden Anvil Strike Burst Banner */}
          <div className="anim-forge-burst flex items-center justify-between gap-2 rounded-xl border-2 border-[#1E2436] bg-[#FDE68A] px-3 py-2 shadow-[0_3px_0_#92400E]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#1E2436] bg-[#FFFDF8] text-amber-700">
                {lastForged.isSet ? (
                  <Crown className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Flame className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <h2 className="font-display truncate text-xs font-extrabold tracking-wide text-[#1E2436] uppercase">
                  {lastForged.items.length > 1
                    ? `Anvil Strike! · ${lastForged.items.length} ${
                        lastForged.isSet ? 'Set Pieces' : 'Items'
                      } Forged`
                    : `Anvil Strike! · ${
                        RARITY_STYLES[lastForged.highestRarity].label
                      }${lastForged.isSet ? ' Set Piece' : ''} Forged!`}
                </h2>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss forged item showcase"
              onClick={() => {
                SoundFX.playClick();
                setLastForged(null);
              }}
              className="rpg-btn-stone flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3">
            {lastForged.items.map((item, idx) => (
              <ForgedShowcaseCard
                key={item.id}
                item={item}
                save={save}
                delayMs={idx * 65}
                onEquipItem={onEquipItem}
                onSalvageItem={onSalvageItem}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
