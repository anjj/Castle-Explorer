import type { ReactNode } from 'react';
import { Gem, Lock, Shield, Sword, Unlock } from 'lucide-react';
import { GEAR_SETS_BY_ID } from '../../data';
import { formatNumber, formatPercent } from '../../engine';
import type {
  GearImplicit,
  GearItem,
  GearSlot,
  ItemArchetype,
  MaterialKey,
  MaterialsMap,
  Rarity,
  StatKey,
  StatModifier,
} from '../../types/game';
import { GearArtwork, MaterialArtIcon, SetCrestIcon } from './GameArt';

export interface RarityStyleMeta {
  label: string;
  hex: string;
  borderClass: string;
  glowClass: string;
  cardTintClass: string;
  badgeClass: string;
  textClass: string;
  barClass: string;
  dotClass: string;
}

export const RARITY_STYLES: Record<Rarity, RarityStyleMeta> = {
  blue: {
    label: 'Blue',
    hex: '#1D4ED8',
    borderClass: 'border-[#1E3A8A]',
    glowClass: 'rarity-glow-blue',
    cardTintClass: 'bg-[#F5F9FF]',
    badgeClass: 'bg-[#DBEAFE] text-[#1E3A8A]',
    textClass: 'text-[#1E40AF]',
    barClass: 'bg-[#2563EB]',
    dotClass: 'bg-[#2563EB]',
  },
  epic: {
    label: 'Epic',
    hex: '#7E22CE',
    borderClass: 'border-[#4C1D95]',
    glowClass: 'rarity-glow-epic',
    cardTintClass: 'bg-[#FBF7FF]',
    badgeClass: 'bg-[#F3E8FF] text-[#581C87]',
    textClass: 'text-[#6B21A8]',
    barClass: 'bg-[#9333EA]',
    dotClass: 'bg-[#9333EA]',
  },
  legendary: {
    label: 'Legendary',
    hex: '#B45309',
    borderClass: 'border-[#78350F]',
    glowClass: 'rarity-glow-legendary',
    cardTintClass: 'bg-[#FFFBF0]',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E]',
    textClass: 'text-[#92400E]',
    barClass: 'bg-[#D97706]',
    dotClass: 'bg-[#D97706]',
  },
  mystic: {
    label: 'Mystic',
    hex: '#BE185D',
    borderClass: 'border-[#831843]',
    glowClass: 'rarity-glow-mystic',
    cardTintClass: 'bg-[#FFF5FA]',
    badgeClass: 'bg-[#FCE7F3] text-[#9D174D]',
    textClass: 'text-[#9D174D]',
    barClass: 'bg-[#DB2777]',
    dotClass: 'bg-[#DB2777]',
  },
};

export const SLOT_LABELS: Record<GearSlot, string> = {
  weapon: 'Weapon',
  armor: 'Armor',
  trinket: 'Trinket',
};

export interface ArchetypeStyleMeta {
  label: string;
  title: string;
  badgeClass: string;
}

export const ARCHETYPE_STYLES: Record<ItemArchetype, ArchetypeStyleMeta> = {
  tank: {
    label: 'TANK',
    title: 'Tank only (Valeria) — rolls Armor, Stamina & Attack Damage',
    badgeClass: 'bg-[#DCE7F5] text-[#1E3A5F]',
  },
  healer: {
    label: 'HEALER',
    title: 'Healer only (Lyra) — rolls Casting Speed, Plus Healing & Stamina',
    badgeClass: 'bg-[#D1FAE5] text-[#065F46]',
  },
  melee: {
    label: 'MELEE',
    title: 'Melee DPS only (Kael) — rolls Attack Damage, Attack Speed & Stamina',
    badgeClass: 'bg-[#FEE2E2] text-[#991B1B]',
  },
  ranged: {
    label: 'RANGED',
    title: 'Ranged DPS only (Sylva) — rolls Attack Damage, Attack Speed & Stamina',
    badgeClass: 'bg-[#DCFCE7] text-[#166534]',
  },
  caster: {
    label: 'MAGE',
    title: 'Mage only (Morgana) — rolls Spell Damage, Casting Speed & Stamina',
    badgeClass: 'bg-[#EDE9FE] text-[#4C1D95]',
  },
};

