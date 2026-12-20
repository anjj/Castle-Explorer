/**
 * Unified 5-Zone Descending Dark Dungeon Theme Registry (10 Floors per Zone).
 *
 * Maps every 10-level dungeon block (F1-10, F11-20, F21-30, F31-40, F41-50, cycling II, III...)
 * to bespoke dark torchlit artwork, depth metadata, Home banner/card styling,
 * 60 FPS Idle Diorama corridor architecture, and top-down Combat Arena visuals.
 */

export type DungeonZoneId =
  | 'catacombs'
  | 'garrison'
  | 'arcane_spire'
  | 'blood_crypt'
  | 'obsidian_keep';

export interface DungeonTorchAnchor {
  /** Normalized source image X coordinate (0..1) */
  u: number;
  /** Normalized source image Y coordinate (0..1) */
  v: number;
  /** Glow pool intensity scale (0.6 = wall sconce, 1.0 = brazier, 1.2 = cauldron) */
  scale: number;
}

export interface DungeonArenaPalette {
  /** Deep dungeon surround fill behind letterboxed combat canvas & CombatView viewport */
  surroundBg: string;
  /** Exact UV coordinates of the painted wall torches/braziers in arenaFloorSrc */
  torchAnchors: readonly DungeonTorchAnchor[];
  /** Fallback stone fill colors if arena texture is still streaming */
  fallbackBase: string;
  fallbackTileLight: string;
  fallbackTileDark: string;
  fallbackMortar: string;
  fallbackMedallion: string;
  /** Subtle zone color atmosphere over arena floor */
  tintRgba: string;
  /** Warm/arcane ambient center light pool for crisp sprite figure-ground contrast */
  centerGlowRgba: string;
  /** Deep shadowy corner & wall vignette */
  vignetteRgba: string;
  /** Outer chamber frame stroke */
  wallRim: string;
  /** Subtle inner rim highlight */
  innerRimRgba: string;
  /** Dungeon archway masonry tones for N/S/E/W spawn gates */
  gateStoneLight: string;
  gateStoneMid: string;
  gateStoneDark: string;
  gateIron: string;
  gateIronHighlight: string;
  gateKeystoneAccent: string;
  gateThresholdActiveRgb: string; // e.g. "245, 158, 11"
  gateThresholdAlertRgb: string;  // e.g. "239, 68, 68"
  /** Live animated perimeter torches & firelight pools */
  torchOuter: string;
  torchMid: string;
  torchCore: string;
  torchGlowRgb: string;
  /** Ambient drifting dungeon sparks / embers / arcane motes */
  emberColors: readonly [string, string, string];
  /** Boot sprint dust puff colors matching dark stone */
  dustLight: string;
  dustDark: string;
}

export interface DungeonDioramaPalette {
  /** Vaulted dark stone ceiling / deep shadow gradient */
  vaultTop: string;
  vaultBot: string;
  /** Deep shadowed archway interior */
  archVoidTop: string;
  archVoidBot: string;
  /** Midground stone walls & pillars */
  wallFar: string;
  wallPillar: string;
  wallPillarShade: string;
  wallTrim: string;
  /** Foreground dark dungeon flagstones */
  stoneTop: string;
  stoneBot: string;
  stoneHighlight: string;
  stoneSeam: string;
  /** Hanging zone banner colors */
  banner: string;
  bannerTrim: string;
  /** Animated wall torches in the corridor */
  torchOuter: string;
  torchCore: string;
  torchGlowRgb: string;
  /** Atmospheric dust/ember particles */
  dustFill: string;
  emberColorA: string;
  emberColorB: string;
  /** Subtle floor mist or lava/arcane underglow */
  underglowRgba: string;
}

export interface DungeonUiPalette {
  /** Deep dark surface tint for Home dungeon cards & outer shell backdrop */
  backdropBg: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  panelBg: string;
  panelBorder: string;
  accentHex: string;
  accentSoftHex: string;
  torchGlowRgb: string;
  emberHexA: string;
  emberHexB: string;
  badgeBgClass: string;
  badgeTextClass: string;
  depthPillClass: string;
  progressFillClass: string;
  rimHighlightClass: string;
}

