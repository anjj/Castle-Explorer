import {
  DUNGEON_ZONE_LIST,
  resolveDungeonZone,
  type DungeonArenaPalette,
  type DungeonZoneId,
} from '../data';
import { ASSET_PATHS } from '../ui/shared/GameArt';
import {
  CEL_INK,
  SPRITE_BOOT_OFFSET_Y,
  drawCelDownedHero,
  drawCelEnemy,
  drawCelHero,
  drawCelParticle,
  drawSlashSmear,
  ensureCelSpritesPreloaded,
  ensureHeroSkinsPreloaded,
  getEnemyVisualHeadOffset,
  getHeroVisualHeadOffset,
  resetCelSpriteAnimState,
  type CelParticle,
  type CelSlashSmear,
} from './CelSprites';
import { SpellVfxManager, getHeroSpellAnchor } from './SpellVfx';
import type {
  ArenaBounds,
  CombatEnemy,
  CombatHero,
  CombatState,
  EnemyKind,
  FloatingText,
  GroundZone,
  HeroId,
  HeroSkinId,
  Projectile,
  ProjectileKind,
  StatusEffectType,
  Telegraph,
  Vec2,
} from '../types/game';

export type CombatAudioCue =
  | 'swordHit'
  | 'arrowShot'
  | 'spellCast'
  | 'healChime'
  | 'critImpact'
  | 'ultimate';

export interface ArenaRenderOptions {
  /** Reduce non-essential pulsing/rotation/shake animations when user prefers reduced motion. */
  reducedMotion?: boolean;
  /** Render floating combat damage/heal/status numbers (default: true). */
  showFloatingText?: boolean;
  /** Optional callback triggered when live frame diffing detects combat audio events. */
  onAudioCue?: (cue: CombatAudioCue) => void;
  /** Optional callback triggered whenever any hero unleashes an Ultimate (manual or auto). */
  onHeroUltimate?: (heroId: HeroId) => void;
}

export interface CanvasMetrics {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface FloorCropTransform {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  natW: number;
  natH: number;
}

const STATUS_DOT_COLORS: Partial<Record<StatusEffectType, string>> = {
  burn: '#EA580C',
  bleed: '#DC2626',
  slow: '#0284C7',
  vulnerability: '#EAB308',
  armor_shred: '#C2410C',
  taunt: '#2563EB',
  dmg_down: '#7E22CE',
};

const STATUS_DOT_PRIORITY: StatusEffectType[] = [
  'taunt',
  'vulnerability',
  'armor_shred',
  'burn',
  'bleed',
  'slow',
  'dmg_down',
];

const MAX_PARTICLES = 80;
const MAX_SMEARS = 24;
const MAX_DUST_PUFFS = 32;

const TRACKED_SPELL_BUFF_TAGS = [
  'aether_bubble',
  'renewing_prayer',
  'protective_halo',
  'guardian_angel_shield',
  'blessed_mantle',
  'battle_hymn',
] as const;

interface BootDustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  elapsedSec: number;
  durationSec: number;
}

type RenderableUnit =
  | { kind: 'hero'; y: number; tieKey: string; hero: CombatHero }
  | { kind: 'enemy'; y: number; tieKey: string; enemy: CombatEnemy };

interface LoadedImageEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

class ArenaImageBank {
  private initialized = false;
  private arenaFloors = new Map<DungeonZoneId, LoadedImageEntry>();

  public ensurePreloaded(priorityZone?: DungeonZoneId): void {
    if (typeof Image === 'undefined') return;
    if (priorityZone && !this.arenaFloors.has(priorityZone)) {
      this.arenaFloors.set(priorityZone, this.load(ASSET_PATHS.dungeon.arenas[priorityZone]));
    }
    if (this.initialized) return;
    this.initialized = true;
    for (const zone of DUNGEON_ZONE_LIST) {
      if (!this.arenaFloors.has(zone.id)) {
        this.arenaFloors.set(zone.id, this.load(ASSET_PATHS.dungeon.arenas[zone.id]));
      }
    }
  }

  public getArenaFloor(zoneId: DungeonZoneId): HTMLImageElement | null {
    const entry = this.arenaFloors.get(zoneId);
    if (!entry || !entry.loaded || entry.failed || entry.img.naturalWidth <= 0) {
      return null;
    }
    return entry.img;
  }

