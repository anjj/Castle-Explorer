import { useEffect } from 'react';
import {
  Clock,
  Crown,
  Package,
  Recycle,
  Trophy,
  X,
} from 'lucide-react';
import { GEAR_SETS_BY_ID, SET_IDS } from '../../data';
import {
  addMaterials,
  formatDurationShort,
  formatNumber,
  getWingName,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import { SLOT_LABELS } from '../shared';
import {
  DungeonGateBanner,
  GearArtwork,
  MaterialArtIcon,
  SetCrestIcon,
} from '../shared/GameArt';
import type { MaterialKey, OfflineSummary, Rarity } from '../../types/game';

export interface OfflineSummaryModalProps {
  summary: OfflineSummary;
  onClaim: () => void;
  onDismiss: () => void;
}

const MAT_ROWS: ReadonlyArray<{
  key: MaterialKey;
  label: string;
  chipClass: string;
  valueClass: string;
}> = [
  {
    key: 'ironShards',
    label: 'Iron Shards',
    chipClass: 'bg-[#F1F5F9] border-[#1E2436] shadow-[0_2px_0_#CBD5E1]',
    valueClass: 'text-[#1E2436]',
  },
  {
    key: 'arcaneDust',
    label: 'Arcane Dust',
    chipClass: 'bg-[#FAF5FF] border-[#1E2436] shadow-[0_2px_0_#D8B4FE]',
    valueClass: 'text-[#6B21A8]',
  },
  {
    key: 'starCores',
    label: 'Star Cores',
    chipClass: 'bg-[#EFF6FF] border-[#1E2436] shadow-[0_2px_0_#93C5FD]',
    valueClass: 'text-[#1D4ED8]',
  },
  {
    key: 'bossEssence',
    label: 'Boss Essence',
    chipClass: 'bg-[#FFFBEB] border-[#1E2436] shadow-[0_2px_0_#FCD34D]',
    valueClass: 'text-[#92400E]',
  },
];

const LIGHT_RARITY_TEXT: Record<Rarity, { label: string; textClass: string; borderClass: string }> = {
  blue: {
    label: 'Blue',
    textClass: 'text-[#1D4ED8]',
    borderClass: 'border-[#1E3A8A] bg-blue-50/55 shadow-[0_2.5px_0_#93C5FD]',
  },
  epic: {
    label: 'Epic',
    textClass: 'text-[#7E22CE]',
    borderClass: 'border-[#4C1D95] bg-purple-50/55 shadow-[0_2.5px_0_#C4B5FD]',
  },
  legendary: {
    label: 'Legendary',
    textClass: 'text-[#B45309]',
    borderClass: 'border-[#78350F] bg-amber-50/65 shadow-[0_2.5px_0_#FCD34D]',
  },
  mystic: {
    label: 'Mystic',
    textClass: 'text-[#BE185D]',
    borderClass: 'border-[#831843] bg-pink-50/65 shadow-[0_2.5px_0_#F472B6]',
  },
};

export function OfflineSummaryModal({
  summary,
  onClaim,
  onDismiss,
}: OfflineSummaryModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  const evo = summary.evolution ?? 0;
  const wingName = getWingName(summary.floor);
  const hitCap = summary.elapsedSec > summary.offlineCapSec;
  const totalMaterials = addMaterials(
    summary.materials,
    summary.autoSalvagedMaterials,
  );
  const visibleMaterials = MAT_ROWS.filter((m) => totalMaterials[m.key] > 0);
  const visibleSetMaterials = summary.setMaterials
    ? SET_IDS.filter((setId) => (summary.setMaterials[setId] ?? 0) > 0).map(
        (setId) => ({
          setId,
          amount: summary.setMaterials[setId],
          materialName: GEAR_SETS_BY_ID[setId].materialName,
        }),
      )
    : [];
  const totalSalvagedItems =
    summary.autoSalvagedCount + summary.bagOverflowSalvagedCount;
  const previewItems = [...summary.itemsKept]
    .sort((a, b) => b.gearScore - a.gearScore)
    .slice(0, 4);

  const handleClaim = () => {
    SoundFX.playClaimLoot();
    onClaim();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140C]/65 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-summary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          SoundFX.playClick();
          onDismiss();
        }
      }}
    >
      <div className="anim-pop-in w-full max-w-[460px] max-h-[90dvh] flex flex-col rounded-2xl bg-[#FFFDF8] border-2 border-[#1E2436] shadow-[0_6px_0_#1E2436,0_22px_50px_rgba(30,24,14,0.42)] overflow-hidden text-ink-primary">
        {/* Painted Castle Gate Header */}
        <div className="relative shrink-0">
          <DungeonGateBanner
            floor={summary.floor}
            evolution={evo}
            wingName="Welcome Back!"
            subtitle={`Idle Expedition · Floor ${summary.floor}${evo > 0 ? ` (+${evo})` : ''} (${wingName})`}
            priority="low"
            heightClass="h-32"
            className="rounded-none border-0 border-b-2 border-[#1E2436] shadow-none"
            badge={
              <button
                type="button"
                onClick={() => {
                  SoundFX.playClick();
                  onDismiss();
                }}
                aria-label="Close offline summary"
                className="rpg-btn-stone min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            }
          />
          <h2 id="offline-summary-title" className="sr-only">
            Welcome Back — Offline Expedition Summary
          </h2>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3.5 bg-[#FAF5EA]">
          {/* Time & Clears */}
          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="rpg-card px-3 py-2.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                Offline Time
              </div>
              <div className="text-sm font-extrabold text-ink-primary mt-0.5">
                {formatDurationShort(summary.effectiveSec)}
                <span className="text-xs font-bold text-ink-secondary">
                  {' '}
                  / {formatDurationShort(summary.offlineCapSec)}
                </span>
              </div>
              {hitCap && (
                <div className="text-[10px] font-bold text-[#B45309] mt-0.5">
                  Away {formatDurationShort(summary.elapsedSec)} (Vault Cap)
                </div>
              )}
            </div>

            <div className="rpg-card px-3 py-2.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary">
                Clears Completed
              </div>
              <div className="text-sm font-extrabold text-emerald-700 mt-0.5 flex items-center gap-1.5">
                <Trophy className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                {formatNumber(summary.clears)} Clears
              </div>
              <div className="text-[10px] text-ink-secondary font-bold mt-0.5 truncate">
                Floor {summary.floor}{evo > 0 ? ` (+${evo})` : ''} ({wingName})
              </div>
            </div>
          </div>

          {/* Unlocked Set Recipes Celebration */}
          {summary.unlockedRecipes.length > 0 && (
            <div className="rounded-xl bg-[#FEF3C7] border-2 border-[#1E2436] p-3 shadow-[0_3px_0_#D97706]">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#78350F]">
                <Crown className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                Set Recipe Unlocked!
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {summary.unlockedRecipes.map((setId) => (
                  <span
                    key={setId}
                    className="cel-badge gap-1.5 rounded-lg bg-[#FFFDF8] px-2.5 py-1 text-xs text-[#78350F]"
                  >
                    <SetCrestIcon setId={setId} size={18} />
                    {GEAR_SETS_BY_ID[setId].name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Materials Earned */}
          <section aria-label="Materials earned offline">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-ink-secondary mb-1.5">
              Total Materials Earned
            </h3>
            {visibleMaterials.length > 0 || visibleSetMaterials.length > 0 ? (
              <div className="space-y-1.5 tabular-nums">
                {visibleMaterials.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {visibleMaterials.map((mat) => (
                      <div
                        key={mat.key}
                        className={`flex items-center justify-between rounded-xl border-[1.5px] px-2.5 py-2 text-xs ${mat.chipClass}`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-ink-primary">
                          <MaterialArtIcon materialKey={mat.key} size={19} />
                          {mat.label}
                        </span>
                        <span className={`font-extrabold ${mat.valueClass}`}>
                          +{formatNumber(totalMaterials[mat.key])}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {visibleSetMaterials.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {visibleSetMaterials.map(({ setId, amount, materialName }) => (
                      <span
                        key={setId}
                        className="cel-badge gap-1.5 rounded-xl bg-[#FEF3C7] px-2.5 py-1.5 text-xs text-[#92400E]"
                      >
                        <SetCrestIcon setId={setId} size={18} />
                        <span>
                          +{formatNumber(amount)} {materialName}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-secondary">No materials earned.</p>
            )}
          </section>

          {/* Gear & Auto-Salvage Summary */}
          <section aria-label="Gear loot summary" className="space-y-2">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-ink-primary">
                <Package className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                {summary.itemsKept.length} Items Kept
              </span>
              {totalSalvagedItems > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#B45309]">
                  <Recycle className="h-3.5 w-3.5" aria-hidden="true" />
                  {totalSalvagedItems} Auto-Salvaged
                </span>
              )}
            </div>

            {totalSalvagedItems > 0 && (
              <div className="rpg-panel px-3 py-2 text-[11px] text-ink-secondary tabular-nums">
                Salvage yield included above:{' '}
                <span className="text-ink-primary font-extrabold">
                  {[
                    summary.autoSalvagedMaterials.ironShards > 0
                      ? `+${formatNumber(summary.autoSalvagedMaterials.ironShards)} Iron`
                      : null,
                    summary.autoSalvagedMaterials.arcaneDust > 0
                      ? `+${formatNumber(summary.autoSalvagedMaterials.arcaneDust)} Dust`
                      : null,
                    summary.autoSalvagedMaterials.starCores > 0
                      ? `+${formatNumber(summary.autoSalvagedMaterials.starCores)} Cores`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(', ') || '0'}
                </span>
                {summary.bagOverflowSalvagedCount > 0 && (
                  <span className="text-[#B45309] font-bold">
                    {' '}
                    ({summary.bagOverflowSalvagedCount} overflow from full bag)
                  </span>
                )}
              </div>
            )}

            {previewItems.length > 0 && (
              <div className="space-y-1.5">
                {previewItems.map((item) => {
                  const rStyle = LIGHT_RARITY_TEXT[item.rarity];
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border-2 px-2.5 py-2 text-xs ${rStyle.borderClass}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GearArtwork
                          slot={item.slot}
                          rarity={item.rarity}
                          archetype={item.archetype}
                          setId={item.setId}
                          iLvl={item.iLvl}
                          evolution={item.evolution}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className={`font-extrabold truncate block ${rStyle.textClass}`}>
                            {item.name}
                          </span>
                          <span className="text-[10px] font-bold text-ink-secondary inline-flex items-center gap-1 flex-wrap">
                            <span>{SLOT_LABELS[item.slot]}</span>
                            {(item.evolution ?? 0) > 0 && (
                              <span
                                title={`Evolved Gear +${item.evolution}`}
                                className="cel-badge rounded bg-[#F3E8FF] px-1 py-0.5 text-[9px] text-[#6B21A8] tabular-nums leading-none"
                              >
                                +{item.evolution}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-ink-primary tabular-nums shrink-0">
                        GS {formatNumber(item.gearScore)}
                      </span>
                    </div>
                  );
                })}
                {summary.itemsKept.length > previewItems.length && (
                  <p className="text-[11px] font-bold text-ink-secondary text-center">
                    +{summary.itemsKept.length - previewItems.length} more items ready to claim
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Footer CTA */}
        <div className="shrink-0 flex items-center gap-2 px-4 py-3 border-t-2 border-[#1E2436] bg-[#F3EAD8]">
          <button
            type="button"
            onClick={handleClaim}
            className="rpg-btn-gold w-full min-h-[48px] rounded-xl text-sm inline-flex items-center justify-center gap-2"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Claim Rewards
          </button>
        </div>
      </div>
    </div>
  );
}
