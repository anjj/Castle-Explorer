import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Clock,
  Crosshair,
  Crown,
  Droplets,
  Flag,
  Flame,
  Heart,
  Lock,
  Orbit,
  Pause,
  Play,
  Shield,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  Sword,
  Swords,
  Target,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { getFloorDepthInfo } from '../../data';
import {
  ArenaRenderer,
  syncCanvasSize,
  type CombatAudioCue,
} from '../../canvas/ArenaRenderer';
import {
  isMuted,
  SoundFX,
  toggleMuted,
  unlockAudio,
} from '../../engine/audio';
import { HeroPortrait, PotionArtIcon } from '../shared/GameArt';
import type {
  BranchId,
  CombatCommand,
  CombatPotionSlot,
  CombatResult,
  CombatState,
  FloorType,
  GearSlot,
  HeroId,
  HeroRole,
  HeroSkinId,
  PotionId,
  StatusEffectType,
} from '../../types/game';
import {
  CombatResultModal,
  type EquippedSlotSummary,
} from './CombatResultModal';

export interface CombatViewProps {
  combatStateRef: MutableRefObject<CombatState>;
  onStepFrame: (dtSec: number) => void;
  onCommand: (cmd: CombatCommand) => void;
  onRetreat: () => void;
  result: CombatResult | null;
  onContinueAfterResult: (action: 'next_floor' | 'retry' | 'castle') => void;
  onEquipLoot?: (itemId: string) => void;
  onSalvageLoot?: (itemId: string) => void;
  equippedSlotsSummary?: Partial<Record<GearSlot, EquippedSlotSummary>>;
  equippedGsByHero?: Partial<Record<HeroId, Record<GearSlot, number>>>;
  showFloatingText?: boolean;
  /** Whether Auto-Potion is unlocked (Alchemy Lab Lv. 2+). Defaults to true. */
  autoPotionUnlocked?: boolean;
  /** Whether Auto-Play (10s auto-advance after victory) is enabled. */
  autoPlay?: boolean;
  onToggleAutoPlay?: () => void;
}

interface HudHeroSnapshot {
  id: HeroId;
  name: string;
  role: HeroRole;
  accentColor: string;
  skinId: HeroSkinId;
  activeBranch: BranchId;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  energy: number;
  maxEnergy: number;
  skill1CooldownSec: number;
  skill1MaxCooldownSec: number;
  skill2CooldownSec: number;
  skill2MaxCooldownSec: number;
  lastUltAnimSec: number;
  skill1Flash: boolean;
  skill2Flash: boolean;
  ultFlash: boolean;
}

interface HudBoss {
  id: string;
  name: string;
  isGreatBoss: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  debuffs: StatusEffectType[];
  invulnerable?: boolean;
  enrageTimerSec?: number;
  cauldronPhase?: 'summoning' | 'exposed';
  cauldronStage?: number;
}

interface HudSnapshot {
  floor: number;
  evolution: number;
  floorType: FloorType;
  wingName: string;
  elapsedSec: number;
  spawnDurationSec: number;
  cleanupPhase: boolean;
  totalEnemies: number;
  spawnedCount: number;
  killedCount: number;
  status: CombatState['status'];
  speedMultiplier: 1 | 2;
  paused: boolean;
  autoUltimate: boolean;
  autoPotion: boolean;
  autoPotionThreshold: number;
  boss: HudBoss | null;
  heroes: HudHeroSnapshot[];
  potions: [CombatPotionSlot, CombatPotionSlot | null];
}

interface HeroCastFlashRecord {
  prevS1: number;
  prevS2: number;
  prevUltAnim: number;
  s1FlashUntilMs: number;
  s2FlashUntilMs: number;
  ultFlashUntilMs: number;
}

type SkillIconKey =
  | 'shield_alert'
  | 'shield'
  | 'flag'
  | 'crown'
  | 'heart'
  | 'sparkles'
  | 'sun'
  | 'zap'
  | 'sword'
  | 'droplets'
  | 'wind'
  | 'swords'
  | 'crosshair'
  | 'arrow_down'
  | 'snowflake'
  | 'target'
  | 'flame'
  | 'orbit'
  | 'clock';

interface SkillIconMeta {
  name: string;
  icon: SkillIconKey;
  bgClass: string;
  iconClass: string;
}

interface HeroSkillsVisualConfig {
  skill1: SkillIconMeta;
  skill2: Record<BranchId, SkillIconMeta>;
  ultimate: SkillIconMeta;
}

const HUD_SYNC_INTERVAL_MS = 83; // ~12 Hz HUD refresh
const CAST_FLASH_DURATION_MS = 450;

const HERO_SKILL_META: Record<HeroId, HeroSkillsVisualConfig> = {
  valeria: {
    skill1: {
      name: 'Iron Taunt',
      icon: 'shield_alert',
      bgClass: 'bg-[#DBEAFE]',
      iconClass: 'text-[#1D4ED8]',
    },
    skill2: {
      A: {
        name: 'Sacred Aegis',
        icon: 'shield',
        bgClass: 'bg-[#E0F2FE]',
        iconClass: 'text-[#0369A1]',
      },
      B: {
        name: 'War Cry',
        icon: 'flag',
        bgClass: 'bg-[#FEE2E2]',
        iconClass: 'text-[#B91C1C]',
      },
    },
    ultimate: {
      name: 'Immortal Bastion',
      icon: 'crown',
      bgClass: 'bg-[#FEF3C7]',
      iconClass: 'text-[#92400E]',
    },
  },
  lyra: {
    skill1: {
      name: 'Radiant Heal',
      icon: 'heart',
      bgClass: 'bg-[#D1FAE5]',
      iconClass: 'text-[#059669]',
    },
    skill2: {
      A: {
        name: 'Renewing Prayer',
        icon: 'sparkles',
        bgClass: 'bg-[#ECFDF5]',
        iconClass: 'text-[#047857]',
      },
      B: {
        name: 'Atonement',
        icon: 'zap',
        bgClass: 'bg-[#FEF3C7]',
        iconClass: 'text-[#B45309]',
      },
    },
    ultimate: {
      name: 'Divine Sanctuary',
      icon: 'sun',
      bgClass: 'bg-[#FEF3C7]',
      iconClass: 'text-[#92400E]',
    },
  },
  kael: {
    skill1: {
      name: 'Lethal Thrust',
      icon: 'sword',
      bgClass: 'bg-[#FEE2E2]',
      iconClass: 'text-[#DC2626]',
    },
    skill2: {
      A: {
        name: 'Open Wound',
        icon: 'droplets',
        bgClass: 'bg-[#FCE7F3]',
        iconClass: 'text-[#BE185D]',
      },
      B: {
        name: 'Cutting Cyclone',
        icon: 'wind',
        bgClass: 'bg-[#FFEDD5]',
        iconClass: 'text-[#C2410C]',
      },
    },
    ultimate: {
      name: 'Steel Tempest',
      icon: 'swords',
      bgClass: 'bg-[#FEF3C7]',
      iconClass: 'text-[#92400E]',
    },
  },
  sylva: {
    skill1: {
      name: 'Double Shot',
      icon: 'crosshair',
      bgClass: 'bg-[#DCFCE7]',
      iconClass: 'text-[#15803D]',
    },
    skill2: {
      A: {
        name: 'Piercing Arrow',
        icon: 'arrow_down',
        bgClass: 'bg-[#FEF3C7]',
        iconClass: 'text-[#B45309]',
      },
      B: {
        name: 'Frostbite Trap',
        icon: 'snowflake',
        bgClass: 'bg-[#E0F2FE]',
        iconClass: 'text-[#0284C7]',
      },
    },
    ultimate: {
      name: 'Huntress Barrage',
      icon: 'target',
      bgClass: 'bg-[#FEF3C7]',
      iconClass: 'text-[#92400E]',
    },
  },
  morgana: {
    skill1: {
      name: 'Fire Orb',
      icon: 'flame',
      bgClass: 'bg-[#FFEDD5]',
      iconClass: 'text-[#EA580C]',
    },
    skill2: {
      A: {
        name: 'Elemental Nova',
        icon: 'orbit',
        bgClass: 'bg-[#F3E8FF]',
        iconClass: 'text-[#7E22CE]',
      },
      B: {
        name: 'Stasis Field',
        icon: 'clock',
        bgClass: 'bg-[#E0F2FE]',
        iconClass: 'text-[#0369A1]',
      },
    },
    ultimate: {
      name: 'Arcane Meteor',
      icon: 'sparkles',
      bgClass: 'bg-[#FEF3C7]',
      iconClass: 'text-[#92400E]',
    },
  },
};