export interface DungeonZoneTheme {
  id: DungeonZoneId;
  index: number;
  /** Canonical wing name matching WING_NAMES in balance.ts / constants.ts */
  canonicalName: string;
  /** Atmospheric dungeon descent subtitle */
  tagline: string;
  /** Base depth tier numeral (I..V) */
  depthRoman: string;
  /** Base subterranean depth in meters for Cycle I */
  baseDepthMeters: number;
  /** Banner & Arena art paths under /assets/dungeon/ */
  bannerSrc: string;
  arenaFloorSrc: string;
  ui: DungeonUiPalette;
  arena: DungeonArenaPalette;
  diorama: DungeonDioramaPalette;
}

export const DUNGEON_ZONE_LIST: readonly DungeonZoneTheme[] = [
  {
    id: 'catacombs',
    index: 0,
    canonicalName: 'Catacombs',
    tagline: 'Torchlit Stone Descent · Ancient Crypts',
    depthRoman: 'I',
    baseDepthMeters: 50,
    bannerSrc: '/assets/dungeon/gate-catacombs.jpg',
    arenaFloorSrc: '/assets/dungeon/arena-catacombs.jpg',
    ui: {
      backdropBg: '#121621',
      cardBg: '#1A202F',
      cardBorder: '#3B445E',
      cardShadow: '#0C0F17',
      panelBg: '#131824',
      panelBorder: '#2C344A',
      accentHex: '#F59E0B',
      accentSoftHex: '#FDE68A',
      torchGlowRgb: '245, 158, 11',
      emberHexA: '#F59E0B',
      emberHexB: '#FEF08A',
      badgeBgClass: 'bg-amber-500/20 border-amber-400/70',
      badgeTextClass: 'text-amber-200',
      depthPillClass: 'bg-[#261E14]/90 text-amber-200 border-amber-500/60',
      progressFillClass: 'bg-gradient-to-r from-amber-600 to-amber-400',
      rimHighlightClass: 'border-amber-300/35',
    },
    arena: {
      surroundBg: '#111520',
      torchAnchors: [
        { u: 0.142, v: 0.128, scale: 1.05 },
        { u: 0.858, v: 0.128, scale: 1.05 },
        { u: 0.142, v: 0.892, scale: 1.05 },
        { u: 0.858, v: 0.892, scale: 1.05 },
        { u: 0.292, v: 0.062, scale: 0.65 },
        { u: 0.708, v: 0.062, scale: 0.65 },
        { u: 0.056, v: 0.258, scale: 0.65 },
        { u: 0.944, v: 0.258, scale: 0.65 },
        { u: 0.056, v: 0.742, scale: 0.65 },
        { u: 0.944, v: 0.742, scale: 0.65 },
        { u: 0.292, v: 0.96, scale: 0.65 },
        { u: 0.708, v: 0.96, scale: 0.65 },
      ],
      fallbackBase: '#2A3040',
      fallbackTileLight: 'rgba(148, 163, 184, 0.14)',
      fallbackTileDark: 'rgba(15, 23, 42, 0.34)',
      fallbackMortar: 'rgba(15, 23, 42, 0.55)',
      fallbackMedallion: 'rgba(217, 119, 6, 0.25)',
      tintRgba: 'rgba(15, 23, 42, 0.08)',
      centerGlowRgba: 'rgba(254, 215, 170, 0.09)',
      vignetteRgba: 'rgba(8, 11, 18, 0.44)',
      wallRim: '#0F131E',
      innerRimRgba: 'rgba(251, 191, 36, 0.28)',
      gateStoneLight: '#5A647B',
      gateStoneMid: '#434C61',
      gateStoneDark: '#2B3242',
      gateIron: '#475569',
      gateIronHighlight: '#94A3B8',
      gateKeystoneAccent: '#F59E0B',
      gateThresholdActiveRgb: '245, 158, 11',
      gateThresholdAlertRgb: '239, 68, 68',
      torchOuter: '#EA580C',
      torchMid: '#F59E0B',
      torchCore: '#FEF08A',
      torchGlowRgb: '251, 146, 60',
      emberColors: ['#FDE047', '#FB923C', '#CBD5E1'],
      dustLight: '#94A3B8',
      dustDark: '#64748B',
    },
    diorama: {
      vaultTop: '#0E121C',
      vaultBot: '#1B2233',
      archVoidTop: '#0A0D15',
      archVoidBot: '#1A2236',
      wallFar: '#232A3B',
      wallPillar: '#374157',
      wallPillarShade: '#252C3D',
      wallTrim: '#4A556E',
      stoneTop: '#3B4459',
      stoneBot: '#242A3A',
      stoneHighlight: 'rgba(251, 191, 36, 0.22)',
      stoneSeam: 'rgba(10, 14, 24, 0.58)',
      banner: '#B45309',
      bannerTrim: '#FDE047',
      torchOuter: '#EA580C',
      torchCore: '#FEF08A',
      torchGlowRgb: '245, 158, 11',
      dustFill: '#94A3B8',
      emberColorA: '#F59E0B',
      emberColorB: '#FEF08A',
      underglowRgba: 'rgba(56, 189, 248, 0.08)',
    },
  },
  {
    id: 'garrison',
    index: 1,
    canonicalName: 'Garrison',
    tagline: 'Sunken Iron Cells · Bastion Depths',
    depthRoman: 'II',
    baseDepthMeters: 150,
    bannerSrc: '/assets/dungeon/gate-garrison.jpg',
    arenaFloorSrc: '/assets/dungeon/arena-garrison.jpg',
    ui: {
      backdropBg: '#12151E',
      cardBg: '#1B202C',
      cardBorder: '#434C63',
      cardShadow: '#0B0E14',
      panelBg: '#131722',
      panelBorder: '#30384C',
      accentHex: '#FB923C',
      accentSoftHex: '#FED7AA',
      torchGlowRgb: '234, 88, 12',
      emberHexA: '#EA580C',
      emberHexB: '#FDBA74',
      badgeBgClass: 'bg-orange-500/20 border-orange-400/70',
      badgeTextClass: 'text-orange-200',
      depthPillClass: 'bg-[#261812]/90 text-orange-200 border-orange-500/60',
      progressFillClass: 'bg-gradient-to-r from-orange-600 to-amber-400',
      rimHighlightClass: 'border-orange-300/35',
    },
    arena: {
      surroundBg: '#11141C',
      torchAnchors: [
        { u: 0.155, v: 0.142, scale: 1.0 },
        { u: 0.845, v: 0.142, scale: 1.0 },
        { u: 0.38, v: 0.122, scale: 0.95 },
        { u: 0.62, v: 0.122, scale: 0.95 },
        { u: 0.132, v: 0.415, scale: 0.95 },
        { u: 0.868, v: 0.415, scale: 0.95 },
        { u: 0.132, v: 0.585, scale: 0.95 },
        { u: 0.868, v: 0.585, scale: 0.95 },
        { u: 0.38, v: 0.902, scale: 0.95 },
        { u: 0.62, v: 0.902, scale: 0.95 },
        { u: 0.155, v: 0.88, scale: 1.0 },
        { u: 0.845, v: 0.88, scale: 1.0 },
      ],
      fallbackBase: '#2B303C',
      fallbackTileLight: 'rgba(148, 163, 184, 0.14)',
      fallbackTileDark: 'rgba(15, 23, 42, 0.36)',
      fallbackMortar: 'rgba(15, 20, 30, 0.58)',
      fallbackMedallion: 'rgba(59, 130, 246, 0.25)',
      tintRgba: 'rgba(30, 41, 59, 0.09)',
      centerGlowRgba: 'rgba(253, 186, 116, 0.09)',
      vignetteRgba: 'rgba(10, 12, 18, 0.46)',
      wallRim: '#0F131B',
      innerRimRgba: 'rgba(251, 146, 60, 0.28)',
      gateStoneLight: '#586173',
      gateStoneMid: '#3E4554',
      gateStoneDark: '#262B36',
      gateIron: '#334155',
      gateIronHighlight: '#94A3B8',
      gateKeystoneAccent: '#3B82F6',
      gateThresholdActiveRgb: '234, 88, 12',
      gateThresholdAlertRgb: '239, 68, 68',
      torchOuter: '#C2410C',
      torchMid: '#F97316',
      torchCore: '#FEF08A',
      torchGlowRgb: '249, 115, 22',
      emberColors: ['#FB923C', '#FDE047', '#93C5FD'],
      dustLight: '#9CA3AF',
      dustDark: '#4B5563',
    },
    diorama: {
      vaultTop: '#0D1017',
      vaultBot: '#1A1F2B',
      archVoidTop: '#090B11',
      archVoidBot: '#171C28',
      wallFar: '#222733',
      wallPillar: '#373F50',
      wallPillarShade: '#232836',
      wallTrim: '#4E586E',
      stoneTop: '#38404F',
      stoneBot: '#212632',
      stoneHighlight: 'rgba(251, 146, 60, 0.24)',
      stoneSeam: 'rgba(10, 12, 20, 0.62)',
      banner: '#1D4ED8',
      bannerTrim: '#FBBF24',
      torchOuter: '#EA580C',
      torchCore: '#FED7AA',
      torchGlowRgb: '234, 88, 12',
      dustFill: '#9CA3AF',
      emberColorA: '#F97316',
      emberColorB: '#FEF08A',
      underglowRgba: 'rgba(234, 88, 12, 0.10)',
    },
  },
  {
    id: 'arcane_spire',
    index: 2,
    canonicalName: 'Arcane Spire',
    tagline: 'Submerged Rune Vaults · Ley-Line Chasm',
    depthRoman: 'III',
    baseDepthMeters: 300,
    bannerSrc: '/assets/dungeon/gate-arcane-spire.jpg',
    arenaFloorSrc: '/assets/dungeon/arena-arcane-spire.jpg',
    ui: {
      backdropBg: '#100E20',
      cardBg: '#191630',
      cardBorder: '#4F4280',
      cardShadow: '#090714',
      panelBg: '#120F24',
      panelBorder: '#352C5A',
      accentHex: '#C084FC',
      accentSoftHex: '#E9D5FF',
      torchGlowRgb: '168, 85, 247',
      emberHexA: '#A855F7',
      emberHexB: '#38BDF8',
      badgeBgClass: 'bg-purple-500/20 border-purple-400/70',
      badgeTextClass: 'text-purple-200',
      depthPillClass: 'bg-[#1F1436]/90 text-purple-200 border-purple-400/60',
      progressFillClass: 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-cyan-400',
      rimHighlightClass: 'border-purple-300/40',
    },
    arena: {
      surroundBg: '#0E0B1D',
      torchAnchors: [
        { u: 0.348, v: 0.152, scale: 1.05 },
        { u: 0.654, v: 0.152, scale: 1.05 },
        { u: 0.178, v: 0.365, scale: 1.05 },
        { u: 0.822, v: 0.365, scale: 1.05 },
        { u: 0.178, v: 0.646, scale: 1.05 },
        { u: 0.822, v: 0.646, scale: 1.05 },
        { u: 0.346, v: 0.856, scale: 1.05 },
        { u: 0.654, v: 0.856, scale: 1.05 },
        { u: 0.12, v: 0.102, scale: 0.72 },
        { u: 0.88, v: 0.102, scale: 0.72 },
        { u: 0.12, v: 0.9, scale: 0.72 },
        { u: 0.88, v: 0.9, scale: 0.72 },
      ],
      fallbackBase: '#262142',
      fallbackTileLight: 'rgba(192, 132, 252, 0.14)',
      fallbackTileDark: 'rgba(15, 11, 36, 0.42)',
      fallbackMortar: 'rgba(13, 10, 30, 0.6)',
      fallbackMedallion: 'rgba(168, 85, 247, 0.34)',
      tintRgba: 'rgba(88, 28, 135, 0.08)',
      centerGlowRgba: 'rgba(192, 132, 252, 0.10)',
      vignetteRgba: 'rgba(9, 6, 22, 0.48)',
      wallRim: '#110D24',
      innerRimRgba: 'rgba(192, 132, 252, 0.34)',
      gateStoneLight: '#51477D',
      gateStoneMid: '#39315C',
      gateStoneDark: '#231D3D',
      gateIron: '#3B3466',
      gateIronHighlight: '#A78BFA',
      gateKeystoneAccent: '#38BDF8',
      gateThresholdActiveRgb: '168, 85, 247',
      gateThresholdAlertRgb: '232, 121, 249',
      torchOuter: '#7E22CE',
      torchMid: '#C084FC',
      torchCore: '#E0F2FE',
      torchGlowRgb: '168, 85, 247',
      emberColors: ['#E879F9', '#38BDF8', '#DDD6FE'],
      dustLight: '#A78BFA',
      dustDark: '#5B4B8A',
    },
    diorama: {
      vaultTop: '#0A0817',
      vaultBot: '#181332',
      archVoidTop: '#070512',
      archVoidBot: '#1B143D',
      wallFar: '#211B3D',
      wallPillar: '#352D5E',
      wallPillarShade: '#211B3F',
      wallTrim: '#5B4D96',
      stoneTop: '#332B59',
      stoneBot: '#1D1838',
      stoneHighlight: 'rgba(192, 132, 252, 0.28)',
      stoneSeam: 'rgba(10, 6, 26, 0.65)',
      banner: '#7E22CE',
      bannerTrim: '#38BDF8',
      torchOuter: '#9333EA',
      torchCore: '#BAE6FD',
      torchGlowRgb: '168, 85, 247',
      dustFill: '#A78BFA',
      emberColorA: '#C084FC',
      emberColorB: '#38BDF8',
      underglowRgba: 'rgba(56, 189, 248, 0.14)',
    },
  },
  {
    id: 'blood_crypt',
    index: 3,
    canonicalName: 'Blood Crypt',
    tagline: 'Crimson Ossuary · Cursed Sanctum',
    depthRoman: 'IV',
    baseDepthMeters: 500,
    bannerSrc: '/assets/dungeon/gate-blood-crypt.jpg',
    arenaFloorSrc: '/assets/dungeon/arena-blood-crypt.jpg',
    ui: {
      backdropBg: '#190D12',
      cardBg: '#24141A',
      cardBorder: '#693240',
      cardShadow: '#0F070A',
      panelBg: '#1A0E13',
      panelBorder: '#47212B',
      accentHex: '#F87171',
      accentSoftHex: '#FECACA',
      torchGlowRgb: '239, 68, 68',
      emberHexA: '#EF4444',
      emberHexB: '#FB923C',
      badgeBgClass: 'bg-rose-500/20 border-rose-400/70',
      badgeTextClass: 'text-rose-200',
      depthPillClass: 'bg-[#301018]/90 text-rose-200 border-rose-500/65',
      progressFillClass: 'bg-gradient-to-r from-red-700 via-rose-500 to-orange-400',
      rimHighlightClass: 'border-rose-400/35',
    },
    arena: {
      surroundBg: '#160A0F',
      torchAnchors: [
        { u: 0.26, v: 0.115, scale: 1.1 },
        { u: 0.74, v: 0.115, scale: 1.1 },
        { u: 0.126, v: 0.312, scale: 1.05 },
        { u: 0.874, v: 0.312, scale: 1.05 },
        { u: 0.126, v: 0.7, scale: 1.05 },
        { u: 0.874, v: 0.7, scale: 1.05 },
        { u: 0.26, v: 0.905, scale: 1.05 },
        { u: 0.74, v: 0.905, scale: 1.05 },
      ],
      fallbackBase: '#331E25',
      fallbackTileLight: 'rgba(248, 113, 113, 0.12)',
      fallbackTileDark: 'rgba(24, 9, 14, 0.44)',
      fallbackMortar: 'rgba(20, 7, 12, 0.64)',
      fallbackMedallion: 'rgba(220, 38, 38, 0.30)',
      tintRgba: 'rgba(127, 29, 29, 0.08)',
      centerGlowRgba: 'rgba(252, 165, 165, 0.08)',
      vignetteRgba: 'rgba(16, 6, 10, 0.50)',
      wallRim: '#1A0B10',
      innerRimRgba: 'rgba(248, 113, 113, 0.30)',
      gateStoneLight: '#633B46',
      gateStoneMid: '#4A2932',
      gateStoneDark: '#2E171E',
      gateIron: '#3F272E',
      gateIronHighlight: '#9F6B78',
      gateKeystoneAccent: '#EF4444',
      gateThresholdActiveRgb: '239, 68, 68',
      gateThresholdAlertRgb: '251, 146, 60',
      torchOuter: '#B91C1C',
      torchMid: '#EF4444',
      torchCore: '#FDE68A',
      torchGlowRgb: '239, 68, 68',
      emberColors: ['#F87171', '#FB923C', '#FEF08A'],
      dustLight: '#B48891',
      dustDark: '#69444D',
    },
    diorama: {
      vaultTop: '#12070B',
      vaultBot: '#241017',
      archVoidTop: '#0D0508',
      archVoidBot: '#290E16',
      wallFar: '#2B161D',
      wallPillar: '#452530',
      wallPillarShade: '#2C151D',
      wallTrim: '#6E3947',
      stoneTop: '#3E222B',
      stoneBot: '#251218',
      stoneHighlight: 'rgba(248, 113, 113, 0.25)',
      stoneSeam: 'rgba(16, 6, 10, 0.66)',
      banner: '#B91C1C',
      bannerTrim: '#FBBF24',
      torchOuter: '#DC2626',
      torchCore: '#FDE047',
      torchGlowRgb: '239, 68, 68',
      dustFill: '#B48891',
      emberColorA: '#EF4444',
      emberColorB: '#FDBA74',
      underglowRgba: 'rgba(220, 38, 38, 0.16)',
    },
  },
  {
    id: 'obsidian_keep',
    index: 4,
    canonicalName: 'Obsidian Keep',
    tagline: 'Abyssal Molten Chasm · Volcanic Core',
    depthRoman: 'V',
    baseDepthMeters: 800,
    bannerSrc: '/assets/dungeon/gate-obsidian-keep.jpg',
    arenaFloorSrc: '/assets/dungeon/arena-obsidian-keep.jpg',
    ui: {
      backdropBg: '#120C16',
      cardBg: '#1C1422',
      cardBorder: '#5E3B4A',
      cardShadow: '#09060C',
      panelBg: '#140E1A',
      panelBorder: '#3F2836',
      accentHex: '#F97316',
      accentSoftHex: '#FDE047',
      torchGlowRgb: '249, 115, 22',
      emberHexA: '#F97316',
      emberHexB: '#FACC15',
      badgeBgClass: 'bg-amber-500/20 border-orange-400/75',
      badgeTextClass: 'text-amber-200',
      depthPillClass: 'bg-[#29150F]/90 text-amber-200 border-orange-500/70',
      progressFillClass: 'bg-gradient-to-r from-orange-600 via-amber-500 to-yellow-300',
      rimHighlightClass: 'border-orange-400/40',
    },
    arena: {
      surroundBg: '#100A14',
      torchAnchors: [
        { u: 0.285, v: 0.122, scale: 1.2 },
        { u: 0.715, v: 0.122, scale: 1.2 },
        { u: 0.146, v: 0.256, scale: 1.15 },
        { u: 0.854, v: 0.256, scale: 1.15 },
        { u: 0.146, v: 0.752, scale: 1.15 },
        { u: 0.854, v: 0.752, scale: 1.15 },
        { u: 0.285, v: 0.884, scale: 1.2 },
        { u: 0.715, v: 0.884, scale: 1.2 },
      ],
      fallbackBase: '#261E2E',
      fallbackTileLight: 'rgba(249, 115, 22, 0.12)',
      fallbackTileDark: 'rgba(13, 8, 18, 0.48)',
      fallbackMortar: 'rgba(234, 88, 12, 0.34)',
      fallbackMedallion: 'rgba(250, 204, 21, 0.32)',
      tintRgba: 'rgba(24, 12, 30, 0.08)',
      centerGlowRgba: 'rgba(251, 146, 60, 0.10)',
      vignetteRgba: 'rgba(10, 5, 14, 0.52)',
      wallRim: '#120B17',
      innerRimRgba: 'rgba(249, 115, 22, 0.34)',
      gateStoneLight: '#493B54',
      gateStoneMid: '#31263B',
      gateStoneDark: '#1C1524',
      gateIron: '#2C2233',
      gateIronHighlight: '#F59E0B',
      gateKeystoneAccent: '#FACC15',
      gateThresholdActiveRgb: '249, 115, 22',
      gateThresholdAlertRgb: '250, 204, 21',
      torchOuter: '#DC2626',
      torchMid: '#F97316',
      torchCore: '#FEF9C3',
      torchGlowRgb: '249, 115, 22',
      emberColors: ['#FACC15', '#F97316', '#F43F5E'],
      dustLight: '#8E7A99',
      dustDark: '#4D3D57',
    },
    diorama: {
      vaultTop: '#0B070F',
      vaultBot: '#1B1121',
      archVoidTop: '#08050B',
      archVoidBot: '#2E140E',
      wallFar: '#1F1726',
      wallPillar: '#33273D',
      wallPillarShade: '#1D1524',
      wallTrim: '#5C4052',
      stoneTop: '#2E2336',
      stoneBot: '#1A1320',
      stoneHighlight: 'rgba(249, 115, 22, 0.30)',
      stoneSeam: 'rgba(234, 88, 12, 0.36)',
      banner: '#9A3412',
      bannerTrim: '#FACC15',
      torchOuter: '#EA580C',
      torchCore: '#FEF08A',
      torchGlowRgb: '249, 115, 22',
      dustFill: '#8E7A99',
      emberColorA: '#F97316',
      emberColorB: '#FACC15',
      underglowRgba: 'rgba(249, 115, 22, 0.22)',
    },
  },
];

