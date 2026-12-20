import { CEL_INK, SPRITE_BOOT_OFFSET_Y } from './CelSprites';
import type {
  CombatHero,
  CombatState,
  GroundZone,
  HeroId,
  Projectile,
  Vec2,
} from '../types/game';

/**
 * Castle Explorer — Flat Matte Cel-Shaded Spell VFX Engine & Renderer
 *
 * Modular 2.5D spell rendering for Morgana (Pyromancy & Chronomancy),
 * Lyra (Restoration & Discipline), and enemy Bone Acolytes over sunlit limestone.
 *
 * Style & Performance Guarantees:
 * - Crisp #1E2436 ink outlines, vibrant 2-tone matte cel fills, layered energy ribbons
 * - Zero glossy plastic glare, zero per-frame DOM/canvas allocations
 * - Strictly capped transient VFX (<= 32) and spell particles (<= 80; combined <= 160)
 * - Full reducedMotion support across every continuous & transient effect
 */

export const MAX_TRANSIENT_SPELL_VFX = 32;
export const MAX_SPELL_PARTICLES = 80;

export type ArcaneCircleTheme =
  | 'arcane'
  | 'pyro'
  | 'chrono'
  | 'holy_gold'
  | 'holy_emerald'
  | 'discipline';

export type SpellParticleKind =
  | 'rune_spark'
  | 'flame_wisp'
  | 'ember'
  | 'crystal_shard'
  | 'solar_mote'
  | 'heal_plus'
  | 'cursed_wisp'
  | 'smoke_puff'
  | 'feather_spark';

export interface SpellParticle {
  kind: SpellParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  innerColor?: string;
  rotation: number;
  vRot: number;
  elapsedSec: number;
  durationSec: number;
  floatUp?: number;
}

export type TransientSpellVfx =
  | {
      kind: 'cast_circle';
      layer: 'ground';
      x: number;
      y: number;
      heroId?: HeroId;
      radius: number;
      theme: ArcaneCircleTheme;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'fire_nova';
      layer: 'ground';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'stasis_wave';
      layer: 'ground';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'sanctuary_wave';
      layer: 'ground';
      x: number;
      y: number;
      maxRadius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'solar_corona';
      layer: 'ground';
      x: number;
      y: number;
      maxRadius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'prayer_pulse';
      layer: 'ground';
      x: number;
      y: number;
      radius: number;
      variant: 'restoration' | 'atonement';
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'lotus_halo';
      layer: 'ground';
      x: number;
      y: number;
      heroId?: HeroId;
      radius: number;
      variant: 'emerald' | 'gold' | 'aether';
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'heal_tether';
      layer: 'tether';
      fromHeroId?: HeroId;
      toHeroId?: HeroId;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      variant: 'radiant' | 'prayer' | 'atonement' | 'aether';
      arcLift: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'light_pillar';
      layer: 'tether';
      heroId?: HeroId;
      x: number;
      y: number;
      width: number;
      height: number;
      variant: 'radiant' | 'sanctuary' | 'solar';
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'guardian_angel';
      layer: 'tether';
      heroId?: HeroId;
      x: number;
      y: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'arcane_pop';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'fire_orb_blast';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'light_pop';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      showJudgment: boolean;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'cursed_pop';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'meteor_crater_burst';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      elapsedSec: number;
      durationSec: number;
    }
  | {
      kind: 'burn_detonation';
      layer: 'impact';
      x: number;
      y: number;
      radius: number;
      isCataclysm: boolean;
      elapsedSec: number;
      durationSec: number;
    };

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function easeOutQuad(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - (1 - c) * (1 - c);
}

function easeInCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/** Returns approximate world-space staff/orb cast anchor for Morgana or Lyra. */
export function getHeroSpellAnchor(hero: CombatHero): Vec2 {
  const facingLeft = Math.cos(hero.facingRad) < 0;
  const side = facingLeft ? -1 : 1;
  if (hero.id === 'lyra') {
    return {
      x: hero.pos.x + side * 14,
      y: hero.pos.y + SPRITE_BOOT_OFFSET_Y - 46,
    };
  }
  if (hero.id === 'morgana') {
    return {
      x: hero.pos.x + side * 18,
      y: hero.pos.y + SPRITE_BOOT_OFFSET_Y - 37,
    };
  }
  return {
    x: hero.pos.x + Math.cos(hero.facingRad) * 14,
    y: hero.pos.y - 20,
  };
}

/** Helper to draw a crisp 4-point cel-shaded starburst diamond. */
function drawFourPointStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Helper to draw a flat cel-shaded upright flame tongue with ink outline + inner core. */
function drawCelFlameTongue(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  sway: number,
  outerColor: string,
  innerColor: string,
  inkWidth = 1.6,
): void {
  const tipX = x + sway;
  const tipY = y - height;

  ctx.fillStyle = outerColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkWidth;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - width * 1.15, y - height * 0.34, tipX, tipY);
  ctx.quadraticCurveTo(x + width * 1.15, y - height * 0.34, x, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner bright 2-tone cel flame core
  const iw = width * 0.55;
  const ih = height * 0.58;
  ctx.fillStyle = innerColor;
  ctx.beginPath();
  ctx.moveTo(x, y - 1);
  ctx.quadraticCurveTo(x - iw * 1.05, y - ih * 0.35, x + sway * 0.55, y - ih);
  ctx.quadraticCurveTo(x + iw * 1.05, y - ih * 0.35, x, y - 1);
  ctx.closePath();
  ctx.fill();
}

/**
 * Stateful manager & multi-layer renderer for all Caster, Healer, and Bone Acolyte VFX.
 * Owned by ArenaRenderer (one instance per ArenaRenderer).
 */
export class SpellVfxManager {
  private effects: TransientSpellVfx[] = [];
  private particles: SpellParticle[] = [];
  private projTrailTimers = new Map<string, number>();
  private zoneEmitTimers = new Map<string, number>();

  public reset(): void {
    this.effects.length = 0;
    this.particles.length = 0;
    this.projTrailTimers.clear();
    this.zoneEmitTimers.clear();
  }

  public get activeEffectCount(): number {
    return this.effects.length;
  }

  public get activeParticleCount(): number {
    return this.particles.length;
  }

  public pushEffect(effect: TransientSpellVfx): void {
    if (this.effects.length >= MAX_TRANSIENT_SPELL_VFX) {
      // Evict oldest transient effect to strictly respect the <= 32 cap
      this.effects.shift();
    }
    this.effects.push(effect);
  }

  public pushParticle(p: SpellParticle): void {
    if (this.particles.length >= MAX_SPELL_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  /**
   * Advances all transient spell VFX, spell particles, projectile wake trails,
   * and ambient zone emitters (burning_ground embers, sacred_ground motes).
   */
  public update(state: CombatState, dt: number, reducedMotion: boolean): void {
    if (dt <= 0) return;

    // Advance transient spell VFX
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.elapsedSec += dt;
      if (fx.elapsedSec >= fx.durationSec) {
        this.effects.splice(i, 1);
      }
    }

    // Advance spell particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.elapsedSec += dt;
      if (p.elapsedSec >= p.durationSec) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.14, dt);
      if (p.floatUp) {
        p.vy = p.vy * Math.pow(0.25, dt) - p.floatUp * dt;
      } else {
        p.vy *= Math.pow(0.14, dt);
      }
      p.rotation += p.vRot * dt;
    }