const BOSS_DEBUFF_LABELS: Partial<
  Record<StatusEffectType, { label: string; color: string }>
> = {
  taunt: { label: 'Taunt', color: 'bg-[#DBEAFE] text-[#1E3A8A]' },
  vulnerability: { label: 'Vuln', color: 'bg-[#FEF3C7] text-[#92400E]' },
  armor_shred: { label: 'Shred', color: 'bg-[#FFEDD5] text-[#9A3412]' },
  burn: { label: 'Burn', color: 'bg-[#FEE2E2] text-[#9A3412]' },
  bleed: { label: 'Bleed', color: 'bg-[#FEE2E2] text-[#991B1B]' },
  slow: { label: 'Slow', color: 'bg-[#E0F2FE] text-[#075985]' },
  dmg_down: { label: 'Weak', color: 'bg-[#F3E8FF] text-[#581C87]' },
};

const POTION_META: Record<
  PotionId,
  { shortName: string; fullName: string; readyStyle: string; iconBg: string }
> = {
  healing: {
    shortName: 'Heal',
    fullName: 'Healing Potion',
    readyStyle:
      'bg-[#ECFDF5] border-2 border-[#1E2436] shadow-[0_3px_0_#059669] active:translate-y-[2px] active:shadow-[0_1px_0_#059669]',
    iconBg: 'bg-[#D1FAE5]',
  },
  bastion: {
    shortName: 'Bastion',
    fullName: 'Bastion Potion',
    readyStyle:
      'bg-[#EFF6FF] border-2 border-[#1E2436] shadow-[0_3px_0_#1D4ED8] active:translate-y-[2px] active:shadow-[0_1px_0_#1D4ED8]',
    iconBg: 'bg-[#DBEAFE]',
  },
  fury: {
    shortName: 'Fury',
    fullName: 'Fury Potion',
    readyStyle:
      'bg-[#FFFBEB] border-2 border-[#1E2436] shadow-[0_3px_0_#D97706] active:translate-y-[2px] active:shadow-[0_1px_0_#D97706]',
    iconBg: 'bg-[#FEF3C7]',
  },
};