export const STAT_LABELS: Record<StatKey, string> = {
  attackDamage: 'Attack Damage',
  spellDamage: 'Spell Damage',
  plusHealing: 'Plus Healing',
  stamina: 'Stamina',
  attackSpeed: 'Attack Speed',
  castingSpeed: 'Casting Speed',
  armor: 'Armor',
};

export const STAT_SHORT_LABELS: Record<StatKey, string> = {
  attackDamage: 'ATK DMG',
  spellDamage: 'Spell DMG',
  plusHealing: 'Plus Heal',
  stamina: 'Stamina',
  attackSpeed: 'ATK Spd',
  castingSpeed: 'Cast Spd',
  armor: 'Armor',
};

export interface MaterialMeta {
  key: MaterialKey;
  label: string;
  shortLabel: string;
  textClass: string;
  chipBgClass: string;
}

export const MATERIAL_META: readonly MaterialMeta[] = [
  {
    key: 'ironShards',
    label: 'Iron Shards',
    shortLabel: 'Iron',
    textClass: 'text-[#1E2436]',
    chipBgClass: 'bg-[#F1F5F9] text-[#1E2436]',
  },
  {
    key: 'arcaneDust',
    label: 'Arcane Dust',
    shortLabel: 'Dust',
    textClass: 'text-[#581C87]',
    chipBgClass: 'bg-[#F3E8FF] text-[#581C87]',
  },
  {
    key: 'starCores',
    label: 'Star Cores',
    shortLabel: 'Cores',
    textClass: 'text-[#1E3A8A]',
    chipBgClass: 'bg-[#DBEAFE] text-[#1E3A8A]',
  },
  {
    key: 'bossEssence',
    label: 'Boss Essence',
    shortLabel: 'Essence',
    textClass: 'text-[#92400E]',
    chipBgClass: 'bg-[#FEF3C7] text-[#92400E]',
  },
];

export function MaterialIcon({
  materialKey,
  size = 16,
  className = '',
}: {
  materialKey: MaterialKey;
  size?: number;
  className?: string;
}) {
  return (
    <MaterialArtIcon
      materialKey={materialKey}
      size={size}
      className={className}
    />
  );
}

export function SlotIcon({
  slot,
  className = 'w-4 h-4',
}: {
  slot: GearSlot;
  className?: string;
}) {
  switch (slot) {
    case 'weapon':
      return <Sword className={className} aria-hidden="true" />;
    case 'armor':
      return <Shield className={className} aria-hidden="true" />;
    case 'trinket':
      return <Gem className={className} aria-hidden="true" />;
  }
}

export function formatImplicitStat(implicit: GearImplicit): string {
  const label =
    implicit.stat === 'weaponDamage' ? 'Weapon Damage' : 'Base Armor';
  return `+${formatNumber(implicit.value)} ${label}`;
}

export function formatStatModifier(
  mod: StatModifier,
  compact = false,
): string {
  const label = compact ? STAT_SHORT_LABELS[mod.stat] : STAT_LABELS[mod.stat];
  if (mod.mode === 'pct') {
    return `+${formatPercent(mod.value, 1)} ${label}`;
  }
  const isSpeedRating =
    mod.stat === 'attackSpeed' || mod.stat === 'castingSpeed';
  if (isSpeedRating) {
    return `+${formatNumber(mod.value)} ${label} Rating`;
  }
  return `+${formatNumber(mod.value)} ${label}`;
}

export interface MaterialChipsProps {
  materials: MaterialsMap;
  owned?: MaterialsMap;
  prefix?: string;
  compact?: boolean;
  showOwned?: boolean;
}

