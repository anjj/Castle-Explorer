import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Backpack,
  Castle,
  Flame,
  Hammer,
  Shield,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computePartyGearScore,
  formatNumber,
  getBagCapacity,
  getSpentTalentPoints,
  getTotalTalentPoints,
  getUnequippedItemCount,
} from '../../engine';
import { SoundFX, isMuted, subscribeMuted, toggleMuted } from '../../engine/audio';
import { MaterialArtIcon } from '../shared/GameArt';
import type { AppTab, MaterialKey, SaveDataV1 } from '../../types/game';

export interface AppShellProps {
  save: SaveDataV1;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  children: ReactNode;
}

const TOP_MATERIALS: ReadonlyArray<{
  key: MaterialKey;
  label: string;
  chipClass: string;
  textClass: string;
}> = [
  {
    key: 'ironShards',
    label: 'Iron Shards',
    chipClass: 'bg-[#F1F5F9] border-[#1E2436] shadow-[0_2px_0_#CBD5E1]',
    textClass: 'text-[#1E2436]',
  },
  {
    key: 'arcaneDust',
    label: 'Arcane Dust',
    chipClass: 'bg-[#FAF5FF] border-[#1E2436] shadow-[0_2px_0_#D8B4FE]',
    textClass: 'text-[#6B21A8]',
  },
  {
    key: 'starCores',
    label: 'Star Cores',
    chipClass: 'bg-[#EFF6FF] border-[#1E2436] shadow-[0_2px_0_#93C5FD]',
    textClass: 'text-[#1D4ED8]',
  },
  {
    key: 'bossEssence',
    label: 'Boss Essence',
    chipClass: 'bg-[#FFFBEB] border-[#1E2436] shadow-[0_2px_0_#FCD34D]',
    textClass: 'text-[#92400E]',
  },
];

