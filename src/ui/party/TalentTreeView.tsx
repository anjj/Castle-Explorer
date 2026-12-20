import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Info,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { HEROES_BY_ID, getHeroBranchTalents } from '../../data';
import {
  canAllocateTalentNode,
  deallocateTalentNode,
  getSpentTalentPoints,
  getTotalTalentPoints,
} from '../../engine';
import { SoundFX } from '../../engine/audio';
import type {
  BranchId,
  HeroId,
  SaveDataV1,
  TalentNodeDef,
} from '../../types/game';

export interface TalentTreeViewProps {
  heroId: HeroId;
  save: SaveDataV1;
  onSwitchBranch: (heroId: HeroId, branch: BranchId) => void;
  onAllocateTalent: (heroId: HeroId, nodeId: string) => void;
  onDeallocateTalent: (heroId: HeroId, nodeId: string) => void;
  onResetTalents: (heroId: HeroId) => void;
}

export function TalentTreeView({
  heroId,
  save,
  onSwitchBranch,
  onAllocateTalent,
  onDeallocateTalent,
  onResetTalents,
}: TalentTreeViewProps) {
  const heroDef = HEROES_BY_ID[heroId];
  const heroState = save.heroes[heroId];
  const activeBranch = heroState.activeBranch;

  const totalPoints = getTotalTalentPoints(
    save.progression.highestClearedFloor,
    save.castle.barracksLevel,
    save.progression.evolution ?? 0,
  );
  const spentPoints = getSpentTalentPoints(
    heroState.allocatedTalents,
    heroId,
    activeBranch,
  );
  const unspentPoints = Math.max(0, totalPoints - spentPoints);

  const branchNodes = useMemo(
    () => getHeroBranchTalents(heroId, activeBranch),
    [heroId, activeBranch],
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string>(
    branchNodes[0]?.id ?? '',
  );
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [focusedInfoNodeId, setFocusedInfoNodeId] = useState<string | null>(null);
  const [burstNode, setBurstNode] = useState<{ nodeId: string; seq: number } | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  // Reset selected node whenever hero or branch changes
  useEffect(() => {
    if (!branchNodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(branchNodes[0]?.id ?? '');
    }
  }, [branchNodes, selectedNodeId]);

  // Clear hover/focus tooltips and open modal when hero or branch changes
  useEffect(() => {
    setInspectedNodeId(null);
    setHoveredNodeId(null);
    setFocusedInfoNodeId(null);
  }, [heroId, activeBranch]);

  // Dismiss Talent Details Modal on Escape key
  useEffect(() => {
    if (!inspectedNodeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        SoundFX.playClick();
        setInspectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedNodeId]);

  const tier1Left = branchNodes.find((n) => n.tier === 1 && n.slot === 'left');
  const tier1Right = branchNodes.find((n) => n.tier === 1 && n.slot === 'right');
  const tier2Center = branchNodes.find((n) => n.tier === 2);
  const tier3Left = branchNodes.find((n) => n.tier === 3 && n.slot === 'left');
  const tier3Right = branchNodes.find((n) => n.tier === 3 && n.slot === 'right');
  const tier4Capstone = branchNodes.find((n) => n.tier === 4);

  const selectedNode: TalentNodeDef | undefined =
    branchNodes.find((n) => n.id === selectedNodeId) ?? branchNodes[0];

  const selectedRank = selectedNode
    ? Math.max(0, Math.floor(heroState.allocatedTalents[selectedNode.id] ?? 0))
    : 0;
  const allocateCheck = selectedNode
    ? canAllocateTalentNode(selectedNode.id, heroState, totalPoints)
    : { allowed: false, reason: '' };
  const canRemoveSelected = selectedNode
    ? deallocateTalentNode(heroState, selectedNode.id) !== heroState
    : false;

  const inspectedNode: TalentNodeDef | undefined = inspectedNodeId
    ? branchNodes.find((n) => n.id === inspectedNodeId)
    : undefined;
  const inspectedRank = inspectedNode
    ? Math.max(0, Math.floor(heroState.allocatedTalents[inspectedNode.id] ?? 0))
    : 0;
  const inspectedIsMaxed = inspectedNode ? inspectedRank >= inspectedNode.maxRank : false;
  const inspectedAllocateCheck = inspectedNode
    ? canAllocateTalentNode(inspectedNode.id, heroState, totalPoints)
    : { allowed: false, reason: '' };
  const canRemoveInspected = inspectedNode
    ? deallocateTalentNode(heroState, inspectedNode.id) !== heroState
    : false;

  const tier2Unlocked = spentPoints >= 3;
  const tier3Unlocked = spentPoints >= 4;
  const tier4Unlocked = spentPoints >= 8;

  const triggerAllocate = (nodeId: string) => {
    SoundFX.playTalentPoint();
    onAllocateTalent(heroId, nodeId);
    setBurstNode({ nodeId, seq: Date.now() });
    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
    }
    burstTimerRef.current = window.setTimeout(() => {
      setBurstNode(null);
    }, 520);
  };

  const handleNodeTap = (node: TalentNodeDef) => {
    if (selectedNodeId === node.id) {
      const check = canAllocateTalentNode(node.id, heroState, totalPoints);
      if (check.allowed) {
        triggerAllocate(node.id);
      } else {
        SoundFX.playClick();
      }
    } else {
      SoundFX.playClick();
      setSelectedNodeId(node.id);
    }
  };

  const handleInspectNode = (node: TalentNodeDef) => {
    SoundFX.playClick();
    setSelectedNodeId(node.id);
    setInspectedNodeId(node.id);
    setHoveredNodeId(null);
    setFocusedInfoNodeId(null);
  };

  const handleCloseModal = () => {
    SoundFX.playClick();
    setInspectedNodeId(null);
  };

  const renderNodeCard = (node: TalentNodeDef | undefined, isCapstone = false) => {
    if (!node) return null;
    const rank = Math.max(0, Math.floor(heroState.allocatedTalents[node.id] ?? 0));
    const isMaxed = rank >= node.maxRank;
    const isLocked = spentPoints < node.pointsRequiredInBranch;
    const isSelected = selectedNode?.id === node.id;
    const canAlloc = canAllocateTalentNode(node.id, heroState, totalPoints).allowed;
    const isBursting = burstNode?.nodeId === node.id;

    // Inline card effect hint & tooltip copy (active rank if invested, else Rank 1 preview)
    const activeEffectText =
      rank > 0
        ? (node.descriptionByRank[
            Math.min(rank - 1, node.descriptionByRank.length - 1)
          ] ??
          node.descriptionByRank[0] ??
          '')
        : (node.descriptionByRank[0] ?? '');

    // Next rank preview shown in tooltip whenever node is not yet maxed
    const nextRankNumber = rank > 0 ? rank + 1 : 2;
    const nextRankText =
      !isMaxed && rank > 0
        ? (node.descriptionByRank[rank] ?? null)
        : !isMaxed && rank === 0 && node.maxRank > 1
          ? (node.descriptionByRank[1] ?? null)
          : null;

    const showTooltip =
      !inspectedNodeId &&
      (hoveredNodeId === node.id || focusedInfoNodeId === node.id);

    const tooltipAlignClass =
      node.slot === 'left'
        ? 'left-0'
        : node.slot === 'right'
          ? 'right-0'
          : 'left-1/2 -translate-x-1/2';

    const caretAlignClass =
      node.slot === 'left'
        ? 'left-6'
        : node.slot === 'right'
          ? 'right-6'
          : 'left-1/2 -translate-x-1/2';

    return (
      <div
        key={node.id}
        className={`relative h-full w-full ${showTooltip ? 'z-30' : ''}`}
        onPointerDown={(e) => {
          lastPointerTypeRef.current = e.pointerType;
          if (e.pointerType === 'touch') {
            setHoveredNodeId(null);
          }
        }}
        onPointerEnter={(e) => {
          lastPointerTypeRef.current = e.pointerType;
          if (e.pointerType !== 'touch') {
            setHoveredNodeId(node.id);
          }
        }}
        onPointerLeave={() => {
          setHoveredNodeId((curr) => (curr === node.id ? null : curr));
        }}
        onMouseEnter={() => {
          if (lastPointerTypeRef.current !== 'touch') {
            setHoveredNodeId(node.id);
          }
        }}
        onMouseLeave={() => {
          setHoveredNodeId((curr) => (curr === node.id ? null : curr));
        }}
      >
        {/* Layer 3a: WoW-Style Flat Cel-Shaded Hover / Focus Tooltip */}
        {showTooltip && (
          <div
            id={`talent-tooltip-${node.id}`}
            role="tooltip"
            className={`absolute bottom-full mb-2 ${tooltipAlignClass} w-[240px] max-w-[82vw] z-30 pointer-events-none rounded-xl bg-[#FFFDF8] border-2 border-[#1E2436] p-2.5 shadow-[0_4px_0_#1E2436] text-left space-y-1.5`}
          >
            {/* Header: Name, Tier, Rank X/Y */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  {isCapstone && (
                    <Crown
                      className="h-3.5 w-3.5 shrink-0 text-[#B45309]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-display text-xs font-extrabold text-[#1E2436] leading-tight">
                    {node.name}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`rounded border border-[#1E2436] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                      isCapstone
                        ? 'bg-[#FEF3C7] text-[#78350F]'
                        : 'bg-[#F4ECDC] text-ink-secondary'
                    }`}
                  >
                    {isCapstone ? 'Tier 4 Capstone' : `Tier ${node.tier}`}
                  </span>
                  {isLocked && (
                    <span className="text-[10px] font-extrabold text-[#B45309] tabular-nums">
                      Req {node.pointsRequiredInBranch} pts
                    </span>
                  )}
                </div>
              </div>

              <span
                className={`shrink-0 rounded-md border-[1.5px] border-[#1E2436] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                  isMaxed
                    ? 'bg-[#B45309] text-[#FFFDF8]'
                    : rank > 0
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#F4ECDC] text-[#1E2436]'
                }`}
              >
                Rank {rank}/{node.maxRank}
              </span>
            </div>

            {/* Full Untruncated Active (or Rank 1) Effect */}
            <div
              className={`rounded-lg border-[1.5px] px-2 py-1.5 text-[11px] leading-snug ${
                rank > 0
                  ? 'bg-emerald-50 border-emerald-700 text-[#1E2436]'
                  : 'bg-[#F4ECDC] border-[#C5B597] text-[#1E2436]'
              }`}
            >
              <div
                className={`text-[10px] font-extrabold uppercase tracking-wide mb-0.5 ${
                  rank > 0 ? 'text-emerald-800' : 'text-[#78350F]'
                }`}
              >
                {rank > 0
                  ? isMaxed
                    ? `Rank ${rank} · Active (Maxed)`
                    : `Rank ${rank} · Active`
                  : isLocked
                    ? 'Rank 1 · Preview'
                    : 'Rank 1 · Next'}
              </div>
              <p className="font-semibold text-[#1E2436]">{activeEffectText}</p>
            </div>

            {/* Next Rank Preview (when not maxed) */}
            {nextRankText && (
              <div className="rounded-lg border-[1.5px] border-[#D97706] bg-[#FFFBEB] px-2 py-1.5 text-[11px] leading-snug">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-[#92400E] mb-0.5">
                  {rank > 0 ? `Next · Rank ${nextRankNumber}` : `Rank ${nextRankNumber} · Preview`}
                </div>
                <p className="font-semibold text-[#1E2436]">{nextRankText}</p>
              </div>
            )}

            <div className="text-[10px] font-bold text-ink-secondary">
              Click (i) for all ranks &amp; rank controls
            </div>

            {/* Flat Cel-Shaded Tooltip Pointer */}
            <span
              aria-hidden="true"
              className={`absolute -bottom-[6px] ${caretAlignClass} h-2.5 w-2.5 rotate-45 bg-[#FFFDF8] border-r-2 border-b-2 border-[#1E2436]`}
            />
          </div>
        )}

        {/* Layer 1: Main Interactive Talent Card Button (Title + 2-line Inline Hint + Status) */}
        <button
          key={isBursting ? `${node.id}-${burstNode.seq}` : node.id}
          type="button"
          onClick={() => handleNodeTap(node)}
          aria-pressed={isSelected}
          aria-label={`${node.name}, Tier ${node.tier}, rank ${rank} of ${node.maxRank}. ${activeEffectText}${
            isLocked ? ` Locked, requires ${node.pointsRequiredInBranch} points.` : ''
          }`}
          className={`w-full h-full min-h-[108px] rounded-xl border-2 p-2.5 text-left transition-all flex flex-col justify-between gap-1.5 active:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isBursting ? 'anim-pop-in anim-forge-burst' : ''
          } ${
            isSelected
              ? isCapstone
                ? 'bg-[#FDE68A] border-[#1E2436] ring-2 ring-amber-500 ring-offset-1 ring-offset-[#EFE6D5] shadow-[0_4px_0_#B45309]'
                : 'bg-[#FFFDF8] border-[#1E2436] ring-2 ring-amber-500 ring-offset-1 ring-offset-[#EFE6D5] shadow-[0_4px_0_#D97706]'
              : rank > 0
                ? isCapstone
                  ? 'bg-[#FEF3C7] border-[#1E2436] shadow-[0_3.5px_0_#B45309]'
                  : 'bg-[#FFFBEB] border-[#1E2436] shadow-[0_3px_0_#D97706] hover:bg-[#FEF7DC]'
                : isLocked
                  ? 'bg-[#E3D7C0]/85 border-[#A89779] opacity-80 hover:opacity-95 shadow-[0_2px_0_#C2B295]'
                  : canAlloc
                    ? 'bg-[#FFFDF8] border-[#1E2436] shadow-[0_3px_0_#CBBDA4] hover:bg-[#FFFBEB]'
                    : 'bg-[#FAF4E8] border-[#7E7059] shadow-[0_2.5px_0_#CBBDA4]'
          }`}
        >
          <div className="space-y-1">
            {/* Title + Rank Pill */}
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  {isCapstone && (
                    <Crown
                      className={`h-3.5 w-3.5 shrink-0 ${
                        rank > 0 ? 'text-[#B45309]' : 'text-[#D97706]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  {isLocked && !isCapstone && (
                    <Lock className="h-3 w-3 text-[#6E5C41] shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`text-xs font-extrabold leading-snug line-clamp-2 ${
                      isCapstone ? 'font-display tracking-wide' : ''
                    } ${
                      rank > 0
                        ? 'text-[#78350F]'
                        : isLocked
                          ? 'text-[#5E4E37]'
                          : 'text-ink-primary'
                    }`}
                  >
                    {node.name}
                  </span>
                </div>
              </div>

              <span
                className={`shrink-0 rounded-md border-[1.5px] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                  isMaxed
                    ? 'bg-[#B45309] border-[#1E2436] text-[#FFFDF8] shadow-[0_1.5px_0_#78350F]'
                    : rank > 0
                      ? 'bg-emerald-600 border-[#1E2436] text-white shadow-[0_1.5px_0_#065F46]'
                      : isLocked
                        ? 'bg-[#D8CAB0] border-[#8E7D63] text-[#5E4E37]'
                        : 'bg-[#F4ECDC] border-[#1E2436] text-ink-primary'
                }`}
              >
                {rank}/{node.maxRank}
              </span>
            </div>

            {/* Inline 2-Line Effect Hint Directly Inside Every Card */}
            <p
              className={`text-[11px] leading-snug line-clamp-2 ${
                rank > 0
                  ? 'font-bold text-[#4A2B0E]'
                  : isLocked
                    ? 'font-semibold text-[#5E4E37]'
                    : 'font-semibold text-ink-secondary'
              }`}
            >
              {activeEffectText}
            </p>
          </div>

          {/* Card Footer Status (pr-8 keeps clean gap from sibling Info button) */}
          <div className="flex items-center justify-between gap-1 pr-8 min-h-[22px] text-[10px]">
            <span className="font-bold text-ink-secondary shrink-0">
              {isCapstone ? 'Capstone' : `Tier ${node.tier}`}
            </span>
            {isLocked ? (
              <span className="text-[#5E4E37] font-extrabold tabular-nums truncate">
                Req {node.pointsRequiredInBranch} pts
              </span>
            ) : canAlloc ? (
              <span className="text-[#B45309] font-extrabold truncate">
                Tap to invest
              </span>
            ) : isMaxed ? (
              <span className="text-emerald-700 font-extrabold inline-flex items-center gap-0.5 shrink-0">
                <Check className="h-2.5 w-2.5" aria-hidden="true" />
                Maxed
              </span>
            ) : null}
          </div>
        </button>

        {/* Layer 2: Valid-HTML Sibling Flat Cel-Shaded Info (i) Button */}
        <button
          type="button"
          onClick={() => handleInspectNode(node)}
          onFocus={() => {
            if (lastPointerTypeRef.current !== 'touch') {
              setFocusedInfoNodeId(node.id);
            }
          }}
          onBlur={() => {
            setFocusedInfoNodeId((curr) => (curr === node.id ? null : curr));
          }}
          aria-label={`Inspect ${node.name} details`}
          aria-describedby={showTooltip ? `talent-tooltip-${node.id}` : undefined}
          title="View all ranks"
          className={`absolute bottom-2 right-2 z-10 h-7 w-7 rounded-lg border-2 border-[#1E2436] flex items-center justify-center transition-all active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            isSelected
              ? 'bg-[#FEF3C7] text-[#78350F] shadow-[0_2px_0_#B45309] hover:bg-[#FDE68A]'
              : isLocked
                ? 'bg-[#EFE6D5] text-[#4E402C] shadow-[0_2px_0_#8E7D63] hover:bg-[#FFFDF8]'
                : 'bg-[#F4ECDC] text-[#1E2436] shadow-[0_2px_0_#B5A488] hover:bg-[#FEF3C7] hover:text-[#78350F]'
          }`}
        >
          <Info className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Ornate Cel-Shaded Brass/Gold Branch A vs Branch B Switcher */}
      <div
        className="grid grid-cols-2 gap-2"
        role="radiogroup"
        aria-label="Talent specialization branch"
      >
        {(['A', 'B'] as const).map((branchId) => {
          const meta = heroDef.branches[branchId];
          const isActive = activeBranch === branchId;
          const branchSpent = getSpentTalentPoints(
            heroState.allocatedTalents,
            heroId,
            branchId,
          );

          return (
            <button
              key={branchId}
              type="button"
              role="radio"
              aria-checked={isActive}
              onClick={() => {
                if (!isActive) {
                  SoundFX.playClick();
                  onSwitchBranch(heroId, branchId);
                }
              }}
              className={`relative rounded-2xl border-2 p-2.5 text-left transition-all min-h-[82px] flex flex-col justify-between active:translate-y-[2px] ${
                isActive
                  ? 'bg-[#FEF3C7] border-[#1E2436] shadow-[0_4px_0_#D97706]'
                  : 'rpg-card hover:brightness-[1.02]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-secondary">
                  Branch {branchId}
                </span>
                {isActive ? (
                  <span className="cel-badge gap-0.5 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] uppercase text-white">
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    Active
                  </span>
                ) : (
                  <span className="text-[10px] font-extrabold text-ink-muted tabular-nums">
                    {branchSpent} pts
                  </span>
                )}
              </div>

              <div className="mt-1">
                <div
                  className={`font-display text-sm font-extrabold leading-tight ${
                    isActive ? 'text-[#78350F]' : 'text-ink-primary'
                  }`}
                >
                  {meta.name}
                </div>
                <div className="text-[10px] font-semibold text-ink-secondary leading-snug mt-0.5 line-clamp-2">
                  {meta.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Points Summary & Free Reset */}
      <div className="rpg-card flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0 tabular-nums">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-extrabold text-ink-primary">
              Points:{' '}
              <span className="text-[#B45309]">
                {spentPoints} / {totalPoints}
              </span>
            </span>
            {unspentPoints > 0 && (
              <span className="cel-badge rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-[#78350F]">
                {unspentPoints} Available
              </span>
            )}
          </div>
          <p className="text-[10px] font-semibold text-ink-secondary mt-0.5">
            {totalPoints === 0
              ? 'Clear Floor 1 or upgrade Barracks Lv. 2 to earn your first point.'
              : 'Free branch switch & respec anytime outside combat.'}
          </p>
        </div>

        <button
          type="button"
          disabled={spentPoints === 0}
          onClick={() => {
            SoundFX.playClick();
            onResetTalents(heroId);
          }}
          className="rpg-btn-stone shrink-0 min-h-[38px] px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Free
        </button>
      </div>

      {/* Connected 4-Tier Vertical Sunlit Cel Parchment WoW Tree */}
      <div className="rounded-2xl bg-[#EFE6D5] border-2 border-[#1E2436] p-3 shadow-[0_4px_0_#CBBDA4]">
        {/* Tier 1: Left & Right (0/3 each) */}
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B4B34] mb-1.5 flex items-center justify-between">
          <span>Tier 1 · Foundation</span>
          <span className="text-emerald-700">Unlocked</span>
        </div>
        <div className="grid grid-cols-2 items-stretch gap-2.5">
          {renderNodeCard(tier1Left)}
          {renderNodeCard(tier1Right)}
        </div>

        {/* Crisp Golden Brass Connector T1 -> T2 */}
        <div className="relative h-7 flex items-center justify-center" aria-hidden="true">
          <div
            className="w-1/2 h-3.5 border-x-[3px] border-b-[3px] rounded-b-lg -mt-3.5 transition-colors"
            style={{
              borderColor: tier2Unlocked ? '#D97706' : '#B5A488',
            }}
          />
          <div
            className="absolute bottom-0 w-[3px] h-3.5 transition-colors"
            style={{
              backgroundColor: tier2Unlocked ? '#D97706' : '#B5A488',
            }}
          />
        </div>

        {/* Tier 2: Center (0/1, req 3) */}
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B4B34] mb-1.5 flex items-center justify-between tabular-nums">
          <span>Tier 2 · Signature Upgrade</span>
          <span className={tier2Unlocked ? 'text-emerald-700' : 'text-[#6E5C41]'}>
            {tier2Unlocked ? 'Unlocked' : `Req 3 pts (${spentPoints}/3)`}
          </span>
        </div>
        <div className="max-w-[78%] mx-auto">{renderNodeCard(tier2Center)}</div>

        {/* Crisp Golden Brass Connector T2 -> T3 */}
        <div className="relative h-7 flex items-center justify-center" aria-hidden="true">
          <div
            className="absolute top-0 w-[3px] h-3.5 transition-colors"
            style={{
              backgroundColor: tier3Unlocked ? '#D97706' : '#B5A488',
            }}
          />
          <div
            className="w-1/2 h-3.5 border-x-[3px] border-t-[3px] rounded-t-lg mt-3.5 transition-colors"
            style={{
              borderColor: tier3Unlocked ? '#D97706' : '#B5A488',
            }}
          />
        </div>

        {/* Tier 3: Left & Right (0/2 each, req 4) */}
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B4B34] mb-1.5 flex items-center justify-between tabular-nums">
          <span>Tier 3 · Specialization</span>
          <span className={tier3Unlocked ? 'text-emerald-700' : 'text-[#6E5C41]'}>
            {tier3Unlocked ? 'Unlocked' : `Req 4 pts (${spentPoints}/4)`}
          </span>
        </div>
        <div className="grid grid-cols-2 items-stretch gap-2.5">
          {renderNodeCard(tier3Left)}
          {renderNodeCard(tier3Right)}
        </div>

        {/* Crisp Golden Brass Connector T3 -> T4 */}
        <div className="relative h-7 flex items-center justify-center" aria-hidden="true">
          <div
            className="w-1/2 h-3.5 border-x-[3px] border-b-[3px] rounded-b-lg -mt-3.5 transition-colors"
            style={{
              borderColor: tier4Unlocked ? '#D97706' : '#B5A488',
            }}
          />
          <div
            className="absolute bottom-0 w-[3px] h-3.5 transition-colors"
            style={{
              backgroundColor: tier4Unlocked ? '#D97706' : '#B5A488',
            }}
          />
        </div>

        {/* Tier 4: Capstone Center (0/1, req 8) */}
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#78350F] mb-1.5 flex items-center justify-between tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Crown className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
            Tier 4 · Capstone
          </span>
          <span className={tier4Unlocked ? 'text-emerald-700' : 'text-[#6E5C41]'}>
            {tier4Unlocked ? 'Unlocked' : `Req 8 pts (${spentPoints}/8)`}
          </span>
        </div>
        <div className="max-w-[86%] mx-auto">
          {renderNodeCard(tier4Capstone, true)}
        </div>
      </div>

      {/* Selected Node Detail Inspector + Mobile-Friendly +1 / -1 Controls */}
      {selectedNode && (
        <section
          aria-label="Selected talent details"
          className="rpg-card p-3.5 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-display text-sm font-extrabold text-ink-primary">
                  {selectedNode.name}
                </h3>
                <span className="cel-badge rounded-md bg-[#F4ECDC] px-1.5 py-0.5 text-[10px] text-ink-secondary">
                  {selectedNode.tier === 4
                    ? 'Tier 4 Capstone'
                    : `Tier ${selectedNode.tier}`}
                </span>
              </div>
              {selectedNode.pointsRequiredInBranch > 0 && (
                <p
                  className={`text-[11px] font-bold mt-0.5 tabular-nums ${
                    spentPoints >= selectedNode.pointsRequiredInBranch
                      ? 'text-emerald-700'
                      : 'text-[#B45309]'
                  }`}
                >
                  Requires {selectedNode.pointsRequiredInBranch} points in{' '}
                  {heroDef.branches[activeBranch].name} ({spentPoints}/
                  {selectedNode.pointsRequiredInBranch})
                </p>
              )}
            </div>

            <span className="cel-badge rounded-lg bg-amber-100 px-2 py-1 text-xs text-[#78350F] tabular-nums shrink-0">
              Rank {selectedRank} / {selectedNode.maxRank}
            </span>
          </div>

          {/* Full Rank Descriptions */}
          <div className="space-y-1.5">
            {selectedNode.descriptionByRank.map((desc, idx) => {
              const rankNum = idx + 1;
              const isCurrent = rankNum === selectedRank;
              const isNext = rankNum === selectedRank + 1;

              return (
                <div
                  key={rankNum}
                  className={`rounded-xl border-[1.5px] px-2.5 py-2 text-xs leading-relaxed ${
                    isCurrent
                      ? 'bg-emerald-50 border-emerald-600 text-ink-primary'
                      : isNext
                        ? 'bg-amber-50 border-amber-500 text-ink-primary'
                        : 'bg-[#F4ECDC] border-[#D4C5AA] text-ink-secondary'
                  }`}
                >
                  <span
                    className={`font-extrabold mr-1.5 ${
                      isCurrent
                        ? 'text-emerald-800'
                        : isNext
                          ? 'text-[#92400E]'
                          : 'text-ink-secondary'
                    }`}
                  >
                    Rank {rankNum}
                    {isCurrent ? ' (Active)' : isNext ? ' (Next)' : ''}:
                  </span>
                  {desc}
                </div>
              );
            })}
          </div>

          {/* Dedicated +1 / -1 Tactile Controls */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={!canRemoveSelected}
              onClick={() => {
                SoundFX.playClick();
                onDeallocateTalent(heroId, selectedNode.id);
              }}
              aria-label={`Remove 1 point from ${selectedNode.name}`}
              className="rpg-btn-stone min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
              Remove (-1)
            </button>

            <button
              type="button"
              disabled={!allocateCheck.allowed}
              onClick={() => triggerAllocate(selectedNode.id)}
              aria-label={`Allocate 1 point to ${selectedNode.name}`}
              className={`min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5 ${
                allocateCheck.allowed
                  ? 'rpg-btn-gold'
                  : 'rpg-btn-stone opacity-55 cursor-not-allowed'
              }`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Allocate (+1)
            </button>
          </div>

          {!allocateCheck.allowed && allocateCheck.reason && (
            <p className="text-[11px] font-semibold text-ink-secondary text-center">
              {allocateCheck.reason}
            </p>
          )}
        </section>
      )}

      {/* Layer 3b: Full-Viewport Flat Cel-Shaded Talent Details Modal */}
      {inspectedNode && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1E2436]/60 p-2 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="talent-detail-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCloseModal();
            }
          }}
        >
          <div className="anim-pop-in flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border-2 border-[#1E2436] bg-[#FFFDF8] shadow-[0_6px_0_#1E2436,0_20px_45px_rgba(30,36,54,0.38)] text-ink-primary">
            {/* Flat Cel-Shaded Modal Header */}
            <div
              className={`shrink-0 flex items-start justify-between gap-3 border-b-2 border-[#1E2436] px-4 py-3 ${
                inspectedNode.tier === 4 ? 'bg-[#FEF3C7]' : 'bg-[#F4ECDC]'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-secondary truncate">
                  {heroDef.name} · {heroDef.branches[activeBranch].name} (Branch{' '}
                  {activeBranch})
                </p>
                <div className="flex items-center gap-1.5">
                  {inspectedNode.tier === 4 && (
                    <Crown
                      className="h-4 w-4 shrink-0 text-[#B45309]"
                      aria-hidden="true"
                    />
                  )}
                  <h2
                    id="talent-detail-modal-title"
                    className="font-display text-base font-extrabold text-[#1E2436] leading-tight"
                  >
                    {inspectedNode.name}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                aria-label={`Close ${inspectedNode.name} details`}
                className="rpg-btn-stone flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#1E2436] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body: Chips + All Ranks Untruncated Descriptions */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* Tier/Capstone Badge, Rank Pill, Branch Point Requirement Chip */}
              <div className="flex items-center gap-1.5 flex-wrap tabular-nums">
                <span
                  className={`cel-badge gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                    inspectedNode.tier === 4
                      ? 'bg-[#FDE68A] text-[#78350F]'
                      : 'bg-[#F4ECDC] text-[#1E2436]'
                  }`}
                >
                  {inspectedNode.tier === 4 ? (
                    <>
                      <Crown className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                      Tier 4 · Capstone
                    </>
                  ) : (
                    `Tier ${inspectedNode.tier}`
                  )}
                </span>

                <span
                  className={`cel-badge rounded-md px-2 py-0.5 text-[11px] ${
                    inspectedIsMaxed
                      ? 'bg-[#B45309] text-[#FFFDF8]'
                      : inspectedRank > 0
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#FEF3C7] text-[#78350F]'
                  }`}
                >
                  Rank {inspectedRank} / {inspectedNode.maxRank}
                </span>

                {inspectedNode.pointsRequiredInBranch > 0 ? (
                  <span
                    className={`cel-badge gap-1 rounded-md px-2 py-0.5 text-[11px] ${
                      spentPoints >= inspectedNode.pointsRequiredInBranch
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-[#EFE6D5] text-[#5E4E37]'
                    }`}
                  >
                    {spentPoints >= inspectedNode.pointsRequiredInBranch ? (
                      <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3 text-[#6E5C41]" aria-hidden="true" />
                    )}
                    Req {inspectedNode.pointsRequiredInBranch} pts ({spentPoints}/
                    {inspectedNode.pointsRequiredInBranch})
                  </span>
                ) : (
                  <span className="cel-badge gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-900">
                    <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    No Branch Req
                  </span>
                )}

                <span className="cel-badge rounded-md bg-amber-100 px-2 py-0.5 text-[11px] text-[#78350F]">
                  {unspentPoints} {unspentPoints === 1 ? 'Point' : 'Points'} Free
                </span>
              </div>

              {/* All Ranks Full Untruncated Descriptions */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-ink-secondary">
                  All Ranks ({inspectedNode.maxRank}{' '}
                  {inspectedNode.maxRank === 1 ? 'Rank' : 'Ranks'})
                </h3>

                <div className="space-y-2">
                  {inspectedNode.descriptionByRank.map((desc, idx) => {
                    const rankNum = idx + 1;
                    const isCurrent = rankNum === inspectedRank;
                    const isNext = rankNum === inspectedRank + 1;

                    return (
                      <div
                        key={rankNum}
                        className={`rounded-xl border-2 px-3 py-2.5 text-xs leading-relaxed ${
                          isCurrent
                            ? 'bg-emerald-50 border-[#1E2436] shadow-[0_3px_0_#059669]'
                            : isNext
                              ? 'bg-[#FFFBEB] border-[#1E2436] shadow-[0_3px_0_#D97706]'
                              : 'bg-[#F4ECDC] border-[#C5B597]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            className={`text-[11px] font-extrabold uppercase tracking-wide ${
                              isCurrent
                                ? 'text-emerald-800'
                                : isNext
                                  ? 'text-[#92400E]'
                                  : 'text-ink-secondary'
                            }`}
                          >
                            Rank {rankNum}
                          </span>
                          {isCurrent ? (
                            <span className="cel-badge rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] uppercase text-white">
                              Active
                            </span>
                          ) : isNext ? (
                            <span className="cel-badge rounded-full bg-[#F59E0B] px-2 py-0.5 text-[9px] uppercase text-[#FFFDF8]">
                              Next
                            </span>
                          ) : null}
                        </div>
                        <p className="font-semibold text-[#1E2436]">{desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Flat Cel-Shaded Modal Footer: Remove (-1), Allocate (+1), Disabled Reason, Close CTA */}
            <div className="shrink-0 border-t-2 border-[#1E2436] bg-[#F4ECDC] px-4 py-3 space-y-2">
              {!inspectedAllocateCheck.allowed && inspectedAllocateCheck.reason && (
                <p
                  className={`rounded-lg border-[1.5px] border-[#1E2436] px-2.5 py-1.5 text-[11px] font-extrabold text-center ${
                    inspectedIsMaxed
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-[#FEF3C7] text-[#78350F]'
                  }`}
                >
                  {inspectedAllocateCheck.reason}
                </p>
              )}

              {inspectedRank > 0 &&
                !canRemoveInspected &&
                inspectedAllocateCheck.allowed && (
                  <p className="rounded-lg border-[1.5px] border-[#C5B597] bg-[#FFFDF8] px-2.5 py-1.5 text-[11px] font-bold text-ink-secondary text-center">
                    Remove higher-tier talents first to refund this rank.
                  </p>
                )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!canRemoveInspected}
                  onClick={() => {
                    SoundFX.playClick();
                    onDeallocateTalent(heroId, inspectedNode.id);
                  }}
                  aria-label={`Remove 1 point from ${inspectedNode.name}`}
                  className="rpg-btn-stone min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                  Remove (-1)
                </button>

                <button
                  type="button"
                  disabled={!inspectedAllocateCheck.allowed}
                  onClick={() => triggerAllocate(inspectedNode.id)}
                  aria-label={`Allocate 1 point to ${inspectedNode.name}`}
                  className={`min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5 ${
                    inspectedAllocateCheck.allowed
                      ? 'rpg-btn-gold'
                      : 'rpg-btn-stone opacity-55 cursor-not-allowed'
                  }`}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Allocate (+1)
                </button>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                className="rpg-btn-stone w-full min-h-[42px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