export function MaterialChips({
  materials,
  owned,
  prefix = '',
  compact = false,
  showOwned = false,
}: MaterialChipsProps) {
  const entries = MATERIAL_META.filter((m) => materials[m.key] > 0);
  if (entries.length === 0) {
    return (
      <span className="text-xs font-semibold text-ink-secondary">
        No materials required
      </span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((meta) => {
        const amount = materials[meta.key];
        const ownedAmt = owned ? owned[meta.key] : undefined;
        const unaffordable = ownedAmt !== undefined && ownedAmt < amount;

        return (
          <span
            key={meta.key}
            title={meta.label}
            className={`cel-badge gap-1 rounded-lg px-2 py-0.5 text-xs tabular-nums ${
              unaffordable
                ? '!border-red-700 bg-red-50 text-red-700'
                : meta.chipBgClass
            }`}
          >
            <MaterialArtIcon materialKey={meta.key} size={16} />
            <span>
              {prefix}
              {formatNumber(amount)}
            </span>
            {showOwned && ownedAmt !== undefined && (
              <span
                className={`text-[11px] font-bold ${
                  unaffordable ? 'text-red-600' : 'text-ink-secondary'
                }`}
              >
                / {formatNumber(ownedAmt)}
              </span>
            )}
            {!compact && (
              <span className="text-[11px] font-bold opacity-85">
                {meta.shortLabel}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

export interface GearCardProps {
  item: GearItem;
  gsDelta?: number;
  comparisonLabel?: string;
  equippedBy?: string;
  compact?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onToggleLock?: () => void;
  actions?: ReactNode;
  className?: string;
}

export function GearCard({
  item,
  gsDelta,
  comparisonLabel,
  equippedBy,
  compact = false,
  selected = false,
  onSelect,
  onToggleLock,
  actions,
  className = '',
}: GearCardProps) {
  const rarity = RARITY_STYLES[item.rarity];
  const archetypeStyle = item.archetype ? ARCHETYPE_STYLES[item.archetype] : null;
  const setDef = item.setId ? GEAR_SETS_BY_ID[item.setId] : null;
  const isWeaponImplicit = item.implicit?.stat === 'weaponDamage';

  const bodyContent = (
    <div
      className={`relative flex w-full flex-1 flex-col ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      {/* Compact Top Header Row: GearArtwork + Meta Pills + Title */}
      <div className="relative flex items-start gap-2">
        <GearArtwork
          slot={item.slot}
          rarity={item.rarity}
          archetype={item.archetype}
          setId={item.setId}
          iLvl={item.iLvl}
          evolution={item.evolution}
          size={compact ? 'sm' : 'md'}
          className="mt-0.5"
        />

        <div className="min-w-0 flex-1">
          {((item.evolution ?? 0) > 0 ||
            archetypeStyle ||
            (item.locked && !onToggleLock) ||
            equippedBy) && (
            <div className="flex flex-wrap items-center gap-1">
              {(item.evolution ?? 0) > 0 && (
                <span
                  title={`Evolved Gear +${item.evolution}`}
                  className="cel-badge rounded-md bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] text-[#6B21A8] tabular-nums"
                >
                  +{item.evolution}
                </span>
              )}

              {archetypeStyle && (
                <span
                  title={archetypeStyle.title}
                  className={`cel-badge rounded-md px-1.5 py-0.5 text-[10px] tracking-wide uppercase ${archetypeStyle.badgeClass}`}
                >
                  {archetypeStyle.label}
                </span>
              )}

              {item.locked && !onToggleLock && (
                <span
                  className="cel-badge gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900"
                  aria-label="Locked item"
                >
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Locked
                </span>
              )}

              {equippedBy && (
                <span className="cel-badge rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] text-emerald-900">
                  {equippedBy}
                </span>
              )}
            </div>
          )}

          <h3
            className={`${
              compact
                ? 'mt-1 text-[12px] sm:text-[13px] font-extrabold leading-tight line-clamp-2'
                : 'mt-1.5 text-[15px] font-extrabold leading-snug'
            } ${rarity.textClass}`}
          >
            {item.name}
          </h3>

          {setDef && (
            <div
              className={`cel-badge mt-1 max-w-full gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-950 ${
                compact ? 'text-[10px]' : 'text-[11px]'
              }`}
            >
              <SetCrestIcon setId={setDef.id} size={compact ? 12 : 14} />
              <span className="truncate">Set: {setDef.name}</span>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Power Pill Row: GS + GS Delta + Implicit (DMG / ARM) / Trinket */}
      <div className="mt-2 flex flex-wrap items-center gap-1 tabular-nums">
        <span className="cel-badge rounded-md bg-[#F4ECDC] px-1.5 py-0.5 text-[10px] text-[#1E2436]">
          GS {formatNumber(item.gearScore)}
        </span>

        {gsDelta !== undefined && (
          <span
            className={`cel-badge gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] ${
              gsDelta > 0
                ? 'bg-emerald-100 text-emerald-800'
                : gsDelta < 0
                  ? 'bg-red-100 text-red-700'
                  : 'bg-castle-elevated text-ink-muted'
            }`}
            title={comparisonLabel}
          >
            {gsDelta > 0
              ? `▲ +${formatNumber(gsDelta)}`
              : gsDelta < 0
                ? `▼ -${formatNumber(Math.abs(gsDelta))}`
                : '= 0'}
          </span>
        )}

        {item.implicit && (
          <span
            title={formatImplicitStat(item.implicit)}
            aria-label={formatImplicitStat(item.implicit)}
            className={`cel-badge gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] ${
              isWeaponImplicit
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-[#E0F2FE] text-[#075985]'
            }`}
          >
            {isWeaponImplicit ? (
              <Sword className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            ) : (
              <Shield className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isWeaponImplicit ? 'DMG' : 'ARM'} +{formatNumber(item.implicit.value)}
            </span>
          </span>
        )}
      </div>

      {/* Divider + Affixes */}
      <ul
        className={`relative mt-2 border-t-[1.5px] border-[#D4C5AA] pt-1.5 ${
          compact
            ? 'space-y-0.5'
            : 'grid grid-cols-1 gap-y-1 sm:grid-cols-2 sm:gap-x-3'
        }`}
      >
        {item.affixes.map((affix, idx) => (
          <li
            key={`${affix.stat}-${affix.mode}-${idx}`}
            className={`flex items-center gap-1.5 font-bold tabular-nums ${
              compact ? 'text-[11px] leading-snug' : 'text-xs'
            } ${affix.mode === 'pct' ? 'text-[#0369A1]' : 'text-[#1E2436]'}`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full border border-[#1E2436] ${
                affix.mode === 'pct' ? 'bg-sky-500' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">
              {formatStatModifier(affix, compact)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <article
      className={`rpg-card relative flex h-full min-w-0 flex-col overflow-hidden transition-transform ${
        rarity.cardTintClass
      } ${rarity.borderClass} ${rarity.glowClass} ${
        selected
          ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-castle-bg'
          : ''
      } ${className}`}
    >
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          className="flex h-full w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-gold"
          aria-pressed={selected || undefined}
        >
          {bodyContent}
        </button>
      ) : (
        bodyContent
      )}

      {(onToggleLock || actions) && (
        <div className="relative flex flex-wrap items-center gap-2 border-t-[1.5px] border-[#D4C5AA] bg-[#F4ECDC] px-3 py-2">
          {onToggleLock && (
            <button
              type="button"
              onClick={onToggleLock}
              aria-label={item.locked ? 'Unlock item' : 'Lock item'}
              aria-pressed={Boolean(item.locked)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition-all focus-visible:outline-2 focus-visible:outline-accent-gold ${
                item.locked ? 'rpg-btn-gold' : 'rpg-btn-stone'
              }`}
            >
              {item.locked ? (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Locked
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  Lock
                </>
              )}
            </button>
          )}
          {actions}
        </div>
      )}
    </article>
  );
}