export function AppShell({
  save,
  activeTab,
  onSelectTab,
  children,
}: AppShellProps) {
  const [muted, setMutedState] = useState<boolean>(() => isMuted());
  const mainScrollRef = useRef<HTMLElement | null>(null);

  // Live sync mute indicator whenever toggled from Castle Settings, Combat HUD, or Top Bar
  useEffect(() => {
    setMutedState(isMuted());
    return subscribeMuted(setMutedState);
  }, []);

  // Reset inner scroll area to top when switching tabs
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const handleToggleMute = () => {
    const nextMuted = toggleMuted();
    setMutedState(nextMuted);
    if (!nextMuted) {
      SoundFX.playClick();
    }
  };

  const handleSelectTab = (tab: AppTab) => {
    if (tab !== activeTab) {
      SoundFX.playTabSwitch();
    }
    onSelectTab(tab);
  };

  const partyGS = computePartyGearScore(save);
  const bagCount = getUnequippedItemCount(save);
  const bagCap = getBagCapacity(save.castle.vaultLevel);
  const bagNearFull = bagCount >= Math.ceil(bagCap * 0.9);

  const evolution = save.progression.evolution ?? 0;
  const totalTalentPoints = getTotalTalentPoints(
    save.progression.highestClearedFloor,
    save.castle.barracksLevel,
    evolution,
  );
  const hasUnspentTalents =
    totalTalentPoints > 0 &&
    save.party.activeHeroIds.some((heroId) => {
      const heroState = save.heroes[heroId];
      const spent = getSpentTalentPoints(
        heroState.allocatedTalents,
        heroId,
        heroState.activeBranch,
      );
      return spent < totalTalentPoints;
    });

  const hasForgeSetReady =
    save.materials.bossEssence > 0 &&
    save.progression.unlockedSetRecipes.length > 0;

  const hasPendingIdleLoot = save.pendingIdleLoot.clears > 0;

  const navItems: ReadonlyArray<{
    id: AppTab;
    label: string;
    icon: typeof Swords;
    badge?: ReactNode;
  }> = [
    {
      id: 'dungeon',
      label: 'Dungeon',
      icon: Swords,
      badge: hasPendingIdleLoot ? (
        <span
          className="absolute top-1 right-2 h-2.5 w-2.5 rounded-full bg-emerald-500 border border-[#1E2436] ring-1 ring-[#FFFDF8]"
          aria-label="Pending idle loot available"
        />
      ) : undefined,
    },
    {
      id: 'party',
      label: 'Party',
      icon: Shield,
      badge: hasUnspentTalents ? (
        <span
          className="absolute top-1 right-2 h-2.5 w-2.5 rounded-full bg-amber-400 border border-[#1E2436] ring-1 ring-[#FFFDF8] animate-pulse"
          aria-label="Unspent talent points available"
        />
      ) : undefined,
    },
    {
      id: 'gear',
      label: 'Gear',
      icon: Backpack,
      badge:
        bagCount > 0 ? (
          <span
            className={`absolute top-0.5 right-1 min-w-[18px] h-[17px] px-1 rounded-full text-[10px] font-extrabold leading-[15px] text-center tabular-nums border border-[#1E2436] shadow-2xs ${
              bagNearFull
                ? 'bg-red-600 text-white'
                : 'bg-[#1E2436] text-[#FFFDF8]'
            }`}
            aria-label={`${bagCount} items in bag`}
          >
            {bagCount}
          </span>
        ) : undefined,
    },
    {
      id: 'forge',
      label: 'Forge',
      icon: Hammer,
      badge: hasForgeSetReady ? (
        <span
          className="absolute top-1 right-2 h-2.5 w-2.5 rounded-full bg-amber-400 border border-[#1E2436] ring-1 ring-[#FFFDF8]"
          aria-label="Boss Essence ready for set forging"
        />
      ) : undefined,
    },
    {
      id: 'castle',
      label: 'Castle',
      icon: Castle,
    },
  ];

  return (
    <div className="fixed inset-0 h-dvh w-full bg-[#E3D6BF] flex justify-center overflow-hidden">
      <div className="relative flex flex-col w-full max-w-[540px] h-full min-h-0 bg-castle-bg text-ink-primary md:border-x-2 md:border-[#1E2436] md:shadow-[0_0_48px_rgba(30,36,54,0.22)]">
        {/* Fixed Cel-Shaded Top Header Bar */}
        <header className="shrink-0 z-20 bg-[#FFFDF8]/96 backdrop-blur-md border-b-2 border-[#1E2436] px-3 pt-safe pb-2 shadow-[0_3px_0_#CBBDA4]">
          {/* Row 1: Castle Explorer Crest, Max Floor pill, Party GS badge, Mute Toggle */}
          <div className="flex items-center justify-between gap-1.5 pt-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#F59E0B] border-2 border-[#1E2436] flex items-center justify-center shrink-0 shadow-[0_2px_0_#92400E]">
                <Flame className="h-4 w-4 text-[#FFFDF8]" aria-hidden="true" />
              </div>
              <span className="font-display text-[15px] font-extrabold tracking-wide text-ink-primary truncate">
                Castle Explorer
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <span
                className="cel-badge gap-1 rounded-full bg-[#F4ECDC] px-2 py-0.5 text-[11px] text-ink-secondary"
                title="Highest cleared floor"
              >
                <span>Max</span>
                <span className="text-[#B45309] font-extrabold">
                  F{save.progression.highestClearedFloor}
                </span>
              </span>
              {evolution > 0 && (
                <span
                  className="cel-badge gap-0.5 rounded-full bg-[#F3E8FF] px-2 py-0.5 text-[11px] text-[#6B21A8]"
                  title={`Dungeon Evolution +${evolution}`}
                >
                  +{evolution}
                </span>
              )}
              <span
                className="cel-badge gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] text-[#78350F]"
                title="Active 4-Hero Party Gear Score"
              >
                <Shield className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                <span>{formatNumber(partyGS)}</span>
              </span>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                aria-pressed={!muted}
                title={muted ? 'Sound Muted (Tap to unmute)' : 'Sound On (Tap to mute)'}
                className={`h-8 w-8 rounded-xl border-2 border-[#1E2436] flex items-center justify-center transition-transform active:translate-y-[2px] ${
                  muted
                    ? 'bg-[#EFE5D2] text-ink-muted shadow-[0_2px_0_#B5A488]'
                    : 'bg-[#FEF3C7] text-[#92400E] shadow-[0_2px_0_#B45309]'
                }`}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: 4 Hand-Inked Material Chips */}
          <div
            className="mt-2 grid grid-cols-4 gap-1.5"
            aria-label="Crafting and castle materials"
          >
            {TOP_MATERIALS.map((mat) => (
              <div
                key={mat.key}
                title={`${mat.label}: ${save.materials[mat.key].toLocaleString()}`}
                className={`flex items-center justify-between gap-1 rounded-lg border-[1.5px] px-1.5 py-1 min-w-0 ${mat.chipClass}`}
              >
                <MaterialArtIcon materialKey={mat.key} size={17} />
                <span
                  className={`text-[11px] font-extrabold tabular-nums truncate ${mat.textClass}`}
                >
                  {formatNumber(save.materials[mat.key])}
                </span>
              </div>
            ))}
          </div>
        </header>

        {/* Scrollable Active Tab Content with crisp spring entrance */}
        <main
          ref={mainScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain scroll-py-3 px-3 py-3"
        >
          <div key={activeTab} className="anim-tab-enter">
            {children}
          </div>
        </main>

        {/* Fixed Cel-Shaded Bottom Navigation Bar */}
        <nav
          aria-label="Primary navigation"
          className="shrink-0 z-20 bg-[#FFFDF8]/98 backdrop-blur-md border-t-2 border-[#1E2436] px-1.5 pt-1.5 pb-safe shadow-[0_-3px_0_rgba(203,189,164,0.45)]"
        >
          <div className="grid grid-cols-5 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold ${
                    isActive
                      ? 'bg-[#FBBF24] text-[#1E2436] border-2 border-[#1E2436] shadow-[0_3px_0_#92400E] -translate-y-0.5'
                      : 'text-ink-secondary hover:text-ink-primary hover:bg-[#F3EAD8] border-2 border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] ${
                      isActive ? 'text-[#1E2436] stroke-[2.4]' : 'text-ink-secondary'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[11px] leading-tight ${
                      isActive ? 'font-extrabold text-[#1E2436]' : 'font-bold'
                    }`}
                  >
                    {item.label}
                  </span>
                  {item.badge}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
