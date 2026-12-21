import { useEffect, useRef } from 'react';
import {
  getHeroSpritePath,
  resolveDungeonZone,
  type DungeonDioramaPalette,
  type DungeonZoneId,
} from '../../data';
import type { HeroId, HeroSkinId } from '../../types/game';

export interface IdleDioramaCanvasProps {
  activeHeroIds: HeroId[];
  heroSkins?: Partial<Record<HeroId, HeroSkinId>>;
  speedFactor: number;
  wingName: string;
  floor?: number;
  clearsCount: number;
  isBossFloor: boolean;
  height?: number;
}

const INK = '#1E2436';
const DIORAMA_HEIGHT = 128;
const FLOOR_Y = 98;
const GROUND_Y = 112;
const SPRITE_SOURCE_PX = 256;
const FOOT_ANCHOR_RATIO = 248 / 256;
const HERO_SPRITE_SIZE = 68;
const MAX_PARTICLES = 96;
const MAX_PROJECTILES = 16;
const MAX_SLASHES = 12;
const MAX_FLOAT_TEXTS = 18;
const MAX_CAST_CIRCLES = 8;
const MAX_IMPACT_BURSTS = 12;
const MAX_HEAL_TETHERS = 4;
const MAX_HEAL_PILLARS = 4;

type DioramaEnemyKind =
  | 'normal_melee'
  | 'normal_ranged'
  | 'elite'
  | 'boss'
  | 'great_boss';

type SpriteKey = `hero:${HeroId}:${HeroSkinId}` | `enemy:${DioramaEnemyKind}`;

const HERO_BASE_IDS: readonly HeroId[] = [
  'valeria',
  'lyra',
  'kael',
  'sylva',
  'morgana',
];

const ENEMY_SPRITE_URLS: Record<DioramaEnemyKind, string> = {
  normal_melee: '/assets/sprites/enemy-normal_melee.png',
  normal_ranged: '/assets/sprites/enemy-normal_ranged.png',
  elite: '/assets/sprites/enemy-elite.png',
  boss: '/assets/sprites/enemy-boss.png',
  great_boss: '/assets/sprites/enemy-great_boss.png',
};

