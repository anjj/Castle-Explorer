import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  FlaskConical,
  Lock,
  Shield,
  Sparkles,
  Swords,
  UserMinus,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import {
  HERO_LIST,
  HEROES_BY_ID,
  POTION_LIST,
  getFloorDepthInfo,
} from '../../data';
import {
  computePartyGearScore,
  computePartyStats,
  formatNumber,
  getFloorType,
  getGearReq,
  getPotionCharges,
  getUnlockedPotions,
  getWingName,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import { HeroPortrait, PotionArtIcon } from '../shared/GameArt';
import type {
  BranchId,
  FormationPos,
  HeroId,
  PotionId,
  SaveDataV1,
} from '../../types/game';

export interface PreBattleModalProps {
  floor: number;
  save: SaveDataV1;
  onClose: () => void;
  onStartCombat: (floor: number) => void;
  onToggleHeroInParty: (heroId: HeroId) => void;
  onSwitchHeroBranch: (heroId: HeroId, branch: BranchId) => void;
  onSetHeroFormation: (heroId: HeroId, pos: FormationPos) => void;
  onSetPartyPotions: (potions: [PotionId, PotionId | null]) => void;
  onSetCombatToggles: (patch: {
    autoUltimate?: boolean;
    autoPotion?: boolean;
    autoPotionThreshold?: number;
    autoPlay?: boolean;
  }) => void;
}

const ROW_LABELS: readonly string[] = ['Frontline', 'Midline', 'Backline'];

export function PreBattleModal({
  floor,
  save,
  onClose,
  onStartCombat,
  onToggleHeroInParty,
  onSwitchHeroBranch,
  onSetHeroFormation,
  onSetPartyPotions,
  onSetCombatToggles,
}: PreBattleModalProps) {
  const [selectedForGrid, setSelectedForGrid] = useState<HeroId | null>(
    save.party.activeHeroIds[0] ?? null,
  );

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const effectiveSelectedHero: HeroId | null =
    selectedForGrid && save.party.activeHeroIds.includes(selectedForGrid)
      ? selectedForGrid
      : (save.party.activeHeroIds[0] ?? null);

  const evolution = save.progression.evolution ?? 0;
  const floorType = getFloorType(floor);
  const totalMobs = floorType === 'boss' ? 100 : 75;
  const wingName = getWingName(floor);
  const depthInfo = getFloorDepthInfo(floor);
  const gearReq = getGearReq(floor, evolution);
  const partyGS = computePartyGearScore(save);
  const heroStatsById = useMemo(
    () => computePartyStats(save, floor, evolution),
    [save, floor, evolution],
  );
  const ratio = gearReq > 0 ? partyGS / gearReq : 1;

  const unlockedPotions = getUnlockedPotions(save.castle.alchemyLevel);
  const potionCharges = getPotionCharges(save.castle.alchemyLevel);
  const autoPotionUnlocked = save.castle.alchemyLevel >= 2;

  const [slot0, slot1] = save.party.potions;

  const handleSelectPotionSlot = (slotIdx: 0 | 1, potionId: PotionId | null) => {
    SoundFX.playClick();
    if (slotIdx === 0) {
      if (!potionId) return;
      const nextSlot1 = slot1 === potionId ? null : slot1;
      onSetPartyPotions([potionId, nextSlot1]);
    } else {
      if (potionId === slot0) return;
      onSetPartyPotions([slot0, potionId]);
    }
  };

  const handleTileClick = (row: 0 | 1 | 2, col: 0 | 1 | 2) => {
    SoundFX.playClick();
    const occupant = save.party.activeHeroIds.find((id) => {
      const p = save.party.formation[id];
      return p.row === row && p.col === col;
    });

    if (occupant) {
      if (effectiveSelectedHero && effectiveSelectedHero !== occupant) {
        onSetHeroFormation(effectiveSelectedHero, { row, col });
        setSelectedForGrid(occupant);
      } else {
        setSelectedForGrid(occupant);
      }
      return;
    }

    if (effectiveSelectedHero) {
      onSetHeroFormation(effectiveSelectedHero, { row, col });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A140C]/65 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-battle-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="anim-pop-in w-full max-w-[500px] max-h-[92dvh] flex flex-col rounded-2xl bg-[#FFFDF8] border-2 border-[#1E2436] shadow-[0_6px_0_#1E2436,0_22px_50px_rgba(30,24,14,0.4)] overflow-hidden text-ink-primary">
        {/* Sunlit Cel-Shaded Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1E2436] bg-[#F4ECDC]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="pre-battle-title"
                className="font-display text-base font-extrabold text-ink-primary"
              >
                Prepare Expedition — Floor {floor}
              </h2>
              {evolution > 0 && (
                <span
                  title={`Dungeon Evolution +${evolution}`}
                  className="cel-badge rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[10px] text-[#6B21A8] tabular-nums"
                >
                  +{evolution}
                </span>
              )}
              {floorType === 'boss' && (
                <span className="cel-badge gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] uppercase text-rose-900">
                  <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  Great Boss
                </span>
              )}
              {floorType === 'vanguard' && (
                <span className="cel-badge rounded-full bg-purple-100 px-2 py-0.5 text-[10px] uppercase text-purple-900">
                  Vanguard
                </span>
              )}
            </div>
            <p className="text-xs text-ink-secondary mt-0.5 tabular-nums font-bold">
              {wingName} · 3:00 · {totalMobs} Mobs · GS{' '}
              <span
                className={
                  ratio >= 1
                    ? 'text-emerald-700 font-extrabold'
                    : ratio >= 0.8
                      ? 'text-amber-700 font-extrabold'
                      : 'text-red-700 font-extrabold'
                }
              >
                {formatNumber(partyGS)}
              </span>{' '}
              / {formatNumber(gearReq)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preparation modal"
            className="rpg-btn-stone min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-ink-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-4 bg-[#FAF5EA]">
          {/* 1. Party Selector (4 of 5 Heroes) + Quick Branch Switch */}
          <section aria-label="Party roster">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-primary">
                Active Party (4 / 5 Heroes)
              </h3>
              <span className="text-[11px] text-ink-secondary font-semibold">
                Tap hero to swap · A/B spec
              </span>
            </div>

            <div className="space-y-1.5">
              {HERO_LIST.map((hero) => {
                const isActive = save.party.activeHeroIds.includes(hero.id);
                const heroState = save.heroes[hero.id];
                const activeBranchMeta = hero.branches[heroState.activeBranch];
                const heroGS = heroStatsById[hero.id].gearScore;

                return (
                  <div
                    key={hero.id}
                    className={`flex items-center justify-between gap-1.5 sm:gap-2 rounded-xl border-2 px-2 sm:px-2.5 py-1.5 transition-all ${
                      isActive
                        ? 'bg-[#FFFDF8] border-[#1E2436] shadow-[0_2.5px_0_#CBBDA4]'
                        : 'bg-[#F0E7D5] border-[#C5B597] opacity-80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        onToggleHeroInParty(hero.id);
                      }}
                      aria-label={
                        isActive
                          ? `Swap ${hero.name} (GS ${formatNumber(heroGS)}) out of active party`
                          : `Add ${hero.name} (GS ${formatNumber(heroGS)}) to active party`
                      }
                      className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 min-h-[46px] text-left"
                    >
                      <HeroPortrait
                        heroId={hero.id}
                        skinId={heroState.activeSkin ?? 'classic'}
                        size="sm"
                        shape="rounded"
                        active={isActive}
                        dimmed={!isActive}
                        showRolePip
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col items-start gap-0.5 min-[440px]:flex-row min-[440px]:items-center min-[440px]:gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-ink-primary leading-tight truncate min-w-0 max-w-full">
                            {hero.name}
                          </span>
                          <span
                            title={`${hero.name} Gear Score: ${heroGS.toLocaleString()}`}
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums whitespace-nowrap ${
                              isActive
                                ? 'cel-badge bg-[#F4ECDC] text-ink-primary'
                                : 'inline-flex items-center border-[1.5px] border-[#B8A789] bg-[#E7DCC7] font-extrabold text-ink-secondary'
                            }`}
                          >
                            GS {formatNumber(heroGS)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] mt-1 leading-tight truncate">
                          {isActive ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-extrabold shrink-0">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              In Party
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-ink-secondary font-semibold shrink-0">
                              <UserPlus className="h-3 w-3" aria-hidden="true" />
                              Bench
                            </span>
                          )}
                          <span className="text-ink-muted">·</span>
                          <span className="font-bold text-ink-secondary truncate">
                            {hero.roleLabel}
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Quick Branch A/B Switcher */}
                    <div
                      className="flex items-center gap-1 shrink-0"
                      title={`Active Spec: ${activeBranchMeta.name} (${activeBranchMeta.subtitle})`}
                    >
                      {(['A', 'B'] as const).map((br) => {
                        const selected = heroState.activeBranch === br;
                        return (
                          <button
                            key={br}
                            type="button"
                            onClick={() => {
                              SoundFX.playClick();
                              onSwitchHeroBranch(hero.id, br);
                            }}
                            aria-label={`Switch ${hero.name} to Branch ${br}: ${hero.branches[br].name}`}
                            aria-pressed={selected}
                            className={`min-h-[36px] px-1.5 rounded-lg text-[10px] font-extrabold border-2 whitespace-nowrap transition-all ${
                              selected
                                ? 'bg-amber-100 border-[#1E2436] text-[#78350F] shadow-[0_2px_0_#D97706]'
                                : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                            }`}
                          >
                            {br}: {hero.branches[br].name.slice(0, 4)}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          onToggleHeroInParty(hero.id);
                        }}
                        aria-label={isActive ? `Bench ${hero.name}` : `Deploy ${hero.name}`}
                        className={`min-h-[36px] min-w-[36px] rounded-lg border-2 flex items-center justify-center transition-colors ${
                          isActive
                            ? 'bg-emerald-50 border-[#1E2436] text-emerald-800 hover:bg-rose-50 hover:text-red-700'
                            : 'bg-[#FFFDF8] border-[#1E2436] text-ink-secondary hover:text-amber-700'
                        }`}
                      >
                        {isActive ? (
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Interactive 3x3 Tactical Formation Grid (Cel-Shaded Limestone Tiles) */}
          <section aria-label="Tactical 3 by 3 formation">
            <div className="flex items-center justify-between mb-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-primary">
                Tactical Formation (3×3)
              </h3>
              {effectiveSelectedHero && (
                <span className="cel-badge rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-[#78350F]">
                  Selected: {HEROES_BY_ID[effectiveSelectedHero].name}
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-[#E9DEC9] border-2 border-[#1E2436] p-2.5 shadow-[0_4px_0_#CBBDA4]">
              <div className="mb-2 text-center text-[10px] font-extrabold uppercase tracking-wide text-[#5B4B34]">
                {depthInfo.depthBadgeLabel} · {wingName} · 4 Gates (N / S / E / W)
              </div>

              {/* North Gate Badge */}
              <div className="flex justify-center mb-1.5">
                <span
                  aria-label="North Dungeon Gate"
                  title="North Gate (Boss & Wave Entrance)"
                  className="cel-badge rounded-md bg-rose-100 px-2.5 py-0.5 text-[10px] tracking-widest text-rose-900"
                >
                  N
                </span>
              </div>

              {/* West Gate | 3x3 Dungeon Chamber Grid | East Gate */}
              <div className="grid grid-cols-[24px_minmax(0,1fr)_24px] gap-1.5 items-center">
                <div className="flex justify-center">
                  <span
                    aria-label="West Dungeon Gate"
                    title="West Gate Entrance"
                    className="cel-badge h-7 w-6 justify-center rounded-md bg-rose-100 text-[10px] text-rose-900"
                  >
                    W
                  </span>
                </div>

                <div className="space-y-1.5 min-w-0">
                  {([0, 1, 2] as const).map((row) => (
                    <div
                      key={row}
                      className="grid grid-cols-3 gap-1.5 items-center"
                    >
                      {([0, 1, 2] as const).map((col) => {
                        const occupantId = save.party.activeHeroIds.find((id) => {
                          const pos = save.party.formation[id];
                          return pos.row === row && pos.col === col;
                        });
                        const occupant = occupantId ? HEROES_BY_ID[occupantId] : null;
                        const isSelected =
                          occupantId !== undefined &&
                          occupantId === effectiveSelectedHero;

                        return (
                          <button
                            key={`${row}-${col}`}
                            type="button"
                            onClick={() => handleTileClick(row, col)}
                            aria-label={
                              occupant
                                ? `${occupant.name} at ${ROW_LABELS[row]} column ${col + 1}`
                                : `Move ${
                                    effectiveSelectedHero
                                      ? HEROES_BY_ID[effectiveSelectedHero].name
                                      : 'hero'
                                  } to ${ROW_LABELS[row]} column ${col + 1}`
                            }
                            className={`min-h-[60px] rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 px-1 py-1 transition-all active:translate-y-[2px] ${
                              isSelected
                                ? 'bg-[#FEF3C7] border-[#1E2436] ring-2 ring-amber-500 shadow-[0_3px_0_#B45309]'
                                : occupant
                                  ? 'bg-[#FFFDF8] border-[#1E2436] hover:bg-[#FFFBEB] shadow-[0_3px_0_#B5A488]'
                                  : 'bg-[#F5EFE2]/85 border-dashed border-[#8E7D63] hover:border-[#1E2436] hover:bg-[#FEF3C7]/55'
                            }`}
                          >
                            {occupant ? (
                              <>
                                <HeroPortrait
                                  heroId={occupant.id}
                                  skinId={save.heroes[occupant.id]?.activeSkin ?? 'classic'}
                                  size="xs"
                                  shape="circle"
                                  active={isSelected}
                                />
                                <span className="text-[11px] font-extrabold text-ink-primary leading-tight truncate max-w-full">
                                  {occupant.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-[10px] font-bold text-[#7A684D]">
                                Place
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>

                <div className="flex justify-center">
                  <span
                    aria-label="East Dungeon Gate"
                    title="East Gate Entrance"
                    className="cel-badge h-7 w-6 justify-center rounded-md bg-rose-100 text-[10px] text-rose-900"
                  >
                    E
                  </span>
                </div>
              </div>

              {/* South Gate Badge */}
              <div className="flex justify-center mt-1.5">
                <span
                  aria-label="South Dungeon Gate"
                  title="South Gate Entrance"
                  className="cel-badge rounded-md bg-rose-100 px-2.5 py-0.5 text-[10px] tracking-widest text-rose-900"
                >
                  S
                </span>
              </div>

              <p className="mt-2 text-[11px] text-[#5B4B34] font-bold text-center">
                Tap a hero token to select, then tap any tile to move or swap.
              </p>
            </div>
          </section>

          {/* 3. Potion Belt & Combat Toggles */}
          <section aria-label="Potions and automation" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Potion Belt ({potionCharges} charges / run)
              </h3>
              <span className="text-[11px] font-bold text-ink-secondary">
                Alchemy Lv. {save.castle.alchemyLevel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Slot 1 */}
              <div className="rpg-card p-2.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary block mb-1.5">
                  Slot 1 [Q]
                </span>
                <div className="space-y-1.5">
                  {POTION_LIST.map((pot) => {
                    const unlocked = unlockedPotions.includes(pot.id);
                    const active = slot0 === pot.id;
                    return (
                      <button
                        key={pot.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handleSelectPotionSlot(0, pot.id)}
                        className={`w-full min-h-[40px] px-2 rounded-xl border-2 text-left text-[11px] font-extrabold flex items-center justify-between gap-1.5 transition-all ${
                          active
                            ? 'bg-emerald-50 border-[#1E2436] text-emerald-900 shadow-[0_2px_0_#059669]'
                            : unlocked
                              ? 'bg-[#FFFDF8] border-[#C5B597] text-ink-primary hover:border-[#1E2436]'
                              : 'bg-[#EFE6D5] border-[#D4C5AA] text-ink-muted cursor-not-allowed opacity-70'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <PotionArtIcon potionId={pot.id} size={20} />
                          <span className="truncate">
                            {pot.name.replace(' Potion', '')}
                          </span>
                        </span>
                        {!unlocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] text-ink-muted shrink-0">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            Lv.{pot.unlockAlchemyLevel}
                          </span>
                        ) : active ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Slot 2 */}
              <div className="rpg-card p-2.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary block mb-1.5">
                  Slot 2 [E]
                </span>
                <div className="space-y-1.5">
                  {POTION_LIST.map((pot) => {
                    const unlocked = unlockedPotions.includes(pot.id);
                    const usedInSlot0 = slot0 === pot.id;
                    const active = slot1 === pot.id;
                    return (
                      <button
                        key={pot.id}
                        type="button"
                        disabled={!unlocked || usedInSlot0}
                        onClick={() =>
                          handleSelectPotionSlot(1, active ? null : pot.id)
                        }
                        className={`w-full min-h-[40px] px-2 rounded-xl border-2 text-left text-[11px] font-extrabold flex items-center justify-between gap-1.5 transition-all ${
                          active
                            ? 'bg-sky-50 border-[#1E2436] text-sky-900 shadow-[0_2px_0_#0284C7]'
                            : unlocked && !usedInSlot0
                              ? 'bg-[#FFFDF8] border-[#C5B597] text-ink-primary hover:border-[#1E2436]'
                              : 'bg-[#EFE6D5] border-[#D4C5AA] text-ink-muted cursor-not-allowed opacity-70'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <PotionArtIcon potionId={pot.id} size={20} />
                          <span className="truncate">
                            {pot.name.replace(' Potion', '')}
                          </span>
                        </span>
                        {!unlocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] text-ink-muted shrink-0">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            Lv.{pot.unlockAlchemyLevel}
                          </span>
                        ) : usedInSlot0 ? (
                          <span className="text-[9px] text-ink-muted shrink-0">
                            Slot 1
                          </span>
                        ) : active ? (
                          <Check className="h-3.5 w-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Auto-Ult & Auto-Potion Toggles */}
            <div className="rpg-card p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={save.party.autoUltimate}
                  onClick={() => {
                    SoundFX.playClick();
                    onSetCombatToggles({ autoUltimate: !save.party.autoUltimate });
                  }}
                  className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold flex items-center justify-between gap-2 transition-all ${
                    save.party.autoUltimate
                      ? 'bg-sky-100 border-[#1E2436] text-sky-900 shadow-[0_2.5px_0_#0284C7]'
                      : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
                    Auto-Ult
                  </span>
                  <span className="text-[10px] uppercase">
                    {save.party.autoUltimate ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPotionUnlocked && save.party.autoPotion}
                  disabled={!autoPotionUnlocked}
                  onClick={() => {
                    SoundFX.playClick();
                    onSetCombatToggles({ autoPotion: !save.party.autoPotion });
                  }}
                  className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold flex items-center justify-between gap-2 transition-all ${
                    !autoPotionUnlocked
                      ? 'bg-[#EFE6D5] border-[#D4C5AA] text-ink-muted cursor-not-allowed'
                      : save.party.autoPotion
                        ? 'bg-emerald-100 border-[#1E2436] text-emerald-900 shadow-[0_2.5px_0_#059669]'
                        : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {autoPotionUnlocked ? (
                      <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                    )}
                    Auto-Pot
                  </span>
                  <span className="text-[10px] uppercase">
                    {!autoPotionUnlocked
                      ? 'Lv.2'
                      : save.party.autoPotion
                        ? 'ON'
                        : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Auto-Play (10s Auto-Advance until Defeat) */}
              <button
                type="button"
                role="switch"
                aria-checked={save.party.autoPlay}
                onClick={() => {
                  SoundFX.playClick();
                  onSetCombatToggles({ autoPlay: !save.party.autoPlay });
                }}
                className={`w-full min-h-[46px] rounded-xl border-2 px-3 py-2 text-xs font-extrabold flex items-center justify-between gap-2 transition-all ${
                  save.party.autoPlay
                    ? 'bg-amber-100 border-[#1E2436] text-amber-950 shadow-[0_2.5px_0_#D97706]'
                    : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                }`}
              >
                <span className="flex flex-col items-start leading-tight text-left min-w-0">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                    Auto-Play
                  </span>
                  <span className="text-[10px] font-semibold text-ink-secondary truncate max-w-full">
                    Next floor in 10s after victory (stops on defeat)
                  </span>
                </span>
                <span
                  className={`cel-badge rounded-md px-2 py-0.5 text-[10px] uppercase shrink-0 ${
                    save.party.autoPlay
                      ? 'bg-emerald-200 text-emerald-950'
                      : 'bg-[#EAE0CE] text-ink-secondary'
                  }`}
                >
                  {save.party.autoPlay ? 'ON' : 'OFF'}
                </span>
              </button>

              {autoPotionUnlocked ? (
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[11px] mb-1 tabular-nums">
                    <label
                      htmlFor="auto-pot-threshold"
                      className="text-ink-secondary font-bold"
                    >
                      Auto-Potion HP Trigger
                    </label>
                    <span className="font-extrabold text-emerald-700">
                      Below {Math.round(save.party.autoPotionThreshold * 100)}% HP
                    </span>
                  </div>
                  <input
                    id="auto-pot-threshold"
                    type="range"
                    min={20}
                    max={75}
                    step={5}
                    value={Math.round(save.party.autoPotionThreshold * 100)}
                    onChange={(e) =>
                      onSetCombatToggles({
                        autoPotionThreshold: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-ink-secondary flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                  Upgrade Alchemy Lab to Lv. 2 to unlock configurable Auto-Potion.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 flex items-center gap-2 px-4 py-3 border-t-2 border-[#1E2436] bg-[#F3EAD8] pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="rpg-btn-stone min-h-[48px] px-4 rounded-xl text-xs font-extrabold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onStartCombat(floor)}
            className="rpg-btn-gold flex-1 min-h-[48px] px-4 rounded-xl text-sm inline-flex items-center justify-center gap-2"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            Enter Dungeon (Floor {floor})
          </button>
        </div>
      </div>
    </div>
  );
}
