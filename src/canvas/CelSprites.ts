import { getHeroSpritePath } from '../data';
import { ASSET_PATHS } from '../ui/shared/GameArt';
import type {
  CombatEnemy,
  CombatHero,
  EnemyKind,
  HeroId,
  HeroRole,
  HeroSkinId,
} from '../types/game';

/**
 * Castle Explorer — 2.5D Full-Body Cel-Shaded RPG Sprites & Comic VFX
 *
 * Designed for 60 FPS HTML5 Canvas 2D rendering over sunlit medieval stone:
 * transparent 256×256 cel-shaded PNG character & monster sprites anchored at boots,
 * 2-layer sunlit cast + ambient-occlusion contact shadows, role/tier floor rings,
 * silhouette-accurate white hit-flashes via a shared 256×256 scratch canvas,
 * directional flip hysteresis, fluid stride/lunge/recoil motion, and seamless
 * procedural vector fallback while sprites are loading.
 */

export const CEL_INK = '#1E2436';
export const SPRITE_BOOT_OFFSET_Y = 8;

const SPRITE_SRC_SIZE = 256;
/** Boots sit cleanly at y=248 of the 256×256 transparent PNG canvas. */
const SPRITE_BOOT_RATIO = 248 / SPRITE_SRC_SIZE;

interface SpriteVisualSpec {
  drawSize: number;
  visualHeight: number;
  headOffset: number;
  shadowRx: number;
  shadowRy: number;
}

const HERO_SPRITE_SPEC: SpriteVisualSpec = {
  drawSize: 62,
  visualHeight: 58,
  headOffset: 53,
  shadowRx: 16.5,
  shadowRy: 5.5,
};

const ENEMY_SPRITE_SPECS: Record<EnemyKind, SpriteVisualSpec> = {
  normal_melee: {
    drawSize: 47,
    visualHeight: 44,
    headOffset: 38,
    shadowRx: 13,
    shadowRy: 4.5,
  },
  normal_ranged: {
    drawSize: 47,
    visualHeight: 44,
    headOffset: 38,
    shadowRx: 13,
    shadowRy: 4.5,
  },
  elite: {
    drawSize: 68,
    visualHeight: 64,
    headOffset: 58,
    shadowRx: 19,
    shadowRy: 6.4,
  },
  boss: {
    drawSize: 87,
    visualHeight: 76,
    headOffset: 70,
    shadowRx: 23,
    shadowRy: 7.8,
  },
  great_boss: {
    drawSize: 97,
    visualHeight: 88,
    headOffset: 82,
    shadowRx: 26.5,
    shadowRy: 8.8,
  },
};

const HERO_ROLE_RING_COLORS: Record<
  HeroRole,
  { stroke: string; fill: string; rim: string }
> = {
  tank: {
    stroke: '#2563EB',
    fill: 'rgba(37, 99, 235, 0.20)',
    rim: '#93C5FD',
  },
  healer: {
    stroke: '#10B981',
    fill: 'rgba(16, 185, 129, 0.20)',
    rim: '#6EE7B7',
  },
  dps_melee: {
    stroke: '#DC2626',
    fill: 'rgba(220, 38, 38, 0.20)',
    rim: '#FCA5A5',
  },
  dps_ranged: {
    stroke: '#16A34A',
    fill: 'rgba(22, 163, 74, 0.20)',
    rim: '#86EFAC',
  },
  dps_mage: {
    stroke: '#9333EA',
    fill: 'rgba(147, 51, 234, 0.20)',
    rim: '#D8B4FE',
  },
};

// ============================================================================
// Sprite Preload Cache, Scratch Canvas & Per-Unit Animation State
// ============================================================================

interface CachedSpriteEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

class CelSpriteBank {
  private initialized = false;
  private heroEntries = new Map<string, CachedSpriteEntry>();
  private enemyEntries = new Map<EnemyKind, CachedSpriteEntry>();
  private scratchCanvas: HTMLCanvasElement | null = null;
  private scratchCtx: CanvasRenderingContext2D | null = null;

  public ensurePreloaded(): void {
    if (this.initialized || typeof Image === 'undefined') return;
    this.initialized = true;

    const heroIds = Object.keys(ASSET_PATHS.sprites.heroes) as HeroId[];
    for (let i = 0; i < heroIds.length; i++) {
      const id = heroIds[i];
      const key = `${id}:classic`;
      if (!this.heroEntries.has(key)) {
        this.heroEntries.set(key, this.loadSprite(getHeroSpritePath(id, 'classic')));
      }
    }

    const enemyKinds = Object.keys(ASSET_PATHS.sprites.enemies) as EnemyKind[];
    for (let i = 0; i < enemyKinds.length; i++) {
      const kind = enemyKinds[i];
      this.enemyEntries.set(kind, this.loadSprite(ASSET_PATHS.sprites.enemies[kind]));
    }
  }

  public preloadHeroSkins(skins: Partial<Record<HeroId, HeroSkinId>>): void {
    this.ensurePreloaded();
    if (typeof Image === 'undefined') return;
    const entries = Object.entries(skins) as Array<[HeroId, HeroSkinId | undefined]>;
    for (let i = 0; i < entries.length; i++) {
      const [heroId, skinId] = entries[i];
      if (!skinId) continue;
      const key = `${heroId}:${skinId}`;
      if (!this.heroEntries.has(key)) {
        this.heroEntries.set(key, this.loadSprite(getHeroSpritePath(heroId, skinId)));
      }
    }
  }

  public getHeroSprite(
    heroId: HeroId,
    skinId: HeroSkinId = 'classic',
  ): HTMLImageElement | null {
    this.ensurePreloaded();
    const key = `${heroId}:${skinId}`;
    let entry = this.heroEntries.get(key);
    if (!entry && typeof Image !== 'undefined') {
      entry = this.loadSprite(getHeroSpritePath(heroId, skinId));
      this.heroEntries.set(key, entry);
    }
    if (entry && entry.loaded && !entry.failed && entry.img.naturalWidth > 0) {
      return entry.img;
    }
    if (skinId !== 'classic') {
      const fallback = this.heroEntries.get(`${heroId}:classic`);
      if (
        fallback &&
        fallback.loaded &&
        !fallback.failed &&
        fallback.img.naturalWidth > 0
      ) {
        return fallback.img;
      }
    }
    return null;
  }

  public getEnemySprite(kind: EnemyKind): HTMLImageElement | null {
    this.ensurePreloaded();
    const entry = this.enemyEntries.get(kind);
    if (!entry || !entry.loaded || entry.failed || entry.img.naturalWidth <= 0) {
      return null;
    }
    return entry.img;
  }

  /**
   * Renders a silhouette-accurate pure-white hit-flash overlay into the shared
   * 256×256 offscreen scratch canvas using `source-atop` (never a square box).
   */
  public renderHitFlash(
    sprite: HTMLImageElement,
    flashAlpha: number,
  ): HTMLCanvasElement | HTMLImageElement {
    const scratch = this.getScratch();
    if (!scratch) return sprite;
    const { canvas, ctx: sctx } = scratch;
    const alpha = clamp(flashAlpha, 0, 1);

    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);
    sctx.drawImage(sprite, 0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);

    sctx.globalCompositeOperation = 'source-atop';
    sctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    sctx.fillRect(0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);

    sctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  /**
   * Renders a desaturated, dimmed silhouette of a downed hero onto the shared
   * 256×256 scratch canvas while keeping the transparent alpha silhouette spotless.
   */
  public renderDesaturatedDowned(
    sprite: HTMLImageElement,
  ): HTMLCanvasElement | HTMLImageElement {
    const scratch = this.getScratch();
    if (!scratch) return sprite;
    const { canvas, ctx: sctx } = scratch;

    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);
    sctx.drawImage(sprite, 0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);

    sctx.globalCompositeOperation = 'saturation';
    if (sctx.globalCompositeOperation === 'saturation') {
      sctx.fillStyle = '#808080';
      sctx.fillRect(0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);
      sctx.globalCompositeOperation = 'destination-in';
      sctx.drawImage(sprite, 0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);
    }

    sctx.globalCompositeOperation = 'source-atop';
    sctx.fillStyle = 'rgba(30, 36, 54, 0.30)';
    sctx.fillRect(0, 0, SPRITE_SRC_SIZE, SPRITE_SRC_SIZE);

    sctx.globalCompositeOperation = 'source-over';
    return canvas;
  }

  private getScratch(): {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
  } | null {
    if (typeof document === 'undefined') return null;
    if (!this.scratchCanvas) {
      this.scratchCanvas = document.createElement('canvas');
      this.scratchCanvas.width = SPRITE_SRC_SIZE;
      this.scratchCanvas.height = SPRITE_SRC_SIZE;
      this.scratchCtx = this.scratchCanvas.getContext('2d');
    }
    if (!this.scratchCtx) return null;
    return { canvas: this.scratchCanvas, ctx: this.scratchCtx };
  }

  private loadSprite(src: string): CachedSpriteEntry {
    const img = new Image();
    img.decoding = 'async';
    const entry: CachedSpriteEntry = { img, loaded: false, failed: false };
    img.onload = () => {
      entry.loaded = true;
    };
    img.onerror = () => {
      entry.failed = true;
    };
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      entry.loaded = true;
    }
    return entry;
  }
}

const sharedSpriteBank = new CelSpriteBank();

interface UnitAnimMemory {
  facingLeft: boolean;
  prevX: number;
  prevY: number;
  prevTimeSec: number;
  smoothVx: number;
  smoothVy: number;
  smoothSpeed: number;
  stridePhase: number;
}

const unitAnimState = new Map<string, UnitAnimMemory>();

/** Preloads all 10 transparent character & monster PNG sprites cleanly (browser-safe). */
export function ensureCelSpritesPreloaded(): void {
  sharedSpriteBank.ensurePreloaded();
}

/** Preloads equipped hero skin sprites cleanly so combat startup streams them immediately. */
export function ensureHeroSkinsPreloaded(
  skins: Partial<Record<HeroId, HeroSkinId>>,
): void {
  sharedSpriteBank.preloadHeroSkins(skins);
}

/** Resets cached per-unit facing hysteresis and velocity motion state between floors/runs. */
export function resetCelSpriteAnimState(): void {
  unitAnimState.clear();
}

/** Returns vertical offset from unit `pos.y` to the clean clearance point right above a hero's head. */
export function getHeroVisualHeadOffset(hero: CombatHero): number {
  if (sharedSpriteBank.getHeroSprite(hero.id, hero.skinId ?? 'classic')) {
    return HERO_SPRITE_SPEC.headOffset;
  }
  const s = clamp(hero.radius / 15, 0.88, 1.25);
  return 30 * s;
}

/** Returns vertical offset from unit `pos.y` to the clean clearance point right above an enemy's head/crown. */
export function getEnemyVisualHeadOffset(enemy: CombatEnemy): number {
  if (sharedSpriteBank.getEnemySprite(enemy.kind)) {
    return ENEMY_SPRITE_SPECS[enemy.kind].headOffset;
  }
  const isBoss = enemy.kind === 'boss' || enemy.kind === 'great_boss';
  const isElite = enemy.kind === 'elite';
  return isBoss ? 46 : isElite ? 32 : 24;
}

function updateUnitMotionState(
  key: string,
  x: number,
  y: number,
  facingRad: number,
  timeSec: number,
  seed: number,
  baseStrideRate: number,
): UnitAnimMemory {
  if (unitAnimState.size > 600) {
    unitAnimState.clear();
  }

  const cosFacing = Math.cos(facingRad);
  let rec = unitAnimState.get(key);
  if (!rec) {
    rec = {
      facingLeft: cosFacing < 0,
      prevX: x,
      prevY: y,
      prevTimeSec: timeSec,
      smoothVx: 0,
      smoothVy: 0,
      smoothSpeed: 0,
      stridePhase: seed * 0.06,
    };
    unitAnimState.set(key, rec);
    return rec;
  }

  // Hysteresis band (±0.08) avoids horizontal flip flickering when walking nearly straight N/S
  if (cosFacing < -0.08) {
    rec.facingLeft = true;
  } else if (cosFacing > 0.08) {
    rec.facingLeft = false;
  }

  const dt = timeSec - rec.prevTimeSec;
  if (dt > 0.0005 && dt < 0.25) {
    const instVx = clamp((x - rec.prevX) / dt, -260, 260);
    const instVy = clamp((y - rec.prevY) / dt, -260, 260);
    const alpha = 1 - Math.exp(-dt * 14);
    rec.smoothVx += (instVx - rec.smoothVx) * alpha;
    rec.smoothVy += (instVy - rec.smoothVy) * alpha;
    rec.smoothSpeed = Math.hypot(rec.smoothVx, rec.smoothVy);

    const rate =
      rec.smoothSpeed > 8
        ? clamp(rec.smoothSpeed / 7.5, baseStrideRate * 0.7, baseStrideRate * 1.45)
        : 3.1;
    rec.stridePhase += dt * rate;
    rec.prevX = x;
    rec.prevY = y;
    rec.prevTimeSec = timeSec;
  } else if (dt < -0.05 || dt >= 0.25) {
    rec.smoothVx = 0;
    rec.smoothVy = 0;
    rec.smoothSpeed = 0;
    rec.prevX = x;
    rec.prevY = y;
    rec.prevTimeSec = timeSec;
  }

  return rec;
}