interface CachedSprite {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

const spriteCache = new Map<SpriteKey, CachedSprite>();
const spriteLoadListeners = new Set<() => void>();

function loadCachedSprite(key: SpriteKey, src: string): void {
  if (typeof Image === 'undefined' || spriteCache.has(key)) return;
  const img = new Image();
  img.decoding = 'async';
  const entry: CachedSprite = { img, loaded: false, failed: false };
  spriteCache.set(key, entry);

  img.onload = () => {
    entry.loaded = true;
    spriteLoadListeners.forEach((cb) => cb());
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = src;
  if (img.complete && img.naturalWidth > 0) {
    entry.loaded = true;
  }
}

function preloadHeroSkin(heroId: HeroId, skinId: HeroSkinId): void {
  loadCachedSprite(`hero:${heroId}:${skinId}`, getHeroSpritePath(heroId, skinId));
}

function ensureSpritesPreloaded(): void {
  if (typeof Image === 'undefined') return;
  for (const heroId of HERO_BASE_IDS) {
    preloadHeroSkin(heroId, 'classic');
  }
  (Object.keys(ENEMY_SPRITE_URLS) as DioramaEnemyKind[]).forEach((kind) => {
    loadCachedSprite(`enemy:${kind}`, ENEMY_SPRITE_URLS[kind]);
  });
}

function getLoadedSprite(key: SpriteKey): HTMLImageElement | null {
  const entry = spriteCache.get(key);
  if (entry && entry.loaded && !entry.failed && entry.img.naturalWidth > 0) {
    return entry.img;
  }
  return null;
}

function getHeroDioramaSprite(
  heroId: HeroId,
  skinId: HeroSkinId = 'classic',
): HTMLImageElement | null {
  const key: SpriteKey = `hero:${heroId}:${skinId}`;
  if (!spriteCache.has(key)) {
    preloadHeroSkin(heroId, skinId);
  }
  const primary = getLoadedSprite(key);
  if (primary) return primary;
  if (skinId !== 'classic') {
    return getLoadedSprite(`hero:${heroId}:classic`);
  }
  return null;
}

interface EnemyVisualSpec {
  size: number;
  maxHp: number;
  shadowRx: number;
  hpOffsetY: number;
  recoilPx: number;
  coins: number;
  smokeCount: number;
  isBossTier: boolean;
  isElite: boolean;
}

const ENEMY_SPECS: Record<DioramaEnemyKind, EnemyVisualSpec> = {
  normal_melee: {
    size: 68,
    maxHp: 3,
    shadowRx: 17,
    hpOffsetY: 65,
    recoilPx: 8.5,
    coins: 2,
    smokeCount: 4,
    isBossTier: false,
    isElite: false,
  },
  normal_ranged: {
    size: 68,
    maxHp: 3,
    shadowRx: 16,
    hpOffsetY: 65,
    recoilPx: 8.5,
    coins: 2,
    smokeCount: 4,
    isBossTier: false,
    isElite: false,
  },
  elite: {
    size: 78,
    maxHp: 5,
    shadowRx: 20,
    hpOffsetY: 75,
    recoilPx: 6.5,
    coins: 4,
    smokeCount: 5,
    isBossTier: false,
    isElite: true,
  },
  boss: {
    size: 88,
    maxHp: 7,
    shadowRx: 24,
    hpOffsetY: 79,
    recoilPx: 5.5,
    coins: 6,
    smokeCount: 7,
    isBossTier: true,
    isElite: false,
  },
  great_boss: {
    size: 96,
    maxHp: 9,
    shadowRx: 27,
    hpOffsetY: 88,
    recoilPx: 4.5,
    coins: 8,
    smokeCount: 8,
    isBossTier: true,
    isElite: false,
  },
};

function drawCorridorWallTorch(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  pal: DungeonDioramaPalette,
  zoneId: DungeonZoneId,
  timeSec: number,
  seed: number,
  reducedMotion: boolean,
) {
  const flicker = reducedMotion
    ? 0
    : Math.sin(timeSec * 11.4 + seed * 2.3) * 0.55 +
      Math.cos(timeSec * 17.8 + seed * 1.1) * 0.28;
  const sway = reducedMotion ? 0 : Math.sin(timeSec * 9.2 + seed * 1.7) * 1.1;

  // 1. Warm flickering radial torchlight halo cast onto the stone masonry
  const glowR = 34 + flicker * 4.5;
  const glowGrad = ctx.createRadialGradient(tx, ty - 4, 2, tx, ty - 2, glowR);
  glowGrad.addColorStop(
    0,
    `rgba(${pal.torchGlowRgb}, ${(0.38 + flicker * 0.05).toFixed(3)})`,
  );
  glowGrad.addColorStop(
    0.45,
    `rgba(${pal.torchGlowRgb}, ${(0.14 + flicker * 0.025).toFixed(3)})`,
  );
  glowGrad.addColorStop(1, `rgba(${pal.torchGlowRgb}, 0)`);
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(tx, ty - 2, glowR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Wrought-iron wall sconce / brazier bowl
  ctx.fillStyle = '#1E2434';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(tx - 2, ty + 1);
  ctx.lineTo(tx + 2, ty + 1);
  ctx.lineTo(tx + 1.2, ty + 10);
  ctx.lineTo(tx - 1.2, ty + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brazier cradle cup
  ctx.fillStyle = zoneId === 'arcane_spire' ? '#4C3D7A' : '#334155';
  ctx.beginPath();
  ctx.moveTo(tx - 5, ty - 1);
  ctx.lineTo(tx + 5, ty - 1);
  ctx.lineTo(tx + 3.2, ty + 3);
  ctx.lineTo(tx - 3.2, ty + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. Cel-shaded flickering flame tongue
  const flameH = 9.5 + flicker * 1.8;
  ctx.fillStyle = pal.torchOuter;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(tx - 3.8, ty - 1);
  ctx.quadraticCurveTo(tx - 4.4, ty - flameH * 0.55, tx + sway, ty - flameH);
  ctx.quadraticCurveTo(tx + 4.4, ty - flameH * 0.55, tx + 3.8, ty - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bright dancing inner flame core
  ctx.fillStyle = pal.torchCore;
  ctx.beginPath();
  ctx.moveTo(tx - 2, ty - 1.5);
  ctx.quadraticCurveTo(
    tx - 2.1,
    ty - flameH * 0.45,
    tx + sway * 0.5,
    ty - flameH * 0.68,
  );
  ctx.quadraticCurveTo(tx + 2.1, ty - flameH * 0.45, tx + 2, ty - 1.5);
  ctx.closePath();
  ctx.fill();
}

interface DioramaEnemy {
  id: number;
  kind: DioramaEnemyKind;
  x: number;
  laneYOffset: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  stridePhase: number;
  isMoving: boolean;
}

type DioramaProjKind = 'arrow' | 'fireball' | 'arcane_bolt' | 'light';

interface DioramaProj {
  kind: DioramaProjKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  age: number;
  seed: number;
}

type DioramaParticleKind =
  | 'spark'
  | 'smoke'
  | 'coin'
  | 'heal'
  | 'heal_plus'
  | 'dust'
  | 'ember'
  | 'rune_spark';

interface DioramaParticle {
  kind: DioramaParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  rot?: number;
}

interface DioramaFloatText {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  big?: boolean;
}

interface DioramaSlash {
  x: number;
  y: number;
  color: string;
  coreColor: string;
  life: number;
  maxLife: number;
  radius: number;
  angle: number;
  flip: number;
}

type DioramaCastCircleKind =
  | 'morgana_fire'
  | 'morgana_arcane'
  | 'lyra_light'
  | 'lyra_heal';

interface DioramaCastCircle {
  heroId: 'morgana' | 'lyra';
  kind: DioramaCastCircleKind;
  x: number;
  footY: number;
  life: number;
  maxLife: number;
  seed: number;
}

type DioramaImpactKind = 'fireball_aoe' | 'arcane_pop' | 'light_ring';

interface DioramaImpactBurst {
  kind: DioramaImpactKind;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  seed: number;
}

interface DioramaHealTether {
  fromHeroId: HeroId;
  toHeroId: HeroId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  life: number;
  maxLife: number;
}

interface DioramaHealPillar {
  targetHeroId: HeroId;
  x: number;
  footY: number;
  life: number;
  maxLife: number;
}

interface HeroCastCue {
  kind: DioramaCastCircleKind;
  life: number;
  maxLife: number;
  seed: number;
}

interface DioramaState {
  scrollPx: number;
  timeSec: number;
  nextEnemyId: number;
  spawnTimer: number;
  dustTimer: number;
  dustCursor: number;
  enemies: DioramaEnemy[];
  projectiles: DioramaProj[];
  particles: DioramaParticle[];
  floatTexts: DioramaFloatText[];
  slashes: DioramaSlash[];
  castCircles: DioramaCastCircle[];
  impactBursts: DioramaImpactBurst[];
  healTethers: DioramaHealTether[];
  healPillars: DioramaHealPillar[];
  morganaCastToggle: number;
  lyraCastToggle: number;
  lyraHealTargetToggle: number;
  morganaCastCue: HeroCastCue | null;
  lyraCastCue: HeroCastCue | null;
  heroAttackTimers: Record<HeroId, number>;
  heroSwingAnim: Record<HeroId, number>;
  chestTimer: number;
  chestX: number;
  waveIndex: number;
  bossSpawnToggle: number;
  lastBossFloor: boolean;
}

function pushCapped<T>(arr: T[], item: T, cap: number): void {
  if (arr.length >= cap) {
    arr.shift();
  }
  arr.push(item);
}

const HERO_ORDER_PRIORITY: Record<HeroId, number> = {
  lyra: 0,
  morgana: 1,
  sylva: 2,
  kael: 3,
  valeria: 4,
};

const HERO_LANE_OFFSET: Record<HeroId, number> = {
  lyra: -2,
  morgana: 2,
  sylva: -1,
  kael: 3,
  valeria: 1,
};

function createInitialDioramaState(isBossFloor: boolean): DioramaState {
  const initialKind: DioramaEnemyKind = isBossFloor ? 'boss' : 'normal_melee';
  const spec = ENEMY_SPECS[initialKind];
  return {
    scrollPx: 0,
    timeSec: 0,
    nextEnemyId: 1,
    spawnTimer: 0.5,
    dustTimer: 0.16,
    dustCursor: 0,
    enemies: [
      {
        id: 0,
        kind: initialKind,
        x: 315,
        laneYOffset: 1,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        hitFlash: 0,
        stridePhase: 0.8,
        isMoving: true,
      },
    ],
    projectiles: [],
    particles: [],
    floatTexts: [],
    slashes: [],
    castCircles: [],
    impactBursts: [],
    healTethers: [],
    healPillars: [],
    morganaCastToggle: 0,
    lyraCastToggle: 0,
    lyraHealTargetToggle: 0,
    morganaCastCue: null,
    lyraCastCue: null,
    heroAttackTimers: {
      valeria: 0.25,
      kael: 0.4,
      sylva: 0.55,
      morgana: 0.7,
      lyra: 0.9,
    },
    heroSwingAnim: {
      valeria: 0,
      kael: 0,
      sylva: 0,
      morgana: 0,
      lyra: 0,
    },
    chestTimer: 0,
    chestX: 255,
    waveIndex: 0,
    bossSpawnToggle: 1,
    lastBossFloor: isBossFloor,
  };
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.42;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  strokeWidth = 1.3,
  rot = 0,
) {
  ctx.save();
  ctx.translate(x, y);
  if (rot !== 0) ctx.rotate(rot);
  const ix = rx * 0.27;
  const iy = ry * 0.27;
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.lineTo(ix, -iy);
  ctx.lineTo(rx, 0);
  ctx.lineTo(ix, iy);
  ctx.lineTo(0, ry);
  ctx.lineTo(-ix, iy);
  ctx.lineTo(-rx, 0);
  ctx.lineTo(-ix, -iy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (strokeWidth > 0) {
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.restore();
}

function drawInkedPlus(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
) {
  const a = r * 0.36;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-a, -r);
  ctx.lineTo(a, -r);
  ctx.lineTo(a, -a);
  ctx.lineTo(r, -a);
  ctx.lineTo(r, a);
  ctx.lineTo(a, a);
  ctx.lineTo(a, r);
  ctx.lineTo(-a, r);
  ctx.lineTo(-a, a);
  ctx.lineTo(-r, a);
  ctx.lineTo(-r, -a);
  ctx.lineTo(-a, -a);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function getMorganaOrbAnchor(
  x: number,
  footY: number,
  bounce: number,
  skinId: HeroSkinId = 'classic',
) {
  const hasSprite = Boolean(getHeroDioramaSprite('morgana', skinId));
  return {
    x: x + (hasSprite ? 20 : 12),
    y: footY - bounce - (hasSprite ? 46 : 30),
  };
}

function getLyraStaffAnchor(
  x: number,
  footY: number,
  bounce: number,
  skinId: HeroSkinId = 'classic',
) {
  const hasSprite = Boolean(getHeroDioramaSprite('lyra', skinId));
  return {
    x: x + (hasSprite ? 15 : 10.5),
    y: footY - bounce - (hasSprite ? 52 : 30.5),
  };
}

function drawCastGroundCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  circle: DioramaCastCircle,
) {
  const t = Math.max(0, Math.min(1, circle.life / circle.maxLife));
  const pop = t < 0.22 ? 0.54 + (t / 0.22) * 0.46 : 1 + (t - 0.22) * 0.14;
  const alpha = t < 0.56 ? 1 : Math.max(0, 1 - (t - 0.56) / 0.44);
  const baseR = 23 * pop;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, footY + 1.5);
  ctx.scale(1, 0.33);

  if (circle.kind === 'morgana_fire' || circle.kind === 'morgana_arcane') {
    const isFire = circle.kind === 'morgana_fire';
    const wash = isFire
      ? 'rgba(249, 115, 22, 0.24)'
      : 'rgba(168, 85, 247, 0.24)';
    const outerCol = isFire ? '#F97316' : '#C026D3';
    const innerCol = isFire ? '#FDE047' : '#E879F9';
    const glyphCol = isFire ? '#EA580C' : '#F5D0FE';

    // Flat matte floor wash
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.fillStyle = wash;
    ctx.fill();

    // Crisp inked outer rune ring
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = outerCol;
    ctx.stroke();

    // Rotating arcane hexagram & rune ticks
    ctx.rotate(circle.seed + t * 1.45);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.72, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = innerCol;
    ctx.stroke();

    // Inscribed 6-point rune star (two equilateral triangles)
    ctx.strokeStyle = glyphCol;
    ctx.lineWidth = 1.5;
    for (let tri = 0; tri < 2; tri += 1) {
      const offset = tri * (Math.PI / 3);
      ctx.beginPath();
      for (let v = 0; v < 3; v += 1) {
        const a = offset + v * ((Math.PI * 2) / 3);
        const px = Math.cos(a) * baseR * 0.68;
        const py = Math.sin(a) * baseR * 0.68;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 6 cardinal rune ticks + 4 orbiting rune nodes
    ctx.strokeStyle = innerCol;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * baseR * 0.72, Math.sin(a) * baseR * 0.72);
      ctx.lineTo(Math.cos(a) * baseR * 0.96, Math.sin(a) * baseR * 0.96);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const rx = Math.cos(a) * baseR * 1.07;
      const ry = Math.sin(a) * baseR * 1.07;
      ctx.beginPath();
      ctx.arc(rx, ry, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = innerCol;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  } else {
    const isHeal = circle.kind === 'lyra_heal';
    const wash = isHeal
      ? 'rgba(52, 211, 153, 0.24)'
      : 'rgba(253, 224, 71, 0.26)';
    const ringCol = '#FDE047';
    const accentCol = isHeal ? '#34D399' : '#F59E0B';

    // Flat sunlit floor wash
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.fillStyle = wash;
    ctx.fill();

    // Inked outer golden sanctuary ring
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = ringCol;
    ctx.stroke();

    // Inner sunlit accent ring + 8 radial sun-notches
    ctx.rotate(circle.seed - t * 1.05);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.68, 0, Math.PI * 2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = accentCol;
    ctx.stroke();

    ctx.fillStyle = isHeal ? '#6EE7B7' : '#FEF08A';
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(
        Math.cos(a - 0.12) * baseR * 0.72,
        Math.sin(a - 0.12) * baseR * 0.72,
      );
      ctx.lineTo(Math.cos(a) * baseR * 0.98, Math.sin(a) * baseR * 0.98);
      ctx.lineTo(
        Math.cos(a + 0.12) * baseR * 0.72,
        Math.sin(a + 0.12) * baseR * 0.72,
      );
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawLyraBackHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  bounce: number,
  cue: HeroCastCue,
) {
  const t = Math.max(0, Math.min(1, cue.life / cue.maxLife));
  const pop = t < 0.2 ? 0.68 + (t / 0.2) * 0.32 : 1 + (t - 0.2) * 0.16;
  const alpha = t < 0.48 ? 0.94 : Math.max(0, (1 - (t - 0.48) / 0.52) * 0.94);
  const r = 16.5 * pop;
  const cx = x - 1;
  const cy = footY - bounce - 46;
  const isHeal = cue.kind === 'lyra_heal';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);

  // Soft sunlit flat cel aura disc behind head/shoulders (zero plastic glare)
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
  ctx.fillStyle = isHeal
    ? 'rgba(110, 231, 183, 0.28)'
    : 'rgba(254, 240, 138, 0.34)';
  ctx.fill();

  ctx.rotate(cue.seed + t * 0.85);

  // 8 inked cel sun-spikes around the golden halo ring
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const tipR = i % 2 === 0 ? r + 5.2 : r + 3.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a - 0.16) * (r - 0.5), Math.sin(a - 0.16) * (r - 0.5));
    ctx.lineTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
    ctx.lineTo(Math.cos(a + 0.16) * (r - 0.5), Math.sin(a + 0.16) * (r - 0.5));
    ctx.closePath();
    ctx.fillStyle = '#FDE047';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Crisp inked golden halo ring
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.lineWidth = 3.1;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#FDE047';
  ctx.stroke();

  if (isHeal) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#34D399';
    ctx.stroke();
  }

  ctx.restore();
}

function drawMorganaOrbFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cue: HeroCastCue,
) {
  const t = Math.max(0, Math.min(1, cue.life / cue.maxLife));
  const scale =
    t < 0.18
      ? 0.45 + (t / 0.18) * 0.72
      : Math.max(0, 1.17 * (1 - (t - 0.18) / 0.82));
  const alpha = Math.max(0, 1 - Math.pow(t, 1.55));
  const isFire = cue.kind === 'morgana_fire';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  // Expanding thin cel cast ring
  const ringR = 4.5 + t * 11.5;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = isFire ? '#FB923C' : '#E879F9';
  ctx.stroke();

  if (scale > 0.06) {
    if (isFire) {
      ctx.save();
      ctx.rotate(cue.seed + t * 1.8);
      drawStarburst(ctx, 0, 0, 9.2 * scale, '#F97316');
      ctx.restore();
      drawFourPointStar(
        ctx,
        0,
        0,
        6.5 * scale,
        6.5 * scale,
        '#FDE047',
        1.0,
        -t * 1.4,
      );
    } else {
      drawFourPointStar(
        ctx,
        0,
        0,
        10.2 * scale,
        10.2 * scale,
        '#D946EF',
        1.3,
        cue.seed + t * 1.6,
      );
      drawFourPointStar(
        ctx,
        0,
        0,
        6.4 * scale,
        6.4 * scale,
        '#F5D0FE',
        1.0,
        cue.seed + Math.PI / 4 - t * 1.2,
      );
    }

    // Matte bright core dot
    ctx.beginPath();
    ctx.arc(0, 0, 2.2 * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
  }

  ctx.restore();
}

function drawLyraStaffStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cue: HeroCastCue,
) {
  const t = Math.max(0, Math.min(1, cue.life / cue.maxLife));
  const scale =
    t < 0.18
      ? 0.45 + (t / 0.18) * 0.75
      : Math.max(0, 1.2 * (1 - (t - 0.18) / 0.82));
  const alpha = Math.max(0, 1 - Math.pow(t, 1.55));
  const isHeal = cue.kind === 'lyra_heal';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);

  // Expanding sunlit crest ring
  const ringR = 4.5 + t * 12.5;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.45;
  ctx.strokeStyle = isHeal ? '#34D399' : '#FDE047';
  ctx.stroke();

  if (scale > 0.06) {
    drawFourPointStar(
      ctx,
      0,
      0,
      6.0 * scale,
      6.0 * scale,
      isHeal ? '#34D399' : '#F59E0B',
      1.1,
      Math.PI / 4 + t * 1.1,
    );
    drawFourPointStar(
      ctx,
      0,
      0,
      9.6 * scale,
      11.8 * scale,
      '#FDE047',
      1.3,
      t * 0.4,
    );

    ctx.beginPath();
    ctx.arc(0, 0, 2.3 * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
  }

  ctx.restore();
}

function drawFireballProjectile(
  ctx: CanvasRenderingContext2D,
  p: DioramaProj,
) {
  const angle = Math.atan2(p.vy, p.vx);
  const flicker = p.age * 24 + p.seed;
  const w1 = Math.sin(flicker) * 2.0;
  const w2 = Math.sin(flicker * 1.35 + 2.0) * 1.8;
  const w3 = Math.cos(flicker * 1.15 + 1.0) * 2.0;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);

  // 1. Outer multi-tongue crimson-orange flame silhouette with crisp ink outline
  ctx.beginPath();
  ctx.moveTo(7.5, 0);
  ctx.quadraticCurveTo(6.8, -5.8, 0.5, -5.8);
  ctx.quadraticCurveTo(-5.5, -6.0, -13.5, -5.4 + w1);
  ctx.quadraticCurveTo(-9.0, -3.2, -7.2, -2.0);
  ctx.quadraticCurveTo(-13.5, -1.6 + w2 * 0.5, -19.5 + w2 * 0.6, w2 * 0.75);
  ctx.quadraticCurveTo(-13.2, 1.8 + w2 * 0.4, -7.2, 2.0);
  ctx.quadraticCurveTo(-9.0, 3.2, -13.0, 5.4 + w3);
  ctx.quadraticCurveTo(-5.5, 6.0, 0.5, 5.8);
  ctx.quadraticCurveTo(6.8, 5.8, 7.5, 0);
  ctx.closePath();
  ctx.fillStyle = '#DC2626';
  ctx.fill();
  ctx.lineWidth = 1.85;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // 2. Mid-layer vibrant cel orange flame tongues (flat 2-tone cel fill)
  ctx.beginPath();
  ctx.moveTo(6.0, 0);
  ctx.quadraticCurveTo(5.2, -4.2, 0.2, -4.1);
  ctx.quadraticCurveTo(-4.5, -4.0, -10.2, -2.6 + w1 * 0.5);
  ctx.quadraticCurveTo(-6.8, -0.8, -13.0 + w2 * 0.4, w2 * 0.45);
  ctx.quadraticCurveTo(-6.8, 0.9, -10.0, 2.6 + w3 * 0.5);
  ctx.quadraticCurveTo(-4.5, 4.0, 0.2, 4.1);
  ctx.quadraticCurveTo(5.2, 4.2, 6.0, 0);
  ctx.closePath();
  ctx.fillStyle = '#F97316';
  ctx.fill();

  // 3. Hot golden-yellow teardrop core + crisp cream heart
  ctx.beginPath();
  ctx.moveTo(4.6, 0);
  ctx.quadraticCurveTo(3.6, -2.6, 0.4, -2.4);
  ctx.quadraticCurveTo(-3.2, -1.5, -5.8, 0);
  ctx.quadraticCurveTo(-3.2, 1.5, 0.4, 2.4);
  ctx.quadraticCurveTo(3.6, 2.6, 4.6, 0);
  ctx.closePath();
  ctx.fillStyle = '#FDE047';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(2.2, 0, 1.65, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();

  ctx.restore();
}

function drawArcaneBoltProjectile(
  ctx: CanvasRenderingContext2D,
  p: DioramaProj,
) {
  const angle = Math.atan2(p.vy, p.vx);
  const wave = p.age * 20 + p.seed;
  const s1 = Math.sin(wave) * 2.1;
  const s2 = Math.sin(wave + 1.8) * 1.9;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);

  // 1. Tapered cel energy ribbon wake behind the comet
  ctx.beginPath();
  ctx.moveTo(-2, -3.5);
  ctx.quadraticCurveTo(-11, -4.4 + s1, -24, s2 * 0.45);
  ctx.quadraticCurveTo(-11, 4.4 + s1, -2, 3.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(147, 51, 234, 0.84)';
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Undulating bright magenta-lavender inner wake ribbon
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(-9, -2.4 + s1, -15, s2);
  ctx.quadraticCurveTo(-19, 1.5 - s1 * 0.6, -22, 0);
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#F0ABFC';
  ctx.stroke();

  // 2. Faceted crystalline diamond comet head (2-tone flat cel)
  // Upper magenta facet
  ctx.beginPath();
  ctx.moveTo(10.2, 0);
  ctx.lineTo(1.0, -5.2);
  ctx.lineTo(-7.2, 0);
  ctx.closePath();
  ctx.fillStyle = '#E879F9';
  ctx.fill();

  // Lower deep violet cel shadow facet
  ctx.beginPath();
  ctx.moveTo(10.2, 0);
  ctx.lineTo(-7.2, 0);
  ctx.lineTo(1.0, 5.2);
  ctx.closePath();
  ctx.fillStyle = '#9333EA';
  ctx.fill();

  // Bold ink crystal outline
  ctx.beginPath();
  ctx.moveTo(10.2, 0);
  ctx.lineTo(1.0, -5.2);
  ctx.lineTo(-7.2, 0);
  ctx.lineTo(1.0, 5.2);
  ctx.closePath();
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bright lavender-white inner crystal core
  ctx.beginPath();
  ctx.moveTo(6.2, 0);
  ctx.lineTo(1.2, -2.2);
  ctx.lineTo(-2.8, 0);
  ctx.lineTo(1.2, 2.2);
  ctx.closePath();
  ctx.fillStyle = '#FAE8FF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(1.8, 0, 1.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();

  // Tiny flanking inked rune diamond sparks
  drawFourPointStar(ctx, -4.5, -6.2 + s1 * 0.45, 2.3, 2.3, '#F5D0FE', 0.9);
  drawFourPointStar(ctx, -6.5, 6.0 - s2 * 0.45, 2.0, 2.0, '#E879F9', 0.9);

  ctx.restore();
}

function drawLightBoltProjectile(
  ctx: CanvasRenderingContext2D,
  p: DioramaProj,
) {
  const angle = Math.atan2(p.vy, p.vx);
  const wave = p.age * 18 + p.seed;
  const w1 = Math.sin(wave) * 1.7;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);

  // 1. Sunlit golden ribbon tail
  ctx.beginPath();
  ctx.moveTo(-2, -3.1);
  ctx.quadraticCurveTo(-11, -3.6 + w1, -24, w1 * 0.35);
  ctx.quadraticCurveTo(-11, 3.6 + w1, -2, 3.1);
  ctx.closePath();
  ctx.fillStyle = 'rgba(251, 191, 36, 0.86)';
  ctx.fill();
  ctx.lineWidth = 1.15;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bright cream-gold sunlit center thread
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(-11, w1 * 0.65, -21, 0);
  ctx.lineWidth = 1.85;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FEF9C3';
  ctx.stroke();

  // 2. Gleaming cel-shaded golden spear-star head (2-tone upper/lower facets)
  // Upper sunlit gold half
  ctx.beginPath();
  ctx.moveTo(11.2, 0);
  ctx.lineTo(2.2, -2.0);
  ctx.lineTo(-0.4, -6.6);
  ctx.lineTo(-2.4, -2.0);
  ctx.lineTo(-8.2, 0);
  ctx.closePath();
  ctx.fillStyle = '#FDE047';
  ctx.fill();

  // Lower warm amber cel shadow half
  ctx.beginPath();
  ctx.moveTo(11.2, 0);
  ctx.lineTo(-8.2, 0);
  ctx.lineTo(-2.4, 2.0);
  ctx.lineTo(-0.4, 6.6);
  ctx.lineTo(2.2, 2.0);
  ctx.closePath();
  ctx.fillStyle = '#F59E0B';
  ctx.fill();

  // Crisp ink outline around spear-star
  ctx.beginPath();
  ctx.moveTo(11.2, 0);
  ctx.lineTo(2.2, -2.0);
  ctx.lineTo(-0.4, -6.6);
  ctx.lineTo(-2.4, -2.0);
  ctx.lineTo(-8.2, 0);
  ctx.lineTo(-2.4, 2.0);
  ctx.lineTo(-0.4, 6.6);
  ctx.lineTo(2.2, 2.0);
  ctx.closePath();
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bright cream-white inner spear diamond
  ctx.beginPath();
  ctx.moveTo(6.6, 0);
  ctx.lineTo(0.2, -2.2);
  ctx.lineTo(-3.6, 0);
  ctx.lineTo(0.2, 2.2);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();

  ctx.restore();
}

function drawImpactBurst(
  ctx: CanvasRenderingContext2D,
  burst: DioramaImpactBurst,
) {
  const t = Math.max(0, Math.min(1, burst.life / burst.maxLife));
  const ease = 1 - Math.pow(1 - t, 3);

  ctx.save();
  ctx.translate(burst.x, burst.y);

  if (burst.kind === 'fireball_aoe') {
    const alpha = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    ctx.globalAlpha = alpha;

    const rOut = 7 + ease * 20;
    const rIn = Math.max(2, rOut * (0.34 + ease * 0.36));

    // Leading thin cel heat shockwave ring
    ctx.beginPath();
    ctx.arc(0, 0, rOut * 1.15, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#FEF08A';
    ctx.stroke();

    // Expanding inked jagged cel flame ring (evenodd cutout for true AoE ring)
    ctx.save();
    ctx.rotate(burst.seed + t * 0.55);
    ctx.beginPath();
    const tips = 10;
    for (let i = 0; i < tips * 2; i += 1) {
      const a = (i * Math.PI) / tips;
      const rad = i % 2 === 0 ? rOut * 1.14 : rOut * 0.82;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.moveTo(rIn, 0);
    ctx.arc(0, 0, rIn, 0, Math.PI * 2, true);
    ctx.closePath();

    ctx.fillStyle = t < 0.45 ? '#F97316' : '#EF4444';
    ctx.fill('evenodd');
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Inner bright golden flame rim band
    ctx.beginPath();
    ctx.arc(0, 0, (rOut * 0.82 + rIn) * 0.5, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.2, (rOut * 0.82 - rIn) * 0.42);
    ctx.strokeStyle = '#FDE047';
    ctx.stroke();
    ctx.restore();

    // Initial hot cream-gold flash pop
    if (t < 0.34) {
      const fScale = 1 - t / 0.34;
      drawStarburst(ctx, 0, 0, 9.5 * fScale, '#FFFDF8');
    }
  } else if (burst.kind === 'arcane_pop') {
    const alpha = Math.max(0, 1 - Math.pow(t, 1.45));
    ctx.globalAlpha = alpha;

    const ringR = 5.5 + ease * 15.5;
    // Expanding inked violet shock ring
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 1.65;
    ctx.strokeStyle = '#E879F9';
    ctx.stroke();

    // 4 rotating cardinal rune diamonds riding the shock ring
    const runeRot = burst.seed + t * 1.7;
    for (let i = 0; i < 4; i += 1) {
      const a = runeRot + (i * Math.PI) / 2;
      drawFourPointStar(
        ctx,
        Math.cos(a) * ringR,
        Math.sin(a) * ringR,
        2.8,
        2.8,
        '#F5D0FE',
        1.0,
        a,
      );
    }

    // Crisp violet-magenta rune starburst pop
    const starScale = t < 0.2 ? 0.65 + (t / 0.2) * 0.45 : 1.1 * (1 - t * 0.55);
    ctx.save();
    ctx.rotate(burst.seed - t * 1.2);
    drawStarburst(ctx, 0, 0, 10.5 * starScale, '#C026D3');
    ctx.restore();
    drawFourPointStar(
      ctx,
      0,
      0,
      6.4 * starScale,
      6.4 * starScale,
      '#FAE8FF',
      1.0,
      burst.seed + Math.PI / 4 + t,
    );
  } else {
    // Golden starburst impact ring for Light Bolt
    const alpha = Math.max(0, 1 - Math.pow(t, 1.45));
    ctx.globalAlpha = alpha;

    const ringR = 5.5 + ease * 16;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 1.75;
    ctx.strokeStyle = '#FDE047';
    ctx.stroke();

    const starScale = t < 0.2 ? 0.65 + (t / 0.2) * 0.45 : 1.1 * (1 - t * 0.55);
    drawFourPointStar(
      ctx,
      0,
      0,
      6.6 * starScale,
      6.6 * starScale,
      '#F59E0B',
      1.1,
      Math.PI / 4 + t * 0.8,
    );
    drawFourPointStar(
      ctx,
      0,
      0,
      11.2 * starScale,
      11.2 * starScale,
      '#FDE047',
      1.35,
      burst.seed * 0.25,
    );
    ctx.beginPath();
    ctx.arc(0, 0, 2.6 * starScale, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
  }

  ctx.restore();
}

function evalQuadBezier(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  s: number,
) {
  const inv = 1 - s;
  return {
    x: inv * inv * x0 + 2 * inv * s * cx + s * s * x1,
    y: inv * inv * y0 + 2 * inv * s * cy + s * s * y1,
  };
}

function drawHealTetherArc(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  life: number,
  maxLife: number,
) {
  const t = Math.max(0, Math.min(1, life / maxLife));
  const endS = Math.min(1, t / 0.28);
  const startS = t > 0.52 ? Math.min(0.96, (t - 0.52) / 0.48) : 0;
  if (endS <= startS + 0.02) return;

  const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
  const cpX = (x0 + x1) * 0.5;
  const cpY = Math.max(18, Math.min(y0, y1) - 25);

  const steps = 14;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = startS + (endS - startS) * (i / steps);
    const pt = evalQuadBezier(x0, y0, cpX, cpY, x1, y1, s);
    const shimmer = Math.sin(s * 11 - t * 14) * 1.35 * Math.sin(s * Math.PI);
    pts.push({ x: pt.x, y: pt.y + shimmer });
  }

  const tracePath = () => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft sunlit emerald-gold under-band
  tracePath();
  ctx.lineWidth = 6.4;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.34)';
  ctx.stroke();

  // Crisp ink framing line
  tracePath();
  ctx.lineWidth = 4.1;
  ctx.strokeStyle = 'rgba(30, 36, 54, 0.72)';
  ctx.stroke();

  // Vibrant golden-emerald cel tether ribbon
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#FDE047');
  grad.addColorStop(0.5, '#34D399');
  grad.addColorStop(1, '#FDE047');
  tracePath();
  ctx.lineWidth = 2.7;
  ctx.strokeStyle = grad;
  ctx.stroke();

  // Luminous cream-gold center core thread
  tracePath();
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = '#FEF9C3';
  ctx.stroke();

  // Traveling sunlit light beads racing from Lyra's staff to the ally
  for (let k = 0; k < 3; k += 1) {
    const beadS = t * 1.55 - k * 0.24;
    if (beadS >= startS && beadS <= endS) {
      const bp = evalQuadBezier(x0, y0, cpX, cpY, x1, y1, beadS);
      drawFourPointStar(
        ctx,
        bp.x,
        bp.y,
        3.6,
        3.6,
        k % 2 === 0 ? '#FDE047' : '#6EE7B7',
        1.1,
      );
    }
  }

  ctx.restore();
}

function drawHealPillarBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  life: number,
  maxLife: number,
) {
  const t = Math.max(0, Math.min(1, life / maxLife));
  const rise = Math.min(1, t / 0.22);
  const fade = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
  const pillarW = 28 * (0.86 + Math.sin(t * Math.PI) * 0.14);
  const pillarTop = Math.max(12, footY - 74 * rise);

  ctx.save();
  ctx.globalAlpha = fade;

  // 2.5D tilted golden-emerald base sanctuary circle under ally's boots
  ctx.save();
  ctx.translate(x, footY + 1.5);
  ctx.scale(1, 0.31);
  const baseR = 19.5 * (0.68 + rise * 0.32);
  ctx.beginPath();
  ctx.arc(0, 0, baseR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(110, 231, 183, 0.26)';
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = '#34D399';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, baseR * 0.72, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#FDE047';
  ctx.stroke();
  ctx.restore();

  // Rising warm golden-emerald translucent light pillar shaft
  const shaftGrad = ctx.createLinearGradient(0, footY + 1, 0, pillarTop);
  shaftGrad.addColorStop(0, 'rgba(52, 211, 153, 0.36)');
  shaftGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.28)');
  shaftGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
  ctx.fillStyle = shaftGrad;
  ctx.fillRect(x - pillarW / 2, pillarTop, pillarW, footY + 1 - pillarTop);

  // Inner matte sunlit vertical light bands (cel-shaded curtain beams)
  const innerGrad = ctx.createLinearGradient(0, footY, 0, pillarTop + 6);
  innerGrad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
  innerGrad.addColorStop(0.7, 'rgba(254, 249, 195, 0.16)');
  innerGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
  ctx.fillStyle = innerGrad;
  ctx.fillRect(x - pillarW * 0.24, pillarTop + 6, 3.2, footY - pillarTop - 6);
  ctx.fillRect(x + pillarW * 0.14, pillarTop + 10, 2.4, footY - pillarTop - 10);

  ctx.restore();
}

function drawHealPillarFront(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  life: number,
  maxLife: number,
) {
  const t = Math.max(0, Math.min(1, life / maxLife));
  const rise = Math.min(1, t / 0.22);
  const fade = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
  const pillarTop = Math.max(14, footY - 70 * rise);

  ctx.save();
  ctx.globalAlpha = fade;

  // Delicate foreground sunlit edge accents framing the pillar
  const edgeGrad = ctx.createLinearGradient(0, footY - 2, 0, pillarTop);
  edgeGrad.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
  edgeGrad.addColorStop(0.65, 'rgba(110, 231, 183, 0.32)');
  edgeGrad.addColorStop(1, 'rgba(254, 249, 195, 0)');
  ctx.strokeStyle = edgeGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 13.5, footY - 2);
  ctx.lineTo(x - 12.5, pillarTop);
  ctx.moveTo(x + 13.5, footY - 2);
  ctx.lineTo(x + 12.5, pillarTop);
  ctx.stroke();

  // Primary ascending cel-shaded golden halo ring climbing from boots to crown
  const ringT = Math.min(1, t / 0.86);
  const ringEase = 1 - Math.pow(1 - ringT, 2);
  const ringY = footY - 4 - ringEase * 58;
  const rx = 16.5 * (1 - ringEase * 0.12);
  const ry = 4.6;
  const ringAlpha = ringT < 0.72 ? 1 : Math.max(0, 1 - (ringT - 0.72) / 0.28);

  ctx.save();
  ctx.globalAlpha = fade * ringAlpha;
  ctx.beginPath();
  ctx.ellipse(x, ringY, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 2.9;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = '#FDE047';
  ctx.stroke();

  // Twin emerald-gold diamond glints on ring edges
  drawFourPointStar(ctx, x - rx, ringY, 2.7, 2.7, '#6EE7B7', 0.95);
  drawFourPointStar(ctx, x + rx, ringY, 2.7, 2.7, '#FDE047', 0.95);
  ctx.restore();

  // Secondary trailing emerald halo ring
  if (t > 0.16 && t < 0.96) {
    const r2T = Math.min(1, (t - 0.16) / 0.78);
    const r2Ease = 1 - Math.pow(1 - r2T, 2);
    const r2Y = footY - 3 - r2Ease * 50;
    const r2X = 14.5 * (1 - r2Ease * 0.1);
    const r2Alpha = r2T < 0.65 ? 0.9 : Math.max(0, (1 - (r2T - 0.65) / 0.35) * 0.9);
    ctx.save();
    ctx.globalAlpha = fade * r2Alpha;
    ctx.beginPath();
    ctx.ellipse(x, r2Y, r2X, 3.9, 0, 0, Math.PI * 2);
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = '#34D399';
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawGroundedShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  baseRx: number,
  liftPx: number,
) {
  const heightShrink = Math.max(0.74, 1 - liftPx * 0.032);
  const rx = baseRx * heightShrink;
  const ry = Math.max(2.8, baseRx * 0.24 * heightShrink);

  ctx.save();
  // Soft directional sunlight cast shadow angled back-left on the flagstones
  ctx.fillStyle = 'rgba(30, 36, 54, 0.14)';
  ctx.beginPath();
  ctx.ellipse(
    x - baseRx * 0.36,
    footY + 2.2,
    rx * 1.18,
    ry * 0.95,
    -0.08,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Tight grounded contact shadow directly under boots
  ctx.fillStyle = 'rgba(30, 36, 54, 0.30)';
  ctx.beginPath();
  ctx.ellipse(x, footY + 0.8, rx * 0.84, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrescentSlash(ctx: CanvasRenderingContext2D, slash: DioramaSlash) {
  const t = slash.life / slash.maxLife;
  const alpha = Math.max(0, 1 - t * t);
  const sweepRot = slash.angle + (t - 0.35) * 0.75 * slash.flip;
  const rOuter = slash.radius * (0.9 + t * 0.24);
  const rInner = rOuter * 0.66;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(slash.x, slash.y);
  ctx.scale(1, slash.flip);
  ctx.rotate(sweepRot);

  // Tapered cel-shaded crescent smear
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, -1.08, 1.02, false);
  ctx.arc(-rOuter * 0.34, 0, rInner, 0.96, -1.02, true);
  ctx.closePath();

  ctx.fillStyle = slash.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Crisp inner bright edge highlight (flat cel band)
  ctx.beginPath();
  ctx.arc(0, 0, rOuter * 0.9, -0.78, 0.72, false);
  ctx.arc(-rOuter * 0.22, 0, rInner * 1.05, 0.68, -0.74, true);
  ctx.closePath();
  ctx.fillStyle = slash.coreColor;
  ctx.fill();

  ctx.restore();
}

function drawSpriteHero(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  heroId: HeroId,
  x: number,
  footY: number,
  bounce: number,
  strideSin: number,
  phase: number,
  clampedSpd: number,
  swingAmt: number,
  lungeX: number,
) {
  const isMelee = heroId === 'valeria' || heroId === 'kael';
  const swingWave = swingAmt > 0 ? Math.sin(swingAmt * Math.PI) : 0;

  // Bouncy stride squash-and-stretch anchored at boots
  const strideDelta = (strideSin - 0.45) * 0.11;
  const scaleX = 1 - strideDelta + swingWave * (isMelee ? 0.09 : -0.04);
  const scaleY = 1 + strideDelta - swingWave * (isMelee ? 0.06 : -0.05);

  // Subtle forward lean proportional to speedFactor + snappy attack lean
  const speedLean = Math.min(0.11, Math.max(0.015, (clampedSpd - 0.45) * 0.022));
  const strideRock = Math.cos(phase) * 0.032;
  const attackLean = swingWave * (isMelee ? 0.14 : -0.05);
  const leanRad = speedLean + strideRock + attackLean;

  ctx.save();
  ctx.translate(x + lungeX, footY - bounce);
  ctx.rotate(leanRad);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(
    img,
    -HERO_SPRITE_SIZE / 2,
    -HERO_SPRITE_SIZE * FOOT_ANCHOR_RATIO,
    HERO_SPRITE_SIZE,
    HERO_SPRITE_SIZE,
  );
  ctx.restore();
}

function drawFallbackSideHero(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  x: number,
  y: number,
  phase: number,
  bounce: number,
  swingAmt: number,
  lungeX: number,
) {
  const legA = Math.sin(phase) * 4;
  const legB = -legA;

  ctx.save();
  ctx.translate(x + lungeX, y - bounce);

  // Fluttering cape / scarf behind body
  if (heroId === 'valeria' || heroId === 'sylva' || heroId === 'kael') {
    const flutter = Math.sin(phase * 1.3) * 2.5;
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.quadraticCurveTo(-15, -14 + flutter, -17, -6 + flutter);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fillStyle =
      heroId === 'valeria'
        ? '#2563EB'
        : heroId === 'sylva'
          ? '#16A34A'
          : '#DC2626';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Animated legs
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(-5 + legA * 0.4, -7, 4.5, 7, 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(1 + legB * 0.4, -7, 4.5, 7, 2);
  ctx.fill();
  ctx.stroke();

  // Body armor / robes
  const bodyColors: Record<
    HeroId,
    { main: string; shade: string; trim: string }
  > = {
    valeria: { main: '#CBD5E1', shade: '#64748B', trim: '#2563EB' },
    lyra: { main: '#FFFDF8', shade: '#E2D8C4', trim: '#F59E0B' },
    kael: { main: '#475569', shade: '#1E293B', trim: '#EF4444' },
    sylva: { main: '#15803D', shade: '#14532D', trim: '#FBBF24' },
    morgana: { main: '#7E22CE', shade: '#4C1D95', trim: '#F59E0B' },
  };
  const pal = bodyColors[heroId];

  ctx.beginPath();
  ctx.roundRect(-7, -20, 14, 14, 4);
  ctx.fillStyle = pal.main;
  ctx.fill();
  ctx.fillStyle = pal.shade;
  ctx.fillRect(-7, -14, 5, 7);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(-2, -19, 4, 12);
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.arc(0.5, -26, 7.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FDE6C4';
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Hair / Helm / Hood / Halo
  if (heroId === 'valeria') {
    ctx.beginPath();
    ctx.arc(0.5, -27.5, 7.4, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1, -35);
    ctx.lineTo(2, -39);
    ctx.lineTo(5, -34);
    ctx.closePath();
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.stroke();
  } else if (heroId === 'lyra') {
    ctx.beginPath();
    ctx.arc(0, -27.5, 7.4, Math.PI * 0.9, Math.PI * 2.05);
    ctx.fillStyle = '#FBBF24';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0.5, -37.5, 6.5, 2.2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = INK;
  } else if (heroId === 'kael') {
    ctx.beginPath();
    ctx.moveTo(-6, -28);
    ctx.lineTo(-4, -35);
    ctx.lineTo(1, -33);
    ctx.lineTo(5, -35.5);
    ctx.lineTo(7, -28);
    ctx.closePath();
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.stroke();
  } else if (heroId === 'sylva') {
    ctx.beginPath();
    ctx.arc(0, -27, 7.8, Math.PI * 0.8, Math.PI * 2.1);
    ctx.fillStyle = '#16A34A';
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, -27.2, 7.6, Math.PI * 0.85, Math.PI * 2.1);
    ctx.fillStyle = '#581C87';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-4, -30.5, 9, 2.2);
  }

  // Expressive cel eyes (looking right)
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(3.8, -25.5, 1.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(4.2, -26, 0.55, 0, Math.PI * 2);
  ctx.fill();

  // Signature weapons (fallback while PNG loads)
  ctx.save();
  if (heroId === 'valeria') {
    const angle = swingAmt > 0 ? -0.9 + swingAmt * 2.2 : -0.35;
    ctx.save();
    ctx.translate(6, -15);
    ctx.rotate(angle);
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(13, -3);
    ctx.lineTo(16, 0);
    ctx.lineTo(13, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (heroId === 'kael') {
    const slash = swingAmt > 0 ? Math.sin(swingAmt * Math.PI) * 1.1 : 0;
    ctx.translate(7, -14);
    ctx.rotate(-0.4 + slash);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.quadraticCurveTo(8, -5, 13, 0);
    ctx.quadraticCurveTo(7, 1, 0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (heroId === 'sylva') {
    ctx.translate(8, -15);
    ctx.beginPath();
    ctx.arc(-2, 0, 10, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#B45309';
    ctx.stroke();
  } else if (heroId === 'morgana') {
    ctx.translate(8, -16);
    ctx.beginPath();
    ctx.moveTo(-1, 10);
    ctx.lineTo(3, -12);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#78350F';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(3.5, -14, 4.4 + swingAmt * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F97316';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else {
    ctx.translate(8, -16);
    ctx.beginPath();
    ctx.moveTo(-1, 10);
    ctx.lineTo(2, -12);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#D97706';
    ctx.stroke();
    drawStarburst(ctx, 2.5, -14.5, 5.2 + swingAmt * 1.5, '#FDE047');
  }
  ctx.restore();

  ctx.restore();
}

function drawEnemyHpBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  barY: number,
  enemy: DioramaEnemy,
  spec: EnemyVisualSpec,
) {
  const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
  const barW = spec.isBossTier ? 34 : spec.isElite ? 28 : 22;
  const barH = spec.isBossTier ? 5.5 : 4.5;
  const clampedY = Math.max(8, barY);

  ctx.save();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(x - barW / 2, clampedY, barW, barH, 2);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.fillRect(x - barW / 2 + 1.2, clampedY + 1.2, barW - 2.4, barH - 2.4);

  ctx.fillStyle = spec.isBossTier
    ? '#F59E0B'
    : spec.isElite
      ? '#A855F7'
      : '#EF4444';
  ctx.fillRect(
    x - barW / 2 + 1.2,
    clampedY + 1.2,
    (barW - 2.4) * hpRatio,
    barH - 2.4,
  );
  ctx.restore();
}

function drawSpriteEnemy(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  enemy: DioramaEnemy,
  spec: EnemyVisualSpec,
  footY: number,
  bounce: number,
  strideSin: number,
  recoilX: number,
  flashRatio: number,
  timeSec: number,
  flashCanvas: HTMLCanvasElement | null,
  flashCtx: CanvasRenderingContext2D | null,
) {
  const size = spec.size;
  const drawX = enemy.x + recoilX;

  // Breathing idle squash/stretch when engaged, stride squash/stretch while advancing
  const strideDelta = enemy.isMoving
    ? (strideSin - 0.45) * 0.09
    : Math.sin(timeSec * 4.2 + enemy.stridePhase) * 0.025;
  const hitSquash = flashRatio * 0.075;
  const scaleX = 1 - strideDelta - hitSquash;
  const scaleY = 1 + strideDelta + hitSquash * 0.85;

  // In horizontally flipped space: +tilt leans forward (left toward heroes), -tilt recoils back (right)
  const marchLean = enemy.isMoving ? 0.045 : 0.015;
  const recoilTilt = -flashRatio * (spec.isBossTier ? 0.08 : 0.14);
  const tiltRad = marchLean + recoilTilt;

  let drawSource: CanvasImageSource = img;
  if (flashRatio > 0.02 && flashCanvas && flashCtx) {
    const flashAlpha = Math.min(0.92, flashRatio * 0.95);
    flashCtx.globalCompositeOperation = 'source-over';
    flashCtx.clearRect(0, 0, SPRITE_SOURCE_PX, SPRITE_SOURCE_PX);
    flashCtx.drawImage(img, 0, 0, SPRITE_SOURCE_PX, SPRITE_SOURCE_PX);
    flashCtx.globalCompositeOperation = 'source-atop';
    flashCtx.fillStyle = `rgba(255, 253, 248, ${flashAlpha.toFixed(3)})`;
    flashCtx.fillRect(0, 0, SPRITE_SOURCE_PX, SPRITE_SOURCE_PX);
    flashCtx.globalCompositeOperation = 'source-over';
    drawSource = flashCanvas;
  }

  ctx.save();
  ctx.translate(drawX, footY - bounce);
  ctx.scale(-1, 1);
  ctx.rotate(tiltRad);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(
    drawSource,
    -size / 2,
    -size * FOOT_ANCHOR_RATIO,
    size,
    size,
  );
  ctx.restore();

  drawEnemyHpBar(
    ctx,
    drawX,
    footY - spec.hpOffsetY - bounce * 0.45,
    enemy,
    spec,
  );
}

function drawFallbackSideEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: DioramaEnemy,
  spec: EnemyVisualSpec,
  footY: number,
  bounce: number,
  recoilX: number,
  timeSec: number,
) {
  const isBoss = spec.isBossTier;
  const isRanged = enemy.kind === 'normal_ranged';
  const scale = isBoss ? 1.38 : spec.isElite ? 1.18 : 1.0;
  const flash = enemy.hitFlash > 0;
  const drawX = enemy.x + recoilX;

  ctx.save();
  ctx.translate(drawX, footY - bounce);
  ctx.scale(scale, scale);

  if (isBoss) {
    const wave = Math.sin(timeSec * 7) * 2.5;
    ctx.beginPath();
    ctx.moveTo(4, -20);
    ctx.quadraticCurveTo(17, -14 + wave, 19, -4 + wave);
    ctx.lineTo(6, -5);
    ctx.closePath();
    ctx.fillStyle = flash ? '#FFFFFF' : '#B91C1C';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.roundRect(-7, -20, 14, 15, 4);
  ctx.fillStyle = flash
    ? '#FFFFFF'
    : isBoss
      ? '#334155'
      : isRanged
        ? '#581C87'
        : spec.isElite
          ? '#9A3412'
          : '#64748B';
  ctx.fill();
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-0.5, -26, 7, 0, Math.PI * 2);
  ctx.fillStyle = flash
    ? '#FFFFFF'
    : isBoss
      ? '#1E293B'
      : isRanged
        ? '#3B0764'
        : '#475569';
  ctx.fill();
  ctx.stroke();

  if (isBoss) {
    ctx.beginPath();
    ctx.moveTo(-6, -31);
    ctx.lineTo(-7, -38);
    ctx.lineTo(-2, -34);
    ctx.lineTo(0, -39);
    ctx.lineTo(3, -34);
    ctx.lineTo(7, -37);
    ctx.lineTo(6, -31);
    ctx.closePath();
    ctx.fillStyle = '#FBBF24';
    ctx.fill();
    ctx.stroke();
  } else if (!isRanged) {
    ctx.beginPath();
    ctx.moveTo(-5, -30);
    ctx.lineTo(-10, -36);
    ctx.lineTo(-2, -32);
    ctx.closePath();
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -30);
    ctx.lineTo(9, -36);
    ctx.lineTo(1, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = isBoss ? '#FBBF24' : '#EF4444';
  ctx.beginPath();
  ctx.arc(-4, -25.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  if (isRanged) {
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(-12, -25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-12.5, -27, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#C084FC';
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-7, -14);
    ctx.lineTo(-17, -20);
    ctx.lineTo(-15, -12);
    ctx.closePath();
    ctx.fillStyle = isBoss ? '#F87171' : '#CBD5E1';
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  drawEnemyHpBar(
    ctx,
    drawX,
    footY - 44 * scale - bounce,
    enemy,
    spec,
  );
}

function drawTreasureChest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timer: number,
) {
  const progress = 1 - timer / 1.4;
  const pop =
    progress < 0.2
      ? 0.5 + (progress / 0.2) * 0.65
      : 1 + Math.sin(progress * 8) * 0.04;
  const alpha = timer < 0.35 ? timer / 0.35 : 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  ctx.scale(pop, pop);

  // Warm golden aura behind chest
  const grad = ctx.createRadialGradient(0, -12, 2, 0, -12, 30);
  grad.addColorStop(0, 'rgba(253, 224, 71, 0.88)');
  grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, -12, 30, 0, Math.PI * 2);
  ctx.fill();

  // Contact shadow
  ctx.fillStyle = 'rgba(30, 36, 54, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Chest base
  ctx.fillStyle = '#B45309';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-13, -15, 26, 15, 3);
  ctx.fill();
  ctx.stroke();

  // Open lid tilted up
  ctx.save();
  ctx.translate(-13, -15);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.roundRect(0, -8, 26, 8, [5, 5, 1, 1]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Gleaming gold trim & lock clasp
  ctx.fillStyle = '#FDE047';
  ctx.fillRect(-12, -15, 24, 3.8);
  ctx.beginPath();
  ctx.roundRect(-3.2, -14, 6.4, 6.4, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function chooseNextEnemyKind(
  sim: DioramaState,
  bossFloor: boolean,
): DioramaEnemyKind {
  sim.waveIndex += 1;
  if (bossFloor) {
    const hasBossOnField = sim.enemies.some(
      (e) => e.kind === 'boss' || e.kind === 'great_boss',
    );
    if (!hasBossOnField && sim.waveIndex % 2 === 1) {
      sim.bossSpawnToggle += 1;
      return sim.bossSpawnToggle % 2 === 0 ? 'great_boss' : 'boss';
    }
    return sim.waveIndex % 3 === 0
      ? 'elite'
      : sim.waveIndex % 2 === 0
        ? 'normal_ranged'
        : 'normal_melee';
  }

  if (sim.waveIndex % 4 === 0) return 'elite';
  return sim.waveIndex % 2 === 0 ? 'normal_ranged' : 'normal_melee';
}

export function IdleDioramaCanvas({
  activeHeroIds,
  heroSkins,
  speedFactor,
  wingName,
  floor,
  clearsCount,
  isBossFloor,
  height = DIORAMA_HEIGHT,
}: IdleDioramaCanvasProps) {
  const displayHeight = Math.max(64, Math.round(height));
  const displayHeightRef = useRef<number>(displayHeight);
  displayHeightRef.current = displayHeight;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<DioramaState>(createInitialDioramaState(isBossFloor));
  const prevClearsRef = useRef<number>(clearsCount);
  const redrawRef = useRef<(() => void) | null>(null);

  const heroSkinsRef = useRef<Partial<Record<HeroId, HeroSkinId>> | undefined>(
    heroSkins,
  );
  heroSkinsRef.current = heroSkins;

  const propsRef = useRef({
    activeHeroIds,
    speedFactor,
    wingName,
    floor,
    isBossFloor,
  });
  propsRef.current = { activeHeroIds, speedFactor, wingName, floor, isBossFloor };

  useEffect(() => {
    for (const heroId of activeHeroIds) {
      preloadHeroSkin(heroId, heroSkins?.[heroId] ?? 'classic');
    }
    redrawRef.current?.();
  }, [activeHeroIds, heroSkins]);

  // Redraw immediately on prop updates when reduced-motion freezes the rAF loop
  useEffect(() => {
    redrawRef.current?.();
  }, [activeHeroIds, heroSkins, speedFactor, wingName, floor, isBossFloor]);

  // Trigger celebratory Treasure Chest & Coin Fountain whenever clearsCount increments!
  useEffect(() => {
    if (clearsCount > prevClearsRef.current) {
      const sim = simRef.current;
      const scale = displayHeightRef.current / DIORAMA_HEIGHT;
      const width = (containerRef.current?.clientWidth ?? 360) / scale;
      const chestX = Math.max(190, Math.min(width - 62, width * 0.68));
      sim.chestTimer = 1.4;
      sim.chestX = chestX;

      for (let i = 0; i < 16; i += 1) {
        if (sim.particles.length >= MAX_PARTICLES) break;
        const angle = -Math.PI * 0.86 + Math.random() * Math.PI * 0.72;
        const speed = 80 + Math.random() * 100;
        sim.particles.push({
          kind: i % 3 === 0 ? 'spark' : 'coin',
          x: chestX,
          y: GROUND_Y - 16,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 34,
          size: i % 3 === 0 ? 5.5 : 4.2,
          life: 0,
          maxLife: 0.78 + Math.random() * 0.45,
          color: i % 2 === 0 ? '#FDE047' : '#F59E0B',
        });
      }
      pushCapped(
        sim.floatTexts,
        {
          text: 'CLEAR! +LOOT',
          x: chestX,
          y: GROUND_Y - 40,
          vy: -24,
          life: 0,
          maxLife: 1.2,
          color: '#FDE047',
          big: true,
        },
        MAX_FLOAT_TEXTS,
      );
      redrawRef.current?.();
    }
    prevClearsRef.current = clearsCount;
  }, [clearsCount]);

  useEffect(() => {
    ensureSpritesPreloaded();

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Small reusable offscreen scratch canvas for silhouette white hit-flash (source-atop)
    const flashCanvas = document.createElement('canvas');
    flashCanvas.width = SPRITE_SOURCE_PX;
    flashCanvas.height = SPRITE_SOURCE_PX;
    const flashCtx = flashCanvas.getContext('2d');

    let cssWidth = Math.max(280, container.clientWidth || 360);
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const renderFrame = (nowTs: number, forceStatic = false) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const dt = reducedMotion || forceStatic ? 0 : rawDt;

      const {
        activeHeroIds: heroes,
        speedFactor: spd,
        wingName: wing,
        floor: idleFloorNum,
        isBossFloor: bossFloor,
      } = propsRef.current;
      const sim = simRef.current;
      const zone = resolveDungeonZone(idleFloorNum, wing);
      const pal = zone.diorama;
      const clampedSpd = Math.max(0.45, Math.min(5.5, spd));
      const visualRate = Math.pow(clampedSpd, 0.72);

      // Sort 4 active heroes left-to-right (Backline -> Vanguard)
      const orderedHeroes = [...heroes]
        .slice(0, 4)
        .sort((a, b) => HERO_ORDER_PRIORITY[a] - HERO_ORDER_PRIORITY[b]);
      const heroStartX = Math.max(28, cssWidth * 0.1);
      const heroGap = Math.min(46, Math.max(32, (cssWidth * 0.39) / 3));
      const heroPositions = orderedHeroes.map((id, idx) => ({
        id,
        x: heroStartX + idx * heroGap,
        footY: GROUND_Y + HERO_LANE_OFFSET[id],
      }));
      const frontLineX =
        heroPositions.length > 0
          ? heroPositions[heroPositions.length - 1].x
          : 152;

      // In reduced-motion mode, keep the initial enemy framed cleanly inside the corridor
      if (reducedMotion && sim.enemies.length > 0 && sim.enemies[0].x > cssWidth - 58) {
        sim.enemies[0].x = Math.min(cssWidth - 58, frontLineX + 64);
        sim.enemies[0].isMoving = false;
      }

      // Immediately usher in a Boss when switching onto a Boss floor
      if (bossFloor && !sim.lastBossFloor) {
        const hasBoss = sim.enemies.some(
          (e) => e.kind === 'boss' || e.kind === 'great_boss',
        );
        if (!hasBoss && sim.enemies.length < 3) {
          const bossKind: DioramaEnemyKind =
            sim.bossSpawnToggle % 2 === 0 ? 'great_boss' : 'boss';
          sim.bossSpawnToggle += 1;
          const spec = ENEMY_SPECS[bossKind];
          sim.enemies.push({
            id: sim.nextEnemyId++,
            kind: bossKind,
            x: cssWidth + 32,
            laneYOffset: 1,
            hp: spec.maxHp,
            maxHp: spec.maxHp,
            hitFlash: 0,
            stridePhase: Math.random() * 6,
            isMoving: true,
          });
          sim.spawnTimer = 1.25;
        }
      }
      sim.lastBossFloor = bossFloor;

      // Update simulation
      if (dt > 0) {
        sim.timeSec += dt;
        sim.scrollPx += dt * 56 * visualRate;
        const vfxDt = dt * Math.min(1.5, Math.max(1, visualRate * 0.65));
        if (sim.chestTimer > 0) {
          sim.chestTimer = Math.max(0, sim.chestTimer - dt);
        }
        if (sim.morganaCastCue) {
          sim.morganaCastCue.life += vfxDt;
          if (sim.morganaCastCue.life >= sim.morganaCastCue.maxLife) {
            sim.morganaCastCue = null;
          }
        }
        if (sim.lyraCastCue) {
          sim.lyraCastCue.life += vfxDt;
          if (sim.lyraCastCue.life >= sim.lyraCastCue.maxLife) {
            sim.lyraCastCue = null;
          }
        }

        // Kick up tiny flat cel dust puffs behind heroes' boots at higher speeds
        if (clampedSpd >= 1.25 && heroPositions.length > 0) {
          sim.dustTimer -= dt * visualRate;
          if (sim.dustTimer <= 0) {
            const puffsToEmit = clampedSpd >= 2.8 ? 2 : 1;
            for (let d = 0; d < puffsToEmit; d += 1) {
              if (sim.particles.length >= MAX_PARTICLES) break;
              const runner =
                heroPositions[sim.dustCursor % heroPositions.length];
              sim.dustCursor += 1;
              sim.particles.push({
                kind: 'dust',
                x: runner.x - 11 - Math.random() * 5,
                y: runner.footY - 1.5 - Math.random() * 2,
                vx: -(34 + Math.random() * 26) * Math.min(2.2, visualRate),
                vy: -(8 + Math.random() * 14),
                size: 2.8 + Math.random() * 2.2,
                life: 0,
                maxLife: 0.3 + Math.random() * 0.16,
                color: pal.dustFill,
              });
            }
            sim.dustTimer = Math.max(0.08, 0.32 - (clampedSpd - 1.25) * 0.06);
          }
        }

        // Spawn incoming cel-shaded enemies from right
        sim.spawnTimer -= dt * visualRate;
        if (sim.spawnTimer <= 0 && sim.enemies.length < 3) {
          const kind = chooseNextEnemyKind(sim, bossFloor);
          const spec = ENEMY_SPECS[kind];
          sim.enemies.push({
            id: sim.nextEnemyId++,
            kind,
            x: cssWidth + 34,
            laneYOffset: spec.isBossTier ? 1 : ((sim.waveIndex % 3) - 1) * 2,
            hp: spec.maxHp,
            maxHp: spec.maxHp,
            hitFlash: 0,
            stridePhase: Math.random() * 6,
            isMoving: true,
          });
          sim.spawnTimer = (spec.isBossTier ? 1.55 : 1.15) + Math.random() * 0.5;
        }

        // Advance enemies toward staggered frontline engagement slots
        const leadStopX = Math.min(cssWidth - 44, frontLineX + 54);
        for (let idx = 0; idx < sim.enemies.length; idx += 1) {
          const enemy = sim.enemies[idx];
          if (enemy.hitFlash > 0) {
            enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
          }
          const slotStopX = Math.min(cssWidth - 28, leadStopX + idx * 36);
          if (enemy.x > slotStopX + 0.5) {
            enemy.x = Math.max(slotStopX, enemy.x - dt * 62 * visualRate);
            enemy.isMoving = true;
          } else {
            enemy.isMoving = false;
          }
        }

        // Hero attacks
        const targetEnemy = sim.enemies[0];
        for (const { id, x, footY } of heroPositions) {
          if (sim.heroSwingAnim[id] > 0) {
            sim.heroSwingAnim[id] = Math.max(
              0,
              sim.heroSwingAnim[id] - dt * 4.2,
            );
          }
          sim.heroAttackTimers[id] -= dt * visualRate;
          if (sim.heroAttackTimers[id] <= 0 && targetEnemy) {
            const baseCd =
              id === 'kael' || id === 'sylva'
                ? 0.72
                : id === 'valeria'
                  ? 0.88
                  : 1.05;
            sim.heroAttackTimers[id] = baseCd;
            sim.heroSwingAnim[id] = 1;

            const targetFootY = GROUND_Y + targetEnemy.laneYOffset;

            if (id === 'valeria' || id === 'kael') {
              if (targetEnemy.x <= frontLineX + 94) {
                targetEnemy.hp -= 1;
                targetEnemy.hitFlash = 0.14;

                // Snappy crescent weapon slash smear
                pushCapped(
                  sim.slashes,
                  {
                    x: targetEnemy.x - 10,
                    y: targetFootY - 30,
                    color: id === 'valeria' ? '#FBBF24' : '#F87171',
                    coreColor: '#FFFDF8',
                    life: 0,
                    maxLife: 0.22,
                    radius: id === 'valeria' ? 22 : 17,
                    angle: id === 'valeria' ? -0.2 : -0.5,
                    flip: 1,
                  },
                  MAX_SLASHES,
                );
                if (id === 'kael') {
                  // Twin-dagger follow-up counter-crescent
                  pushCapped(
                    sim.slashes,
                    {
                      x: targetEnemy.x - 6,
                      y: targetFootY - 26,
                      color: '#FDE047',
                      coreColor: '#FFFDF8',
                      life: 0,
                      maxLife: 0.18,
                      radius: 14,
                      angle: 0.45,
                      flip: -1,
                    },
                    MAX_SLASHES,
                  );
                }

                if (sim.particles.length < MAX_PARTICLES) {
                  sim.particles.push({
                    kind: 'spark',
                    x: targetEnemy.x - 8,
                    y: targetFootY - 32,
                    vx: 24,
                    vy: -38,
                    size: 6.2,
                    life: 0,
                    maxLife: 0.24,
                    color: '#FEF08A',
                  });
                }
                pushCapped(
                  sim.floatTexts,
                  {
                    text:
                      id === 'kael'
                        ? 'CRIT!'
                        : `${Math.round(80 * clampedSpd)}`,
                    x: targetEnemy.x + (Math.random() * 12 - 6),
                    y: targetFootY - 54,
                    vy: -30,
                    life: 0,
                    maxLife: 0.65,
                    color: id === 'kael' ? '#FDE047' : '#FFFDF8',
                  },
                  MAX_FLOAT_TEXTS,
                );
              }
            } else if (id === 'sylva') {
              // Ranger arrow
              pushCapped(
                sim.projectiles,
                {
                  kind: 'arrow',
                  x: x + 18,
                  y: footY - 36,
                  vx: 290 * Math.min(2.2, visualRate),
                  vy: 0,
                  color: '#4ADE80',
                  age: 0,
                  seed: sim.timeSec * 3.1,
                },
                MAX_PROJECTILES,
              );
            } else if (id === 'morgana') {
              // Alternate cleanly between Fireball and Arcane Bolt
              const castKind: 'fireball' | 'arcane_bolt' =
                sim.morganaCastToggle % 2 === 0 ? 'fireball' : 'arcane_bolt';
              sim.morganaCastToggle += 1;

              const cueKind: DioramaCastCircleKind =
                castKind === 'fireball' ? 'morgana_fire' : 'morgana_arcane';
              const orb = getMorganaOrbAnchor(
                x,
                footY,
                0,
                heroSkinsRef.current?.morgana ?? 'classic',
              );

              // 2.5D tilted cel-shaded arcane rune circle under boots
              pushCapped(
                sim.castCircles,
                {
                  heroId: 'morgana',
                  kind: cueKind,
                  x,
                  footY,
                  life: 0,
                  maxLife: 0.48,
                  seed: sim.timeSec * 1.9 + sim.morganaCastToggle,
                },
                MAX_CAST_CIRCLES,
              );

              // Hand/staff orb flare
              sim.morganaCastCue = {
                kind: cueKind,
                life: 0,
                maxLife: 0.38,
                seed: sim.timeSec * 2.3 + sim.morganaCastToggle,
              };

              // Rising cast sparks / embers off rune circle & orb
              for (let s = 0; s < 3; s += 1) {
                if (sim.particles.length >= MAX_PARTICLES) break;
                const isFire = castKind === 'fireball';
                sim.particles.push({
                  kind: isFire ? 'ember' : 'rune_spark',
                  x: s === 0 ? orb.x : x + (Math.random() * 28 - 14),
                  y: s === 0 ? orb.y : footY - 2 - Math.random() * 8,
                  vx: (Math.random() - 0.5) * 26,
                  vy: -24 - Math.random() * 22,
                  size: isFire ? 2.6 + Math.random() * 1.2 : 3.2 + Math.random() * 1.2,
                  life: 0,
                  maxLife: 0.34 + Math.random() * 0.16,
                  color: isFire
                    ? s % 2 === 0
                      ? '#FDE047'
                      : '#F97316'
                    : s % 2 === 0
                      ? '#F5D0FE'
                      : '#E879F9',
                  rot: Math.random() * Math.PI,
                });
              }

              const speedX =
                (castKind === 'arcane_bolt' ? 255 : 225) *
                Math.min(2.2, visualRate);
              const distX = Math.max(70, targetEnemy.x - orb.x);
              const rawVy = ((targetFootY - 35 - orb.y) / distX) * speedX;
              const vy = Math.max(-30, Math.min(42, rawVy));

              pushCapped(
                sim.projectiles,
                {
                  kind: castKind,
                  x: orb.x,
                  y: orb.y,
                  vx: speedX,
                  vy,
                  color: castKind === 'fireball' ? '#F97316' : '#C026D3',
                  age: 0,
                  seed: sim.timeSec * 3.7 + sim.morganaCastToggle,
                },
                MAX_PROJECTILES,
              );
            } else {
              // Lyra (Healer): alternate Light Bolt & Radiant Heal when an ally is present
              const frontAllies = heroPositions.filter(
                (h) => h.id === 'valeria' || h.id === 'kael',
              );
              const healCandidates =
                frontAllies.length > 0
                  ? frontAllies
                  : heroPositions.filter((h) => h.id !== 'lyra');
              const shouldHeal =
                healCandidates.length > 0 && sim.lyraCastToggle % 2 === 1;
              sim.lyraCastToggle += 1;

              const cueKind: DioramaCastCircleKind = shouldHeal
                ? 'lyra_heal'
                : 'lyra_light';
              const staff = getLyraStaffAnchor(
                x,
                footY,
                0,
                heroSkinsRef.current?.lyra ?? 'classic',
              );

              // Luminous sunlit golden halo ring under boots + behind Lyra + staff-crest starburst
              pushCapped(
                sim.castCircles,
                {
                  heroId: 'lyra',
                  kind: cueKind,
                  x,
                  footY,
                  life: 0,
                  maxLife: 0.5,
                  seed: sim.timeSec * 1.6 + sim.lyraCastToggle,
                },
                MAX_CAST_CIRCLES,
              );
              sim.lyraCastCue = {
                kind: cueKind,
                life: 0,
                maxLife: 0.44,
                seed: sim.timeSec * 1.4 + sim.lyraCastToggle,
              };

              if (shouldHeal) {
                const ally =
                  healCandidates[
                    healCandidates.length -
                      1 -
                      (sim.lyraHealTargetToggle % healCandidates.length)
                  ];
                sim.lyraHealTargetToggle += 1;

                // Graceful curved golden-emerald sunlit tether arc from Lyra's staff to ally
                pushCapped(
                  sim.healTethers,
                  {
                    fromHeroId: 'lyra',
                    toHeroId: ally.id,
                    fromX: staff.x,
                    fromY: staff.y,
                    toX: ally.x,
                    toY: ally.footY - 32,
                    life: 0,
                    maxLife: 0.56,
                  },
                  MAX_HEAL_TETHERS,
                );

                // Rising vertical warm golden-emerald healing light pillar on front-line ally
                pushCapped(
                  sim.healPillars,
                  {
                    targetHeroId: ally.id,
                    x: ally.x,
                    footY: ally.footY,
                    life: 0,
                    maxLife: 0.78,
                  },
                  MAX_HEAL_PILLARS,
                );

                // Buoyant inked `+` healing sparkles around healed ally
                for (let m = 0; m < 6; m += 1) {
                  if (sim.particles.length >= MAX_PARTICLES) break;
                  sim.particles.push({
                    kind: 'heal_plus',
                    x: ally.x + (Math.random() * 26 - 13),
                    y: ally.footY - 8 - Math.random() * 26,
                    vx: (Math.random() - 0.5) * 14,
                    vy: -28 - Math.random() * 20,
                    size: 3.4 + Math.random() * 1.6,
                    life: 0,
                    maxLife: 0.58 + Math.random() * 0.24,
                    color: m % 2 === 0 ? '#34D399' : '#FDE047',
                    rot: Math.random() * Math.PI * 2,
                  });
                }

                pushCapped(
                  sim.floatTexts,
                  {
                    text: `+${Math.round(68 * clampedSpd)}`,
                    x: ally.x + (Math.random() * 8 - 4),
                    y: ally.footY - 56,
                    vy: -26,
                    life: 0,
                    maxLife: 0.68,
                    color: '#6EE7B7',
                  },
                  MAX_FLOAT_TEXTS,
                );
              } else {
                // Gleaming cel-shaded golden spear-star Light Bolt
                const speedX = 255 * Math.min(2.2, visualRate);
                const distX = Math.max(70, targetEnemy.x - staff.x);
                const rawVy = ((targetFootY - 36 - staff.y) / distX) * speedX;
                const vy = Math.max(-28, Math.min(48, rawVy));

                pushCapped(
                  sim.projectiles,
                  {
                    kind: 'light',
                    x: staff.x,
                    y: staff.y,
                    vx: speedX,
                    vy,
                    color: '#FDE047',
                    age: 0,
                    seed: sim.timeSec * 3.3 + sim.lyraCastToggle,
                  },
                  MAX_PROJECTILES,
                );

                for (let m = 0; m < 2; m += 1) {
                  if (sim.particles.length >= MAX_PARTICLES) break;
                  sim.particles.push({
                    kind: 'spark',
                    x: staff.x + (Math.random() * 8 - 4),
                    y: staff.y + (Math.random() * 8 - 4),
                    vx: (Math.random() - 0.5) * 26,
                    vy: -18 - Math.random() * 16,
                    size: 3.4 + Math.random() * 1.4,
                    life: 0,
                    maxLife: 0.26 + Math.random() * 0.12,
                    color: m === 0 ? '#FEF08A' : '#FFFDF8',
                  });
                }
              }
            }
          }
        }

        // Update projectiles & hits
        for (let i = sim.projectiles.length - 1; i >= 0; i -= 1) {
          const p = sim.projectiles[i];
          p.age += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          // Spell projectile trail particles
          if (sim.particles.length < MAX_PARTICLES) {
            if (
              p.kind === 'fireball' &&
              Math.random() < Math.min(0.62, dt * 28)
            ) {
              const r = Math.random();
              sim.particles.push({
                kind: 'ember',
                x: p.x - 10 + (Math.random() * 4 - 2),
                y: p.y + (Math.random() * 6 - 3),
                vx: -28 - Math.random() * 24,
                vy: -14 - Math.random() * 16,
                size: 2.3 + Math.random() * 1.4,
                life: 0,
                maxLife: 0.24 + Math.random() * 0.14,
                color: r < 0.34 ? '#EF4444' : r < 0.7 ? '#F97316' : '#FDE047',
                rot: Math.random() * Math.PI * 2,
              });
            } else if (
              p.kind === 'arcane_bolt' &&
              Math.random() < Math.min(0.58, dt * 25)
            ) {
              sim.particles.push({
                kind: 'rune_spark',
                x: p.x - 10 + (Math.random() * 4 - 2),
                y: p.y + (Math.random() * 7 - 3.5),
                vx: -24 - Math.random() * 18,
                vy: (Math.random() - 0.5) * 24,
                size: 2.7 + Math.random() * 1.4,
                life: 0,
                maxLife: 0.24 + Math.random() * 0.12,
                color: Math.random() < 0.5 ? '#E879F9' : '#F5D0FE',
                rot: Math.random() * Math.PI,
              });
            } else if (
              p.kind === 'light' &&
              Math.random() < Math.min(0.42, dt * 18)
            ) {
              sim.particles.push({
                kind: 'spark',
                x: p.x - 10,
                y: p.y + (Math.random() * 6 - 3),
                vx: -20 - Math.random() * 14,
                vy: (Math.random() - 0.5) * 18,
                size: 2.8 + Math.random() * 1.1,
                life: 0,
                maxLife: 0.2 + Math.random() * 0.1,
                color: Math.random() < 0.5 ? '#FDE047' : '#FFFDF8',
              });
            }
          }

          const hit = sim.enemies.find((e) => p.x >= e.x - 16);
          if (hit) {
            const hitFootY = GROUND_Y + hit.laneYOffset;
            const impactX = hit.x - 6;
            const impactY = Math.max(20, Math.min(hitFootY - 16, p.y));
            hit.hitFlash = 0.14;

            if (p.kind === 'fireball') {
              hit.hp -= 1.5;
              pushCapped(
                sim.impactBursts,
                {
                  kind: 'fireball_aoe',
                  x: impactX,
                  y: impactY,
                  life: 0,
                  maxLife: 0.38,
                  seed: p.seed,
                },
                MAX_IMPACT_BURSTS,
              );
              // Drifting cel embers bursting from Fireball AoE impact
              for (let em = 0; em < 6; em += 1) {
                if (sim.particles.length >= MAX_PARTICLES) break;
                const a = (em / 6) * Math.PI * 2 + (Math.random() * 0.45 - 0.22);
                const sp = 36 + Math.random() * 44;
                sim.particles.push({
                  kind: 'ember',
                  x: impactX,
                  y: impactY,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp - 16,
                  size: 2.6 + Math.random() * 1.6,
                  life: 0,
                  maxLife: 0.36 + Math.random() * 0.22,
                  color:
                    em % 3 === 0
                      ? '#FDE047'
                      : em % 3 === 1
                        ? '#F97316'
                        : '#EF4444',
                  rot: Math.random() * Math.PI * 2,
                });
              }
              pushCapped(
                sim.floatTexts,
                {
                  text: `${Math.round(125 * clampedSpd)}`,
                  x: hit.x + (Math.random() * 8 - 4),
                  y: Math.min(impactY - 12, hitFootY - 48),
                  vy: -28,
                  life: 0,
                  maxLife: 0.62,
                  color: '#FDBA74',
                },
                MAX_FLOAT_TEXTS,
              );
            } else if (p.kind === 'arcane_bolt') {
              hit.hp -= 1.25;
              pushCapped(
                sim.impactBursts,
                {
                  kind: 'arcane_pop',
                  x: impactX,
                  y: impactY,
                  life: 0,
                  maxLife: 0.3,
                  seed: p.seed,
                },
                MAX_IMPACT_BURSTS,
              );
              for (let rk = 0; rk < 4; rk += 1) {
                if (sim.particles.length >= MAX_PARTICLES) break;
                const a = (rk / 4) * Math.PI * 2 + Math.PI / 4;
                const sp = 42 + Math.random() * 34;
                sim.particles.push({
                  kind: 'rune_spark',
                  x: impactX,
                  y: impactY,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp,
                  size: 3.4 + Math.random() * 1.4,
                  life: 0,
                  maxLife: 0.28 + Math.random() * 0.14,
                  color: rk % 2 === 0 ? '#E879F9' : '#F5D0FE',
                  rot: a,
                });
              }
              pushCapped(
                sim.floatTexts,
                {
                  text: `${Math.round(110 * clampedSpd)}`,
                  x: hit.x + (Math.random() * 8 - 4),
                  y: Math.min(impactY - 12, hitFootY - 48),
                  vy: -28,
                  life: 0,
                  maxLife: 0.62,
                  color: '#F0ABFC',
                },
                MAX_FLOAT_TEXTS,
              );
            } else if (p.kind === 'light') {
              hit.hp -= 1;
              pushCapped(
                sim.impactBursts,
                {
                  kind: 'light_ring',
                  x: impactX,
                  y: impactY,
                  life: 0,
                  maxLife: 0.3,
                  seed: p.seed,
                },
                MAX_IMPACT_BURSTS,
              );
              for (let spk = 0; spk < 3; spk += 1) {
                if (sim.particles.length >= MAX_PARTICLES) break;
                const a = (spk / 3) * Math.PI * 2 + Math.random() * 0.5;
                const sp = 34 + Math.random() * 28;
                sim.particles.push({
                  kind: 'spark',
                  x: impactX,
                  y: impactY,
                  vx: Math.cos(a) * sp,
                  vy: Math.sin(a) * sp - 10,
                  size: 4.4 + Math.random() * 1.4,
                  life: 0,
                  maxLife: 0.26 + Math.random() * 0.1,
                  color: spk === 0 ? '#FFFDF8' : '#FDE047',
                });
              }
              pushCapped(
                sim.floatTexts,
                {
                  text: `${Math.round(92 * clampedSpd)}`,
                  x: hit.x + (Math.random() * 8 - 4),
                  y: Math.min(impactY - 12, hitFootY - 48),
                  vy: -28,
                  life: 0,
                  maxLife: 0.62,
                  color: '#FEF08A',
                },
                MAX_FLOAT_TEXTS,
              );
            } else {
              hit.hp -= 1;
              if (sim.particles.length < MAX_PARTICLES) {
                sim.particles.push({
                  kind: 'spark',
                  x: impactX,
                  y: impactY,
                  vx: 16,
                  vy: -26,
                  size: 5.8,
                  life: 0,
                  maxLife: 0.25,
                  color: '#FEF08A',
                });
              }
              pushCapped(
                sim.floatTexts,
                {
                  text: `${Math.round(92 * clampedSpd)}`,
                  x: hit.x + (Math.random() * 8 - 4),
                  y: Math.min(impactY - 12, hitFootY - 48),
                  vy: -28,
                  life: 0,
                  maxLife: 0.62,
                  color: '#FFFDF8',
                },
                MAX_FLOAT_TEXTS,
              );
            }
            sim.projectiles.splice(i, 1);
          } else if (p.x > cssWidth + 24 || p.y > DIORAMA_HEIGHT + 12 || p.y < -16) {
            sim.projectiles.splice(i, 1);
          }
        }

        // Resolve dead enemies -> cel smoke clouds & mini coins!
        for (let i = sim.enemies.length - 1; i >= 0; i -= 1) {
          const e = sim.enemies[i];
          if (e.hp <= 0) {
            const spec = ENEMY_SPECS[e.kind];
            const eFootY = GROUND_Y + e.laneYOffset;
            for (let k = 0; k < spec.smokeCount; k += 1) {
              if (sim.particles.length >= MAX_PARTICLES) break;
              sim.particles.push({
                kind: 'smoke',
                x: e.x + (Math.random() * 26 - 13),
                y: eFootY - 22 + (Math.random() * 18 - 9),
                vx: (Math.random() - 0.5) * 42,
                vy: -22 - Math.random() * 28,
                size: (spec.isBossTier ? 7 : 5.2) + Math.random() * 4.5,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.24,
                color: '#FFFDF8',
              });
            }
            for (let c = 0; c < spec.coins; c += 1) {
              if (sim.particles.length >= MAX_PARTICLES) break;
              sim.particles.push({
                kind: 'coin',
                x: e.x,
                y: eFootY - 26,
                vx: -30 + Math.random() * 85,
                vy: -72 - Math.random() * 52,
                size: 3.8,
                life: 0,
                maxLife: 0.68 + Math.random() * 0.28,
                color: '#FBBF24',
              });
            }
            sim.enemies.splice(i, 1);
          }
        }

        // Update slashes
        for (let i = sim.slashes.length - 1; i >= 0; i -= 1) {
          sim.slashes[i].life += dt;
          if (sim.slashes[i].life >= sim.slashes[i].maxLife) {
            sim.slashes.splice(i, 1);
          }
        }

        // Update spell VFX (cast circles, impact bursts, Radiant Heal tethers & pillars)
        for (let i = sim.castCircles.length - 1; i >= 0; i -= 1) {
          sim.castCircles[i].life += vfxDt;
          if (sim.castCircles[i].life >= sim.castCircles[i].maxLife) {
            sim.castCircles.splice(i, 1);
          }
        }
        for (let i = sim.impactBursts.length - 1; i >= 0; i -= 1) {
          sim.impactBursts[i].life += vfxDt;
          if (sim.impactBursts[i].life >= sim.impactBursts[i].maxLife) {
            sim.impactBursts.splice(i, 1);
          }
        }
        for (let i = sim.healTethers.length - 1; i >= 0; i -= 1) {
          sim.healTethers[i].life += vfxDt;
          if (sim.healTethers[i].life >= sim.healTethers[i].maxLife) {
            sim.healTethers.splice(i, 1);
          }
        }
        for (let i = sim.healPillars.length - 1; i >= 0; i -= 1) {
          const pillar = sim.healPillars[i];
          pillar.life += vfxDt;
          if (
            pillar.life < pillar.maxLife * 0.72 &&
            sim.particles.length < MAX_PARTICLES &&
            Math.random() < Math.min(0.24, dt * 8)
          ) {
            const targetPos = heroPositions.find(
              (h) => h.id === pillar.targetHeroId,
            );
            const px = targetPos ? targetPos.x : pillar.x;
            const py = targetPos ? targetPos.footY : pillar.footY;
            sim.particles.push({
              kind: 'heal_plus',
              x: px + (Math.random() * 22 - 11),
              y: py - 10 - Math.random() * 24,
              vx: (Math.random() - 0.5) * 10,
              vy: -30 - Math.random() * 18,
              size: 3.1 + Math.random() * 1.4,
              life: 0,
              maxLife: 0.48 + Math.random() * 0.2,
              color: Math.random() < 0.5 ? '#34D399' : '#FDE047',
              rot: Math.random() * Math.PI * 2,
            });
          }
          if (pillar.life >= pillar.maxLife) {
            sim.healPillars.splice(i, 1);
          }
        }

        // Update particles
        for (let i = sim.particles.length - 1; i >= 0; i -= 1) {
          const p = sim.particles[i];
          p.life += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.kind === 'coin') {
            p.vy += 265 * dt;
            if (p.y > GROUND_Y + 2) {
              p.y = GROUND_Y + 2;
              p.vy *= -0.45;
              p.vx *= 0.72;
            }
          } else if (p.kind === 'dust') {
            p.vx *= 0.94;
            p.vy *= 0.92;
          } else if (p.kind === 'heal') {
            p.x += Math.sin(p.life * 10) * 8 * dt;
          } else if (p.kind === 'heal_plus') {
            p.vy -= 10 * dt;
            p.x += Math.sin(p.life * 9 + (p.rot ?? 0)) * 10 * dt;
          } else if (p.kind === 'ember') {
            p.vy -= 30 * dt;
            p.vx *= 0.96;
            p.x += Math.sin(p.life * 15 + (p.rot ?? 0)) * 11 * dt;
          } else if (p.kind === 'rune_spark') {
            p.vx *= 0.91;
            p.vy *= 0.91;
            p.rot = (p.rot ?? 0) + dt * 5.2;
          }
          if (p.life >= p.maxLife) {
            sim.particles.splice(i, 1);
          }
        }

        // Update floating text
        for (let i = sim.floatTexts.length - 1; i >= 0; i -= 1) {
          const ft = sim.floatTexts[i];
          ft.life += dt;
          ft.y += ft.vy * dt;
          if (ft.life >= ft.maxLife) {
            sim.floatTexts.splice(i, 1);
          }
        }
      }

      // ======================================================================
      // RENDER DARK TORCHLIT SUBTERRANEAN DUNGEON CORRIDOR (128px Parallax)
      // ======================================================================
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // 1. Vaulted dark subterranean backdrop gradient (zero sunlit blue sky!)
      const vaultGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
      vaultGrad.addColorStop(0, pal.vaultTop);
      vaultGrad.addColorStop(1, pal.vaultBot);
      ctx.fillStyle = vaultGrad;
      ctx.fillRect(0, 0, cssWidth, FLOOR_Y);

      // Subtle atmospheric underglow (molten lava glow / arcane mist / crimson haze)
      const underGrad = ctx.createLinearGradient(0, 54, 0, FLOOR_Y);
      underGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      underGrad.addColorStop(1, pal.underglowRgba);
      ctx.fillStyle = underGrad;
      ctx.fillRect(0, 54, cssWidth, FLOOR_Y - 54);

      // 2. Far parallax vaulted dungeon arches, zone props & wall torches (0.28x)
      const farStep = 104;
      const farOffset = -(sim.scrollPx * 0.28) % farStep;
      const archBaseIndex = Math.floor((sim.scrollPx * 0.28) / farStep);
      ctx.fillStyle = pal.wallFar;
      ctx.fillRect(0, 20, cssWidth, FLOOR_Y - 20);

      // Horizontal masonry courses along the dark dungeon wall
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.38)';
      ctx.lineWidth = 1;
      for (let my = 34; my < FLOOR_Y; my += 16) {
        ctx.beginPath();
        ctx.moveTo(0, my);
        ctx.lineTo(cssWidth, my);
        ctx.stroke();
      }

      const torchXs: Array<{ x: number; seed: number }> = [];
      let baySlot = 0;

      for (
        let x = farOffset - farStep;
        x < cssWidth + farStep;
        x += farStep, baySlot += 1
      ) {
        const baySeed = archBaseIndex + baySlot;

        // Deep arched subterranean alcove
        const archVoidGrad = ctx.createLinearGradient(0, 32, 0, FLOOR_Y);
        archVoidGrad.addColorStop(0, pal.archVoidTop);
        archVoidGrad.addColorStop(1, pal.archVoidBot);

        ctx.beginPath();
        ctx.moveTo(x + 26, FLOOR_Y);
        ctx.lineTo(x + 26, 54);
        ctx.arc(x + 56, 54, 30, Math.PI, 0);
        ctx.lineTo(x + 86, FLOOR_Y);
        ctx.closePath();
        ctx.fillStyle = archVoidGrad;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.stroke();

        // Inner bevel arch trim
        ctx.beginPath();
        ctx.arc(x + 56, 54, 27, Math.PI, 0);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = pal.wallTrim;
        ctx.stroke();

        // Zone-specific subterranean architectural details inside each alcove
        if (zone.id === 'catacombs') {
          // Descending stone steps silhouetted inside the dark alcove + cobweb corner
          for (let s = 0; s < 4; s += 1) {
            const sy = FLOOR_Y - 6 - s * 7;
            ctx.fillStyle = s % 2 === 0 ? 'rgba(65, 76, 102, 0.34)' : 'rgba(42, 50, 68, 0.34)';
            ctx.fillRect(x + 34 + s * 4, sy, 44 - s * 8, 5);
          }
          // Tiny carved skull niche silhouette
          ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
          ctx.beginPath();
          ctx.arc(x + 56, 46, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (zone.id === 'garrison') {
          // Heavy iron dungeon prison bars + cross-rail across the alcove
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          for (let bx = x + 35; bx <= x + 77; bx += 10.5) {
            ctx.beginPath();
            ctx.moveTo(bx, 32);
            ctx.lineTo(bx, FLOOR_Y);
            ctx.stroke();
          }
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(x + 27, 64);
          ctx.lineTo(x + 85, 64);
          ctx.stroke();
          // Draped iron chain across upper arch
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x + 24, 34);
          ctx.quadraticCurveTo(x + 56, 50, x + 88, 34);
          ctx.stroke();
        } else if (zone.id === 'arcane_spire') {
          // Glowing floating arcane crystal + etched rune ring inside dark vault
          const bob = reducedMotion ? 0 : Math.sin(sim.timeSec * 3.1 + baySeed) * 2.5;
          const cx = x + 56;
          const cy = 61 + bob;
          ctx.save();
          ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
          ctx.beginPath();
          ctx.arc(cx, cy, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#38BDF8';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 9);
          ctx.lineTo(cx + 5, cy);
          ctx.lineTo(cx, cy + 9);
          ctx.lineTo(cx - 5, cy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (zone.id === 'blood_crypt') {
          // Hanging iron chains + eerie crimson mist & bone rib accents
          ctx.strokeStyle = '#52303B';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(x + 42, 28);
          ctx.lineTo(x + 42, 68);
          ctx.moveTo(x + 70, 28);
          ctx.lineTo(x + 70, 62);
          ctx.stroke();
          const mistGrad = ctx.createLinearGradient(0, 74, 0, FLOOR_Y);
          mistGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
          mistGrad.addColorStop(1, 'rgba(220, 38, 38, 0.34)');
          ctx.fillStyle = mistGrad;
          ctx.fillRect(x + 27, 74, 58, FLOOR_Y - 74);
        } else {
          // Obsidian Keep: glowing molten magma chasm pulsing beneath deep arch + heavy chains
          const lavaPulse = reducedMotion
            ? 0.72
            : 0.68 + Math.sin(sim.timeSec * 3.8 + baySeed) * 0.16;
          const lavaGrad = ctx.createLinearGradient(0, 68, 0, FLOOR_Y);
          lavaGrad.addColorStop(0, 'rgba(249, 115, 22, 0)');
          lavaGrad.addColorStop(0.6, `rgba(234, 88, 12, ${(lavaPulse * 0.55).toFixed(3)})`);
          lavaGrad.addColorStop(1, `rgba(250, 204, 21, ${(lavaPulse * 0.85).toFixed(3)})`);
          ctx.fillStyle = lavaGrad;
          ctx.fillRect(x + 27, 68, 58, FLOOR_Y - 68);
          ctx.strokeStyle = '#1C1524';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(x + 26, 36);
          ctx.quadraticCurveTo(x + 56, 56, x + 86, 36);
          ctx.stroke();
        }

        // Solid carved stone column left of alcove
        ctx.fillStyle = pal.wallPillar;
        ctx.fillRect(x + 2, 22, 20, FLOOR_Y - 22);
        ctx.fillStyle = pal.wallPillarShade;
        ctx.fillRect(x + 14, 22, 8, FLOOR_Y - 22);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 2, 22, 20, FLOOR_Y - 22);

        // Glowing pillar runes on Arcane Spire / molten crack on Obsidian Keep
        if (zone.id === 'arcane_spire') {
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.7)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x + 9, 32);
          ctx.lineTo(x + 9, 44);
          ctx.moveTo(x + 6, 38);
          ctx.lineTo(x + 12, 38);
          ctx.stroke();
        } else if (zone.id === 'obsidian_keep') {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(x + 7, 68);
          ctx.lineTo(x + 12, 77);
          ctx.lineTo(x + 9, 88);
          ctx.stroke();
        }

        // Tattered hanging zone banner tucked on alternate pillars
        if (Math.abs(baySeed) % 2 === 1) {
          ctx.beginPath();
          ctx.moveTo(x + 6, 28);
          ctx.lineTo(x + 18, 28);
          ctx.lineTo(x + 18, 55);
          ctx.lineTo(x + 12, 49);
          ctx.lineTo(x + 6, 55);
          ctx.closePath();
          ctx.fillStyle = pal.banner;
          ctx.fill();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = INK;
          ctx.stroke();
          ctx.fillStyle = pal.bannerTrim;
          ctx.fillRect(x + 7.5, 31, 9, 2.2);
        }

        torchXs.push({ x: x + 12, seed: baySeed });
      }

      // Upper vaulted ceiling cornice overhang
      ctx.fillStyle = pal.vaultTop;
      ctx.fillRect(0, 0, cssWidth, 21);
      ctx.fillStyle = pal.wallTrim;
      ctx.fillRect(0, 19, cssWidth, 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 23);
      ctx.lineTo(cssWidth, 23);
      ctx.stroke();

      // Draw live flickering wall torches & warm light pools on every column!
      for (const tPos of torchXs) {
        if (tPos.x < -36 || tPos.x > cssWidth + 36) continue;
        drawCorridorWallTorch(
          ctx,
          tPos.x,
          56,
          pal,
          zone.id,
          sim.timeSec,
          tPos.seed,
          reducedMotion,
        );
      }

      // 3. Foreground scrolling dark dungeon flagstones (1.0x)
      const tileW = 46;
      const tileOffset = -(sim.scrollPx % tileW);
      const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, DIORAMA_HEIGHT);
      floorGrad.addColorStop(0, pal.stoneTop);
      floorGrad.addColorStop(1, pal.stoneBot);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, FLOOR_Y, cssWidth, DIORAMA_HEIGHT - FLOOR_Y);

      // Warm torchlit stone lip + bold ink floor horizon line
      ctx.fillStyle = pal.stoneHighlight;
      ctx.fillRect(0, FLOOR_Y + 1.5, cssWidth, 2.6);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y);
      ctx.lineTo(cssWidth, FLOOR_Y);
      ctx.stroke();

      // Cast warm flickering torchlight reflections onto the stone flagstones
      for (const tPos of torchXs) {
        if (tPos.x < -44 || tPos.x > cssWidth + 44) continue;
        const poolGrad = ctx.createRadialGradient(
          tPos.x,
          FLOOR_Y + 6,
          2,
          tPos.x,
          FLOOR_Y + 10,
          40,
        );
        poolGrad.addColorStop(0, `rgba(${pal.torchGlowRgb}, 0.24)`);
        poolGrad.addColorStop(1, `rgba(${pal.torchGlowRgb}, 0)`);
        ctx.fillStyle = poolGrad;
        ctx.fillRect(tPos.x - 40, FLOOR_Y, 80, DIORAMA_HEIGHT - FLOOR_Y);
      }

      // Horizontal flagstone perspective course line
      const midStoneY = FLOOR_Y + 14;
      ctx.strokeStyle = pal.stoneSeam;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, midStoneY);
      ctx.lineTo(cssWidth, midStoneY);
      ctx.stroke();

      // Scrolling perspective dark stone joints
      ctx.strokeStyle = pal.stoneSeam;
      ctx.lineWidth = 1.4;
      for (let x = tileOffset; x < cssWidth + tileW; x += tileW) {
        ctx.beginPath();
        ctx.moveTo(x, FLOOR_Y);
        ctx.lineTo(x - 6, midStoneY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + tileW * 0.45, midStoneY);
        ctx.lineTo(x + tileW * 0.45 - 8, DIORAMA_HEIGHT);
        ctx.stroke();
      }

      // Ambient drifting torch embers / arcane motes rising gently in the corridor
      if (!reducedMotion) {
        ctx.save();
        for (let i = 0; i < 8; i += 1) {
          const cycle = (sim.timeSec * (0.28 + (i % 3) * 0.08) + i * 0.37) % 1;
          const ex =
            ((i * 59 + Math.sin(sim.timeSec * 1.9 + i * 1.7) * 14 - sim.scrollPx * 0.16) %
              (cssWidth + 24) +
              (cssWidth + 24)) %
              (cssWidth + 24) -
            12;
          const ey = FLOOR_Y - 6 - cycle * 66;
          const alpha = Math.sin(cycle * Math.PI) * 0.78;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = i % 2 === 0 ? pal.emberColorA : pal.emberColorB;
          ctx.beginPath();
          ctx.arc(ex, ey, i % 3 === 0 ? 1.8 : 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Subtle comic speed streaks at high SpeedFactor
      if (clampedSpd >= 2.2) {
        ctx.strokeStyle = `rgba(${pal.torchGlowRgb}, 0.45)`;
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i += 1) {
          const lx =
            cssWidth -
            (((sim.scrollPx * 2.2 + i * 110) % (cssWidth + 80)) - 20);
          const ly = 28 + i * 17;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx - 26, ly);
          ctx.stroke();
        }
      }

      // Prepare hero & enemy render descriptors for clean shadow + depth-sorted passes
      const strideSpeed = 7.5 * visualRate;
      const heroRenderList = heroPositions.map(({ id, x, footY }) => {
        const phase =
          sim.timeSec * strideSpeed + HERO_ORDER_PRIORITY[id] * 1.15;
        const strideSin = Math.abs(Math.sin(phase));
        const bounce =
          strideSin * (2.6 + Math.min(2.2, Math.max(0, visualRate - 0.7)));
        const swingAmt = sim.heroSwingAnim[id];
        const isMelee = id === 'valeria' || id === 'kael';
        const lungeX =
          swingAmt > 0
            ? Math.sin(swingAmt * Math.PI) *
              (id === 'kael' ? 11 : isMelee ? 8.5 : 3.5)
            : 0;
        return { id, x, footY, phase, strideSin, bounce, swingAmt, lungeX };
      });

      const enemyRenderList = sim.enemies.map((enemy) => {
        const spec = ENEMY_SPECS[enemy.kind];
        const footY = GROUND_Y + enemy.laneYOffset;
        const phase = sim.timeSec * 7.6 * Math.min(1.6, visualRate) + enemy.stridePhase;
        const strideSin = Math.abs(Math.sin(phase));
        const bounce = enemy.isMoving
          ? strideSin * (spec.isBossTier ? 2.2 : 3.2)
          : 0;
        const flashRatio = Math.max(0, Math.min(1, enemy.hitFlash / 0.14));
        const recoilX =
          flashRatio > 0 ? Math.pow(flashRatio, 0.7) * spec.recoilPx : 0;
        return { enemy, spec, footY, bounce, strideSin, flashRatio, recoilX };
      });

      // 4. Dedicated Grounded Shadow Pass (directional + tight contact shadows on flagstones)
      for (const h of heroRenderList) {
        drawGroundedShadow(ctx, h.x + h.lungeX, h.footY, 17, h.bounce);
      }
      for (const e of enemyRenderList) {
        drawGroundedShadow(
          ctx,
          e.enemy.x + e.recoilX,
          e.footY,
          e.spec.shadowRx,
          e.bounce,
        );
      }

      // 4b. Boot dust puffs (behind characters' legs on the flagstones)
      for (const p of sim.particles) {
        if (p.kind !== 'dust') continue;
        const t = p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.75 + t * 0.65), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = 'rgba(30, 36, 54, 0.45)';
        ctx.stroke();
        ctx.restore();
      }

      // 4c. Ground-layer 2.5D spell circles (Morgana arcane rune circles, Lyra sunlit halos) & Radiant Heal pillar backs
      for (const circle of sim.castCircles) {
        const owner = heroRenderList.find((h) => h.id === circle.heroId);
        const cx = owner ? owner.x + owner.lungeX : circle.x;
        const cy = owner ? owner.footY : circle.footY;
        drawCastGroundCircle(ctx, cx, cy, circle);
      }
      for (const pillar of sim.healPillars) {
        const target = heroRenderList.find((h) => h.id === pillar.targetHeroId);
        const px = target ? target.x + target.lungeX : pillar.x;
        const py = target ? target.footY : pillar.footY;
        drawHealPillarBack(ctx, px, py, pillar.life, pillar.maxLife);
      }

      // 5. Depth-Sorted Full-Body Cel-Shaded Heroes & Enemies
      type DrawableUnit = { footY: number; draw: () => void };
      const drawables: DrawableUnit[] = [];

      for (const h of heroRenderList) {
        drawables.push({
          footY: h.footY,
          draw: () => {
            // Backlit luminous sunlit golden halo behind Lyra when casting
            if (h.id === 'lyra' && sim.lyraCastCue) {
              drawLyraBackHalo(
                ctx,
                h.x + h.lungeX,
                h.footY,
                h.bounce,
                sim.lyraCastCue,
              );
            }

            const skinId = heroSkinsRef.current?.[h.id] ?? 'classic';
            const img = getHeroDioramaSprite(h.id, skinId);
            if (img) {
              drawSpriteHero(
                ctx,
                img,
                h.id,
                h.x,
                h.footY,
                h.bounce,
                h.strideSin,
                h.phase,
                clampedSpd,
                h.swingAmt,
                h.lungeX,
              );
            } else {
              drawFallbackSideHero(
                ctx,
                h.id,
                h.x,
                h.footY,
                h.phase,
                h.bounce,
                h.swingAmt,
                h.lungeX,
              );
            }

            // Caster / Healer weapon & hand cast flares anchored directly to sprite
            if (h.id === 'morgana' && sim.morganaCastCue) {
              const orb = getMorganaOrbAnchor(
                h.x + h.lungeX,
                h.footY,
                h.bounce,
                skinId,
              );
              drawMorganaOrbFlare(ctx, orb.x, orb.y, sim.morganaCastCue);
            } else if (h.id === 'lyra' && sim.lyraCastCue) {
              const staff = getLyraStaffAnchor(
                h.x + h.lungeX,
                h.footY,
                h.bounce,
                skinId,
              );
              drawLyraStaffStarburst(ctx, staff.x, staff.y, sim.lyraCastCue);
            }
          },
        });
      }

      for (const e of enemyRenderList) {
        drawables.push({
          footY: e.footY,
          draw: () => {
            const img = getLoadedSprite(`enemy:${e.enemy.kind}`);
            if (img) {
              drawSpriteEnemy(
                ctx,
                img,
                e.enemy,
                e.spec,
                e.footY,
                e.bounce,
                e.strideSin,
                e.recoilX,
                e.flashRatio,
                sim.timeSec,
                flashCanvas,
                flashCtx,
              );
            } else {
              drawFallbackSideEnemy(
                ctx,
                e.enemy,
                e.spec,
                e.footY,
                e.bounce,
                e.recoilX,
                sim.timeSec,
              );
            }
          },
        });
      }

      drawables.sort((a, b) => a.footY - b.footY);
      for (const item of drawables) {
        item.draw();
      }

      // 6. Celebratory Treasure Chest on clear!
      if (sim.chestTimer > 0) {
        drawTreasureChest(ctx, sim.chestX, GROUND_Y + 2, sim.chestTimer);
      }

      // 7. Weapon crescent slash smears
      for (const s of sim.slashes) {
        drawCrescentSlash(ctx, s);
      }

      // 7b. Lyra's Radiant Heal ascending light pillars (front halo rings) & curved golden-emerald tether arcs
      for (const pillar of sim.healPillars) {
        const target = heroRenderList.find((h) => h.id === pillar.targetHeroId);
        const px = target ? target.x + target.lungeX : pillar.x;
        const py = target ? target.footY : pillar.footY;
        drawHealPillarFront(ctx, px, py, pillar.life, pillar.maxLife);
      }
      for (const tether of sim.healTethers) {
        const caster = heroRenderList.find((h) => h.id === tether.fromHeroId);
        const target = heroRenderList.find((h) => h.id === tether.toHeroId);
        const fromPt = caster
          ? getLyraStaffAnchor(
              caster.x + caster.lungeX,
              caster.footY,
              caster.bounce,
              heroSkinsRef.current?.lyra ?? 'classic',
            )
          : { x: tether.fromX, y: tether.fromY };
        const toX = target ? target.x + target.lungeX : tether.toX;
        const toY = target ? target.footY - target.bounce - 32 : tether.toY;
        drawHealTetherArc(
          ctx,
          fromPt.x,
          fromPt.y,
          toX,
          toY,
          tether.life,
          tether.maxLife,
        );
      }

      // 8. Projectiles (arrows / cel-shaded fireballs / arcane bolts / golden spear-star light bolts)
      for (const p of sim.projectiles) {
        if (p.kind === 'arrow') {
          const isScifiSylva = heroSkinsRef.current?.sylva === 'scifi';
          ctx.save();
          if (isScifiSylva) {
            // Crisp glowing cyan-gold laser blaster bolt
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
            ctx.lineWidth = 6.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.x - 20, p.y);
            ctx.lineTo(p.x + 8, p.y);
            ctx.stroke();

            ctx.strokeStyle = INK;
            ctx.lineWidth = 3.8;
            ctx.beginPath();
            ctx.moveTo(p.x - 13, p.y);
            ctx.lineTo(p.x + 8, p.y);
            ctx.stroke();

            const grad = ctx.createLinearGradient(p.x - 13, p.y, p.x + 8, p.y);
            grad.addColorStop(0, '#06B6D4');
            grad.addColorStop(0.62, '#22D3EE');
            grad.addColorStop(0.9, '#FDE047');
            grad.addColorStop(1, '#FFFDF8');
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(p.x - 13, p.y);
            ctx.lineTo(p.x + 8, p.y);
            ctx.stroke();
          } else {
            // Crisp speed trail
            ctx.strokeStyle = 'rgba(255, 253, 248, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(p.x - 22, p.y);
            ctx.lineTo(p.x - 10, p.y);
            ctx.stroke();

            // Inked wooden arrow shaft
            ctx.strokeStyle = INK;
            ctx.lineWidth = 3.4;
            ctx.beginPath();
            ctx.moveTo(p.x - 11, p.y);
            ctx.lineTo(p.x + 6, p.y);
            ctx.stroke();
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(p.x - 10, p.y);
            ctx.lineTo(p.x + 5, p.y);
            ctx.stroke();

            // Emerald fletching
            ctx.fillStyle = p.color;
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(p.x - 12, p.y);
            ctx.lineTo(p.x - 15, p.y - 3);
            ctx.lineTo(p.x - 9, p.y - 2.5);
            ctx.lineTo(p.x - 9, p.y + 2.5);
            ctx.lineTo(p.x - 15, p.y + 3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Arrowhead
            ctx.fillStyle = '#F8FAFC';
            ctx.beginPath();
            ctx.moveTo(p.x + 9, p.y);
            ctx.lineTo(p.x + 3, p.y - 3.2);
            ctx.lineTo(p.x + 3, p.y + 3.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        } else if (p.kind === 'fireball') {
          drawFireballProjectile(ctx, p);
        } else if (p.kind === 'arcane_bolt') {
          drawArcaneBoltProjectile(ctx, p);
        } else {
          drawLightBoltProjectile(ctx, p);
        }
      }

      // 8b. Expanding cel-shaded spell impact bursts (Fireball AoE rings, Arcane pops, Light rings)
      for (const burst of sim.impactBursts) {
        drawImpactBurst(ctx, burst);
      }

      // 9. Foreground particles (death smoke clouds, sparks, embers, rune sparks, gold coins, inked heal `+` sparkles)
      for (const p of sim.particles) {
        if (p.kind === 'dust') continue;
        const t = p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        if (p.kind === 'smoke') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.7 + t * 0.75), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = INK;
          ctx.stroke();
        } else if (p.kind === 'coin') {
          ctx.beginPath();
          ctx.ellipse(
            p.x,
            p.y,
            p.size * Math.max(0.35, Math.abs(Math.cos(p.life * 16))),
            p.size,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.3;
          ctx.strokeStyle = INK;
          ctx.stroke();
        } else if (p.kind === 'ember') {
          const r = Math.max(1.1, p.size * (1 - t * 0.48));
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = INK;
          ctx.stroke();
        } else if (p.kind === 'rune_spark') {
          const s = p.size * (1 - t * 0.35);
          drawFourPointStar(ctx, p.x, p.y, s, s, p.color, 1.05, p.rot ?? 0);
        } else if (p.kind === 'heal_plus') {
          drawInkedPlus(ctx, p.x, p.y, p.size * (1 - t * 0.2), p.color);
        } else if (p.kind === 'heal') {
          // Crisp golden cel heal cross / mote
          const s = p.size * (1 - t * 0.25);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - s);
          ctx.lineTo(p.x + s * 0.42, p.y - s * 0.42);
          ctx.lineTo(p.x + s, p.y);
          ctx.lineTo(p.x + s * 0.42, p.y + s * 0.42);
          ctx.lineTo(p.x, p.y + s);
          ctx.lineTo(p.x - s * 0.42, p.y + s * 0.42);
          ctx.lineTo(p.x - s, p.y);
          ctx.lineTo(p.x - s * 0.42, p.y - s * 0.42);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          drawStarburst(ctx, p.x, p.y, p.size * (1 - t * 0.3), p.color);
        }
        ctx.restore();
      }

      // 10. Comic Floating Combat / Loot Numbers
      for (const ft of sim.floatTexts) {
        const t = ft.life / ft.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * 0.9);
        ctx.font = ft.big
          ? '800 12px "Plus Jakarta Sans", sans-serif'
          : '800 10.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = INK;
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      if (!reducedMotion && !forceStatic) {
        rafId = window.requestAnimationFrame((ts) => renderFrame(ts, false));
      }
    };

    const resize = () => {
      const targetHeight = displayHeightRef.current;
      const scale = targetHeight / DIORAMA_HEIGHT;
      const containerCssWidth = Math.max(260, container.clientWidth || 360);
      cssWidth = containerCssWidth / scale;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(containerCssWidth * dpr);
      canvas.height = Math.round(targetHeight * dpr);
      canvas.style.width = `${containerCssWidth}px`;
      canvas.style.height = `${targetHeight}px`;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      if (reducedMotion) {
        renderFrame(performance.now(), true);
      }
    };

    const handleExternalRedraw = () => {
      if (reducedMotion) {
        renderFrame(performance.now(), true);
      }
    };
    redrawRef.current = handleExternalRedraw;
    spriteLoadListeners.add(handleExternalRedraw);

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    rafId = window.requestAnimationFrame((ts) => renderFrame(ts, false));
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      spriteLoadListeners.delete(handleExternalRedraw);
      redrawRef.current = null;
    };
  }, []);

  const activeZone = resolveDungeonZone(floor, wingName);

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-xl border-2 border-[#1E2436] shadow-[0_2px_0_#CBBDA4] overflow-hidden"
      style={{
        height: `${displayHeight}px`,
        backgroundColor: activeZone.ui.backdropBg,
      }}
      aria-label={`Live Idle expedition animation in ${wingName} at ${speedFactor.toFixed(2)}x speed`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Subtle dark subterranean vignette frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_24px_rgba(0,0,0,0.55)]"
      />

      {/* Crisp Cel Overlay Badges */}
      <div className="pointer-events-none absolute top-1.5 left-2 flex items-center gap-1">
        <span className="cel-badge gap-1.5 rounded-full bg-[#FFFDF8]/92 px-2 py-0.5 text-[10px] text-[#1E2436] tracking-wide">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: activeZone.ui.accentHex }}
            aria-hidden="true"
          />
          {wingName}
        </span>
      </div>
      {isBossFloor && (
        <div className="pointer-events-none absolute top-1.5 right-2 flex items-center gap-1">
          <span className="cel-badge rounded-full bg-rose-100 px-2 py-0.5 text-[10px] text-rose-900">
            BOSS
          </span>
        </div>
      )}
    </div>
  );
}