export const DUNGEON_ZONES_BY_ID: Record<DungeonZoneId, DungeonZoneTheme> = {
  catacombs: DUNGEON_ZONE_LIST[0],
  garrison: DUNGEON_ZONE_LIST[1],
  arcane_spire: DUNGEON_ZONE_LIST[2],
  blood_crypt: DUNGEON_ZONE_LIST[3],
  obsidian_keep: DUNGEON_ZONE_LIST[4],
};

export interface FloorDepthInfo {
  zone: DungeonZoneTheme;
  /** 1-based depth zone index (1 for F1-10, 2 for F11-20, 6 for F51-60, etc.) */
  zoneTier: number;
  /** Cycle number (1 for F1-50, 2 for F51-100, etc.) */
  cycle: number;
  /** 1..10 floor step inside the current 10-floor zone */
  stepInZone: number;
  /** First floor of this 10-level zone (1, 11, 21...) */
  zoneStartFloor: number;
  /** Boss floor of this 10-level zone (10, 20, 30...) */
  zoneEndFloor: number;
  /** Subterranean depth in meters (increases steadily as player descends) */
  depthMeters: number;
  /** Human-readable depth badge label, e.g. "DEPTH I · -50m" */
  depthBadgeLabel: string;
}

function toRomanNumeral(num: number): string {
  const table: ReadonlyArray<[number, string]> = [
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(1, Math.floor(num));
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return out;
}

export function getDungeonZoneForFloor(floor: number): DungeonZoneTheme {
  const safe = Math.max(1, Math.floor(floor));
  const idx = Math.floor((safe - 1) / 10) % DUNGEON_ZONE_LIST.length;
  return DUNGEON_ZONE_LIST[idx];
}

export function getFloorDepthInfo(floor: number): FloorDepthInfo {
  const safe = Math.max(1, Math.floor(floor));
  const zeroBased = safe - 1;
  const zoneTier = Math.floor(zeroBased / 10) + 1;
  const cycle = Math.floor(zeroBased / (DUNGEON_ZONE_LIST.length * 10)) + 1;
  const stepInZone = (zeroBased % 10) + 1;
  const zoneStartFloor = (zoneTier - 1) * 10 + 1;
  const zoneEndFloor = zoneTier * 10;
  const zone = DUNGEON_ZONE_LIST[(zoneTier - 1) % DUNGEON_ZONE_LIST.length];
  const depthMeters =
    (cycle - 1) * 1000 + zone.baseDepthMeters + (stepInZone - 1) * 10;

  return {
    zone,
    zoneTier,
    cycle,
    stepInZone,
    zoneStartFloor,
    zoneEndFloor,
    depthMeters,
    depthBadgeLabel: `DEPTH ${toRomanNumeral(zoneTier)} · -${depthMeters}m`,
  };
}

export function getDungeonZoneForWingName(wingName?: string): DungeonZoneTheme {
  if (!wingName) return DUNGEON_ZONE_LIST[0];
  const lower = wingName.toLowerCase();
  if (lower.includes('garrison')) return DUNGEON_ZONES_BY_ID.garrison;
  if (lower.includes('arcane')) return DUNGEON_ZONES_BY_ID.arcane_spire;
  if (lower.includes('blood')) return DUNGEON_ZONES_BY_ID.blood_crypt;
  if (lower.includes('obsidian')) return DUNGEON_ZONES_BY_ID.obsidian_keep;
  return DUNGEON_ZONES_BY_ID.catacombs;
}

export function resolveDungeonZone(
  floor?: number,
  wingName?: string,
): DungeonZoneTheme {
  if (floor !== undefined && Number.isFinite(floor) && floor >= 1) {
    return getDungeonZoneForFloor(floor);
  }
  return getDungeonZoneForWingName(wingName);
}
