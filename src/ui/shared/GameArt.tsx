import { useEffect, useState, type ReactNode } from 'react';
import {
  CASTLE_BUILDINGS_BY_ID,
  HEROES_BY_ID,
  getFloorDepthInfo,
  getHeroPortraitPath,
  getHeroSkinDef,
  resolveDungeonZone,
  type DungeonZoneId,
} from '../../data';
import type {
  CastleBuildingId,
  EnemyKind,
  GearSlot,
  HeroId,
  HeroRole,
  HeroSkinId,
  ItemArchetype,
  MaterialKey,
  PotionId,
  Rarity,
  SetId,
} from '../../types/game';

/**
 * Castle Explorer — Flat Cel-Shaded RPG Asset Paths & Hand-Inked Visual Components
 *
 * Crisp bold #1E2436 ink outlines, vibrant matte flat color zones, and hard
 * offset cel shadows without reflective glass/mirror glare.
 */

export const ASSET_PATHS = {
  heroes: {
    valeria: '/assets/heroes/valeria.jpg',
    lyra: '/assets/heroes/lyra.jpg',
    kael: '/assets/heroes/kael.jpg',
    sylva: '/assets/heroes/sylva.jpg',
    morgana: '/assets/heroes/morgana.jpg',
  },
  sprites: {
    heroes: {
      valeria: '/assets/sprites/hero-valeria.png',
      lyra: '/assets/sprites/hero-lyra.png',
      kael: '/assets/sprites/hero-kael.png',
      sylva: '/assets/sprites/hero-sylva.png',
      morgana: '/assets/sprites/hero-morgana.png',
    },
    enemies: {
      normal_melee: '/assets/sprites/enemy-normal_melee.png',
      normal_ranged: '/assets/sprites/enemy-normal_ranged.png',
      elite: '/assets/sprites/enemy-elite.png',
      boss: '/assets/sprites/enemy-boss.png',
      great_boss: '/assets/sprites/enemy-great_boss.png',
    },
  },
  castle: {
    blacksmith: '/assets/castle/blacksmith.jpg',
    barracks: '/assets/castle/barracks.jpg',
    vault: '/assets/castle/vault.jpg',
    alchemy: '/assets/castle/alchemy.jpg',
    stronghold: '/assets/castle/stronghold.jpg',
  },
  gear: {
    weapon: '/assets/gear/weapon.jpg',
    armor: '/assets/gear/armor.jpg',
    trinket: '/assets/gear/trinket.jpg',
  },
  dungeon: {
    castleGate: '/assets/dungeon/gate-catacombs.jpg',
    arenaFloor: '/assets/dungeon/arena-catacombs.jpg',
    gates: {
      catacombs: '/assets/dungeon/gate-catacombs.jpg',
      garrison: '/assets/dungeon/gate-garrison.jpg',
      arcane_spire: '/assets/dungeon/gate-arcane-spire.jpg',
      blood_crypt: '/assets/dungeon/gate-blood-crypt.jpg',
      obsidian_keep: '/assets/dungeon/gate-obsidian-keep.jpg',
    },
    arenas: {
      catacombs: '/assets/dungeon/arena-catacombs.jpg',
      garrison: '/assets/dungeon/arena-garrison.jpg',
      arcane_spire: '/assets/dungeon/arena-arcane-spire.jpg',
      blood_crypt: '/assets/dungeon/arena-blood-crypt.jpg',
      obsidian_keep: '/assets/dungeon/arena-obsidian-keep.jpg',
    },
  },
  appIcon: '/assets/icon-512.png',
} as const satisfies {
  heroes: Record<HeroId, string>;
  sprites: {
    heroes: Record<HeroId, string>;
    enemies: Record<EnemyKind, string>;
  };
  castle: Record<CastleBuildingId, string> & { stronghold: string };
  gear: Record<GearSlot, string>;
  dungeon: {
    castleGate: string;
    arenaFloor: string;
    gates: Record<DungeonZoneId, string>;
    arenas: Record<DungeonZoneId, string>;
  };
  appIcon: string;
};

export const ASSETS = ASSET_PATHS;

// ============================================================================
// 1. HeroPortrait
// ============================================================================

const HERO_ROLE_FRAMES: Record<
  HeroRole,
  {
    rimBg: string;
    fallbackBg: string;
    pipBg: string;
    pipGlyph: string;
    label: string;
  }
> = {
  tank: {
    rimBg: 'bg-[#2563EB]',
    fallbackBg: 'bg-[#DBEAFE] text-[#1E3A8A]',
    pipBg: 'bg-[#2563EB] text-white border-[#1E2436]',
    pipGlyph: 'T',
    label: 'Tank',
  },
  healer: {
    rimBg: 'bg-[#10B981]',
    fallbackBg: 'bg-[#D1FAE5] text-[#065F46]',
    pipBg: 'bg-[#10B981] text-white border-[#1E2436]',
    pipGlyph: 'H',
    label: 'Healer',
  },
  dps_melee: {
    rimBg: 'bg-[#DC2626]',
    fallbackBg: 'bg-[#FEE2E2] text-[#7F1D1D]',
    pipBg: 'bg-[#DC2626] text-white border-[#1E2436]',
    pipGlyph: 'M',
    label: 'Melee DPS',
  },
  dps_ranged: {
    rimBg: 'bg-[#16A34A]',
    fallbackBg: 'bg-[#DCFCE7] text-[#14532D]',
    pipBg: 'bg-[#16A34A] text-white border-[#1E2436]',
    pipGlyph: 'R',
    label: 'Ranged DPS',
  },
  dps_mage: {
    rimBg: 'bg-[#7E22CE]',
    fallbackBg: 'bg-[#F3E8FF] text-[#581C87]',
    pipBg: 'bg-[#7E22CE] text-white border-[#1E2436]',
    pipGlyph: 'A',
    label: 'Mage DPS',
  },
};

export type HeroPortraitSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const HERO_PORTRAIT_SIZES: Record<
  HeroPortraitSize,
  { box: string; pad: string; text: string; pip: string }