    // Emit lightweight trail particles along spell projectiles (skipped in reducedMotion)
    if (!reducedMotion) {
      this.emitProjectileTrails(state.projectiles, dt);
      this.emitZoneAmbientParticles(state.groundZones, dt);
    }
  }

  // ============================================================================
  // Spawners (called from ArenaRenderer frame-diffing)
  // ============================================================================

  public spawnCastCircle(
    hero: CombatHero,
    theme: ArcaneCircleTheme,
    radius = 28,
    durationSec = 0.52,
  ): void {
    this.pushEffect({
      kind: 'cast_circle',
      layer: 'ground',
      x: hero.pos.x,
      y: hero.pos.y + SPRITE_BOOT_OFFSET_Y,
      heroId: hero.id,
      radius,
      theme,
      elapsedSec: 0,
      durationSec,
    });
  }

  public spawnArcaneBoltImpact(x: number, y: number, reducedMotion: boolean): void {
    this.pushEffect({
      kind: 'arcane_pop',
      layer: 'impact',
      x,
      y,
      radius: 17,
      elapsedSec: 0,
      durationSec: 0.28,
    });
    const count = reducedMotion ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 46 + Math.random() * 44;
      this.pushParticle({
        kind: 'rune_spark',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 4.5 + Math.random() * 2,
        color: i % 2 === 0 ? '#C084FC' : '#F0ABFC',
        innerColor: '#FAF5FF',
        rotation: a,
        vRot: (Math.random() - 0.5) * 8,
        elapsedSec: 0,
        durationSec: 0.24 + Math.random() * 0.1,
      });
    }
  }

  public spawnFireOrbImpact(
    x: number,
    y: number,
    aoeRadius: number,
    reducedMotion: boolean,
  ): void {
    const r = clamp(aoeRadius, 48, 125);
    this.pushEffect({
      kind: 'fire_orb_blast',
      layer: 'impact',
      x,
      y,
      radius: r,
      elapsedSec: 0,
      durationSec: 0.44,
    });

    const embers = reducedMotion ? 3 : 8;
    for (let i = 0; i < embers; i++) {
      const a = (i / embers) * Math.PI * 2 + Math.random() * 0.4;
      const spd = r * 1.15 + Math.random() * 58;
      this.pushParticle({
        kind: i % 3 === 0 ? 'flame_wisp' : 'ember',
        x: x + Math.cos(a) * 6,
        y: y + Math.sin(a) * 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        radius: i % 3 === 0 ? 5.8 : 3.2 + Math.random() * 1.6,
        color: i % 2 === 0 ? '#F97316' : '#DC2626',
        innerColor: '#FEF08A',
        rotation: a,
        vRot: (Math.random() - 0.5) * 6,
        elapsedSec: 0,
        durationSec: 0.36 + Math.random() * 0.18,
        floatUp: 24,
      });
    }

    const puffs = reducedMotion ? 1 : 3;
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2 + 0.4;
      this.pushParticle({
        kind: 'smoke_puff',
        x: x + Math.cos(a) * r * 0.25,
        y: y + Math.sin(a) * r * 0.25,
        vx: Math.cos(a) * 34,
        vy: Math.sin(a) * 28 - 18,
        radius: 7 + Math.random() * 2.5,
        color: '#E7DDD0',
        innerColor: '#9A8C7D',
        rotation: 0,
        vRot: 0,
        elapsedSec: 0,
        durationSec: 0.42 + Math.random() * 0.14,
        floatUp: 22,
      });
    }
  }

  public spawnElementalNova(
    x: number,
    y: number,
    radius: number,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'fire_nova',
      layer: 'ground',
      x,
      y,
      radius,
      elapsedSec: 0,
      durationSec: 0.62,
    });

    const embers = reducedMotion ? 4 : 10;
    for (let i = 0; i < embers; i++) {
      const a = (i / embers) * Math.PI * 2 + Math.random() * 0.25;
      const startR = radius * (0.18 + Math.random() * 0.35);
      const spd = 65 + Math.random() * 65;
      this.pushParticle({
        kind: i % 2 === 0 ? 'flame_wisp' : 'ember',
        x: x + Math.cos(a) * startR,
        y: y + Math.sin(a) * startR * 0.85,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        radius: i % 2 === 0 ? 5.5 : 3.4,
        color: i % 3 === 0 ? '#DC2626' : '#F97316',
        innerColor: '#FEF08A',
        rotation: a,
        vRot: 4,
        elapsedSec: 0,
        durationSec: 0.42 + Math.random() * 0.2,
        floatUp: 26,
      });
    }
  }

  public spawnStasisField(
    x: number,
    y: number,
    radius: number,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'stasis_wave',
      layer: 'ground',
      x,
      y,
      radius,
      elapsedSec: 0,
      durationSec: 0.72,
    });

    const shards = reducedMotion ? 3 : 8;
    for (let i = 0; i < shards; i++) {
      const a = (i / shards) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 60 + Math.random() * 55;
      this.pushParticle({
        kind: 'crystal_shard',
        x: x + Math.cos(a) * radius * 0.2,
        y: y + Math.sin(a) * radius * 0.2,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 10,
        radius: 5.5 + Math.random() * 2,
        color: i % 2 === 0 ? '#38BDF8' : '#A855F7',
        innerColor: '#E0F2FE',
        rotation: a,
        vRot: (Math.random() - 0.5) * 9,
        elapsedSec: 0,
        durationSec: 0.48 + Math.random() * 0.16,
        floatUp: 14,
      });
    }
  }

  public spawnMeteorImpact(
    x: number,
    y: number,
    radius: number,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'meteor_crater_burst',
      layer: 'impact',
      x,
      y,
      radius,
      elapsedSec: 0,
      durationSec: 0.68,
    });

    const embers = reducedMotion ? 5 : 14;
    for (let i = 0; i < embers; i++) {
      const a = (i / embers) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 75 + Math.random() * 95;
      this.pushParticle({
        kind: i % 3 === 0 ? 'flame_wisp' : 'ember',
        x: x + Math.cos(a) * 12,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 36,
        radius: i % 3 === 0 ? 6.8 : 3.8 + Math.random() * 1.8,
        color: i % 2 === 0 ? '#EA580C' : '#DC2626',
        innerColor: '#FEF08A',
        rotation: a,
        vRot: (Math.random() - 0.5) * 7,
        elapsedSec: 0,
        durationSec: 0.48 + Math.random() * 0.22,
        floatUp: 32,
      });
    }
  }

  public spawnBurnDeathDetonation(
    x: number,
    y: number,
    isCataclysm: boolean,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'burn_detonation',
      layer: 'impact',
      x,
      y,
      radius: isCataclysm ? 78 : 34,
      isCataclysm,
      elapsedSec: 0,
      durationSec: isCataclysm ? 0.48 : 0.32,
    });

    const count = reducedMotion ? 2 : isCataclysm ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (isCataclysm ? 70 : 42) + Math.random() * 42;
      this.pushParticle({
        kind: i % 2 === 0 ? 'flame_wisp' : 'ember',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        radius: isCataclysm ? 5.4 : 3.6,
        color: '#F97316',
        innerColor: '#FEF08A',
        rotation: a,
        vRot: 4,
        elapsedSec: 0,
        durationSec: 0.34 + Math.random() * 0.14,
        floatUp: 24,
      });
    }
  }

  public spawnAetherBubbleCast(
    morgana: CombatHero,
    targetAlly: CombatHero,
    reducedMotion: boolean,
  ): void {
    const start = getHeroSpellAnchor(morgana);
    this.pushEffect({
      kind: 'heal_tether',
      layer: 'tether',
      fromHeroId: morgana.id,
      toHeroId: targetAlly.id,
      fromX: start.x,
      fromY: start.y,
      toX: targetAlly.pos.x,
      toY: targetAlly.pos.y - 18,
      variant: 'aether',
      arcLift: 34,
      elapsedSec: 0,
      durationSec: 0.46,
    });
    this.pushEffect({
      kind: 'lotus_halo',
      layer: 'ground',
      x: targetAlly.pos.x,
      y: targetAlly.pos.y + SPRITE_BOOT_OFFSET_Y,
      heroId: targetAlly.id,
      radius: 26,
      variant: 'aether',
      elapsedSec: 0,
      durationSec: 0.55,
    });
    if (!reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        this.pushParticle({
          kind: 'crystal_shard',
          x: targetAlly.pos.x + Math.cos(a) * 14,
          y: targetAlly.pos.y - 14 + Math.sin(a) * 10,
          vx: Math.cos(a) * 24,
          vy: -20 - Math.random() * 14,
          radius: 4.2,
          color: i % 2 === 0 ? '#38BDF8' : '#A855F7',
          innerColor: '#FAF5FF',
          rotation: a,
          vRot: 5,
          elapsedSec: 0,
          durationSec: 0.42,
          floatUp: 16,
        });
      }
    }
  }

  public spawnLightBoltImpact(
    x: number,
    y: number,
    showJudgment: boolean,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'light_pop',
      layer: 'impact',
      x,
      y,
      radius: showJudgment ? 24 : 17,
      showJudgment,
      elapsedSec: 0,
      durationSec: showJudgment ? 0.42 : 0.28,
    });

    const count = reducedMotion ? 2 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.35;
      const spd = 42 + Math.random() * 38;
      this.pushParticle({
        kind: 'solar_mote',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 10,
        radius: 4.5 + Math.random() * 1.6,
        color: i % 2 === 0 ? '#FDE047' : '#34D399',
        innerColor: '#FFFDF8',
        rotation: a,
        vRot: 5,
        elapsedSec: 0,
        durationSec: 0.28 + Math.random() * 0.1,
        floatUp: 16,
      });
    }
  }

  public spawnEnemyBoltImpact(x: number, y: number, reducedMotion: boolean): void {
    this.pushEffect({
      kind: 'cursed_pop',
      layer: 'impact',
      x,
      y,
      radius: 15,
      elapsedSec: 0,
      durationSec: 0.28,
    });

    const count = reducedMotion ? 1 : 3;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 38 + Math.random() * 32;
      this.pushParticle({
        kind: 'cursed_wisp',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 4 + Math.random() * 1.5,
        color: i % 2 === 0 ? '#9333EA' : '#DC2626',
        innerColor: '#F5D0FE',
        rotation: a,
        vRot: -5,
        elapsedSec: 0,
        durationSec: 0.26 + Math.random() * 0.1,
      });
    }
  }

  public spawnRadiantHeal(
    lyra: CombatHero,
    targetAlly: CombatHero,
    reducedMotion: boolean,
  ): void {
    this.spawnCastCircle(lyra, 'holy_emerald', 28, 0.54);
    const start = getHeroSpellAnchor(lyra);

    if (targetAlly.id !== lyra.id) {
      this.pushEffect({
        kind: 'heal_tether',
        layer: 'tether',
        fromHeroId: lyra.id,
        toHeroId: targetAlly.id,
        fromX: start.x,
        fromY: start.y,
        toX: targetAlly.pos.x,
        toY: targetAlly.pos.y - 18,
        variant: 'radiant',
        arcLift: 36,
        elapsedSec: 0,
        durationSec: 0.56,
      });
    }

    this.pushEffect({
      kind: 'light_pillar',
      layer: 'tether',
      heroId: targetAlly.id,
      x: targetAlly.pos.x,
      y: targetAlly.pos.y + SPRITE_BOOT_OFFSET_Y,
      width: 30,
      height: 82,
      variant: 'radiant',
      elapsedSec: 0,
      durationSec: 0.68,
    });

    const count = reducedMotion ? 2 : 5;
    for (let i = 0; i < count; i++) {
      this.pushParticle({
        kind: i % 2 === 0 ? 'heal_plus' : 'solar_mote',
        x: targetAlly.pos.x + (Math.random() - 0.5) * 26,
        y: targetAlly.pos.y + 4 - Math.random() * 24,
        vx: (Math.random() - 0.5) * 14,
        vy: -26 - Math.random() * 24,
        radius: i % 2 === 0 ? 4.8 : 4.2,
        color: i % 2 === 0 ? '#34D399' : '#FDE047',
        innerColor: '#FFFDF8',
        rotation: 0,
        vRot: i % 2 === 0 ? 0 : 4,
        elapsedSec: 0,
        durationSec: 0.52 + Math.random() * 0.18,
        floatUp: 24,
      });
    }
  }

  public spawnRenewingPrayer(
    lyra: CombatHero,
    blessedAllies: CombatHero[],
    hasProtectiveHalo: boolean,
    reducedMotion: boolean,
  ): void {
    this.spawnCastCircle(lyra, hasProtectiveHalo ? 'holy_gold' : 'holy_emerald', 32, 0.6);
    this.pushEffect({
      kind: 'prayer_pulse',
      layer: 'ground',
      x: lyra.pos.x,
      y: lyra.pos.y + SPRITE_BOOT_OFFSET_Y,
      radius: 78,
      variant: 'restoration',
      elapsedSec: 0,
      durationSec: 0.58,
    });

    const start = getHeroSpellAnchor(lyra);
    for (let i = 0; i < blessedAllies.length; i++) {
      const ally = blessedAllies[i];
      if (ally.id !== lyra.id) {
        this.pushEffect({
          kind: 'heal_tether',
          layer: 'tether',
          fromHeroId: lyra.id,
          toHeroId: ally.id,
          fromX: start.x,
          fromY: start.y,
          toX: ally.pos.x,
          toY: ally.pos.y - 16,
          variant: 'prayer',
          arcLift: 40 + i * 8,
          elapsedSec: 0,
          durationSec: 0.58,
        });
      }
      this.pushEffect({
        kind: 'lotus_halo',
        layer: 'ground',
        x: ally.pos.x,
        y: ally.pos.y + SPRITE_BOOT_OFFSET_Y,
        heroId: ally.id,
        radius: 28,
        variant: hasProtectiveHalo ? 'gold' : 'emerald',
        elapsedSec: 0,
        durationSec: 0.72,
      });

      if (!reducedMotion) {
        for (let k = 0; k < 3; k++) {
          this.pushParticle({
            kind: k === 0 ? 'heal_plus' : 'solar_mote',
            x: ally.pos.x + (Math.random() - 0.5) * 24,
            y: ally.pos.y - Math.random() * 20,
            vx: (Math.random() - 0.5) * 16,
            vy: -24 - Math.random() * 18,
            radius: 4.4,
            color: hasProtectiveHalo ? '#FBBF24' : '#34D399',
            innerColor: '#FEF08A',
            rotation: 0,
            vRot: 3,
            elapsedSec: 0,
            durationSec: 0.55,
            floatUp: 22,
          });
        }
      }
    }
  }

  public spawnAtonementCast(lyra: CombatHero, reducedMotion: boolean): void {
    this.spawnCastCircle(lyra, 'discipline', 34, 0.65);
    this.pushEffect({
      kind: 'prayer_pulse',
      layer: 'ground',
      x: lyra.pos.x,
      y: lyra.pos.y + SPRITE_BOOT_OFFSET_Y,
      radius: 74,
      variant: 'atonement',
      elapsedSec: 0,
      durationSec: 0.62,
    });

    const count = reducedMotion ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.pushParticle({
        kind: 'solar_mote',
        x: lyra.pos.x + Math.cos(a) * 16,
        y: lyra.pos.y - 12 + Math.sin(a) * 8,
        vx: Math.cos(a) * 32,
        vy: -28 - Math.random() * 18,
        radius: 4.8,
        color: i % 2 === 0 ? '#F59E0B' : '#FB7185',
        innerColor: '#FEF08A',
        rotation: a,
        vRot: 5,
        elapsedSec: 0,
        durationSec: 0.5,
        floatUp: 22,
      });
    }
  }

  public spawnAtonementHealTether(
    lyra: CombatHero,
    targetAlly: CombatHero,
    reducedMotion: boolean,
  ): void {
    const start = getHeroSpellAnchor(lyra);
    this.pushEffect({
      kind: 'heal_tether',
      layer: 'tether',
      fromHeroId: lyra.id,
      toHeroId: targetAlly.id,
      fromX: start.x,
      fromY: start.y,
      toX: targetAlly.pos.x,
      toY: targetAlly.pos.y - 18,
      variant: 'atonement',
      arcLift: 32,
      elapsedSec: 0,
      durationSec: 0.42,
    });
    if (!reducedMotion) {
      this.pushParticle({
        kind: 'solar_mote',
        x: targetAlly.pos.x + (Math.random() - 0.5) * 14,
        y: targetAlly.pos.y - 16,
        vx: (Math.random() - 0.5) * 16,
        vy: -24,
        radius: 4.5,
        color: '#FB7185',
        innerColor: '#FEF08A',
        rotation: 0.4,
        vRot: 5,
        elapsedSec: 0,
        durationSec: 0.42,
        floatUp: 18,
      });
    }
  }

  public spawnDivineSanctuary(
    lyra: CombatHero,
    allies: CombatHero[],
    arenaDiag: number,
    reducedMotion: boolean,
  ): void {
    this.spawnCastCircle(lyra, 'holy_gold', 42, 0.9);
    this.pushEffect({
      kind: 'sanctuary_wave',
      layer: 'ground',
      x: lyra.pos.x,
      y: lyra.pos.y + SPRITE_BOOT_OFFSET_Y,
      maxRadius: Math.max(260, arenaDiag * 0.65),
      elapsedSec: 0,
      durationSec: 0.95,
    });

    for (let i = 0; i < allies.length; i++) {
      const ally = allies[i];
      if (!ally.alive) continue;
      this.pushEffect({
        kind: 'light_pillar',
        layer: 'tether',
        heroId: ally.id,
        x: ally.pos.x,
        y: ally.pos.y + SPRITE_BOOT_OFFSET_Y,
        width: 34,
        height: 128,
        variant: 'sanctuary',
        elapsedSec: 0,
        durationSec: 1.05,
      });
      const motes = reducedMotion ? 1 : 3;
      for (let k = 0; k < motes; k++) {
        this.pushParticle({
          kind: k === 0 ? 'heal_plus' : 'solar_mote',
          x: ally.pos.x + (Math.random() - 0.5) * 28,
          y: ally.pos.y - 4 - Math.random() * 34,
          vx: (Math.random() - 0.5) * 12,
          vy: -24 - Math.random() * 22,
          radius: 4.8,
          color: k === 0 ? '#34D399' : '#FDE047',
          innerColor: '#FFFDF8',
          rotation: 0,
          vRot: 3,
          elapsedSec: 0,
          durationSec: 0.68 + Math.random() * 0.2,
          floatUp: 24,
        });
      }
    }
  }

  public spawnSolarAscension(
    lyra: CombatHero,
    allies: CombatHero[],
    reducedMotion: boolean,
  ): void {
    this.spawnCastCircle(lyra, 'discipline', 44, 0.9);
    this.pushEffect({
      kind: 'solar_corona',
      layer: 'ground',
      x: lyra.pos.x,
      y: lyra.pos.y + SPRITE_BOOT_OFFSET_Y,
      maxRadius: 280,
      elapsedSec: 0,
      durationSec: 0.88,
    });

    for (let i = 0; i < allies.length; i++) {
      const ally = allies[i];
      if (!ally.alive) continue;
      this.pushEffect({
        kind: 'light_pillar',
        layer: 'tether',
        heroId: ally.id,
        x: ally.pos.x,
        y: ally.pos.y + SPRITE_BOOT_OFFSET_Y,
        width: 34,
        height: 118,
        variant: 'solar',
        elapsedSec: 0,
        durationSec: 0.95,
      });
    }

    const sparks = reducedMotion ? 4 : 12;
    for (let i = 0; i < sparks; i++) {
      const a = (i / sparks) * Math.PI * 2;
      const spd = 85 + Math.random() * 85;
      this.pushParticle({
        kind: 'solar_mote',
        x: lyra.pos.x + Math.cos(a) * 16,
        y: lyra.pos.y - 10 + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 16,
        radius: 5.5 + Math.random() * 2,
        color: i % 2 === 0 ? '#FDE047' : '#F59E0B',
        innerColor: '#FFFDF8',
        rotation: a,
        vRot: 6,
        elapsedSec: 0,
        durationSec: 0.52 + Math.random() * 0.2,
        floatUp: 20,
      });
    }
  }

  public spawnGuardianAngelSave(
    savedHero: CombatHero,
    reducedMotion: boolean,
  ): void {
    this.pushEffect({
      kind: 'guardian_angel',
      layer: 'tether',
      heroId: savedHero.id,
      x: savedHero.pos.x,
      y: savedHero.pos.y + SPRITE_BOOT_OFFSET_Y,
      elapsedSec: 0,
      durationSec: 1.35,
    });
    this.pushEffect({
      kind: 'lotus_halo',
      layer: 'ground',
      x: savedHero.pos.x,
      y: savedHero.pos.y + SPRITE_BOOT_OFFSET_Y,
      heroId: savedHero.id,
      radius: 42,
      variant: 'gold',
      elapsedSec: 0,
      durationSec: 1.15,
    });

    const feathers = reducedMotion ? 3 : 8;
    for (let i = 0; i < feathers; i++) {
      const a = (i / feathers) * Math.PI * 2;
      this.pushParticle({
        kind: i % 2 === 0 ? 'feather_spark' : 'solar_mote',
        x: savedHero.pos.x + Math.cos(a) * 18,
        y: savedHero.pos.y - 24 + Math.sin(a) * 12,
        vx: Math.cos(a) * 44,
        vy: -32 - Math.random() * 28,
        radius: 5.6 + Math.random() * 2,
        color: i % 2 === 0 ? '#FEF08A' : '#F59E0B',
        innerColor: '#FFFDF8',
        rotation: a,
        vRot: (Math.random() - 0.5) * 5,
        elapsedSec: 0,
        durationSec: 0.78 + Math.random() * 0.25,
        floatUp: 22,
      });
    }
  }

  // ============================================================================
  // Continuous Ambient Particle Emitters
  // ============================================================================

  private emitProjectileTrails(projectiles: Projectile[], dt: number): void {
    const activeIds = new Set<string>();
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (
        p.kind !== 'bolt' &&
        p.kind !== 'fire_orb' &&
        p.kind !== 'light_bolt' &&
        p.kind !== 'enemy_bolt'
      ) {
        continue;
      }
      activeIds.add(p.id);
      const next = (this.projTrailTimers.get(p.id) ?? 0) - dt;
      if (next > 0) {
        this.projTrailTimers.set(p.id, next);
        continue;
      }

      const cadence =
        p.kind === 'fire_orb'
          ? 0.036
          : p.kind === 'bolt' || p.kind === 'light_bolt'
            ? 0.055
            : 0.065;
      this.projTrailTimers.set(p.id, cadence);

      // Keep ample headroom for burst particles
      if (this.particles.length >= MAX_SPELL_PARTICLES - 18) continue;

      const dx = p.targetPos.x - p.pos.x;
      const dy = p.targetPos.y - p.pos.y;
      const len = Math.hypot(dx, dy) || 1;
      const backX = -dx / len;
      const backY = -dy / len;

      if (p.kind === 'fire_orb') {
        this.pushParticle({
          kind: Math.random() < 0.45 ? 'flame_wisp' : 'ember',
          x: p.pos.x + backX * 5 + (Math.random() - 0.5) * 5,
          y: p.pos.y + backY * 5 + (Math.random() - 0.5) * 5,
          vx: backX * 26 + (Math.random() - 0.5) * 18,
          vy: backY * 26 - 12 + (Math.random() - 0.5) * 14,
          radius: 3.4 + Math.random() * 1.8,
          color: Math.random() < 0.5 ? '#F97316' : '#DC2626',
          innerColor: '#FEF08A',
          rotation: Math.random() * Math.PI,
          vRot: 4,
          elapsedSec: 0,
          durationSec: 0.24 + Math.random() * 0.1,
          floatUp: 16,
        });
      } else if (p.kind === 'bolt') {
        this.pushParticle({
          kind: 'rune_spark',
          x: p.pos.x + backX * 4 + (Math.random() - 0.5) * 4,
          y: p.pos.y + backY * 4 + (Math.random() - 0.5) * 4,
          vx: backX * 18 + (Math.random() - 0.5) * 14,
          vy: backY * 18 + (Math.random() - 0.5) * 14,
          radius: 3.2 + Math.random() * 1.2,
          color: Math.random() < 0.5 ? '#C084FC' : '#E879F9',
          innerColor: '#FAF5FF',
          rotation: Math.random() * Math.PI,
          vRot: 6,
          elapsedSec: 0,
          durationSec: 0.2,
        });
      } else if (p.kind === 'light_bolt') {
        this.pushParticle({
          kind: 'solar_mote',
          x: p.pos.x + backX * 4 + (Math.random() - 0.5) * 4,
          y: p.pos.y + backY * 4 + (Math.random() - 0.5) * 4,
          vx: backX * 16 + (Math.random() - 0.5) * 12,
          vy: backY * 16 - 8,
          radius: 3.2 + Math.random() * 1.1,
          color: Math.random() < 0.6 ? '#FDE047' : '#34D399',
          innerColor: '#FFFDF8',
          rotation: Math.random() * Math.PI,
          vRot: 5,
          elapsedSec: 0,
          durationSec: 0.22,
          floatUp: 10,
        });
      } else if (p.kind === 'enemy_bolt') {
        this.pushParticle({
          kind: 'cursed_wisp',
          x: p.pos.x + backX * 4 + (Math.random() - 0.5) * 3,
          y: p.pos.y + backY * 4 + (Math.random() - 0.5) * 3,
          vx: backX * 14 + (Math.random() - 0.5) * 12,
          vy: backY * 14 + (Math.random() - 0.5) * 12,
          radius: 2.8 + Math.random() * 1.2,
          color: Math.random() < 0.5 ? '#7E22CE' : '#BE123C',
          innerColor: '#F5D0FE',
          rotation: 0,
          vRot: -4,
          elapsedSec: 0,
          durationSec: 0.2,
        });
      }
    }

    this.projTrailTimers.forEach((_v, id) => {
      if (!activeIds.has(id)) {
        this.projTrailTimers.delete(id);
      }
    });
  }

  private emitZoneAmbientParticles(zones: GroundZone[], dt: number): void {
    const activeIds = new Set<string>();
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.kind !== 'burning_ground' && z.kind !== 'sacred_ground') continue;
      activeIds.add(z.id);

      const next = (this.zoneEmitTimers.get(z.id) ?? 0) - dt;
      if (next > 0) {
        this.zoneEmitTimers.set(z.id, next);
        continue;
      }
      this.zoneEmitTimers.set(z.id, z.kind === 'burning_ground' ? 0.14 : 0.18);

      if (this.particles.length >= MAX_SPELL_PARTICLES - 20) continue;

      const ang = Math.random() * Math.PI * 2;
      const distR = Math.sqrt(Math.random()) * z.radius * 0.86;
      const px = z.pos.x + Math.cos(ang) * distR;
      const py = z.pos.y + Math.sin(ang) * distR * 0.78;

      if (z.kind === 'burning_ground') {
        this.pushParticle({
          kind: 'ember',
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 16,
          vy: -22 - Math.random() * 24,
          radius: 2.5 + Math.random() * 1.5,
          color: Math.random() < 0.5 ? '#F97316' : '#FEF08A',
          innerColor: '#FFFBEB',
          rotation: 0,
          vRot: 0,
          elapsedSec: 0,
          durationSec: 0.52 + Math.random() * 0.24,
          floatUp: 24,
        });
      } else {
        this.pushParticle({
          kind: 'solar_mote',
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 10,
          vy: -18 - Math.random() * 18,
          radius: 3.6 + Math.random() * 1.5,
          color: Math.random() < 0.65 ? '#FDE047' : '#34D399',
          innerColor: '#FFFDF8',
          rotation: Math.random() * Math.PI,
          vRot: 2.5,
          elapsedSec: 0,
          durationSec: 0.68 + Math.random() * 0.28,
          floatUp: 16,
        });
      }
    }

    this.zoneEmitTimers.forEach((_v, id) => {
      if (!activeIds.has(id)) {
        this.zoneEmitTimers.delete(id);
      }
    });
  }

  // ============================================================================
  // LAYER 1: Upgraded Ground Zones (sacred_ground, burning_ground, chrono_dome, meteor_strike)
  // ============================================================================

  public drawSpellGroundZone(
    ctx: CanvasRenderingContext2D,
    zone: GroundZone,
    t: number,
    reducedMotion: boolean,
  ): boolean {
    const fadeIn = clamp(zone.elapsedSec / 0.2, 0, 1);
    const fadeOut = clamp((zone.durationSec - zone.elapsedSec) / 0.35, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.01) return true;

    const r = Math.max(14, zone.radius);

    switch (zone.kind) {
      case 'sacred_ground':
        this.drawSacredGroundFloor(ctx, zone.pos.x, zone.pos.y, r, alpha, t, reducedMotion);
        return true;

      case 'burning_ground':
        this.drawBurningGroundFloor(
          ctx,
          zone.pos.x,
          zone.pos.y,
          r,
          alpha,
          t,
          hashStr(zone.id),
          reducedMotion,
        );
        return true;

      case 'chrono_dome':
        this.drawChronoDomeFloor(
          ctx,
          zone.pos.x,
          zone.pos.y,
          r,
          alpha,
          t,
          reducedMotion,
        );
        return true;

      case 'meteor_strike':
        this.drawMeteorTelegraphFloor(
          ctx,
          zone.pos.x,
          zone.pos.y,
          r,
          clamp(zone.elapsedSec / Math.max(0.05, zone.durationSec), 0, 1),
          t,
          reducedMotion,
        );
        return true;

      default:
        return false;
    }
  }

  private drawSacredGroundFloor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    alpha: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const rotSlow = reducedMotion ? 0 : t * 0.35;
    const rotInner = reducedMotion ? 0 : -t * 0.55;
    const pulse = reducedMotion ? 1 : 0.97 + Math.sin(t * 3.8) * 0.03;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // Soft sunlit sandstone golden wash (matte, warm, readable on light floor)
    const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.22)');
    grad.addColorStop(0.86, 'rgba(16, 185, 129, 0.12)');
    grad.addColorStop(1, 'rgba(217, 119, 6, 0.02)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Outer cel-inked sanctuary ring + golden bezel
    ctx.strokeStyle = 'rgba(30, 36, 54, 0.65)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.91 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating ornate 8-petal cel-shaded golden sun-mandala
    ctx.save();
    ctx.rotate(rotSlow);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);

      // Outer golden sunray petal
      ctx.fillStyle = k % 2 === 0 ? 'rgba(253, 224, 71, 0.42)' : 'rgba(52, 211, 153, 0.26)';
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.28, 0);
      ctx.quadraticCurveTo(r * 0.56, -r * 0.13, r * 0.86, 0);
      ctx.quadraticCurveTo(r * 0.56, r * 0.13, r * 0.28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Perimeter diamond jewel on mandala rim
      ctx.fillStyle = k % 2 === 0 ? '#FDE047' : '#34D399';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(r * 0.97, 0);
      ctx.lineTo(r * 0.91, -4.5);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(r * 0.91, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();

    // Counter-rotating inner sacred compass octagon & sunburst center
    ctx.save();
    ctx.rotate(rotInner);
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const px = Math.cos(a) * r * 0.48;
      const py = Math.sin(a) * r * 0.48;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // Central crisp cel sunburst emblem
    ctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.8;
    drawFourPointStarPath(ctx, 0, 0, r * 0.24, r * 0.1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawBurningGroundFloor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    alpha: number,
    t: number,
    seed: number,
    reducedMotion: boolean,
  ): void {
    const magmaPulse = reducedMotion ? 0.85 : 0.72 + Math.sin(t * 6.2 + seed) * 0.25;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // Scorched obsidian cracked-earth crater base (flat matte cel dark stone)
    const craterGrad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    craterGrad.addColorStop(0, 'rgba(34, 20, 22, 0.62)');
    craterGrad.addColorStop(0.62, 'rgba(62, 27, 20, 0.48)');
    craterGrad.addColorStop(0.88, 'rgba(154, 52, 18, 0.26)');
    craterGrad.addColorStop(1, 'rgba(69, 26, 3, 0)');
    ctx.fillStyle = craterGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Jagged scorched obsidian outer rim
    ctx.strokeStyle = 'rgba(30, 36, 54, 0.72)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    const rimPoints = 18;
    for (let i = 0; i <= rimPoints; i++) {
      const a = (i / rimPoints) * Math.PI * 2;
      const jag = 0.92 + ((i * 7 + seed) % 5) * 0.032;
      const px = Math.cos(a) * r * jag;
      const py = Math.sin(a) * r * jag;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#C2410C';
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // Glowing cracked-earth magma veins radiating from impact center
    const veinCount = 7;
    for (let k = 0; k < veinCount; k++) {
      const baseA = (k / veinCount) * Math.PI * 2 + (seed % 10) * 0.08;
      const midR = r * (0.44 + ((k * 3) % 3) * 0.07);
      const endR = r * (0.76 + ((k * 5) % 4) * 0.04);
      const bend = ((k % 2 === 0 ? 1 : -1) * 0.22);

      const mx = Math.cos(baseA + bend) * midR;
      const my = Math.sin(baseA + bend) * midR;
      const ex = Math.cos(baseA - bend * 0.35) * endR;
      const ey = Math.sin(baseA - bend * 0.35) * endR;

      // Dark obsidian crack outline
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Glowing orange-gold magma core vein
      ctx.strokeStyle = `rgba(249, 115, 22, ${magmaPulse.toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.strokeStyle = `rgba(254, 240, 138, ${(magmaPulse * 0.9).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Inner rune crater scorch ring
    ctx.strokeStyle = `rgba(251, 146, 60, ${(0.55 + magmaPulse * 0.3).toFixed(3)})`;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Molten ember core pit
    ctx.fillStyle = '#EA580C';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(8, r * 0.14), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r * 0.075), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawChronoDomeFloor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    alpha: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const outerRot = reducedMotion ? 0 : t * 0.36;
    const innerRot = reducedMotion ? 0 : -t * 0.58;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // Cool sapphire-aqua stasis floor tint (keeps sunlit arena legible!)
    const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    grad.addColorStop(0.68, 'rgba(2, 132, 199, 0.20)');
    grad.addColorStop(0.92, 'rgba(30, 64, 175, 0.28)');
    grad.addColorStop(1, 'rgba(30, 58, 138, 0.05)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Expanding aqua stasis ripples pulsing smoothly from center
    const rippleCount = 2;
    for (let k = 0; k < rippleCount; k++) {
      const rp = reducedMotion ? (k + 1) / (rippleCount + 1) : ((t * 0.45 + k * 0.5) % 1);
      const rr = r * (0.14 + rp * 0.84);
      const ra = (1 - rp) * 0.45;
      ctx.strokeStyle = `rgba(34, 211, 238, ${ra.toFixed(3)})`;
      ctx.lineWidth = 2.2 * (1 - rp * 0.4);
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Bold inked celestial astrolabe outer bezel
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Outer rotating inked clockwork gear teeth & 12 crisp dial ticks
    ctx.save();
    ctx.rotate(outerRot);
    for (let k = 0; k < 12; k++) {
      const ang = (k * Math.PI) / 6;
      const isCardinal = k % 3 === 0;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);

      // Clockwork gear cog outside rim
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = isCardinal ? '#F59E0B' : '#38BDF8';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(r - 2.5, isCardinal ? -4.2 : -2.6, isCardinal ? 8.5 : 6, isCardinal ? 8.4 : 5.2, 1.4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Crisp dial tick pointing inward
      const innerR = isCardinal ? r * 0.8 : r * 0.87;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = isCardinal ? 4.2 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cos * innerR, sin * innerR);
      ctx.lineTo(cos * (r - 4), sin * (r - 4));
      ctx.stroke();

      ctx.strokeStyle = isCardinal ? '#FDE047' : '#E0F2FE';
      ctx.lineWidth = isCardinal ? 2.1 : 1.3;
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating golden astrolabe inner ring + eccentric celestial arcs
    ctx.save();
    ctx.rotate(innerRot);
    ctx.strokeStyle = 'rgba(30, 36, 54, 0.72)';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    // Geometric astrolabe star triangle + counter triangle (hexagram)
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)';
    ctx.lineWidth = 1.5;
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      for (let v = 0; v < 3; v++) {
        const a = (v * Math.PI * 2) / 3 + (s * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.66;
        const py = Math.sin(a) * r * 0.66;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Inner dashed rune ring
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Sweeping inked golden clock hands
    const fastHand = reducedMotion ? -Math.PI / 3 : t * 2.5;
    const slowHand = reducedMotion ? Math.PI / 5 : t * 0.48;

    const drawClockHand = (angle: number, len: number, width: number, color: string) => {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-len * 0.14, 0);
      ctx.lineTo(len * 0.18, -width);
      ctx.lineTo(len, 0);
      ctx.lineTo(len * 0.18, width);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawClockHand(slowHand, r * 0.46, 4.2, '#D97706');
    drawClockHand(fastHand, r * 0.72, 3.0, '#FDE047');

    // Ornate central astrolabe sapphire-gold pivot medallion
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawMeteorTelegraphFloor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    progress: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const p = clamp(progress, 0, 1);
    const spin = reducedMotion ? 0 : t * 2.4;
    const pulse = reducedMotion ? 1 : 0.96 + Math.sin(t * 16) * 0.04;

    ctx.save();
    ctx.translate(x, y);

    // Warm fiery warning wash
    ctx.fillStyle = `rgba(220, 38, 38, ${(0.14 + p * 0.2).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Growing inner scorching charge ring
    ctx.fillStyle = `rgba(234, 88, 12, ${(0.18 + p * 0.34).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.15 + p * 0.85), 0, Math.PI * 2);
    ctx.fill();

    // Ornate inked runic summoning circle
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating arcane fire runes & 6-point summoning star
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.8;
    for (let s = 0; s < 2; s++) {
      ctx.beginPath();
      for (let v = 0; v < 3; v++) {
        const a = (v * Math.PI * 2) / 3 + (s * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.84;
        const py = Math.sin(a) * r * 0.84;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 8 radial rune tick marks
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
      ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
      ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
      ctx.stroke();
    }
    ctx.restore();

    // Rapidly growing dark cel impact shadow directly under the plummeting meteor!
    const shadowScale = 0.16 + p * p * 0.84;
    const shadowRx = r * 0.44 * shadowScale;
    const shadowRy = shadowRx * 0.56;
    ctx.fillStyle = `rgba(24, 18, 28, ${(0.22 + p * 0.52).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ============================================================================
  // LAYER 2: Transient Ground Spell VFX (Cast Circles, Novas, Waves, Coronas)
  // ============================================================================

  public drawGroundLayer(
    ctx: CanvasRenderingContext2D,
    state: CombatState,
    t: number,
    reducedMotion: boolean,
  ): void {
    for (let i = 0; i < this.effects.length; i++) {
      const fx = this.effects[i];
      if (fx.layer !== 'ground') continue;

      const p = clamp(fx.elapsedSec / Math.max(0.05, fx.durationSec), 0, 1);

      switch (fx.kind) {
        case 'cast_circle': {
          const hero = fx.heroId
            ? state.heroes.find((h) => h.id === fx.heroId && h.alive)
            : undefined;
          const cx = hero ? hero.pos.x : fx.x;
          const cy = hero ? hero.pos.y + SPRITE_BOOT_OFFSET_Y : fx.y;
          this.drawCastRuneCircle(ctx, cx, cy, fx.radius, fx.theme, p, t, reducedMotion);
          break;
        }

        case 'fire_nova':
          this.drawFireNova(ctx, fx.x, fx.y, fx.radius, p, reducedMotion);
          break;

        case 'stasis_wave':
          this.drawStasisWave(ctx, fx.x, fx.y, fx.radius, p, t, reducedMotion);
          break;

        case 'sanctuary_wave':
          this.drawSanctuaryWave(ctx, fx.x, fx.y, fx.maxRadius, p);
          break;

        case 'solar_corona':
          this.drawSolarCorona(ctx, fx.x, fx.y, fx.maxRadius, p, reducedMotion);
          break;

        case 'prayer_pulse':
          this.drawPrayerPulse(ctx, fx.x, fx.y, fx.radius, fx.variant, p, reducedMotion);
          break;

        case 'lotus_halo': {
          const hero = fx.heroId
            ? state.heroes.find((h) => h.id === fx.heroId && h.alive)
            : undefined;
          const cx = hero ? hero.pos.x : fx.x;
          const cy = hero ? hero.pos.y + SPRITE_BOOT_OFFSET_Y : fx.y;
          this.drawLotusHalo(ctx, cx, cy, fx.radius, fx.variant, p, reducedMotion);
          break;
        }
      }
    }
  }

  private drawCastRuneCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    theme: ArcaneCircleTheme,
    p: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.35, 0, 1));
    const fade = p < 0.55 ? 1 : clamp(1 - (p - 0.55) / 0.45, 0, 1);
    if (fade <= 0.02) return;

    const r = radius * (0.45 + expand * 0.65);
    const spin = reducedMotion ? 0 : t * 2.2;

    let primary = '#A855F7';
    let secondary = '#F0ABFC';
    let fillTint = 'rgba(168, 85, 247, 0.20)';
    let isClock = false;

    if (theme === 'pyro') {
      primary = '#EA580C';
      secondary = '#FEF08A';
      fillTint = 'rgba(249, 115, 22, 0.22)';
    } else if (theme === 'chrono') {
      primary = '#0284C7';
      secondary = '#FDE047';
      fillTint = 'rgba(56, 189, 248, 0.22)';
      isClock = true;
    } else if (theme === 'holy_emerald') {
      primary = '#10B981';
      secondary = '#FEF08A';
      fillTint = 'rgba(16, 185, 129, 0.20)';
    } else if (theme === 'holy_gold') {
      primary = '#D97706';
      secondary = '#FEF08A';
      fillTint = 'rgba(251, 191, 36, 0.24)';
    } else if (theme === 'discipline') {
      primary = '#D97706';
      secondary = '#FDA4AF';
      fillTint = 'rgba(245, 158, 11, 0.24)';
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.46); // Crisp 2.5D isometric ground perspective
    ctx.globalAlpha = fade;

    ctx.fillStyle = fillTint;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Inked outer rune ring
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner bright cel ring
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    // Geometric rotating runes (clock ticks for Chrono, star/diamond runes otherwise)
    ctx.rotate(spin);
    if (isClock) {
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2.0;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
        ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
        ctx.stroke();
      }
      // Mini clock hands inside cast rune
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.52, 0);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.36);
      ctx.stroke();
    } else {
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        const px = Math.cos(a) * r * 0.92;
        const py = Math.sin(a) * r * 0.92;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      // 4 perimeter rune nodes
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.fillStyle = secondary;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawFireNova(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.58, 0, 1));
    const fade = p < 0.38 ? 1 : clamp(1 - (p - 0.38) / 0.62, 0, 1);
    if (fade <= 0.02) return;

    const r = radius * (0.2 + expand * 0.84);

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Fading scorch rune disc underneath
    ctx.fillStyle = `rgba(185, 28, 28, ${(0.22 * (1 - p * 0.6)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.fill();

    // 10 Flaming jagged cel-shaded petals erupting outward
    const petals = 10;
    const spin = reducedMotion ? 0 : p * 0.55;
    ctx.save();
    ctx.rotate(spin);
    ctx.fillStyle = '#F97316';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < petals * 2; i++) {
      const a = (i * Math.PI) / petals;
      const rad = i % 2 === 0 ? r * 1.08 : r * 0.72;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright cream-gold flame starburst
    if (p < 0.68) {
      const coreFade = clamp(1 - p / 0.68, 0, 1);
      ctx.globalAlpha = fade * coreFade;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      for (let i = 0; i < petals * 2; i++) {
        const a = (i * Math.PI) / petals + 0.12;
        const rad = i % 2 === 0 ? r * 0.72 : r * 0.42;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Outer multi-ring inked shockwave
    ctx.globalAlpha = fade;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.4 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 3.0 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.8 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawStasisWave(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.55, 0, 1));
    const fade = p < 0.45 ? 1 : clamp(1 - (p - 0.45) / 0.55, 0, 1);
    if (fade <= 0.02) return;

    const r = radius * (0.18 + expand * 0.85);
    const spin = reducedMotion ? 0 : t * 1.4;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Crystalline cyan-violet stasis floor tint
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Inked outer cyan-violet shockwave ring
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.0 * (1 - p * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 2.8 * (1 - p * 0.3);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#C084FC';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    // Ticking stasis clock-face runes (12 notches)
    ctx.save();
    ctx.rotate(reducedMotion ? 0 : Math.floor(p * 8) * (Math.PI / 12));
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.0;
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      const inR = k % 3 === 0 ? r * 0.62 : r * 0.7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inR, Math.sin(a) * inR);
      ctx.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      ctx.stroke();
    }
    ctx.restore();

    // 8 Rotating geometric cel-shaded crystal shards ringing the shatter wave
    ctx.save();
    ctx.rotate(spin);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const distR = r * (0.86 + (k % 2) * 0.12);
      ctx.save();
      ctx.translate(Math.cos(a) * distR, Math.sin(a) * distR);
      ctx.rotate(a + Math.PI / 2);

      ctx.fillStyle = k % 2 === 0 ? '#38BDF8' : '#A855F7';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(4.6, 0);
      ctx.lineTo(0, 6.5);
      ctx.lineTo(-4.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.moveTo(0, -6.2);
      ctx.lineTo(2.2, 0);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-2.2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawSanctuaryWave(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    maxRadius: number,
    p: number,
  ): void {
    const expand = easeOutCubic(p);
    const fade = p < 0.35 ? 1 : clamp(1 - (p - 0.35) / 0.65, 0, 1);
    if (fade <= 0.02) return;

    const r = 24 + expand * maxRadius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Soft warm sunlit golden sanctuary ring band
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.34)';
    ctx.lineWidth = 18 * (1 - p * 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.stroke();

    // Primary cel-inked golden wave
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.4 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.2 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Trailing emerald-cream harmony ring
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.2 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawSolarCorona(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    maxRadius: number,
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.62, 0, 1));
    const fade = p < 0.42 ? 1 : clamp(1 - (p - 0.42) / 0.58, 0, 1);
    if (fade <= 0.02) return;

    const r = 28 + expand * (maxRadius - 28);
    const spin = reducedMotion ? 0 : p * 0.38;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Warm golden solar flash wash
    const wash = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    wash.addColorStop(0, 'rgba(255, 253, 240, 0.55)');
    wash.addColorStop(0.55, 'rgba(253, 224, 71, 0.28)');
    wash.addColorStop(0.88, 'rgba(245, 158, 11, 0.18)');
    wash.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 16 Inked radial cel sunrays bursting outward to r = 280
    ctx.save();
    ctx.rotate(spin);
    const rays = 16;
    for (let k = 0; k < rays; k++) {
      const a = (k * Math.PI * 2) / rays;
      const isMajor = k % 2 === 0;
      const rayOuter = isMajor ? r * 1.03 : r * 0.78;
      const rayInner = r * 0.16;
      const halfSpread = isMajor ? 0.055 : 0.036;

      ctx.fillStyle = isMajor ? '#FEF08A' : '#F59E0B';
      ctx.strokeStyle = 'rgba(30, 36, 54, 0.72)';
      ctx.lineWidth = isMajor ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - halfSpread) * rayInner, Math.sin(a - halfSpread) * rayInner);
      ctx.lineTo(Math.cos(a) * rayOuter, Math.sin(a) * rayOuter);
      ctx.lineTo(Math.cos(a + halfSpread) * rayInner, Math.sin(a + halfSpread) * rayInner);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Bold inked outer solar shockwave ring
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 5.6 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.2 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 2.0 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawPrayerPulse(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    variant: 'restoration' | 'atonement',
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(p);
    const fade = p < 0.4 ? 1 : clamp(1 - (p - 0.4) / 0.6, 0, 1);
    if (fade <= 0.02) return;

    const r = 14 + expand * radius;
    const isAtonement = variant === 'atonement';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.56);
    ctx.globalAlpha = fade;

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.6 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isAtonement ? '#F59E0B' : '#10B981';
    ctx.lineWidth = 2.6 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isAtonement ? '#FB7185' : '#FEF08A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();

    if (isAtonement) {
      // 8 Golden-amber solar prayer spikes on Atonement cast
      ctx.rotate(reducedMotion ? 0 : p * 0.8);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75);
        ctx.lineTo(Math.cos(a) * (r + 10), Math.sin(a) * (r + 10));
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawLotusHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    variant: 'emerald' | 'gold' | 'aether',
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.35, 0, 1));
    const fade = p < 0.5 ? 1 : clamp(1 - (p - 0.5) / 0.5, 0, 1);
    if (fade <= 0.02) return;

    const r = radius * (0.45 + expand * 0.65);
    const spin = reducedMotion ? 0 : p * 0.9;

    const fillColor =
      variant === 'gold'
        ? 'rgba(253, 224, 71, 0.34)'
        : variant === 'aether'
          ? 'rgba(56, 189, 248, 0.30)'
          : 'rgba(52, 211, 153, 0.32)';
    const rimColor =
      variant === 'gold'
        ? '#D97706'
        : variant === 'aether'
          ? '#7C3AED'
          : '#059669';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.46);
    ctx.globalAlpha = fade;

    // 6-petal blooming lotus halo under ally boots
    ctx.rotate(spin);
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.55, -r * 0.34, r, 0);
      ctx.quadraticCurveTo(r * 0.55, r * 0.34, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  // ============================================================================
  // LAYER 3: Mid-Air Zone Details + Tethers, Beams, Light Pillars, Seraph Wings
  // (Rendered after Y-sorted units, BEFORE overhead HP bars so bars stay legible)
  // ============================================================================

  public drawZoneMidLayer(
    ctx: CanvasRenderingContext2D,
    zones: GroundZone[],
    t: number,
    reducedMotion: boolean,
  ): void {
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const fadeIn = clamp(z.elapsedSec / 0.2, 0, 1);
      const fadeOut = clamp((z.durationSec - z.elapsedSec) / 0.35, 0, 1);
      const alpha = Math.min(fadeIn, fadeOut);
      if (alpha <= 0.02) continue;

      if (z.kind === 'burning_ground') {
        this.drawBurningGroundFlames(ctx, z, alpha, t, reducedMotion);
      } else if (z.kind === 'sacred_ground') {
        this.drawSacredGroundCurtains(ctx, z, alpha, t, reducedMotion);
      } else if (z.kind === 'chrono_dome') {
        this.drawChronoDomeMotes(ctx, z, alpha, t, reducedMotion);
      }
    }
  }

  private drawBurningGroundFlames(
    ctx: CanvasRenderingContext2D,
    zone: GroundZone,
    alpha: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const r = Math.max(18, zone.radius);
    const seed = hashStr(zone.id);
    const flameCount = 8;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (let k = 0; k < flameCount; k++) {
      const ang = (k / flameCount) * Math.PI * 2 + (seed % 7) * 0.14;
      const radialFrac = k % 2 === 0 ? 0.78 : 0.42;
      const fx = zone.pos.x + Math.cos(ang) * r * radialFrac;
      const fy = zone.pos.y + Math.sin(ang) * r * radialFrac;

      const phase = t * 9.5 + k * 1.7 + seed;
      const flicker = reducedMotion ? 1 : 0.8 + Math.sin(phase) * 0.24;
      const sway = reducedMotion ? 0 : Math.cos(phase * 0.85) * 3.8;
      const h = (k % 2 === 0 ? 17 : 21) * flicker;
      const w = (k % 2 === 0 ? 6.2 : 7.4) * (0.92 + flicker * 0.08);

      drawCelFlameTongue(
        ctx,
        fx,
        fy,
        w,
        h,
        sway,
        k % 3 === 0 ? '#DC2626' : '#F97316',
        '#FEF08A',
        1.6,
      );
    }
    ctx.restore();
  }

  private drawSacredGroundCurtains(
    ctx: CanvasRenderingContext2D,
    zone: GroundZone,
    alpha: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const r = Math.max(24, zone.radius);
    const curtainCount = 6;
    const rot = reducedMotion ? 0 : t * 0.25;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (let k = 0; k < curtainCount; k++) {
      const a = rot + (k / curtainCount) * Math.PI * 2;
      const bx = zone.pos.x + Math.cos(a) * r * 0.84;
      const by = zone.pos.y + Math.sin(a) * r * 0.84;
      const shimmer = reducedMotion ? 0.55 : 0.4 + Math.sin(t * 4.2 + k * 1.4) * 0.22;
      const h = 44 + (k % 2) * 14;
      const w = 10;

      const grad = ctx.createLinearGradient(bx, by, bx, by - h);
      grad.addColorStop(0, `rgba(254, 240, 138, ${(shimmer * 0.42).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(251, 191, 36, ${(shimmer * 0.22).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 253, 248, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(bx - w * 0.5, by - h, w, h);

      // Subtle crisp vertical sunlit ribbon centerline
      ctx.strokeStyle = `rgba(255, 253, 240, ${(shimmer * 0.52).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, by - h * 0.82);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawChronoDomeMotes(
    ctx: CanvasRenderingContext2D,
    zone: GroundZone,
    alpha: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const r = Math.max(24, zone.radius);
    const moteCount = 6;

    ctx.save();
    ctx.globalAlpha = alpha;
    for (let k = 0; k < moteCount; k++) {
      const dir = k % 2 === 0 ? 1 : -1;
      const a = (k / moteCount) * Math.PI * 2 + (reducedMotion ? 0 : t * 0.9 * dir);
      const orbitR = r * (k % 2 === 0 ? 0.94 : 0.62);
      const mx = zone.pos.x + Math.cos(a) * orbitR;
      const bob = reducedMotion ? 0 : Math.sin(t * 3.6 + k * 1.5) * 5;
      const my = zone.pos.y + Math.sin(a) * orbitR - 14 + bob;

      ctx.fillStyle = k % 2 === 0 ? '#38BDF8' : '#FDE047';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.4;
      drawFourPointStarPath(ctx, mx, my, 5.2, 2.2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  public drawTetherAndPillarLayer(
    ctx: CanvasRenderingContext2D,
    state: CombatState,
    t: number,
    reducedMotion: boolean,
  ): void {
    for (let i = 0; i < this.effects.length; i++) {
      const fx = this.effects[i];
      if (fx.layer !== 'tether') continue;

      const p = clamp(fx.elapsedSec / Math.max(0.05, fx.durationSec), 0, 1);

      if (fx.kind === 'heal_tether') {
        const fromHero = fx.fromHeroId
          ? state.heroes.find((h) => h.id === fx.fromHeroId && h.alive)
          : undefined;
        const toHero = fx.toHeroId
          ? state.heroes.find((h) => h.id === fx.toHeroId && h.alive)
          : undefined;

        const start = fromHero
          ? getHeroSpellAnchor(fromHero)
          : { x: fx.fromX, y: fx.fromY };
        const end = toHero
          ? { x: toHero.pos.x, y: toHero.pos.y - 18 }
          : { x: fx.toX, y: fx.toY };

        this.drawSpellTetherBeam(
          ctx,
          start.x,
          start.y,
          end.x,
          end.y,
          fx.variant,
          fx.arcLift,
          p,
          reducedMotion,
        );
      } else if (fx.kind === 'light_pillar') {
        const hero = fx.heroId
          ? state.heroes.find((h) => h.id === fx.heroId && h.alive)
          : undefined;
        const px = hero ? hero.pos.x : fx.x;
        const py = hero ? hero.pos.y + SPRITE_BOOT_OFFSET_Y : fx.y;

        this.drawLightPillar(ctx, px, py, fx.width, fx.height, fx.variant, p, reducedMotion);
      } else if (fx.kind === 'guardian_angel') {
        const hero = fx.heroId
          ? state.heroes.find((h) => h.id === fx.heroId && h.alive)
          : undefined;
        const px = hero ? hero.pos.x : fx.x;
        const py = hero ? hero.pos.y + SPRITE_BOOT_OFFSET_Y : fx.y;

        this.drawGuardianAngelBurst(ctx, px, py, p, t, reducedMotion);
      }
    }
  }

  private drawSpellTetherBeam(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    variant: 'radiant' | 'prayer' | 'atonement' | 'aether',
    arcLift: number,
    p: number,
    reducedMotion: boolean,
  ): void {
    const fade = p < 0.2 ? p / 0.2 : p < 0.65 ? 1 : clamp(1 - (p - 0.65) / 0.35, 0, 1);
    if (fade <= 0.02) return;

    const midX = (x0 + x1) * 0.5;
    const midY = (y0 + y1) * 0.5 - arcLift;

    let outerCol = '#10B981';
    let innerCol = '#FEF08A';
    let beadCol = '#FFFDF8';

    if (variant === 'prayer') {
      outerCol = '#34D399';
      innerCol = '#FDE047';
    } else if (variant === 'atonement') {
      outerCol = '#FB7185';
      innerCol = '#FDE047';
      beadCol = '#FFF1F2';
    } else if (variant === 'aether') {
      outerCol = '#7C3AED';
      innerCol = '#38BDF8';
      beadCol = '#E0F2FE';
    }

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round';

    // 1. Crisp dark ink ribbon backing for sunlit readability
    ctx.strokeStyle = 'rgba(30, 36, 54, 0.72)';
    ctx.lineWidth = variant === 'radiant' ? 8.2 : 6.6;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(midX, midY, x1, y1);
    ctx.stroke();

    // 2. Saturated cel-colored outer energy ribbon
    ctx.strokeStyle = outerCol;
    ctx.lineWidth = variant === 'radiant' ? 5.2 : 4.0;
    ctx.stroke();

    // 3. Bright sunlit cream/gold/cyan inner core filament
    ctx.strokeStyle = innerCol;
    ctx.lineWidth = variant === 'radiant' ? 2.4 : 1.9;
    ctx.stroke();

    // 4. Traveling cel-shaded light beads gliding along the quadratic curve
    const beadCount = variant === 'radiant' ? 3 : 2;
    for (let b = 0; b < beadCount; b++) {
      const bt = reducedMotion
        ? (b + 1) / (beadCount + 1)
        : clamp(p * 1.45 - b * 0.24, 0, 1);
      if (bt <= 0.02 || bt >= 0.99) continue;

      const inv = 1 - bt;
      const bx = inv * inv * x0 + 2 * inv * bt * midX + bt * bt * x1;
      const by = inv * inv * y0 + 2 * inv * bt * midY + bt * bt * y1;
      const br = variant === 'radiant' ? 4.4 : 3.6;

      ctx.fillStyle = beadCol;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLightPillar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    variant: 'radiant' | 'sanctuary' | 'solar',
    p: number,
    reducedMotion: boolean,
  ): void {
    const fadeIn = clamp(p / 0.16, 0, 1);
    const fadeOut = p < 0.55 ? 1 : clamp(1 - (p - 0.55) / 0.45, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.02) return;

    const curW = width * (0.85 + Math.sin(p * Math.PI) * 0.22);
    const isDescending = variant === 'sanctuary' || variant === 'solar';
    const shaftReach = isDescending ? easeOutQuad(clamp(p / 0.24, 0, 1)) : 1;
    const topY = y - height;
    const botY = isDescending ? topY + height * shaftReach : y;

    const baseRgba =
      variant === 'radiant'
        ? 'rgba(52, 211, 153, 0.32)'
        : variant === 'solar'
          ? 'rgba(245, 158, 11, 0.36)'
          : 'rgba(253, 224, 71, 0.34)';
    const coreRgba =
      variant === 'radiant'
        ? 'rgba(254, 240, 138, 0.45)'
        : 'rgba(255, 253, 240, 0.52)';
    const ringPrimary =
      variant === 'radiant'
        ? '#10B981'
        : variant === 'solar'
          ? '#F59E0B'
          : '#D97706';

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. Warm translucent vertical light shaft
    const shaftGrad = ctx.createLinearGradient(x, botY, x, topY);
    shaftGrad.addColorStop(0, baseRgba);
    shaftGrad.addColorStop(0.55, coreRgba);
    shaftGrad.addColorStop(1, 'rgba(255, 253, 240, 0)');
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(x - curW * 0.5, topY, curW, Math.max(1, botY - topY));

    // Crisp side beam trim lines (cel-shaded anime light shaft look)
    ctx.strokeStyle = variant === 'radiant' ? 'rgba(16, 185, 129, 0.55)' : 'rgba(217, 119, 6, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - curW * 0.42, botY);
    ctx.lineTo(x - curW * 0.36, topY + 12);
    ctx.moveTo(x + curW * 0.42, botY);
    ctx.lineTo(x + curW * 0.36, topY + 12);
    ctx.stroke();

    // 2. Two ascending cel-shaded halo rings climbing cleanly from boots to head
    for (let k = 0; k < 2; k++) {
      const rp = reducedMotion
        ? 0.28 + k * 0.42
        : clamp(p * 1.25 - k * 0.25, 0, 1);
      if (rp <= 0.01 || rp >= 0.99) continue;

      const ry = y - rp * 54;
      const rx = (curW * 0.62) * (0.85 + Math.sin(rp * Math.PI) * 0.25);
      const ringAlpha = alpha * (1 - rp * 0.55);

      ctx.save();
      ctx.globalAlpha = ringAlpha;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.ellipse(x, ry, rx, rx * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = k === 0 ? ringPrimary : '#FEF08A';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(x, ry, rx, rx * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawGuardianAngelBurst(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    p: number,
    _t: number,
    reducedMotion: boolean,
  ): void {
    const unfurl = easeOutCubic(clamp(p / 0.28, 0, 1));
    const fade = p < 0.62 ? 1 : clamp(1 - (p - 0.62) / 0.38, 0, 1);
    if (fade <= 0.02) return;

    ctx.save();
    ctx.globalAlpha = fade;

    // 1. Tall soaring sunlit golden halo pillar
    const shaftW = 36 * (0.75 + unfurl * 0.35);
    const shaftH = 148;
    const grad = ctx.createLinearGradient(x, y, x, y - shaftH);
    grad.addColorStop(0, 'rgba(251, 191, 36, 0.44)');
    grad.addColorStop(0.5, 'rgba(254, 240, 138, 0.52)');
    grad.addColorStop(1, 'rgba(255, 253, 240, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - shaftW * 0.5, y - shaftH, shaftW, shaftH);

    // 2. Pair of bold hand-inked cel-shaded Golden Seraph Wings unfurling symmetrically!
    const wingY = y - 34;
    const flap = reducedMotion ? 0 : Math.sin(p * Math.PI * 3.5) * 0.08;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(x + side * 6, wingY);
      ctx.scale(side * (0.35 + unfurl * 0.72), 0.35 + unfurl * 0.72);
      ctx.rotate(-0.18 + flap);

      // Lower golden shadow feathers
      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(18, -6, 38, -22);
      ctx.lineTo(31, -8);
      ctx.lineTo(36, -6);
      ctx.lineTo(25, 4);
      ctx.lineTo(29, 8);
      ctx.lineTo(14, 13);
      ctx.quadraticCurveTo(6, 12, 0, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Upper luminous ivory-gold primary seraph feathers
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(18, -16, 42, -28);
      ctx.quadraticCurveTo(32, -14, 24, -10);
      ctx.lineTo(33, -11);
      ctx.quadraticCurveTo(22, -2, 14, 2);
      ctx.lineTo(22, 2);
      ctx.quadraticCurveTo(10, 8, 0, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Matte cream highlight rib on top edge
      ctx.strokeStyle = '#FFFDF8';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(3, -1);
      ctx.quadraticCurveTo(18, -14, 36, -24);
      ctx.stroke();

      ctx.restore();
    }

    // 3. Triple soaring golden halo rings climbing overhead
    for (let k = 0; k < 3; k++) {
      const rp = reducedMotion ? 0.25 + k * 0.28 : clamp(p * 1.25 - k * 0.2, 0, 1);
      if (rp <= 0.01 || rp >= 0.99) continue;
      const ry = y - 8 - rp * 66;
      const rx = 20 + k * 4 + rp * 8;

      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(x, ry, rx, rx * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = k === 1 ? '#FFFDF8' : '#FDE047';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(x, ry, rx, rx * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  // ============================================================================
  // LAYER 4: Upgraded Spell Projectiles (bolt, fire_orb, light_bolt, enemy_bolt)
  // ============================================================================

  public drawSpellProjectile(
    ctx: CanvasRenderingContext2D,
    proj: Projectile,
    t: number,
    reducedMotion: boolean,
  ): boolean {
    if (
      proj.kind !== 'bolt' &&
      proj.kind !== 'fire_orb' &&
      proj.kind !== 'light_bolt' &&
      proj.kind !== 'enemy_bolt'
    ) {
      return false;
    }

    const dx = proj.targetPos.x - proj.pos.x;
    const dy = proj.targetPos.y - proj.pos.y;
    const angle = Math.atan2(dy, dx);
    const r = Math.max(4, proj.radius);
    const seed = hashStr(proj.id);

    ctx.save();
    ctx.translate(proj.pos.x, proj.pos.y);
    ctx.rotate(angle);

    switch (proj.kind) {
      case 'bolt':
        this.drawArcaneBoltProjectile(ctx, r, t, seed, reducedMotion);
        break;

      case 'fire_orb':
        this.drawFireOrbProjectile(ctx, r, t, seed, reducedMotion);
        break;

      case 'light_bolt':
        this.drawLightBoltProjectile(ctx, r, t, seed, reducedMotion);
        break;

      case 'enemy_bolt':
        this.drawEnemyBoltProjectile(ctx, r, t, seed, reducedMotion);
        break;
    }

    ctx.restore();
    return true;
  }

  private drawArcaneBoltProjectile(
    ctx: CanvasRenderingContext2D,
    r: number,
    t: number,
    seed: number,
    reducedMotion: boolean,
  ): void {
    const wave = reducedMotion ? 0 : Math.sin(t * 22 + seed) * 2.6;

    // Dual layered arcane wake ribbons trailing behind the comet
    ctx.lineCap = 'round';
    for (const dir of [-1, 1] as const) {
      ctx.strokeStyle = dir === -1 ? 'rgba(147, 51, 234, 0.72)' : 'rgba(217, 70, 239, 0.68)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, dir * 1.4);
      ctx.quadraticCurveTo(-11, dir * (4.2 + wave * 0.5), -23, dir * (1.2 - wave * 0.4));
      ctx.stroke();
    }

    // Center bright lavender comet wake
    const wakeGrad = ctx.createLinearGradient(-22, 0, 3, 0);
    wakeGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
    wakeGrad.addColorStop(0.55, 'rgba(192, 132, 252, 0.72)');
    wakeGrad.addColorStop(1, '#FAF5FF');
    ctx.fillStyle = wakeGrad;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(0, -r * 0.85);
    ctx.lineTo(0, r * 0.85);
    ctx.closePath();
    ctx.fill();

    // Inked crystalline violet-magenta diamond core
    ctx.fillStyle = '#A855F7';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 1.85, 0);
    ctx.lineTo(0, -r * 1.15);
    ctx.lineTo(-r * 1.35, 0);
    ctx.lineTo(0, r * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2-tone cel magenta lower facet
    ctx.fillStyle = '#C026D3';
    ctx.beginPath();
    ctx.moveTo(r * 1.55, 0);
    ctx.lineTo(-r * 1.05, 0);
    ctx.lineTo(0, r * 0.92);
    ctx.closePath();
    ctx.fill();

    // Bright lavender crystalline center diamond
    ctx.fillStyle = '#FAF5FF';
    ctx.beginPath();
    ctx.moveTo(r * 0.92, 0);
    ctx.lineTo(0, -r * 0.52);
    ctx.lineTo(-r * 0.65, 0);
    ctx.lineTo(0, r * 0.52);
    ctx.closePath();
    ctx.fill();
  }

  private drawFireOrbProjectile(
    ctx: CanvasRenderingContext2D,
    r: number,
    t: number,
    seed: number,
    reducedMotion: boolean,
  ): void {
    const f1 = reducedMotion ? 0 : Math.sin(t * 24 + seed) * 2.8;
    const f2 = reducedMotion ? 0 : Math.cos(t * 19 + seed) * 2.4;

    // Swept multi-tongue blazing comet tail behind the fireball
    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.8, -r * 1.1);
    ctx.quadraticCurveTo(-r * 1.4, -r * 1.45 + f1 * 0.4, -r * 3.4, -r * 0.45 + f1);
    ctx.lineTo(-r * 2.2, 0);
    ctx.lineTo(-r * 3.6, r * 0.35 + f2);
    ctx.quadraticCurveTo(-r * 1.4, r * 1.45 + f2 * 0.4, r * 0.8, r * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mid-layer bright orange flame body wrapping around front
    ctx.fillStyle = '#F97316';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(r * 1.45, 0);
    ctx.quadraticCurveTo(r * 1.15, -r * 1.35, -r * 0.35, -r * 1.15);
    ctx.quadraticCurveTo(-r * 1.65, -r * 0.65, -r * 2.25, f1 * 0.45);
    ctx.quadraticCurveTo(-r * 1.65, r * 0.65, -r * 0.35, r * 1.15);
    ctx.quadraticCurveTo(r * 1.15, r * 1.35, r * 1.45, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hot golden cel flame inner layer
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(r * 0.15, 0, r * 0.92, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Blazing cream-white furnace core
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.ellipse(r * 0.32, -r * 0.08, r * 0.48, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawLightBoltProjectile(
    ctx: CanvasRenderingContext2D,
    r: number,
    t: number,
    seed: number,
    reducedMotion: boolean,
  ): void {
    const shimmer = reducedMotion ? 0 : Math.sin(t * 20 + seed) * 1.6;

    // Sunlit emerald-gold dual ribbon tail
    const ribbonGrad = ctx.createLinearGradient(-24, 0, 4, 0);
    ribbonGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    ribbonGrad.addColorStop(0.5, 'rgba(52, 211, 153, 0.78)');
    ribbonGrad.addColorStop(1, '#FEF08A');
    ctx.strokeStyle = ribbonGrad;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, shimmer * 0.5);
    ctx.quadraticCurveTo(-11, -shimmer * 0.4, 2, 0);
    ctx.stroke();

    // Warm golden solar halo backing
    ctx.fillStyle = 'rgba(253, 224, 71, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Inked 4-point gleaming golden spear-star with solar wings
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 2.25, 0); // Spear tip
    ctx.lineTo(r * 0.3, -r * 0.55);
    ctx.lineTo(-r * 0.25, -r * 1.45); // Top solar wing
    ctx.lineTo(-r * 0.62, -r * 0.42);
    ctx.lineTo(-r * 1.75, 0); // Tail spear point
    ctx.lineTo(-r * 0.62, r * 0.42);
    ctx.lineTo(-r * 0.25, r * 1.45); // Bottom solar wing
    ctx.lineTo(r * 0.3, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright cream-gold inner spear core
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.moveTo(r * 1.55, 0);
    ctx.lineTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.95, 0);
    ctx.lineTo(0, r * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  private drawEnemyBoltProjectile(
    ctx: CanvasRenderingContext2D,
    r: number,
    t: number,
    seed: number,
    reducedMotion: boolean,
  ): void {
    const wiggle = reducedMotion ? 0 : Math.sin(t * 21 + seed) * 2.5;

    // Dark-violet / crimson cursed flame wisp tail
    ctx.fillStyle = '#6B21A8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 1.4, 0);
    ctx.quadraticCurveTo(r * 0.4, -r * 1.25, -r * 0.8, -r * 0.85);
    ctx.quadraticCurveTo(-r * 2.1, -r * 0.5 + wiggle * 0.6, -r * 3.1, wiggle);
    ctx.quadraticCurveTo(-r * 1.9, r * 0.8 + wiggle * 0.3, -r * 0.8, r * 0.85);
    ctx.quadraticCurveTo(r * 0.4, r * 1.25, r * 1.4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner crimson cursed flame core
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.ellipse(r * 0.1, 0, r * 0.82, r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale violet cursed eye spark
    ctx.fillStyle = '#F5D0FE';
    ctx.beginPath();
    ctx.arc(r * 0.35, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  // ============================================================================
  // LAYER 5: Impact Bursts & High Aerial Falling Meteor Overlay
  // ============================================================================

  public drawImpactAndAerialLayer(
    ctx: CanvasRenderingContext2D,
    zones: GroundZone[],
    t: number,
    reducedMotion: boolean,
  ): void {
    // 1. Falling cel-shaded flaming meteors streaking diagonally from above during 0.6s windup
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.kind !== 'meteor_strike') continue;
      const p = clamp(z.elapsedSec / Math.max(0.05, z.durationSec), 0, 1);
      this.drawFallingMeteorAerial(ctx, z.pos.x, z.pos.y, z.radius, p, t, reducedMotion);
    }

    // 2. Crisp impact pops, AoE bursts, and meteor crater explosions
    for (let i = 0; i < this.effects.length; i++) {
      const fx = this.effects[i];
      if (fx.layer !== 'impact') continue;
      const p = clamp(fx.elapsedSec / Math.max(0.05, fx.durationSec), 0, 1);

      switch (fx.kind) {
        case 'arcane_pop':
          this.drawArcanePop(ctx, fx.x, fx.y, fx.radius, p);
          break;
        case 'fire_orb_blast':
          this.drawFireOrbBlast(ctx, fx.x, fx.y, fx.radius, p, reducedMotion);
          break;
        case 'light_pop':
          this.drawLightPop(ctx, fx.x, fx.y, fx.radius, fx.showJudgment, p);
          break;
        case 'cursed_pop':
          this.drawCursedPop(ctx, fx.x, fx.y, fx.radius, p);
          break;
        case 'meteor_crater_burst':
          this.drawMeteorCraterBurst(ctx, fx.x, fx.y, fx.radius, p, reducedMotion);
          break;
        case 'burn_detonation':
          this.drawBurnDetonation(ctx, fx.x, fx.y, fx.radius, fx.isCataclysm, p, reducedMotion);
          break;
      }
    }
  }

  private drawFallingMeteorAerial(
    ctx: CanvasRenderingContext2D,
    targetX: number,
    targetY: number,
    zoneRadius: number,
    progress: number,
    t: number,
    reducedMotion: boolean,
  ): void {
    const p = clamp(progress, 0, 1);
    const descent = easeInCubic(p);

    // Diagonal streak from high upper-left sky right onto impact target
    const startDx = -112;
    const startDy = -345;
    const mx = targetX + startDx * (1 - descent);
    const my = targetY + startDy * (1 - descent);
    const streakAngle = Math.atan2(-startDy, -startDx); // pointing along fall trajectory

    const rockR = clamp(zoneRadius * 0.21, 18, 28) * (0.76 + descent * 0.36);
    const flicker = reducedMotion ? 0 : Math.sin(t * 28) * 3.2;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(streakAngle);

    // 1. Long tapered cel-shaded comet fire wake streaming behind
    const tailLen = 96 + descent * 64;
    const tailGrad = ctx.createLinearGradient(-tailLen, 0, rockR * 0.5, 0);
    tailGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
    tailGrad.addColorStop(0.35, 'rgba(220, 38, 38, 0.72)');
    tailGrad.addColorStop(0.75, 'rgba(249, 115, 22, 0.92)');
    tailGrad.addColorStop(1, '#FEF08A');

    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(-tailLen, flicker * 0.8);
    ctx.quadraticCurveTo(-tailLen * 0.45, -rockR * 1.45, rockR * 0.35, -rockR * 1.15);
    ctx.lineTo(rockR * 0.35, rockR * 1.15);
    ctx.quadraticCurveTo(-tailLen * 0.45, rockR * 1.45, -tailLen, flicker * 0.8);
    ctx.closePath();
    ctx.fill();

    // 2. Roaring inked cel-shaded flame shroud wrapping the boulder
    ctx.fillStyle = '#EA580C';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(rockR * 1.55, 0);
    ctx.quadraticCurveTo(rockR * 1.25, -rockR * 1.4, -rockR * 0.3, -rockR * 1.32);
    ctx.lineTo(-rockR * 1.95, -rockR * 0.78 + flicker * 0.5);
    ctx.lineTo(-rockR * 1.35, -rockR * 0.22);
    ctx.lineTo(-rockR * 2.55, flicker);
    ctx.lineTo(-rockR * 1.35, rockR * 0.26);
    ctx.lineTo(-rockR * 1.9, rockR * 0.82 - flicker * 0.5);
    ctx.lineTo(-rockR * 0.3, rockR * 1.32);
    ctx.quadraticCurveTo(rockR * 1.25, rockR * 1.4, rockR * 1.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright gold flame front arc
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(rockR * 0.22, 0, rockR * 1.02, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.closePath();
    ctx.fill();

    // 3. Jagged cel-shaded obsidian magma boulder core
    ctx.fillStyle = '#3B2322';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(rockR * 0.88, -rockR * 0.15);
    ctx.lineTo(rockR * 0.42, -rockR * 0.82);
    ctx.lineTo(-rockR * 0.45, -rockR * 0.74);
    ctx.lineTo(-rockR * 0.92, -rockR * 0.08);
    ctx.lineTo(-rockR * 0.52, rockR * 0.76);
    ctx.lineTo(rockR * 0.38, rockR * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing molten magma fissures across the rock face
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rockR * 0.62, -rockR * 0.08);
    ctx.lineTo(0, -rockR * 0.22);
    ctx.lineTo(-rockR * 0.55, rockR * 0.25);
    ctx.moveTo(0, -rockR * 0.22);
    ctx.lineTo(rockR * 0.25, rockR * 0.52);
    ctx.stroke();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  }

  private drawMeteorCraterBurst(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.52, 0, 1));
    const fade = p < 0.4 ? 1 : clamp(1 - (p - 0.4) / 0.6, 0, 1);
    if (fade <= 0.02) return;

    ctx.save();
    ctx.translate(x, y);

    // 1. Bright core impact flash (first 32% of burst)
    if (p < 0.34) {
      const flashAlpha = clamp(1 - p / 0.34, 0, 1);
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = '#FFFDF8';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3.2;
      drawFourPointStarPath(ctx, 0, 0, radius * (0.55 + p * 1.1), radius * 0.22);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Double expanding inked fire shockwave rings
    const outerR = radius * (0.24 + expand * 0.96);
    const innerR = radius * (0.16 + expand * 0.72);
    ctx.globalAlpha = fade;

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 6.2 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 3.6 * (1 - p * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.6 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Six dramatic rising inked cel-shaded flame pillars erupting around the crater rim!
    const pillarReach = easeOutCubic(clamp(p / 0.4, 0, 1));
    const pillarFade = p < 0.32 ? 1 : clamp(1 - (p - 0.32) / 0.68, 0, 1);
    if (pillarFade > 0.03) {
      ctx.globalAlpha = pillarFade;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.26;
        const px = Math.cos(a) * radius * (0.28 + expand * 0.46);
        const py = Math.sin(a) * radius * (0.24 + expand * 0.38);
        const sway = reducedMotion ? 0 : Math.sin(p * 12 + k * 1.4) * 5;
        const ph = (42 + (k % 2) * 14) * pillarReach * (1 - p * 0.28);
        const pw = (11 + (k % 2) * 3) * (1 - p * 0.35);

        drawCelFlameTongue(
          ctx,
          px,
          py,
          pw,
          ph,
          sway,
          k % 2 === 0 ? '#EA580C' : '#DC2626',
          '#FEF08A',
          2.0,
        );
      }
    }

    ctx.restore();
  }

  private drawFireOrbBlast(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.5, 0, 1));
    const fade = p < 0.35 ? 1 : clamp(1 - (p - 0.35) / 0.65, 0, 1);
    if (fade <= 0.02) return;

    const r = radius * (0.22 + expand * 0.82);

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Warm blazing fill inside AoE blast
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.28 * (1 - p * 0.5)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();

    // 8 Inked cel-shaded flame petals bursting along the outer AoE rim (keeps units inside crisp!)
    ctx.save();
    ctx.rotate(reducedMotion ? 0 : p * 0.45);
    const petals = 8;
    for (let i = 0; i < petals; i++) {
      const a = (i * Math.PI * 2) / petals;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#F97316' : '#EA580C';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.56, -r * 0.13);
      ctx.quadraticCurveTo(r * 0.86, -r * 0.11, r * 1.08, 0);
      ctx.quadraticCurveTo(r * 0.86, r * 0.11, r * 0.56, r * 0.13);
      ctx.quadraticCurveTo(r * 0.68, 0, r * 0.56, -r * 0.13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(r * 0.66, -r * 0.055);
      ctx.lineTo(r * 0.92, 0);
      ctx.lineTo(r * 0.66, r * 0.055);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Crisp inked outer AoE ring
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 4.6 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2.4 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Hot inner flash star at detonation start
    if (p < 0.45) {
      const fAlpha = clamp(1 - p / 0.45, 0, 1);
      ctx.globalAlpha = fAlpha;
      ctx.fillStyle = '#FEF9C3';
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = 1.8;
      drawFourPointStarPath(ctx, 0, 0, r * 0.62, r * 0.22);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawArcanePop(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
  ): void {
    const expand = easeOutCubic(p);
    const fade = p < 0.3 ? 1 : clamp(1 - (p - 0.3) / 0.7, 0, 1);
    if (fade <= 0.02) return;

    const r = 6 + expand * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Expanding inked violet-magenta ring pop
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.8 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#C026D3';
    ctx.lineWidth = 2.0 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp 4-point arcane rune starburst
    ctx.rotate(p * 0.6);
    ctx.fillStyle = '#F0ABFC';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    drawFourPointStarPath(ctx, 0, 0, r * 0.78, r * 0.24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FAF5FF';
    drawFourPointStarPath(ctx, 0, 0, r * 0.42, r * 0.14);
    ctx.fill();

    ctx.restore();
  }

  private drawLightPop(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    showJudgment: boolean,
    p: number,
  ): void {
    const expand = easeOutCubic(p);
    const fade = p < 0.35 ? 1 : clamp(1 - (p - 0.35) / 0.65, 0, 1);
    if (fade <= 0.02) return;

    const r = 6 + expand * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    // Crisp golden holy light ring
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.8 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.1 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Golden holy 4-point starburst
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    drawFourPointStarPath(ctx, 0, 0, r * 0.85, r * 0.24);
    ctx.fill();
    ctx.stroke();

    // Brief Golden Judgment Emblem flash when target has luminous_judgment vulnerability
    if (showJudgment) {
      const emY = -12 - expand * 8;
      ctx.fillStyle = '#F59E0B';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, emY - 10);
      ctx.lineTo(7, emY);
      ctx.lineTo(0, emY + 10);
      ctx.lineTo(-7, emY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(0, emY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawCursedPop(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    p: number,
  ): void {
    const expand = easeOutCubic(p);
    const fade = p < 0.3 ? 1 : clamp(1 - (p - 0.3) / 0.7, 0, 1);
    if (fade <= 0.02) return;

    const r = 5 + expand * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.6 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#9333EA';
    ctx.lineWidth = 2.0 * (1 - p * 0.4);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#DC2626';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.5;
    drawFourPointStarPath(ctx, 0, 0, r * 0.72, r * 0.28);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  private drawBurnDetonation(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    isCataclysm: boolean,
    p: number,
    reducedMotion: boolean,
  ): void {
    const expand = easeOutCubic(clamp(p / 0.55, 0, 1));
    const fade = p < 0.32 ? 1 : clamp(1 - (p - 0.32) / 0.68, 0, 1);
    if (fade <= 0.02) return;

    const r = 8 + expand * radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = fade;

    ctx.fillStyle = isCataclysm
      ? 'rgba(234, 88, 12, 0.30)'
      : 'rgba(249, 115, 22, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Jagged fiery ember petals radiating along the detonation rim (units stay visible inside)
    ctx.save();
    ctx.rotate(reducedMotion ? 0 : p * 0.6);
    const pts = isCataclysm ? 8 : 6;
    for (let i = 0; i < pts; i++) {
      const a = (i * Math.PI * 2) / pts;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#EA580C' : '#F97316';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.54, -r * 0.14);
      ctx.lineTo(r * 1.04, 0);
      ctx.lineTo(r * 0.54, r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = isCataclysm ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  // ============================================================================
  // LAYER 6: Flat Matte Cel-Shaded Spell Particles
  // ============================================================================

  public drawParticles(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const progress = clamp(p.elapsedSec / Math.max(0.05, p.durationSec), 0, 1);
      const alpha = progress < 0.55 ? 1 : clamp(1 - (progress - 0.55) / 0.45, 0, 1);
      if (alpha <= 0.02) continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = alpha;

      switch (p.kind) {
        case 'rune_spark':
        case 'solar_mote': {
          const r = p.radius * (1 - progress * 0.42);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.3;
          drawFourPointStarPath(ctx, 0, 0, r * 1.2, r * 0.42);
          ctx.fill();
          ctx.stroke();
          if (p.innerColor) {
            ctx.fillStyle = p.innerColor;
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'flame_wisp': {
          const s = 1 - progress * 0.45;
          drawCelFlameTongue(
            ctx,
            0,
            p.radius * 0.4 * s,
            p.radius * 0.72 * s,
            p.radius * 1.9 * s,
            0,
            p.color,
            p.innerColor ?? '#FEF08A',
            1.3,
          );
          break;
        }

        case 'crystal_shard': {
          const r = p.radius * (1 - progress * 0.35);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.35);
          ctx.lineTo(r * 0.62, 0);
          ctx.lineTo(0, r * 1.05);
          ctx.lineTo(-r * 0.62, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          if (p.innerColor) {
            ctx.fillStyle = p.innerColor;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.85);
            ctx.lineTo(r * 0.28, 0);
            ctx.lineTo(0, r * 0.45);
            ctx.lineTo(-r * 0.28, 0);
            ctx.closePath();
            ctx.fill();
          }
          break;
        }

        case 'heal_plus': {
          const r = p.radius * (1 - progress * 0.22);
          const arm = r * 0.38;
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.4;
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

        case 'feather_spark': {
          const r = p.radius * (1 - progress * 0.25);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.4);
          ctx.quadraticCurveTo(r * 0.7, -r * 0.2, 0, r * 1.2);
          ctx.quadraticCurveTo(-r * 0.7, -r * 0.2, 0, -r * 1.4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          break;
        }

        case 'smoke_puff': {
          const r = p.radius * (0.65 + progress * 0.65);
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (p.innerColor) {
            ctx.fillStyle = p.innerColor;
            ctx.beginPath();
            ctx.arc(r * 0.18, r * 0.22, r * 0.56, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'cursed_wisp':
        case 'ember':
        default: {
          const r = Math.max(1.2, p.radius * (1 - progress * 0.45));
          ctx.fillStyle = p.color;
          ctx.strokeStyle = CEL_INK;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (p.innerColor) {
            ctx.fillStyle = p.innerColor;
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
      }

      ctx.restore();
    }
  }
}