function renderSkillGlyph(icon: SkillIconKey, className: string) {
  switch (icon) {
    case 'shield_alert':
      return <ShieldAlert className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'flag':
      return <Flag className={className} aria-hidden="true" />;
    case 'crown':
      return <Crown className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'sun':
      return <Sun className={className} aria-hidden="true" />;
    case 'zap':
      return <Zap className={className} aria-hidden="true" />;
    case 'sword':
      return <Sword className={className} aria-hidden="true" />;
    case 'droplets':
      return <Droplets className={className} aria-hidden="true" />;
    case 'wind':
      return <Wind className={className} aria-hidden="true" />;
    case 'swords':
      return <Swords className={className} aria-hidden="true" />;
    case 'crosshair':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'arrow_down':
      return <ArrowDown className={className} aria-hidden="true" />;
    case 'snowflake':
      return <Snowflake className={className} aria-hidden="true" />;
    case 'target':
      return <Target className={className} aria-hidden="true" />;
    case 'flame':
      return <Flame className={className} aria-hidden="true" />;
    case 'orbit':
      return <Orbit className={className} aria-hidden="true" />;
    case 'clock':
      return <Clock className={className} aria-hidden="true" />;
  }
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatCooldownBadge(sec: number): string {
  if (sec < 1) return sec.toFixed(1);
  return String(Math.ceil(sec));
}

function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}K`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return Math.round(value).toString();
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function clampDeg(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0;
  return Math.max(0, Math.min(360, Math.round(ratio * 360)));
}

function extractHudSnapshot(
  state: CombatState,
  flashMap: Map<HeroId, HeroCastFlashRecord>,
  nowMs: number,
): HudSnapshot {
  let boss: HudBoss | null = null;
  if (state.bossId) {
    const bossEnemy = state.enemies.find((e) => e.id === state.bossId && e.alive);
    if (bossEnemy) {
      const seen = new Set<StatusEffectType>();
      const debuffs: StatusEffectType[] = [];
      for (const s of bossEnemy.statuses) {
        if (BOSS_DEBUFF_LABELS[s.type] && !seen.has(s.type)) {
          seen.add(s.type);
          debuffs.push(s.type);
        }
      }
      boss = {
        id: bossEnemy.id,
        name: bossEnemy.name,
        isGreatBoss: bossEnemy.kind === 'great_boss',
        hp: bossEnemy.hp,
        maxHp: bossEnemy.maxHp,
        shield: bossEnemy.shield,
        debuffs,
        invulnerable: (bossEnemy.invulnerableSec ?? 0) > 0,
        enrageTimerSec:
          bossEnemy.bossArchetype === 'cauldron' &&
          bossEnemy.cauldronPhase === 'exposed'
            ? bossEnemy.enrageTimerSec
            : undefined,
        cauldronPhase: bossEnemy.cauldronPhase,
        cauldronStage: bossEnemy.cauldronStage,
      };
    }
  }

  const heroes: HudHeroSnapshot[] = state.heroes.map((h) => {
    let rec = flashMap.get(h.id);
    if (!rec) {
      rec = {
        prevS1: h.skill1CooldownSec,
        prevS2: h.skill2CooldownSec,
        prevUltAnim: h.lastUltAnimSec,
        s1FlashUntilMs: 0,
        s2FlashUntilMs: 0,
        ultFlashUntilMs: 0,
      };
      flashMap.set(h.id, rec);
    } else if (h.alive) {
      if (h.skill1CooldownSec > rec.prevS1 + 0.35) {
        rec.s1FlashUntilMs = nowMs + CAST_FLASH_DURATION_MS;
      }
      if (h.skill2CooldownSec > rec.prevS2 + 0.35) {
        rec.s2FlashUntilMs = nowMs + CAST_FLASH_DURATION_MS;
      }
      if (h.lastUltAnimSec < rec.prevUltAnim - 0.05 && h.lastUltAnimSec < 0.4) {
        rec.ultFlashUntilMs = nowMs + 650;
      }
      rec.prevS1 = h.skill1CooldownSec;
      rec.prevS2 = h.skill2CooldownSec;
      rec.prevUltAnim = h.lastUltAnimSec;
    }

    return {
      id: h.id,
      name: h.name,
      role: h.role,
      accentColor: h.accentColor,
      skinId: h.skinId,
      activeBranch: h.activeBranch,
      alive: h.alive,
      hp: h.hp,
      maxHp: h.maxHp,
      shield: h.shield,
      energy: h.energy,
      maxEnergy: h.maxEnergy,
      skill1CooldownSec: h.skill1CooldownSec,
      skill1MaxCooldownSec: h.skill1MaxCooldownSec,
      skill2CooldownSec: h.skill2CooldownSec,
      skill2MaxCooldownSec: h.skill2MaxCooldownSec,
      lastUltAnimSec: h.lastUltAnimSec,
      skill1Flash: h.alive && nowMs < rec.s1FlashUntilMs,
      skill2Flash: h.alive && nowMs < rec.s2FlashUntilMs,
      ultFlash: h.alive && (nowMs < rec.ultFlashUntilMs || h.lastUltAnimSec < 0.75),
    };
  });

  return {
    floor: state.floor,
    evolution: state.evolution,
    floorType: state.floorType,
    wingName: state.wingName,
    elapsedSec: state.elapsedSec,
    spawnDurationSec: state.spawnDurationSec,
    cleanupPhase: state.cleanupPhase,
    totalEnemies: state.totalEnemies,
    spawnedCount: state.spawnedCount,
    killedCount: state.killedCount,
    status: state.status,
    speedMultiplier: state.speedMultiplier,
    paused: state.paused,
    autoUltimate: state.autoUltimate,
    autoPotion: state.autoPotion,
    autoPotionThreshold: state.autoPotionThreshold,
    boss,
    heroes,
    potions: [
      { ...state.potions[0] },
      state.potions[1] ? { ...state.potions[1] } : null,
    ],
  };
}

function playCombatAudioCue(cue: CombatAudioCue): void {
  switch (cue) {
    case 'swordHit':
      SoundFX.playSwordHit();
      break;
    case 'arrowShot':
      SoundFX.playArrowShot();
      break;
    case 'spellCast':
      SoundFX.playSpellCast();
      break;
    case 'healChime':
      SoundFX.playHealChime();
      break;
    case 'critImpact':
      SoundFX.playCritImpact();
      break;
    case 'ultimate':
      SoundFX.playUltimate();
      break;
  }
}

export function CombatView({
  combatStateRef,
  onStepFrame,
  onCommand,
  onRetreat,
  result,
  onContinueAfterResult,
  onEquipLoot,
  onSalvageLoot,
  equippedSlotsSummary,
  equippedGsByHero,
  showFloatingText = true,
  autoPotionUnlocked = true,
  autoPlay = false,
  onToggleAutoPlay,
}: CombatViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArenaRenderer | null>(null);
  const castFlashMapRef = useRef<Map<HeroId, HeroCastFlashRecord>>(new Map());

  const onStepFrameRef = useRef(onStepFrame);
  onStepFrameRef.current = onStepFrame;

  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  const showFloatingTextRef = useRef(showFloatingText);
  showFloatingTextRef.current = showFloatingText;

  const stayButtonRef = useRef<HTMLButtonElement | null>(null);
  const [retreatConfirmOpen, setRetreatConfirmOpen] = useState(false);
  const retreatOpenRef = useRef(false);
  retreatOpenRef.current = retreatConfirmOpen;

  const [muted, setMuted] = useState<boolean>(() => isMuted());
  const lastResultPlayedRef = useRef<CombatResult | null>(null);
  const prevPotionChargesRef = useRef<[number, number]>([
    combatStateRef.current.potions[0]?.charges ?? 0,
    combatStateRef.current.potions[1]?.charges ?? 0,
  ]);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const [hud, setHud] = useState<HudSnapshot>(() =>
    extractHudSnapshot(
      combatStateRef.current,
      castFlashMapRef.current,
      performance.now(),
    ),
  );

  // Listen for OS prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Sync HUD on battle end / new run and play Victory/Defeat fanfare once per result
  useEffect(() => {
    if (result) {
      setRetreatConfirmOpen(false);
      if (lastResultPlayedRef.current !== result) {
        lastResultPlayedRef.current = result;
        if (result.outcome === 'victory') {
          SoundFX.playVictory();
        } else {
          SoundFX.playDefeat();
        }
      }
    } else {
      lastResultPlayedRef.current = null;
      castFlashMapRef.current.clear();
      rendererRef.current?.resetVfx();
      prevPotionChargesRef.current = [
        combatStateRef.current.potions[0]?.charges ?? 0,
        combatStateRef.current.potions[1]?.charges ?? 0,
      ];
    }
    setHud(
      extractHudSnapshot(
        combatStateRef.current,
        castFlashMapRef.current,
        performance.now(),
      ),
    );
  }, [result, combatStateRef]);

  // Move keyboard focus into retreat confirmation dialog when opened
  useEffect(() => {
    if (retreatConfirmOpen) {
      stayButtonRef.current?.focus();
    }
  }, [retreatConfirmOpen]);

  const sendCommand = useCallback(
    (cmd: CombatCommand) => {
      unlockAudio();
      const nowMs = performance.now();
      if (cmd.type === 'use_potion') {
        SoundFX.playPotion();
      } else if (cmd.type === 'cast_ultimate') {
        SoundFX.playUltimate();
        const existing = castFlashMapRef.current.get(cmd.heroId);
        if (existing) {
          existing.ultFlashUntilMs = nowMs + 650;
        }
      } else {
        SoundFX.playClick();
      }
      onCommandRef.current(cmd);
      const next = combatStateRef.current;
      prevPotionChargesRef.current = [
        next.potions[0]?.charges ?? 0,
        next.potions[1]?.charges ?? 0,
      ];
      setHud(extractHudSnapshot(next, castFlashMapRef.current, nowMs));
    },
    [combatStateRef],
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = toggleMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      unlockAudio();
      SoundFX.playClick();
    }
  }, []);

  // Responsive High-DPI Canvas sizing via ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const state = combatStateRef.current;
      const metrics = syncCanvasSize(canvas, state.arena, rect.width, rect.height);
      canvas.style.width = `${metrics.cssWidth}px`;
      canvas.style.height = `${metrics.cssHeight}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (!rendererRef.current) {
          rendererRef.current = new ArenaRenderer();
        }
        rendererRef.current.render(ctx, state, {
          reducedMotion: reducedMotionRef.current,
          showFloatingText: showFloatingTextRef.current,
        });
      }
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    window.addEventListener('resize', updateSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [combatStateRef]);

  // 60 FPS requestAnimationFrame simulation & render loop + ~12 Hz HUD sync
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastHudSyncTime = lastFrameTime;
    let lastSyncedStatus = combatStateRef.current.status;
    let lastSyncedCleanup = combatStateRef.current.cleanupPhase;

    if (!rendererRef.current) {
      rendererRef.current = new ArenaRenderer();
    }

    const tick = (now: number) => {
      const rawDt = (now - lastFrameTime) / 1000;
      lastFrameTime = now;
      const dtSec = Math.min(0.1, Math.max(0, rawDt));

      const state = combatStateRef.current;

      if (
        state.status === 'running' &&
        !state.paused &&
        !retreatOpenRef.current
      ) {
        onStepFrameRef.current(dtSec);

        // Detect Auto-Potion triggering during simulation step
        const c0 = state.potions[0]?.charges ?? 0;
        const c1 = state.potions[1]?.charges ?? 0;
        if (
          c0 < prevPotionChargesRef.current[0] ||
          c1 < prevPotionChargesRef.current[1]
        ) {
          SoundFX.playPotion();
        }
        prevPotionChargesRef.current = [c0, c1];
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx && rendererRef.current) {
          rendererRef.current.render(ctx, state, {
            reducedMotion: reducedMotionRef.current,
            showFloatingText: showFloatingTextRef.current,
            onAudioCue: playCombatAudioCue,
          });
        }
      }

      const statusChanged = state.status !== lastSyncedStatus;
      const cleanupChanged = state.cleanupPhase !== lastSyncedCleanup;

      if (
        statusChanged ||
        cleanupChanged ||
        now - lastHudSyncTime >= HUD_SYNC_INTERVAL_MS
      ) {
        lastHudSyncTime = now;
        lastSyncedStatus = state.status;
        lastSyncedCleanup = state.cleanupPhase;
        setHud(extractHudSnapshot(state, castFlashMapRef.current, now));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [combatStateRef]);

  // Desktop keyboard shortcuts: 1-4 Ultimates, Q/E Potions, Space Pause, Esc Close dialog
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape' && retreatOpenRef.current) {
        e.preventDefault();
        SoundFX.playClick();
        setRetreatConfirmOpen(false);
        return;
      }

      if (result || retreatOpenRef.current) return;

      const state = combatStateRef.current;
      if (state.status !== 'running') return;

      if (e.code === 'Space') {
        e.preventDefault();
        sendCommand({ type: 'toggle_pause' });
        return;
      }

      if (state.paused) return;

      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        const hero = state.heroes[idx];
        if (hero && hero.alive && hero.energy >= hero.maxEnergy) {
          e.preventDefault();
          sendCommand({ type: 'cast_ultimate', heroId: hero.id });
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'q') {
        const slot = state.potions[0];
        if (slot && slot.charges > 0 && slot.cooldownSec <= 0) {
          e.preventDefault();
          sendCommand({ type: 'use_potion', slotIndex: 0 });
        }
      } else if (lower === 'e') {
        const slot = state.potions[1];
        if (slot && slot.charges > 0 && slot.cooldownSec <= 0) {
          e.preventDefault();
          sendCommand({ type: 'use_potion', slotIndex: 1 });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [combatStateRef, result, sendCommand]);

  const spawnTimerPct = clampPct(
    (Math.min(hud.elapsedSec, hud.spawnDurationSec) /
      Math.max(1, hud.spawnDurationSec)) *
      100,
  );
  const killsPct = clampPct((hud.killedCount / Math.max(1, hud.totalEnemies)) * 100);
  const autoPotThresholdPct = Math.round(hud.autoPotionThreshold * 100);

  const partyHeroOrder = hud.heroes.map((h) => h.id);
  const heroNameMap: Partial<Record<HeroId, string>> = {};
  const heroColorMap: Partial<Record<HeroId, string>> = {};
  const heroSkinMap: Partial<Record<HeroId, HeroSkinId>> = {};
  for (const h of hud.heroes) {
    heroNameMap[h.id] = h.name;
    heroColorMap[h.id] = h.accentColor;
    heroSkinMap[h.id] = h.skinId;
  }

  const depthInfo = getFloorDepthInfo(hud.floor);
  const zone = depthInfo.zone;

  return (
    <div className="fixed inset-0 h-dvh w-full bg-castle-bg text-ink-primary flex justify-center overflow-hidden select-none">
      <div className="w-full max-w-[540px] h-full min-h-0 flex flex-col bg-castle-bg border-x-2 border-[#1E2436] relative shadow-[0_8px_32px_rgba(30,36,54,0.18)]">
        {/* Flat Matte Cel-Shaded Top Combat HUD Bar */}
        <header className="shrink-0 bg-[#FFFDF8] border-b-2 border-[#1E2436] px-2 py-1.5 pt-safe space-y-1 z-10 shadow-[0_3px_0_#D8CBB3]">
          {/* Row 1: Floor, Depth, Wing, Audio Mute, Speed, Pause, Retreat */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display text-sm font-extrabold tracking-wide text-ink-primary uppercase tabular-nums shrink-0">
                Floor {hud.floor}
              </span>
              {hud.evolution > 0 && (
                <span
                  title={`Dungeon Evolution +${hud.evolution}`}
                  className="cel-badge rounded-full bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] text-[#6B21A8] tabular-nums shrink-0"
                >
                  +{hud.evolution}
                </span>
              )}
              <span className="cel-badge rounded-full bg-[#F4ECDC] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-ink-secondary shrink-0">
                ↓ {zone.depthRoman}
              </span>
              {hud.floorType === 'boss' && (
                <span className="cel-badge rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] uppercase text-[#92400E] gap-0.5 shrink-0">
                  <Crown className="h-3 w-3 text-[#D97706]" />
                  Boss
                </span>
              )}
              {hud.floorType === 'vanguard' && (
                <span className="cel-badge rounded-full bg-[#F3E8FF] px-1.5 py-0.5 text-[10px] uppercase text-[#6B21A8] shrink-0">
                  Vanguard
                </span>
              )}
              <span className="text-[11px] font-bold text-ink-secondary truncate">
                {hud.wingName}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                aria-pressed={muted}
                title={muted ? 'Sound Muted' : 'Sound On'}
                className={`min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center ${
                  muted ? 'rpg-btn-stone text-ink-muted' : 'rpg-btn-stone text-[#1E2436]'
                }`}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() =>
                  sendCommand({
                    type: 'set_speed',
                    speed: hud.speedMultiplier === 1 ? 2 : 1,
                  })
                }
                aria-label={`Combat speed ${hud.speedMultiplier}x. Toggle between 1x and 2x speed`}
                aria-pressed={hud.speedMultiplier === 2}
                className={`min-h-[44px] min-w-[44px] px-2 rounded-xl text-xs font-extrabold tabular-nums ${
                  hud.speedMultiplier === 2 ? 'rpg-btn-gold' : 'rpg-btn-stone'
                }`}
              >
                {hud.speedMultiplier}x
              </button>

              <button
                type="button"
                onClick={() => sendCommand({ type: 'toggle_pause' })}
                aria-label={hud.paused ? 'Resume combat' : 'Pause combat'}
                aria-pressed={hud.paused}
                title="Pause / Resume (Space)"
                className={`min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center ${
                  hud.paused ? 'rpg-btn-violet' : 'rpg-btn-stone'
                }`}
              >
                {hud.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  unlockAudio();
                  SoundFX.playClick();
                  setRetreatConfirmOpen(true);
                }}
                aria-label="Retreat from dungeon"
                title="Retreat to Castle"
                className="rpg-btn-stone min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-ink-secondary hover:text-[#DC2626]"
              >
                <Flag className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Row 2: Spawn Clock / Cleanup Phase + Kills Counter */}
          <div className="flex items-center justify-between gap-2 text-xs min-h-[22px]">
            {hud.cleanupPhase ? (
              <div
                className={`cel-badge gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] uppercase tracking-wide text-[#92400E] ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
                role="status"
                aria-live="polite"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
                <span>Cleanup Phase</span>
                <span className="text-[#B45309] font-bold normal-case tabular-nums">
                  ({formatClock(hud.elapsedSec)})
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="text-ink-primary font-extrabold tabular-nums shrink-0">
                  {formatClock(hud.elapsedSec)}{' '}
                  <span className="text-ink-muted font-bold">
                    / {formatClock(hud.spawnDurationSec)}
                  </span>
                </span>
                <div className="cel-bar h-2.5 flex-1 max-w-[140px] rounded-full">
                  <div
                    className="h-full bg-[#0284C7] rounded-full transition-[width] duration-150"
                    style={{ width: `${spawnTimerPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              <Skull className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
              <span className="font-extrabold text-ink-primary">
                {hud.killedCount}
                <span className="text-ink-muted font-bold">/{hud.totalEnemies}</span>
              </span>
              <div className="cel-bar hidden sm:block w-14 h-2.5 rounded-full">
                <div
                  className="h-full bg-[#F59E0B] rounded-full transition-[width] duration-150"
                  style={{ width: `${killsPct}%` }}
                />
              </div>
              {onToggleAutoPlay && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPlay}
                  aria-label={`Auto-Play ${autoPlay ? 'On' : 'Off'}`}
                  title="Auto-Play: advance to next floor 10s after victory (stops on defeat)"
                  onClick={() => {
                    SoundFX.playClick();
                    onToggleAutoPlay();
                  }}
                  className={`cel-badge rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide shrink-0 transition-colors cursor-pointer ${
                    autoPlay
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#F4ECDC] text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  Auto {autoPlay ? 'ON' : 'OFF'}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Center Unobstructed Dark Torchlit 2D Dungeon Arena Canvas */}
        <main
          ref={containerRef}
          className="flex-1 min-h-0 relative bg-[#111520] flex items-center justify-center p-0 overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            className="block w-full h-full"
            aria-label={`Active combat arena on Floor ${hud.floor}`}
          />

          {/* Floating Top Boss HP Overlay (absolute so arena canvas never shifts or resizes) */}
          {hud.boss && (
            <div
              className="pointer-events-none absolute top-2 inset-x-2.5 z-20"
              aria-label={`${hud.boss.name} health bar`}
            >
              <div className="rounded-xl border-2 border-[#1E2436] bg-[#FFFDF8]/92 px-2.5 py-1.5 shadow-[0_3px_0_rgba(30,36,54,0.32)]">
                <div className="flex items-center justify-between gap-2 text-xs leading-tight">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Crown
                      className={`h-3.5 w-3.5 shrink-0 ${
                        hud.boss.isGreatBoss ? 'text-[#D97706]' : 'text-[#DC2626]'
                      }`}
                    />
                    <span className="font-display text-xs font-extrabold text-ink-primary truncate">
                      {hud.boss.name}
                    </span>
                    <span
                      className={`cel-badge text-[9px] leading-none uppercase px-1.5 py-0.5 rounded-full shrink-0 ${
                        hud.boss.isGreatBoss
                          ? 'bg-[#FCE7F3] text-[#9D174D]'
                          : 'bg-[#FEE2E2] text-[#991B1B]'
                      }`}
                    >
                      {hud.boss.isGreatBoss ? 'Great Boss' : 'Boss'}
                    </span>
                    {hud.boss.cauldronPhase === 'summoning' && (
                      <span className="cel-badge text-[9px] leading-none uppercase px-1.5 py-0.5 rounded-full shrink-0 bg-[#FEF3C7] text-[#92400E]">
                        Avatar {Math.min(4, hud.boss.cauldronStage ?? 1)}/4
                      </span>
                    )}
                    {hud.boss.invulnerable && (
                      <span className="cel-badge text-[9px] leading-none uppercase px-1.5 py-0.5 rounded-full shrink-0 bg-[#E0F2FE] text-[#075985]">
                        Immune
                      </span>
                    )}
                    {hud.boss.enrageTimerSec !== undefined && (
                      <span className="cel-badge text-[9px] leading-none uppercase px-1.5 py-0.5 rounded-full shrink-0 bg-[#FEE2E2] text-[#991B1B] tabular-nums">
                        {Math.ceil(hud.boss.enrageTimerSec)}s Left
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] font-extrabold text-[#991B1B] tabular-nums shrink-0">
                    {formatCompact(hud.boss.hp)} / {formatCompact(hud.boss.maxHp)}
                  </span>
                </div>

                <div className="cel-bar mt-1 h-2.5 w-full rounded-full">
                  <div
                    className="h-full bg-[#DC2626] transition-[width] duration-100"
                    style={{
                      width: `${clampPct((hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%`,
                    }}
                  />
                  {hud.boss.shield > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 bg-[#38BDF8] border-r-2 border-[#1E2436]"
                      style={{
                        width: `${clampPct((hud.boss.shield / Math.max(1, hud.boss.maxHp)) * 100)}%`,
                      }}
                    />
                  )}
                </div>

                {hud.boss.debuffs.length > 0 && (
                  <div
                    className="mt-1 flex items-center gap-1 flex-nowrap overflow-hidden"
                    aria-label="Boss active debuffs"
                  >
                    {hud.boss.debuffs.map((debuff) => {
                      const meta = BOSS_DEBUFF_LABELS[debuff];
                      if (!meta) return null;
                      return (
                        <span
                          key={debuff}
                          className={`cel-badge shrink-0 whitespace-nowrap text-[9px] leading-none uppercase px-1.5 py-0.5 rounded-full ${meta.color}`}
                        >
                          {meta.label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Cel-Shaded Pause Overlay */}
          {hud.paused && !result && !retreatConfirmOpen && (
            <div className="absolute inset-0 bg-[#1E2436]/45 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 z-30">
              <div className="rpg-card anim-pop-in w-full max-w-[290px] p-5 text-center space-y-3">
                <p className="font-display text-base font-extrabold uppercase tracking-wider text-[#92400E]">
                  Battle Paused
                </p>
                <p className="text-xs font-bold text-ink-secondary tabular-nums">
                  Floor {hud.floor} · {hud.killedCount}/{hud.totalEnemies} enemies defeated
                </p>
                <button
                  type="button"
                  onClick={() => sendCommand({ type: 'toggle_pause' })}
                  className="rpg-btn-gold w-full min-h-[46px] rounded-xl text-sm inline-flex items-center justify-center gap-2"
                >
                  <Play className="h-4 w-4" />
                  Resume Battle
                </button>
                {onToggleAutoPlay && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoPlay}
                    onClick={() => {
                      SoundFX.playClick();
                      onToggleAutoPlay();
                    }}
                    className={`w-full min-h-[44px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 ${
                      autoPlay ? 'rpg-btn-emerald' : 'rpg-btn-stone text-ink-secondary'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Auto-Play: {autoPlay ? 'ON' : 'OFF'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setRetreatConfirmOpen(true);
                  }}
                  className="rpg-btn-stone w-full min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5 text-ink-secondary hover:text-[#DC2626]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Retreat to Castle
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Flat Matte Cel-Shaded Bottom Tactical Dock */}
        <footer className="shrink-0 bg-[#FFFDF8] border-t-2 border-[#1E2436] px-1.5 sm:px-2.5 pt-1.5 pb-safe space-y-1.5 z-10 shadow-[0_-4px_0_rgba(203,189,164,0.45)]">
          {/* Row 0: Fixed 4x3 Skill Icon Bar directly underneath the Arena View */}
          <div
            className="grid grid-cols-4 gap-1 sm:gap-1.5"
            aria-label="Party active skills and cooldowns"
          >
            {hud.heroes.map((hero, index) => {
              const skillCfg = HERO_SKILL_META[hero.id];
              const s1Meta = skillCfg.skill1;
              const s2Meta = skillCfg.skill2[hero.activeBranch];
              const ultMeta = skillCfg.ultimate;

              const s1OnCd = hero.alive && hero.skill1CooldownSec > 0.05;
              const s1Ratio =
                s1OnCd && hero.skill1MaxCooldownSec > 0
                  ? hero.skill1CooldownSec / hero.skill1MaxCooldownSec
                  : 0;
              const s1Deg = clampDeg(s1Ratio);

              const s2OnCd = hero.alive && hero.skill2CooldownSec > 0.05;
              const s2Ratio =
                s2OnCd && hero.skill2MaxCooldownSec > 0
                  ? hero.skill2CooldownSec / hero.skill2MaxCooldownSec
                  : 0;
              const s2Deg = clampDeg(s2Ratio);

              const energyRatio =
                hero.maxEnergy > 0 ? hero.energy / hero.maxEnergy : 0;
              const energyPct = Math.round(clampPct(energyRatio * 100));
              const energyDeg = clampDeg(energyRatio);
              const ultReady = hero.alive && hero.energy >= hero.maxEnergy;
              const canCastUlt =
                ultReady && hud.status === 'running' && !hud.paused;
              const hotkey = index + 1;

              return (
                <div
                  key={`skills-${hero.id}`}
                  className={`rounded-lg border-[1.5px] border-[#1E2436] bg-[#F4ECDC] px-0.5 py-0.5 sm:p-1 shadow-[0_2px_0_#CBBDA4] ${
                    !hero.alive ? 'opacity-45 grayscale' : ''
                  }`}
                >
                  {/* Thin hero role color bar tying the 3 icons to the hero column below */}
                  <div
                    className="h-[2.5px] w-full rounded-full mb-0.5"
                    style={{ backgroundColor: hero.alive ? hero.accentColor : '#94A3B8' }}
                    aria-hidden="true"
                  />

                  <div className="grid grid-cols-3 gap-0.5 sm:gap-1">
                    {/* Icon 1 — Core Skill 1 (Cooldown Radial Clock-Wipe) */}
                    <div
                      title={`${hero.name} — ${s1Meta.name}${
                        s1OnCd ? ` (${formatCooldownBadge(hero.skill1CooldownSec)}s)` : ' (Ready)'
                      }`}
                      aria-label={`${hero.name} Skill 1 ${s1Meta.name}: ${
                        !hero.alive
                          ? 'Hero fallen'
                          : s1OnCd
                            ? `${formatCooldownBadge(hero.skill1CooldownSec)} seconds cooldown`
                            : 'Ready'
                      }`}
                      className={`relative w-full aspect-square max-w-[32px] mx-auto rounded-md border-[1.5px] flex items-center justify-center overflow-hidden transition-transform ${
                        s1Meta.bgClass
                      } ${
                        hero.skill1Flash
                          ? `border-[#D97706] ring-2 ring-[#F59E0B] ${reducedMotion ? '' : 'scale-105'}`
                          : 'border-[#1E2436]'
                      }`}
                    >
                      {renderSkillGlyph(
                        s1Meta.icon,
                        `h-3.5 w-3.5 sm:h-4 sm:w-4 ${s1Meta.iconClass}`,
                      )}

                      {s1OnCd && (
                        <>
                          <span
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `conic-gradient(rgba(15, 23, 42, 0.7) 0deg ${s1Deg}deg, transparent ${s1Deg}deg 360deg)`,
                            }}
                            aria-hidden="true"
                          />
                          <span className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none text-[9px] sm:text-[10px] font-black leading-none text-[#FFFDF8] tabular-nums [text-shadow:0_1px_2px_#0F172A,0_0_2px_#0F172A]">
                            {formatCooldownBadge(hero.skill1CooldownSec)}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Icon 2 — Signature Skill 2 (Branch-Aware + Cooldown Radial Clock-Wipe) */}
                    <div
                      title={`${hero.name} — ${s2Meta.name}${
                        s2OnCd ? ` (${formatCooldownBadge(hero.skill2CooldownSec)}s)` : ' (Ready)'
                      }`}
                      aria-label={`${hero.name} Skill 2 ${s2Meta.name}: ${
                        !hero.alive
                          ? 'Hero fallen'
                          : s2OnCd
                            ? `${formatCooldownBadge(hero.skill2CooldownSec)} seconds cooldown`
                            : 'Ready'
                      }`}
                      className={`relative w-full aspect-square max-w-[32px] mx-auto rounded-md border-[1.5px] flex items-center justify-center overflow-hidden transition-transform ${
                        s2Meta.bgClass
                      } ${
                        hero.skill2Flash
                          ? `border-[#D97706] ring-2 ring-[#F59E0B] ${reducedMotion ? '' : 'scale-105'}`
                          : 'border-[#1E2436]'
                      }`}
                    >
                      {renderSkillGlyph(
                        s2Meta.icon,
                        `h-3.5 w-3.5 sm:h-4 sm:w-4 ${s2Meta.iconClass}`,
                      )}

                      {s2OnCd && (
                        <>
                          <span
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `conic-gradient(rgba(15, 23, 42, 0.7) 0deg ${s2Deg}deg, transparent ${s2Deg}deg 360deg)`,
                            }}
                            aria-hidden="true"
                          />
                          <span className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none text-[9px] sm:text-[10px] font-black leading-none text-[#FFFDF8] tabular-nums [text-shadow:0_1px_2px_#0F172A,0_0_2px_#0F172A]">
                            {formatCooldownBadge(hero.skill2CooldownSec)}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Icon 3 — Ultimate (Energy Radial Clock-Wipe + Tap-to-Cast Button) */}
                    <button
                      type="button"
                      disabled={!canCastUlt}
                      onClick={() =>
                        sendCommand({ type: 'cast_ultimate', heroId: hero.id })
                      }
                      title={`${hero.name} — ${ultMeta.name} (${hotkey})${
                        ultReady ? ' · READY!' : ` · ${energyPct}%`
                      }`}
                      aria-label={`${hero.name} Ultimate ${ultMeta.name}: ${
                        !hero.alive
                          ? 'Hero fallen'
                          : ultReady
                            ? 'Ready to cast'
                            : `${energyPct}% energy`
                      }`}
                      className={`relative w-full aspect-square max-w-[32px] mx-auto rounded-md border-[1.5px] flex items-center justify-center overflow-hidden transition-transform ${
                        ultReady
                          ? `bg-[#FACC15] border-[#1E2436] shadow-[0_2px_0_#92400E] active:translate-y-[1px] cursor-pointer ${
                              reducedMotion
                                ? 'ring-2 ring-[#F59E0B]'
                                : 'ring-2 ring-[#F59E0B] animate-pulse'
                            }`
                          : hero.ultFlash
                            ? 'bg-[#FEF3C7] border-[#D97706] ring-2 ring-[#F59E0B]'
                            : `${ultMeta.bgClass} border-[#1E2436] cursor-default`
                      }`}
                    >
                      {renderSkillGlyph(
                        ultMeta.icon,
                        `h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                          ultReady ? 'text-[#1E2436]' : ultMeta.iconClass
                        }`,
                      )}

                      {hero.alive && !ultReady && (
                        <>
                          <span
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: `conic-gradient(transparent 0deg ${energyDeg}deg, rgba(15, 23, 42, 0.7) ${energyDeg}deg 360deg)`,
                            }}
                            aria-hidden="true"
                          />
                          <span className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none text-[8px] sm:text-[9px] font-black leading-none text-[#FFFDF8] tabular-nums [text-shadow:0_1px_2px_#0F172A,0_0_2px_#0F172A]">
                            {energyPct}%
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Row 1: Auto Toggles + 2 Illustrated Potions with Radial Clock Cooldowns */}
          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => sendCommand({ type: 'toggle_auto_ultimate' })}
              aria-pressed={hud.autoUltimate}
              aria-label={`Auto Ultimate ${hud.autoUltimate ? 'On' : 'Off'}`}
              className={`min-h-[44px] rounded-xl px-1 py-1 flex flex-col items-center justify-center leading-tight ${
                hud.autoUltimate ? 'rpg-btn-gold' : 'rpg-btn-stone text-ink-secondary'
              }`}
            >
              <span className="text-[10px] font-extrabold uppercase tracking-wide flex items-center gap-0.5">
                <Zap className="h-3 w-3" />
                Auto-Ult
              </span>
              <span
                className={`text-[10px] font-extrabold ${
                  hud.autoUltimate ? 'text-[#FFFDF8]' : 'text-ink-muted'
                }`}
              >
                {hud.autoUltimate ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              disabled={!autoPotionUnlocked}
              onClick={() => {
                if (!autoPotionUnlocked) return;
                sendCommand({ type: 'toggle_auto_potion' });
              }}
              aria-pressed={autoPotionUnlocked ? hud.autoPotion : false}
              aria-label={
                autoPotionUnlocked
                  ? `Auto Potion ${hud.autoPotion ? 'On' : 'Off'} below ${autoPotThresholdPct}% HP`
                  : 'Auto Potion locked until Alchemy Lab Lv. 2'
              }
              title={
                autoPotionUnlocked
                  ? undefined
                  : 'Auto Potion unlocks at Alchemy Lab Lv. 2'
              }
              className={`min-h-[44px] rounded-xl px-1 py-1 flex flex-col items-center justify-center leading-tight ${
                !autoPotionUnlocked
                  ? 'border-2 border-[#C5B597] bg-[#F3EAD8] text-ink-muted cursor-not-allowed opacity-80'
                  : hud.autoPotion
                    ? 'rpg-btn-emerald'
                    : 'rpg-btn-stone text-ink-secondary'
              }`}
            >
              <span className="text-[10px] font-extrabold uppercase tracking-wide">
                Auto-Pot
              </span>
              {autoPotionUnlocked ? (
                <span
                  className={`text-[10px] font-extrabold tabular-nums ${
                    hud.autoPotion ? 'text-[#FFFDF8]' : 'text-ink-muted'
                  }`}
                >
                  {hud.autoPotion ? `<${autoPotThresholdPct}%` : 'OFF'}
                </span>
              ) : (
                <span className="text-[10px] font-extrabold text-ink-muted inline-flex items-center gap-0.5 tabular-nums">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Lv.2
                </span>
              )}
            </button>

            {([0, 1] as const).map((slotIndex) => {
              const slot = hud.potions[slotIndex];
              const hotkey = slotIndex === 0 ? 'Q' : 'E';

              if (!slot) {
                return (
                  <div
                    key={`pot-${slotIndex}`}
                    className="min-h-[44px] rounded-xl border-2 border-dashed border-[#C5B597] bg-[#F4ECDC] flex flex-col items-center justify-center text-[10px] font-bold text-ink-muted"
                    aria-label={`Potion slot ${slotIndex + 1} empty`}
                  >
                    <span>Slot {slotIndex + 1}</span>
                    <span className="text-[9px] text-ink-muted/80">Empty</span>
                  </div>
                );
              }

              const meta = POTION_META[slot.potionId];
              const onCooldown = slot.cooldownSec > 0.05;
              const cdDeg =
                onCooldown && slot.maxCooldownSec > 0
                  ? clampDeg(slot.cooldownSec / slot.maxCooldownSec)
                  : 0;
              const disabled =
                hud.status !== 'running' ||
                hud.paused ||
                slot.charges <= 0 ||
                onCooldown;

              return (
                <button
                  key={`pot-${slotIndex}`}
                  type="button"
                  disabled={disabled}
                  onClick={() => sendCommand({ type: 'use_potion', slotIndex })}
                  aria-label={`Use ${meta.fullName}, ${slot.charges} of ${slot.maxCharges} charges remaining${
                    onCooldown
                      ? `, on cooldown for ${slot.cooldownSec.toFixed(1)} seconds`
                      : ''
                  }`}
                  title={`${meta.fullName} (${hotkey})`}
                  className={`relative min-h-[44px] rounded-xl px-1.5 py-1 flex items-center justify-center gap-1 overflow-hidden transition ${
                    disabled
                      ? 'border-2 border-[#C5B597] bg-[#F3EAD8] text-ink-muted cursor-not-allowed opacity-85'
                      : `${meta.readyStyle} text-ink-primary`
                  }`}
                >
                  {/* Square Potion Icon with Radial Clock-Wipe Cooldown Sweep */}
                  <span
                    className={`relative h-7 w-7 rounded-lg border-[1.5px] border-[#1E2436] flex items-center justify-center shrink-0 overflow-hidden ${meta.iconBg}`}
                  >
                    <PotionArtIcon
                      potionId={slot.potionId}
                      size={20}
                      className={slot.charges <= 0 ? 'grayscale opacity-55' : ''}
                    />
                    {onCooldown && (
                      <>
                        <span
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background: `conic-gradient(rgba(15, 23, 42, 0.72) 0deg ${cdDeg}deg, transparent ${cdDeg}deg 360deg)`,
                          }}
                          aria-hidden="true"
                        />
                        <span className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none text-[9px] font-black leading-none text-[#FFFDF8] tabular-nums [text-shadow:0_1px_2px_#0F172A]">
                          {formatCooldownBadge(slot.cooldownSec)}
                        </span>
                      </>
                    )}
                  </span>

                  <div className="flex flex-col items-start leading-none min-w-0">
                    <span className="text-[10px] font-extrabold truncate">
                      {meta.shortName}
                    </span>
                    <span className="text-[10px] font-extrabold tabular-nums text-ink-secondary mt-0.5">
                      {onCooldown ? `${slot.cooldownSec.toFixed(1)}s` : `×${slot.charges}`}
                    </span>
                  </div>

                  <span
                    className="hidden sm:inline-flex absolute top-0.5 right-1 text-[9px] font-extrabold text-ink-muted"
                    aria-hidden="true"
                  >
                    {hotkey}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Row 2: 4 Compact Flat Matte Cel-Shaded Hero Cards */}
          <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
            {hud.heroes.map((hero, index) => {
              const hpPct = clampPct((hero.hp / Math.max(1, hero.maxHp)) * 100);
              const shieldPct = clampPct((hero.shield / Math.max(1, hero.maxHp)) * 100);
              const energyPct = clampPct(
                (hero.energy / Math.max(1, hero.maxEnergy)) * 100,
              );
              const isReady = hero.alive && hero.energy >= hero.maxEnergy;
              const canTrigger = isReady && hud.status === 'running' && !hud.paused;
              const hotkey = index + 1;

              const hpBarColor =
                hpPct > 45
                  ? 'bg-[#16A34A]'
                  : hpPct > 25
                    ? 'bg-[#D97706]'
                    : 'bg-[#DC2626]';

              return (
                <button
                  key={hero.id}
                  type="button"
                  disabled={!canTrigger}
                  onClick={() => sendCommand({ type: 'cast_ultimate', heroId: hero.id })}
                  aria-label={`${hero.name}: ${
                    hero.alive
                      ? `${Math.round(hpPct)}% health, ${Math.round(energyPct)}% ultimate energy${
                          isReady ? ', Ultimate ready to cast' : ''
                        }`
                      : 'Fallen'
                  }`}
                  title={`${hero.name} Ultimate (${hotkey})`}
                  className={`relative min-h-[84px] rounded-xl p-1.5 flex flex-col justify-between text-left transition-all overflow-hidden ${
                    !hero.alive
                      ? 'border-2 border-[#C5B597] bg-[#EAE1CE] opacity-60 cursor-not-allowed'
                      : isReady
                        ? `border-2 border-[#1E2436] bg-[#FEF3C7] shadow-[0_4px_0_#B45309] active:translate-y-[3px] active:shadow-[0_1px_0_#B45309] cursor-pointer ${
                            reducedMotion ? '' : 'ring-2 ring-[#F59E0B]/70'
                          }`
                        : 'rpg-card cursor-default'
                  }`}
                >
                  {/* Compact Portrait + Name Row */}
                  <div className="flex items-center gap-1 min-w-0">
                    <div className="relative shrink-0">
                      <HeroPortrait
                        heroId={hero.id}
                        skinId={hero.skinId}
                        size="xs"
                        shape="rounded"
                        role={hero.role}
                        active={isReady}
                        dimmed={!hero.alive}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block text-[10px] sm:text-[11px] font-extrabold leading-tight truncate ${
                          hero.alive ? 'text-ink-primary' : 'text-ink-muted line-through'
                        }`}
                      >
                        {hero.name}
                      </span>
                      <span className="hidden sm:inline-block text-[9px] font-extrabold text-ink-muted tabular-nums">
                        [{hotkey}]
                      </span>
                    </div>
                  </div>

                  {/* Flat Matte HP + Shield Bar */}
                  <div className="space-y-0.5 mt-1">
                    <div className="flex items-center justify-between text-[9px] tabular-nums leading-none">
                      <span className="font-extrabold text-ink-muted">HP</span>
                      <span
                        className={`font-extrabold ${
                          !hero.alive
                            ? 'text-[#DC2626]'
                            : hpPct <= 25
                              ? 'text-[#DC2626]'
                              : 'text-ink-primary'
                        }`}
                      >
                        {hero.alive ? `${Math.round(hpPct)}%` : 'KO'}
                      </span>
                    </div>
                    <div className="cel-bar h-2 w-full rounded-full">
                      <div
                        className={`h-full rounded-full transition-[width] duration-100 ${hpBarColor}`}
                        style={{ width: `${hero.alive ? hpPct : 0}%` }}
                      />
                      {hero.alive && shieldPct > 0 && (
                        <div
                          className="absolute inset-y-0 left-0 bg-[#38BDF8] border-r border-[#1E2436]"
                          style={{ width: `${Math.min(100, shieldPct)}%` }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Flat Matte Ultimate Energy Bar */}
                  <div className="space-y-0.5 mt-0.5">
                    <div className="flex items-center justify-between text-[9px] tabular-nums leading-none">
                      <span
                        className={`font-extrabold flex items-center gap-0.5 ${
                          isReady
                            ? `text-[#92400E] ${reducedMotion ? '' : 'animate-pulse'}`
                            : 'text-[#0284C7]'
                        }`}
                      >
                        <Zap className="h-2.5 w-2.5" />
                        {isReady ? 'READY' : 'ULT'}
                      </span>
                      <span
                        className={`font-extrabold ${
                          isReady ? 'text-[#78350F]' : 'text-ink-secondary'
                        }`}
                      >
                        {Math.round(energyPct)}%
                      </span>
                    </div>
                    <div className="cel-bar h-2 w-full rounded-full">
                      <div
                        className={`h-full rounded-full transition-[width] duration-100 ${
                          isReady ? 'bg-[#F59E0B]' : 'bg-[#0284C7]'
                        }`}
                        style={{ width: `${hero.alive ? energyPct : 0}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </footer>

        {/* Cel-Shaded Retreat Confirmation Dialog */}
        {retreatConfirmOpen && !result && (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#1E2436]/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="retreat-confirm-title"
          >
            <div className="rpg-card anim-pop-in w-full max-w-[340px] p-5 shadow-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl border-2 border-[#1E2436] bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center shrink-0 shadow-[0_2px_0_#1E2436]">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="retreat-confirm-title"
                    className="font-display text-sm font-extrabold text-ink-primary"
                  >
                    Retreat from Floor {hud.floor}?
                  </h2>
                  <p className="mt-1 text-xs font-medium text-ink-secondary">
                    Your current run will end without floor rewards. You keep all existing
                    gear and Idle farming will resume in the Castle.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  ref={stayButtonRef}
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setRetreatConfirmOpen(false);
                  }}
                  className="rpg-btn-stone min-h-[44px] rounded-xl text-xs"
                >
                  Stay in Battle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    SoundFX.playClick();
                    setRetreatConfirmOpen(false);
                    onRetreat();
                  }}
                  className="rpg-btn-crimson min-h-[44px] rounded-xl text-xs"
                >
                  Retreat
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cel-Shaded Victory / Defeat Result Modal */}
        {result && (
          <CombatResultModal
            result={result}
            partyHeroOrder={partyHeroOrder}
            heroNames={heroNameMap}
            heroColors={heroColorMap}
            heroSkins={heroSkinMap}
            onContinue={onContinueAfterResult}
            onEquipLoot={onEquipLoot}
            onSalvageLoot={onSalvageLoot}
            equippedSlotsSummary={equippedSlotsSummary}
            equippedGsByHero={equippedGsByHero}
            autoPlay={autoPlay}
            onToggleAutoPlay={onToggleAutoPlay}
          />
        )}
      </div>
    </div>
  );
}