  private load(src: string): LoadedImageEntry {
    const img = new Image();
    img.decoding = 'async';
    const entry: LoadedImageEntry = { img, loaded: false, failed: false };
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

const sharedImageBank = new ArenaImageBank();

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Computes responsive high-DPI canvas dimensions that preserve the arena aspect ratio.
 */
export function syncCanvasSize(
  canvas: HTMLCanvasElement,
  arena: ArenaBounds,
  containerWidth: number,
  containerHeight: number,
): CanvasMetrics {
  const safeW = Math.max(1, containerWidth);
  const safeH = Math.max(1, containerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

  const cssWidth = Math.max(1, Math.floor(safeW));
  const cssHeight = Math.max(1, Math.floor(safeH));

  const targetPixelW = Math.round(cssWidth * dpr);
  const targetPixelH = Math.round(cssHeight * dpr);

  if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
    canvas.width = targetPixelW;
    canvas.height = targetPixelH;
  }

  const scale = Math.min(
    targetPixelW / Math.max(1, arena.width),
    targetPixelH / Math.max(1, arena.height),
  );
  const offsetX = (targetPixelW - arena.width * scale) / 2;
  const offsetY = (targetPixelH - arena.height * scale) / 2;

  return { cssWidth, cssHeight, dpr, scale, offsetX, offsetY };
}

interface TrackedEnemySnapshot {
  x: number;
  y: number;
  kind: EnemyKind;
  wasBurning: boolean;
}

interface TrackedTelegraphSnapshot {
  origin: Vec2;
  radius: number;
}

interface TrackedProjectileSnapshot {
  id: string;
  kind: ProjectileKind;
  faction: 'hero' | 'enemy';
  sourceId: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  targetId?: string;
  aoeRadius?: number;
  speedPxPerSec: number;
  elapsedSec: number;
  maxLifetimeSec: number;
  onHitEffect?: Projectile['onHitEffect'];
}

interface TrackedMeteorSnapshot {
  x: number;
  y: number;
  radius: number;
}

/**
 * Cel-Shaded Sunlit Medieval Fantasy HTML5 Canvas 2D Arena Renderer.
 * Renders articulated full-body sprites (CelSprites.ts), modular cel-shaded spell VFX
 * (SpellVfx.ts), frame-diffed comic particles, slash smears, decaying camera micro-shake,
 * medieval castle gates, and crisp cel HUD bars.
 */
export class ArenaRenderer {
  private static readonly sharedInstance = new ArenaRenderer();

  // Lightweight per-instance VFX & frame-diffing state
  private spellVfx = new SpellVfxManager();
  private particles: CelParticle[] = [];
  private smears: CelSlashSmear[] = [];
  private dustPuffs: BootDustPuff[] = [];
  private sortedUnits: RenderableUnit[] = [];
  private shakeIntensity = 0;
  private shakeTime = 0;
  private lastFloor = -1;
  private lastElapsedSec = -1;
  private prevAliveEnemies = new Map<string, TrackedEnemySnapshot>();
  private prevHeroPos = new Map<HeroId, Vec2>();
  private prevHeroHp = new Map<HeroId, number>();
  private prevHeroSkill1Cd = new Map<HeroId, number>();
  private prevHeroSkill2Cd = new Map<HeroId, number>();
  private prevHeroStatusRem = new Map<string, number>();
  private dustCooldownSec = new Map<string, number>();
  private prevHeroAttackAnim = new Map<HeroId, number>();
  private prevHeroUltAnim = new Map<HeroId, number>();
  private prevFloatingIds = new Set<string>();
  private prevActiveTelegraphs = new Map<string, TrackedTelegraphSnapshot>();
  private prevProjectiles = new Map<string, TrackedProjectileSnapshot>();
  private prevMeteorZones = new Map<string, TrackedMeteorSnapshot>();
  private lastAtonementTetherSec = -10;
  private guardianAngelDedupSec = new Map<HeroId, number>();
  private smearFlipToggle: 1 | -1 = 1;
  private equippedSkinsCache: Partial<Record<HeroId, HeroSkinId>> = {};

  public constructor() {
    sharedImageBank.ensurePreloaded();
    ensureCelSpritesPreloaded();
  }

  /** Static convenience helper matching ArenaRenderer.render(ctx, state, options). */
  public static render(
    ctx: CanvasRenderingContext2D,
    state: CombatState,
    options?: ArenaRenderOptions,
  ): void {
    ArenaRenderer.sharedInstance.render(ctx, state, options);
  }

  public resetVfx(): void {
    this.spellVfx.reset();
    this.particles = [];
    this.smears = [];
    this.dustPuffs = [];
    this.sortedUnits = [];
    this.shakeIntensity = 0;
    this.shakeTime = 0;
    this.prevAliveEnemies.clear();
    this.prevHeroPos.clear();
    this.prevHeroHp.clear();
    this.prevHeroSkill1Cd.clear();
    this.prevHeroSkill2Cd.clear();
    this.prevHeroStatusRem.clear();
    this.dustCooldownSec.clear();
    this.prevHeroAttackAnim.clear();
    this.prevHeroUltAnim.clear();
    this.prevFloatingIds.clear();
    this.prevActiveTelegraphs.clear();
    this.prevProjectiles.clear();
    this.prevMeteorZones.clear();
    this.lastAtonementTetherSec = -10;
    this.guardianAngelDedupSec.clear();
    resetCelSpriteAnimState();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    state: CombatState,
    options: ArenaRenderOptions = {},
  ): void {
    const zone = resolveDungeonZone(state.floor, state.wingName);
    const theme = zone.arena;
    sharedImageBank.ensurePreloaded(zone.id);
    ensureCelSpritesPreloaded();
    let isScifiSylva = false;
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      const skinId = h.skinId ?? 'classic';
      this.equippedSkinsCache[h.id] = skinId;
      if (h.id === 'sylva' && skinId === 'scifi') {
        isScifiSylva = true;
      }
    }
    ensureHeroSkinsPreloaded(this.equippedSkinsCache);

    const reducedMotion = options.reducedMotion ?? false;
    const showFloatingText = options.showFloatingText ?? true;

    const canvasW = ctx.canvas.width;
    const canvasH = ctx.canvas.height;
    if (canvasW <= 0 || canvasH <= 0) return;

    const arenaW = Math.max(1, state.arena.width);
    const arenaH = Math.max(1, state.arena.height);

    // Update frame-diffed VFX particles, slash smears, audio cues & camera shake
    this.syncVfxAndEvents(state, options);

    // Paint dark dungeon surround outside the arena courtyard so wide/short viewports
    // never show harsh flat bars while keeping the playable courtyard & all 4 gates unclipped.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.surroundBg;
    ctx.fillRect(0, 0, canvasW, canvasH);

    const fullBgImg = sharedImageBank.getArenaFloor(zone.id);
    if (fullBgImg && fullBgImg.naturalWidth > 0 && fullBgImg.naturalHeight > 0) {
      const natW = fullBgImg.naturalWidth;
      const natH = fullBgImg.naturalHeight;
      const imgAspect = natW / natH;
      const viewAspect = canvasW / canvasH;
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;
      if (imgAspect > viewAspect) {
        sw = natH * viewAspect;
        sx = (natW - sw) * 0.5;
      } else {
        sh = natW / viewAspect;
        sy = (natH - sh) * 0.5;
      }
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.drawImage(fullBgImg, sx, sy, sw, sh, 0, 0, canvasW, canvasH);
      ctx.restore();
    }

    const scale = Math.min(canvasW / arenaW, canvasH / arenaH);
    const offsetX = (canvasW - arenaW * scale) / 2;
    const offsetY = (canvasH - arenaH * scale) / 2;

    const t = state.elapsedSec;

    // Camera shake disabled for steady, comfortable combat readability
    const shakeX = 0;
    const shakeY = 0;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    ctx.save();
    // Apply micro-shake inside arena space
    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }

    // 1. Draw the full UNCROPPED dungeon courtyard onto (0, 0, arenaW, arenaH) so
    // North, South, East, and West archways & wall torches are never sliced off on mobile/desktop.
    let floorCrop: FloorCropTransform | null = null;
    if (fullBgImg && fullBgImg.naturalWidth > 0 && fullBgImg.naturalHeight > 0) {
      const natW = fullBgImg.naturalWidth;
      const natH = fullBgImg.naturalHeight;
      ctx.drawImage(fullBgImg, 0, 0, natW, natH, 0, 0, arenaW, arenaH);

      // Subtle atmospheric zone glaze + courtyard edge border
      ctx.fillStyle = theme.tintRgba;
      ctx.fillRect(0, 0, arenaW, arenaH);

      ctx.strokeStyle = 'rgba(8, 10, 18, 0.88)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, arenaW - 2, arenaH - 2);

      if (state.cleanupPhase) {
        const pulseAlpha = reducedMotion ? 0.24 : 0.18 + Math.sin(t * 3.5) * 0.08;
        ctx.strokeStyle = `rgba(245, 158, 11, ${pulseAlpha.toFixed(3)})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, arenaW - 8, arenaH - 8);
      }

      floorCrop = { sx: 0, sy: 0, sw: natW, sh: natH, natW, natH };
    } else {
      floorCrop = this.drawFloor(
        ctx,
        arenaW,
        arenaH,
        zone.id,
        theme,
        state.cleanupPhase,
        t,
        reducedMotion,
      );
    }

    // 1b. Live flickering wall torches & firelight pools aligned to painted braziers
    this.drawDynamicDungeonTorches(
      ctx,
      arenaW,
      arenaH,
      theme,
      floorCrop,
      t,
      reducedMotion,
    );

    // 2. 4 Cardinal Zone-Themed Dungeon Archway Gates (N, S, E, W)
    this.drawCastleGates(
      ctx,
      state.spawnPortals,
      state.arena,
      state.enemies,
      theme,
      state.cleanupPhase,
      t,
      reducedMotion,
    );

    // 3. Ground zones (including upgraded cel-shaded Sacred Ground, Burning Ground, Chrono Dome & Meteor summoning circle)
    for (let i = 0; i < state.groundZones.length; i++) {
      this.drawGroundZone(ctx, state.groundZones[i], t, reducedMotion);
    }

    // 3b. Transient Ground Spell VFX (cast rune circles, Elemental Nova, Stasis Field, Sanctuary/Solar waves, lotus halos)
    this.spellVfx.drawGroundLayer(ctx, state, t, reducedMotion);

    // 4. High-contrast crimson enemy telegraphs
    for (let i = 0; i < state.telegraphs.length; i++) {
      const telegraph = state.telegraphs[i];
      if (!telegraph.resolved) {
        this.drawTelegraph(ctx, telegraph);
      }
    }

    // 5. Downed heroes resting on the flagstones underneath all living units (Y-sorted)
    const downedHeroes: CombatHero[] = [];
    for (let i = 0; i < state.heroes.length; i++) {
      const hero = state.heroes[i];
      if (!hero.alive) {
        downedHeroes.push(hero);
      }
    }
    if (downedHeroes.length > 1) {
      downedHeroes.sort((a, b) => a.pos.y - b.pos.y);
    }
    for (let i = 0; i < downedHeroes.length; i++) {
      drawCelDownedHero(ctx, downedHeroes[i]);
    }

    // 6. Subtle sprint boot dust puffs trailing behind boots on dark dungeon flagstones
    this.drawBootDustPuffs(ctx, theme);

    // 7. True 2.5D Y-Sorted Living Units (Painter's Algorithm: North -> South)
    this.sortedUnits.length = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const enemy = state.enemies[i];
      if (enemy.alive) {
        this.sortedUnits.push({
          kind: 'enemy',
          y: enemy.pos.y,
          tieKey: `e:${enemy.id}`,
          enemy,
        });
      }
    }
    for (let i = 0; i < state.heroes.length; i++) {
      const hero = state.heroes[i];
      if (hero.alive) {
        this.sortedUnits.push({
          kind: 'hero',
          y: hero.pos.y,
          tieKey: `h:${hero.id}`,
          hero,
        });
      }
    }
    this.sortedUnits.sort((a, b) => {
      if (a.y !== b.y) return a.y - b.y;
      return a.tieKey < b.tieKey ? -1 : a.tieKey > b.tieKey ? 1 : 0;
    });

    for (let i = 0; i < this.sortedUnits.length; i++) {
      const unit = this.sortedUnits[i];
      if (unit.kind === 'enemy') {
        drawCelEnemy(ctx, unit.enemy, t, reducedMotion);
      } else {
        drawCelHero(ctx, unit.hero, t, reducedMotion);
      }
    }

    // 7b. Mid-Air Zone Detail Layer (leaping fire tongues, cathedral light curtains, orbiting Chrono motes)
    this.spellVfx.drawZoneMidLayer(ctx, state.groundZones, t, reducedMotion);

    // 7c. Spell Tethers, Beams, Rising/Descending Light Pillars & Guardian Angel Seraph Wings
    // Rendered before overhead HP bars so health/shield/energy bars stay crisp and readable.
    this.spellVfx.drawTetherAndPillarLayer(ctx, state, t, reducedMotion);

    // 8. Crisp Overhead HP / Shield / Energy Micro-Bars & Status Dots
    // Rendered after Y-sorted bodies (enemies first, heroes on top) so bars sit cleanly
    // above heads/crowns and remain readable even in 100-mob swarms.
    for (let i = 0; i < this.sortedUnits.length; i++) {
      const unit = this.sortedUnits[i];
      if (unit.kind === 'enemy') {
        this.drawEnemyOverheadAndStatus(ctx, unit.enemy);
      }
    }
    for (let i = 0; i < this.sortedUnits.length; i++) {
      const unit = this.sortedUnits[i];
      if (unit.kind === 'hero') {
        this.drawHeroOverheadHud(ctx, unit.hero);
      }
    }

    // 9. Weapon crescent slash smears
    for (let i = 0; i < this.smears.length; i++) {
      drawSlashSmear(ctx, this.smears[i]);
    }

    // 10. Cel-shaded projectiles (including upgraded Arcane Bolt, Fire Orb, Light Bolt & Cursed Bolt)
    for (let i = 0; i < state.projectiles.length; i++) {
      this.drawProjectile(ctx, state.projectiles[i], t, reducedMotion, isScifiSylva);
    }

    // 10b. Impact Bursts & High Aerial Falling Meteor Overlay
    this.spellVfx.drawImpactAndAerialLayer(ctx, state.groundZones, t, reducedMotion);

    // 11. Comic hit sparks, death smoke puffs, golden loot sparkles & cel-shaded spell particles
    for (let i = 0; i < this.particles.length; i++) {
      drawCelParticle(ctx, this.particles[i]);
    }
    this.spellVfx.drawParticles(ctx);

    // 11b. Ambient rising torch embers & zone sparks drifting from perimeter braziers
    if (!reducedMotion) {
      this.drawAmbientDungeonEmbers(ctx, arenaW, arenaH, theme, floorCrop, t);
    }

    // 12. Bold comic dark-outlined floating combat text
    if (showFloatingText) {
      for (let i = 0; i < state.floatingTexts.length; i++) {
        this.drawFloatingText(ctx, state.floatingTexts[i]);
      }
    }

    ctx.restore(); // end arena transform

    ctx.restore();
  }

  private syncVfxAndEvents(state: CombatState, options: ArenaRenderOptions): void {
    // Reset cleanly when starting a new floor or replaying a run
    if (state.floor !== this.lastFloor || state.elapsedSec < this.lastElapsedSec - 0.05) {
      this.resetVfx();
      this.lastFloor = state.floor;
      this.lastElapsedSec = state.elapsedSec;
      for (const e of state.enemies) {
        if (e.alive) {
          this.prevAliveEnemies.set(e.id, {
            x: e.pos.x,
            y: e.pos.y,
            kind: e.kind,
            wasBurning: e.statuses.some((s) => s.type === 'burn'),
          });
        }
      }
      for (const h of state.heroes) {
        this.prevHeroPos.set(h.id, { x: h.pos.x, y: h.pos.y });
        this.prevHeroHp.set(h.id, h.hp);
        this.prevHeroSkill1Cd.set(h.id, h.skill1CooldownSec);
        this.prevHeroSkill2Cd.set(h.id, h.skill2CooldownSec);
        this.prevHeroAttackAnim.set(h.id, h.lastAttackAnimSec);
        this.prevHeroUltAnim.set(h.id, h.lastUltAnimSec);
        this.recordHeroTrackedStatusTags(h, this.prevHeroStatusRem);
      }
      for (const ft of state.floatingTexts) {
        this.prevFloatingIds.add(ft.id);
      }
      for (const p of state.projectiles) {
        this.prevProjectiles.set(p.id, this.snapshotProjectile(p));
      }
      for (const z of state.groundZones) {
        if (z.kind === 'meteor_strike') {
          this.prevMeteorZones.set(z.id, { x: z.pos.x, y: z.pos.y, radius: z.radius });
        }
      }
      return;
    }

    const reducedMotion = options.reducedMotion ?? false;
    const rawDt = state.elapsedSec - this.lastElapsedSec;
    const dt = state.paused ? 0 : clamp(rawDt, 0, 0.12);
    this.lastElapsedSec = state.elapsedSec;

    // Advance particles, smears, boot dust puffs, spell VFX & camera shake decay
    if (dt > 0) {
      this.shakeTime += dt;
      if (this.shakeIntensity > 0) {
        this.shakeIntensity *= Math.pow(0.0008, dt);
        if (this.shakeIntensity < 0.12) this.shakeIntensity = 0;
      }

      this.spellVfx.update(state, dt, reducedMotion);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.elapsedSec += dt;
        if (p.elapsedSec >= p.durationSec) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.08, dt);
        p.vy =
          p.kind === 'smoke_puff' || p.kind === 'loot_sparkle' || p.kind === 'heal_plus'
            ? p.vy - 18 * dt
            : p.vy * Math.pow(0.12, dt);
        p.rotation += p.vRot * dt;
      }

      for (let i = this.smears.length - 1; i >= 0; i--) {
        const s = this.smears[i];
        s.elapsedSec += dt;
        if (s.elapsedSec >= s.durationSec) {
          this.smears.splice(i, 1);
        }
      }

      for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
        const d = this.dustPuffs[i];
        d.elapsedSec += dt;
        if (d.elapsedSec >= d.durationSec) {
          this.dustPuffs.splice(i, 1);
          continue;
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= Math.pow(0.06, dt);
        d.vy = d.vy * Math.pow(0.1, dt) - 6 * dt;
      }

      this.dustCooldownSec.forEach((remaining, key) => {
        const next = remaining - dt;
        if (next <= 0) {
          this.dustCooldownSec.delete(key);
        } else {
          this.dustCooldownSec.set(key, next);
        }
      });
    }

    // 1. Collect newly spawned floating texts first so spell diffs can cross-reference them
    const currentFtIds = new Set<string>();
    const newFloatingTexts: FloatingText[] = [];
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      currentFtIds.add(ft.id);
      if (!this.prevFloatingIds.has(ft.id)) {
        newFloatingTexts.push(ft);
        if (ft.kind === 'crit') {
          this.triggerShake(3.6);
          this.spawnHitSparks(ft.pos.x, ft.pos.y, 4, '#FDE047', 8.5);
          options.onAudioCue?.('critImpact');
        } else if (ft.kind === 'heal') {
          this.spawnHealSparkles(ft.pos.x, ft.pos.y, 2);
          options.onAudioCue?.('healChime');
        } else if (ft.kind === 'damage') {
          this.spawnHitSparks(ft.pos.x, ft.pos.y, 2, '#FFFDF8', 5.8);
        }
      }
    }
    this.prevFloatingIds = currentFtIds;

    // 2. Diff enemies for deaths, burn detonations & boot dust puffs
    const currentAlive = new Map<string, TrackedEnemySnapshot>();
    const diedThisFrame: TrackedEnemySnapshot[] = [];
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (e.alive) {
        currentAlive.set(e.id, {
          x: e.pos.x,
          y: e.pos.y,
          kind: e.kind,
          wasBurning: e.statuses.some((s) => s.type === 'burn'),
        });
        if (!reducedMotion && dt > 0) {
          const prev = this.prevAliveEnemies.get(e.id);
          if (prev) {
            this.maybeSpawnBootDust(
              `enemy:${e.id}`,
              prev.x,
              prev.y,
              e.pos.x,
              e.pos.y,
              dt,
              e.kind === 'boss' || e.kind === 'great_boss'
                ? 'boss'
                : e.kind === 'elite'
                  ? 'elite'
                  : 'mob',
            );
          }
        }
      }
    }
    this.prevAliveEnemies.forEach((snap, id) => {
      if (!currentAlive.has(id)) {
        diedThisFrame.push(snap);
        this.spawnDeathBurst(snap.x, snap.y, snap.kind);
        if (snap.wasBurning) {
          const isCataclysm = newFloatingTexts.some(
            (ft) =>
              (ft.text === 'CATACLYSM!' || ft.text === 'ASH BLAST!') &&
              Math.hypot(ft.pos.x - snap.x, ft.pos.y - snap.y) <= 44,
          );
          this.spellVfx.spawnBurnDeathDetonation(snap.x, snap.y, isCataclysm, reducedMotion);
          if (isCataclysm && !reducedMotion) {
            this.triggerShake(3.2);
          }
        }
      }
    });

    // 3. Diff meteor_strike zones for exact-frame Meteor impact crater burst & shake
    const currentMeteors = new Map<string, TrackedMeteorSnapshot>();
    for (let i = 0; i < state.groundZones.length; i++) {
      const z = state.groundZones[i];
      if (z.kind === 'meteor_strike') {
        currentMeteors.set(z.id, { x: z.pos.x, y: z.pos.y, radius: z.radius });
      }
    }
    this.prevMeteorZones.forEach((snap, id) => {
      if (!currentMeteors.has(id)) {
        this.spellVfx.spawnMeteorImpact(snap.x, snap.y, snap.radius, reducedMotion);
        if (!reducedMotion) {
          this.triggerShake(6.8);
        }
      }
    });
    this.prevMeteorZones = currentMeteors;

    // 4. Diff spell projectiles for cast circles (on spawn) & impact bursts (on disappear)
    const currentProjs = new Map<string, TrackedProjectileSnapshot>();
    let morganaCastCircleSpawned = false;
    let lyraCastCircleSpawned = false;
    let newFireOrbSpawned = false;

    const livingMorgana = state.heroes.find((h) => h.id === 'morgana' && h.alive);
    const livingLyra = state.heroes.find((h) => h.id === 'lyra' && h.alive);

    for (let i = 0; i < state.projectiles.length; i++) {
      const p = state.projectiles[i];
      currentProjs.set(p.id, this.snapshotProjectile(p));
      if (!this.prevProjectiles.has(p.id)) {
        if (p.kind === 'fire_orb') {
          newFireOrbSpawned = true;
          if (livingMorgana && !morganaCastCircleSpawned) {
            this.spellVfx.spawnCastCircle(livingMorgana, 'pyro', 30, 0.56);
            morganaCastCircleSpawned = true;
          }
        } else if (p.kind === 'bolt') {
          if (livingMorgana && !morganaCastCircleSpawned) {
            this.spellVfx.spawnCastCircle(livingMorgana, 'arcane', 24, 0.44);
            morganaCastCircleSpawned = true;
          }
        } else if (p.kind === 'light_bolt') {
          if (livingLyra && !lyraCastCircleSpawned) {
            this.spellVfx.spawnCastCircle(livingLyra, 'holy_gold', 24, 0.44);
            lyraCastCircleSpawned = true;
          }
        }
      }
    }

    this.prevProjectiles.forEach((snap, id) => {
      if (currentProjs.has(id)) return;
      if (
        snap.kind !== 'bolt' &&
        snap.kind !== 'fire_orb' &&
        snap.kind !== 'light_bolt' &&
        snap.kind !== 'enemy_bolt'
      ) {
        return;
      }

      // Skip projectiles that timed out in mid-air far from their destination
      const distToTarget = Math.hypot(snap.targetX - snap.x, snap.targetY - snap.y);
      if (snap.elapsedSec >= snap.maxLifetimeSec - 0.08 && distToTarget > 48) {
        return;
      }

      const maxTravelStep = snap.speedPxPerSec * 0.22 + 36;
      let ix = distToTarget <= maxTravelStep ? snap.targetX : snap.x;
      let iy = distToTarget <= maxTravelStep ? snap.targetY : snap.y;
      let hitEnemy: CombatEnemy | undefined;

      if (snap.faction === 'hero') {
        if (snap.targetId) {
          hitEnemy = state.enemies.find((e) => e.id === snap.targetId && e.alive);
          if (hitEnemy && Math.hypot(hitEnemy.pos.x - snap.x, hitEnemy.pos.y - snap.y) <= maxTravelStep) {
            ix = hitEnemy.pos.x;
            iy = hitEnemy.pos.y;
          } else if (!hitEnemy) {
            const deadSnap = this.prevAliveEnemies.get(snap.targetId);
            if (deadSnap && Math.hypot(deadSnap.x - snap.x, deadSnap.y - snap.y) <= maxTravelStep) {
              ix = deadSnap.x;
              iy = deadSnap.y;
            }
          }
        }
      } else if (snap.targetId) {
        const hitHero = state.heroes.find((h) => h.id === snap.targetId && h.alive);
        if (hitHero && Math.hypot(hitHero.pos.x - snap.x, hitHero.pos.y - snap.y) <= maxTravelStep) {
          ix = hitHero.pos.x;
          iy = hitHero.pos.y;
        }
      }

      if (snap.kind === 'bolt') {
        this.spellVfx.spawnArcaneBoltImpact(ix, iy, reducedMotion);
      } else if (snap.kind === 'fire_orb') {
        this.spellVfx.spawnFireOrbImpact(ix, iy, snap.aoeRadius ?? 68, reducedMotion);
        if (!reducedMotion) {
          this.triggerShake(2.6);
        }
      } else if (snap.kind === 'light_bolt') {
        let hasJudgment = snap.onHitEffect === 'vulnerability';
        if (!hasJudgment) {
          const checkEnemy =
            hitEnemy ??
            state.enemies.find(
              (e) => e.alive && Math.hypot(e.pos.x - ix, e.pos.y - iy) <= e.radius + 22,
            );
          if (
            checkEnemy &&
            checkEnemy.statuses.some(
              (s) => s.type === 'vulnerability' && s.sourceTag === 'luminous_judgment',
            )
          ) {
            hasJudgment = true;
          }
        }
        this.spellVfx.spawnLightBoltImpact(ix, iy, hasJudgment, reducedMotion);
      } else if (snap.kind === 'enemy_bolt') {
        this.spellVfx.spawnEnemyBoltImpact(ix, iy, reducedMotion);
      }
    });
    this.prevProjectiles = currentProjs;

    // Now safe to update prevAliveEnemies after projectile impact lookup
    this.prevAliveEnemies = currentAlive;

    // 5. Detect newly applied/refreshed spell status tags across heroes
    const nextHeroStatusRem = new Map<string, number>();
    const newlyAppliedTagsByHero = new Map<HeroId, Set<string>>();
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      this.recordHeroTrackedStatusTags(h, nextHeroStatusRem);
      for (let j = 0; j < TRACKED_SPELL_BUFF_TAGS.length; j++) {
        const tag = TRACKED_SPELL_BUFF_TAGS[j];
        const key = `${h.id}:${tag}`;
        const currRem = nextHeroStatusRem.get(key);
        if (currRem === undefined) continue;
        const prevRem = this.prevHeroStatusRem.get(key);
        if (prevRem === undefined || currRem > prevRem + 0.35) {
          let set = newlyAppliedTagsByHero.get(h.id);
          if (!set) {
            set = new Set<string>();
            newlyAppliedTagsByHero.set(h.id, set);
          }
          set.add(tag);
        }
      }
    }
    this.prevHeroStatusRem = nextHeroStatusRem;

    // 6. Diff heroes for movement dust, Skill 1/2 casts, Ultimates, Aether Bubble & Guardian Angel
    let lyraSkillHealUsedThisFrame = false;

    for (let i = 0; i < state.heroes.length; i++) {
      const hero = state.heroes[i];
      const prevPos = this.prevHeroPos.get(hero.id);
      if (hero.alive && prevPos && !reducedMotion && dt > 0) {
        this.maybeSpawnBootDust(
          `hero:${hero.id}`,
          prevPos.x,
          prevPos.y,
          hero.pos.x,
          hero.pos.y,
          dt,
          'hero',
        );
      }
      this.prevHeroPos.set(hero.id, { x: hero.pos.x, y: hero.pos.y });

      const prevUlt = this.prevHeroUltAnim.get(hero.id) ?? 99;
      if (hero.alive && hero.lastUltAnimSec < prevUlt - 0.01 && hero.lastUltAnimSec < 0.15) {
        if (!reducedMotion) {
          this.triggerShake(7.5);
        }
        this.spawnUltimateBurst(hero.pos.x, hero.pos.y);
        options.onAudioCue?.('ultimate');
        options.onHeroUltimate?.(hero.id);

        if (hero.id === 'morgana') {
          const isChrono =
            (hero.activeBranch === 'B' && (hero.stats.talentRanks['mor_b_4'] ?? 0) > 0) ||
            state.groundZones.some((z) => z.kind === 'chrono_dome' && z.elapsedSec < 0.25);
          this.spellVfx.spawnCastCircle(hero, isChrono ? 'chrono' : 'pyro', 40, 0.85);
          morganaCastCircleSpawned = true;
        } else if (hero.id === 'lyra') {
          lyraSkillHealUsedThisFrame = true;
          lyraCastCircleSpawned = true;
          const isSolar =
            (hero.activeBranch === 'B' && (hero.stats.talentRanks['lyr_b_4'] ?? 0) > 0) ||
            newFloatingTexts.some((ft) => ft.text === 'SOLAR ASCENSION!');
          if (isSolar) {
            this.spellVfx.spawnSolarAscension(hero, state.heroes, reducedMotion);
          } else {
            this.spellVfx.spawnDivineSanctuary(
              hero,
              state.heroes,
              Math.hypot(state.arena.width, state.arena.height),
              reducedMotion,
            );
          }
        }
      }
      this.prevHeroUltAnim.set(hero.id, hero.lastUltAnimSec);

      const prevS1 = this.prevHeroSkill1Cd.get(hero.id) ?? hero.skill1CooldownSec;
      const prevS2 = this.prevHeroSkill2Cd.get(hero.id) ?? hero.skill2CooldownSec;
      const skill1JustCast =
        hero.alive &&
        ((prevS1 <= 0.15 && hero.skill1CooldownSec > 1.0) ||
          (prevS1 <= 0.25 && hero.skill1CooldownSec > prevS1 + 1.0));
      const skill2JustCast =
        hero.alive &&
        ((prevS2 <= 0.15 && hero.skill2CooldownSec > 1.0) ||
          (prevS2 <= 0.25 && hero.skill2CooldownSec > prevS2 + 1.0));

      // Morgana Skill 1 point-blank Fire Orb fallback (if it spawned & detonated inside one substep)
      if (hero.id === 'morgana' && skill1JustCast && !newFireOrbSpawned) {
        if (!morganaCastCircleSpawned) {
          this.spellVfx.spawnCastCircle(hero, 'pyro', 30, 0.56);
          morganaCastCircleSpawned = true;
        }
        const shockwaveRank =
          hero.activeBranch === 'A' ? (hero.stats.talentRanks['mor_a_3a'] ?? 0) : 0;
        const aoeRadius = 68 * (1 + shockwaveRank * 0.15);
        const targetEnemy = hero.targetId
          ? state.enemies.find((e) => e.id === hero.targetId && e.alive)
          : undefined;
        const bx = targetEnemy ? targetEnemy.pos.x : hero.pos.x + Math.cos(hero.facingRad) * 26;
        const by = targetEnemy ? targetEnemy.pos.y : hero.pos.y + Math.sin(hero.facingRad) * 26;
        this.spellVfx.spawnFireOrbImpact(bx, by, aoeRadius, reducedMotion);
        if (!reducedMotion) {
          this.triggerShake(2.6);
        }
      }

      // Morgana Skill 2: Elemental Nova (Pyromancy/Base) vs Stasis Field (Chronomancy)
      if (hero.id === 'morgana' && skill2JustCast) {
        const hasStasis =
          (hero.activeBranch === 'B' && (hero.stats.talentRanks['mor_b_2'] ?? 0) > 0) ||
          state.enemies.some(
            (e) =>
              e.alive &&
              e.statuses.some((s) => s.sourceTag === 'stasis_field' && s.remainingSec > 3.6),
          );
        const shockwaveRank =
          hero.activeBranch === 'A' ? (hero.stats.talentRanks['mor_a_3a'] ?? 0) : 0;
        const radius = (hasStasis ? 115 : 98) * (1 + shockwaveRank * 0.15);
        const center = this.resolveMorganaNovaCenter(state, hero, radius, hasStasis, diedThisFrame);

        if (hasStasis) {
          this.spellVfx.spawnCastCircle(hero, 'chrono', 34, 0.62);
          this.spellVfx.spawnStasisField(center.x, center.y, radius, reducedMotion);
        } else {
          this.spellVfx.spawnCastCircle(hero, 'pyro', 34, 0.62);
          this.spellVfx.spawnElementalNova(center.x, center.y, radius, reducedMotion);
          if (!reducedMotion) {
            this.triggerShake(3.4);
          }
        }
        morganaCastCircleSpawned = true;
      }

      // Lyra Skill 1: Radiant Heal (healing tether beam + rising vertical sunlit pillar)
      if (hero.id === 'lyra' && skill1JustCast) {
        const targetAlly = this.resolveRadiantHealTarget(
          state,
          newFloatingTexts,
          newlyAppliedTagsByHero,
        );
        if (targetAlly) {
          this.spellVfx.spawnRadiantHeal(hero, targetAlly, reducedMotion);
          lyraSkillHealUsedThisFrame = true;
          lyraCastCircleSpawned = true;
        }
      }

      // Lyra Skill 2: Renewing Prayer / Protective Halo vs Discipline Atonement
      if (hero.id === 'lyra' && skill2JustCast) {
        const isAtonement =
          (hero.activeBranch === 'B' && (hero.stats.talentRanks['lyr_b_2'] ?? 0) > 0) ||
          hero.statuses.some((s) => s.type === 'atonement' && s.remainingSec > 7.4);
        if (isAtonement) {
          this.spellVfx.spawnAtonementCast(hero, reducedMotion);
        } else {
          const hasHalo =
            (hero.activeBranch === 'A' && (hero.stats.talentRanks['lyr_a_2'] ?? 0) > 0) ||
            state.heroes.some(
              (h) => h.alive && (newlyAppliedTagsByHero.get(h.id)?.has('protective_halo') ?? false),
            );
          const blessed = this.resolveRenewingPrayerTargets(
            state,
            newlyAppliedTagsByHero,
            hasHalo ? 2 : 1,
          );
          this.spellVfx.spawnRenewingPrayer(hero, blessed, hasHalo, reducedMotion);
        }
        lyraCastCircleSpawned = true;
      }

      this.prevHeroSkill1Cd.set(hero.id, hero.skill1CooldownSec);
      this.prevHeroSkill2Cd.set(hero.id, hero.skill2CooldownSec);

      // Standard attack anim detection (melee smears, audio cues & fallback cast circles)
      const prevAtk = this.prevHeroAttackAnim.get(hero.id) ?? 99;
      if (hero.alive && hero.lastAttackAnimSec < prevAtk - 0.01 && hero.lastAttackAnimSec < 0.12) {
        this.onHeroAttackTriggered(hero, options.onAudioCue);
        if (hero.id === 'morgana' && !morganaCastCircleSpawned) {
          this.spellVfx.spawnCastCircle(hero, 'arcane', 24, 0.44);
          morganaCastCircleSpawned = true;
        } else if (hero.id === 'lyra' && !lyraCastCircleSpawned) {
          this.spellVfx.spawnCastCircle(hero, 'holy_gold', 24, 0.44);
          lyraCastCircleSpawned = true;
        }
      }
      this.prevHeroAttackAnim.set(hero.id, hero.lastAttackAnimSec);

      // Aether Bubble cast arc when Morgana's passive shield applies/refreshes on any ally
      const heroNewTags = newlyAppliedTagsByHero.get(hero.id);
      if (hero.alive && heroNewTags?.has('aether_bubble') && livingMorgana) {
        this.spellVfx.spawnAetherBubbleCast(livingMorgana, hero, reducedMotion);
      }

      // Guardian Angel death-save via guardian_angel_shield status detection
      if (hero.alive && heroNewTags?.has('guardian_angel_shield')) {
        this.maybeTriggerGuardianAngelVfx(hero, state.elapsedSec, reducedMotion);
      }
    }

    // Update prevHeroHp snapshot after Radiant Heal targeting checks
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      this.prevHeroHp.set(h.id, h.hp);
    }

    // 7. Floating-text driven spell cues: Guardian Angel & Discipline Atonement reactive heal tethers
    const lyraHasAtonement =
      livingLyra !== undefined && livingLyra.statuses.some((s) => s.type === 'atonement');

    for (let i = 0; i < newFloatingTexts.length; i++) {
      const ft = newFloatingTexts[i];
      if (ft.text === 'GUARDIAN ANGEL!') {
        const saved = this.findClosestLivingHero(state, ft.pos.x, ft.pos.y, 56);
        if (saved) {
          this.maybeTriggerGuardianAngelVfx(saved, state.elapsedSec, reducedMotion);
        }
      } else if (
        ft.kind === 'heal' &&
        lyraHasAtonement &&
        livingLyra &&
        !lyraSkillHealUsedThisFrame &&
        state.elapsedSec - this.lastAtonementTetherSec >= 0.14
      ) {
        const healedAlly = this.findClosestLivingHero(state, ft.pos.x, ft.pos.y, 58);
        if (healedAlly) {
          this.spellVfx.spawnAtonementHealTether(livingLyra, healedAlly, reducedMotion);
          this.lastAtonementTetherSec = state.elapsedSec;
        }
      }
    }

    // 8. Diff telegraphs resolving for dramatic Boss/Elite impact shockwave & shake
    const activeTelegraphs = new Map<string, TrackedTelegraphSnapshot>();
    for (let i = 0; i < state.telegraphs.length; i++) {
      const tg = state.telegraphs[i];
      if (!tg.resolved) {
        activeTelegraphs.set(tg.id, { origin: { ...tg.origin }, radius: tg.radius });
      }
    }
    this.prevActiveTelegraphs.forEach((snap, id) => {
      if (!activeTelegraphs.has(id)) {
        if (!reducedMotion) {
          this.triggerShake(5.4);
        }
        this.spawnTelegraphShockwave(snap.origin.x, snap.origin.y, snap.radius);
      }
    });
    this.prevActiveTelegraphs = activeTelegraphs;
  }

  private snapshotProjectile(p: Projectile): TrackedProjectileSnapshot {
    return {
      id: p.id,
      kind: p.kind,
      faction: p.faction,
      sourceId: p.sourceId,
      x: p.pos.x,
      y: p.pos.y,
      targetX: p.targetPos.x,
      targetY: p.targetPos.y,
      targetId: p.targetId,
      aoeRadius: p.aoeRadius,
      speedPxPerSec: p.speedPxPerSec,
      elapsedSec: p.elapsedSec,
      maxLifetimeSec: p.maxLifetimeSec,
      onHitEffect: p.onHitEffect,
    };
  }

  private recordHeroTrackedStatusTags(hero: CombatHero, out: Map<string, number>): void {
    for (let i = 0; i < hero.statuses.length; i++) {
      const s = hero.statuses[i];
      const tag = s.sourceTag;
      if (!tag) continue;
      for (let j = 0; j < TRACKED_SPELL_BUFF_TAGS.length; j++) {
        if (tag === TRACKED_SPELL_BUFF_TAGS[j]) {
          const key = `${hero.id}:${tag}`;
          const prev = out.get(key) ?? 0;
          if (s.remainingSec > prev) {
            out.set(key, s.remainingSec);
          }
          break;
        }
      }
    }
  }

  private maybeTriggerGuardianAngelVfx(
    hero: CombatHero,
    elapsedSec: number,
    reducedMotion: boolean,
  ): void {
    const last = this.guardianAngelDedupSec.get(hero.id) ?? -10;
    if (elapsedSec - last < 0.75) return;
    this.guardianAngelDedupSec.set(hero.id, elapsedSec);
    this.spellVfx.spawnGuardianAngelSave(hero, reducedMotion);
    if (!reducedMotion) {
      this.triggerShake(4.2);
    }
  }

  private findClosestLivingHero(
    state: CombatState,
    x: number,
    y: number,
    maxDist: number,
  ): CombatHero | null {
    let best: CombatHero | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      const d = Math.hypot(h.pos.x - x, h.pos.y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  private resolveMorganaNovaCenter(
    state: CombatState,
    morgana: CombatHero,
    radius: number,
    hasStasis: boolean,
    diedThisFrame: TrackedEnemySnapshot[],
  ): Vec2 {
    // Gather recently hit / stasis-tagged living enemies + enemies slain on this exact frame
    const candidates: Array<{ x: number; y: number; weight: number }> = [];
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive) continue;
      const hitFresh = e.lastHitAnimSec < 0.12;
      const stasisFresh =
        hasStasis &&
        e.statuses.some((s) => s.sourceTag === 'stasis_field' && s.remainingSec > 3.6);
      if (hitFresh || stasisFresh) {
        candidates.push({
          x: e.pos.x,
          y: e.pos.y,
          weight:
            e.kind === 'boss' || e.kind === 'great_boss'
              ? 1.5
              : e.kind === 'elite'
                ? 1.25
                : 1,
        });
      }
    }
    for (let i = 0; i < diedThisFrame.length; i++) {
      const d = diedThisFrame[i];
      candidates.push({ x: d.x, y: d.y, weight: 1.1 });
    }

    // Fallback to all living enemies if none had a fresh hit flag
    if (candidates.length === 0) {
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        if (!e.alive) continue;
        candidates.push({
          x: e.pos.x,
          y: e.pos.y,
          weight: e.kind === 'boss' || e.kind === 'great_boss' ? 1.5 : 1,
        });
      }
    }

    if (candidates.length > 0) {
      const r2 = radius * radius;
      let best = candidates[0];
      let bestScore = -1;
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        let score = 0;
        for (let j = 0; j < candidates.length; j++) {
          const dx = c.x - candidates[j].x;
          const dy = c.y - candidates[j].y;
          if (dx * dx + dy * dy <= r2) {
            score += candidates[j].weight;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return { x: best.x, y: best.y };
    }

    const target = morgana.targetId
      ? state.enemies.find((e) => e.id === morgana.targetId && e.alive)
      : undefined;
    if (target) {
      return { x: target.pos.x, y: target.pos.y };
    }
    return {
      x: clamp(morgana.pos.x + Math.cos(morgana.facingRad) * 90, 48, state.arena.width - 48),
      y: clamp(morgana.pos.y + Math.sin(morgana.facingRad) * 90, 48, state.arena.height - 48),
    };
  }

  private resolveRadiantHealTarget(
    state: CombatState,
    newFloatingTexts: FloatingText[],
    newlyAppliedTagsByHero: Map<HeroId, Set<string>>,
  ): CombatHero | null {
    // 1. Exact match via Blessed Mantle or Battle Hymn freshly applied on Radiant Heal
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      const tags = newlyAppliedTagsByHero.get(h.id);
      if (tags && (tags.has('blessed_mantle') || tags.has('battle_hymn'))) {
        return h;
      }
    }

    // 2. Match hero whose HP jumped up this frame (picking lowest HP% among healed heroes)
    let bestGained: CombatHero | null = null;
    let bestGainedRatio = Infinity;
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      const prevHp = this.prevHeroHp.get(h.id) ?? h.hp;
      if (h.hp > prevHp) {
        const ratio = h.hp / Math.max(1, h.maxHp);
        if (ratio < bestGainedRatio) {
          bestGainedRatio = ratio;
          bestGained = h;
        }
      }
    }
    if (bestGained) return bestGained;

    // 3. Match closest living hero to a fresh 'heal' floating text
    for (let i = 0; i < newFloatingTexts.length; i++) {
      const ft = newFloatingTexts[i];
      if (ft.kind === 'heal') {
        const match = this.findClosestLivingHero(state, ft.pos.x, ft.pos.y, 58);
        if (match) return match;
      }
    }

    // 4. Deterministic fallback: lowest HP% living ally (exact Radiant Heal rule)
    let lowest: CombatHero | null = null;
    let lowestRatio = Infinity;
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      const ratio = h.hp / Math.max(1, h.maxHp);
      if (ratio < lowestRatio) {
        lowestRatio = ratio;
        lowest = h;
      }
    }
    return lowest;
  }

  private resolveRenewingPrayerTargets(
    state: CombatState,
    newlyAppliedTagsByHero: Map<HeroId, Set<string>>,
    fallbackCount: number,
  ): CombatHero[] {
    const blessed: CombatHero[] = [];
    for (let i = 0; i < state.heroes.length; i++) {
      const h = state.heroes[i];
      if (!h.alive) continue;
      const tags = newlyAppliedTagsByHero.get(h.id);
      if (tags && (tags.has('renewing_prayer') || tags.has('protective_halo'))) {
        blessed.push(h);
      }
    }
    if (blessed.length > 0) return blessed;

    return state.heroes
      .filter((h) => h.alive)
      .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))
      .slice(0, fallbackCount);
  }

  private triggerShake(intensity: number): void {
    void intensity;
    this.shakeIntensity = 0;
  }

  private pushParticle(p: CelParticle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private pushSmear(s: CelSlashSmear): void {
    if (this.smears.length >= MAX_SMEARS) {
      this.smears.shift();
    }
    this.smears.push(s);
  }

  private maybeSpawnBootDust(
    unitKey: string,
    prevX: number,
    prevY: number,
    x: number,
    y: number,
    dt: number,
    tier: 'hero' | 'boss' | 'elite' | 'mob',
  ): void {
    const dx = x - prevX;
    const dy = y - prevY;
    const dist = Math.hypot(dx, dy);
    const speed = dist / dt;
    if (speed < 26 || dist < 0.01) return;
    if (this.dustCooldownSec.has(unitKey)) return;

    // Reserve dust budget for heroes/elites/bosses when courtyard has dense swarms
    if (tier === 'mob' && this.dustPuffs.length >= MAX_DUST_PUFFS - 8) return;

    const dirX = dx / dist;
    const dirY = dy / dist;

    const cooldown =
      tier === 'hero'
        ? 0.24 + Math.random() * 0.14
        : tier === 'boss'
          ? 0.25 + Math.random() * 0.15
          : tier === 'elite'
            ? 0.36 + Math.random() * 0.18
            : 0.72 + Math.random() * 0.45;
    this.dustCooldownSec.set(unitKey, cooldown);

    const baseRadius =
      tier === 'boss'
        ? 3.6 + Math.random() * 1.4
        : tier === 'elite'
          ? 2.8 + Math.random() * 1.1
          : tier === 'hero'
            ? 2.4 + Math.random() * 1.0
            : 2.0 + Math.random() * 0.9;

    if (this.dustPuffs.length >= MAX_DUST_PUFFS) {
      this.dustPuffs.shift();
    }
    this.dustPuffs.push({
      x: x - dirX * 5 + (Math.random() - 0.5) * 5,
      y: y + SPRITE_BOOT_OFFSET_Y - dirY * 2 + (Math.random() - 0.5) * 2.5,
      vx: -dirX * (10 + Math.random() * 10) + (Math.random() - 0.5) * 8,
      vy: -dirY * (6 + Math.random() * 6) - 5,
      radius: baseRadius,
      elapsedSec: 0,
      durationSec: 0.26 + Math.random() * 0.14,
    });
  }

  private drawBootDustPuffs(
    ctx: CanvasRenderingContext2D,
    theme: DungeonArenaPalette,
  ): void {
    if (this.dustPuffs.length === 0) return;
    ctx.save();
    for (let i = 0; i < this.dustPuffs.length; i++) {
      const d = this.dustPuffs[i];
      const progress = clamp(d.elapsedSec / Math.max(0.05, d.durationSec), 0, 1);
      const alpha = (1 - progress) * 0.42;
      if (alpha <= 0.02) continue;

      const r = d.radius * (0.72 + progress * 0.85);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = theme.dustLight;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, r * 1.2, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.dustDark;
      ctx.beginPath();
      ctx.ellipse(d.x + r * 0.22, d.y + r * 0.2, r * 0.78, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private onHeroAttackTriggered(
    hero: CombatHero,
    onAudioCue?: (cue: CombatAudioCue) => void,
  ): void {
    if (hero.id === 'valeria' || hero.role === 'tank') {
      this.smearFlipToggle = this.smearFlipToggle === 1 ? -1 : 1;
      this.pushSmear({
        x: hero.pos.x + Math.cos(hero.facingRad) * 9,
        y: hero.pos.y - 14 + Math.sin(hero.facingRad) * 8,
        angleRad: hero.facingRad,
        radius: 26,
        arcSpan: 1.65,
        color: 'rgba(59, 130, 246, 0.85)',
        highlightColor: '#FEF08A',
        elapsedSec: 0,
        durationSec: 0.2,
        flip: this.smearFlipToggle,
      });
      onAudioCue?.('swordHit');
    } else if (hero.id === 'kael' || hero.role === 'dps_melee') {
      const isScifiKael = hero.id === 'kael' && hero.skinId === 'scifi';
      this.smearFlipToggle = this.smearFlipToggle === 1 ? -1 : 1;
      this.pushSmear({
        x: hero.pos.x + Math.cos(hero.facingRad) * 10,
        y: hero.pos.y - 14 + Math.sin(hero.facingRad) * 9,
        angleRad: hero.facingRad,
        radius: 25,
        arcSpan: 1.9,
        color: isScifiKael ? 'rgba(225, 29, 72, 0.92)' : 'rgba(239, 68, 68, 0.88)',
        highlightColor: isScifiKael ? '#FDA4AF' : '#FFFFFF',
        elapsedSec: 0,
        durationSec: 0.17,
        flip: this.smearFlipToggle,
      });
      onAudioCue?.('swordHit');
    } else if (hero.id === 'sylva' || hero.role === 'dps_ranged') {
      onAudioCue?.('arrowShot');
    } else if (hero.id === 'morgana' || hero.role === 'dps_mage') {
      const anchor = getHeroSpellAnchor(hero);
      const isFireCast =
        (hero.skill1MaxCooldownSec > 0 &&
          hero.skill1MaxCooldownSec - hero.skill1CooldownSec < 0.25 &&
          hero.skill1CooldownSec > 0.5) ||
        (hero.skill2MaxCooldownSec > 0 &&
          hero.skill2MaxCooldownSec - hero.skill2CooldownSec < 0.25 &&
          hero.skill2CooldownSec > 0.5 &&
          !(hero.activeBranch === 'B' && (hero.stats.talentRanks['mor_b_2'] ?? 0) > 0));
      const isChronoCast =
        hero.activeBranch === 'B' &&
        hero.skill2MaxCooldownSec > 0 &&
        hero.skill2MaxCooldownSec - hero.skill2CooldownSec < 0.25 &&
        hero.skill2CooldownSec > 0.5 &&
        (hero.stats.talentRanks['mor_b_2'] ?? 0) > 0;
      const sparkColor = isChronoCast ? '#38BDF8' : isFireCast ? '#FB923C' : '#C084FC';
      this.spawnHitSparks(anchor.x, anchor.y, 2, sparkColor, 5.2);
      onAudioCue?.('spellCast');
    } else if (hero.id === 'lyra' || hero.role === 'healer') {
      const anchor = getHeroSpellAnchor(hero);
      this.spawnHitSparks(anchor.x, anchor.y, 2, '#FEF08A', 4.8);
      onAudioCue?.('spellCast');
    } else {
      onAudioCue?.('spellCast');
    }
  }

  private spawnHitSparks(
    x: number,
    y: number,
    count: number,
    color: string,
    radius: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 48 + Math.random() * 68;
      this.pushParticle({
        kind: 'star_spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: radius * (0.75 + Math.random() * 0.45),
        color,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 9,
        elapsedSec: 0,
        durationSec: 0.24 + Math.random() * 0.14,
      });
    }
  }

  private spawnHealSparkles(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.pushParticle({
        kind: 'heal_plus',
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 20,
        radius: 5 + Math.random() * 2,
        color: i % 2 === 0 ? '#4ADE80' : '#FDE047',
        rotation: 0,
        vRot: 0,
        elapsedSec: 0,
        durationSec: 0.5 + Math.random() * 0.18,
      });
    }
  }

  private spawnDeathBurst(x: number, y: number, kind: EnemyKind): void {
    const isBoss = kind === 'boss' || kind === 'great_boss';
    const isElite = kind === 'elite';

    // Puffy cel-shaded comic smoke burst
    const puffs = isBoss ? 8 : isElite ? 6 : 4;
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (isBoss ? 55 : 32) + Math.random() * 38;
      this.pushParticle({
        kind: 'smoke_puff',
        x: x + Math.cos(a) * 4,
        y: y + Math.sin(a) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        radius: (isBoss ? 10 : isElite ? 8 : 6) + Math.random() * 3,
        color: '#FFFDF8',
        shadeColor: '#D6CBB8',
        rotation: 0,
        vRot: 0,
        elapsedSec: 0,
        durationSec: 0.36 + Math.random() * 0.2,
      });
    }

    // Comic hit stars
    this.spawnHitSparks(x, y, isBoss ? 6 : 3, '#FDE047', isBoss ? 9.5 : 6.5);

    // Golden celebratory loot sparkles + camera micro-shake on Elite & Boss deaths
    if (isElite || isBoss) {
      this.triggerShake(isBoss ? 8.8 : 4.6);
      const sparkles = isBoss ? 10 : 6;
      for (let i = 0; i < sparkles; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 70;
        this.pushParticle({
          kind: 'loot_sparkle',
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 28,
          radius: (isBoss ? 7.5 : 5.8) + Math.random() * 2.5,
          color: i % 3 === 0 ? '#FEF08A' : '#FBBF24',
          rotation: Math.random() * 0.6,
          vRot: (Math.random() - 0.5) * 4,
          elapsedSec: 0,
          durationSec: 0.58 + Math.random() * 0.25,
        });
      }
    }
  }

  private spawnUltimateBurst(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spd = 72 + Math.random() * 48;
      this.pushParticle({
        kind: i % 2 === 0 ? 'loot_sparkle' : 'star_spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 7.5 + Math.random() * 3,
        color: i % 2 === 0 ? '#FDE047' : '#FFFDF8',
        rotation: a,
        vRot: 5,
        elapsedSec: 0,
        durationSec: 0.44 + Math.random() * 0.16,
      });
    }
  }

  private spawnTelegraphShockwave(x: number, y: number, radius: number): void {
    const count = 6;
    const edgeR = Math.min(44, radius * 0.45);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.pushParticle({
        kind: 'smoke_puff',
        x: x + Math.cos(a) * edgeR,
        y: y + Math.sin(a) * edgeR,
        vx: Math.cos(a) * 52,
        vy: Math.sin(a) * 52,
        radius: 7.5,
        color: '#FECACA',
        shadeColor: '#F87171',
        rotation: 0,
        vRot: 0,
        elapsedSec: 0,
        durationSec: 0.34,
      });
    }
    this.spawnHitSparks(x, y, 4, '#FB923C', 8);
  }

  private drawFloor(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    zoneId: DungeonZoneId,
    theme: DungeonArenaPalette,
    cleanupPhase: boolean,
    t: number,
    reducedMotion: boolean,
  ): FloorCropTransform | null {
    const floorImg = sharedImageBank.getArenaFloor(zoneId);
    let crop: FloorCropTransform | null = null;

    if (floorImg) {
      const natW = floorImg.naturalWidth;
      const natH = floorImg.naturalHeight;
      const imgAspect = natW / Math.max(1, natH);
      const boxAspect = w / Math.max(1, h);
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;

      if (imgAspect > boxAspect) {
        sw = natH * boxAspect;
        sx = (natW - sw) * 0.5;
      } else {
        sh = natW / boxAspect;
        sy = (natH - sh) * 0.5;
      }

      ctx.drawImage(floorImg, sx, sy, sw, sh, 0, 0, w, h);
      crop = { sx, sy, sw, sh, natW, natH };
    } else {
      // Dark subterranean dungeon flagstone fallback while zone artwork decodes
      ctx.fillStyle = theme.fallbackBase;
      ctx.fillRect(0, 0, w, h);

      const tileSize = 44;
      const cols = Math.ceil(w / tileSize);
      const rows = Math.ceil(h / tileSize);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = (r * 11 + c * 17) % 7;
          ctx.fillStyle =
            hash === 0
              ? theme.fallbackTileLight
              : hash === 3
                ? theme.fallbackTileDark
                : 'rgba(255, 255, 255, 0.03)';
          ctx.fillRect(c * tileSize + 1.5, r * tileSize + 1.5, tileSize - 3, tileSize - 3);
        }
      }

      ctx.lineWidth = 1.4;
      ctx.strokeStyle = theme.fallbackMortar;
      ctx.beginPath();
      for (let x = tileSize; x < w; x += tileSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = tileSize; y < h; y += tileSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.strokeStyle = theme.fallbackMedallion;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle zone atmosphere glaze
    ctx.fillStyle = theme.tintRgba;
    ctx.fillRect(0, 0, w, h);

    // Subtle central readability bloom + deep shadowy dungeon corner vignette
    const depthGrad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      24,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    depthGrad.addColorStop(0, theme.centerGlowRgba);
    depthGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0)');
    depthGrad.addColorStop(1, theme.vignetteRgba);
    ctx.fillStyle = depthGrad;
    ctx.fillRect(0, 0, w, h);

    if (cleanupPhase) {
      const pulseAlpha = reducedMotion ? 0.24 : 0.18 + Math.sin(t * 3.5) * 0.08;
      ctx.strokeStyle = `rgba(245, 158, 11, ${pulseAlpha.toFixed(3)})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    }

    return crop;
  }

  private mapTorchAnchorToCanvas(
    u: number,
    v: number,
    w: number,
    h: number,
    crop: FloorCropTransform | null,
  ): { x: number; y: number } {
    if (!crop) {
      return { x: u * w, y: v * h };
    }
    return {
      x: ((u * crop.natW - crop.sx) / Math.max(1, crop.sw)) * w,
      y: ((v * crop.natH - crop.sy) / Math.max(1, crop.sh)) * h,
    };
  }

  /**
   * Brings every painted dungeon wall torch & fire brazier alive with 60 FPS flickering
   * firelight pools cast across the dark stone flagstones + dancing flame cores.
   */
  private drawDynamicDungeonTorches(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: DungeonArenaPalette,
    crop: FloorCropTransform | null,
    t: number,
    reducedMotion: boolean,
  ): void {
    const anchors = theme.torchAnchors;
    if (anchors.length === 0) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const pos = this.mapTorchAnchorToCanvas(a.u, a.v, w, h, crop);
      if (pos.x < -30 || pos.x > w + 30 || pos.y < -30 || pos.y > h + 30) {
        continue;
      }

      const flicker = reducedMotion
        ? 0
        : Math.sin(t * 9.6 + i * 2.13) * 0.58 +
          Math.cos(t * 16.4 + i * 1.37) * 0.42;

      const glowR = (52 + flicker * 7.5) * a.scale;
      const peakAlpha = clamp((0.28 + flicker * 0.055) * a.scale, 0.14, 0.42);
      const midAlpha = peakAlpha * 0.42;

      const grad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, glowR);
      grad.addColorStop(0, `rgba(${theme.torchGlowRgb}, ${peakAlpha.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(${theme.torchGlowRgb}, ${midAlpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${theme.torchGlowRgb}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Dancing warm inner flame spark directly over the painted brazier bowl
      if (!reducedMotion) {
        const swayX = Math.sin(t * 13.5 + i * 3.1) * 1.6 * a.scale;
        const swayY = -1.4 + Math.cos(t * 11.2 + i * 1.9) * 1.1 * a.scale;
        const coreR = (4.2 + flicker * 1.1) * a.scale;

        ctx.fillStyle = theme.torchMid;
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.arc(pos.x + swayX * 0.6, pos.y + swayY, coreR * 1.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = theme.torchCore;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(pos.x + swayX, pos.y + swayY - 0.8, coreR * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    ctx.restore();
  }

  /**
   * Subtle ambient torch embers / arcane sparks rising from perimeter braziers.
   */
  private drawAmbientDungeonEmbers(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: DungeonArenaPalette,
    crop: FloorCropTransform | null,
    t: number,
  ): void {
    const anchors = theme.torchAnchors;
    if (anchors.length === 0) return;

    ctx.save();
    const emberCount = Math.min(16, anchors.length * 2);
    for (let i = 0; i < emberCount; i++) {
      const anchor = anchors[i % anchors.length];
      const origin = this.mapTorchAnchorToCanvas(anchor.u, anchor.v, w, h, crop);
      const speed = 0.34 + (i % 3) * 0.11;
      const phase = (t * speed + i * 0.41) % 1;
      const alpha = Math.sin(phase * Math.PI) * 0.82;
      if (alpha <= 0.04) continue;

      const driftX =
        Math.sin(t * 2.7 + i * 2.2) * 8 +
        (anchor.u < 0.5 ? 1 : -1) * phase * 14;
      const driftY = -phase * 28;
      const ex = origin.x + driftX;
      const ey = origin.y + driftY;
      const r = (1.9 - phase * 0.85) * Math.min(1.2, anchor.scale);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = theme.emberColors[i % theme.emberColors.length];
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(0.8, r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draws flat matte cel-shaded Zone-Themed Dungeon Archway Gates flush to whichever wall
   * (North / South / East / West) each doorway sits on.
   * Active phase: open iron-bound dark dungeon arch with live enemy entry threshold pulse & blazing braziers.
   * Cleanup phase: heavy iron portcullis grate sealed shut.
   */
  private drawCastleGates(
    ctx: CanvasRenderingContext2D,
    gates: Vec2[],
    arena: ArenaBounds,
    enemies: CombatEnemy[],
    theme: DungeonArenaPalette,
    cleanupPhase: boolean,
    t: number,
    reducedMotion: boolean,
  ): void {
    const w = arena.width;
    const h = arena.height;
    const wallInset = 8;

    for (let i = 0; i < gates.length; i++) {
      const p = gates[i];

      // Determine closest perimeter wall so doorway aligns flush & faces inward (+y local)
      const dTop = p.y;
      const dBottom = h - p.y;
      const dLeft = p.x;
      const dRight = w - p.x;

      let anchorX = p.x;
      let anchorY = wallInset;
      let rotRad = 0; // local +y = South (inward from North wall)
      let isNorthMainGate = false;

      if (dTop <= dBottom && dTop <= dLeft && dTop <= dRight) {
        anchorX = p.x;
        anchorY = wallInset;
        rotRad = 0;
        isNorthMainGate = true;
      } else if (dBottom <= dTop && dBottom <= dLeft && dBottom <= dRight) {
        anchorX = p.x;
        anchorY = h - wallInset;
        rotRad = Math.PI;
      } else if (dRight <= dLeft) {
        anchorX = w - wallInset;
        anchorY = p.y;
        rotRad = Math.PI / 2;
      } else {
        anchorX = wallInset;
        anchorY = p.y;
        rotRad = -Math.PI / 2;
      }

      // Check if an enemy is actively marching through this doorway
      let enemyAtDoorway = false;
      if (!cleanupPhase) {
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (!e.alive) continue;
          const dx = e.pos.x - p.x;
          const dy = e.pos.y - p.y;
          if (dx * dx + dy * dy <= 44 * 44) {
            enemyAtDoorway = true;
            break;
          }
        }
      }

      ctx.save();
      ctx.translate(anchorX, anchorY);
      ctx.rotate(rotRad);

      // Compact ~58px wide x 23px deep dark dungeon archway flush to the wall (y = 0 -> +23 inward)

      // 1. Deep shadow cast onto dark dungeon flagstones
      ctx.fillStyle = 'rgba(5, 7, 13, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-30, 13, 60, 12, 3);
      ctx.fill();

      // 2. Zone-colored dark stone threshold step blending into arena floor
      ctx.fillStyle = theme.gateStoneMid;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, 14, 48, 9, 2);
      ctx.fill();
      ctx.stroke();

      // Matte lower step riser & stone block joints
      ctx.fillStyle = theme.gateStoneDark;
      ctx.fillRect(-23, 19.5, 46, 2.5);
      ctx.strokeStyle = 'rgba(8, 10, 18, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, 15);
      ctx.lineTo(-8, 22.5);
      ctx.moveTo(8, 15);
      ctx.lineTo(8, 22.5);
      ctx.stroke();

      // Atmospheric zone-colored threshold glow while actively spawning
      if (!cleanupPhase) {
        const baseGlow = enemyAtDoorway ? 0.42 : 0.2;
        const glowPulse = reducedMotion
          ? baseGlow
          : baseGlow + Math.sin(t * (enemyAtDoorway ? 9 : 3.4) + i * 1.3) * 0.09;
        const rgb = enemyAtDoorway
          ? theme.gateThresholdAlertRgb
          : theme.gateThresholdActiveRgb;
        ctx.fillStyle = `rgba(${rgb}, ${glowPulse.toFixed(3)})`;
        ctx.fillRect(-19, 15.5, 38, 6.5);
      }

      // 3. Deep abyssal dungeon doorway interior
      ctx.fillStyle = '#090B12';
      ctx.fillRect(-19, 0, 38, 16);
      ctx.fillStyle = theme.gateStoneDark;
      ctx.fillRect(-18, 9, 36, 7);

      // 4. Iron Portcullis Gate: RAISED/OPEN while spawning vs. SLAMMED CLOSED in Cleanup Phase
      const barXs = [-14, -7, 0, 7, 14];
      if (!cleanupPhase) {
        ctx.fillStyle = theme.gateIron;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.6;
        ctx.fillRect(-19, 6.5, 38, 3);
        ctx.strokeRect(-19, 6.5, 38, 3);

        for (let b = 0; b < barXs.length; b++) {
          const bx = barXs[b];
          ctx.fillStyle = theme.gateIronHighlight;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx - 1.9, 9.5);
          ctx.lineTo(bx, 13.2);
          ctx.lineTo(bx + 1.9, 9.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        for (let b = 0; b < barXs.length; b++) {
          const bx = barXs[b];
          ctx.fillStyle = theme.gateIron;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.6;
          ctx.fillRect(bx - 1.8, 3, 3.6, 13.5);
          ctx.strokeRect(bx - 1.8, 3, 3.6, 13.5);

          ctx.fillStyle = theme.gateIronHighlight;
          ctx.fillRect(bx - 1.1, 3.8, 1.2, 11.8);

          ctx.fillStyle = theme.gateIron;
          ctx.beginPath();
          ctx.moveTo(bx - 1.8, 16.5);
          ctx.lineTo(bx, 19.2);
          ctx.lineTo(bx + 1.8, 16.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        for (const by of [8.2, 13.5]) {
          ctx.fillStyle = theme.gateIron;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.6;
          ctx.fillRect(-19, by - 1.5, 38, 3);
          ctx.strokeRect(-19, by - 1.5, 38, 3);

          ctx.fillStyle = theme.gateIronHighlight;
          ctx.fillRect(-18, by - 0.8, 36, 1);
        }
      }

      // 5. Carved Dark Dungeon Masonry Arch Lintel flush to wall
      ctx.fillStyle = theme.gateStoneMid;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-28, 0, 56, 7.2, 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = theme.gateStoneDark;
      ctx.fillRect(-26.5, 4.4, 53, 1.9);

      // Carved central keystone with glowing zone rune gem
      ctx.fillStyle = theme.gateStoneLight;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(4.6, 8);
      ctx.lineTo(-4.6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (isNorthMainGate) {
        ctx.fillStyle = theme.gateKeystoneAccent;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 3.8, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 6. Flanking Dark Dungeon Stone Arch Pillars + Zone-Flamed Wall Braziers
      for (const side of [-1, 1] as const) {
        const px = side === -1 ? -29 : 18;
        ctx.fillStyle = theme.gateStoneMid;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(px, 0, 11, 18.5, 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.gateStoneDark;
        ctx.fillRect(px + (side === -1 ? 6.5 : 1.2), 1.5, 3.2, 15.5);
        ctx.fillRect(px + 1.2, 14.2, 8.6, 3);
        ctx.strokeStyle = 'rgba(8, 10, 18, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px + 1, 9.2);
        ctx.lineTo(px + 10, 9.2);
        ctx.stroke();

        // Flanking forged iron brazier/torch
        const tx = side === -1 ? -23.5 : 23.5;
        const ty = 15.5;

        if (!cleanupPhase) {
          // Flickering torchlight halo around the gate brazier
          const flicker = reducedMotion
            ? 0
            : Math.sin(t * 10.5 + i * 1.9 + side * 1.5) * 0.75;
          const haloR = 14 + flicker * 2;
          const halo = ctx.createRadialGradient(tx, ty, 1, tx, ty, haloR);
          halo.addColorStop(0, `rgba(${theme.torchGlowRgb}, 0.42)`);
          halo.addColorStop(1, `rgba(${theme.torchGlowRgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tx, ty, haloR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = theme.gateIron;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 3.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const rFlame = 3.2 + flicker * 0.4;
          ctx.fillStyle = theme.torchOuter;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tx + flicker * 0.4, ty + rFlame + 2.2);
          ctx.quadraticCurveTo(tx + rFlame * 1.15, ty + 0.5, tx, ty - rFlame * 0.9);
          ctx.quadraticCurveTo(tx - rFlame * 1.15, ty + 0.5, tx + flicker * 0.4, ty + rFlame + 2.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = theme.torchCore;
          ctx.beginPath();
          ctx.arc(tx + flicker * 0.2, ty + 0.6, rFlame * 0.54, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = theme.gateIron;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0D1018';
          ctx.beginPath();
          ctx.arc(tx, ty, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  private drawGroundZone(
    ctx: CanvasRenderingContext2D,
    zone: GroundZone,
    t: number,
    reducedMotion: boolean,
  ): void {
    // Delegate upgraded Caster & Healer ground zones to SpellVfx
    if (this.spellVfx.drawSpellGroundZone(ctx, zone, t, reducedMotion)) {
      return;
    }

    const fadeIn = clamp(zone.elapsedSec / 0.2, 0, 1);
    const fadeOut = clamp((zone.durationSec - zone.elapsedSec) / 0.35, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.01) return;

    const r = Math.max(12, zone.radius);

    ctx.save();
    ctx.translate(zone.pos.x, zone.pos.y);
    ctx.globalAlpha = alpha;

    switch (zone.kind) {
      case 'war_banner': {
        const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
        grad.addColorStop(0, 'rgba(220, 38, 38, 0.22)');
        grad.addColorStop(0.7, 'rgba(217, 119, 6, 0.15)');
        grad.addColorStop(1, 'rgba(217, 119, 6, 0.02)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(30, 36, 54, 0.32)';
        ctx.beginPath();
        ctx.ellipse(2, 10, 9.5, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();

        const wave = reducedMotion ? 0 : Math.sin(t * 7) * 2.4;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(0, -17);
        ctx.stroke();
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.lineTo(0, -17);
        ctx.stroke();

        ctx.fillStyle = '#DC2626';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(1, -16);
        ctx.quadraticCurveTo(9, -15 + wave, 17, -11 + wave);
        ctx.lineTo(13.5, -7.5 + wave * 0.6);
        ctx.lineTo(17, -4 + wave);
        ctx.quadraticCurveTo(8, -4 + wave * 0.4, 1, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'frostbite_trap': {
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
        grad.addColorStop(0.7, 'rgba(2, 132, 199, 0.24)');
        grad.addColorStop(1, 'rgba(3, 105, 161, 0.04)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2.2;
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * r * 0.72, Math.sin(ang) * r * 0.72);
          ctx.stroke();
        }
        ctx.fillStyle = '#BAE6FD';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }

  private drawTelegraph(ctx: CanvasRenderingContext2D, telegraph: Telegraph): void {
    const p = clamp(telegraph.elapsedSec / Math.max(0.05, telegraph.durationSec), 0, 1);
    const imminent = p > 0.8;
    const outerStroke = imminent ? '#7F1D1D' : '#DC2626';
    const outerFill = 'rgba(220, 38, 38, 0.18)';
    const innerFill = imminent
      ? 'rgba(220, 38, 38, 0.56)'
      : `rgba(220, 38, 38, ${(0.24 + p * 0.24).toFixed(3)})`;

    ctx.save();
    ctx.translate(telegraph.origin.x, telegraph.origin.y);

    if (telegraph.shape === 'circle') {
      const r = Math.max(8, telegraph.radius);

      ctx.fillStyle = outerFill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = innerFill;
      ctx.beginPath();
      ctx.arc(0, 0, r * p, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = imminent ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 241, 242, 0.84)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * p), 0, Math.PI * 2);
      ctx.stroke();
    } else if (telegraph.shape === 'line' && telegraph.endPos) {
      const dx = telegraph.endPos.x - telegraph.origin.x;
      const dy = telegraph.endPos.y - telegraph.origin.y;
      const len = Math.max(12, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      const w = Math.max(18, telegraph.widthPx ?? 62);
      const halfW = w * 0.5;

      ctx.rotate(angle);
      ctx.fillStyle = outerFill;
      ctx.fillRect(0, -halfW, len, w);

      ctx.fillStyle = innerFill;
      ctx.fillRect(0, -halfW * p, len, w * p);

      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = imminent ? 3.2 : 2.4;
      ctx.strokeRect(0, -halfW, len, w);

      ctx.strokeStyle = 'rgba(255, 241, 242, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -halfW * p);
      ctx.lineTo(len, -halfW * p);
      ctx.moveTo(0, halfW * p);
      ctx.lineTo(len, halfW * p);
      ctx.stroke();
    } else {
      const r = Math.max(12, telegraph.radius);
      const angle = telegraph.angleRad ?? Math.PI / 2;
      const half = telegraph.coneHalfAngleRad ?? Math.PI / 4;
      const start = angle - half;
      const end = angle + half;

      ctx.fillStyle = outerFill;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, start, end);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = innerFill;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * p, start, end);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = outerStroke;
      ctx.lineWidth = imminent ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, start, end);
      ctx.closePath();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawEnemyOverheadAndStatus(
    ctx: CanvasRenderingContext2D,
    enemy: CombatEnemy,
  ): void {
    const isGreatBoss = enemy.kind === 'great_boss';
    const isBoss = enemy.kind === 'boss' || isGreatBoss;
    const isElite = enemy.kind === 'elite';
    const { x, y } = enemy.pos;
    const headOffset = getEnemyVisualHeadOffset(enemy);

    ctx.save();
    ctx.translate(x, y);

    // Biome Boss visual states: Invulnerable golden ring / Invisible stealth veil
    if ((enemy.invulnerableSec ?? 0) > 0) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if ((enemy.invisibleSec ?? 0) > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
      ctx.strokeStyle = '#A855F7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Status dots tucked cleanly along boots rim
    if (enemy.statuses.length > 0) {
      const activeTypes: StatusEffectType[] = [];
      for (let i = 0; i < STATUS_DOT_PRIORITY.length; i++) {
        const targetType = STATUS_DOT_PRIORITY[i];
        for (let j = 0; j < enemy.statuses.length; j++) {
          if (enemy.statuses[j].type === targetType) {
            activeTypes.push(targetType);
            break;
          }
        }
        if (activeTypes.length >= 5) break;
      }

      if (activeTypes.length > 0) {
        const spacing = 6.5;
        const totalW = (activeTypes.length - 1) * spacing;
        const dotY = isGreatBoss ? 20 : isBoss ? 19 : isElite ? 17 : 15;
        for (let i = 0; i < activeTypes.length; i++) {
          const color = STATUS_DOT_COLORS[activeTypes[i]];
          if (!color) continue;
          const dx = -totalW / 2 + i * spacing;
          ctx.fillStyle = CEL_INK;
          ctx.beginPath();
          ctx.arc(dx, dotY, 3.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(dx, dotY, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Crisp cel-shaded HP / Shield micro-bar right above sprite's head/crown
    if (isBoss || isElite || enemy.hp < enemy.maxHp || enemy.shield > 0) {
      const barW = isGreatBoss ? 66 : isBoss ? 58 : isElite ? 42 : 28;
      const barH = isGreatBoss ? 6.8 : isBoss ? 6.2 : isElite ? 5.0 : 3.8;
      const barY = Math.max(8 - y, -headOffset - barH);
      const hpRatio = clamp(enemy.hp / Math.max(1, enemy.maxHp), 0, 1);
      const shieldRatio = clamp(enemy.shield / Math.max(1, enemy.maxHp), 0, 1);

      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.roundRect(-barW / 2 - 1.5, barY - 1.5, barW + 3.0, barH + 3.0, 2.4);
      ctx.fill();

      ctx.fillStyle = '#472B24';
      ctx.fillRect(-barW / 2, barY, barW, barH);

      ctx.fillStyle = isGreatBoss
        ? '#BE185D'
        : isBoss
          ? '#DC2626'
          : isElite
            ? '#F59E0B'
            : '#EF4444';
      ctx.fillRect(-barW / 2, barY, barW * hpRatio, barH);

      if (shieldRatio > 0) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-barW / 2, barY, barW * Math.min(1, shieldRatio), barH * 0.55);
      }

      // Glossy top-half cel highlight stripe
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fillRect(-barW / 2, barY, barW, barH * 0.45);
    }

    ctx.restore();
  }

  private drawHeroOverheadHud(ctx: CanvasRenderingContext2D, hero: CombatHero): void {
    const { x, y } = hero.pos;
    const headOffset = getHeroVisualHeadOffset(hero);

    ctx.save();
    ctx.translate(x, y);


    // Buff dots neatly beneath hero floor ring
    let hasAd = false;
    let hasHaste = false;
    let hasDr = false;
    let hasHot = false;
    for (let i = 0; i < hero.statuses.length; i++) {
      const type = hero.statuses[i].type;
      if (type === 'ad_buff' || type === 'atonement') hasAd = true;
      else if (type === 'haste_buff') hasHaste = true;
      else if (type === 'dr_buff' || type === 'armor_buff') hasDr = true;
      else if (type === 'hot') hasHot = true;
    }

    const dots: string[] = [];
    if (hasDr) dots.push('#2563EB');
    if (hasAd) dots.push('#D97706');
    if (hasHaste) dots.push('#0284C7');
    if (hasHot) dots.push('#16A34A');

    if (dots.length > 0) {
      const spacing = 6.2;
      const totalW = (dots.length - 1) * spacing;
      const dotY = 17.5;
      for (let i = 0; i < dots.length; i++) {
        const dx = -totalW / 2 + i * spacing;
        ctx.fillStyle = CEL_INK;
        ctx.beginPath();
        ctx.arc(dx, dotY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dots[i];
        ctx.beginPath();
        ctx.arc(dx, dotY, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp cel-shaded HP + Shield + Energy micro-bars cleanly above hero's head
    const barW = 40;
    const hpH = 5.2;
    const enH = 2.8;
    const totalH = hpH + enH + 1.2;
    const barY = Math.max(8 - y, -headOffset - totalH);

    const hpRatio = clamp(hero.hp / Math.max(1, hero.maxHp), 0, 1);
    const shieldRatio = clamp(hero.shield / Math.max(1, hero.maxHp), 0, 1);
    const energyRatio = clamp(hero.energy / Math.max(1, hero.maxEnergy), 0, 1);
    const ultReady = hero.energy >= hero.maxEnergy;

    // Bold comic-ink frame
    ctx.fillStyle = CEL_INK;
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 1.6, barY - 1.6, barW + 3.2, totalH + 3.2, 2.8);
    ctx.fill();

    // HP track & fill
    ctx.fillStyle = '#334155';
    ctx.fillRect(-barW / 2, barY, barW, hpH);
    ctx.fillStyle = hpRatio > 0.45 ? '#22C55E' : hpRatio > 0.25 ? '#F59E0B' : '#EF4444';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, hpH);

    if (shieldRatio > 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-barW / 2, barY, barW * Math.min(1, shieldRatio), hpH * 0.55);
    }

    // Glossy top-half highlight on HP bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.fillRect(-barW / 2, barY, barW, hpH * 0.45);

    // Energy bar directly underneath
    const enY = barY + hpH + 1.2;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-barW / 2, enY, barW, enH);
    ctx.fillStyle = ultReady ? '#FDE047' : '#38BDF8';
    ctx.fillRect(-barW / 2, enY, barW * energyRatio, enH);

    ctx.restore();
  }

  private drawProjectile(
    ctx: CanvasRenderingContext2D,
    proj: Projectile,
    t: number,
    reducedMotion: boolean,
    isScifiSylva = false,
  ): void {
    // Delegate upgraded Arcane Bolt, Fire Orb, Light Bolt & Enemy Cursed Bolt to SpellVfx
    if (this.spellVfx.drawSpellProjectile(ctx, proj, t, reducedMotion)) {
      return;
    }

    const dx = proj.targetPos.x - proj.pos.x;
    const dy = proj.targetPos.y - proj.pos.y;
    const angle = Math.atan2(dy, dx);
    const isScifiSylvaShot =
      isScifiSylva && proj.faction === 'hero' && proj.sourceId === 'sylva';

    ctx.save();
    ctx.translate(proj.pos.x, proj.pos.y);
    ctx.rotate(angle);

    switch (proj.kind) {
      case 'arrow': {
        if (isScifiSylvaShot) {
          // Crisp glowing cyan-gold laser blaster bolt
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.36)';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-16, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();

          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.moveTo(-12, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();

          const laserGrad = ctx.createLinearGradient(-12, 0, 8, 0);
          laserGrad.addColorStop(0, '#06B6D4');
          laserGrad.addColorStop(0.6, '#22D3EE');
          laserGrad.addColorStop(0.88, '#FDE047');
          laserGrad.addColorStop(1, '#FFFDF8');
          ctx.strokeStyle = laserGrad;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(-12, 0);
          ctx.lineTo(8, 0);
          ctx.stroke();
          break;
        }

        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-11, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();

        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-11, 0);
        ctx.lineTo(5, 0);
        ctx.stroke();

        // White feathered fletching
        ctx.fillStyle = '#FFFDF8';
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(2, -3.4);
        ctx.lineTo(2, 3.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'piercing_arrow': {
        const grad = ctx.createLinearGradient(-26, 0, 11, 0);
        grad.addColorStop(0, isScifiSylvaShot ? 'rgba(34, 211, 238, 0)' : 'rgba(2, 132, 199, 0)');
        grad.addColorStop(0.5, isScifiSylvaShot ? '#22D3EE' : '#0284C7');
        grad.addColorStop(0.85, '#FDE047');
        grad.addColorStop(1, '#FFFFFF');
        if (isScifiSylvaShot) {
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-22, 0);
          ctx.lineTo(11, 0);
          ctx.stroke();
        }
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-18, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(11, 0);
        ctx.stroke();
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }

  private drawFloatingText(ctx: CanvasRenderingContext2D, ft: FloatingText): void {
    const p = clamp(ft.elapsedSec / Math.max(0.1, ft.durationSec), 0, 1);
    const alpha = p < 0.65 ? 1 : clamp(1 - (p - 0.65) / 0.35, 0, 1);
    if (alpha <= 0.02) return;

    const riseY = -34 * (1 - Math.pow(1 - p, 2));
    const popScale =
      ft.kind === 'crit' && p < 0.2 ? 1 + (1 - p / 0.2) * 0.34 : 1;

    let color = '#FFFFFF';
    let fontSize = 12;
    let weight = 800;

    switch (ft.kind) {
      case 'crit':
        color = '#FDE047';
        fontSize = 15.5;
        weight = 900;
        break;
      case 'heal':
        color = '#4ADE80';
        fontSize = 12.5;
        break;
      case 'shield':
        color = '#38BDF8';
        fontSize = 12;
        break;
      case 'enemy_damage':
        color = '#FB7185';
        fontSize = 12;
        break;
      case 'status':
        color = '#FDE047';
        fontSize = 11.5;
        weight = 900;
        break;
      case 'damage':
      default:
        color = '#FFFFFF';
        fontSize = 12;
        break;
    }

    ctx.save();
    ctx.translate(ft.pos.x, ft.pos.y + riseY);
    if (popScale !== 1) {
      ctx.scale(popScale, popScale);
    }
    ctx.globalAlpha = alpha;
    ctx.font = `${weight} ${fontSize}px "Plus Jakarta Sans", Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = CEL_INK;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}