/** Asymmetric punchy attack lunge curve (peaking sharply at 30% of the 0.22s swing). */
function computeAttackSwing(lastAttackAnimSec: number): number {
  if (lastAttackAnimSec >= 0.22) return 0;
  const t = clamp(lastAttackAnimSec / 0.22, 0, 1);
  if (t < 0.3) {
    return Math.sin((t / 0.3) * (Math.PI * 0.5));
  }
  return Math.cos(((t - 0.3) / 0.7) * (Math.PI * 0.5));
}

/**
 * Draws a 2-layer grounded shadow beneath boots:
 * 1) Directional sunlit cast shadow angled toward bottom-right
 * 2) Tight dark ambient-occlusion contact shadow directly under the boots
 */
function drawGroundedShadow(
  ctx: CanvasRenderingContext2D,
  bootY: number,
  rx: number,
  ry: number,
  lungeX: number,
  lungeY: number,
  hopLift: number,
): void {
  const airScale = clamp(1 - hopLift * 0.032, 0.82, 1);
  const airAlpha = clamp(1 - hopLift * 0.045, 0.72, 1);

  // Layer 1: Directional sunlit cast shadow angled toward bottom-right
  ctx.save();
  ctx.translate(lungeX * 0.28 + rx * 0.38, bootY + 2.2 + lungeY * 0.16);
  ctx.rotate(0.18);
  ctx.fillStyle = `rgba(24, 28, 44, ${(0.22 * airAlpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.18 * airScale, ry * 1.04 * airScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Layer 2: Tight dark ambient-occlusion contact shadow directly under boots
  ctx.fillStyle = `rgba(16, 20, 32, ${(0.44 * airAlpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(
    lungeX * 0.35,
    bootY + 0.5 + lungeY * 0.2,
    rx * 0.76 * airScale,
    ry * 0.54 * airScale,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

/** Subtle flat 2.5D role-tinted oval floor indicator ring under hero boots. */
function drawHeroFloorRing(
  ctx: CanvasRenderingContext2D,
  role: HeroRole,
  bootY: number,
  ultReady: boolean,
  phoenixActive: boolean,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const palette = HERO_ROLE_RING_COLORS[role];
  const rx = 19.5;
  const ry = 8.2;

  // Soft tinted floor disc so hero stands out cleanly in dense 100-mob packs
  ctx.fillStyle = palette.fill;
  ctx.beginPath();
  ctx.ellipse(0, bootY + 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dark ink outer hairline for crisp separation on sandstone
  ctx.strokeStyle = 'rgba(30, 36, 54, 0.52)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, bootY + 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Role-colored flat oval ring
  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, bootY + 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Front-arc bright rim highlight for instant readability
  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, bootY + 0.5, rx - 1.2, ry - 0.5, 0, 0.25, Math.PI - 0.25);
  ctx.stroke();

  // Subtle golden ember shimmer during Sylva's Phoenix buff
  if (phoenixActive) {
    const p = reducedMotion ? 0.55 : 0.45 + Math.sin(timeSec * 8) * 0.2;
    ctx.strokeStyle = `rgba(251, 146, 60, ${p.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, bootY + 0.5, rx + 2.8, ry + 1.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Gleaming golden outer floor halo when Ultimate is ready
  if (ultReady) {
    const pulse = reducedMotion ? 1 : 0.92 + Math.sin(timeSec * 6.5) * 0.08;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, bootY + 0.5, (rx + 4) * pulse, (ry + 1.8) * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, bootY + 0.5, (rx + 2) * pulse, (ry + 0.9) * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Rotating golden rune floor ring underneath Elite monsters. */
function drawEliteFloorRing(
  ctx: CanvasRenderingContext2D,
  bootY: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const rot = reducedMotion ? 0 : timeSec * 1.25;
  const ringR = 23.5;

  ctx.save();
  ctx.translate(0, bootY + 0.5);
  ctx.scale(1, 0.44);

  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, ringR + 6);
  glow.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  glow.addColorStop(0.75, 'rgba(217, 119, 6, 0.14)');
  glow.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(30, 36, 54, 0.5)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 3 rotating golden rune arcs + outer notch ticks
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const a = rot + (k * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 3.4, a, a + 0.9);
    ctx.stroke();

    const mid = a + 0.45;
    ctx.beginPath();
    ctx.moveTo(Math.cos(mid) * (ringR - 3.2), Math.sin(mid) * (ringR - 3.2));
    ctx.lineTo(Math.cos(mid) * (ringR + 1), Math.sin(mid) * (ringR + 1));
    ctx.stroke();
  }

  ctx.restore();
}

/** Pulsing crimson-gold dread floor ring underneath Boss & Great Boss encounters. */
function drawBossFloorRing(
  ctx: CanvasRenderingContext2D,
  bootY: number,
  isGreatBoss: boolean,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const rot = reducedMotion ? 0 : timeSec * 0.92;
  const pulse = reducedMotion ? 1 : 0.95 + Math.sin(timeSec * 4.2) * 0.05;
  const ringR = (isGreatBoss ? 33 : 28.5) * pulse;

  ctx.save();
  ctx.translate(0, bootY + 0.5);
  ctx.scale(1, 0.44);

  const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, ringR + 11);
  aura.addColorStop(
    0,
    isGreatBoss ? 'rgba(190, 24, 93, 0.34)' : 'rgba(220, 38, 38, 0.30)',
  );
  aura.addColorStop(0.65, 'rgba(217, 119, 6, 0.22)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(30, 36, 54, 0.58)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isGreatBoss ? '#BE185D' : '#DC2626';
  ctx.lineWidth = 3.1;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 4 rotating gilded dread rune arcs
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const a = rot + (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 4.4, a, a + 0.85);
    ctx.stroke();
  }

  // Extra counter-rotating sovereign outer rune glyphs for Great Boss
  if (isGreatBoss) {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      const a = -rot * 0.75 + (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 8.5, a, a + 0.36);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Helper: checks if hero has an active shield with a specific sourceTag. */
function hasHeroShieldTag(hero: CombatHero, tag: string): boolean {
  for (let i = 0; i < hero.statuses.length; i++) {
    const s = hero.statuses[i];
    if (s.type === 'shield' && s.value > 0.1 && s.sourceTag === tag) {
      return true;
    }
  }
  return false;
}

/** Helper: crisp 4-point flat cel-shaded star path. */
function drawCelFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Renders a flat matte cel-shaded cyan Shield Dome cleanly enclosing a sprite (zero plastic glare). */
function drawCelShieldDome(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  domeR: number,
  shieldRatio: number,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(56, 189, 248, ${(0.13 + shieldRatio * 0.11).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(cx, cy, domeR, 0, Math.PI * 2);
  ctx.stroke();

  // Matte banded inner cel rune arcs (no plastic mirror highlight)
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, domeR - 2.6, -Math.PI * 0.82, -Math.PI * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, domeR - 2.6, Math.PI * 0.18, Math.PI * 0.58);
  ctx.stroke();
  ctx.restore();
}

/** Shimmering violet-cyan hexagonal cel-shaded rune bubble for Morgana's Aether Bubble. */
function drawAetherBubbleDome(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  domeR: number,
  shieldRatio: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const rot = reducedMotion ? 0 : timeSec * 0.65;

  ctx.save();
  ctx.translate(cx, cy);

  // Matte violet-cyan arcane barrier fill
  ctx.fillStyle = `rgba(139, 92, 246, ${(0.14 + shieldRatio * 0.1).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.fill();

  // Faceted hexagonal cel-shaded rune lattice clipped cleanly inside the bubble
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, domeR - 1.5, 0, Math.PI * 2);
  ctx.clip();

  ctx.rotate(rot * 0.35);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.56)';
  ctx.lineWidth = 1.3;
  // Inner hexagon
  const hexR = domeR * 0.48;
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const px = Math.cos(a) * hexR;
    const py = Math.sin(a) * hexR;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Radial hexagon struts extending to dome perimeter
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * hexR, Math.sin(a) * hexR);
    ctx.lineTo(Math.cos(a) * domeR * 1.05, Math.sin(a) * domeR * 1.05);
    ctx.stroke();
  }
  ctx.restore();

  // Crisp #1E2436 outer ink + violet-cyan dual rim
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#7C3AED';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, domeR - 2.4, rot, rot + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3 Tiny orbiting cyan-violet rune diamonds along the rim
  for (let k = 0; k < 3; k++) {
    const a = rot + (k * Math.PI * 2) / 3;
    const px = Math.cos(a) * domeR;
    const py = Math.sin(a) * domeR;
    ctx.fillStyle = k % 2 === 0 ? '#38BDF8' : '#E879F9';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, py - 3.2);
    ctx.lineTo(px + 2.6, py);
    ctx.lineTo(px, py + 3.2);
    ctx.lineTo(px - 2.6, py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/** Warm golden sunlit halo dome for Lyra's Protective Halo, Sacred Dawn, and Guardian Angel. */
function drawGoldenHaloDome(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  domeR: number,
  shieldRatio: number,
  isGuardianAngel: boolean,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const rot = reducedMotion ? 0 : timeSec * 0.55;

  ctx.save();
  ctx.translate(cx, cy);

  // Warm sunlit matte gold barrier fill
  ctx.fillStyle = `rgba(251, 191, 36, ${(0.14 + shieldRatio * 0.12).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp #1E2436 outer ink + rich amber-gold & sunlit cream double rim
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(0, 0, domeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, domeR - 2.4, 0, Math.PI * 2);
  ctx.stroke();

  // 4 Orbiting sunlit golden diamond/cross accents around perimeter
  for (let k = 0; k < 4; k++) {
    const a = rot + (k * Math.PI) / 2;
    const px = Math.cos(a) * domeR;
    const py = Math.sin(a) * domeR;
    ctx.fillStyle = k % 2 === 0 ? '#FEF08A' : '#F59E0B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.2;
    drawCelFourPointStar(ctx, px, py, 4.4, 1.7);
    ctx.fill();
    ctx.stroke();
  }

  // Twin miniature golden seraph wing crests at top of dome for Guardian Angel death-save
  if (isGuardianAngel) {
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * 4, -domeR + 1);
      ctx.scale(side, 1);
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.quadraticCurveTo(9, -8, 17, -6);
      ctx.lineTo(11, 1);
      ctx.lineTo(13, 3);
      ctx.quadraticCurveTo(6, 5, 0, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

/** Dispatches the right cel-shaded shield visual for any hero's active shield tags. */
function drawHeroShieldOverlay(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
  cx: number,
  cy: number,
  domeR: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const shieldRatio = clamp(hero.shield / Math.max(1, hero.maxHp * 0.5), 0.3, 1);
  const hasGuardianAngel = hasHeroShieldTag(hero, 'guardian_angel_shield');
  const hasAetherBubble = hasHeroShieldTag(hero, 'aether_bubble');
  const hasGoldenHalo =
    hasGuardianAngel ||
    hasHeroShieldTag(hero, 'protective_halo') ||
    hasHeroShieldTag(hero, 'sacred_dawn_shield');

  if (hasGuardianAngel) {
    drawGoldenHaloDome(ctx, cx, cy, domeR, shieldRatio, true, timeSec, reducedMotion);
  } else if (hasAetherBubble) {
    drawAetherBubbleDome(ctx, cx, cy, domeR, shieldRatio, timeSec, reducedMotion);
    if (hasGoldenHalo) {
      // Secondary warm sunlit halo ring when both Aether Bubble & Protective Halo are active
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, domeR + 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  } else if (hasGoldenHalo) {
    drawGoldenHaloDome(ctx, cx, cy, domeR, shieldRatio, false, timeSec, reducedMotion);
  } else {
    drawCelShieldDome(ctx, cx, cy, domeR, shieldRatio);
  }
}

/** 2.5D orbiting emerald & sunlit-gold prayer motes for any hero with active HoT. */
function drawHotPrayerMotes(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  timeSec: number,
  reducedMotion: boolean,
  layer: 'back' | 'front',
): void {
  const baseSpin = reducedMotion ? 0.5 : timeSec * 2.4;
  for (let k = 0; k < 3; k++) {
    const a = baseSpin + (k * Math.PI * 2) / 3;
    const depthSin = Math.sin(a);
    if (layer === 'back' && depthSin >= 0) continue;
    if (layer === 'front' && depthSin < 0) continue;

    const bob = reducedMotion ? 0 : Math.sin(timeSec * 4.5 + k * 2.1) * 2.8;
    const mx = cx + Math.cos(a) * rx;
    const my = cy + depthSin * ry + bob;
    const r = k === 0 ? 3.8 : 3.2;

    ctx.save();
    ctx.fillStyle = k % 2 === 0 ? '#34D399' : '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.3;
    drawCelFourPointStar(ctx, mx, my, r * 1.35, r * 0.52);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(mx, my, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Steady rotating golden-amber Discipline Sun-Ring aura behind Lyra while Atonement is active. */
function drawLyraAtonementAura(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const rot = reducedMotion ? 0 : timeSec * 1.15;

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle warm amber-rose flat matte glow disc
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rot);

  // Outer cel-inked Discipline Sun-Ring
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // 8 Sun-ray spikes around the Discipline ring
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const isMajor = k % 2 === 0;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = isMajor ? '#FEF08A' : '#FB7185';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(radius - 1, isMajor ? -3.0 : -2.0);
    ctx.lineTo(radius + (isMajor ? 6.5 : 4.2), 0);
    ctx.lineTo(radius - 1, isMajor ? 3.0 : 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Inner counter-accent ring
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

/** Resolves Morgana's active cast elemental tint (Arcane violet, Pyro orange-gold, or Chrono cyan-gold). */
function resolveMorganaCastPalette(hero: CombatHero): {
  outer: string;
  inner: string;
  ring: string;
} {
  const isUlt = hero.lastUltAnimSec < 0.9;
  const justSkill2 =
    hero.skill2MaxCooldownSec > 0 &&
    hero.skill2MaxCooldownSec - hero.skill2CooldownSec < 0.55 &&
    hero.skill2CooldownSec > 0.5;
  const justSkill1 =
    hero.skill1MaxCooldownSec > 0 &&
    hero.skill1MaxCooldownSec - hero.skill1CooldownSec < 0.55 &&
    hero.skill1CooldownSec > 0.5;

  const isChronoUlt = isUlt && hero.activeBranch === 'B' && (hero.stats.talentRanks['mor_b_4'] ?? 0) > 0;
  const isStasisCast = justSkill2 && hero.activeBranch === 'B' && (hero.stats.talentRanks['mor_b_2'] ?? 0) > 0;

  if (isChronoUlt || isStasisCast) {
    return { outer: '#06B6D4', inner: '#FEF08A', ring: '#38BDF8' };
  }
  if (isUlt || justSkill1 || justSkill2) {
    return { outer: '#EA580C', inner: '#FEF08A', ring: '#F97316' };
  }
  return { outer: '#A855F7', inner: '#FAF5FF', ring: '#E879F9' };
}

/** Back-layer luminous halo/aura cues when Morgana or Lyra is casting. */
function drawCasterHealerCastBack(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
  cx: number,
  bootY: number,
  visualHeight: number,
  flipX: number,
  castPulse: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  if (hero.id === 'lyra') {
    // Steady Discipline Sun-Ring aura whenever Atonement is active
    const hasAtonement = hero.statuses.some((s) => s.type === 'atonement');
    if (hasAtonement) {
      drawLyraAtonementAura(
        ctx,
        cx,
        bootY - visualHeight * 0.56,
        24,
        timeSec,
        reducedMotion,
      );
    }

    // Glowing luminous golden halo behind Lyra's head & sunlit ground shimmer on cast
    if (castPulse > 0.04) {
      const haloX = cx - flipX * 2;
      const haloY = bootY - visualHeight * 0.78;
      const r = 13 + castPulse * 9;

      ctx.save();
      ctx.globalAlpha = clamp(castPulse * 0.95, 0, 1);

      // Sunlit golden radial glow behind her head crown
      const glow = ctx.createRadialGradient(haloX, haloY, 2, haloX, haloY, r * 1.45);
      glow.addColorStop(0, 'rgba(255, 253, 240, 0.85)');
      glow.addColorStop(0.55, 'rgba(253, 224, 71, 0.45)');
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(haloX, haloY, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Crisp cel-inked sunlit halo ring expanding behind head
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(haloX, haloY, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(haloX, haloY, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  if (hero.id === 'morgana' && castPulse > 0.04) {
    const pal = resolveMorganaCastPalette(hero);
    const haloY = bootY - visualHeight * 0.56;
    const r = 17 + castPulse * 7;
    const rot = reducedMotion ? 0 : timeSec * 2.6;

    ctx.save();
    ctx.translate(cx, haloY);
    ctx.globalAlpha = clamp(castPulse * 0.82, 0, 1);
    ctx.rotate(rot);

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

/** Front-layer staff-orb / staff-crest starburst flares when Morgana or Lyra casts. */
function drawCasterHealerCastFront(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
  cx: number,
  spriteBootY: number,
  flipX: number,
  castPulse: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  if (castPulse <= 0.04) return;

  if (hero.id === 'morgana') {
    const pal = resolveMorganaCastPalette(hero);
    const orbX = cx + flipX * 19.5;
    const orbY = spriteBootY - 39;
    const starR = 7 + castPulse * 8.5;

    ctx.save();
    ctx.translate(orbX, orbY);
    ctx.globalAlpha = clamp(castPulse, 0, 1);

    // Expanding elemental ring around outstretched hand orb
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 + (1 - castPulse) * 9, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.outer;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5 + (1 - castPulse) * 9, 0, Math.PI * 2);
    ctx.stroke();

    // Inked 4-point elemental flare star
    ctx.rotate(reducedMotion ? 0 : timeSec * 4.2);
    ctx.fillStyle = pal.outer;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    drawCelFourPointStar(ctx, 0, 0, starR, starR * 0.32);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.inner;
    drawCelFourPointStar(ctx, 0, 0, starR * 0.54, starR * 0.18);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (hero.id === 'lyra') {
    const crestX = cx + flipX * 14;
    const crestY = spriteBootY - 48;
    const starR = 7.5 + castPulse * 9.5;

    ctx.save();
    ctx.translate(crestX, crestY);
    ctx.globalAlpha = clamp(castPulse, 0, 1);

    // Sunlit halo ring at Lyra's staff finial
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, 6 + (1 - castPulse) * 9.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, 6 + (1 - castPulse) * 9.5, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp inked golden-cream staff-crest starburst
    ctx.rotate(reducedMotion ? 0 : timeSec * 3.5);
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    drawCelFourPointStar(ctx, 0, 0, starR, starR * 0.3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(0, 0, starR * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Rich flickering cel-shaded flame wisps on burning enemies (scaled cleanly for mobs vs bosses). */
function drawEnemyBurnWisps(
  ctx: CanvasRenderingContext2D,
  cx: number,
  spriteBootY: number,
  visualHeight: number,
  isLarge: boolean,
  timeSec: number,
  seed: number,
  reducedMotion: boolean,
): void {
  const count = isLarge ? 3 : 2;
  const spreadX = isLarge ? 14 : 9.5;

  ctx.save();
  for (let k = 0; k < count; k++) {
    const frac = count === 2 ? (k === 0 ? -1 : 1) : k - 1;
    const phase = timeSec * 10.5 + seed * 0.13 + k * 2.1;
    const flicker = reducedMotion ? 1 : 0.82 + Math.sin(phase) * 0.24;
    const sway = reducedMotion ? 0 : Math.cos(phase * 0.9) * 2.6;

    const fx = cx + frac * spreadX;
    const fy = spriteBootY - visualHeight * (k === 1 && isLarge ? 0.56 : 0.28);
    const h = (isLarge ? 16 : 11.5) * flicker;
    const w = (isLarge ? 5.2 : 3.9) * (0.9 + flicker * 0.1);

    ctx.fillStyle = k % 2 === 0 ? '#EA580C' : '#DC2626';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx - w * 1.15, fy - h * 0.36, fx + sway, fy - h);
    ctx.quadraticCurveTo(fx + w * 1.15, fy - h * 0.36, fx, fy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(fx, fy - 0.8);
    ctx.quadraticCurveTo(fx - w * 0.58, fy - h * 0.25, fx + sway * 0.5, fy - h * 0.56);
    ctx.quadraticCurveTo(fx + w * 0.58, fy - h * 0.25, fx, fy - 0.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Subtle dark-violet/crimson cursed diamond flare at Bone Acolyte's staff crystal on cast. */
function drawBoneAcolyteCastFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pulse: number,
): void {
  if (pulse <= 0.05) return;
  const r = 5 + pulse * 6.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = clamp(pulse, 0, 1);

  ctx.fillStyle = '#9333EA';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.4;
  drawCelFourPointStar(ctx, 0, 0, r, r * 0.34);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F5D0FE';
  drawCelFourPointStar(ctx, 0, 0, r * 0.48, r * 0.16);
  ctx.fill();
  ctx.restore();
}

/** Back/front 2.5D steel cyclone ring overlay for Kael's Whirlwind / Endless Storm. */
function drawWhirlwindCycloneLayer(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  timeSec: number,
  reducedMotion: boolean,
  layer: 'back' | 'front',
): void {
  const spin = reducedMotion ? 0.35 : timeSec * 16.5;
  const sweepR = 32;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.48);

  if (layer === 'back') {
    // Soft translucent steel vortex floor/back swirl behind Kael
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.48)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, sweepR * 0.94, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, sweepR * 0.76, Math.PI + 0.2, Math.PI * 2 - 0.2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Front crisp steel + crimson + gold cyclone blade smears
  ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    const a0 = spin + k * Math.PI;

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 8.2;
    ctx.beginPath();
    ctx.arc(0, 0, sweepR, a0, a0 + Math.PI * 0.76);
    ctx.stroke();

    ctx.strokeStyle = k === 0 ? '#E2E8F0' : '#EF4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, sweepR, a0, a0 + Math.PI * 0.76);
    ctx.stroke();

    ctx.strokeStyle = k === 0 ? '#FFFFFF' : '#FBBF24';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, sweepR - 2.4, a0 + 0.14, a0 + Math.PI * 0.66);
    ctx.stroke();
  }

  // Inner rapid steel wind ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, sweepR * 0.68, -spin * 0.8, -spin * 0.8 + Math.PI * 0.85);
  ctx.stroke();

  ctx.restore();
}

export type CelParticleKind =
  | 'star_spark'
  | 'smoke_puff'
  | 'loot_sparkle'
  | 'ember'
  | 'heal_plus';

export interface CelParticle {
  kind: CelParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  shadeColor?: string;
  rotation: number;
  vRot: number;
  elapsedSec: number;
  durationSec: number;
}

export interface CelSlashSmear {
  x: number;
  y: number;
  angleRad: number;
  radius: number;
  arcSpan: number;
  color: string;
  highlightColor: string;
  elapsedSec: number;
  durationSec: number;
  flip: 1 | -1;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/**
 * Helper: fills a circle with cel base + hard darker shade crescent + specular dot + ink outline.
 */
function drawCelSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  base: string,
  shade: string,
  inkWidth = 2,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Hard cel-shaded bottom-right shadow band
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.arc(x + r * 0.28, y + r * 0.34, r * 0.96, 0, Math.PI * 2);
  ctx.fill();
  // Re-cut top-left bright sunlit body so shadow is a crisp crescent
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.arc(x - r * 0.2, y - r * 0.24, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
  // Crisp white specular rim highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.36, r * 0.26, r * 0.14, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkWidth;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws articulated chibi walking boots oscillating smoothly in stride.
 */
function drawStrideBoots(
  ctx: CanvasRenderingContext2D,
  stridePhase: number,
  scale: number,
  bootColor: string,
  bootShade: string,
  reducedMotion: boolean,
): void {
  const leftSwing = reducedMotion ? 0 : Math.sin(stridePhase) * 3.2 * scale;
  const rightSwing = reducedMotion ? 0 : -Math.sin(stridePhase) * 3.2 * scale;
  const leftLift = reducedMotion ? 0 : Math.max(0, Math.cos(stridePhase)) * 1.8 * scale;
  const rightLift = reducedMotion ? 0 : Math.max(0, -Math.cos(stridePhase)) * 1.8 * scale;

  const drawBoot = (bx: number, by: number) => {
    ctx.fillStyle = bootShade;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx, by, 4.4 * scale, 3.1 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bootColor;
    ctx.beginPath();
    ctx.ellipse(bx - 0.5 * scale, by - 0.7 * scale, 3.1 * scale, 1.8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawBoot(-4.4 * scale + leftSwing * 0.45, 11.2 * scale - leftLift);
  drawBoot(4.4 * scale + rightSwing * 0.45, 11.2 * scale - rightLift);
}

/**
 * Draws an expressive chibi RPG head with 2-tone skin cel shading and anime/comic eyes.
 */
function drawHeroHead(
  ctx: CanvasRenderingContext2D,
  scale: number,
  eyeColor: string,
  skinBase = '#FFE4C7',
  skinShade = '#E8BE96',
): void {
  const hy = -9.5 * scale;
  const hr = 7.4 * scale;
  drawCelSphere(ctx, 0, hy, hr, skinBase, skinShade, 2.1);

  // Expressive eyes shifted slightly toward right (facing side; mirrored when facing left)
  const eyeY = hy + 0.6 * scale;
  for (const ex of [0.2 * scale, 4.3 * scale]) {
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 1.45 * scale, 1.85 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(ex, eyeY + 0.35 * scale, 0.85 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 0.45 * scale, eyeY - 0.55 * scale, 0.58 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle rosy cel cheek highlight
  ctx.fillStyle = 'rgba(244, 114, 182, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-1.4 * scale, eyeY + 2.3 * scale, 1.4 * scale, 0.8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// 1. 2.5D Full-Body Cel-Shaded Heroes (Transparent PNG + Procedural Fallback)
// ============================================================================

export function drawCelHero(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const sprite = sharedSpriteBank.getHeroSprite(hero.id, hero.skinId ?? 'classic');
  if (!sprite) {
    drawProceduralCelHero(ctx, hero, timeSec, reducedMotion);
    return;
  }

  const spec = HERO_SPRITE_SPEC;
  const bootY = SPRITE_BOOT_OFFSET_Y;
  const seed = hashId(hero.id);
  const motion = updateUnitMotionState(
    `hero:${hero.id}`,
    hero.pos.x,
    hero.pos.y,
    hero.facingRad,
    timeSec,
    seed,
    8.6,
  );
  const flipX = motion.facingLeft ? -1 : 1;

  // Living motion: stride bob, idle breath, squash & stretch, velocity tilt
  const moveFactor = reducedMotion ? 0 : clamp(motion.smoothSpeed / 52, 0, 1);
  const hopWave = Math.abs(Math.sin(motion.stridePhase));
  const strideHop = reducedMotion ? 0 : hopWave * 3.4 * moveFactor;
  const idleBreath = reducedMotion
    ? 0
    : Math.sin(timeSec * 3.4 + seed * 0.07) * 0.024 * (1 - moveFactor * 0.65);

  // Snappy forward attack lunge on lastAttackAnimSec < 0.22
  const attackSwing = computeAttackSwing(hero.lastAttackAnimSec);
  const isCasterOrHealer = hero.id === 'morgana' || hero.id === 'lyra';
  const ultCastPulse = hero.lastUltAnimSec < 0.88 ? Math.sin((1 - hero.lastUltAnimSec / 0.88) * Math.PI * 0.85) : 0;
  const atkCastPulse = hero.lastAttackAnimSec < 0.36 ? Math.sin((1 - hero.lastAttackAnimSec / 0.36) * Math.PI * 0.85) : 0;
  const castPulse = isCasterOrHealer ? Math.max(ultCastPulse, atkCastPulse) : 0;
  const castLift =
    reducedMotion || !isCasterOrHealer
      ? 0
      : castPulse * (hero.lastUltAnimSec < 0.88 ? 6.0 : hero.id === 'morgana' ? 3.4 : 2.8) +
        (hero.id === 'morgana' ? (0.5 + 0.5 * Math.sin(timeSec * 3.6)) * 1.4 : 0);
  const totalLift = strideHop + castLift;

  const lungeDist = reducedMotion ? 0 : attackSwing * (isCasterOrHealer ? 4.4 : 7.2);

  // Crisp silhouette hit-flash & brief recoil on lastHitAnimSec < 0.14
  const hitT = hero.lastHitAnimSec < 0.14 ? 1 - hero.lastHitAnimSec / 0.14 : 0;
  const recoilDist = reducedMotion ? 0 : -hitT * 3.8;

  const lungeX = Math.cos(hero.facingRad) * (lungeDist + recoilDist);
  const lungeY = Math.sin(hero.facingRad) * (lungeDist + recoilDist);

  // Squash & stretch anchored at boots
  const walkStretch = reducedMotion ? 0 : (hopWave - 0.38) * 0.065 * moveFactor;
  const scaleX = reducedMotion
    ? 1
    : 1 - idleBreath * 0.75 - walkStretch * 0.85 + attackSwing * 0.10 + hitT * 0.07;
  const scaleY = reducedMotion
    ? 1
    : 1 + idleBreath + walkStretch - attackSwing * 0.07 - hitT * 0.07;

  // Velocity lean + rhythmic stride sway + snappy attack lean + knockback recoil tilt
  const velTilt = reducedMotion ? 0 : clamp(motion.smoothVx / 260, -0.11, 0.11);
  const strideSway = reducedMotion ? 0 : Math.cos(motion.stridePhase) * 0.042 * moveFactor;
  const attackTilt = reducedMotion ? 0 : flipX * attackSwing * (isCasterOrHealer ? 0.07 : 0.13);
  const hitTilt = reducedMotion ? 0 : -flipX * hitT * 0.10;
  const totalTilt = velTilt + strideSway + attackTilt + hitTilt;

  const hasHot = hero.statuses.some((s) => s.type === 'hot');

  ctx.save();
  ctx.translate(hero.pos.x, hero.pos.y);

  // 1. Subtle flat 2.5D role-tinted oval floor ring UNDER boots
  drawHeroFloorRing(
    ctx,
    hero.role,
    bootY,
    hero.energy >= hero.maxEnergy,
    hero.phoenixBuffSec > 0,
    timeSec,
    reducedMotion,
  );

  // 2. 2-layer grounded shadow (sunlit cast shadow + tight AO contact shadow)
  drawGroundedShadow(
    ctx,
    bootY,
    spec.shadowRx,
    spec.shadowRy,
    lungeX,
    lungeY,
    totalLift,
  );

  // 3. Ultimate burst golden shockwave ring expanding from boots
  if (hero.lastUltAnimSec < 0.85) {
    const up = clamp(hero.lastUltAnimSec / 0.85, 0, 1);
    const ringRx = 20 + up * 54;
    const ringRy = ringRx * 0.46;
    const alpha = (1 - up) * 0.92;
    ctx.strokeStyle = `rgba(217, 119, 6, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 4.5 * (1 - up * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, bootY, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, bootY, ringRx * 0.78, ringRy * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Back layer of Kael's Whirlwind steel cyclone, HoT prayer motes & Caster/Healer halos behind sprite
  if (hero.whirlwindChannelSec > 0) {
    drawWhirlwindCycloneLayer(
      ctx,
      lungeX,
      bootY + lungeY - spec.visualHeight * 0.36,
      timeSec,
      reducedMotion,
      'back',
    );
  }
  if (isCasterOrHealer) {
    drawCasterHealerCastBack(
      ctx,
      hero,
      lungeX,
      bootY + lungeY - totalLift,
      spec.visualHeight,
      flipX,
      castPulse,
      timeSec,
      reducedMotion,
    );
  }
  if (hasHot) {
    drawHotPrayerMotes(
      ctx,
      lungeX,
      bootY + lungeY - totalLift - spec.visualHeight * 0.42,
      21,
      7.5,
      timeSec,
      reducedMotion,
      'back',
    );
  }

  // 5. Full-body transparent cel-shaded PNG sprite (with silhouette-accurate white hit-flash)
  const spriteSource =
    hitT > 0.03 ? sharedSpriteBank.renderHitFlash(sprite, hitT * 0.88) : sprite;

  ctx.save();
  ctx.translate(lungeX, bootY + lungeY - totalLift);
  if (totalTilt !== 0) {
    ctx.rotate(totalTilt);
  }
  ctx.scale(flipX * scaleX, scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    spriteSource,
    -spec.drawSize * 0.5,
    -spec.drawSize * SPRITE_BOOT_RATIO,
    spec.drawSize,
    spec.drawSize,
  );
  ctx.restore();

  // 6. Front layer of Kael's Whirlwind, Caster/Healer staff-orb flares & HoT prayer motes
  if (hero.whirlwindChannelSec > 0) {
    drawWhirlwindCycloneLayer(
      ctx,
      lungeX,
      bootY + lungeY - spec.visualHeight * 0.36,
      timeSec,
      reducedMotion,
      'front',
    );
  }
  if (isCasterOrHealer) {
    drawCasterHealerCastFront(
      ctx,
      hero,
      lungeX,
      bootY + lungeY - totalLift,
      flipX,
      castPulse,
      timeSec,
      reducedMotion,
    );
  }
  if (hasHot) {
    drawHotPrayerMotes(
      ctx,
      lungeX,
      bootY + lungeY - totalLift - spec.visualHeight * 0.42,
      21,
      7.5,
      timeSec,
      reducedMotion,
      'front',
    );
  }

  // 7. Distinct cel-shaded Shield domes (Aether Bubble, Protective Halo/Sacred Dawn/Guardian Angel, or Cyan)
  if (hero.shield > 0) {
    drawHeroShieldOverlay(
      ctx,
      hero,
      lungeX,
      bootY + lungeY - totalLift - spec.visualHeight * 0.46,
      spec.visualHeight * 0.52,
      timeSec,
      reducedMotion,
    );
  }

  ctx.restore();
}

function drawProceduralCelHero(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const s = clamp(hero.radius / 15, 0.88, 1.25);
  const seed = hashId(hero.id);
  const stridePhase = timeSec * 8.4 + seed * 0.05;
  const bounce = reducedMotion ? 0 : Math.abs(Math.sin(stridePhase)) * 2.2 * s;
  const facingLeft = Math.cos(hero.facingRad) < 0;
  const flipX = facingLeft ? -1 : 1;

  // Dynamic attack lunge + hit recoil
  const attackT = hero.lastAttackAnimSec < 0.24 ? hero.lastAttackAnimSec / 0.24 : 1;
  const attackSwing = attackT < 1 ? Math.sin(attackT * Math.PI) : 0;
  const lungeDist = reducedMotion ? 0 : attackSwing * 5.2 * s;

  const hitT = hero.lastHitAnimSec < 0.14 ? 1 - hero.lastHitAnimSec / 0.14 : 0;
  const recoilDist = reducedMotion ? 0 : -hitT * 3.2 * s;

  const lungeX = Math.cos(hero.facingRad) * (lungeDist + recoilDist);
  const lungeY = Math.sin(hero.facingRad) * (lungeDist + recoilDist);

  // Subtle squash & stretch during attack/walk
  const scaleX = reducedMotion ? 1 : 1 + attackSwing * 0.09 - (bounce / (18 * s));
  const scaleY = reducedMotion ? 1 : 1 - attackSwing * 0.07 + (bounce / (18 * s));

  ctx.save();
  ctx.translate(hero.pos.x, hero.pos.y);

  // Ground contact shadow ellipse
  ctx.fillStyle = 'rgba(30, 36, 54, 0.28)';
  ctx.beginPath();
  ctx.ellipse(
    lungeX * 0.35,
    13.5 * s,
    14.5 * s * (1 - bounce * 0.03),
    6 * s * (1 - bounce * 0.03),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Ultimate burst golden shockwave ring
  if (hero.lastUltAnimSec < 0.85) {
    const up = clamp(hero.lastUltAnimSec / 0.85, 0, 1);
    const ringR = 16 * s + up * 48;
    const alpha = (1 - up) * 0.92;
    ctx.strokeStyle = `rgba(217, 119, 6, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 4.5 * (1 - up * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(254, 240, 138, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR * 0.78, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Kael 360° Whirlwind / Endless Storm cel-shaded spinning blade cyclone
  if (hero.whirlwindChannelSec > 0) {
    const spin = reducedMotion ? 0 : timeSec * 16;
    const sweepR = 26 * s;
    for (let k = 0; k < 2; k++) {
      const a0 = spin + k * Math.PI;
      ctx.save();
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2 * s, sweepR, a0, a0 + Math.PI * 0.75);
      ctx.stroke();

      ctx.strokeStyle = k === 0 ? '#EF4444' : '#FBBF24';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 2 * s, sweepR, a0, a0 + Math.PI * 0.75);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 2 * s, sweepR - 2, a0 + 0.15, a0 + Math.PI * 0.65);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Ready-for-Ultimate gleaming golden floor halo
  if (hero.energy >= hero.maxEnergy) {
    const pulse = reducedMotion ? 1 : 0.85 + Math.sin(timeSec * 6.5) * 0.15;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 11 * s, 17 * s * pulse, 8 * s * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 11 * s, 14.5 * s * pulse, 6.6 * s * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Articulated character body transform
  ctx.save();
  ctx.translate(lungeX, lungeY - bounce);
  ctx.scale(flipX * scaleX, scaleY);

  drawHeroBodyById(ctx, hero.id, hero.role, s, stridePhase, attackSwing, timeSec, reducedMotion);

  ctx.restore();

  // Directional weapon & attack arc aimed at exact facingRad
  ctx.save();
  ctx.translate(lungeX, lungeY - bounce - 1 * s);
  ctx.rotate(hero.facingRad);
  drawHeroDirectionalWeapon(
    ctx,
    hero.id,
    hero.role,
    s,
    attackSwing,
    hero.phoenixBuffSec > 0,
    timeSec,
    reducedMotion,
  );
  ctx.restore();

  // Pure-white cel hit flash overlay
  if (hitT > 0.05) {
    ctx.save();
    ctx.globalAlpha = hitT * 0.78;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(lungeX, lungeY - bounce - 2 * s, 13 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Lyra steady Discipline Sun-Ring aura while Atonement is active (procedural fallback)
  if (hero.id === 'lyra' && hero.statuses.some((st) => st.type === 'atonement')) {
    drawLyraAtonementAura(ctx, lungeX, lungeY - bounce - 2 * s, 21 * s, timeSec, reducedMotion);
  }

  // Orbiting cel-shaded emerald/gold HoT prayer motes (procedural fallback)
  if (hero.statuses.some((st) => st.type === 'hot')) {
    drawHotPrayerMotes(
      ctx,
      lungeX,
      lungeY - bounce - 1 * s,
      19 * s,
      7 * s,
      timeSec,
      reducedMotion,
      'front',
    );
  }

  // Distinct cel-shaded Shield dome when hero.shield > 0 (Aether Bubble, Protective Halo, or Cyan)
  if (hero.shield > 0) {
    drawHeroShieldOverlay(
      ctx,
      hero,
      lungeX,
      lungeY - bounce - 1 * s,
      20 * s,
      timeSec,
      reducedMotion,
    );
  }

  ctx.restore();
}

function drawHeroBodyById(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  role: HeroRole,
  s: number,
  stridePhase: number,
  attackSwing: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const wave = reducedMotion ? 0 : Math.sin(timeSec * 6.5) * 2.5 * s;

  if (heroId === 'valeria' || role === 'tank') {
    // 1. Fluttering Royal-Blue Cape behind
    ctx.fillStyle = '#1D4ED8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * s, -4 * s);
    ctx.quadraticCurveTo(-13 * s, 2 * s + wave * 0.4, -15 * s, 10 * s + wave);
    ctx.lineTo(-4 * s, 9 * s + wave * 0.5);
    ctx.lineTo(4 * s, 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold cape hem trim
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14 * s, 9 * s + wave);
    ctx.lineTo(-4.5 * s, 8 * s + wave * 0.5);
    ctx.stroke();

    // 2. Armored steel sabaton boots
    drawStrideBoots(ctx, stridePhase, s, '#CBD5E1', '#64748B', reducedMotion);

    // 3. Silver & cobalt armored cuirass
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-8 * s, -3.5 * s, 16 * s, 13.5 * s, 5 * s);
    ctx.fill();
    ctx.stroke();

    // Cel shadow half on armor
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.roundRect(1 * s, -2.5 * s, 6 * s, 11.5 * s, 3 * s);
    ctx.fill();

    // Royal cobalt tabard stripe & golden crest
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(-3 * s, -2.5 * s, 6 * s, 11.5 * s);
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(0, -1 * s);
    ctx.lineTo(2.4 * s, 2.5 * s);
    ctx.lineTo(0, 6 * s);
    ctx.lineTo(-2.4 * s, 2.5 * s);
    ctx.closePath();
    ctx.fill();

    // Armored shoulder pauldrons
    drawCelSphere(ctx, -7.8 * s, -1.5 * s, 4.2 * s, '#E2E8F0', '#94A3B8', 2);
    drawCelSphere(ctx, 7.8 * s, -1.5 * s, 4.2 * s, '#E2E8F0', '#94A3B8', 2);

    // 4. Head + golden hair & silver-gold paladin crest
    drawHeroHead(ctx, s, '#1D4ED8');

    // Golden ponytail sweeping behind
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-6 * s, -11 * s);
    ctx.quadraticCurveTo(-13 * s, -9 * s + wave * 0.4, -11 * s, -2 * s + wave * 0.6);
    ctx.quadraticCurveTo(-7 * s, -5 * s, -5 * s, -9 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hair bangs & silver paladin circlet with sapphire gem
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -11 * s, 7.7 * s, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(2 * s, -12.2 * s, -6.5 * s, -10.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Diadem crest
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4.5 * s, -15.5 * s);
    ctx.lineTo(0, -19.5 * s);
    ctx.lineTo(4.5 * s, -15.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3B82F6';
    ctx.beginPath();
    ctx.arc(0, -16.5 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (heroId === 'lyra' || role === 'healer') {
    const haloFloat = reducedMotion ? 0 : Math.sin(timeSec * 4.5) * 1.6 * s;

    // 1. Floating sunlit golden Halo behind head
    ctx.save();
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, -20.5 * s + haloFloat, 7.5 * s, 2.7 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, -20.5 * s + haloFloat, 7.5 * s, 2.7 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. Boots
    drawStrideBoots(ctx, stridePhase, s, '#F59E0B', '#B45309', reducedMotion);

    // 3. Ivory & sunlit-gold cleric robes
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.5 * s, -3.5 * s);
    ctx.lineTo(6.5 * s, -3.5 * s);
    ctx.lineTo(9.5 * s, 10.5 * s);
    ctx.quadraticCurveTo(0, 12.2 * s, -9.5 * s, 10.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hard cel shadow fold on right side of robe
    ctx.fillStyle = '#E6DAC4';
    ctx.beginPath();
    ctx.moveTo(2 * s, -2.8 * s);
    ctx.lineTo(6 * s, -2.8 * s);
    ctx.lineTo(8.6 * s, 9.8 * s);
    ctx.lineTo(2.5 * s, 10.6 * s);
    ctx.closePath();
    ctx.fill();

    // Emerald & gold oracle stole
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2.6 * s, -3.2 * s);
    ctx.lineTo(2.6 * s, -3.2 * s);
    ctx.lineTo(3.4 * s, 10.5 * s);
    ctx.lineTo(-3.4 * s, 10.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold sunburst clasp
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(0, 0.5 * s, 2.3 * s, 0, Math.PI * 2);
    ctx.fill();

    // Mantle shoulders
    drawCelSphere(ctx, -6.5 * s, -1.5 * s, 3.6 * s, '#FEF3C7', '#D97706', 1.9);
    drawCelSphere(ctx, 6.5 * s, -1.5 * s, 3.6 * s, '#FEF3C7', '#D97706', 1.9);

    // 4. Head + warm sunlit golden hair & ivory veil
    drawHeroHead(ctx, s, '#059669');
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -10.8 * s, 7.8 * s, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(1 * s, -12.5 * s, -7 * s, -9.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (heroId === 'kael' || role === 'dps_melee') {
    // 1. Dynamic fluttering Crimson Scarf streaming behind!
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-3 * s, -3.5 * s);
    ctx.quadraticCurveTo(-11 * s, -4.5 * s + wave * 0.6, -18 * s, -1 * s + wave * 1.25);
    ctx.lineTo(-15.5 * s, 3.5 * s + wave * 1.1);
    ctx.quadraticCurveTo(-9 * s, 1 * s + wave * 0.5, -2 * s, 0.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Nimble dark boots
    drawStrideBoots(ctx, stridePhase * 1.2, s, '#475569', '#1E293B', reducedMotion);

    // 3. Sleek dark-slate rogue tunic with crimson sash
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-7 * s, -3.5 * s, 14 * s, 13 * s, 4.5 * s);
    ctx.fill();
    ctx.stroke();

    // Cel shadow side
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(1.5 * s, -2.5 * s, 4.6 * s, 11 * s, 2.5 * s);
    ctx.fill();

    // Crimson collar scarf wrap + golden diagonal strap
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5.5 * s, -2 * s);
    ctx.lineTo(5.5 * s, 8 * s);
    ctx.stroke();

    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.roundRect(-7.2 * s, -4.8 * s, 14.4 * s, 4.2 * s, 2 * s);
    ctx.fill();
    ctx.stroke();

    // 4. Head + spiky dark raven hair
    drawHeroHead(ctx, s, '#DC2626', '#FBD9B8', '#DEB28C');

    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5 * s, -10 * s);
    ctx.lineTo(-9.5 * s, -15 * s);
    ctx.lineTo(-4.5 * s, -14.2 * s);
    ctx.lineTo(-2 * s, -19.2 * s);
    ctx.lineTo(2 * s, -15.5 * s);
    ctx.lineTo(6.8 * s, -17.5 * s);
    ctx.lineTo(7.4 * s, -11.5 * s);
    ctx.quadraticCurveTo(1 * s, -13 * s, -7.5 * s, -10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  if (heroId === 'sylva' || role === 'dps_ranged') {
    // 1. Vibrant Emerald Cloak flowing behind
    ctx.fillStyle = '#15803D';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * s, -4 * s);
    ctx.quadraticCurveTo(-13 * s, 1 * s + wave * 0.5, -14.5 * s, 9.5 * s + wave);
    ctx.lineTo(-5 * s, 8.8 * s + wave * 0.5);
    ctx.lineTo(3 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Leather ranger boots
    drawStrideBoots(ctx, stridePhase * 1.1, s, '#92400E', '#451A03', reducedMotion);

    // 3. Gilded forest-leather vest
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-7 * s, -3.5 * s, 14 * s, 13 * s, 4.5 * s);
    ctx.fill();
    ctx.stroke();

    // Brown leather corset panel & gold belt
    ctx.fillStyle = '#92400E';
    ctx.fillRect(-3.8 * s, -1.5 * s, 7.6 * s, 9.5 * s);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-6.2 * s, 5.2 * s, 12.4 * s, 2.2 * s);

    // 4. Head + vibrant Emerald Ranger Hood
    drawHeroHead(ctx, s, '#15803D');

    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.5 * s, -6.5 * s);
    ctx.quadraticCurveTo(-11 * s, -14.5 * s, -3 * s, -18.5 * s);
    ctx.quadraticCurveTo(5.5 * s, -18.5 * s, 7.5 * s, -11 * s);
    ctx.quadraticCurveTo(2.5 * s, -14.8 * s, -3.5 * s, -13.2 * s);
    ctx.quadraticCurveTo(-6.2 * s, -10.5 * s, -5 * s, -5.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden leaf hood clasp
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -3.5 * s, 2.1 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Morgana (Mage DPS — Arcanist)
  const floatBob = reducedMotion ? 0 : Math.sin(timeSec * 3.6 + attackSwing) * 1.4 * s;
  ctx.save();
  ctx.translate(0, floatBob * 0.4);

  // 1. Dramatic royal amethyst high sorceress collar behind head
  ctx.fillStyle = '#581C87';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-6 * s, -2 * s);
  ctx.lineTo(-11 * s, -12.5 * s);
  ctx.lineTo(-3 * s, -8.5 * s);
  ctx.lineTo(3 * s, -8.5 * s);
  ctx.lineTo(10.5 * s, -12 * s);
  ctx.lineTo(6 * s, -2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold collar trim
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10 * s, -11.5 * s);
  ctx.lineTo(-6 * s, -3 * s);
  ctx.moveTo(9.5 * s, -11 * s);
  ctx.lineTo(6 * s, -3 * s);
  ctx.stroke();

  // 2. Boots peeking under robe
  drawStrideBoots(ctx, stridePhase, s, '#7E22CE', '#3B0764', reducedMotion);

  // 3. Royal amethyst & gold sorceress robes
  ctx.fillStyle = '#7E22CE';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-6.5 * s, -3.5 * s);
  ctx.lineTo(6.5 * s, -3.5 * s);
  ctx.lineTo(10 * s, 10.8 * s);
  ctx.quadraticCurveTo(0, 12.6 * s, -10 * s, 10.8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Hard darker cel-shade half
  ctx.fillStyle = '#581C87';
  ctx.beginPath();
  ctx.moveTo(1.8 * s, -3 * s);
  ctx.lineTo(6 * s, -3 * s);
  ctx.lineTo(9.2 * s, 10.2 * s);
  ctx.lineTo(2.4 * s, 11 * s);
  ctx.closePath();
  ctx.fill();

  // Gold arcane sash & rune medallion
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(-3.2 * s, -2.5 * s, 6.4 * s, 12.8 * s);
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(0, -0.8 * s);
  ctx.lineTo(2.2 * s, 2.6 * s);
  ctx.lineTo(0, 6 * s);
  ctx.lineTo(-2.2 * s, 2.6 * s);
  ctx.closePath();
  ctx.fill();

  // 4. Head + flowing dark violet hair & golden circlet
  drawHeroHead(ctx, s, '#D97706');

  ctx.fillStyle = '#3B0764';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -10.8 * s, 7.9 * s, Math.PI * 0.86, Math.PI * 2.12);
  ctx.quadraticCurveTo(2 * s, -12.6 * s, -7.2 * s, -9.2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden arcane crown pin
  ctx.fillStyle = '#FBBF24';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-3.5 * s, -16 * s);
  ctx.lineTo(0, -19.8 * s);
  ctx.lineTo(3.5 * s, -16 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawHeroDirectionalWeapon(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  role: HeroRole,
  s: number,
  attackSwing: number,
  phoenixActive: boolean,
  timeSec: number,
  reducedMotion: boolean,
): void {
  if (heroId === 'valeria' || role === 'tank') {
    // Gleaming broadsword swinging on right flank
    ctx.save();
    ctx.translate(4 * s, 8 * s);
    ctx.rotate(-0.45 - attackSwing * 1.45);
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -2 * s);
    ctx.lineTo(13 * s, -2.5 * s);
    ctx.lineTo(17 * s, 0);
    ctx.lineTo(13 * s, 2.5 * s);
    ctx.lineTo(0, 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gilded crossguard
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(1 * s, -4.5 * s);
    ctx.lineTo(1 * s, 4.5 * s);
    ctx.stroke();
    ctx.restore();

    // Gold-trimmed Royal Kite Shield braced directly toward facingRad
    const shieldThrust = attackSwing * 4.5 * s;
    ctx.save();
    ctx.translate(12 * s + shieldThrust, -2 * s);
    ctx.fillStyle = '#1D4ED8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(6 * s, 0);
    ctx.lineTo(1.5 * s, -9.5 * s);
    ctx.lineTo(-5 * s, -7.2 * s);
    ctx.lineTo(-5 * s, 7.2 * s);
    ctx.lineTo(1.5 * s, 9.5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner gold rim & cross emblem
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(3.8 * s, 0);
    ctx.lineTo(0.8 * s, -7.2 * s);
    ctx.lineTo(-3.2 * s, -5.5 * s);
    ctx.lineTo(-3.2 * s, 5.5 * s);
    ctx.lineTo(0.8 * s, 7.2 * s);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2 * s, 0);
    ctx.lineTo(2.8 * s, 0);
    ctx.moveTo(0, -4.5 * s);
    ctx.lineTo(0, 4.5 * s);
    ctx.stroke();
    ctx.restore();

    // Golden crescent slash arc during attack
    if (attackSwing > 0.12) {
      ctx.strokeStyle = `rgba(250, 204, 21, ${(attackSwing * 0.92).toFixed(3)})`;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(4 * s, 0, 22 * s, -0.95, 0.95);
      ctx.stroke();
    }
    return;
  }

  if (heroId === 'lyra' || role === 'healer') {
    const push = attackSwing * 4 * s;
    const tipX = 18 * s + push;
    const tipY = 2 * s;

    // Golden sun-crest staff shaft
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4 * s, 8 * s);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-4 * s, 8 * s);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Sun halo ring at staff head
    const glowR = (7.5 + attackSwing * 5.5) * s;
    const glow = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, glowR);
    glow.addColorStop(0, '#FFFDF9');
    glow.addColorStop(0.5, 'rgba(253, 224, 71, 0.8)');
    glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tipX, tipY, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Sun crest finial
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Orbiting golden heal sparkles
    const spin = reducedMotion ? 0 : timeSec * 4;
    ctx.fillStyle = '#FEF08A';
    for (let k = 0; k < 2; k++) {
      const a = spin + k * Math.PI;
      ctx.beginPath();
      ctx.arc(tipX + Math.cos(a) * 6.5 * s, tipY + Math.sin(a) * 6.5 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (heroId === 'kael' || role === 'dps_melee') {
    // Twin curved gleaming steel daggers
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(6 * s, dir * 10 * s);
      ctx.rotate(dir * (0.28 - attackSwing * 1.15));
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -1.5 * s);
      ctx.quadraticCurveTo(8 * s, dir * -4 * s, 15.5 * s, dir * 1.5 * s);
      ctx.quadraticCurveTo(7 * s, dir * 3 * s, 0, 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crimson grip pommel
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-3 * s, -1.3 * s, 3.2 * s, 2.6 * s);
      ctx.restore();
    }

    // Dual crimson + white comic slash smears on strike
    if (attackSwing > 0.1) {
      ctx.strokeStyle = `rgba(220, 38, 38, ${(attackSwing * 0.92).toFixed(3)})`;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(5 * s, 0, 21 * s, -1.05, 1.05);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(attackSwing * 0.9).toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(5 * s, 0, 18 * s, -0.85, 0.85);
      ctx.stroke();
    }
    return;
  }

  if (heroId === 'sylva' || role === 'dps_ranged') {
    const bowX = 13.5 * s;
    const drawBack = attackSwing * 4.5 * s;

    // Taut bowstring pulling back during shot
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bowX - 3.5 * s, -11.5 * s);
    ctx.lineTo(bowX - 7 * s - drawBack, 0);
    ctx.lineTo(bowX - 3.5 * s, 11.5 * s);
    ctx.stroke();

    // Ink-outlined emerald & gilded recurve longbow
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bowX - 3.5 * s, -11.5 * s);
    ctx.quadraticCurveTo(bowX + 6.5 * s, 0, bowX - 3.5 * s, 11.5 * s);
    ctx.stroke();

    ctx.strokeStyle = phoenixActive ? '#F59E0B' : '#16A34A';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(bowX - 3.5 * s, -11.5 * s);
    ctx.quadraticCurveTo(bowX + 6.5 * s, 0, bowX - 3.5 * s, 11.5 * s);
    ctx.stroke();

    // Nocked glowing feathered arrow
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(bowX - 6.5 * s - drawBack, 0);
    ctx.lineTo(bowX + 9 * s - drawBack * 0.3, 0);
    ctx.stroke();
    ctx.strokeStyle = phoenixActive ? '#FDE047' : '#FBBF24';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(bowX - 6.5 * s - drawBack, 0);
    ctx.lineTo(bowX + 9 * s - drawBack * 0.3, 0);
    ctx.stroke();
    return;
  }

  // Morgana: orbiting glowing orange-gold ember orb & arcane rune ring
  const orbit = reducedMotion ? 0 : timeSec * 4.6;
  const orbX = 16.5 * s + attackSwing * 4 * s;
  const orbY = 0;
  const glowR = (9.5 + attackSwing * 6) * s;

  const glow = ctx.createRadialGradient(orbX, orbY, 1, orbX, orbY, glowR);
  glow.addColorStop(0, '#FEF9C3');
  glow.addColorStop(0.45, 'rgba(249, 115, 22, 0.85)');
  glow.addColorStop(1, 'rgba(126, 34, 206, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(orbX, orbY, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Arcane rune ring
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(orbX, orbY, 7.5 * s, orbit, orbit + Math.PI * 1.4);
  ctx.stroke();

  // Cel-shaded glowing ember core
  drawCelSphere(ctx, orbX, orbY, 4.5 * s, '#FB923C', '#C2410C', 1.8);

  // Orbiting miniature golden rune diamonds
  for (let k = 0; k < 2; k++) {
    const a = orbit * 1.3 + k * Math.PI;
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(orbX + Math.cos(a) * 8 * s, orbY + Math.sin(a) * 8 * s, 2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawCelDownedHero(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
): void {
  const sprite = sharedSpriteBank.getHeroSprite(hero.id, hero.skinId ?? 'classic');
  if (!sprite) {
    drawProceduralCelDownedHero(ctx, hero);
    return;
  }

  const spec = HERO_SPRITE_SPEC;
  const bootY = SPRITE_BOOT_OFFSET_Y;
  const mem = unitAnimState.get(`hero:${hero.id}`);
  const flipX = (mem ? mem.facingLeft : Math.cos(hero.facingRad) < 0) ? -1 : 1;
  const downedSource = sharedSpriteBank.renderDesaturatedDowned(sprite);

  ctx.save();
  ctx.translate(hero.pos.x, hero.pos.y);

  // Flat resting ground shadow on the stone courtyard
  ctx.fillStyle = 'rgba(20, 24, 36, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, bootY - 1, 24, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tilted, dimmed, desaturated hero sprite resting on the flagstones
  ctx.save();
  ctx.translate(0, bootY - 3);
  ctx.globalAlpha = 0.66;
  ctx.scale(flipX, 0.84);
  ctx.rotate(-Math.PI * 0.43);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const drawSize = spec.drawSize * 0.9;
  ctx.drawImage(
    downedSource,
    -drawSize * 0.5,
    -drawSize * 0.52,
    drawSize,
    drawSize,
  );
  ctx.restore();

  // Subtle inked red KO marker resting above the fallen hero
  const markerY = bootY - 13;
  ctx.fillStyle = 'rgba(30, 36, 54, 0.82)';
  ctx.beginPath();
  ctx.arc(0, markerY, 8.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, markerY, 8.5, 0, Math.PI * 2);
  ctx.stroke();

  const d = 3.8;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#FCA5A5';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-d, markerY - d);
  ctx.lineTo(d, markerY + d);
  ctx.moveTo(d, markerY - d);
  ctx.lineTo(-d, markerY + d);
  ctx.stroke();

  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-d, markerY - d);
  ctx.lineTo(d, markerY + d);
  ctx.moveTo(d, markerY - d);
  ctx.lineTo(-d, markerY + d);
  ctx.stroke();

  ctx.restore();
}

function drawProceduralCelDownedHero(
  ctx: CanvasRenderingContext2D,
  hero: CombatHero,
): void {
  const r = Math.max(14, hero.radius);
  ctx.save();
  ctx.translate(hero.pos.x, hero.pos.y);

  ctx.fillStyle = 'rgba(30, 36, 54, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.65, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  drawCelSphere(ctx, 0, 0, r * 0.88, '#E6DAC4', '#BCAE93', 2.2);

  // Bold comic KO cross
  const d = r * 0.4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-d, -d);
  ctx.lineTo(d, d);
  ctx.moveTo(d, -d);
  ctx.lineTo(-d, d);
  ctx.stroke();

  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-d, -d);
  ctx.lineTo(d, d);
  ctx.moveTo(d, -d);
  ctx.lineTo(-d, d);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 2. 2.5D Full-Body Cel-Shaded Fantasy Monsters (Transparent PNG + Fallback)
// ============================================================================

export function drawCelEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: CombatEnemy,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const sprite = sharedSpriteBank.getEnemySprite(enemy.kind);
  if (!sprite) {
    drawProceduralCelEnemy(ctx, enemy, timeSec, reducedMotion);
    return;
  }

  const spec = ENEMY_SPRITE_SPECS[enemy.kind];
  const isBoss = enemy.kind === 'boss' || enemy.kind === 'great_boss';
  const isGreatBoss = enemy.kind === 'great_boss';
  const isElite = enemy.kind === 'elite';
  const bootY = SPRITE_BOOT_OFFSET_Y;

  const seed = hashId(enemy.id);
  const motion = updateUnitMotionState(
    `enemy:${enemy.id}`,
    enemy.pos.x,
    enemy.pos.y,
    enemy.facingRad,
    timeSec,
    seed,
    isBoss ? 6.0 : isElite ? 7.2 : 8.4,
  );
  const flipX = motion.facingLeft ? -1 : 1;

  // Living motion: stride bob, breathing, squash & stretch, velocity tilt
  const moveFactor = reducedMotion ? 0 : clamp(motion.smoothSpeed / 48, 0, 1);
  const hopWave = Math.abs(Math.sin(motion.stridePhase));
  const strideHop = reducedMotion ? 0 : hopWave * (isBoss ? 3.0 : 3.2) * moveFactor;
  const idleBreath = reducedMotion
    ? 0
    : Math.sin(timeSec * (isBoss ? 2.6 : 3.5) + seed * 0.09) *
      (isBoss ? 0.028 : 0.022) *
      (1 - moveFactor * 0.6);

  // Snappy forward attack lunge on lastAttackAnimSec < 0.22
  const attackSwing = computeAttackSwing(enemy.lastAttackAnimSec);
  const lungeDist = reducedMotion
    ? 0
    : attackSwing * (isGreatBoss ? 8.2 : isBoss ? 7.4 : isElite ? 6.4 : 5.4);

  // White silhouette hit-flash & brief recoil on lastHitAnimSec < 0.14
  const hitT = enemy.lastHitAnimSec < 0.14 ? 1 - enemy.lastHitAnimSec / 0.14 : 0;
  const recoilDist = reducedMotion ? 0 : -hitT * (isBoss ? 2.6 : isElite ? 3.4 : 4.2);

  const lungeX = Math.cos(enemy.facingRad) * (lungeDist + recoilDist);
  const lungeY = Math.sin(enemy.facingRad) * (lungeDist + recoilDist);

  // Squash & stretch anchored at boots
  const walkStretch = reducedMotion ? 0 : (hopWave - 0.38) * 0.06 * moveFactor;
  const scaleX = reducedMotion
    ? 1
    : 1 - idleBreath * 0.72 - walkStretch * 0.8 + attackSwing * 0.11 + hitT * 0.08;
  const scaleY = reducedMotion
    ? 1
    : 1 + idleBreath + walkStretch - attackSwing * 0.08 - hitT * 0.08;

  // Velocity lean + stride sway + attack lean + knockback recoil tilt
  const velTilt = reducedMotion ? 0 : clamp(motion.smoothVx / 260, -0.10, 0.10);
  const strideSway = reducedMotion
    ? 0
    : Math.cos(motion.stridePhase) * (isBoss ? 0.032 : 0.045) * moveFactor;
  const attackTilt = reducedMotion ? 0 : flipX * attackSwing * 0.14;
  const hitTilt = reducedMotion ? 0 : -flipX * hitT * (isBoss ? 0.065 : 0.11);
  const totalTilt = velTilt + strideSway + attackTilt + hitTilt;

  ctx.save();
  ctx.translate(enemy.pos.x, enemy.pos.y);

  // 1. Elite rotating golden rune ring / Boss pulsing crimson-gold dread ring UNDER boots
  if (isBoss) {
    drawBossFloorRing(ctx, bootY, isGreatBoss, timeSec, reducedMotion);
  } else if (isElite) {
    drawEliteFloorRing(ctx, bootY, timeSec, reducedMotion);
  }

  // 2. 2-layer grounded shadow (directional sunlit cast shadow + tight AO contact shadow)
  drawGroundedShadow(
    ctx,
    bootY,
    spec.shadowRx,
    spec.shadowRy,
    lungeX,
    lungeY,
    strideHop,
  );

  // 3. Telegraph casting warning ring at boots
  if (enemy.isCastingTelegraph) {
    const pulse = reducedMotion ? 1 : 0.94 + Math.sin(timeSec * 14) * 0.06;
    const castRx = (spec.shadowRx + 8) * pulse;
    const castRy = castRx * 0.45;
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, bootY + 0.5, castRx, castRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 202, 202, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, bootY + 0.5, castRx - 2.4, castRy - 1.1, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Full-body transparent cel-shaded PNG sprite (with silhouette-accurate white hit-flash)
  const spriteSource =
    hitT > 0.03 ? sharedSpriteBank.renderHitFlash(sprite, hitT * 0.9) : sprite;

  ctx.save();
  ctx.translate(lungeX, bootY + lungeY - strideHop);
  if (totalTilt !== 0) {
    ctx.rotate(totalTilt);
  }
  ctx.scale(flipX * scaleX, scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    spriteSource,
    -spec.drawSize * 0.5,
    -spec.drawSize * SPRITE_BOOT_RATIO,
    spec.drawSize,
    spec.drawSize,
  );
  ctx.restore();

  // 5. Flickering cel-shaded flame wisps when enemy is Burning
  if (enemy.statuses.some((s) => s.type === 'burn')) {
    drawEnemyBurnWisps(
      ctx,
      lungeX,
      bootY + lungeY - strideHop,
      spec.visualHeight,
      isBoss || isElite,
      timeSec,
      seed,
      reducedMotion,
    );
  }

  // 6. Bone Acolyte cursed crystal cast flare on attack
  if (enemy.kind === 'normal_ranged' && enemy.lastAttackAnimSec < 0.25) {
    const flarePulse = Math.sin((1 - enemy.lastAttackAnimSec / 0.25) * Math.PI);
    drawBoneAcolyteCastFlare(
      ctx,
      lungeX + flipX * 14,
      bootY + lungeY - strideHop - 38,
      flarePulse,
    );
  }

  // 7. Crisp cel-shaded Shield dome (e.g., Great Boss periodic shield)
  if (enemy.shield > 0) {
    const shieldRatio = clamp(enemy.shield / Math.max(1, enemy.maxHp * 0.35), 0.35, 1);
    drawCelShieldDome(
      ctx,
      lungeX,
      bootY + lungeY - strideHop - spec.visualHeight * 0.48,
      spec.visualHeight * 0.54,
      shieldRatio,
    );
  }

  ctx.restore();
}

function drawProceduralCelEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: CombatEnemy,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const isBoss = enemy.kind === 'boss' || enemy.kind === 'great_boss';
  const isGreatBoss = enemy.kind === 'great_boss';
  const isElite = enemy.kind === 'elite';

  const s = clamp(
    enemy.radius / (isBoss ? 22 : isElite ? 16 : 12),
    0.82,
    isBoss ? 1.38 : 1.2,
  );
  const scaleMul = isBoss ? 1.38 * s : isElite ? 1.12 * s : 0.88 * s;

  const seed = hashId(enemy.id);
  const stridePhase = timeSec * (isBoss ? 5.6 : 8.2) + seed * 0.08;
  const bounce = reducedMotion ? 0 : Math.abs(Math.sin(stridePhase)) * (isBoss ? 2.4 : 2.2) * scaleMul;
  const facingLeft = Math.cos(enemy.facingRad) < 0;
  const flipX = facingLeft ? -1 : 1;

  const attackT = enemy.lastAttackAnimSec < 0.24 ? enemy.lastAttackAnimSec / 0.24 : 1;
  const attackSwing = attackT < 1 ? Math.sin(attackT * Math.PI) : 0;
  const lungeDist = reducedMotion ? 0 : attackSwing * 5 * scaleMul;

  const hitT = enemy.lastHitAnimSec < 0.13 ? 1 - enemy.lastHitAnimSec / 0.13 : 0;
  const recoilDist = reducedMotion ? 0 : -hitT * 3.5 * scaleMul;

  const lungeX = Math.cos(enemy.facingRad) * (lungeDist + recoilDist);
  const lungeY = Math.sin(enemy.facingRad) * (lungeDist + recoilDist);

  ctx.save();
  ctx.translate(enemy.pos.x, enemy.pos.y);

  // Ground shadow ellipse
  ctx.fillStyle = 'rgba(30, 36, 54, 0.30)';
  ctx.beginPath();
  ctx.ellipse(
    lungeX * 0.3,
    12.5 * scaleMul,
    14.5 * scaleMul,
    5.8 * scaleMul,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Elite golden cel-shaded rotating aura / Boss pulsing crimson-gold boss rune ring
  if (isBoss) {
    const rot = reducedMotion ? 0 : timeSec * 0.95;
    const pulse = reducedMotion ? 1 : 0.95 + Math.sin(timeSec * 4) * 0.05;
    const ringR = 23 * scaleMul * pulse;

    const aura = ctx.createRadialGradient(0, 6 * scaleMul, 4, 0, 6 * scaleMul, ringR + 8);
    aura.addColorStop(0, isGreatBoss ? 'rgba(190, 24, 93, 0.32)' : 'rgba(220, 38, 38, 0.30)');
    aura.addColorStop(0.65, 'rgba(217, 119, 6, 0.20)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 8 * scaleMul, ringR + 8, (ringR + 8) * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, 8 * scaleMul);
    ctx.scale(1, 0.52);
    ctx.strokeStyle = isGreatBoss ? '#BE185D' : '#DC2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.6;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 4.5, a, a + 0.85);
      ctx.stroke();
    }
    ctx.restore();
  } else if (isElite) {
    const rot = reducedMotion ? 0 : timeSec * 1.25;
    const ringR = 17.5 * scaleMul;
    ctx.save();
    ctx.translate(0, 9 * scaleMul);
    ctx.scale(1, 0.52);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      const a = rot + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 3, a, a + 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Telegraph casting ring
  if (enemy.isCastingTelegraph) {
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Enemy Shield dome (e.g. Great Boss periodic shield)
  if (enemy.shield > 0) {
    ctx.fillStyle = 'rgba(14, 165, 233, 0.2)';
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(lungeX, lungeY - bounce, enemy.radius + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Articulated Monster Body
  ctx.save();
  ctx.translate(lungeX, lungeY - bounce);
  ctx.scale(flipX, 1);
  drawMonsterBodyByKind(ctx, enemy.kind, scaleMul, stridePhase, attackSwing, timeSec, reducedMotion);
  ctx.restore();

  // Directional Monster Weapon aimed along facingRad
  ctx.save();
  ctx.translate(lungeX, lungeY - bounce);
  ctx.rotate(enemy.facingRad);
  drawMonsterDirectionalWeapon(ctx, enemy.kind, scaleMul, attackSwing);
  ctx.restore();

  // Pure-white cel hit flash
  if (hitT > 0.05) {
    ctx.save();
    ctx.globalAlpha = hitT * 0.78;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(lungeX, lungeY - bounce - 2 * scaleMul, 12 * scaleMul, 15 * scaleMul, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Flickering cel-shaded Burn flame wisps (procedural fallback)
  if (enemy.statuses.some((s) => s.type === 'burn')) {
    drawEnemyBurnWisps(
      ctx,
      lungeX,
      lungeY - bounce + 10 * scaleMul,
      26 * scaleMul,
      isBoss || isElite,
      timeSec,
      seed,
      reducedMotion,
    );
  }

  ctx.restore();
}

function drawMonsterBodyByKind(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  s: number,
  stridePhase: number,
  attackSwing: number,
  timeSec: number,
  reducedMotion: boolean,
): void {
  const wave = reducedMotion ? 0 : Math.sin(timeSec * 6.2 + attackSwing) * 2.5 * s;

  switch (kind) {
    case 'normal_melee': {
      // Horned iron goblin/skeleton raider
      drawStrideBoots(ctx, stridePhase, s, '#57534E', '#292524', reducedMotion);

      // Chunky rust-leather & iron armor torso
      ctx.fillStyle = '#991B1B';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.roundRect(-7.5 * s, -3 * s, 15 * s, 12 * s, 4.5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#7F1D1D';
      ctx.beginPath();
      ctx.roundRect(1.5 * s, -2 * s, 5 * s, 10 * s, 2.5 * s);
      ctx.fill();

      // Iron belt buckle
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-6.5 * s, 4.8 * s, 13 * s, 2.2 * s);

      // Horned iron helm head
      drawCelSphere(ctx, 0, -8.5 * s, 7.6 * s, '#64748B', '#334155', 2.1);

      // Curved ivory goblin/raider horns
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 5.2 * s, -12 * s);
        ctx.quadraticCurveTo(dir * 11 * s, -15 * s, dir * 10 * s, -20 * s);
        ctx.quadraticCurveTo(dir * 7 * s, -16 * s, dir * 3.5 * s, -14.5 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Dark visor slit + glowing fierce red-amber eyes
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.roundRect(-3.5 * s, -10.4 * s, 9.5 * s, 4 * s, 1.5 * s);
      ctx.fill();

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(-0.6 * s, -8.4 * s, 1.4 * s, 0, Math.PI * 2);
      ctx.arc(3.6 * s, -8.4 * s, 1.4 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'normal_ranged': {
      // Violet-hooded dark cultist with billowing cloak
      // Trailing billowing robe tail
      ctx.fillStyle = '#581C87';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-6 * s, -3 * s);
      ctx.lineTo(6.5 * s, -3 * s);
      ctx.lineTo(9.5 * s, 11.5 * s);
      ctx.quadraticCurveTo(0, 13.5 * s, -10.5 * s + wave * 0.4, 11 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold cultist rune stripe
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(-2 * s, -1 * s, 4 * s, 11.5 * s);

      // Pointed purple hood
      ctx.fillStyle = '#7E22CE';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-8.5 * s, -4.5 * s);
      ctx.quadraticCurveTo(-10 * s, -14 * s, -2 * s, -19.5 * s);
      ctx.quadraticCurveTo(6.5 * s, -16 * s, 8 * s, -5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shadowed face cavity + glowing magenta eyes
      ctx.fillStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.ellipse(1.5 * s, -8.5 * s, 5 * s, 4.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F0ABFC';
      ctx.beginPath();
      ctx.arc(0, -8.5 * s, 1.5 * s, 0, Math.PI * 2);
      ctx.arc(3.8 * s, -8.5 * s, 1.5 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'elite': {
      // Bulky spiked-steel armored War-Brute
      drawStrideBoots(ctx, stridePhase, s * 1.05, '#475569', '#1E293B', reducedMotion);

      // Heavy iron torso
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.roundRect(-9.5 * s, -4.5 * s, 19 * s, 14.5 * s, 5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(1.5 * s, -3.5 * s, 7 * s, 12.5 * s, 3 * s);
      ctx.fill();

      // Amber war-plate chest buckle
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-3.8 * s, -0.5 * s, 7.6 * s, 6.2 * s, 1.5 * s);
      ctx.fill();
      ctx.stroke();

      // Spiked steel shoulder pauldrons
      for (const dir of [-1, 1]) {
        drawCelSphere(ctx, dir * 9.5 * s, -2.5 * s, 5.2 * s, '#64748B', '#334155', 2.1);
        // Steel shoulder spike
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(dir * 8 * s, -6.5 * s);
        ctx.lineTo(dir * 14 * s, -12 * s);
        ctx.lineTo(dir * 12 * s, -4 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Horned golden-rimmed elite helm
      drawCelSphere(ctx, 0, -10 * s, 8 * s, '#334155', '#1E293B', 2.2);

      // Swept golden horns
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.9;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 5.8 * s, -13 * s);
        ctx.quadraticCurveTo(dir * 12.5 * s, -16 * s, dir * 11 * s, -22 * s);
        ctx.quadraticCurveTo(dir * 7.8 * s, -17.2 * s, dir * 3.8 * s, -15.8 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Glowing amber eyes
      ctx.fillStyle = CEL_INK;
      ctx.fillRect(-4 * s, -11.6 * s, 10 * s, 4 * s);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(-0.8 * s, -9.6 * s, 1.6 * s, 0, Math.PI * 2);
      ctx.arc(3.8 * s, -9.6 * s, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'boss':
    case 'great_boss': {
      const isGreat = kind === 'great_boss';

      // 1. Sweeping billowing royal crimson cape
      ctx.fillStyle = isGreat ? '#9D174D' : '#B91C1C';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-7 * s, -5 * s);
      ctx.quadraticCurveTo(-18 * s, 1 * s + wave * 0.6, -20 * s, 12.5 * s + wave);
      ctx.lineTo(-10 * s, 10.5 * s + wave * 0.5);
      ctx.lineTo(-3 * s, 13 * s + wave * 0.4);
      ctx.lineTo(7 * s, 9 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden cape lining
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-18.5 * s, 11.2 * s + wave);
      ctx.lineTo(-10 * s, 9.5 * s + wave * 0.5);
      ctx.stroke();

      // 2. Heavy obsidian greaves
      drawStrideBoots(ctx, stridePhase, s * 1.12, '#334155', '#0F172A', reducedMotion);

      // 3. Towering gilded Dread Knight warplate
      ctx.fillStyle = isGreat ? '#3B0764' : '#271724';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-10.5 * s, -5 * s, 21 * s, 15.5 * s, 5.5 * s);
      ctx.fill();
      ctx.stroke();

      // Gilded chest ribs & glowing core gem
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6.5 * s, -1.5 * s);
      ctx.lineTo(6.5 * s, -1.5 * s);
      ctx.moveTo(-5.5 * s, 3.2 * s);
      ctx.lineTo(5.5 * s, 3.2 * s);
      ctx.stroke();

      ctx.fillStyle = isGreat ? '#EC4899' : '#EF4444';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 1 * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Towering spiked gilded pauldrons
      for (const dir of [-1, 1]) {
        drawCelSphere(
          ctx,
          dir * 10.5 * s,
          -3.2 * s,
          5.8 * s,
          isGreat ? '#581C87' : '#3F1D2B',
          '#18111E',
          2.2,
        );
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(dir * 8.5 * s, -7.5 * s);
        ctx.lineTo(dir * 15.5 * s, -13.5 * s);
        ctx.lineTo(dir * 13 * s, -4.5 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 4. Dread Knight helm with curved horns + jagged Golden Crown!
      drawCelSphere(ctx, 0, -11 * s, 8.6 * s, '#261C30', '#120C18', 2.4);

      // Curved dread horns
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(dir * 6.5 * s, -13.5 * s);
        ctx.quadraticCurveTo(dir * 14 * s, -16.5 * s, dir * 13 * s, -23.5 * s);
        ctx.quadraticCurveTo(dir * 9 * s, -18 * s, dir * 4.5 * s, -16.2 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Jagged Golden Sovereign Crown
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-7.2 * s, -17.5 * s);
      ctx.lineTo(-8.2 * s, -24.5 * s);
      ctx.lineTo(-3 * s, -20.5 * s);
      ctx.lineTo(0, -26.5 * s);
      ctx.lineTo(3 * s, -20.5 * s);
      ctx.lineTo(8.2 * s, -24.5 * s);
      ctx.lineTo(7.2 * s, -17.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crown gem
      ctx.fillStyle = isGreat ? '#EC4899' : '#DC2626';
      ctx.beginPath();
      ctx.arc(0, -20.2 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();

      // Blazing eyes
      ctx.fillStyle = isGreat ? '#F472B6' : '#FDE047';
      ctx.beginPath();
      ctx.arc(-1.2 * s, -10.5 * s, 1.9 * s, 0, Math.PI * 2);
      ctx.arc(4.2 * s, -10.5 * s, 1.9 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

function drawMonsterDirectionalWeapon(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  s: number,
  attackSwing: number,
): void {
  switch (kind) {
    case 'normal_melee': {
      // Round riveted buckler on left flank
      ctx.fillStyle = '#92400E';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(9.5 * s, -7.5 * s, 5.2 * s, 3.6 * s, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.arc(9.5 * s, -7.5 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();

      // Chunky notched iron cleaver swinging forward
      ctx.save();
      ctx.translate(4 * s, 8 * s);
      ctx.rotate(-0.35 - attackSwing * 1.3);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-2 * s, 0);
      ctx.lineTo(11 * s, 0);
      ctx.stroke();

      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6 * s, -1.5 * s);
      ctx.lineTo(14.5 * s, -5 * s);
      ctx.lineTo(15.5 * s, 2.5 * s);
      ctx.lineTo(6.5 * s, 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'normal_ranged': {
      // Arcane orb staff pointing toward hero target
      const push = attackSwing * 4 * s;
      const ox = 15 * s + push;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2 * s, 7 * s);
      ctx.lineTo(ox, 1 * s);
      ctx.stroke();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(2 * s, 7 * s);
      ctx.lineTo(ox, 1 * s);
      ctx.stroke();

      ctx.fillStyle = 'rgba(217, 70, 239, 0.38)';
      ctx.beginPath();
      ctx.arc(ox, 1 * s, (6 + attackSwing * 3.5) * s, 0, Math.PI * 2);
      ctx.fill();
      drawCelSphere(ctx, ox, 1 * s, 3.8 * s, '#E879F9', '#7E22CE', 1.7);
      break;
    }

    case 'elite': {
      // Heavy halberd
      ctx.save();
      ctx.translate(4 * s, 10 * s);
      ctx.rotate(-0.3 - attackSwing * 1.25);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6 * s, 0);
      ctx.lineTo(19 * s, -1 * s);
      ctx.stroke();
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6 * s, 0);
      ctx.lineTo(19 * s, -1 * s);
      ctx.stroke();

      // Halberd axe + spear tip
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(11 * s, -1 * s);
      ctx.lineTo(22 * s, -1.5 * s);
      ctx.lineTo(16.5 * s, -8.5 * s);
      ctx.quadraticCurveTo(13 * s, -6 * s, 11 * s, -1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'boss':
    case 'great_boss': {
      const isGreat = kind === 'great_boss';
      ctx.save();
      ctx.translate(6 * s, 11 * s);
      ctx.rotate(-0.32 - attackSwing * 1.35);

      // Fiery / magenta aura glow along runeblade
      ctx.strokeStyle = isGreat ? 'rgba(236, 72, 153, 0.5)' : 'rgba(239, 68, 68, 0.48)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2 * s, 0);
      ctx.lineTo(24 * s, -2 * s);
      ctx.stroke();

      // Glowing Runeblade steel
      ctx.fillStyle = isGreat ? '#FDF2F8' : '#FEF2F2';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1 * s, -2.5 * s);
      ctx.lineTo(21 * s, -4.5 * s);
      ctx.lineTo(26 * s, -1.8 * s);
      ctx.lineTo(21 * s, 1.5 * s);
      ctx.lineTo(1 * s, 2.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing rune vein down center of blade
      ctx.strokeStyle = isGreat ? '#EC4899' : '#EF4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4 * s, -0.5 * s);
      ctx.lineTo(19.5 * s, -1.8 * s);
      ctx.stroke();

      // Gilded crossguard
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(2 * s, -6 * s);
      ctx.lineTo(2 * s, 5.5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(2 * s, -6 * s);
      ctx.lineTo(2 * s, 5.5 * s);
      ctx.stroke();
      ctx.restore();
      break;
    }
  }
}

// ============================================================================
// 3. Cel-Shaded Comic Particles & Crescent Weapon Slash Smears
// ============================================================================

export function drawCelParticle(ctx: CanvasRenderingContext2D, p: CelParticle): void {
  const progress = clamp(p.elapsedSec / Math.max(0.05, p.durationSec), 0, 1);
  const alpha = progress < 0.6 ? 1 : clamp(1 - (progress - 0.6) / 0.4, 0, 1);
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.globalAlpha = alpha;

  switch (p.kind) {
    case 'star_spark': {
      const r = p.radius * (1 - progress * 0.45);
      const inner = r * 0.36;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : inner;
        const a = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'smoke_puff': {
      const scale = progress < 0.25 ? 0.55 + (progress / 0.25) * 0.55 : 1.1 + (progress - 0.25) * 0.4;
      const r = p.radius * scale;
      drawCelSphere(
        ctx,
        0,
        0,
        r,
        p.color || '#FFFDF8',
        p.shadeColor || '#D6CBB8',
        1.8,
      );
      break;
    }

    case 'loot_sparkle': {
      const r = p.radius * (progress < 0.3 ? 0.6 + (progress / 0.3) * 0.6 : 1.2 - (progress - 0.3) * 0.7);
      ctx.fillStyle = p.color || '#FDE047';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(r * 0.52, -r * 0.35);
      ctx.lineTo(r * 1.15, 0);
      ctx.lineTo(r * 0.52, r * 0.35);
      ctx.lineTo(0, r * 1.35);
      ctx.lineTo(-r * 0.52, r * 0.35);
      ctx.lineTo(-r * 1.15, 0);
      ctx.lineTo(-r * 0.52, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'heal_plus': {
      const r = p.radius * (1 - progress * 0.25);
      const arm = r * 0.38;
      ctx.fillStyle = p.color || '#4ADE80';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-arm, -r);
      ctx.lineTo(arm, -r);
      ctx.lineTo(arm, -arm);
      ctx.lineTo(r, -arm);
      ctx.lineTo(r, arm);
      ctx.lineTo(arm, arm);
      ctx.lineTo(arm, r);
      ctx.lineTo(-arm, r);
      ctx.lineTo(-arm, arm);
      ctx.lineTo(-r, arm);
      ctx.lineTo(-r, -arm);
      ctx.lineTo(-arm, -arm);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'ember':
    default: {
      const r = p.radius * (1 - progress * 0.5);
      ctx.fillStyle = p.color || '#FB923C';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.2, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

export function drawSlashSmear(ctx: CanvasRenderingContext2D, smear: CelSlashSmear): void {
  const progress = clamp(smear.elapsedSec / Math.max(0.05, smear.durationSec), 0, 1);
  const alpha = progress < 0.35 ? 1 : clamp(1 - (progress - 0.35) / 0.65, 0, 1);
  if (alpha <= 0.02) return;

  const sweep = smear.arcSpan * (0.65 + progress * 0.4);
  const half = sweep * 0.5;
  const rOuter = smear.radius * (0.94 + progress * 0.14);
  const rInner = rOuter * (0.58 + progress * 0.24);

  ctx.save();
  ctx.translate(smear.x, smear.y);
  ctx.rotate(smear.angleRad);
  if (smear.flip === -1) {
    ctx.scale(1, -1);
  }
  ctx.globalAlpha = alpha;

  // Tapered crescent ribbon polygon
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, -half, half);
  ctx.arc(0, 0, rInner, half, -half, true);
  ctx.closePath();

  ctx.fillStyle = smear.color;
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Inner bright speed-line highlight
  ctx.strokeStyle = smear.highlightColor;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, (rOuter + rInner) * 0.52, -half * 0.72, half * 0.72);
  ctx.stroke();

  ctx.restore();
}
