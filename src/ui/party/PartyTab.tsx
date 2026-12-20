import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Crown,
  Lock,
  Palette,
  Plus,
  Rocket,
  Shield,
  Shirt,
  Snowflake,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  GEAR_SETS_BY_ID,
  HERO_IDS,
  HERO_LIST,
  HERO_SKIN_IDS,
  HEROES_BY_ID,
  SET_IDS,
  SKIN_THEMES,
  getHeroSkinDef,
  getHeroSkins,
  getHeroSpritePath,
} from '../../data';
import {
  computeHeroStats,
  formatNumber,
  formatPercent,
  getBarracksStatMultiplier,
  getMaxPresets,
  getSpentTalentPoints,
  getTotalTalentPoints,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import { HeroPortrait, SetCrestIcon } from '../shared/GameArt';
import type {
  BranchId,
  HeroId,
  HeroRole,
  HeroSkillSlot,
  HeroSkinId,
  SaveDataV1,
} from '../../types/game';
import { TalentTreeView } from './TalentTreeView';

export interface PartyTabProps {
  save: SaveDataV1;
  selectedHeroId: HeroId;
  onSelectHero: (heroId: HeroId) => void;
  onToggleHeroInParty: (heroId: HeroId, swapOutHeroId?: HeroId) => void;
  onSwitchHeroBranch: (heroId: HeroId, branch: BranchId) => void;
  onAllocateTalent: (heroId: HeroId, nodeId: string) => void;
  onDeallocateTalent: (heroId: HeroId, nodeId: string) => void;
  onResetTalents: (heroId: HeroId) => void;
  onSetHeroSkin: (heroId: HeroId, skinId: HeroSkinId) => void;
  onSetAllHeroSkins: (skinId: HeroSkinId) => void;
  onSavePartyPreset: (name: string) => void;
  onApplyPartyPreset: (presetId: string) => void;
  onDeletePartyPreset: (presetId: string) => void;
}

const ROLE_BADGE_CLASSES: Record<HeroRole, string> = {
  tank: 'bg-blue-100 text-blue-900',
  healer: 'bg-emerald-100 text-emerald-900',
  dps_melee: 'bg-rose-100 text-rose-900',
  dps_ranged: 'bg-amber-100 text-amber-900',
  dps_mage: 'bg-purple-100 text-purple-900',
};

const PEDESTAL_THEME_STYLES: Record<
  HeroSkinId,
  {
    containerBg: string;
    archClass: string;
    baseClass: string;
    topClass: string;
  }
> = {
  classic: {
    containerBg: 'bg-[#F6EDD8]',
    archClass: 'bg-[#FFF8E7] border-[#DFCFAF]',
    baseClass: 'bg-[#C7AE83] shadow-[0_1.5px_0_#9E8660]',
    topClass: 'bg-[#EBDCBE] border-[#B99E72]',
  },
  winter: {
    containerBg: 'bg-[#EBF4FD]',
    archClass: 'bg-[#F8FCFF] border-[#BDD6F2]',
    baseClass: 'bg-[#9EC0E2] shadow-[0_1.5px_0_#769CC4]',
    topClass: 'bg-[#DDECFB] border-[#96B9DF]',
  },
  scifi: {
    containerBg: 'bg-[#E6EFFA]',
    archClass: 'bg-[#F2F7FF] border-[#B2CAE9]',
    baseClass: 'bg-[#8FA9CC] shadow-[0_1.5px_0_#6B85AC]',
    topClass: 'bg-[#CFDEF4] border-[#839FC7]',
  },
};

function SkinThemeIcon({
  skinId,
  className,
}: {
  skinId: HeroSkinId;
  className?: string;
}) {
  switch (skinId) {
    case 'winter':
      return <Snowflake className={className} aria-hidden="true" />;
    case 'scifi':
      return <Rocket className={className} aria-hidden="true" />;
    default:
      return <Shirt className={className} aria-hidden="true" />;
  }
}

const SKILL_SLOTS_ORDER: readonly {
  slot: HeroSkillSlot;
  badge: string;
  badgeClass: string;
}[] = [
  {
    slot: 'basic',
    badge: 'Basic',
    badgeClass: 'bg-[#EDE3D0] text-ink-primary',
  },
  {
    slot: 'skill1',
    badge: 'Skill 1',
    badgeClass: 'bg-sky-100 text-sky-900',
  },
  {
    slot: 'skill2',
    badge: 'Skill 2',
    badgeClass: 'bg-purple-100 text-purple-900',
  },
  {
    slot: 'ultimate',
    badge: 'Ultimate',
    badgeClass: 'bg-amber-200 text-[#78350F]',
  },
];

export function PartyTab({
  save,
  selectedHeroId,
  onSelectHero,
  onToggleHeroInParty,
  onSwitchHeroBranch,
  onAllocateTalent,
  onDeallocateTalent,
  onResetTalents,
  onSetHeroSkin,
  onSetAllHeroSkins,
  onSavePartyPreset,
  onApplyPartyPreset,
  onDeletePartyPreset,
}: PartyTabProps) {
  const [subTab, setSubTab] = useState<'overview' | 'talents' | 'skins'>('overview');
  const [presetNameInput, setPresetNameInput] = useState('');
  const [swapPickerOpen, setSwapPickerOpen] = useState(false);
  const [failedSprites, setFailedSprites] = useState<Partial<Record<string, boolean>>>({});

  const heroDef = HEROES_BY_ID[selectedHeroId];
  const heroState = save.heroes[selectedHeroId];
  const activeSkin: HeroSkinId = heroState.activeSkin ?? 'classic';
  const activeSkinDef = getHeroSkinDef(selectedHeroId, activeSkin);
  const activeSkinSpriteKey = `${selectedHeroId}:${activeSkin}`;
  const activePedestalTheme = PEDESTAL_THEME_STYLES[activeSkin];
  const heroSkins = useMemo(() => getHeroSkins(selectedHeroId), [selectedHeroId]);
  const isSelectedInParty = save.party.activeHeroIds.includes(selectedHeroId);
  const benchedHeroId = HERO_LIST.find(
    (h) => !save.party.activeHeroIds.includes(h.id),
  )?.id;

  const refFloor = Math.max(1, save.progression.highestClearedFloor);
  const heroStats = useMemo(
    () => computeHeroStats(selectedHeroId, save, refFloor),
    [selectedHeroId, save, refFloor],
  );

  const totalTalentPoints = getTotalTalentPoints(
    save.progression.highestClearedFloor,
    save.castle.barracksLevel,
    save.progression.evolution ?? 0,
  );
  const selectedSpentPoints = getSpentTalentPoints(
    heroState.allocatedTalents,
    selectedHeroId,
    heroState.activeBranch,
  );
  const selectedUnspentPoints = Math.max(
    0,
    totalTalentPoints - selectedSpentPoints,
  );

  const barracksMult = getBarracksStatMultiplier(save.castle.barracksLevel);
  const barracksBonusPct = Math.round((barracksMult - 1) * 100);
  const presetsUnlocked = save.castle.barracksLevel >= 3;
  const maxPresets = getMaxPresets(save.castle.barracksLevel);

  const activeSetEntries = useMemo(
    () =>
      SET_IDS.map((setId) => ({
        setDef: GEAR_SETS_BY_ID[setId],
        count: heroStats.activeSets[setId] ?? 0,
      })).filter((entry) => entry.count > 0),
    [heroStats.activeSets],
  );

  const handleSavePreset = () => {
    SoundFX.playClick();
    const defaultLabel =
      save.party.presets.length === 0
        ? 'Boss Push'
        : save.party.presets.length === 1
          ? 'Speed Farm'
          : 'Preset 3';
    onSavePartyPreset(presetNameInput.trim() || defaultLabel);
    setPresetNameInput('');
  };

  return (
    <div className="space-y-3 pb-2">
      {/* Top 5-Hero Cel-Shaded Portrait Gallery Strip */}
      <section aria-label="Select hero" className="grid grid-cols-5 gap-1.5">
        {HERO_LIST.map((hero) => {
          const isSelected = hero.id === selectedHeroId;
          const isActive = save.party.activeHeroIds.includes(hero.id);
          const hState = save.heroes[hero.id];
          const spent = getSpentTalentPoints(
            hState.allocatedTalents,
            hero.id,
            hState.activeBranch,
          );
          const hasUnspent = totalTalentPoints > 0 && spent < totalTalentPoints;

          return (
            <button
              key={hero.id}
              type="button"
              onClick={() => {
                if (hero.id !== selectedHeroId) SoundFX.playClick();
                onSelectHero(hero.id);
                setSwapPickerOpen(false);
              }}
              aria-pressed={isSelected}
              aria-label={`${hero.name}, ${hero.roleLabel}${
                isActive ? ', in active party' : ', benched'
              }`}
              className={`relative min-h-[78px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-center gap-1 transition-all active:translate-y-[2px] ${
                isSelected
                  ? 'bg-[#FEF3C7] border-[#1E2436] shadow-[0_3.5px_0_#D97706] -translate-y-0.5'
                  : 'bg-[#FFFDF8] border-[#1E2436]/80 hover:border-[#1E2436] shadow-[0_2.5px_0_#CBBDA4]'
              }`}
            >
              <HeroPortrait
                heroId={hero.id}
                skinId={hState.activeSkin ?? 'classic'}
                size="sm"
                shape="rounded"
                active={isActive && isSelected}
                dimmed={!isActive && !isSelected}
              />
              <span
                className={`text-[11px] font-extrabold truncate max-w-full leading-none ${
                  isSelected ? 'text-[#78350F]' : 'text-ink-primary'
                }`}
              >
                {hero.name}
              </span>
              <span
                className={`text-[9px] font-extrabold uppercase tracking-wide px-1.5 rounded-full border leading-tight ${
                  isActive
                    ? 'bg-emerald-100 border-[#1E2436] text-emerald-900'
                    : 'bg-[#EFE6D5] border-[#B5A488] text-ink-muted'
                }`}
              >
                {isActive ? 'Party' : 'Bench'}
              </span>

              {hasUnspent && (
                <span
                  className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-amber-400 border border-[#1E2436] ring-1 ring-[#FFFDF8] animate-pulse"
                  aria-label="Unspent talent points"
                />
              )}
            </button>
          );
        })}
      </section>

      {/* Barracks Party Presets Bar */}
      <section aria-label="Party Presets" className="rpg-card px-3 py-2.5">
        {!presetsUnlocked ? (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary font-semibold">
              <Lock className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-ink-primary">Party Presets</strong> unlock at
                Barracks Lv. 3 (2 slots) & Lv. 7 (3 slots)
              </span>
            </span>
            <span className="cel-badge rounded-full bg-[#F4ECDC] px-2 py-0.5 text-[10px] text-ink-secondary shrink-0 tabular-nums">
              Lv.{save.castle.barracksLevel}/3
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-primary inline-flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                Barracks Presets ({save.party.presets.length}/{maxPresets})
              </span>
              <span className="text-[10px] font-semibold text-ink-secondary">
                1-tap squad, specs & formation
              </span>
            </div>

            {save.party.presets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {save.party.presets.map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center rounded-lg bg-amber-100 border-2 border-[#1E2436] overflow-hidden shadow-[0_2px_0_#D97706]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        onApplyPartyPreset(preset.id);
                      }}
                      className="min-h-[34px] px-2.5 text-[11px] font-extrabold text-[#78350F] hover:bg-amber-200 transition-colors"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        onDeletePartyPreset(preset.id);
                      }}
                      aria-label={`Delete preset ${preset.name}`}
                      className="min-h-[34px] px-2 text-ink-secondary hover:text-red-700 hover:bg-rose-100 border-l-2 border-[#1E2436] transition-colors"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                maxLength={24}
                placeholder={
                  save.party.presets.length === 0
                    ? 'Name preset (e.g. Boss Push)'
                    : 'Name preset (e.g. Speed Farm)'
                }
                aria-label="New party preset name"
                className="flex-1 min-h-[38px] rounded-lg bg-[#FFFDF8] border-2 border-[#1E2436] px-2.5 text-xs font-semibold text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                className="rpg-btn-gold shrink-0 min-h-[38px] px-3 rounded-lg text-[11px] inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {save.party.presets.length >= maxPresets ? 'Replace' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Unified Compact Hero Card: Identity Strip + 1-Row Stats + Sub-Tabs */}
      <section
        aria-label="Selected hero header"
        className="rpg-card border-[#1E2436] p-2.5 sm:p-3 space-y-2.5"
      >
        {/* Row 1: Compact Single-Row Hero Identity Strip */}
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Compact Full-Body Cel-Shaded Sprite on Themed Pedestal */}
          <div
            className={`relative shrink-0 w-[64px] h-[68px] sm:w-[74px] sm:h-[78px] rounded-xl border-2 border-[#1E2436] ${activePedestalTheme.containerBg} shadow-[0_2.5px_0_#CBBDA4] flex items-end justify-center overflow-hidden`}
          >
            {/* Flat themed castle archway backdrop (matte, zero glass glare) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-1.5 top-1.5 bottom-3 rounded-t-full border-[1.5px] ${activePedestalTheme.archClass}`}
            />

            {/* Themed oval pedestal */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-[50px] sm:w-[58px] h-[12px] sm:h-[14px] rounded-full border-[1.5px] border-[#1E2436] ${activePedestalTheme.baseClass}`}
            >
              <div
                className={`absolute inset-x-[2px] top-[1.5px] bottom-[3px] rounded-full border-b ${activePedestalTheme.topClass}`}
              />
            </div>

            {/* Grounded elliptical contact shadow under hero boots */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[6px] sm:bottom-[7px] left-1/2 -translate-x-1/2 w-[34px] sm:w-[40px] h-[6px] rounded-full bg-[#1E2436]/28"
            />

            {!failedSprites[activeSkinSpriteKey] ? (
              <img
                key={`${selectedHeroId}-${activeSkin}`}
                src={getHeroSpritePath(selectedHeroId, activeSkin)}
                alt={`${heroDef.name}, ${activeSkinDef.name}`}
                title={`${heroDef.name} — ${activeSkinDef.name}`}
                width={256}
                height={256}
                onError={() =>
                  setFailedSprites((prev) =>
                    prev[activeSkinSpriteKey]
                      ? prev
                      : { ...prev, [activeSkinSpriteKey]: true },
                  )
                }
                className="relative z-10 h-16 w-16 sm:h-[72px] sm:w-[72px] object-contain select-none pointer-events-none anim-float-slow mb-0.5"
                style={{
                  filter: 'drop-shadow(0 2px 0 rgba(30, 36, 54, 0.22))',
                }}
              />
            ) : (
              <div className="relative z-10 mb-1.5">
                <HeroPortrait
                  heroId={heroDef.id}
                  skinId={activeSkin}
                  size="md"
                  shape="rounded"
                  active={isSelectedInParty}
                  showRolePip
                />
              </div>
            )}
          </div>

          {/* Right Column: Hero Name + Inline Party Action + Single-Row Badges */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5 min-w-0">
              <h2
                className="font-display text-base sm:text-lg font-extrabold text-ink-primary leading-none truncate"
                title={`${heroDef.name} — ${heroDef.title}`}
              >
                {heroDef.name}
              </h2>

              {isSelectedInParty ? (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    onToggleHeroInParty(selectedHeroId);
                  }}
                  className="shrink-0 min-h-[32px] px-2.5 rounded-lg bg-emerald-100 hover:bg-amber-100 border-2 border-[#1E2436] text-[11px] font-extrabold text-emerald-900 hover:text-[#78350F] inline-flex items-center justify-center gap-1 shadow-[0_2px_0_#059669] transition-all active:translate-y-[1.5px]"
                  title={
                    benchedHeroId
                      ? `Swap out for ${HEROES_BY_ID[benchedHeroId].name}`
                      : undefined
                  }
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  In Party
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setSwapPickerOpen((v) => !v);
                  }}
                  className="rpg-btn-gold shrink-0 min-h-[32px] px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Swap In
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap text-[10px]">
              <span
                className={`cel-badge rounded-full px-1.5 py-0.5 leading-none ${ROLE_BADGE_CLASSES[heroDef.role]}`}
              >
                {heroDef.roleLabel}
              </span>
              <span className="cel-badge rounded-full bg-amber-100 px-1.5 py-0.5 leading-none text-[#78350F] max-w-full truncate">
                {heroDef.branches[heroState.activeBranch].name} ({heroState.activeBranch})
              </span>
              <span className="cel-badge rounded-full bg-[#F4ECDC] px-1.5 py-0.5 leading-none text-ink-primary tabular-nums">
                GS {formatNumber(heroStats.gearScore)}
              </span>
              {save.castle.barracksLevel > 1 && (
                <span
                  className="cel-badge rounded-full bg-emerald-100 px-1.5 py-0.5 leading-none text-emerald-900 tabular-nums"
                  title={`Barracks Lv.${save.castle.barracksLevel}: +${barracksBonusPct}% Base Stats`}
                >
                  +{barracksBonusPct}%
                </span>
              )}
              {activeSkin !== 'classic' && (
                <span
                  className={`cel-badge rounded-full px-1.5 py-0.5 leading-none inline-flex items-center gap-0.5 ${SKIN_THEMES[activeSkin].badgeClass}`}
                  title={`${activeSkinDef.name} (${SKIN_THEMES[activeSkin].label})`}
                >
                  <SkinThemeIcon skinId={activeSkin} className="h-2.5 w-2.5" />
                  {SKIN_THEMES[activeSkin].shortLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Clean swap picker when deploying the 5th benched hero */}
        {!isSelectedInParty && swapPickerOpen && (
          <div className="anim-pop-in rounded-xl bg-[#FFFBEB] border-2 border-[#1E2436] p-2.5 space-y-1.5 shadow-[0_3px_0_#D97706]">
            <div className="text-[11px] font-extrabold text-[#78350F]">
              Choose which active hero {heroDef.name} replaces (party stays at 4):
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {save.party.activeHeroIds.map((activeId) => {
                const activeHero = HEROES_BY_ID[activeId];
                return (
                  <button
                    key={activeId}
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleHeroInParty(selectedHeroId, activeId);
                      setSwapPickerOpen(false);
                    }}
                    className="rpg-btn-stone min-h-[42px] px-2.5 rounded-lg text-xs font-extrabold flex items-center justify-between gap-1.5"
                  >
                    <span className="truncate">Replace {activeHero.name}</span>
                    <HeroPortrait
                      heroId={activeHero.id}
                      skinId={save.heroes[activeId].activeSkin ?? 'classic'}
                      size="xs"
                      shape="circle"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Row 2: Strictly 1-Row Compressed Stats Strip (visible on Overview & Talents) */}
        <div
          aria-label="Computed hero stats"
          className="grid grid-cols-5 gap-1 tabular-nums"
        >
          {[
            {
              label: 'HP',
              value: formatNumber(heroStats.maxHp),
              valueClass: 'text-emerald-700',
              sub: `${formatNumber(heroStats.stamina)} STA`,
              subClass: 'text-ink-muted',
              title: `Max HP (${formatNumber(heroStats.maxHp)}) · ${formatNumber(heroStats.stamina)} Stamina`,
            },
            heroDef.role === 'dps_mage'
              ? {
                  label: 'SPL',
                  value: formatNumber(heroStats.spellDamage),
                  valueClass: 'text-purple-700',
                  sub: `+${formatNumber(heroStats.weaponDamage)} wpn`,
                  subClass: 'text-[#B45309]',
                  title: `Spell Damage ${formatNumber(heroStats.spellDamage)} + Weapon DMG ${formatNumber(heroStats.weaponDamage)}`,
                }
              : heroDef.role === 'healer'
                ? {
                    label: 'HEAL',
                    value: formatNumber(heroStats.plusHealing),
                    valueClass: 'text-emerald-700',
                    sub: `+${formatNumber(heroStats.weaponDamage)} wpn`,
                    subClass: 'text-[#B45309]',
                    title: `Plus Healing ${formatNumber(heroStats.plusHealing)} + Weapon DMG ${formatNumber(heroStats.weaponDamage)}${
                      heroStats.healingPowerPct > 0
                        ? ` · +${formatPercent(heroStats.healingPowerPct, 0)} Healing Power`
                        : ''
                    }`,
                  }
                : {
                    label: 'ATK',
                    value: formatNumber(heroStats.attackDamage),
                    valueClass: 'text-red-700',
                    sub: `+${formatNumber(heroStats.weaponDamage)} wpn`,
                    subClass: 'text-[#B45309]',
                    title: `Attack DMG ${formatNumber(heroStats.attackDamage)} + Weapon DMG ${formatNumber(heroStats.weaponDamage)}`,
                  },
            {
              label: 'ARM',
              value: formatNumber(heroStats.armor),
              valueClass: 'text-ink-primary',
              sub: `${formatPercent(heroStats.armorMitigation, 0)} mit`,
              subClass: 'text-[#1D4ED8]',
              title: `Armor ${formatNumber(heroStats.armor)} · ${formatPercent(heroStats.armorMitigation, 1)} Mitigation vs Floor ${refFloor}`,
            },
            {
              label: 'ASPD',
              value: `${heroStats.attackSpeed.toFixed(2)}/s`,
              valueClass: 'text-sky-700',
              sub: 'attack',
              subClass: 'text-ink-muted',
              title: `Attack Speed ${heroStats.attackSpeed.toFixed(2)}/s`,
            },
            {
              label: 'CSPD',
              value: `${heroStats.castingSpeed.toFixed(2)}×`,
              valueClass: 'text-purple-700',
              sub: 'cast',
              subClass: 'text-ink-muted',
              title: `Casting Speed ${heroStats.castingSpeed.toFixed(2)}×`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              title={stat.title}
              className="min-w-0 px-1 py-1.5 text-center rounded-lg bg-[#F4ECDC] border-[1.5px] border-[#C5B597]"
            >
              <div className="text-[9px] font-extrabold uppercase tracking-wide text-ink-secondary leading-tight truncate">
                {stat.label}
              </div>
              <div
                className={`text-xs font-extrabold leading-tight truncate mt-0.5 ${stat.valueClass}`}
              >
                {stat.value}
              </div>
              <div
                className={`text-[9px] font-bold leading-tight truncate ${stat.subClass}`}
              >
                {stat.sub}
              </div>
            </div>
          ))}
        </div>

        {/* Row 3: Compact Sub-Tab Switcher (Overview | Talents | Skins) */}
        <div
          className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EAE0CE] border-2 border-[#1E2436]"
          role="tablist"
          aria-label="Hero details view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'overview'}
            onClick={() => {
              if (subTab !== 'overview') SoundFX.playClick();
              setSubTab('overview');
            }}
            className={`min-h-[38px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              subTab === 'overview'
                ? 'bg-[#FDE68A] text-[#1E2436] border-2 border-[#1E2436] shadow-[0_2px_0_#D97706]'
                : 'text-ink-secondary hover:text-ink-primary border-2 border-transparent'
            }`}
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            Overview
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'talents'}
            onClick={() => {
              if (subTab !== 'talents') SoundFX.playClick();
              setSubTab('talents');
            }}
            className={`relative min-h-[38px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              subTab === 'talents'
                ? 'bg-[#FDE68A] text-[#1E2436] border-2 border-[#1E2436] shadow-[0_2px_0_#D97706]'
                : 'text-ink-secondary hover:text-ink-primary border-2 border-transparent'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Talents</span>
            {selectedUnspentPoints > 0 && (
              <span className="rounded-full bg-amber-500 border border-[#1E2436] text-white px-1.5 py-0.5 text-[10px] font-extrabold leading-none tabular-nums">
                +{selectedUnspentPoints}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'skins'}
            onClick={() => {
              if (subTab !== 'skins') SoundFX.playClick();
              setSubTab('skins');
            }}
            className={`min-h-[38px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
              subTab === 'skins'
                ? 'bg-[#FDE68A] text-[#1E2436] border-2 border-[#1E2436] shadow-[0_2px_0_#D97706]'
                : 'text-ink-secondary hover:text-ink-primary border-2 border-transparent'
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            Skins
          </button>
        </div>
      </section>

      {/* =====================================================================
          SUB-TAB CONTENT
         ===================================================================== */}
      {subTab === 'talents' ? (
        <div key={`talents-${selectedHeroId}`} className="anim-tab-enter">
          <TalentTreeView
            heroId={selectedHeroId}
            save={save}
            onSwitchBranch={onSwitchHeroBranch}
            onAllocateTalent={onAllocateTalent}
            onDeallocateTalent={onDeallocateTalent}
            onResetTalents={onResetTalents}
          />
        </div>
      ) : subTab === 'skins' ? (
        <div key={`skins-${selectedHeroId}`} className="anim-tab-enter space-y-3">
          {/* 1. Hero Wardrobe Showcase */}
          <section
            aria-label={`${heroDef.name} skins`}
            className="rpg-card p-3 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                {heroDef.name}&apos;s Skins
              </h3>
              <span
                className={`cel-badge rounded-full px-2 py-0.5 text-[10px] inline-flex items-center gap-1 ${SKIN_THEMES[activeSkin].badgeClass}`}
              >
                <SkinThemeIcon skinId={activeSkin} className="h-3 w-3" />
                {activeSkinDef.name}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {heroSkins.map((skin) => {
                const isEquipped = skin.id === activeSkin;
                const themeMeta = SKIN_THEMES[skin.id];
                const pedestalStyle = PEDESTAL_THEME_STYLES[skin.id];
                const cardSpriteKey = `${selectedHeroId}:${skin.id}`;

                return (
                  <button
                    key={skin.id}
                    type="button"
                    aria-pressed={isEquipped}
                    onClick={() => {
                      SoundFX.playClick();
                      onSetHeroSkin(selectedHeroId, skin.id);
                    }}
                    className={`rounded-xl border-2 p-2 flex flex-col items-center gap-1.5 transition-all active:translate-y-[2px] ${
                      isEquipped
                        ? 'bg-[#FEF3C7] border-[#1E2436] shadow-[0_3.5px_0_#D97706] -translate-y-0.5'
                        : 'bg-[#FFFDF8] border-[#1E2436]/80 hover:border-[#1E2436] shadow-[0_2.5px_0_#CBBDA4]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1">
                      <span
                        className={`cel-badge rounded-full px-1.5 py-0.5 text-[9px] leading-none inline-flex items-center gap-0.5 ${themeMeta.badgeClass}`}
                      >
                        <SkinThemeIcon skinId={skin.id} className="h-2.5 w-2.5" />
                        {themeMeta.shortLabel}
                      </span>
                      {isEquipped && (
                        <span
                          className="h-4 w-4 rounded-full bg-emerald-500 border border-[#1E2436] text-white inline-flex items-center justify-center shrink-0"
                          aria-label="Equipped"
                        >
                          <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>

                    {/* Themed Miniature Pedestal */}
                    <div
                      className={`relative w-full h-[108px] sm:h-[120px] rounded-xl border-[1.5px] border-[#1E2436] ${pedestalStyle.containerBg} flex items-end justify-center overflow-hidden`}
                    >
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-x-2 top-2 bottom-3.5 rounded-t-full border-[1.5px] ${pedestalStyle.archClass}`}
                      />
                      <div
                        aria-hidden="true"
                        className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 w-[74%] h-[14px] rounded-full border-[1.5px] border-[#1E2436] ${pedestalStyle.baseClass}`}
                      >
                        <div
                          className={`absolute inset-x-[2px] top-[1.5px] bottom-[3px] rounded-full border-b ${pedestalStyle.topClass}`}
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-[8px] left-1/2 -translate-x-1/2 w-[52%] h-[6px] rounded-full bg-[#1E2436]/25"
                      />

                      {!failedSprites[cardSpriteKey] ? (
                        <img
                          src={skin.spritePath}
                          alt={`${heroDef.name} — ${skin.name}`}
                          width={256}
                          height={256}
                          onError={() =>
                            setFailedSprites((prev) =>
                              prev[cardSpriteKey]
                                ? prev
                                : { ...prev, [cardSpriteKey]: true },
                            )
                          }
                          className="relative z-10 h-[100px] sm:h-[112px] w-full object-contain select-none pointer-events-none mb-0.5"
                          style={{
                            filter: 'drop-shadow(0 2px 0 rgba(30, 36, 54, 0.22))',
                          }}
                        />
                      ) : (
                        <div className="relative z-10 mb-3">
                          <HeroPortrait
                            heroId={selectedHeroId}
                            skinId={skin.id}
                            size="md"
                            shape="rounded"
                            active={isEquipped}
                          />
                        </div>
                      )}
                    </div>

                    <span className="text-[11px] font-extrabold leading-tight text-center text-ink-primary line-clamp-2 min-h-[28px] flex items-center">
                      {skin.name}
                    </span>

                    <span
                      className={`text-[9px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full border leading-none ${
                        isEquipped
                          ? 'bg-emerald-100 border-[#1E2436] text-emerald-900'
                          : 'bg-[#EFE6D5] border-[#B5A488] text-ink-secondary'
                      }`}
                    >
                      {isEquipped ? 'Equipped' : 'Equip'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Skin Detail Strip */}
            <div className="rpg-panel p-2.5 flex items-center gap-3">
              <HeroPortrait
                heroId={selectedHeroId}
                skinId={activeSkin}
                size="md"
                shape="rounded"
                active
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-extrabold text-ink-primary">
                    {activeSkinDef.name}
                  </span>
                  <span
                    className={`cel-badge rounded-full px-1.5 py-0.5 text-[9px] leading-none ${SKIN_THEMES[activeSkin].badgeClass}`}
                  >
                    {SKIN_THEMES[activeSkin].label}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-ink-secondary leading-snug">
                  {activeSkinDef.tagline}
                </p>
              </div>
            </div>
          </section>

          {/* 2. Squad Theme Quick-Apply */}
          <section
            aria-label="Apply theme to full roster"
            className="rpg-card p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                Apply Theme to Full Roster
              </h3>
              <span className="text-[10px] font-semibold text-ink-secondary">
                Dress all 5 heroes in 1 tap
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {HERO_SKIN_IDS.map((themeId) => {
                const theme = SKIN_THEMES[themeId];
                const allMatch = HERO_IDS.every(
                  (id) => (save.heroes[id].activeSkin ?? 'classic') === themeId,
                );

                return (
                  <button
                    key={themeId}
                    type="button"
                    aria-pressed={allMatch}
                    onClick={() => {
                      SoundFX.playClick();
                      onSetAllHeroSkins(themeId);
                    }}
                    className={`rounded-xl border-2 p-2 text-left flex flex-col justify-between gap-1.5 transition-all active:translate-y-[1.5px] ${
                      allMatch
                        ? 'bg-[#FEF3C7] border-[#1E2436] shadow-[0_3px_0_#D97706]'
                        : 'bg-[#FFFDF8] border-[#1E2436]/80 hover:border-[#1E2436] shadow-[0_2px_0_#CBBDA4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`cel-badge rounded-full px-1.5 py-0.5 text-[9px] leading-none inline-flex items-center gap-1 ${theme.badgeClass}`}
                      >
                        <SkinThemeIcon skinId={themeId} className="h-2.5 w-2.5" />
                        {theme.shortLabel}
                      </span>
                      {allMatch && (
                        <Check
                          className="h-3.5 w-3.5 text-emerald-700 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div>
                      <div className="text-[11px] font-extrabold text-ink-primary leading-tight">
                        {theme.label}
                      </div>
                      <p className="text-[10px] font-semibold text-ink-secondary leading-snug mt-0.5">
                        {theme.description}
                      </p>
                    </div>

                    <span
                      className={`self-start text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded-full border leading-none ${
                        allMatch
                          ? 'bg-emerald-100 border-[#1E2436] text-emerald-900'
                          : 'bg-[#EFE6D5] border-[#B5A488] text-ink-secondary'
                      }`}
                    >
                      {allMatch ? 'All 5 Active' : 'Apply All'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div key={`overview-${selectedHeroId}`} className="anim-tab-enter space-y-3">
          {/* 1. Hero 4-Skill Kit */}
          <section
            aria-label="Hero skill kit"
            className="rpg-card p-3 space-y-2"
          >
            <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
              <Swords className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
              Combat Skill Kit
            </h3>

            <div className="space-y-2">
              {SKILL_SLOTS_ORDER.map(({ slot, badge, badgeClass }) => {
                const skill = heroDef.skills[slot];
                const isUlt = slot === 'ultimate';
                return (
                  <div
                    key={slot}
                    className={`rounded-xl border-[1.5px] p-2.5 space-y-1 ${
                      isUlt
                        ? 'bg-[#FFFBEB] border-[#1E2436] shadow-[0_2.5px_0_#D97706]'
                        : 'rpg-panel'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`cel-badge rounded-md px-1.5 py-0.5 text-[10px] uppercase ${badgeClass}`}
                        >
                          {badge}
                        </span>
                        <span className="text-xs font-extrabold text-ink-primary">
                          {skill.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-ink-secondary tabular-nums">
                        {skill.cooldownSec > 0 && <span>CD {skill.cooldownSec}s</span>}
                        {skill.energyCost && (
                          <span className="inline-flex items-center gap-0.5 text-sky-700 font-extrabold">
                            <Zap className="h-2.5 w-2.5" aria-hidden="true" />
                            {skill.energyCost} Energy
                          </span>
                        )}
                        {skill.scaling === 'attackSpeed' && (
                          <span className="text-sky-700">Scales: AS</span>
                        )}
                        {skill.scaling === 'castingSpeed' && (
                          <span className="text-purple-700">Scales: CS</span>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] font-semibold text-ink-secondary leading-relaxed">
                      {skill.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Active Gear Set Bonuses */}
          {activeSetEntries.length > 0 && (
            <section
              aria-label="Active gear set bonuses"
              className="rpg-card p-3 space-y-2"
            >
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#92400E] flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                Gear Set Bonuses
              </h3>
              <div className="space-y-2">
                {activeSetEntries.map(({ setDef, count }) => (
                  <div
                    key={setDef.id}
                    className="rpg-panel p-2.5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-extrabold text-ink-primary">
                        <SetCrestIcon setId={setDef.id} size={22} />
                        {setDef.name}
                      </span>
                      <span className="cel-badge rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-[#78350F] tabular-nums">
                        {count} / 3
                      </span>
                    </div>
                    <p
                      className={`text-[11px] leading-snug ${
                        count >= 2
                          ? 'text-emerald-800 font-extrabold'
                          : 'text-ink-muted font-semibold'
                      }`}
                    >
                      {count >= 2 && (
                        <Check className="inline h-3 w-3 mr-1 text-emerald-600" aria-hidden="true" />
                      )}
                      (2/3) {setDef.bonus2Description}
                    </p>
                    <p
                      className={`text-[11px] leading-snug ${
                        count >= 3
                          ? 'text-[#92400E] font-extrabold'
                          : 'text-ink-muted font-semibold'
                      }`}
                    >
                      {count >= 3 && (
                        <Check className="inline h-3 w-3 mr-1 text-[#D97706]" aria-hidden="true" />
                      )}
                      (3/3) {setDef.bonus3Description}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
