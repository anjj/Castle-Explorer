import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Castle,
  Check,
  Clock,
  Crown,
  Heart,
  Package,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  EVOLUTION_MAX_FLOOR,
  GEAR_SETS_BY_ID,
  HEROES_BY_ID,
  SET_IDS,
} from '../../data';
import { formatNumber, getHeroIdForArchetype } from '../../engine';
import { SoundFX } from '../../engine/audio';
import {
  GearArtwork,
  HeroPortrait,
  MaterialArtIcon,
  SetCrestIcon,
} from '../shared/GameArt';
import { ARCHETYPE_STYLES, STAT_LABELS } from '../shared/GearCard';
import type {
  CombatResult,
  GearItem,
  GearSlot,
  HeroId,
  HeroSkinId,
  MaterialKey,
  Rarity,
  SetId,
  StatModifier,
} from '../../types/game';

export interface EquippedSlotSummary {
  lowestGS: number;
  heroId?: HeroId;
  heroName?: string;
}

export const AUTO_PLAY_DELAY_SEC = 10;

export interface CombatResultModalProps {
  result: CombatResult;
  partyHeroOrder?: HeroId[];
  heroNames?: Partial<Record<HeroId, string>>;
  heroColors?: Partial<Record<HeroId, string>>;
  heroSkins?: Partial<Record<HeroId, HeroSkinId>>;
  onContinue: (action: 'next_floor' | 'retry' | 'castle') => void;
  onEquipLoot?: (itemId: string) => void;
  onSalvageLoot?: (itemId: string) => void;
  equippedSlotsSummary?: Partial<Record<GearSlot, EquippedSlotSummary>>;
  equippedGsByHero?: Partial<Record<HeroId, Record<GearSlot, number>>>;
  autoPlay?: boolean;
  onToggleAutoPlay?: () => void;
}

const DEFAULT_HERO_NAMES: Record<HeroId, string> = {
  valeria: 'Valeria',
  lyra: 'Lyra',
  kael: 'Kael',
  sylva: 'Sylva',
  morgana: 'Morgana',
};

const DEFAULT_HERO_COLORS: Record<HeroId, string> = {
  valeria: '#1D4ED8',
  lyra: '#059669',
  kael: '#DC2626',
  sylva: '#15803D',
  morgana: '#7E22CE',
};

const SET_LABELS: Record<SetId, string> = {
  bastions_aegis: "Bastion's Aegis",
  sacred_dawn: 'Sacred Dawn',
  crimson_fang: 'Crimson Fang',
  arcane_ash: 'Arcane Ash',
  sovereigns_banner: "Sovereign's Banner",
};

const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: 'Weapon',
  armor: 'Armor',
  trinket: 'Trinket',
};

const MATERIAL_META: Array<{
  key: MaterialKey;
  label: string;
  valueClass: string;
}> = [
  { key: 'ironShards', label: 'Iron Shards', valueClass: 'text-[#334155]' },
  { key: 'arcaneDust', label: 'Arcane Dust', valueClass: 'text-[#7E22CE]' },
  { key: 'starCores', label: 'Star Cores', valueClass: 'text-[#1D4ED8]' },
  { key: 'bossEssence', label: 'Boss Essence', valueClass: 'text-[#BE185D]' },
];

const RARITY_STYLES: Record<
  Rarity,
  {
    label: string;
    cardTint: string;
    glowClass: string;
    badgeBg: string;
    text: string;
  }
> = {
  blue: {
    label: 'Blue',
    cardTint: 'bg-[#EFF6FF]',
    glowClass: 'rarity-glow-blue',
    badgeBg: 'bg-[#DBEAFE] text-[#1D4ED8]',
    text: 'text-[#1D4ED8]',
  },
  epic: {
    label: 'Epic',
    cardTint: 'bg-[#FAF5FF]',
    glowClass: 'rarity-glow-epic',
    badgeBg: 'bg-[#F3E8FF] text-[#7E22CE]',
    text: 'text-[#7E22CE]',
  },
  legendary: {
    label: 'Legendary',
    cardTint: 'bg-[#FFFBEB]',
    glowClass: 'rarity-glow-legendary',
    badgeBg: 'bg-[#FEF3C7] text-[#B45309]',
    text: 'text-[#B45309]',
  },
  mystic: {
    label: 'Mystic',
    cardTint: 'bg-[#FDF2F8]',
    glowClass: 'rarity-glow-mystic',
    badgeBg: 'bg-[#FCE7F3] text-[#BE185D]',
    text: 'text-[#BE185D]',
  },
};

