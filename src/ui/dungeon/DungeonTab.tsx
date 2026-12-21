import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Gift,
  Lock,
  Package,
  Recycle,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  ACTIVE_RECIPE_DROP_CHANCE,
  DUNGEON_ZONE_LIST,
  EVOLUTION_ENEMY_ATK_BONUS,
  EVOLUTION_ENEMY_HP_BONUS,
  EVOLUTION_GEAR_FLAT_BONUS,
  EVOLUTION_GEAR_PCT_BONUS,
  EVOLUTION_MAX_FLOOR,
  HERO_IDS,
  TALENT_FLOOR_MILESTONES,
  getFloorDepthInfo,
  getSetByBossFloor,
} from '../../data';
import {
  addMaterials,
  canEvolveDungeon,
  computeAllIdleMetrics,
  computeIdleMetrics,
  computePartyGearScore,
  formatDurationShort,
  formatNumber,
  formatPercent,
  formatTime,
  getFloorType,
  getGearReq,
  getOfflineCapHours,
  getWingName,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import {
  DungeonGateBanner,
  MaterialArtIcon,
  SetCrestIcon,
} from '../shared/GameArt';
import type {
  BranchId,
  FormationPos,
  HeroId,
  HeroSkinId,
  PotionId,
  Rarity,
  SaveDataV1,
} from '../../types/game';
import { IdleDioramaCanvas } from './IdleDioramaCanvas';
import { PreBattleModal } from './PreBattleModal';

export interface DungeonTabProps {
  save: SaveDataV1;
  onStartCombat: (floor: number) => void;
  onEvolveDungeonPath: () => { ok: boolean; nextEvolution?: number; error?: string };
  onSetActiveIdleFloor: (floor: number) => void;
  onClaimIdleLoot: () => void;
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

const LIGHT_RARITY_PILLS: Record<Rarity, { label: string; className: string }> = {
  blue: {
    label: 'Blue',
    className: 'bg-blue-50 border-[#1D4ED8] text-[#1D4ED8]',
  },
  epic: {
    label: 'Epic',
    className: 'bg-purple-50 border-[#7E22CE] text-[#7E22CE]',
  },
  legendary: {
    label: 'Legendary',
    className: 'bg-amber-50 border-[#B45309] text-[#B45309]',
  },
  mystic: {
    label: 'Mystic',
    className: 'bg-pink-50 border-[#BE185D] text-[#BE185D]',
  },
};

interface ClaimToastItem {
  id: number;
  chips: Array<{ label: string; colorClass: string }>;
}

export function DungeonTab({
  save,
  onStartCombat,
  onEvolveDungeonPath,
  onSetActiveIdleFloor,
  onClaimIdleLoot,
  onToggleHeroInParty,
  onSwitchHeroBranch,
  onSetHeroFormation,
  onSetPartyPotions,
  onSetCombatToggles,
}: DungeonTabProps) {
  const highestCleared = save.progression.highestClearedFloor;
  const evolution = save.progression.evolution ?? 0;
  const canEvolve = canEvolveDungeon(save);
  const nextPushFloor = Math.min(EVOLUTION_MAX_FLOOR, highestCleared + 1);

  // Optional replay override (null means default Active Push floor N+1)
  const [replayFloor, setReplayFloor] = useState<number | null>(null);
  // Optional locked-zone peek floor so players can inspect deeper 10-floor dungeon styles
  const [peekFloor, setPeekFloor] = useState<number | null>(null);
  const [preBattleOpen, setPreBattleOpen] = useState(false);
  const [evolveModalOpen, setEvolveModalOpen] = useState(false);
  const [claimToast, setClaimToast] = useState<ClaimToastItem | null>(null);
  const claimToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (claimToastTimerRef.current !== null) {
        window.clearTimeout(claimToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!evolveModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        SoundFX.playClick();
        setEvolveModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evolveModalOpen]);

  const isPeekingLocked = peekFloor !== null && peekFloor > nextPushFloor;

  const selectedActiveFloor = isPeekingLocked
    ? peekFloor
    : replayFloor !== null && replayFloor >= 1 && replayFloor <= highestCleared
      ? replayFloor
      : nextPushFloor;

  const depthInfo = getFloorDepthInfo(selectedActiveFloor);
  const activeZone = depthInfo.zone;
  const pushDepthInfo = getFloorDepthInfo(nextPushFloor);
  const cycleBaseFloor = (pushDepthInfo.cycle - 1) * 50;

  const isFirstClearTarget =
    !isPeekingLocked && selectedActiveFloor > highestCleared;
  const activeFloorType = getFloorType(selectedActiveFloor);
  const activeWingName = getWingName(selectedActiveFloor);
  const activeGearReq = getGearReq(selectedActiveFloor, evolution);
  const partyGS = computePartyGearScore(save);
  const gsRatio = activeGearReq > 0 ? partyGS / activeGearReq : 1;

  const trafficLight = isPeekingLocked
    ? {
        label: 'Locked',
        bannerBadgeClass: 'bg-[#F1F5F9] text-ink-secondary',
        barClass: 'bg-slate-400',
        textClass: 'text-ink-secondary',
      }
    : gsRatio >= 1
      ? {
          label: 'Ready',
          bannerBadgeClass: 'bg-[#ECFDF5] text-emerald-800',
          barClass: 'bg-emerald-500',
          textClass: 'text-emerald-700',
        }
      : gsRatio >= 0.8
        ? {
            label: 'Caution',
            bannerBadgeClass: 'bg-[#FFFBEB] text-amber-900',
            barClass: 'bg-amber-500',
            textClass: 'text-amber-700',
          }
        : {
            label: 'Undergeared',
            bannerBadgeClass: 'bg-[#FEF2F2] text-red-800',
            barClass: 'bg-red-600',
            textClass: 'text-red-700',
          };

  const grantsTalentPoint =
    isFirstClearTarget &&
    evolution === 0 &&
    TALENT_FLOOR_MILESTONES.includes(selectedActiveFloor);
  const activeBossSet =
    activeFloorType === 'boss' ? getSetByBossFloor(selectedActiveFloor) : null;
  const activeBossSetUnlocked = activeBossSet
    ? save.progression.unlockedSetRecipes.includes(activeBossSet.id)
    : false;
  const activeBossPity = activeBossSet
    ? Math.round(save.progression.recipePity[activeBossSet.id] ?? 0)
    : 0;

  const clearedBossFloors = useMemo(() => {
    const bosses: number[] = [];
    for (let f = 10; f <= highestCleared; f += 10) {
      bosses.push(f);
    }
    return bosses;
  }, [highestCleared]);

  const allIdleMetrics = useMemo(
    () =>
      computeAllIdleMetrics(
        partyGS,
        highestCleared,
        save.castle.vaultLevel,
        evolution,
      ),
    [partyGS, highestCleared, save.castle.vaultLevel, evolution],
  );
  const sweetSpotMetrics = useMemo(
    () => allIdleMetrics.find((m) => m.isSweetSpot) ?? null,
    [allIdleMetrics],
  );

  const idleFloor = save.progression.activeIdleFloor;
  const idleUnlocked = highestCleared >= 1 && idleFloor >= 1;
  const currentIdleMetrics = useMemo(() => {
    if (!idleUnlocked) return null;
    return (
      allIdleMetrics.find((m) => m.floor === idleFloor) ??
      computeIdleMetrics(partyGS, idleFloor, save.castle.vaultLevel, evolution)
    );
  }, [
    idleUnlocked,
    allIdleMetrics,
    idleFloor,
    partyGS,
    save.castle.vaultLevel,
    evolution,
  ]);

  const idleFloorType = idleUnlocked ? getFloorType(idleFloor) : 'standard';
  const idleWingName = idleUnlocked ? getWingName(idleFloor) : '';
  const idleBossSet =
    idleUnlocked && idleFloorType === 'boss'
      ? getSetByBossFloor(idleFloor)
      : null;
  const idleBossUnlocked = idleBossSet
    ? save.progression.unlockedSetRecipes.includes(idleBossSet.id)
    : false;
  const idleBossPity = idleBossSet
    ? Math.round(save.progression.recipePity[idleBossSet.id] ?? 0)
    : 0;

  const idleProgressPct = currentIdleMetrics
    ? Math.min(
        100,
        (save.progression.idleAccumulatorSec /
          currentIdleMetrics.clearTimeSec) *
          100,
      )
    : 0;

  const pending = save.pendingIdleLoot;
  const totalPendingMats = addMaterials(
    pending.materials,
    pending.autoSalvagedMaterials,
  );
  const hasPendingLoot =
    pending.clears > 0 ||
    pending.items.length > 0 ||
    totalPendingMats.ironShards > 0 ||
    totalPendingMats.arcaneDust > 0 ||
    totalPendingMats.starCores > 0 ||
    totalPendingMats.bossEssence > 0;

  const pendingRarityCounts = useMemo(() => {
    const counts: Record<Rarity, number> = {
      blue: 0,
      epic: 0,
      legendary: 0,
      mystic: 0,
    };
    for (const item of pending.items) {
      counts[item.rarity] += 1;
    }
    return counts;
  }, [pending.items]);

  const offlineCapHours = getOfflineCapHours(save.castle.vaultLevel);

  const heroSkins = useMemo<Partial<Record<HeroId, HeroSkinId>>>(() => {
    const skins: Partial<Record<HeroId, HeroSkinId>> = {};
    for (const heroId of HERO_IDS) {
      skins[heroId] = save.heroes[heroId]?.activeSkin ?? 'classic';
    }
    return skins;
  }, [save.heroes]);

  const handleSelectZoneTab = (zoneIdx: number) => {
    SoundFX.playClick();
    const zoneStart = cycleBaseFloor + zoneIdx * 10 + 1;
    const zoneEnd = zoneStart + 9;

    if (nextPushFloor >= zoneStart && nextPushFloor <= zoneEnd) {
      setPeekFloor(null);
      setReplayFloor(null);
      return;
    }

    if (zoneEnd <= highestCleared) {
      setPeekFloor(null);
      setReplayFloor(zoneEnd);
      return;
    }

    if (zoneStart <= highestCleared) {
      setPeekFloor(null);
      setReplayFloor(highestCleared);
      return;
    }

    setReplayFloor(null);
    setPeekFloor(zoneStart);
  };

  const handleSelectZoneFloorNode = (targetFloor: number) => {
    SoundFX.playClick();
    if (targetFloor === nextPushFloor) {
      setPeekFloor(null);
      setReplayFloor(null);
    } else if (targetFloor <= highestCleared) {
      setPeekFloor(null);
      setReplayFloor(targetFloor);
    } else {
      setReplayFloor(null);
      setPeekFloor(targetFloor);
    }
  };

  const handleSelectIdleFloor = (targetFloor: number) => {
    if (targetFloor !== idleFloor) {
      SoundFX.playClick();
      onSetActiveIdleFloor(targetFloor);
    }
  };

  const handleClaimAll = () => {
    if (!hasPendingLoot) return;

    const chips: Array<{ label: string; colorClass: string }> = [];
    if (totalPendingMats.ironShards > 0) {
      chips.push({
        label: `+${formatNumber(totalPendingMats.ironShards)} Iron`,
        colorClass: 'bg-[#F1F5F9] text-[#1E2436]',
      });
    }
    if (totalPendingMats.arcaneDust > 0) {
      chips.push({
        label: `+${formatNumber(totalPendingMats.arcaneDust)} Dust`,
        colorClass: 'bg-[#FAF5FF] text-[#6B21A8]',
      });
    }
    if (totalPendingMats.starCores > 0) {
      chips.push({
        label: `+${formatNumber(totalPendingMats.starCores)} Cores`,
        colorClass: 'bg-[#EFF6FF] text-[#1D4ED8]',
      });
    }
    if (totalPendingMats.bossEssence > 0) {
      chips.push({
        label: `+${formatNumber(totalPendingMats.bossEssence)} Essence`,
        colorClass: 'bg-[#FFFBEB] text-[#92400E]',
      });
    }
    if (pending.items.length > 0) {
      chips.push({
        label: `+${pending.items.length} Gear!`,
        colorClass: 'bg-emerald-100 text-emerald-900',
      });
    }

    SoundFX.playClaimLoot();
    onClaimIdleLoot();

    if (chips.length > 0) {
      setClaimToast({ id: Date.now(), chips });
      if (claimToastTimerRef.current !== null) {
        window.clearTimeout(claimToastTimerRef.current);
      }
      claimToastTimerRef.current = window.setTimeout(() => {
        setClaimToast(null);
      }, 1250);
    }
  };

  const zoneFloors = useMemo(
    () =>
      Array.from({ length: 10 }, (_, idx) => depthInfo.zoneStartFloor + idx),
    [depthInfo.zoneStartFloor],
  );

  return (
    <div className="space-y-2.5 pb-1">
      {/* =====================================================================
          TOP CARD — ACTIVE PUSH / BOSS REPLAY (Dark Torchlit Dungeon Banner + Light UI)
         ===================================================================== */}
      <section
        aria-label="Active Dungeon Push"
        className="rpg-card overflow-hidden"
      >
        <DungeonGateBanner
          floor={selectedActiveFloor}
          evolution={evolution}
          wingName={activeWingName}
          subtitle={
            isPeekingLocked
              ? `${activeZone.tagline} · Clear F${selectedActiveFloor - 1} to unlock`
              : isFirstClearTarget
                ? activeZone.tagline
                : `${activeZone.tagline} · Replay`
          }
          priority="high"
          heightClass="h-28 sm:h-32"
          className="rounded-none rounded-t-[14px] border-0 border-b-2 border-[#1E2436] shadow-none"
          badge={
            <span
              className={`cel-badge gap-1 rounded-full px-2.5 py-1 text-[11px] tabular-nums ${trafficLight.bannerBadgeClass}`}
            >
              {isPeekingLocked ? (
                <Lock className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Shield className="h-3 w-3" aria-hidden="true" />
              )}
              {isPeekingLocked
                ? 'Preview'
                : `${trafficLight.label} (${Math.round(gsRatio * 100)}%)`}
            </span>
          }
        >
          {activeFloorType === 'standard' && (
            <span className="cel-badge shrink-0 rounded-full bg-[#FFFDF8] px-2.5 py-0.5 text-[10px] uppercase text-ink-primary">
              Standard
            </span>
          )}
          {activeFloorType === 'vanguard' && (
            <span className="cel-badge shrink-0 rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] uppercase text-purple-900">
              Vanguard ×5
            </span>
          )}
          {activeFloorType === 'boss' && (
            <span className="cel-badge shrink-0 gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] uppercase text-rose-900">
              <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
              Great Boss ×10
            </span>
          )}
        </DungeonGateBanner>

        {/* Collapsible 5-Zone Dungeon Depths Drawer (collapsed by default via native <details>) */}
        <details className="dungeon-depths-disclosure bg-[#F4ECDC] border-b border-[#D8CBB3]">
          <summary
            onClick={() => SoundFX.playClick()}
            className="cursor-pointer select-none px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[#EFE5D2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
          >
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary min-w-0">
              <ChevronDown
                className="disclosure-chevron h-3.5 w-3.5 text-[#B45309] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">Dungeon Depths</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFDF8] border border-[#C5B597] px-1.5 py-0.5 text-[9px] font-extrabold text-ink-primary normal-case tracking-normal shrink-0">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeZone.ui.accentHex }}
                  aria-hidden="true"
                />
                Depth {activeZone.depthRoman} · {activeZone.canonicalName}
              </span>
            </span>
            <span className="text-[10px] font-extrabold text-[#92400E] tabular-nums shrink-0">
              F{depthInfo.zoneStartFloor}–F{depthInfo.zoneEndFloor}
            </span>
          </summary>

          <div className="px-3 pt-0.5 pb-2.5">
            <div
              className="grid grid-cols-5 gap-1"
              role="tablist"
              aria-label="Dungeon 10-level depth zones"
            >
              {DUNGEON_ZONE_LIST.map((z, idx) => {
                const zStart = cycleBaseFloor + idx * 10 + 1;
                const zEnd = zStart + 9;
                const isSelectedZone = activeZone.id === z.id;
                const isUnlockedZone = nextPushFloor >= zStart;
                const isClearedZone = highestCleared >= zEnd;

                return (
                  <button
                    key={z.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelectedZone}
                    onClick={() => handleSelectZoneTab(idx)}
                    title={`${z.canonicalName} (Floors ${zStart}–${zEnd}) — ${z.tagline}`}
                    className={`relative rounded-lg px-1 py-1.5 text-center border-2 transition-all active:translate-y-[1px] ${
                      isSelectedZone
                        ? 'bg-[#FFFDF8] border-[#1E2436] text-ink-primary shadow-[0_2px_0_#D97706]'
                        : isUnlockedZone
                          ? 'bg-[#FAF5EA] border-[#C5B597] text-ink-secondary hover:border-[#1E2436] hover:text-ink-primary'
                          : 'bg-[#EDE3D0]/85 border-[#D4C5AA] text-ink-muted hover:border-[#9C8B70] hover:text-ink-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0 ring-1 ring-[#1E2436]/30"
                        style={{
                          backgroundColor: isUnlockedZone ? z.ui.accentHex : '#94A3B8',
                        }}
                        aria-hidden="true"
                      />
                      <span className="font-display text-[10px] font-extrabold leading-none">
                        {z.depthRoman}
                      </span>
                      {!isUnlockedZone && (
                        <Lock
                          className="h-2.5 w-2.5 text-ink-muted shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {isClearedZone && (
                        <Crown
                          className="h-2.5 w-2.5 text-[#D97706] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-0.5 text-[9px] font-extrabold leading-tight truncate px-0.5">
                      {z.canonicalName.split(' ')[0]}
                    </div>
                    <div className="text-[8px] font-bold tabular-nums opacity-70 leading-none mt-0.5">
                      {zStart}–{zEnd}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 10-Level Floor Descent Nodes inside Active Zone */}
            <div
              className="mt-2 grid grid-cols-10 gap-1"
              aria-label={`Floors ${depthInfo.zoneStartFloor} to ${depthInfo.zoneEndFloor} descent progress`}
            >
              {zoneFloors.map((f) => {
                const fType = getFloorType(f);
                const isCleared = f <= highestCleared;
                const isNextPush = f === nextPushFloor;
                const isSelected = f === selectedActiveFloor;
                const isLocked = f > nextPushFloor;

                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleSelectZoneFloorNode(f)}
                    title={`Floor ${f} (${fType === 'boss' ? 'Great Boss' : fType === 'vanguard' ? 'Vanguard' : 'Standard'})`}
                    className={`h-6 rounded-md border-[1.5px] text-[9px] font-extrabold tabular-nums flex items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-[#FEF3C7] border-[#1E2436] text-[#78350F] shadow-[0_1.5px_0_#D97706] scale-[1.04]'
                        : isCleared
                          ? 'bg-emerald-50 border-emerald-600/60 text-emerald-800 hover:border-[#1E2436]'
                          : isNextPush
                            ? 'bg-amber-50 border-amber-500 text-[#92400E] hover:border-[#1E2436]'
                            : 'bg-[#EAE0CE] border-[#C5B597] text-ink-muted hover:border-[#1E2436] hover:text-ink-primary'
                    }`}
                  >
                    {fType === 'boss' ? (
                      <Crown
                        className={`h-3 w-3 ${
                          isSelected
                            ? 'text-[#B45309]'
                            : isLocked
                              ? 'text-ink-muted'
                              : 'text-[#D97706]'
                        }`}
                        aria-hidden="true"
                      />
                    ) : fType === 'vanguard' ? (
                      <Star
                        className={`h-2.5 w-2.5 ${
                          isSelected
                            ? 'text-[#B45309] fill-[#F59E0B]'
                            : isLocked
                              ? 'text-ink-muted'
                              : 'text-[#7E22CE]'
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      f
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </details>

        {/* Warm Ivory Card Body */}
        <div className="px-3 py-2 space-y-2">
          {evolution > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#1E2436] bg-[#F3E8FF] px-2.5 py-1.5 text-[11px] font-extrabold text-[#6B21A8] tabular-nums">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Evolution +{evolution} · Enemies +
                {Math.round(evolution * EVOLUTION_ENEMY_HP_BONUS * 100)}% HP / +
                {Math.round(evolution * EVOLUTION_ENEMY_ATK_BONUS * 100)}% ATK · +
                {evolution} Gear
              </span>
            </div>
          )}

          {/* Compact Cardless GearReq vs Party GS Slim Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] tabular-nums leading-none">
              <span className="text-ink-secondary font-bold">
                Recommended GS
              </span>
              <span className="font-extrabold">
                <span className={trafficLight.textClass}>
                  {formatNumber(partyGS)}
                </span>{' '}
                <span className="text-ink-muted">/</span>{' '}
                <span className="text-ink-primary">
                  {formatNumber(activeGearReq)} GS
                </span>
              </span>
            </div>
            <div className="cel-bar h-2 w-full rounded-full">
              <div
                className={`h-full rounded-full transition-all duration-300 ${trafficLight.barClass}`}
                style={{ width: `${Math.min(100, Math.round(gsRatio * 100))}%` }}
              />
            </div>
          </div>

          {/* Rewards & Milestone Previews */}
          {(grantsTalentPoint || activeBossSet) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {grantsTalentPoint && (
                <span className="cel-badge gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[11px] text-[#78350F]">
                  <Star className="h-3 w-3 text-[#D97706] fill-[#F59E0B]" aria-hidden="true" />
                  +1 Global Talent Point
                </span>
              )}
              {activeBossSet && (
                <span className="cel-badge gap-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[11px] text-rose-900 tabular-nums">
                  <SetCrestIcon setId={activeBossSet.id} size={15} />
                  {activeBossSetUnlocked
                    ? `${activeBossSet.name} Unlocked · +3 Essence`
                    : `${formatPercent(ACTIVE_RECIPE_DROP_CHANCE)} ${activeBossSet.name} Recipe (Pity ${activeBossPity}%)`}
                </span>
              )}
            </div>
          )}

          {/* Optional Replay Selector */}
          {highestCleared >= 1 && (
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary mr-0.5">
                Target:
              </span>
              {!canEvolve && (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setPeekFloor(null);
                    setReplayFloor(null);
                  }}
                  className={`min-h-[28px] px-2 rounded-lg text-[11px] font-extrabold border-2 transition-all ${
                    !isPeekingLocked && replayFloor === null
                      ? 'bg-amber-100 border-[#1E2436] text-[#78350F] shadow-[0_1.5px_0_#D97706]'
                      : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Push F{nextPushFloor}
                </button>
              )}
              {clearedBossFloors.map((bf) => {
                const isActiveBossTarget =
                  !isPeekingLocked &&
                  (replayFloor === bf || (canEvolve && replayFloor === null && bf === EVOLUTION_MAX_FLOOR));
                return (
                <button
                  key={bf}
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setPeekFloor(null);
                    setReplayFloor(bf);
                  }}
                  className={`min-h-[28px] px-2 rounded-lg text-[11px] font-extrabold border-2 inline-flex items-center gap-1 transition-all ${
                    isActiveBossTarget
                      ? 'bg-rose-100 border-[#1E2436] text-rose-900 shadow-[0_1.5px_0_#DC2626]'
                      : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-rose-800'
                  }`}
                >
                  <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  F{bf}
                </button>
                );
              })}
              {highestCleared >= 1 && !clearedBossFloors.includes(highestCleared) && (
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setPeekFloor(null);
                    setReplayFloor(highestCleared);
                  }}
                  className={`min-h-[28px] px-2 rounded-lg text-[11px] font-extrabold border-2 transition-all ${
                    !isPeekingLocked && replayFloor === highestCleared
                      ? 'bg-sky-100 border-[#1E2436] text-sky-900 shadow-[0_1.5px_0_#0284C7]'
                      : 'bg-[#F4ECDC] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  F{highestCleared}
                </button>
              )}
            </div>
          )}

          {/* Dungeon Evolution Ready Panel (Floor 50 Cleared) */}
          {canEvolve && (
            <div className="rounded-xl border-2 border-[#1E2436] bg-[#F3E8FF] p-3 space-y-2 shadow-[0_3px_0_#7E22CE]">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#581C87]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#7E22CE]" aria-hidden="true" />
                <span>
                  Floor 50 Cleared — Evolve to +{evolution + 1}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-[#4C1D95] leading-snug">
                Reset to F1 (+{evolution + 1}) for harder enemies &amp; +{evolution + 1} evolved gear. All heroes, gear, mats, recipes, talents &amp; castle are kept.
              </p>
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setEvolveModalOpen(true);
                }}
                className="rpg-btn-violet w-full min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Evolve Dungeon → +{evolution + 1}</span>
              </button>
            </div>
          )}

          {/* Primary CTA (or Locked Depth Preview Notice + Return button) */}
          {isPeekingLocked ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#F4ECDC] border-2 border-[#C5B597] text-ink-secondary text-xs font-bold flex items-center gap-2">
                <Lock className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Clear Floor {selectedActiveFloor - 1} to unlock {activeWingName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setPeekFloor(null);
                  setReplayFloor(null);
                }}
                className="rpg-btn-gold min-h-[42px] px-3 rounded-xl text-xs inline-flex items-center gap-1.5 shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Push F{nextPushFloor}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                SoundFX.playClick();
                setPreBattleOpen(true);
              }}
              className="rpg-btn-gold w-full min-h-[42px] rounded-xl text-sm inline-flex items-center justify-center gap-2"
            >
              <Swords className="h-4 w-4" aria-hidden="true" />
              <span>Prepare & Start</span>
            </button>
          )}
        </div>
      </section>

      {/* =====================================================================
          BOTTOM PANEL — COMPACT IDLE EXPEDITION ENGINE (Zero-Scroll Mobile Layout)
         ===================================================================== */}
      <section
        aria-label="Idle Expedition Engine"
        className="rpg-card overflow-hidden"
      >
        {/* Unified Header + Inline Floor Stepper + Quick Jump + Speed Pill */}
        <div className="px-2.5 py-1.5 border-b-2 border-[#1E2436] bg-[#F4ECDC] flex items-center justify-between gap-1.5">
          {idleUnlocked && currentIdleMetrics ? (
            <>
              <div className="flex items-center gap-1 min-w-0">
                <div className="h-6 w-6 rounded-lg bg-emerald-100 border-[1.5px] border-[#1E2436] flex items-center justify-center shrink-0 shadow-[0_1.5px_0_#059669]">
                  <Flame className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  disabled={idleFloor <= 1}
                  onClick={() => handleSelectIdleFloor(idleFloor - 1)}
                  aria-label="Previous idle floor"
                  className="rpg-btn-stone h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-1 px-0.5 min-w-0">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wide text-ink-primary tabular-nums whitespace-nowrap">
                    Idle F{idleFloor}
                    {evolution > 0 ? `+${evolution}` : ''}
                  </span>
                  {currentIdleMetrics.isSweetSpot && (
                    <span
                      title="Sweet Spot — Best Mats/h"
                      className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-amber-100 border border-[#1E2436] shrink-0"
                    >
                      <Star className="h-2.5 w-2.5 text-[#D97706] fill-[#F59E0B]" aria-hidden="true" />
                    </span>
                  )}
                  {idleFloorType === 'boss' && (
                    <span
                      title="Boss Floor"
                      className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-rose-100 border border-[#1E2436] shrink-0"
                    >
                      <Crown className="h-2.5 w-2.5 text-amber-600" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={idleFloor >= highestCleared}
                  onClick={() => handleSelectIdleFloor(idleFloor + 1)}
                  aria-label="Next idle floor"
                  className="rpg-btn-stone h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {highestCleared > 1 && sweetSpotMetrics && (
                  <button
                    type="button"
                    onClick={() => handleSelectIdleFloor(sweetSpotMetrics.floor)}
                    title={`Best Mats/h (Floor ${sweetSpotMetrics.floor})`}
                    className={`h-6 px-1.5 rounded-md text-[10px] font-extrabold border-[1.5px] inline-flex items-center gap-0.5 transition-all tabular-nums ${
                      idleFloor === sweetSpotMetrics.floor
                        ? 'bg-amber-100 border-[#1E2436] text-[#78350F] shadow-[0_1.5px_0_#D97706]'
                        : 'bg-amber-50/80 border-amber-500/80 text-[#92400E] hover:bg-amber-100'
                    }`}
                  >
                    <Star className="h-2.5 w-2.5 text-[#D97706] fill-[#F59E0B]" aria-hidden="true" />
                    F{sweetSpotMetrics.floor}
                  </button>
                )}
                {highestCleared > 1 && (
                  <button
                    type="button"
                    onClick={() => handleSelectIdleFloor(highestCleared)}
                    title={`Max Cleared Floor (F${highestCleared})`}
                    className={`h-6 px-1.5 rounded-md text-[10px] font-extrabold border-[1.5px] transition-all tabular-nums ${
                      idleFloor === highestCleared
                        ? 'bg-sky-100 border-[#1E2436] text-sky-900 shadow-[0_1.5px_0_#0284C7]'
                        : 'bg-[#FFFDF8] border-[#C5B597] text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    Max
                  </button>
                )}
                <span className="cel-badge gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-900 tabular-nums">
                  <Zap className="h-2.5 w-2.5 text-emerald-700" aria-hidden="true" />
                  {currentIdleMetrics.speedFactor.toFixed(2)}×
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded-lg bg-emerald-100 border-[1.5px] border-[#1E2436] flex items-center justify-center shadow-[0_1.5px_0_#059669]">
                <Flame className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              </div>
              <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary">
                Idle Expedition Engine
              </h2>
            </div>
          )}
        </div>

        {/* Optional Slim Cleared-Boss Idle Quick-Jump Strip (only after F10 cleared) */}
        {idleUnlocked && clearedBossFloors.length > 0 && (
          <div className="px-2.5 py-1 bg-[#FAF5EA] border-b border-[#D8CBB3] flex items-center gap-1 flex-wrap">
            <span className="text-[9px] font-extrabold uppercase tracking-wider text-ink-secondary">
              Bosses:
            </span>
            {clearedBossFloors.map((bf) => (
              <button
                key={bf}
                type="button"
                onClick={() => handleSelectIdleFloor(bf)}
                className={`h-5 px-1.5 rounded-md text-[10px] font-extrabold border inline-flex items-center gap-0.5 transition-all tabular-nums ${
                  idleFloor === bf
                    ? 'bg-rose-100 border-[#1E2436] text-rose-900 shadow-[0_1px_0_#DC2626]'
                    : 'bg-[#FFFDF8] border-[#C5B597] text-ink-secondary hover:text-rose-800'
                }`}
              >
                <Crown className="h-2.5 w-2.5 text-amber-600" aria-hidden="true" />
                F{bf}
              </button>
            ))}
          </div>
        )}

        {!idleUnlocked || !currentIdleMetrics ? (
          <div className="p-3 flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#F4ECDC] border-2 border-[#1E2436] flex items-center justify-center shrink-0 shadow-[0_2px_0_#CBBDA4]">
              <Lock className="h-4 w-4 text-[#6E5C41]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-xs font-extrabold text-ink-primary">
                Clear Floor 1 to unlock Idle Farming
              </h3>
              <p className="text-[11px] text-ink-secondary leading-snug mt-0.5">
                Deploy your party on continuous Idle clears for gear &amp; materials — even offline.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-2.5 space-y-2">
            {/* Compact Live 60 FPS Side-Scrolling Dungeon Diorama */}
            <IdleDioramaCanvas
              activeHeroIds={save.party.activeHeroIds}
              heroSkins={heroSkins}
              speedFactor={currentIdleMetrics.speedFactor}
              wingName={idleWingName}
              floor={idleFloor}
              clearsCount={pending.clears}
              isBossFloor={idleFloorType === 'boss'}
              height={84}
            />

            {/* Slim Live Clear Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold tabular-nums leading-none">
                <span className="text-ink-primary whitespace-nowrap">
                  Clear #{pending.clears + 1} ·{' '}
                  <span className="text-emerald-700">
                    {formatTime(save.progression.idleAccumulatorSec)}
                  </span>{' '}
                  <span className="text-ink-muted">/</span>{' '}
                  {formatTime(currentIdleMetrics.clearTimeSec)}
                </span>
                <span className="text-ink-secondary truncate">
                  Req {formatNumber(currentIdleMetrics.gearReq)} GS (
                  {Math.round(currentIdleMetrics.powerRatio * 100)}%) ·{' '}
                  {formatDurationShort(currentIdleMetrics.clearTimeSec)}
                </span>
              </div>
              <div className="cel-bar h-2 w-full rounded-full">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.max(2, idleProgressPct)}%` }}
                />
              </div>
            </div>

            {/* Unified Single-Row 4-Column Metrics Strip */}
            <div className="grid grid-cols-4 divide-x divide-[#D4C5AA] rounded-xl border-[1.5px] border-[#1E2436] bg-[#FAF5EA] py-1 text-center tabular-nums shadow-[0_2px_0_#D4C5AA]">
              <div className="px-1">
                <div className="text-[9px] text-ink-secondary font-bold leading-tight">
                  Clears/h
                </div>
                <div className="text-[11px] font-extrabold text-ink-primary leading-tight mt-0.5">
                  {currentIdleMetrics.clearsPerHour.toFixed(1)}
                </div>
              </div>

              <div className="px-1">
                <div className="text-[9px] text-ink-secondary font-bold leading-tight">
                  Mats/h
                </div>
                <div className="text-[11px] font-extrabold text-[#B45309] leading-tight mt-0.5">
                  {formatNumber(currentIdleMetrics.matsPerHour)}
                </div>
              </div>

              <div className="px-1">
                <div className="text-[9px] text-ink-secondary font-bold leading-tight">
                  Items/h
                </div>
                <div className="text-[11px] font-extrabold text-[#1D4ED8] leading-tight mt-0.5">
                  {currentIdleMetrics.itemsPerHour.toFixed(1)}
                </div>
              </div>

              {idleBossSet ? (
                <div className="px-1 bg-rose-50/70 rounded-r-[10px]">
                  <div className="text-[9px] text-rose-900 font-extrabold leading-tight">
                    Pity
                  </div>
                  <div className="text-[11px] font-extrabold text-[#B45309] leading-tight mt-0.5">
                    {idleBossUnlocked ? 'Done ✓' : `${idleBossPity}%`}
                  </div>
                </div>
              ) : (
                <div
                  className="px-1"
                  title={`Vault Lv.${save.castle.vaultLevel} Offline Cap`}
                >
                  <div className="text-[9px] text-ink-secondary font-bold leading-tight flex items-center justify-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                    Cap
                  </div>
                  <div className="text-[11px] font-extrabold text-ink-primary leading-tight mt-0.5">
                    {offlineCapHours}h
                  </div>
                </div>
              )}
            </div>

            {/* Compact Pending Idle Chest + Rising Floating Claim Toast */}
            <div className="relative rounded-xl bg-[#FDF6E7] border-2 border-[#1E2436] p-2 shadow-[0_2px_0_#D4C5AA]">
              {/* Rising celebratory reward chips on Claim All */}
              {claimToast && (
                <div
                  key={claimToast.id}
                  aria-live="polite"
                  className="pointer-events-none absolute -top-3 inset-x-2 z-10 flex flex-wrap justify-center gap-1.5 anim-loot-float"
                >
                  {claimToast.chips.map((chip, idx) => (
                    <span
                      key={idx}
                      className={`cel-badge rounded-full px-2.5 py-0.5 text-[11px] tabular-nums ${chip.colorClass}`}
                    >
                      {chip.label}
                    </span>
                  ))}
                </div>
              )}

              {hasPendingLoot ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5 flex-wrap text-[10px] tabular-nums">
                    <div className="flex items-center gap-1 flex-wrap min-w-0">
                      <Gift
                        className="h-3.5 w-3.5 shrink-0 text-[#D97706] anim-float-slow"
                        aria-hidden="true"
                      />
                      {totalPendingMats.ironShards > 0 && (
                        <span className="cel-badge gap-0.5 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[#1E2436]">
                          <MaterialArtIcon materialKey="ironShards" size={13} />
                          +{formatNumber(totalPendingMats.ironShards)}
                        </span>
                      )}
                      {totalPendingMats.arcaneDust > 0 && (
                        <span className="cel-badge gap-0.5 rounded-md bg-[#FAF5FF] px-1.5 py-0.5 text-[#6B21A8]">
                          <MaterialArtIcon materialKey="arcaneDust" size={13} />
                          +{formatNumber(totalPendingMats.arcaneDust)}
                        </span>
                      )}
                      {totalPendingMats.starCores > 0 && (
                        <span className="cel-badge gap-0.5 rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[#1D4ED8]">
                          <MaterialArtIcon materialKey="starCores" size={13} />
                          +{formatNumber(totalPendingMats.starCores)}
                        </span>
                      )}
                      {totalPendingMats.bossEssence > 0 && (
                        <span className="cel-badge gap-0.5 rounded-md bg-[#FFFBEB] px-1.5 py-0.5 text-[#92400E]">
                          <MaterialArtIcon materialKey="bossEssence" size={13} />
                          +{formatNumber(totalPendingMats.bossEssence)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      {pending.items.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-ink-primary font-extrabold">
                          <Package className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />
                          {pending.items.length}
                        </span>
                      )}
                      {(['mystic', 'legendary', 'epic', 'blue'] as const).map(
                        (r) =>
                          pendingRarityCounts[r] > 0 ? (
                            <span
                              key={r}
                              className={`px-1 py-0.2 rounded border text-[9px] font-extrabold ${LIGHT_RARITY_PILLS[r].className}`}
                            >
                              {pendingRarityCounts[r]} {LIGHT_RARITY_PILLS[r].label[0]}
                            </span>
                          ) : null,
                      )}
                      {pending.autoSalvagedCount > 0 && (
                        <span
                          title={`${pending.autoSalvagedCount} auto-salvaged`}
                          className="inline-flex items-center gap-0.5 text-[#B45309] font-extrabold"
                        >
                          <Recycle className="h-3 w-3" aria-hidden="true" />
                          {pending.autoSalvagedCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {pending.unlockedRecipes.length > 0 && (
                    <div className="cel-badge w-full rounded-lg bg-amber-100 px-2 py-1 text-[10px] text-[#78350F] gap-1">
                      <Crown className="h-3 w-3 text-[#D97706] shrink-0" aria-hidden="true" />
                      Recipe Unlocked! Check the Forge tab.
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleClaimAll}
                    className="rpg-btn-emerald w-full min-h-[36px] rounded-lg text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                    Claim All ({formatNumber(pending.clears)}{' '}
                    {pending.clears === 1 ? 'Clear' : 'Clears'})
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Gift className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-ink-primary leading-tight truncate">
                        Idle Chest · 0 clears
                      </div>
                      <div className="text-[10px] font-semibold text-ink-secondary leading-tight truncate">
                        Farming F{idleFloor} · Loot builds per clear
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled
                    className="rpg-btn-stone h-8 px-2.5 rounded-lg text-[10px] font-extrabold opacity-60 cursor-not-allowed shrink-0"
                  >
                    Waiting...
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Pre-Battle Modal */}
      {preBattleOpen && !isPeekingLocked && (
        <PreBattleModal
          floor={selectedActiveFloor}
          save={save}
          onClose={() => {
            SoundFX.playClick();
            setPreBattleOpen(false);
          }}
          onStartCombat={(targetFloor) => {
            SoundFX.playClick();
            setPreBattleOpen(false);
            onStartCombat(targetFloor);
          }}
          onToggleHeroInParty={onToggleHeroInParty}
          onSwitchHeroBranch={onSwitchHeroBranch}
          onSetHeroFormation={onSetHeroFormation}
          onSetPartyPotions={onSetPartyPotions}
          onSetCombatToggles={onSetCombatToggles}
        />
      )}

      {/* Evolution Confirmation Modal */}
      {evolveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1A140C]/65 backdrop-blur-sm p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evolve-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              SoundFX.playClick();
              setEvolveModalOpen(false);
            }
          }}
        >
          <div className="anim-pop-in w-full max-w-[460px] max-h-[90dvh] flex flex-col rounded-2xl bg-[#FFFDF8] border-2 border-[#1E2436] shadow-[0_6px_0_#1E2436,0_22px_50px_rgba(30,24,14,0.42)] overflow-hidden text-ink-primary">
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#1E2436] bg-[#F3E8FF]">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="h-5 w-5 shrink-0 text-[#7E22CE]" aria-hidden="true" />
                <h2
                  id="evolve-modal-title"
                  className="font-display text-base font-extrabold text-[#581C87] truncate"
                >
                  Evolve Dungeon → +{evolution + 1}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setEvolveModalOpen(false);
                }}
                aria-label="Close evolution confirmation modal"
                className="rpg-btn-stone min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-ink-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3 bg-[#FAF5EA] text-xs">
              <div className="rpg-card p-3 space-y-2 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink-secondary">Dungeon Tier</span>
                  <span className="font-extrabold text-[#6B21A8]">
                    Evolution +{evolution} → +{evolution + 1}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink-secondary">
                    New F1 (+{evolution + 1}) Req
                  </span>
                  <span className="font-extrabold text-ink-primary">
                    {formatNumber(getGearReq(1, evolution + 1))} GS
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink-secondary">Enemy Scaling</span>
                  <span className="font-extrabold text-red-700">
                    +{Math.round((evolution + 1) * EVOLUTION_ENEMY_HP_BONUS * 100)}% HP / +
                    {Math.round((evolution + 1) * EVOLUTION_ENEMY_ATK_BONUS * 100)}% ATK
                  </span>
                </div>
                <div className="pt-1 border-t border-[#D4C5AA]">
                  <div className="font-bold text-ink-secondary">Gear Scaling</div>
                  <div className="font-extrabold text-[#6B21A8] mt-0.5">
                    +{evolution + 1} drops &amp; forge (+
                    {Math.round((evolution + 1) * EVOLUTION_GEAR_FLAT_BONUS * 100)}% base power, +
                    {Math.round((evolution + 1) * EVOLUTION_GEAR_PCT_BONUS * 100)}% % affixes)
                  </div>
                </div>
              </div>

              <div className="rounded-xl border-2 border-emerald-700 bg-emerald-50 px-3 py-2.5 text-[11px] font-bold text-emerald-950 space-y-1">
                <div>• Pending Idle loot is auto-claimed before evolving.</div>
                <div>• You keep all gear, heroes, talent points, materials, recipes &amp; castle buildings.</div>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 px-4 py-3 border-t-2 border-[#1E2436] bg-[#F3EAD8]">
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  setEvolveModalOpen(false);
                }}
                className="rpg-btn-stone min-h-[46px] px-4 rounded-xl text-xs font-extrabold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = onEvolveDungeonPath();
                  if (res.ok) {
                    SoundFX.playVictory();
                    setReplayFloor(null);
                    setPeekFloor(null);
                    setEvolveModalOpen(false);
                  }
                }}
                className="rpg-btn-violet flex-1 min-h-[46px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Confirm Evolution (+{evolution + 1})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