> = {
  xs: { box: 'h-8 w-8', pad: 'p-[2px]', text: 'text-[11px]', pip: 'h-3.5 w-3.5 text-[8px]' },
  sm: { box: 'h-10 w-10', pad: 'p-[2px]', text: 'text-xs', pip: 'h-4 w-4 text-[9px]' },
  md: { box: 'h-13 w-13', pad: 'p-[2.5px]', text: 'text-sm', pip: 'h-4.5 w-4.5 text-[9px]' },
  lg: { box: 'h-17 w-17', pad: 'p-[3px]', text: 'text-base', pip: 'h-5 w-5 text-[10px]' },
  xl: { box: 'h-22 w-22', pad: 'p-[3.5px]', text: 'text-lg', pip: 'h-6 w-6 text-[11px]' },
};

export interface HeroPortraitProps {
  heroId: HeroId;
  skinId?: HeroSkinId;
  size?: HeroPortraitSize;
  shape?: 'circle' | 'rounded';
  active?: boolean;
  role?: HeroRole;
  showRolePip?: boolean;
  dimmed?: boolean;
  className?: string;
}

export function HeroPortrait({
  heroId,
  skinId = 'classic',
  size = 'md',
  shape = 'rounded',
  active = false,
  role,
  showRolePip = false,
  dimmed = false,
  className = '',
}: HeroPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hero = HEROES_BY_ID[heroId];
  const resolvedSkinId = skinId ?? 'classic';
  const portraitSrc = getHeroPortraitPath(heroId, resolvedSkinId);
  const skinDef = getHeroSkinDef(heroId, resolvedSkinId);
  const resolvedRole = role ?? hero.role;
  const frame = HERO_ROLE_FRAMES[resolvedRole];
  const dims = HERO_PORTRAIT_SIZES[size];
  const radiusOuter = shape === 'circle' ? 'rounded-full' : 'rounded-xl';
  const radiusInner = shape === 'circle' ? 'rounded-full' : 'rounded-[8px]';
  const initials = hero.name.slice(0, 2).toUpperCase();

  useEffect(() => {
    setImgFailed(false);
  }, [portraitSrc]);

  return (
    <div
      className={`relative inline-flex shrink-0 select-none ${dims.box} ${radiusOuter} border-2 border-[#1E2436] ${frame.rimBg} ${dims.pad} shadow-[0_3px_0_#1E2436] transition-all ${
        active
          ? 'ring-2 ring-amber-500 ring-offset-2 ring-offset-[#FFFDF8] shadow-[0_3px_0_#92400E]'
          : ''
      } ${dimmed ? 'opacity-55 grayscale-[45%]' : ''} ${className}`}
      title={`${hero.name} — ${skinDef.name}`}
    >
      {/* Flat ink-rimmed portrait frame (no mirror sheen) */}
      <div
        className={`relative h-full w-full overflow-hidden ${radiusInner} bg-[#F3EAD8] ring-1 ring-[#1E2436]/55`}
      >
        {!imgFailed ? (
          <img
            src={portraitSrc}
            alt={hero.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center font-display font-extrabold tracking-wide ${frame.fallbackBg} ${dims.text}`}
            aria-label={hero.name}
          >
            {initials}
          </div>
        )}
      </div>

      {/* Optional compact ink-outlined role pip */}
      {showRolePip && (
        <span
          className={`absolute -right-1 -bottom-1 inline-flex items-center justify-center rounded-full border-[1.5px] font-extrabold leading-none shadow-[0_1.5px_0_#1E2436] ${frame.pipBg} ${dims.pip}`}
          aria-label={frame.label}
        >
          {frame.pipGlyph}
        </span>
      )}
    </div>
  );
}

// ============================================================================
// 2. GearArtwork
// ============================================================================

const GEAR_RARITY_FRAMES: Record<
  Rarity,
  {
    outerBg: string;
    innerBg: string;
    gemFill: string;
    gemStroke: string;
    shadowClass: string;
    isMystic?: boolean;
  }
> = {
  blue: {
    outerBg: 'bg-[#2563EB]',
    innerBg: 'bg-[#EFF6FF]',
    gemFill: '#3B82F6',
    gemStroke: '#1E2436',
    shadowClass: 'shadow-[0_3px_0_#1E3A8A]',
  },
  epic: {
    outerBg: 'bg-[#9333EA]',
    innerBg: 'bg-[#FAF5FF]',
    gemFill: '#A855F7',
    gemStroke: '#1E2436',
    shadowClass: 'shadow-[0_3px_0_#4C1D95]',
  },
  legendary: {
    outerBg: 'bg-[#F59E0B]',
    innerBg: 'bg-[#FFFBEB]',
    gemFill: '#FBBF24',
    gemStroke: '#1E2436',
    shadowClass: 'shadow-[0_3px_0_#78350F]',
  },
  mystic: {
    outerBg: 'bg-[#DB2777]',
    innerBg: 'bg-[#FDF2F8]',
    gemFill: '#EC4899',
    gemStroke: '#1E2436',
    shadowClass: 'shadow-[0_3px_0_#831843]',
    isMystic: true,
  },
};

export type GearArtworkSize = 'sm' | 'md' | 'lg';

const GEAR_ARTWORK_SIZES: Record<
  GearArtworkSize,
  { box: string; pad: string; gem: string; crest: number; badge: string }
> = {
  sm: {
    box: 'h-11 w-11',
    pad: 'p-[2.5px]',
    gem: 'h-1.5 w-1.5',
    crest: 16,
    badge: 'min-w-[18px] px-1 py-[1.5px] text-[9px]',
  },
  md: {
    box: 'h-14 w-14',
    pad: 'p-[3px]',
    gem: 'h-2 w-2',
    crest: 18,
    badge: 'min-w-[20px] px-1.5 py-[2px] text-[10px]',
  },
  lg: {
    box: 'h-18 w-18',
    pad: 'p-[3.5px]',
    gem: 'h-2.5 w-2.5',
    crest: 22,
    badge: 'min-w-[24px] px-1.5 py-[2.5px] text-[11px]',
  },
};

export function formatItemLevelBadge(iLvl: number, evolution?: number): string {
  const safeLevel = Math.max(1, Math.round(iLvl));
  const safeEvo =
    evolution !== undefined && Number.isFinite(evolution) && evolution > 0
      ? Math.floor(evolution)
      : 0;
  return safeEvo > 0 ? `${safeLevel}(+${safeEvo})` : `${safeLevel}`;
}

export function getGearArtworkPath(
  slot: GearSlot,
  rarity: Rarity,
  archetype?: ItemArchetype,
): string {
  if (archetype) {
    return `/assets/gear/${archetype}-${slot}-${rarity}.jpg`;
  }
  return ASSET_PATHS.gear[slot];
}

export interface GearArtworkProps {
  slot: GearSlot;
  rarity: Rarity;
  archetype?: ItemArchetype;
  setId?: SetId;
  iLvl?: number;
  evolution?: number;
  size?: GearArtworkSize;
  className?: string;
}

export function GearArtwork({
  slot,
  rarity,
  archetype,
  setId,
  iLvl,
  evolution,
  size = 'md',
  className = '',
}: GearArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const artSrc = getGearArtworkPath(slot, rarity, archetype);

  useEffect(() => {
    setImgFailed(false);
  }, [artSrc]);

  const frame = GEAR_RARITY_FRAMES[rarity];
  const dims = GEAR_ARTWORK_SIZES[size];
  const hasLevelBadge = iLvl !== undefined && Number.isFinite(iLvl);
  const safeLevel = hasLevelBadge ? Math.max(1, Math.round(iLvl)) : null;
  const safeEvo =
    evolution !== undefined && Number.isFinite(evolution) && evolution > 0
      ? Math.floor(evolution)
      : 0;
  const levelTooltip =
    safeLevel !== null
      ? safeEvo > 0
        ? `Item Level ${safeLevel} (Evolution +${safeEvo})`
        : `Item Level ${safeLevel}`
      : safeEvo > 0
        ? `Evolution +${safeEvo}`
        : undefined;

  return (
    <div
      title={levelTooltip}
      className={`relative inline-flex shrink-0 select-none ${dims.box} rounded-xl border-2 border-[#1E2436] ${frame.outerBg} ${dims.pad} ${frame.shadowClass} ${className}`}
    >
      {/* Flat matte cel-shaded artwork well (zero glass reflection) */}
      <div
        className={`relative h-full w-full overflow-hidden rounded-[8px] ${frame.innerBg} ring-1 ring-[#1E2436]/55`}
      >
        {!imgFailed ? (
          <img
            src={artSrc}
            alt={archetype ? `${rarity} ${archetype} ${slot}` : `${rarity} ${slot}`}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-2">
            <FallbackGearGlyph slot={slot} color={frame.gemStroke} />
          </div>
        )}

        {/* Matte rose-violet inner trim for Mystic gear (no white glare) */}
        {frame.isMystic && (
          <div
            className="pointer-events-none absolute inset-0 rounded-[8px] ring-2 ring-inset ring-[#EC4899]/55"
            aria-hidden="true"
          />
        )}
      </div>

      {/* Hand-inked corner rivets */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -top-1 -left-1 rotate-45 rounded-[1px] border border-[#1E2436] ${dims.gem}`}
        style={{ backgroundColor: frame.gemFill }}
      />

      {/* Top-right Item Level badge (level only), or default corner rivet */}
      {safeLevel !== null ? (
        <span
          aria-label={`Item Level ${safeLevel}`}
          className={`pointer-events-none absolute -top-1.5 -right-1 z-[1] inline-flex items-center justify-center whitespace-nowrap rounded-md border border-[#FFFDF8]/90 bg-[#1E2436] font-extrabold leading-none tracking-tight text-[#FFFDF8] tabular-nums shadow-[0_1.5px_0_rgba(15,20,32,0.75)] ${dims.badge}`}
        >
          {safeLevel}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-1 -right-1 rotate-45 rounded-[1px] border border-[#1E2436] ${dims.gem}`}
          style={{ backgroundColor: frame.gemFill }}
        />
      )}

      {/* Bottom-left: Set Crest medallion when evolved (keeps bottom-right clear for +Evo), else corner rivet */}
      {setId && safeEvo > 0 ? (
        <span className="absolute -bottom-1.5 -left-1.5 z-[1] inline-flex items-center justify-center rounded-full border-[1.5px] border-[#1E2436] bg-[#FFFDF8] p-0.5 shadow-[0_2px_0_#1E2436]">
          <SetCrestIcon setId={setId} size={dims.crest} />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-1 -left-1 rotate-45 rounded-[1px] border border-[#1E2436] ${dims.gem}`}
          style={{ backgroundColor: frame.gemFill }}
        />
      )}

      {/* Bottom-right: Yellow +Evolution badge when evolved, else Set Crest medallion or corner rivet */}
      {safeEvo > 0 ? (
        <span
          aria-label={`Evolution +${safeEvo}`}
          className={`pointer-events-none absolute -right-1 -bottom-1.5 z-[1] inline-flex items-center justify-center whitespace-nowrap rounded-md border border-[#FBBF24] bg-[#1E2436] font-extrabold leading-none tracking-tight text-[#FCD34D] tabular-nums shadow-[0_1.5px_0_rgba(15,20,32,0.75)] ${dims.badge}`}
        >
          +{safeEvo}
        </span>
      ) : setId ? (
        <span className="absolute -right-1.5 -bottom-1.5 inline-flex items-center justify-center rounded-full border-[1.5px] border-[#1E2436] bg-[#FFFDF8] p-0.5 shadow-[0_2px_0_#1E2436]">
          <SetCrestIcon setId={setId} size={dims.crest} />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -right-1 -bottom-1 rotate-45 rounded-[1px] border border-[#1E2436] ${dims.gem}`}
          style={{ backgroundColor: frame.gemFill }}
        />
      )}
    </div>
  );
}

function FallbackGearGlyph({ slot, color }: { slot: GearSlot; color: string }) {
  if (slot === 'weapon') {
    return (
      <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
        <path
          d="M24 5L27 8L14 21L11 18L24 5Z"
          fill="#CBD5E1"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M8 15L17 24M10 22L6 26"
          stroke="#D97706"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (slot === 'armor') {
    return (
      <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
        <path
          d="M10 6L16 9L22 6L26 11L23 15V26H9V15L6 11L10 6Z"
          fill="#CBD5E1"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M16 9V25" stroke="#D97706" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className="h-full w-full" aria-hidden="true">
      <circle
        cx="16"
        cy="17"
        r="8.5"
        fill="#FBBF24"
        stroke={color}
        strokeWidth="1.8"
      />
      <path d="M16 12L20 17L16 22L12 17L16 12Z" fill="#2563EB" stroke={color} strokeWidth="1.2" />
      <path d="M13 6H19L16 9Z" fill="#D97706" />
    </svg>
  );
}

// ============================================================================
// 3. CastleBanner
// ============================================================================

const CASTLE_FALLBACK_BG: Record<CastleBuildingId, string> = {
  blacksmith: 'bg-[#D97706]',
  barracks: 'bg-[#2563EB]',
  vault: 'bg-[#B45309]',
  alchemy: 'bg-[#059669]',
};

export interface CastleBannerProps {
  buildingId: CastleBuildingId;
  level?: number;
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  heightClass?: string;
  className?: string;
  children?: ReactNode;
}

export function CastleBanner({
  buildingId,
  level,
  title,
  subtitle,
  badge,
  heightClass = 'h-28 sm:h-32',
  className = '',
  children,
}: CastleBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const def = CASTLE_BUILDINGS_BY_ID[buildingId];
  const heading = title ?? def.name;
  const sub = subtitle ?? def.subtitle;

  return (
    <div
      className={`relative overflow-hidden rounded-t-[14px] border-b-2 border-[#1E2436] bg-[#EADEC9] ${heightClass} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={ASSET_PATHS.castle[buildingId]}
          alt={heading}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <div
          className={`h-full w-full ${CASTLE_FALLBACK_BG[buildingId]}`}
          aria-hidden="true"
        />
      )}

      {/* Crisp inner hairline trim */}
      <div
        className="pointer-events-none absolute inset-1.5 rounded-lg border border-amber-100/45"
        aria-hidden="true"
      />

      {/* Warm bottom ink scrim for bold headline readability */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161B29]/86 via-[#1E2436]/26 to-transparent"
        aria-hidden="true"
      />

      {/* Top row: Cel-shaded Level badge & optional right badge */}
      <div className="absolute inset-x-3 top-2.5 flex items-start justify-between gap-2">
        {level !== undefined && (
          <span className="cel-badge gap-1 rounded-full bg-[#FFFDF8] px-2.5 py-0.5 text-[11px] text-[#92400E] tabular-nums">
            <span
              className="h-1.5 w-1.5 rounded-full bg-amber-500 ring-1 ring-[#1E2436]/40"
              aria-hidden="true"
            />
            Lv. {level}
          </span>
        )}
        {badge && <div className="ml-auto">{badge}</div>}
      </div>

      {/* Bottom nameplate */}
      <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-extrabold tracking-wide text-[#FFFDF8] drop-shadow-[0_2px_0_rgba(30,36,54,0.85)]">
            {heading}
          </h3>
          {sub && (
            <p className="truncate text-[11px] font-semibold text-amber-100 drop-shadow-[0_1.5px_0_rgba(30,36,54,0.85)]">
              {sub}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// ============================================================================
// 4. CastleStrongholdBanner (CastleTab Hero Header)
// ============================================================================

export interface CastleStrongholdBannerProps {
  totalLevel?: number;
  title?: string;
  subtitle?: string;
  badge?: ReactNode;
  heightClass?: string;
  className?: string;
  children?: ReactNode;
}

export function CastleStrongholdBanner({
  totalLevel,
  title = 'Royal Stronghold',
  subtitle = 'Upgrade facilities to power up your roster & idle expeditions',
  badge,
  heightClass = 'h-36 sm:h-42',
  className = '',
  children,
}: CastleStrongholdBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border-2 border-[#1E2436] bg-[#EADEC9] shadow-[0_4px_0_#CBBDA4] ${heightClass} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={ASSET_PATHS.castle.stronghold}
          alt={title}
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <div
          className="h-full w-full bg-[#B45309]"
          aria-hidden="true"
        />
      )}

      {/* Warm bottom ink scrim */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161B29]/88 via-[#1E2436]/28 to-transparent"
        aria-hidden="true"
      />

      {/* Crisp inner crest frame */}
      <div
        className="pointer-events-none absolute inset-2 rounded-xl border border-amber-200/45"
        aria-hidden="true"
      />

      {/* Top metadata row */}
      <div className="absolute inset-x-3.5 top-3 flex items-center justify-between gap-2">
        {totalLevel !== undefined && (
          <span className="cel-badge gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-xs tracking-wide text-[#92400E] tabular-nums">
            <span
              className="h-2 w-2 rounded-full bg-amber-500 ring-1 ring-[#1E2436]"
              aria-hidden="true"
            />
            STRONGHOLD LV. {totalLevel}
          </span>
        )}
        {badge && <div className="ml-auto">{badge}</div>}
      </div>

      {/* Bottom title & action slot */}
      <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-extrabold tracking-wide text-[#FFFDF8] drop-shadow-[0_2px_0_rgba(30,36,54,0.9)] sm:text-xl">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 truncate text-xs font-semibold text-amber-100 drop-shadow-[0_1.5px_0_rgba(30,36,54,0.85)]">
              {subtitle}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

// ============================================================================
// 5. DungeonGateBanner (Zone-Aware Descending Dark Dungeon Banner + Live Torches)
// ============================================================================

const BANNER_EMBER_SEEDS: ReadonlyArray<{
  left: string;
  bottom: string;
  size: number;
  delay: string;
  duration: string;
  alt: boolean;
}> = [
  { left: '14%', bottom: '18%', size: 4, delay: '0s', duration: '3.4s', alt: false },
  { left: '26%', bottom: '28%', size: 3, delay: '1.1s', duration: '4.1s', alt: true },
  { left: '44%', bottom: '14%', size: 3.5, delay: '0.6s', duration: '3.8s', alt: false },
  { left: '64%', bottom: '22%', size: 3, delay: '1.9s', duration: '4.4s', alt: true },
  { left: '78%', bottom: '20%', size: 4, delay: '0.4s', duration: '3.2s', alt: false },
  { left: '88%', bottom: '30%', size: 3, delay: '2.2s', duration: '3.9s', alt: true },
];

export interface DungeonGateBannerProps {
  floor?: number;
  evolution?: number;
  wingName?: string;
  subtitle?: string;
  badge?: ReactNode;
  heightClass?: string;
  className?: string;
  /** Set 'high' only for the primary above-the-fold Home banner (LCP image). */
  priority?: 'high' | 'low';
  /** Show the subterranean depth pill (e.g. "DEPTH I · -50m") alongside Floor. */
  showDepthPill?: boolean;
  children?: ReactNode;
}

export function DungeonGateBanner({
  floor,
  evolution,
  wingName,
  subtitle,
  badge,
  heightClass = 'h-42 sm:h-48',
  className = '',
  priority,
  showDepthPill = true,
  children,
}: DungeonGateBannerProps) {
  const zone = resolveDungeonZone(floor, wingName);
  const depthInfo =
    floor !== undefined && Number.isFinite(floor) && floor >= 1
      ? getFloorDepthInfo(floor)
      : null;

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [zone.bannerSrc]);

  const fetchPriorityAttr =
    priority === 'high'
      ? ({ fetchPriority: 'high' } as const)
      : priority === 'low'
        ? ({ fetchPriority: 'low' } as const)
        : {};

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border-2 border-[#1E2436] shadow-[0_4px_0_#CBBDA4] ${heightClass} ${className}`}
      style={{ backgroundColor: zone.ui.backdropBg }}
    >
      {!imgFailed ? (
        <img
          src={zone.bannerSrc}
          alt={wingName ?? `${zone.canonicalName} Dungeon`}
          width={960}
          height={540}
          decoding="async"
          {...fetchPriorityAttr}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center transition-opacity duration-300"
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background: `radial-gradient(circle at 50% 35%, rgba(${zone.ui.torchGlowRgb}, 0.35), ${zone.ui.backdropBg} 75%)`,
          }}
          aria-hidden="true"
        />
      )}

      {/* Live flickering dual torchlight halos hugging the left & right dungeon pillars */}
      <div
        className="pointer-events-none absolute -left-8 top-1/4 h-40 w-40 rounded-full mix-blend-screen anim-torch-flicker"
        style={{
          background: `radial-gradient(circle, rgba(${zone.ui.torchGlowRgb}, 0.44) 0%, rgba(${zone.ui.torchGlowRgb}, 0.14) 45%, transparent 74%)`,
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-8 top-1/4 h-40 w-40 rounded-full mix-blend-screen anim-torch-flicker-alt"
        style={{
          background: `radial-gradient(circle, rgba(${zone.ui.torchGlowRgb}, 0.44) 0%, rgba(${zone.ui.torchGlowRgb}, 0.14) 45%, transparent 74%)`,
        }}
        aria-hidden="true"
      />

      {/* Rising torch embers / arcane sparks */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {BANNER_EMBER_SEEDS.map((e, idx) => (
          <span
            key={idx}
            className="absolute rounded-full anim-ember-rise"
            style={{
              left: e.left,
              bottom: e.bottom,
              width: `${e.size}px`,
              height: `${e.size}px`,
              backgroundColor: e.alt ? zone.ui.emberHexB : zone.ui.emberHexA,
              boxShadow: `0 0 ${e.size * 2.5}px ${e.alt ? zone.ui.emberHexB : zone.ui.emberHexA}`,
              animationDelay: e.delay,
              animationDuration: e.duration,
            }}
          />
        ))}
      </div>

      {/* Deep subterranean shadow vignette + bottom legibility scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 38%, transparent 32%, rgba(8, 10, 16, 0.56) 100%), linear-gradient(to top, rgba(9, 11, 18, 0.94) 0%, rgba(12, 15, 24, 0.42) 48%, rgba(8, 10, 16, 0.25) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Crisp inner torch-tinted stone crest border */}
      <div
        className={`pointer-events-none absolute inset-2 rounded-xl border ${zone.ui.rimHighlightClass}`}
        aria-hidden="true"
      />

      {/* Top metadata row: Floor + Subterranean Depth badge + right badge */}
      <div className="absolute inset-x-3.5 top-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          {floor !== undefined && (
            <span className="cel-badge gap-1.5 rounded-full bg-[#151A26]/92 border-[#090B12] px-2.5 py-1 text-[11px] tracking-wide text-amber-200 tabular-nums shadow-[0_2px_0_rgba(0,0,0,0.5)]">
              <span
                className="h-2 w-2 rounded-full anim-torch-dot"
                style={{
                  backgroundColor: zone.ui.accentHex,
                  boxShadow: `0 0 6px ${zone.ui.accentHex}`,
                }}
                aria-hidden="true"
              />
              FLOOR {floor}
            </span>
          )}
          {(evolution ?? 0) > 0 && (
            <span
              title={`Dungeon Evolution +${evolution}`}
              className="cel-badge rounded-full bg-[#F3E8FF] border-[#1E2436] px-2 py-0.5 text-[11px] text-[#6B21A8] tabular-nums shadow-[0_2px_0_rgba(0,0,0,0.45)]"
            >
              +{evolution}
            </span>
          )}
          {showDepthPill && depthInfo && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wider uppercase tabular-nums backdrop-blur-xs shadow-[0_2px_0_rgba(0,0,0,0.45)] ${zone.ui.depthPillClass}`}
            >
              <span aria-hidden="true">↓</span>
              {depthInfo.depthBadgeLabel}
            </span>
          )}
        </div>
        {badge && <div className="ml-auto shrink-0">{badge}</div>}
      </div>

      {/* Bottom title & custom overlay slot */}
      <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-3">
        {(wingName || subtitle) && (
          <div className="min-w-0">
            {wingName && (
              <h2 className="truncate font-display text-lg font-extrabold tracking-wide text-[#FFFDF8] drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] sm:text-xl">
                {wingName}
              </h2>
            )}
            {subtitle && (
              <p
                className="mt-0.5 truncate text-xs font-semibold drop-shadow-[0_1.5px_3px_rgba(0,0,0,0.95)]"
                style={{ color: zone.ui.accentSoftHex }}
              >
                {subtitle}
              </p>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

// ============================================================================
// 6. Flat Hand-Inked Cel-Shaded SVG RPG Icons (Matte 2-Tone, No Mirror Glare)
// ============================================================================

export interface MaterialArtIconProps {
  materialKey: MaterialKey;
  size?: number;
  className?: string;
}

export function MaterialArtIcon({
  materialKey,
  size = 20,
  className = '',
}: MaterialArtIconProps) {
  switch (materialKey) {
    case 'ironShards':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Back iron shard (matte steel) */}
          <path
            d="M17.5 3.8L25.5 11L21.2 22.8L13.2 17.8L17.5 3.8Z"
            fill="#64748B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M17.8 5.2L23.4 10.6L16.2 15.2L17.8 5.2Z" fill="#94A3B8" />
          {/* Main forged iron ingot (flat 2-tone cel planes) */}
          <path
            d="M4.8 20L12.2 6.8L20.2 11L27.2 21L18 27.4L4.8 20Z"
            fill="#94A3B8"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M12.2 7.8L15 18L5.8 19.6L12.2 7.8Z" fill="#CBD5E1" />
          <path d="M15 18L26.2 20.8L18 26.5L15 18Z" fill="#475569" />
          <path d="M12.2 7.2L15 18L26.8 21" stroke="#1E2436" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );

    case 'arcaneDust':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Matte cork stopper */}
          <rect
            x="12.8"
            y="3.2"
            width="6.4"
            height="4.4"
            rx="1.2"
            fill="#B45309"
            stroke="#1E2436"
            strokeWidth="1.8"
          />
          {/* Matte apothecary flask */}
          <path
            d="M12.8 8.6H19.2V11.6L24.6 17.6C26.2 19.4 26.2 22.3 24.6 24.5C22.9 27 19.9 28.2 16 28.2C12.1 28.2 9.1 27 7.4 24.5C5.8 22.3 5.8 19.4 7.4 17.6L12.8 11.6V8.6Z"
            fill="#F3E8FF"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat vibrant amethyst arcane dust */}
          <path
            d="M9 18.6C11.4 17.4 13.8 19.4 16.2 18.6C18.6 17.8 20.8 17.6 23 19C24.2 20.4 24.1 22.5 22.8 24.1C21.4 25.9 18.9 26.6 16 26.6C13.1 26.6 10.6 25.9 9.2 24.1C7.9 22.5 7.8 20.2 9 18.6Z"
            fill="#9333EA"
          />
          {/* Matte cel shadow side */}
          <path
            d="M16 18.6C18.4 17.8 20.8 17.6 23 19C24.2 20.4 24.1 22.5 22.8 24.1C21.4 25.9 18.9 26.6 16 26.6V18.6Z"
            fill="#6B21A8"
          />
          {/* Flat gold neck collar */}
          <rect
            x="11"
            y="7.4"
            width="10"
            height="3"
            rx="1.2"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
          />
          {/* Matte arcane motes */}
          <circle cx="17.8" cy="22.2" r="1.4" fill="#FCD34D" />
          <circle cx="13.4" cy="21" r="1.1" fill="#D8B4FE" />
          <path
            d="M25.6 7L26.4 9L28.4 9.8L26.4 10.6L25.6 12.6L24.8 10.6L22.8 9.8L24.8 9L25.6 7Z"
            fill="#A855F7"
            stroke="#1E2436"
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'starCores':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Matte gilded ring */}
          <circle
            cx="16"
            cy="16"
            r="10.2"
            stroke="#D97706"
            strokeWidth="2.4"
            strokeDasharray="11 4"
          />
          <circle
            cx="16"
            cy="16"
            r="11.2"
            stroke="#1E2436"
            strokeWidth="1"
            strokeDasharray="11 5.5"
          />
          {/* Flat 2-tone cel sapphire star core */}
          <path
            d="M16 3L19.6 12.4L29 16L19.6 19.6L16 29L12.4 19.6L3 16L12.4 12.4L16 3Z"
            fill="#2563EB"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat cel shadow half (bottom-right) */}
          <path d="M16 16L27.4 16L19.1 19.1L16 27.4V16Z" fill="#1D4ED8" />
          {/* Flat sky inner core */}
          <path
            d="M16 9.5L18.4 13.6L22.5 16L18.4 18.4L16 22.5L13.6 18.4L9.5 16L13.6 13.6L16 9.5Z"
            fill="#60A5FA"
            stroke="#1E2436"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16" r="2.2" fill="#DBEAFE" stroke="#1E2436" strokeWidth="1.2" />
        </svg>
      );

    case 'bossEssence':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Hand-inked matte sovereign crown */}
          <path
            d="M8.8 11.2L7.2 5.4L12.4 8.4L16 3.4L19.6 8.4L24.8 5.4L23.2 11.2H8.8Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Matte sovereign ember relic */}
          <path
            d="M16 11.4L24.8 19L16 29L7.2 19L16 11.4Z"
            fill="#E11D48"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat darker right cel facet */}
          <path d="M16 12.2L23.8 19L16 27.8V12.2Z" fill="#BE123C" />
          {/* Inner matte ember flame */}
          <path
            d="M16 14.2L20.4 19.2L16 24.6L11.6 19.2L16 14.2Z"
            fill="#F97316"
            stroke="#1E2436"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M16 16.5L18.2 19.4L16 22.2L13.8 19.4L16 16.5Z" fill="#FBBF24" />
          <circle cx="16" cy="8.4" r="1.4" fill="#DC2626" stroke="#1E2436" strokeWidth="0.9" />
        </svg>
      );
  }
}

export interface PotionArtIconProps {
  potionId: PotionId;
  size?: number;
  className?: string;
}

export function PotionArtIcon({
  potionId,
  size = 24,
  className = '',
}: PotionArtIconProps) {
  switch (potionId) {
    case 'healing':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Matte cork */}
          <rect x="13" y="2.8" width="6" height="4.4" rx="1.2" fill="#B45309" stroke="#1E2436" strokeWidth="1.8" />
          {/* Matte round bottle */}
          <path
            d="M12.8 8.6H19.2V11.2C23.4 12.4 26.2 15.8 26.2 20.1C26.2 25 21.7 28.6 16 28.6C10.3 28.6 5.8 25 5.8 20.1C5.8 15.8 8.6 12.4 12.8 11.2V8.6Z"
            fill="#DCFCE7"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat 2-tone cel restorative nectar */}
          <path
            d="M8 18.2C10.5 17 13.2 19 16 18.2C18.8 17.4 21.5 17 24 18.2C24.6 19.3 24.7 20.6 24.3 22C23.3 25.1 19.9 27 16 27C12.1 27 8.7 25.1 7.7 22C7.3 20.6 7.4 19.3 8 18.2Z"
            fill="#10B981"
          />
          <path
            d="M16 18.2C18.8 17.4 21.5 17 24 18.2C24.6 19.3 24.7 20.6 24.3 22C23.3 25.1 19.9 27 16 27V18.2Z"
            fill="#059669"
          />
          {/* Flat ruby heart seal */}
          <path
            d="M16 24.4C16 24.4 12.1 21.8 12.1 19.4C12.1 18.2 13 17.3 14.2 17.3C15 17.3 15.7 17.7 16 18.4C16.3 17.7 17 17.3 17.8 17.3C19 17.3 19.9 18.2 19.9 19.4C19.9 21.8 16 24.4 16 24.4Z"
            fill="#F43F5E"
            stroke="#1E2436"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Flat gold collar */}
          <rect x="11" y="7" width="10" height="3" rx="1.2" fill="#F59E0B" stroke="#1E2436" strokeWidth="1.8" />
        </svg>
      );

    case 'bastion':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Brass stopper */}
          <rect x="13" y="2.8" width="6" height="4.2" rx="1.2" fill="#D97706" stroke="#1E2436" strokeWidth="1.8" />
          {/* Shield bottle */}
          <path
            d="M12.8 8.2H19.2V10.8L25.2 13.2V19C25.2 23.9 21.1 27.3 16 29C10.9 27.3 6.8 23.9 6.8 19V13.2L12.8 10.8V8.2Z"
            fill="#DBEAFE"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat 2-tone sapphire elixir */}
          <path
            d="M8.4 15.8H23.6V19C23.6 22.9 20.2 25.8 16 27.3C11.8 25.8 8.4 22.9 8.4 19V15.8Z"
            fill="#2563EB"
          />
          <path
            d="M16 15.8H23.6V19C23.6 22.9 20.2 25.8 16 27.3V15.8Z"
            fill="#1D4ED8"
          />
          {/* Flat embossed gold shield emblem */}
          <path
            d="M16 14.2L20.6 16V19.6C20.6 22.1 18.6 23.9 16 24.8C13.4 23.9 11.4 22.1 11.4 19.6V16L16 14.2Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M16 16.5V22.5M13.6 19H18.4" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
          {/* Gold neck collar */}
          <rect x="11" y="7" width="10" height="2.8" rx="1.2" fill="#F59E0B" stroke="#1E2436" strokeWidth="1.8" />
        </svg>
      );

    case 'fury':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Stopper */}
          <rect x="13" y="2.8" width="6" height="4.2" rx="1.2" fill="#B45309" stroke="#1E2436" strokeWidth="1.8" />
          {/* Teardrop phial */}
          <path
            d="M12.8 8.6H19.2V11.2L25 18.8C26.5 20.8 26.2 23.9 24.1 25.9C22.1 27.9 19.3 28.7 16 28.7C12.7 28.7 9.9 27.9 7.9 25.9C5.8 23.9 5.5 20.8 7 18.8L12.8 11.2V8.6Z"
            fill="#FFEDD5"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat 2-tone vermilion fury liquid */}
          <path
            d="M8.6 19.5C11.1 18.2 13.7 20.2 16 19.2C18.3 18.2 21.1 18.4 23.4 19.5C24.7 21.1 24.4 23.5 22.9 25C21.2 26.5 18.8 27.1 16 27.1C13.2 27.1 10.8 26.5 9.1 25C7.6 23.5 7.3 21.1 8.6 19.5Z"
            fill="#EA580C"
          />
          <path
            d="M16 19.2C18.3 18.2 21.1 18.4 23.4 19.5C24.7 21.1 24.4 23.5 22.9 25C21.2 26.5 18.8 27.1 16 27.1V19.2Z"
            fill="#DC2626"
          />
          {/* Flat cel flame crest */}
          <path
            d="M16 14.8C17.9 17.3 19.4 19.4 19.4 21.6C19.4 23.7 17.9 25.3 16 25.3C14.1 25.3 12.6 23.7 12.6 21.6C12.6 19.7 13.9 18 15.1 16.9C15 18.1 15.6 18.8 16.3 18.8C16.2 17.3 16.1 16.1 16 14.8Z"
            fill="#FBBF24"
            stroke="#1E2436"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Gold neck collar */}
          <rect x="11" y="7" width="10" height="3" rx="1.2" fill="#F59E0B" stroke="#1E2436" strokeWidth="1.8" />
          {/* Inked flat ember dots */}
          <circle cx="25.6" cy="11.4" r="1.5" fill="#F97316" stroke="#1E2436" strokeWidth="1" />
          <circle cx="6.8" cy="12.4" r="1.3" fill="#FBBF24" stroke="#1E2436" strokeWidth="1" />
        </svg>
      );
  }
}

export interface SetCrestIconProps {
  setId: SetId;
  size?: number;
  className?: string;
}

export function SetCrestIcon({
  setId,
  size = 22,
  className = '',
}: SetCrestIconProps) {
  switch (setId) {
    case 'bastions_aegis':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Outer ink & matte gold heater shield */}
          <path
            d="M16 2.8L27.2 7.4V15.5C27.2 22.3 22.4 27.2 16 29.2C9.6 27.2 4.8 22.3 4.8 15.5V7.4L16 2.8Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat 2-tone sapphire field */}
          <path
            d="M16 5.4L24.6 9V15.4C24.6 20.6 20.9 24.6 16 26.4C11.1 24.6 7.4 20.6 7.4 15.4V9L16 5.4Z"
            fill="#2563EB"
            stroke="#1E2436"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M16 6V25.6C20.5 24 23.9 20.2 23.9 15.4V9.4L16 6Z" fill="#1D4ED8" />
          {/* Bastion tower battlement */}
          <path
            d="M11 11H13.5V13H15V11H17V13H18.5V11H21V15.5L19.5 17V22.5H12.5V17L11 15.5V11Z"
            fill="#FDE68A"
            stroke="#1E2436"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <rect x="14.7" y="18.2" width="2.6" height="4.3" rx="1.2" fill="#1E2436" />
        </svg>
      );

    case 'sacred_dawn':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Flat matte golden sunburst */}
          <path
            d="M16 2.4L18.6 8.4L24.8 6L22.5 12.4L29 15L23.2 18.8L25.6 24.8L19.2 23L16 29.2L12.8 23L6.4 24.8L8.8 18.8L3 15L9.5 12.4L7.2 6L13.4 8.4L16 2.4Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Flat emerald inner medallion */}
          <circle cx="16" cy="16" r="6.8" fill="#10B981" stroke="#1E2436" strokeWidth="1.6" />
          <path
            d="M16 11.2L17.5 14.5L21 16L17.5 17.5L16 20.8L14.5 17.5L11 16L14.5 14.5L16 11.2Z"
            fill="#FDE68A"
            stroke="#1E2436"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'crimson_fang':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Gold-bordered crimson diamond */}
          <path
            d="M16 2.6L28.6 15.2L16 29.4L3.4 15.2L16 2.6Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M16 5.4L25.8 15.2L16 26.4L6.2 15.2L16 5.4Z"
            fill="#DC2626"
            stroke="#1E2436"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M16 6.2L25 15.2L16 25.5V6.2Z" fill="#B91C1C" />
          {/* Crossed matte steel fangs */}
          <path
            d="M10.4 9.6C13 13 15 16.5 21.6 22.4C17.2 21.8 14 19.5 10.4 9.6Z"
            fill="#E2E8F0"
            stroke="#1E2436"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M21.6 9.6C19 13 17 16.5 10.4 22.4C14.8 21.8 18 19.5 21.6 9.6Z"
            fill="#CBD5E1"
            stroke="#1E2436"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="15.5" r="2.3" fill="#FBBF24" stroke="#1E2436" strokeWidth="1.3" />
        </svg>
      );

    case 'arcane_ash':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Gold-trimmed flat amethyst hex seal */}
          <path
            d="M16 2.6L27.4 9.3V22.7L16 29.4L4.6 22.7V9.3L16 2.6Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M16 5.2L24.8 10.4V21.6L16 26.8L7.2 21.6V10.4L16 5.2Z"
            fill="#7E22CE"
            stroke="#1E2436"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M16 5.8L24.2 10.7V21.3L16 26.2V5.8Z" fill="#6B21A8" />
          {/* Flat 2-tone phoenix ember */}
          <path
            d="M16 7.5C19 11.2 21.5 14 21.5 17.8C21.5 21.1 19.1 23.6 16 23.6C12.9 23.6 10.5 21.1 10.5 17.8C10.5 14.9 12.2 12.6 14 10.9C13.8 12.8 14.8 14 15.8 14C15.5 11.6 15.6 9.5 16 7.5Z"
            fill="#F97316"
            stroke="#1E2436"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M16 15.5C17.4 17.2 18 18.6 17.6 20.1C17.2 21.3 16 21.9 15 21.2C14.1 20.5 14.3 18.4 16 15.5Z" fill="#FDE047" />
        </svg>
      );

    case 'sovereigns_banner':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 32 32"
          fill="none"
          className={`shrink-0 ${className}`}
          aria-hidden="true"
        >
          {/* Crossbar */}
          <path d="M5.5 8.8H26.5" stroke="#1E2436" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M6.5 8.8H25.5" stroke="#F59E0B" strokeWidth="1.2" strokeLinecap="round" />
          {/* Flat 2-tone crimson war banner */}
          <path
            d="M8.4 9H23.6V27.8L16 23.3L8.4 27.8V9Z"
            fill="#DC2626"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M16 9.6H23V26.6L16 22.5V9.6Z" fill="#B91C1C" />
          {/* Gold inner trim */}
          <path d="M10.4 10.8V24.6L16 21.2L21.6 24.6V10.8" stroke="#F59E0B" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Golden crown finial */}
          <path
            d="M10.8 8.6L9.8 4L13.4 6.2L16 2.8L18.6 6.2L22.2 4L21.2 8.6H10.8Z"
            fill="#F59E0B"
            stroke="#1E2436"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Central gold & sapphire emblem */}
          <path d="M16 12.2L19.8 16.8L16 21.4L12.2 16.8L16 12.2Z" fill="#FBBF24" stroke="#1E2436" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="16" cy="16.8" r="2" fill="#2563EB" stroke="#1E2436" strokeWidth="1" />
        </svg>
      );
  }
}