function formatDuration(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatAffix(mod: StatModifier): string {
  const label = STAT_LABELS[mod.stat];
  if (mod.mode === 'pct') {
    const pct = Math.round(mod.value * 1000) / 10;
    return `+${pct}% ${label}`;
  }
  return `+${formatNumber(mod.value)} ${label}`;
}

function resolvePartyHeroIds(
  result: CombatResult,
  partyHeroOrder?: HeroId[],
): HeroId[] {
  if (partyHeroOrder && partyHeroOrder.length > 0) {
    return partyHeroOrder;
  }
  const allHeroIds: HeroId[] = ['valeria', 'lyra', 'kael', 'sylva', 'morgana'];
  const active = allHeroIds.filter((id) => {
    const s = result.heroSummaries[id];
    if (!s) return false;
    return (
      result.survivingHeroes.includes(id) ||
      s.damageDealt > 0 ||
      s.healingDone > 0 ||
      s.damageTaken > 0
    );
  });
  return active.length > 0 ? active : allHeroIds.slice(0, 4);
}

export function CombatResultModal({
  result,
  partyHeroOrder,
  heroNames,
  heroColors,
  heroSkins,
  onContinue,
  onEquipLoot,
  onSalvageLoot,
  equippedSlotsSummary,
  equippedGsByHero,
  autoPlay = false,
  onToggleAutoPlay,
}: CombatResultModalProps) {
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);
  const triggeredRef = useRef(false);
  const [salvagedIds, setSalvagedIds] = useState<Set<string>>(() => new Set());
  const [equippedIds, setEquippedIds] = useState<Set<string>>(() => new Set());
  const [remainingMs, setRemainingMs] = useState(AUTO_PLAY_DELAY_SEC * 1000);
  const [countdownPaused, setCountdownPaused] = useState(false);

  const isVictory = result.outcome === 'victory';
  const canAutoAdvance = isVictory && result.floor < EVOLUTION_MAX_FLOOR;

  useEffect(() => {
    triggeredRef.current = false;
    setSalvagedIds(new Set());
    setEquippedIds(new Set());
    setRemainingMs(AUTO_PLAY_DELAY_SEC * 1000);
    setCountdownPaused(false);
    primaryButtonRef.current?.focus();
  }, [result]);

  useEffect(() => {
    if (!canAutoAdvance || !autoPlay || countdownPaused) return;

    const startMs = Date.now();
    const initialRemaining = remainingMs;
    if (initialRemaining <= 0) {
      if (!triggeredRef.current) {
        triggeredRef.current = true;
        onContinue('next_floor');
      }
      return;
    }

    const id = window.setInterval(() => {
      const elapsed = Date.now() - startMs;
      const next = Math.max(0, initialRemaining - elapsed);
      setRemainingMs(next);
      if (next <= 0) {
        window.clearInterval(id);
        if (!triggeredRef.current) {
          triggeredRef.current = true;
          onContinue('next_floor');
        }
      }
    }, 100);

    return () => window.clearInterval(id);
    // Intentionally re-arms only when autoPlay/pause/result changes, not every 100ms tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, canAutoAdvance, autoPlay, countdownPaused, onContinue]);

  const partyIds = resolvePartyHeroIds(result, partyHeroOrder);
  const durationForRate = Math.max(1, result.durationSec);

  const maxDamage = Math.max(
    1,
    ...partyIds.map((id) => result.heroSummaries[id]?.damageDealt ?? 0),
  );
  const maxHealing = Math.max(
    1,
    ...partyIds.map((id) => result.heroSummaries[id]?.healingDone ?? 0),
  );
  const totalHealing = partyIds.reduce(
    (acc, id) => acc + (result.heroSummaries[id]?.healingDone ?? 0),
    0,
  );

  const rewards = result.rewards;
  const nonZeroMaterials = rewards
    ? MATERIAL_META.filter((m) => (rewards.materials[m.key] ?? 0) > 0)
    : [];
  const nonZeroSetMaterials = rewards?.setMaterials
    ? SET_IDS.filter((setId) => (rewards.setMaterials[setId] ?? 0) > 0).map(
        (setId) => ({
          setId,
          amount: rewards.setMaterials[setId],
          materialName: GEAR_SETS_BY_ID[setId].materialName,
        }),
      )
    : [];
  const autoSalvageMaterialText = rewards
    ? MATERIAL_META.filter((m) => (rewards.autoSalvagedMaterials[m.key] ?? 0) > 0)
        .map((m) => `+${formatNumber(rewards.autoSalvagedMaterials[m.key])} ${m.label}`)
        .join(', ')
    : '';

  const handleEquip = (item: GearItem) => {
    if (!onEquipLoot || salvagedIds.has(item.id) || equippedIds.has(item.id)) return;
    SoundFX.playClick();
    onEquipLoot(item.id);
    setEquippedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
  };

  const handleSalvage = (item: GearItem) => {
    if (!onSalvageLoot || salvagedIds.has(item.id) || equippedIds.has(item.id)) return;
    SoundFX.playClaimLoot();
    onSalvageLoot(item.id);
    setSalvagedIds((prev) => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
  };

  const handleContinueClick = (action: 'next_floor' | 'retry' | 'castle') => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    SoundFX.playClick();
    onContinue(action);
  };

  const autoSecondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const autoProgressPct = Math.max(
    0,
    Math.min(100, (remainingMs / (AUTO_PLAY_DELAY_SEC * 1000)) * 100),
  );
  const autoCountdownActive = canAutoAdvance && autoPlay && !countdownPaused;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2436]/55 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="combat-result-title"
    >
      <div className="rpg-card anim-pop-in w-full max-w-[495px] max-h-[92dvh] flex flex-col shadow-[0_6px_0_#1E2436,0_20px_48px_rgba(30,36,54,0.34)] overflow-hidden">
        {/* Flat Matte Cel-Shaded Victory / Defeat Header Banner */}
        <div
          className={`px-4 py-4 border-b-2 border-[#1E2436] ${
            isVictory ? 'bg-[#FEF3C7]' : 'bg-[#FEE2E2]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`anim-float-slow flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E2436] shadow-[0_3px_0_#1E2436] ${
                  isVictory
                    ? 'bg-[#F59E0B] text-[#FFFDF8]'
                    : 'bg-[#DC2626] text-[#FFFDF8]'
                }`}
              >
                {isVictory ? <Trophy className="h-6 w-6" /> : <Skull className="h-6 w-6" />}
              </div>
              <div className="min-w-0">
                <h2
                  id="combat-result-title"
                  className={`font-display text-xl font-extrabold tracking-wide uppercase leading-tight ${
                    isVictory ? 'text-[#92400E]' : 'text-[#991B1B]'
                  }`}
                >
                  {isVictory ? 'Victory!' : 'Defeat'}
                </h2>
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-xs font-bold text-ink-secondary truncate">
                    Floor {result.floor} · {result.wingName}
                  </p>
                  {result.evolution > 0 && (
                    <span
                      title={`Dungeon Evolution +${result.evolution}`}
                      className="cel-badge rounded-full bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] text-[#6B21A8] tabular-nums shrink-0"
                    >
                      +{result.evolution}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0 text-xs tabular-nums">
              <span className="cel-badge gap-1 rounded-lg bg-[#FFFDF8] px-2.5 py-0.5 text-ink-primary">
                <Clock className="h-3.5 w-3.5 text-accent-gold" />
                {formatDuration(result.durationSec)}
              </span>
              <span className="text-[11px] font-bold text-ink-secondary">
                {result.killedCount}/{result.totalEnemies} Slain ·{' '}
                <span className={isVictory ? 'text-[#15803D]' : 'text-[#DC2626]'}>
                  {result.survivingHeroes.length}/{partyIds.length} Alive
                </span>
              </span>
            </div>
          </div>

          {/* Cel-Shaded Celebration Milestones */}
          {isVictory && rewards && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {rewards.isFirstClear && (
                <span className="cel-badge gap-1 rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[11px] text-[#78350F]">
                  <Sparkles className="h-3 w-3 text-[#B45309]" />
                  First Clear Bonus
                </span>
              )}
              {rewards.talentPointEarned && (
                <span className="cel-badge gap-1 rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[11px] text-[#6B21A8]">
                  <Sparkles className="h-3 w-3 text-[#7E22CE]" />
                  +1 Talent Point Earned
                </span>
              )}
              {rewards.recipeUnlocked && (
                <span className="cel-badge gap-1.5 rounded-full bg-[#FCE7F3] px-2.5 py-0.5 text-[11px] text-[#9D174D]">
                  <SetCrestIcon setId={rewards.recipeUnlocked} size={16} />
                  Set Recipe Unlocked: {SET_LABELS[rewards.recipeUnlocked]}
                </span>
              )}
              {!rewards.recipeUnlocked &&
                result.floorType === 'boss' &&
                rewards.recipePityAfter !== undefined && (
                  <span className="cel-badge gap-1 rounded-full bg-[#FFFDF8] px-2.5 py-0.5 text-[11px] text-ink-secondary tabular-nums">
                    <Crown className="h-3 w-3 text-[#D97706]" />
                    Set Recipe Pity: {Math.round(rewards.recipePityAfter)}%
                  </span>
                )}
            </div>
          )}

          {!isVictory && (
            <p className="mt-2.5 text-xs font-semibold text-ink-secondary bg-[#FFFDF8] border-2 border-[#FCA5A5] rounded-xl px-3 py-2">
              No gear or progress was lost. Adjust your formation, switch talent branches, upgrade
              your gear in the Forge, or farm Idle floors and try again.
            </p>
          )}
        </div>

        {/* Scrollable Parchment Body: Meters + Loot */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 bg-[#FFFDF8]">
          {/* Combat Meters with Real Hero Portraits & Glossy Cel Bars */}
          <section aria-label="Party combat meters">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
                <Swords className="h-3.5 w-3.5 text-accent-gold" />
                Battle Performance
              </h3>
              <span className="text-[11px] font-bold text-ink-muted">
                Damage &amp; Healing
              </span>
            </div>

            <div className="rpg-panel p-2.5 space-y-2.5">
              {partyIds.map((heroId) => {
                const stats = result.heroSummaries[heroId] ?? {
                  heroId,
                  damageDealt: 0,
                  healingDone: 0,
                  damageTaken: 0,
                  kills: 0,
                };
                const name = heroNames?.[heroId] ?? DEFAULT_HERO_NAMES[heroId];
                const color = heroColors?.[heroId] ?? DEFAULT_HERO_COLORS[heroId];
                const survived = result.survivingHeroes.includes(heroId);
                const dmgPct = Math.round((stats.damageDealt / maxDamage) * 100);
                const healPct =
                  totalHealing > 0
                    ? Math.round((stats.healingDone / maxHealing) * 100)
                    : 0;
                const dps = stats.damageDealt / durationForRate;

                return (
                  <div key={heroId} className="flex items-center gap-2.5">
                    <HeroPortrait
                      heroId={heroId}
                      skinId={heroSkins?.[heroId] ?? 'classic'}
                      size="xs"
                      shape="circle"
                      dimmed={!survived}
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`font-extrabold truncate ${
                              survived
                                ? 'text-ink-primary'
                                : 'text-ink-muted line-through'
                            }`}
                          >
                            {name}
                          </span>
                          {!survived && (
                            <span className="text-[10px] font-extrabold uppercase text-[#DC2626]">
                              Fallen
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] tabular-nums shrink-0">
                          <span className="text-ink-primary font-extrabold">
                            {formatNumber(stats.damageDealt)}{' '}
                            <span className="text-ink-muted font-semibold">
                              ({formatNumber(dps)}/s)
                            </span>
                          </span>
                          {stats.healingDone > 0 && (
                            <span className="text-[#15803D] font-extrabold inline-flex items-center gap-0.5">
                              <Heart className="h-3 w-3" />
                              {formatNumber(stats.healingDone)}
                            </span>
                          )}
                          <span
                            className="text-ink-secondary font-semibold inline-flex items-center gap-0.5"
                            title="Damage Taken"
                          >
                            <Shield className="h-3 w-3 text-ink-muted" />
                            {formatNumber(stats.damageTaken)}
                          </span>
                        </div>
                      </div>

                      {/* Glossy Cel Damage Bar */}
                      <div className="cel-bar h-2.5 w-full rounded-full">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(stats.damageDealt > 0 ? 4 : 0, dmgPct)}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>

                      {/* Glossy Cel Healing Sub-Bar */}
                      {stats.healingDone > 0 && (
                        <div className="cel-bar h-2 w-full rounded-full">
                          <div
                            className="h-full rounded-full bg-[#16A34A]"
                            style={{ width: `${Math.max(4, healPct)}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Rewards & Loot (Victory) */}
          {isVictory && rewards && (
            <section aria-label="Rewards and loot" className="space-y-3.5">
              {/* Materials Earned with Cel-Shaded Hand-Inked Icons */}
              <div>
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary mb-2">
                  Materials Earned
                </h3>
                {nonZeroMaterials.length > 0 || nonZeroSetMaterials.length > 0 ? (
                  <div className="space-y-2">
                    {nonZeroMaterials.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {nonZeroMaterials.map((mat) => (
                          <div
                            key={mat.key}
                            className="rpg-panel flex items-center justify-between gap-2 px-2.5 py-2 text-xs tabular-nums"
                          >
                            <span className="inline-flex items-center gap-1.5 font-bold text-ink-primary truncate">
                              <MaterialArtIcon materialKey={mat.key} size={20} />
                              <span className="truncate">{mat.label}</span>
                            </span>
                            <span className={`font-extrabold shrink-0 ${mat.valueClass}`}>
                              +{formatNumber(rewards.materials[mat.key])}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {nonZeroSetMaterials.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 tabular-nums">
                        {nonZeroSetMaterials.map(
                          ({ setId, amount, materialName }) => (
                            <span
                              key={setId}
                              className="cel-badge gap-1.5 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs text-[#92400E]"
                            >
                              <SetCrestIcon setId={setId} size={16} />
                              <span>
                                +{formatNumber(amount)} {materialName}
                              </span>
                            </span>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-medium text-ink-secondary">No materials earned.</p>
                )}

                {rewards.autoSalvagedCount > 0 && (
                  <p className="mt-2 text-[11px] font-semibold text-ink-secondary bg-[#FEF3C7] rounded-xl px-2.5 py-1.5 border-2 border-[#D97706] tabular-nums">
                    Auto-salvaged{' '}
                    <span className="text-ink-primary font-extrabold">
                      {rewards.autoSalvagedCount}
                    </span>{' '}
                    item{rewards.autoSalvagedCount === 1 ? '' : 's'}
                    {autoSalvageMaterialText ? ` (${autoSalvageMaterialText})` : ''}.
                  </p>
                )}
              </div>

              {/* Cel-Shaded Gear Loot Cards */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-ink-primary flex items-center gap-1.5">
                    <Package className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    Gear Loot ({rewards.items.length})
                  </h3>
                </div>

                {rewards.items.length === 0 ? (
                  <div className="rpg-panel px-3 py-3 text-center text-xs font-semibold text-ink-secondary">
                    {rewards.autoSalvagedCount > 0
                      ? 'All dropped gear was automatically salvaged into materials.'
                      : 'No gear items dropped this run.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {rewards.items.map((item) => {
                      const style = RARITY_STYLES[item.rarity];
                      const archetypeStyle = item.archetype
                        ? ARCHETYPE_STYLES[item.archetype]
                        : null;
                      const isSalvaged = salvagedIds.has(item.id);
                      const isEquipped = equippedIds.has(item.id);
                      const slotSummary = equippedSlotsSummary?.[item.slot];
                      const targetHeroId = item.archetype
                        ? getHeroIdForArchetype(item.archetype)
                        : slotSummary?.heroId;
                      const targetHeroName = targetHeroId
                        ? (heroNames?.[targetHeroId] ??
                          HEROES_BY_ID[targetHeroId].name)
                        : slotSummary?.heroName;
                      const targetEquippedGs =
                        targetHeroId !== undefined &&
                        equippedGsByHero?.[targetHeroId]
                          ? equippedGsByHero[targetHeroId][item.slot]
                          : !item.archetype
                            ? slotSummary?.lowestGS
                            : undefined;
                      const gsDelta =
                        targetEquippedGs !== undefined
                          ? Math.round(item.gearScore - targetEquippedGs)
                          : null;

                      return (
                        <article
                          key={item.id}
                          className={`anim-pop-in rounded-2xl border-2 p-2.5 transition-opacity ${style.cardTint} ${
                            style.glowClass
                          } ${isSalvaged ? 'opacity-45 grayscale-[30%]' : 'opacity-100'}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <GearArtwork
                              slot={item.slot}
                              rarity={item.rarity}
                              archetype={item.archetype}
                              setId={item.setId}
                              iLvl={item.iLvl}
                              evolution={item.evolution}
                              size="md"
                            />

                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`text-xs font-extrabold truncate ${style.text}`}
                                    >
                                      {item.name}
                                    </span>
                                    {archetypeStyle && (
                                      <span
                                        title={archetypeStyle.title}
                                        className={`cel-badge rounded-md px-1.5 py-0.5 text-[9px] tracking-wide uppercase ${archetypeStyle.badgeClass}`}
                                      >
                                        {archetypeStyle.label}
                                      </span>
                                    )}
                                    <span className="text-[10px] font-bold text-ink-secondary bg-[#F3EAD8] border border-[#C5B597] px-1.5 py-0.5 rounded-md">
                                      {SLOT_LABELS[item.slot]}
                                    </span>
                                  </div>

                                  <div className="mt-1 flex items-center gap-2 text-[11px] text-ink-secondary tabular-nums flex-wrap">
                                    {(item.evolution ?? 0) > 0 && (
                                      <span
                                        title={`Evolved Gear +${item.evolution}`}
                                        className="cel-badge rounded-md bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] text-[#6B21A8] tabular-nums"
                                      >
                                        +{item.evolution}
                                      </span>
                                    )}
                                    <span className="text-ink-primary font-extrabold">
                                      GS {formatNumber(item.gearScore)}
                                    </span>
                                    {gsDelta !== null && gsDelta !== 0 && (
                                      <span
                                        className={`font-extrabold ${
                                          gsDelta > 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                                        }`}
                                      >
                                        {gsDelta > 0
                                          ? `▲ +${formatNumber(gsDelta)}`
                                          : `▼ ${formatNumber(gsDelta)}`}
                                      </span>
                                    )}
                                    {item.setId && (
                                      <span className="inline-flex items-center gap-1 text-[#92400E] font-extrabold">
                                        <SetCrestIcon setId={item.setId} size={14} />
                                        {SET_LABELS[item.setId]}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Implicit + Affixes */}
                              <div className="mt-2 pt-1.5 border-t border-castle-border space-y-0.5 text-[11px] tabular-nums">
                                {item.implicit && (
                                  <div className="font-extrabold text-[#92400E]">
                                    +{formatNumber(item.implicit.value)}{' '}
                                    {item.implicit.stat === 'weaponDamage'
                                      ? 'Weapon Damage'
                                      : 'Base Armor'}
                                  </div>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-0.5 text-ink-primary font-semibold">
                                  {item.affixes.map((affix, idx) => (
                                    <span key={`${item.id}-af-${idx}`}>
                                      {formatAffix(affix)}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {/* Tactile Cel Loot Actions (>=44px touch targets) */}
                              {(onEquipLoot || onSalvageLoot) && (
                                <div className="mt-2 flex items-center gap-1.5">
                                  {onEquipLoot && (
                                    <button
                                      type="button"
                                      disabled={isSalvaged || isEquipped}
                                      onClick={() => handleEquip(item)}
                                      aria-label={`Equip ${item.name}${targetHeroName ? ` on ${targetHeroName}` : ''}`}
                                      className={`min-h-[44px] min-w-[44px] flex-1 px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 ${
                                        isEquipped
                                          ? 'border-2 border-[#15803D] bg-[#DCFCE7] text-[#15803D]'
                                          : 'rpg-btn-emerald'
                                      }`}
                                    >
                                      {isEquipped ? (
                                        <>
                                          <Check className="h-3.5 w-3.5" />
                                          {targetHeroName
                                            ? `Equipped (${targetHeroName})`
                                            : 'Equipped'}
                                        </>
                                      ) : targetHeroName ? (
                                        `Equip (${targetHeroName})`
                                      ) : (
                                        'Equip'
                                      )}
                                    </button>
                                  )}
                                  {onSalvageLoot && (
                                    <button
                                      type="button"
                                      disabled={isSalvaged || isEquipped}
                                      onClick={() => handleSalvage(item)}
                                      aria-label={`Salvage ${item.name}`}
                                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 ${
                                        isSalvaged
                                          ? 'border-2 border-[#C5B597] bg-[#F3EAD8] text-ink-muted'
                                          : 'rpg-btn-stone hover:text-[#DC2626]'
                                      }`}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>{isSalvaged ? 'Salvaged' : 'Salvage'}</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Tactile Cel-Shaded Footer */}
        <div className="px-4 py-3 border-t-2 border-[#1E2436] bg-[#F3EAD8] flex flex-col gap-2 pb-safe">
          {isVictory ? (
            <>
              {canAutoAdvance ? (
                <div className="rounded-xl border-2 border-[#1E2436] bg-[#FFFDF8] px-2.5 py-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-ink-primary min-w-0 truncate">
                      <Clock className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                      {autoPlay
                        ? countdownPaused
                          ? 'Auto-Play · Paused'
                          : `Auto-Play · Next Floor in ${autoSecondsLeft}s`
                        : 'Auto-Play · OFF'}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {autoPlay && (
                        <button
                          type="button"
                          onClick={() => {
                            SoundFX.playClick();
                            setCountdownPaused((p) => !p);
                          }}
                          className="cel-badge rounded-lg bg-[#EAE0CE] px-2 py-0.5 text-[10px] text-[#1E2436] hover:bg-[#DFD2BA] cursor-pointer"
                        >
                          {countdownPaused ? 'Resume' : 'Pause'}
                        </button>
                      )}
                      {onToggleAutoPlay && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoPlay}
                          onClick={() => {
                            SoundFX.playClick();
                            setCountdownPaused(false);
                            onToggleAutoPlay();
                          }}
                          className={`cel-badge rounded-lg px-2 py-0.5 text-[10px] uppercase cursor-pointer ${
                            autoPlay
                              ? 'bg-emerald-200 text-emerald-950'
                              : 'bg-[#EAE0CE] text-ink-secondary'
                          }`}
                        >
                          {autoPlay ? 'ON' : 'OFF'}
                        </button>
                      )}
                    </div>
                  </div>
                  {autoPlay && (
                    <div className="cel-bar h-2 w-full rounded-full">
                      <div
                        className="h-full rounded-full bg-[#F59E0B] transition-[width] duration-100"
                        style={{ width: `${autoProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                autoPlay && (
                  <p className="text-[11px] font-bold text-[#78350F] bg-[#FEF3C7] border-2 border-[#D97706] rounded-xl px-2.5 py-1.5 text-center">
                    Auto-Play stopped at Floor {EVOLUTION_MAX_FLOOR} — ready to Evolve Dungeon.
                  </p>
                )
              )}

              {result.floor >= EVOLUTION_MAX_FLOOR ? (
                <button
                  ref={primaryButtonRef}
                  type="button"
                  onClick={() => handleContinueClick('castle')}
                  className="rpg-btn-gold w-full min-h-[48px] rounded-xl text-sm inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Evolve Dungeon → +{result.evolution + 1}</span>
                </button>
              ) : (
                <button
                  ref={primaryButtonRef}
                  type="button"
                  onClick={() => handleContinueClick('next_floor')}
                  className="rpg-btn-gold w-full min-h-[48px] rounded-xl text-sm inline-flex items-center justify-center gap-2 tabular-nums"
                >
                  <span>
                    Next Floor (Floor {result.floor + 1})
                    {autoCountdownActive ? ` · ${autoSecondsLeft}s` : ''}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleContinueClick('retry')}
                  className="rpg-btn-stone min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Floor
                </button>
                <button
                  type="button"
                  onClick={() => handleContinueClick('castle')}
                  className="rpg-btn-stone min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Castle className="h-3.5 w-3.5" />
                  Return to Castle
                </button>
              </div>
            </>
          ) : (
            <>
              {autoPlay && (
                <p className="text-[11px] font-bold text-[#991B1B] bg-[#FEE2E2] border-2 border-[#DC2626] rounded-xl px-2.5 py-1.5 text-center">
                  Auto-Play stopped after defeat on Floor {result.floor}.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  ref={primaryButtonRef}
                  type="button"
                  onClick={() => handleContinueClick('retry')}
                  className="rpg-btn-gold min-h-[48px] rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  Retry Floor
                </button>
                <button
                  type="button"
                  onClick={() => handleContinueClick('castle')}
                  className="rpg-btn-stone min-h-[48px] rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
                >
                  <Castle className="h-4 w-4" />
                  Return to Castle
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
