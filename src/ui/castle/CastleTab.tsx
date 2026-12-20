import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FolderOpen,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALCHEMY_CD_REDUCTION_CAP,
  ALCHEMY_CD_REDUCTION_PER_LEVEL,
  ALCHEMY_POTENCY_PER_LEVEL,
  BARRACKS_STAT_BONUS_PER_LEVEL,
  BLACKSMITH_COST_DISCOUNT_CAP,
  BLACKSMITH_COST_DISCOUNT_PER_LEVEL,
  BLACKSMITH_RARITY_SHIFT_PER_LEVEL,
  BLACKSMITH_SALVAGE_BONUS_LEVEL,
  CASTLE_BUILDING_LIST,
  TALENT_BARRACKS_MILESTONES,
  VAULT_IDLE_MATS_PER_LEVEL,
  VAULT_IDLE_SPEED_PER_LEVEL,
} from '../../data';
import {
  canUpgradeBuilding,
  formatMultiplier,
  formatNumber,
  getBagCapacity,
  getBuildingLevel,
  getBuildingUpgradeCost,
  getBuildingUpgradeSpendMultiplier,
  getMaxPresets,
  getOfflineCapHours,
  getPotionCharges,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../../engine';
import { SoundFX, isMuted, toggleMuted } from '../../engine/audio';
import type {
  CastleBuildingDef,
  CastleBuildingId,
  OfflineSummary,
  SaveDataV1,
} from '../../types/game';
import {
  CastleBanner,
  CastleStrongholdBanner,
  MaterialChips,
} from '../shared';

export interface CastleTabProps {
  save: SaveDataV1;
  activeSaveSlot: SaveSlotId;
  saveSlots: SaveSlotSummary[];
  onSaveNow: () => { ok: boolean; savedAt: number };
  onSwitchSaveSlot: (slot: SaveSlotId) => {
    ok: boolean;
    createdNew: boolean;
    offlineSummary: OfflineSummary | null;
  };
  onCopyActiveSaveToSlot: (targetSlot: SaveSlotId) => {
    ok: boolean;
    error?: string;
  };
  onDeleteSaveSlot: (slot: SaveSlotId) => { ok: boolean };
  onRefreshSaveSlots: () => void;
  onUpgradeBuilding: (id: CastleBuildingId) => void;
  onExportSave: () => string;
  onImportSave: (json: string) => { ok: boolean; error?: string };
  onResetSave: () => void;
  showFloatingText: boolean;
  onToggleFloatingText: () => void;
  onReplayIntro?: () => void;
}

function formatSlotTimestamp(savedAt: number | null): string {
  if (savedAt === null || !Number.isFinite(savedAt) || savedAt <= 0) {
    return 'Not saved yet';
  }
  try {
    const dt = new Date(savedAt);
    const time = dt.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    const now = new Date();
    const isToday =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    if (isToday) return `Today ${time}`;
    const day = dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `${day} · ${time}`;
  } catch {
    return 'Saved locally';
  }
}

interface EffectTransitionRow {
  label: string;
  current: string;
  next?: string;
  atCap?: boolean;
}

function formatPctNum(val: number): string {
  return `${Number(val.toFixed(1))}%`;
}

function getBuildingEffectRows(
  id: CastleBuildingId,
  level: number,
): EffectTransitionRow[] {
  const lv = Math.max(1, Math.floor(level));
  const nextLv = lv + 1;

  switch (id) {
    case 'blacksmith': {
      const curRarity = (lv - 1) * BLACKSMITH_RARITY_SHIFT_PER_LEVEL * 100;
      const nextRarity = (nextLv - 1) * BLACKSMITH_RARITY_SHIFT_PER_LEVEL * 100;
      const maxDiscount = BLACKSMITH_COST_DISCOUNT_CAP * 100;
      const curDiscount = Math.min(
        maxDiscount,
        (lv - 1) * BLACKSMITH_COST_DISCOUNT_PER_LEVEL * 100,
      );
      const nextDiscount = Math.min(
        maxDiscount,
        (nextLv - 1) * BLACKSMITH_COST_DISCOUNT_PER_LEVEL * 100,
      );
      const curSalvage = lv >= BLACKSMITH_SALVAGE_BONUS_LEVEL ? '+10%' : 'Base';
      const nextSalvage =
        nextLv >= BLACKSMITH_SALVAGE_BONUS_LEVEL ? '+10%' : undefined;

      const rows: EffectTransitionRow[] = [
        {
          label: 'Craft Rarity Chance',
          current: `+${formatPctNum(curRarity)}`,
          next: `+${formatPctNum(nextRarity)}`,
        },
        {
          label: 'Forge Cost Discount',
          current: `-${formatPctNum(curDiscount)}`,
          next:
            nextDiscount > curDiscount
              ? `-${formatPctNum(nextDiscount)}`
              : undefined,
          atCap: curDiscount >= maxDiscount,
        },
      ];
      if (
        lv >= BLACKSMITH_SALVAGE_BONUS_LEVEL ||
        nextLv === BLACKSMITH_SALVAGE_BONUS_LEVEL
      ) {
        rows.push({
          label: 'Salvage Yield Bonus',
          current: curSalvage,
          next: curSalvage !== nextSalvage ? nextSalvage : undefined,
        });
      }
      return rows;
    }

    case 'barracks': {
      const curStat = (lv - 1) * BARRACKS_STAT_BONUS_PER_LEVEL * 100;
      const nextStat = (nextLv - 1) * BARRACKS_STAT_BONUS_PER_LEVEL * 100;
      const curPts = TALENT_BARRACKS_MILESTONES.filter((m) => lv >= m).length;
      const nextPts = TALENT_BARRACKS_MILESTONES.filter(
        (m) => nextLv >= m,
      ).length;
      const curPresets = getMaxPresets(lv);
      const nextPresets = getMaxPresets(nextLv);

      return [
        {
          label: 'All 5 Heroes Base Stats',
          current: `+${formatPctNum(curStat)}`,
          next: `+${formatPctNum(nextStat)}`,
        },
        {
          label: 'Barracks Talent Points',
          current: `${curPts} / ${TALENT_BARRACKS_MILESTONES.length}`,
          next:
            nextPts > curPts
              ? `${nextPts} / ${TALENT_BARRACKS_MILESTONES.length}`
              : undefined,
        },
        {
          label: 'Party Presets',
          current: `${curPresets}`,
          next: nextPresets > curPresets ? `${nextPresets}` : undefined,
        },
      ];
    }

    case 'vault': {
      const curSpeed = (lv - 1) * VAULT_IDLE_SPEED_PER_LEVEL * 100;
      const nextSpeed = (nextLv - 1) * VAULT_IDLE_SPEED_PER_LEVEL * 100;
      const curMats = (lv - 1) * VAULT_IDLE_MATS_PER_LEVEL * 100;
      const nextMats = (nextLv - 1) * VAULT_IDLE_MATS_PER_LEVEL * 100;
      const curHours = getOfflineCapHours(lv);
      const nextHours = getOfflineCapHours(nextLv);
      const curBag = getBagCapacity(lv);
      const nextBag = getBagCapacity(nextLv);

      return [
        {
          label: 'Idle Clear Speed',
          current: `+${formatPctNum(curSpeed)}`,
          next: `+${formatPctNum(nextSpeed)}`,
        },
        {
          label: 'Idle Materials Bonus',
          current: `+${formatPctNum(curMats)}`,
          next: `+${formatPctNum(nextMats)}`,
        },
        {
          label: 'Offline Cap & Bag',
          current: `${curHours}h · ${curBag} slots`,
          next:
            nextHours > curHours || nextBag > curBag
              ? `${nextHours}h · ${nextBag} slots`
              : undefined,
        },
      ];
    }

    case 'alchemy': {
      const curPotency = (lv - 1) * ALCHEMY_POTENCY_PER_LEVEL * 100;
      const nextPotency = (nextLv - 1) * ALCHEMY_POTENCY_PER_LEVEL * 100;
      const maxCd = ALCHEMY_CD_REDUCTION_CAP * 100;
      const curCd = Math.min(
        maxCd,
        (lv - 1) * ALCHEMY_CD_REDUCTION_PER_LEVEL * 100,
      );
      const nextCd = Math.min(
        maxCd,
        (nextLv - 1) * ALCHEMY_CD_REDUCTION_PER_LEVEL * 100,
      );
      const curCharges = getPotionCharges(lv);
      const nextCharges = getPotionCharges(nextLv);

      return [
        {
          label: 'Potion Potency',
          current: `+${formatPctNum(curPotency)}`,
          next: `+${formatPctNum(nextPotency)}`,
        },
        {
          label: 'Potion Cooldown',
          current: `-${formatPctNum(curCd)}`,
          next: nextCd > curCd ? `-${formatPctNum(nextCd)}` : undefined,
          atCap: curCd >= maxCd,
        },
        {
          label: 'Charges per Run',
          current: `${curCharges} / slot`,
          next:
            nextCharges > curCharges ? `${nextCharges} / slot` : undefined,
        },
      ];
    }
  }
}

function FacilityCard({
  def,
  save,
  onUpgrade,
}: {
  def: CastleBuildingDef;
  save: SaveDataV1;
  onUpgrade: () => void;
}) {
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [levelUpBurst, setLevelUpBurst] = useState<{
    id: number;
    level: number;
  } | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const currentLevel = getBuildingLevel(save.castle, def.id);
  const nextLevel = currentLevel + 1;
  const upgradeSpendMult = useMemo(
    () => getBuildingUpgradeSpendMultiplier(currentLevel),
    [currentLevel],
  );
  const cost = useMemo(
    () => getBuildingUpgradeCost(def.id, currentLevel),
    [def.id, currentLevel],
  );
  const affordable = canUpgradeBuilding(save, def.id);
  const effectRows = useMemo(
    () => getBuildingEffectRows(def.id, currentLevel),
    [def.id, currentLevel],
  );

  const unlockedMilestonesCount = def.milestones.filter(
    (m) => currentLevel >= m.level,
  ).length;
  const nextMilestone =
    def.milestones.find((m) => m.level > currentLevel) ?? null;
  const nextUpgradeHitsMilestone =
    nextMilestone !== null && nextMilestone.level === nextLevel;

  const handleUpgradeClick = () => {
    if (!affordable) return;
    SoundFX.playUpgrade();
    onUpgrade();

    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
    }
    setLevelUpBurst((prev) => ({
      id: (prev?.id ?? 0) + 1,
      level: nextLevel,
    }));
    burstTimerRef.current = window.setTimeout(() => {
      setLevelUpBurst(null);
      burstTimerRef.current = null;
    }, 1250);
  };

  return (
    <article
      className={`rpg-card relative overflow-hidden ${
        levelUpBurst ? 'anim-upgrade-pulse' : ''
      }`}
    >
      {/* Floating Celebratory LEVEL UP! Toast */}
      {levelUpBurst && (
        <div
          key={levelUpBurst.id}
          aria-live="polite"
          className="anim-loot-float pointer-events-none absolute top-11 right-3 z-20"
        >
          <span className="cel-badge gap-1 rounded-full bg-[#FBBF24] px-3 py-1 text-xs font-extrabold tracking-wide text-[#1E2436] shadow-[0_3px_0_#78350F]">
            <Sparkles className="h-3.5 w-3.5 text-[#1E2436]" aria-hidden="true" />
            LEVEL UP! Lv. {levelUpBurst.level}
          </span>
        </div>
      )}

      {/* Painted Castle Facility Banner */}
      <CastleBanner
        buildingId={def.id}
        level={currentLevel}
        heightClass="h-32 sm:h-36"
        badge={
          affordable ? (
            <span className="cel-badge gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] text-emerald-900 uppercase">
              <Sparkles
                className="h-3 w-3 text-emerald-700"
                aria-hidden="true"
              />
              Ready
            </span>
          ) : undefined
        }
      />

      {/* Warm Ivory Card Body */}
      <div className="p-3.5">
        {/* Current -> Next Level Numeric Effects */}
        <div className="rpg-panel space-y-1.5 p-2.5">
          {effectRows.map((row) => (
            <div
              key={row.label}
              className="flex flex-wrap items-center justify-between gap-1 text-xs"
            >
              <span className="font-semibold text-ink-secondary">
                {row.label}
              </span>
              <span className="inline-flex items-center gap-1.5 font-extrabold tabular-nums">
                <span className="text-[#1E2436]">{row.current}</span>
                {row.next ? (
                  <>
                    <ArrowRight
                      className="h-3 w-3 text-ink-muted"
                      aria-hidden="true"
                    />
                    <span className="text-emerald-700">{row.next}</span>
                  </>
                ) : row.atCap ? (
                  <span className="cel-badge rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-900 uppercase">
                    Max
                  </span>
                ) : null}
              </span>
            </div>
          ))}
        </div>

        {/* Next Milestone Highlight Banner */}
        {nextMilestone ? (
          <div
            className={`mt-2.5 flex items-start gap-2 rounded-xl border-[1.5px] px-2.5 py-2 text-xs ${
              nextUpgradeHitsMilestone
                ? 'border-[#1E2436] bg-amber-100 text-amber-950 shadow-[0_2px_0_#D97706]'
                : 'border-[#D4C5AA] bg-[#F4ECDC] text-[#1E2436]'
            }`}
          >
            <Sparkles
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                nextUpgradeHitsMilestone ? 'text-amber-700' : 'text-amber-700'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 font-extrabold">
                <span className="cel-badge rounded-md bg-amber-200 px-1.5 py-0.5 text-[10px] text-amber-950 tabular-nums">
                  Next · Lv. {nextMilestone.level}
                </span>
                <span>{nextMilestone.label}</span>
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-ink-secondary">
                {nextMilestone.description}
              </p>
            </div>
          </div>
        ) : (
          <div className="cel-badge mt-2.5 flex w-full items-center gap-1.5 rounded-xl bg-emerald-100 px-2.5 py-1.5 text-xs text-emerald-900">
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            All milestones unlocked — scaling continues endlessly!
          </div>
        )}

        {/* Expandable Milestone Timeline */}
        <div className="mt-2">
          <button
            type="button"
            onClick={() => {
              SoundFX.playClick();
              setTimelineExpanded((v) => !v);
            }}
            aria-expanded={timelineExpanded}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-2.5 text-xs font-extrabold text-ink-secondary transition-colors hover:bg-castle-elevated hover:text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
          >
            <span className="tabular-nums">
              Milestones ({unlockedMilestonesCount}/{def.milestones.length})
            </span>
            {timelineExpanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {timelineExpanded && (
            <ol className="mt-1.5 ml-2 space-y-1.5 border-l-2 border-[#262C40]/40 pl-3">
              {def.milestones.map((m) => {
                const unlocked = currentLevel >= m.level;
                const isNext = nextMilestone?.level === m.level;

                return (
                  <li
                    key={`${def.id}-m-${m.level}`}
                    className={`rounded-xl border-[1.5px] px-2.5 py-1.5 text-xs ${
                      unlocked
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : isNext
                          ? 'border-[#1E2436] bg-amber-100 text-amber-950 shadow-[0_2px_0_#D97706]'
                          : 'border-[#D4C5AA] bg-[#F4ECDC]/75 text-ink-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-extrabold">
                        {unlocked ? (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                            aria-hidden="true"
                          />
                        ) : (
                          <Lock
                            className={`h-3 w-3 shrink-0 ${
                              isNext ? 'text-amber-800' : 'text-ink-muted'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span>{m.label}</span>
                      </span>
                      <span className="shrink-0 text-[10px] font-extrabold uppercase tabular-nums">
                        {isNext ? `NEXT · Lv.${m.level}` : `Lv.${m.level}`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold opacity-85">
                      {m.description}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Upgrade Cost Chips + CTA */}
        <div className="mt-3 space-y-2.5 border-t-[1.5px] border-[#D4C5AA] pt-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-1 text-[11px] font-bold text-ink-secondary">
              <div className="flex min-w-0 items-center gap-1.5">
                <span>Upgrade Cost</span>
                {upgradeSpendMult > 1 && (
                  <span
                    title="Upgrade material cost multiplier scales with building level"
                    className="cel-badge rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] text-[#92400E] tabular-nums"
                  >
                    {formatMultiplier(upgradeSpendMult)} Scale
                  </span>
                )}
              </div>
              <span>Cost / Owned</span>
            </div>
            <MaterialChips
              materials={cost}
              owned={save.materials}
              showOwned
            />
          </div>

          <button
            type="button"
            disabled={!affordable}
            onClick={handleUpgradeClick}
            className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm transition-all focus-visible:outline-2 focus-visible:outline-[#1E2436] ${
              affordable
                ? 'rpg-btn-gold'
                : 'rpg-btn-stone cursor-not-allowed text-ink-muted'
            }`}
          >
            <span>
              {affordable
                ? `Upgrade to Lv. ${nextLevel}`
                : `Insufficient Materials (Lv. ${nextLevel})`}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function CastleTab({
  save,
  activeSaveSlot,
  saveSlots,
  onSaveNow,
  onSwitchSaveSlot,
  onCopyActiveSaveToSlot,
  onDeleteSaveSlot,
  onRefreshSaveSlots,
  onUpgradeBuilding,
  onExportSave,
  onImportSave,
  onResetSave,
  showFloatingText,
  onToggleFloatingText,
  onReplayIntro,
}: CastleTabProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isMuted());

  // Settings modal state
  const [saveNowFeedback, setSaveNowFeedback] = useState(false);
  const [slotFeedback, setSlotFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [slotConfirm, setSlotConfirm] = useState<{
    slot: SaveSlotId;
    action: 'overwrite' | 'delete' | 'reset';
  } | null>(null);
  const saveNowTimerRef = useRef<number | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>(
    'idle',
  );
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [exportedText, setExportedText] = useState('');
  const [importText, setImportText] = useState('');
  const [importResult, setImportResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [resetConfirmStep, setResetConfirmStep] = useState<0 | 1>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (saveNowTimerRef.current !== null) {
        window.clearTimeout(saveNowTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen]);

  const totalCastleLevels =
    save.castle.blacksmithLevel +
    save.castle.barracksLevel +
    save.castle.vaultLevel +
    save.castle.alchemyLevel;
  const barracksTalentPts = TALENT_BARRACKS_MILESTONES.filter(
    (m) => save.castle.barracksLevel >= m,
  ).length;
  const offlineHours = getOfflineCapHours(save.castle.vaultLevel);
  const bagCapacity = getBagCapacity(save.castle.vaultLevel);

  const openSettings = () => {
    SoundFX.playClick();
    onRefreshSaveSlots();
    setSoundMuted(isMuted());
    setSaveNowFeedback(false);
    setSlotFeedback(null);
    setSlotConfirm(null);
    setCopyFeedback('idle');
    setImportResult(null);
    setResetConfirmStep(0);
    setExportPreviewOpen(false);
    setSettingsOpen(true);
  };

  const handleSaveNowClick = () => {
    const res = onSaveNow();
    if (res.ok) {
      SoundFX.playClaimLoot();
      setSaveNowFeedback(true);
      setSlotFeedback({
        ok: true,
        message: `Slot ${activeSaveSlot} saved locally.`,
      });
      if (saveNowTimerRef.current !== null) {
        window.clearTimeout(saveNowTimerRef.current);
      }
      saveNowTimerRef.current = window.setTimeout(() => {
        saveNowTimerRef.current = null;
        setSaveNowFeedback(false);
      }, 1800);
    } else {
      SoundFX.playClick();
      setSlotFeedback({
        ok: false,
        message: 'Could not save to browser storage.',
      });
    }
  };

  const handleLoadSlot = (slot: SaveSlotId) => {
    SoundFX.playClaimLoot();
    const res = onSwitchSaveSlot(slot);
    setSlotConfirm(null);
    setResetConfirmStep(0);
    setImportResult(null);
    if (res.createdNew || res.offlineSummary) {
      setSettingsOpen(false);
      return;
    }
    setSlotFeedback({
      ok: true,
      message: `Loaded Slot ${slot}.`,
    });
  };

  const handleCopyToSlot = (targetSlot: SaveSlotId, isOverwrite: boolean) => {
    const res = onCopyActiveSaveToSlot(targetSlot);
    setSlotConfirm(null);
    if (res.ok) {
      SoundFX.playClaimLoot();
      setSlotFeedback({
        ok: true,
        message: isOverwrite
          ? `Overwrote Slot ${targetSlot} with Slot ${activeSaveSlot}.`
          : `Saved copy of Slot ${activeSaveSlot} to Slot ${targetSlot}.`,
      });
    } else {
      SoundFX.playClick();
      setSlotFeedback({
        ok: false,
        message: res.error ?? 'Failed to copy save slot.',
      });
    }
  };

  const handleConfirmDeleteOrResetSlot = (
    slot: SaveSlotId,
    isActive: boolean,
  ) => {
    SoundFX.playClick();
    onDeleteSaveSlot(slot);
    setSlotConfirm(null);
    setResetConfirmStep(0);
    setImportResult(null);
    if (isActive) {
      setSettingsOpen(false);
    } else {
      setSlotFeedback({
        ok: true,
        message: `Deleted saved run in Slot ${slot}.`,
      });
    }
  };

  const handleToggleAudioMute = () => {
    const nextMuted = toggleMuted();
    setSoundMuted(nextMuted);
    if (!nextMuted) {
      SoundFX.playClick();
    }
  };

  const handleCopyExport = async () => {
    SoundFX.playClick();
    const json = onExportSave();
    setExportedText(json);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
      } else {
        const temp = document.createElement('textarea');
        temp.value = json;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopyFeedback('copied');
      window.setTimeout(() => setCopyFeedback('idle'), 2500);
    } catch {
      setCopyFeedback('error');
      setExportPreviewOpen(true);
    }
  };

  const evolution = save.progression.evolution ?? 0;
  const evoSuffix = evolution > 0 ? `-evo-${evolution}` : '';
  const handleDownloadExport = () => {
    SoundFX.playClick();
    const json = onExportSave();
    setExportedText(json);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `castle-explorer-slot-${activeSaveSlot}-floor-${save.progression.highestClearedFloor}${evoSuffix}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleTogglePreviewJson = () => {
    SoundFX.playClick();
    if (!exportPreviewOpen) {
      setExportedText(onExportSave());
    }
    setExportPreviewOpen((v) => !v);
  };

  const handleImportSubmit = () => {
    SoundFX.playClick();
    const trimmed = importText.trim();
    if (!trimmed) {
      setImportResult({
        ok: false,
        message: 'Paste a save JSON string or upload a .json file first.',
      });
      return;
    }
    const res = onImportSave(trimmed);
    if (res.ok) {
      SoundFX.playClaimLoot();
      setImportResult({
        ok: true,
        message:
          'Save imported successfully! Your stronghold has been restored.',
      });
      setImportText('');
    } else {
      setImportResult({
        ok: false,
        message: res.error ?? 'Invalid save data.',
      });
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setImportText(content);
      const res = onImportSave(content);
      if (res.ok) {
        SoundFX.playClaimLoot();
        setImportResult({
          ok: true,
          message: `Imported "${file.name}" successfully!`,
        });
        setImportText('');
      } else {
        setImportResult({
          ok: false,
          message: res.error ?? 'Invalid save file format.',
        });
      }
    } catch {
      setImportResult({
        ok: false,
        message: 'Failed to read the selected file.',
      });
    }
  };

  const handleConfirmedReset = () => {
    SoundFX.playClick();
    onResetSave();
    setResetConfirmStep(0);
    setImportResult(null);
    setSettingsOpen(false);
  };

  return (
    <section
      aria-label="Castle Tycoon & Settings"
      className="mx-auto flex w-full max-w-2xl flex-col gap-3 pb-4"
    >
      {/* Panoramic Stronghold Banner + Sunlit Stat Pills */}
      <div className="space-y-2.5">
        <CastleStrongholdBanner
          totalLevel={totalCastleLevels}
          title="Castle Stronghold"
          subtitle="Invest dungeon materials to power up heroes & idle expeditions"
          heightClass="h-40 sm:h-44"
          badge={
            <button
              type="button"
              onClick={openSettings}
              aria-label="Open Settings and Save Slots"
              className="rpg-btn-stone inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-extrabold whitespace-nowrap text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
            >
              <Settings
                className="h-3.5 w-3.5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <span>Settings / Saves</span>
            </button>
          }
        />

        {/* 3 Sunlit Cel-Shaded Stronghold Stat Pills */}
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rpg-card px-2 py-2">
            <div className="text-[10px] font-extrabold text-ink-secondary uppercase">
              Barracks Pts
            </div>
            <div className="text-sm font-extrabold text-[#1D4ED8]">
              {barracksTalentPts} / {TALENT_BARRACKS_MILESTONES.length}
            </div>
          </div>
          <div className="rpg-card px-2 py-2">
            <div className="text-[10px] font-extrabold text-ink-secondary uppercase">
              Offline Cap
            </div>
            <div className="text-sm font-extrabold text-emerald-700">
              {offlineHours}h
            </div>
          </div>
          <div className="rpg-card px-2 py-2">
            <div className="text-[10px] font-extrabold text-ink-secondary uppercase">
              Bag Capacity
            </div>
            <div className="text-sm font-extrabold text-amber-900">
              {bagCapacity} slots
            </div>
          </div>
        </div>
      </div>

      {/* 4 Lush Painted Cel-Shaded Tycoon Facility Cards */}
      <div className="grid grid-cols-1 gap-3.5">
        {CASTLE_BUILDING_LIST.map((def) => (
          <FacilityCard
            key={def.id}
            def={def}
            save={save}
            onUpgrade={() => onUpgradeBuilding(def.id)}
          />
        ))}
      </div>

      {/* Cel-Shaded Light-Mode Settings / Backup Accessible Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E2436]/55 p-2 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="castle-settings-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              SoundFX.playClick();
              setSettingsOpen(false);
            }
          }}
        >
          <div className="anim-pop-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#1E2436] bg-castle-bg shadow-[0_8px_0_#262C40]">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#1E2436] bg-castle-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Settings
                  className="h-5 w-5 text-amber-700"
                  aria-hidden="true"
                />
                <h2
                  id="castle-settings-title"
                  className="font-display text-sm font-extrabold text-[#1E2436]"
                >
                  Settings &amp; Save Slots
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close Settings modal"
                onClick={() => {
                  SoundFX.playClick();
                  setSettingsOpen(false);
                }}
                className="rpg-btn-stone flex h-11 w-11 items-center justify-center rounded-xl text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="space-y-4 overflow-y-auto p-4">
              {/* Section 1: 3 Local Save Slots Manager */}
              <div className="rpg-card space-y-3 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-[11px] font-extrabold tracking-wide text-ink-secondary uppercase">
                        Save Slots
                      </h3>
                      <span className="cel-badge rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] text-[#78350F]">
                        Active: Slot {activeSaveSlot}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-semibold text-ink-secondary tabular-nums">
                      Auto-saved locally · Last saved:{' '}
                      <span className="font-bold text-[#1E2436]">
                        {formatSlotTimestamp(save.savedAt)}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveNowClick}
                    className="rpg-btn-emerald inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                  >
                    {saveNowFeedback ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Saved!
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Save Now
                      </>
                    )}
                  </button>
                </div>

                {slotFeedback && (
                  <div
                    role="status"
                    className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-bold ${
                      slotFeedback.ok
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-red-700 bg-red-50 text-red-900'
                    }`}
                  >
                    {slotFeedback.ok ? (
                      <Check
                        className="h-4 w-4 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="h-4 w-4 shrink-0 text-red-700"
                        aria-hidden="true"
                      />
                    )}
                    <span>{slotFeedback.message}</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {saveSlots.map((slotSummary) => {
                    const isActive = slotSummary.slot === activeSaveSlot;
                    const confirmAction =
                      slotConfirm?.slot === slotSummary.slot
                        ? slotConfirm.action
                        : null;

                    return (
                      <div
                        key={slotSummary.slot}
                        className={`rounded-xl border-2 p-3 transition-colors ${
                          isActive
                            ? 'border-[#1E2436] bg-[#FFFBEB] shadow-[0_3px_0_#D97706]'
                            : slotSummary.occupied
                              ? 'border-[#262C40] bg-[#FAF5EA] shadow-[0_3px_0_#CBBDA4]'
                              : 'border-dashed border-[#B5A488] bg-[#F4ECDC]/75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="font-display text-xs font-extrabold text-[#1E2436]">
                              Slot {slotSummary.slot}
                            </span>
                            {isActive ? (
                              <span className="cel-badge rounded-full bg-[#F59E0B] px-2 py-0.5 text-[9px] text-[#FFFDF8]">
                                ACTIVE
                              </span>
                            ) : slotSummary.occupied ? (
                              <span className="cel-badge rounded-full bg-[#E2E8F0] px-2 py-0.5 text-[9px] text-[#1E2436]">
                                SAVED
                              </span>
                            ) : (
                              <span className="rounded-full border border-[#B5A488] bg-[#FFFDF8] px-2 py-0.5 text-[9px] font-extrabold text-ink-muted">
                                EMPTY
                              </span>
                            )}
                          </div>
                          {slotSummary.occupied && (
                            <span className="text-[10px] font-bold text-ink-secondary tabular-nums">
                              {formatSlotTimestamp(slotSummary.savedAt)}
                            </span>
                          )}
                        </div>

                        {slotSummary.occupied ? (
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-extrabold tabular-nums">
                            <span className="rounded-md border border-[#D4C5AA] bg-[#FFFDF8] px-2 py-0.5 text-[#78350F]">
                              Max F{slotSummary.highestClearedFloor}
                              {slotSummary.evolution > 0
                                ? ` (+${slotSummary.evolution})`
                                : ''}
                            </span>
                            <span className="rounded-md border border-[#D4C5AA] bg-[#FFFDF8] px-2 py-0.5 text-[#1D4ED8]">
                              GS {formatNumber(slotSummary.partyGS)}
                            </span>
                            <span className="rounded-md border border-[#D4C5AA] bg-[#FFFDF8] px-2 py-0.5 text-[#1E2436]">
                              Castle Lv.{slotSummary.totalCastleLevel}
                            </span>
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs font-semibold text-ink-secondary">
                            Empty slot — start a fresh run or store a backup
                            copy here.
                          </p>
                        )}

                        {confirmAction ? (
                          <div className="anim-pop-in mt-2.5 space-y-2 rounded-lg border-2 border-red-800 bg-white p-2.5">
                            <p className="text-xs font-extrabold text-red-800">
                              {confirmAction === 'overwrite'
                                ? `Overwrite Slot ${slotSummary.slot} with current Slot ${activeSaveSlot}?`
                                : confirmAction === 'reset'
                                  ? `Reset Slot ${slotSummary.slot} to Floor 1? Other slots stay safe.`
                                  : `Delete saved run in Slot ${slotSummary.slot}?`}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (confirmAction === 'overwrite') {
                                    handleCopyToSlot(slotSummary.slot, true);
                                  } else {
                                    handleConfirmDeleteOrResetSlot(
                                      slotSummary.slot,
                                      confirmAction === 'reset',
                                    );
                                  }
                                }}
                                className="rpg-btn-crimson inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                              >
                                {confirmAction === 'overwrite'
                                  ? 'Confirm Overwrite'
                                  : confirmAction === 'reset'
                                    ? 'Yes, Reset Slot'
                                    : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  SoundFX.playClick();
                                  setSlotConfirm(null);
                                }}
                                className="rpg-btn-stone inline-flex min-h-[44px] items-center justify-center rounded-xl px-3.5 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : isActive ? (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                SoundFX.playClick();
                                setSlotConfirm({
                                  slot: slotSummary.slot,
                                  action: 'reset',
                                });
                              }}
                              className="rpg-btn-crimson inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                            >
                              <RotateCcw
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Reset Slot
                            </button>
                          </div>
                        ) : slotSummary.occupied ? (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleLoadSlot(slotSummary.slot)}
                              className="rpg-btn-gold inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                            >
                              <FolderOpen
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Load
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                SoundFX.playClick();
                                setSlotConfirm({
                                  slot: slotSummary.slot,
                                  action: 'overwrite',
                                });
                              }}
                              className="rpg-btn-stone inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
                            >
                              <Copy
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Overwrite
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete Slot ${slotSummary.slot}`}
                              onClick={() => {
                                SoundFX.playClick();
                                setSlotConfirm({
                                  slot: slotSummary.slot,
                                  action: 'delete',
                                });
                              }}
                              className="rpg-btn-crimson inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                            >
                              <Trash2
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Delete</span>
                            </button>
                          </div>
                        ) : (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleLoadSlot(slotSummary.slot)}
                              className="rpg-btn-emerald inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                            >
                              <Plus
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              New Game
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyToSlot(slotSummary.slot, false)
                              }
                              className="rpg-btn-stone inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
                            >
                              <Copy
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              Copy Current
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Audio & Combat Display Toggles */}
              <div className="rpg-card space-y-3 p-3.5">
                <h3 className="text-[11px] font-extrabold tracking-wide text-ink-secondary uppercase">
                  Audio &amp; Combat Display
                </h3>

                {/* Sound Effects Toggle */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#1E2436]">
                      Sound Effects
                    </div>
                    <p className="text-xs font-semibold text-ink-secondary">
                      Procedural RPG audio for sword clashes, anvil strikes, and
                      stronghold upgrades.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!soundMuted}
                    aria-label="Toggle Sound Effects"
                    onClick={handleToggleAudioMute}
                    className={`inline-flex min-h-[44px] min-w-[92px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                      !soundMuted
                        ? 'rpg-btn-emerald'
                        : 'rpg-btn-stone text-ink-secondary'
                    }`}
                  >
                    {!soundMuted ? (
                      <>
                        <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ON
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                        MUTED
                      </>
                    )}
                  </button>
                </div>

                {/* Combat Floating Text Toggle */}
                <div className="flex items-center justify-between gap-3 border-t-[1.5px] border-[#D4C5AA] pt-3">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-[#1E2436]">
                      Combat Floating Text
                    </div>
                    <p className="text-xs font-semibold text-ink-secondary">
                      Show floating damage, crit, healing, and status callouts
                      in the 2D combat arena.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showFloatingText}
                    aria-label="Toggle Combat Floating Text"
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleFloatingText();
                    }}
                    className={`inline-flex min-h-[44px] min-w-[92px] shrink-0 items-center justify-center rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                      showFloatingText
                        ? 'rpg-btn-emerald'
                        : 'rpg-btn-stone text-ink-secondary'
                    }`}
                  >
                    {showFloatingText ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Intro Animation Replay */}
                {onReplayIntro && (
                  <div className="flex items-center justify-between gap-3 border-t-[1.5px] border-[#D4C5AA] pt-3">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#1E2436]">
                        Intro Animation
                      </div>
                      <p className="text-xs font-semibold text-ink-secondary">
                        Replay the castle gate and torchlit catacombs opening
                        sequence.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        setSettingsOpen(false);
                        onReplayIntro();
                      }}
                      className="rpg-btn-stone inline-flex min-h-[44px] min-w-[92px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
                    >
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Replay
                    </button>
                  </div>
                )}
              </div>

              {/* Section 2: Export Save JSON */}
              <div className="rpg-card space-y-2.5 p-3.5">
                <div>
                  <h3 className="text-[11px] font-extrabold tracking-wide text-ink-secondary uppercase">
                    Export Save Backup (Slot {activeSaveSlot})
                  </h3>
                  <p className="mt-0.5 text-xs font-semibold text-ink-secondary">
                    Back up your local save or transfer progress between desktop
                    and mobile.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleCopyExport}
                    className="rpg-btn-gold inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                  >
                    {copyFeedback === 'copied' ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Copied to Clipboard!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Copy to Clipboard
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="rpg-btn-stone inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download .json
                  </button>
                </div>

                {copyFeedback === 'error' && (
                  <p className="text-xs font-bold text-amber-900">
                    Clipboard access was blocked by the browser. Copy manually
                    from the box below.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleTogglePreviewJson}
                  className="inline-flex min-h-[44px] items-center text-xs font-extrabold text-amber-900 underline decoration-amber-500 underline-offset-2 hover:text-amber-950 focus-visible:outline-2 focus-visible:outline-accent-gold"
                >
                  {exportPreviewOpen ? 'Hide raw JSON' : 'Show raw save JSON'}
                </button>

                {exportPreviewOpen && (
                  <textarea
                    readOnly
                    value={exportedText}
                    aria-label="Exported save JSON"
                    rows={4}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-xl border-2 border-[#262C40] bg-white p-2.5 font-mono text-[11px] text-[#1E2436] shadow-inner focus:border-amber-600 focus:outline-none"
                  />
                )}
              </div>

              {/* Section 3: Import Save JSON */}
              <div className="rpg-card space-y-2.5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[11px] font-extrabold tracking-wide text-ink-secondary uppercase">
                      Import Save Backup (Slot {activeSaveSlot})
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-ink-secondary">
                      Paste exported JSON or upload a backup file.
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFile}
                    className="hidden"
                    aria-label="Upload save JSON file"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      SoundFX.playClick();
                      fileInputRef.current?.click();
                    }}
                    className="rpg-btn-stone inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-[#1E2436] focus-visible:outline-2 focus-visible:outline-accent-gold"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Upload .json
                  </button>
                </div>

                <textarea
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    if (importResult) setImportResult(null);
                  }}
                  placeholder='Paste SaveDataV1 JSON here ({"version": 1, ...})'
                  aria-label="Paste save JSON to import"
                  rows={4}
                  className="w-full rounded-xl border-2 border-[#262C40] bg-white p-2.5 font-mono text-xs text-[#1E2436] placeholder:text-ink-muted shadow-inner focus:border-amber-600 focus:outline-none"
                />

                {importResult && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 rounded-xl border-2 px-3 py-2 text-xs font-bold ${
                      importResult.ok
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                        : 'border-red-700 bg-red-50 text-red-900'
                    }`}
                  >
                    {importResult.ok ? (
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                        aria-hidden="true"
                      />
                    )}
                    <span>{importResult.message}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleImportSubmit}
                  className="rpg-btn-emerald inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Import Save JSON
                </button>
              </div>

              {/* Section 4: Danger Zone — Double-Confirmed Reset Progress */}
              <div className="space-y-2.5 rounded-2xl border-2 border-red-800 bg-red-50/85 p-3.5 shadow-[0_4px_0_rgba(153,27,27,0.22)]">
                <div className="flex items-center gap-2 text-red-800">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="text-[11px] font-extrabold tracking-wide uppercase">
                    Danger Zone
                  </h3>
                </div>

                {resetConfirmStep === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#1E2436]">
                      Wipe Slot {activeSaveSlot} and start fresh from Floor 1.
                      Other slots stay safe.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        SoundFX.playClick();
                        setResetConfirmStep(1);
                      }}
                      className="rpg-btn-crimson inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs focus-visible:outline-2 focus-visible:outline-red-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Progress
                    </button>
                  </div>
                ) : (
                  <div className="anim-pop-in space-y-2.5 rounded-xl border-2 border-red-800 bg-white p-3 shadow-[0_3px_0_rgba(153,27,27,0.2)]">
                    <p className="text-xs font-extrabold text-red-800">
                      Confirm Permanent Reset?
                    </p>
                    <p className="text-xs font-semibold text-ink-secondary tabular-nums">
                      This will permanently erase{' '}
                      <strong className="text-[#1E2436]">
                        Max Floor {save.progression.highestClearedFloor}
                        {evolution > 0 ? ` (+${evolution})` : ''}
                      </strong>
                      ,{' '}
                      <strong className="text-[#1E2436]">
                        {save.inventory.length} gear items
                      </strong>
                      ,{' '}
                      <strong className="text-[#1E2436]">
                        {save.progression.unlockedSetRecipes.length} set recipes
                      </strong>
                      , and all Castle upgrades. Export a JSON backup first if
                      you want to keep this run.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmedReset}
                        className="rpg-btn-crimson inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs focus-visible:outline-2 focus-visible:outline-[#1E2436]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Yes, Erase Everything
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          SoundFX.playClick();
                          setResetConfirmStep(0);
                        }}
                        className="rpg-btn-stone inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
