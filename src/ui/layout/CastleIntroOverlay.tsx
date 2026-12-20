import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { FastForward } from 'lucide-react';
import { SoundFX } from '../../engine/audio';
import {
  computeIntroFrame,
  INTRO_EXIT_MS,
  INTRO_REDUCED_EXIT_MS,
  type IntroFrameState,
} from './introTimeline';

export interface CastleIntroOverlayProps {
  onComplete: () => void;
}

const EXTERIOR_SRC = '/assets/intro/castle-exterior.webp';
const DOOR_SRC = '/assets/intro/castle-door.webp';
const STAIRS_SRC = '/assets/intro/catacombs-stairs.webp';
const DECODE_FAILSAFE_MS = 900;

// Measured UV coordinates from process_intro_assets.py (1024x1024 shared square stage)
const DOOR_BLEED_UV = {
  leftPct: 41.11,
  topPct: 50.78,
  widthPct: 17.87,
  heightPct: 27.44,
} as const;

const DOOR_CENTER_ORIGIN = '50% 64.84%';
const STAIRS_VP_ORIGIN = '50% 53%';

interface TorchAnchor {
  u: number;
  v: number;
  sizePct: number;
  alt: boolean;
}

const EXTERIOR_TORCHES: readonly TorchAnchor[] = [
  { u: 32.44, v: 56.54, sizePct: 22, alt: false },
  { u: 67.51, v: 56.39, sizePct: 22, alt: true },
];

const CATACOMB_TORCHES: readonly TorchAnchor[] = [
  // Front wall piers
  { u: 24.57, v: 46.19, sizePct: 27, alt: false },
  { u: 75.32, v: 46.06, sizePct: 27, alt: true },
  // Mid corridor piers
  { u: 37.52, v: 52.06, sizePct: 16, alt: true },
  { u: 62.41, v: 52.03, sizePct: 16, alt: false },
  // Deep corridor piers
  { u: 42.19, v: 53.48, sizePct: 10.5, alt: false },
  { u: 57.67, v: 53.45, sizePct: 10.5, alt: true },
  // Far misty landing sconces
  { u: 44.53, v: 53.46, sizePct: 7.5, alt: true },
  { u: 55.38, v: 53.58, sizePct: 7.5, alt: false },
];

interface EmberSeed {
  nx: number;
  offset: number;
  speed: number;
  r: number;
  drift: number;
  color: string;
}

interface MistSeed {
  nx: number;
  ny: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
}

// 26 deterministic rising golden catacomb embers (zero Math.random() in render loop)
const EMBERS: readonly EmberSeed[] = Array.from({ length: 26 }, (_, i) => {
  const s1 = Math.sin(i * 41.31 + 2.71) * 15731.743;
  const s2 = Math.sin(i * 19.73 + 6.28) * 32419.123;
  const f1 = s1 - Math.floor(s1);
  const f2 = s2 - Math.floor(s2);
  const side = i % 2 === 0 ? -1 : 1;
  return {
    nx: side * (0.12 + f1 * 0.42),
    offset: f2,
    speed: 0.13 + (i % 5) * 0.024,
    r: 1.4 + (i % 3) * 0.8,
    drift: 6 + (i % 4) * 3.5,
    color: i % 3 === 0 ? '#FEF08A' : i % 2 === 0 ? '#FBBF24' : '#F97316',
  };
});

// 4 subtle cool subterranean mist wisps near the lower landing
const MIST_WISPS: readonly MistSeed[] = [
  { nx: -0.06, ny: 0.57, rx: 0.18, ry: 0.055, speed: 0.35, phase: 0.2 },
  { nx: 0.08, ny: 0.59, rx: 0.21, ry: 0.062, speed: 0.28, phase: 2.1 },
  { nx: -0.1, ny: 0.63, rx: 0.24, ry: 0.07, speed: 0.22, phase: 4.0 },
  { nx: 0.05, ny: 0.54, rx: 0.14, ry: 0.045, speed: 0.42, phase: 5.3 },
];

function readPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function decodeImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      resolve();
      return;
    }
    const finish = () => resolve();
    if (typeof img.decode === 'function') {
      img.decode().then(finish, finish);
    } else {
      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', finish, { once: true });
    }
  });
}

function drawAtmosphereCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: IntroFrameState,
  elapsedSec: number,
  reducedMotion: boolean,
): void {
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const baseSpan = Math.min(w, h);

  // Subtle cool blue-slate subterranean mist wisps (strongest during descent & title)
  const mistVisibility = Math.max(0, (1 - frame.castleOpacity) * 0.95);
  if (mistVisibility > 0.02) {
    for (let i = 0; i < MIST_WISPS.length; i += 1) {
      const m = MIST_WISPS[i];
      const driftX = reducedMotion
        ? 0
        : Math.sin(elapsedSec * m.speed + m.phase) * w * 0.035;
      const mx = cx + m.nx * w + driftX;
      const my = h * m.ny;
      const rx = m.rx * Math.max(w, h * 0.8);
      const ry = m.ry * h;

      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(1, ry / Math.max(1, rx));
      const mist = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      mist.addColorStop(0, `rgba(148, 186, 224, ${(0.12 * mistVisibility).toFixed(3)})`);
      mist.addColorStop(0.55, `rgba(82, 114, 152, ${(0.055 * mistVisibility).toFixed(3)})`);
      mist.addColorStop(1, 'rgba(82, 114, 152, 0)');
      ctx.fillStyle = mist;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Rising golden amber embers (static subtle motes when reducedMotion)
  const emberAlphaScale = 0.25 + 0.75 * (1 - frame.castleOpacity * 0.65);
  for (let i = 0; i < EMBERS.length; i += 1) {
    const e = EMBERS[i];
    const life = reducedMotion ? e.offset : (e.offset + elapsedSec * e.speed) % 1;
    const swayX = reducedMotion
      ? 0
      : Math.sin(life * Math.PI * 2 + i * 1.3) * e.drift;
    const ex = cx + e.nx * baseSpan * 1.1 + swayX;
    const ey = h * 0.9 - life * (h * 0.78);
    const alpha =
      Math.sin(life * Math.PI) *
      (reducedMotion ? 0.38 : 0.82) *
      emberAlphaScale;
    if (alpha <= 0.03) continue;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth atmospheric radial vignette deepening for crisp title legibility
  const vigAlpha = 0.22 + frame.vignetteStrength * 0.52;
  const vignette = ctx.createRadialGradient(
    cx,
    h * 0.48,
    baseSpan * 0.16,
    cx,
    h * 0.5,
    Math.max(w, h) * 0.76,
  );
  vignette.addColorStop(
    0,
    `rgba(12, 16, 26, ${(0.04 + frame.titleReveal * 0.26).toFixed(3)})`,
  );
  vignette.addColorStop(
    0.65,
    `rgba(10, 14, 24, ${(vigAlpha * 0.6).toFixed(3)})`,
  );
  vignette.addColorStop(1, `rgba(7, 9, 16, ${vigAlpha.toFixed(3)})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Passing foreground Gothic stone arch-rib silhouette adding 2.5D forward-descent parallax.
 */
function ArchParallaxSilhouette() {
  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      <path
        d="M0,0 L1000,0 L1000,1000 L820,1000 L820,460 Q790,150 500,85 Q210,150 180,460 L180,1000 L0,1000 Z"
        fill="#0D111C"
        stroke="#070A11"
        strokeWidth="8"
      />
      <path
        d="M180,1000 L180,460 Q210,150 500,85 Q790,150 820,460 L820,1000"
        fill="none"
        stroke="rgba(245,158,11,0.16)"
        strokeWidth="6"
      />
    </svg>
  );
}

/**
 * Riveted wrought-iron medieval portcullis grate rendered in front of the double oak doors.
 */
function PortcullisGrate() {
  const verticalBars = [14, 32, 50, 68, 86];
  const horizontalBars = [18, 42, 66, 88];
  return (
    <svg
      viewBox="0 0 100 160"
      preserveAspectRatio="none"
      className="h-full w-full"
      aria-hidden="true"
    >
      {verticalBars.map((x) => (
        <g key={`v-${x}`}>
          <rect x={x - 2.6} y={0} width={5.2} height={154} fill="#1E2436" />
          <rect x={x - 1.2} y={0} width={1.8} height={152} fill="#475569" />
          {/* Forged iron spike tips along bottom */}
          <polygon
            points={`${x - 2.6},152 ${x + 2.6},152 ${x},160`}
            fill="#1E2436"
          />
        </g>
      ))}
      {horizontalBars.map((y) => (
        <g key={`h-${y}`}>
          <rect x={0} y={y - 2.4} width={100} height={4.8} fill="#1E2436" />
          <rect x={0} y={y - 1.2} width={100} height={1.4} fill="#475569" />
          {verticalBars.map((x) => (
            <circle key={`r-${x}-${y}`} cx={x} cy={y} r={1.6} fill="#94A3B8" />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function CastleIntroOverlay({ onComplete }: CastleIntroOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stairsLayerRef = useRef<HTMLDivElement | null>(null);
  const archParallaxARef = useRef<HTMLDivElement | null>(null);
  const archParallaxBRef = useRef<HTMLDivElement | null>(null);
  const castleLayerRef = useRef<HTMLDivElement | null>(null);
  const leftDoorRef = useRef<HTMLDivElement | null>(null);
  const rightDoorRef = useRef<HTMLDivElement | null>(null);
  const doorGlowRef = useRef<HTMLDivElement | null>(null);
  const portcullisRef = useRef<HTMLDivElement | null>(null);
  const spillRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLDivElement | null>(null);
  const hintRef = useRef<HTMLParagraphElement | null>(null);

  const dismissedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [reducedMotion, setReducedMotion] = useState<boolean>(readPrefersReducedMotion);
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  const [assetsReady, setAssetsReady] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  // Sync live OS reduced-motion preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
    };
    setReducedMotion(mql.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleChange);
      return () => mql.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  // Preload & decode all 3 illustrated WebP layers before starting timeline (with failsafe)
  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      setAssetsReady(true);
    };
    const failsafe = window.setTimeout(finish, DECODE_FAILSAFE_MS);
    Promise.all([
      decodeImage(EXTERIOR_SRC),
      decodeImage(DOOR_SRC),
      decodeImage(STAIRS_SRC),
    ]).then(() => {
      window.clearTimeout(failsafe);
      finish();
    });
    return () => {
      settled = true;
      window.clearTimeout(failsafe);
    };
  }, []);

  // Move focus to the overlay dialog on mount so keyboard users can immediately dismiss
  useEffect(() => {
    overlayRef.current?.focus({ preventScroll: true });
  }, []);

  const handleDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setIsExiting(true);

    const exitDelay = reducedMotionRef.current
      ? INTRO_REDUCED_EXIT_MS
      : INTRO_EXIT_MS;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onCompleteRef.current();
    }, exitDelay);
  }, []);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  // Keyboard shortcuts: Escape, Enter, Space dismiss immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        if (e.key === ' ') {
          e.preventDefault();
        }
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDismiss]);

  // Main 60fps DOM-ref + lightweight atmosphere canvas loop (zero React re-renders per frame)
  useEffect(() => {
    if (!assetsReady) return;
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;

    let width = 1;
    let height = 1;
    let rafId: number | null = null;
    const startMs = performance.now();

    const resize = () => {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width || window.innerWidth);
      height = Math.max(1, rect.height || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const applyArchParallax = (
      el: HTMLDivElement | null,
      progress: number,
      windowStart: number,
      windowEnd: number,
      reduced: boolean,
    ) => {
      if (!el) return;
      if (reduced || progress <= windowStart || progress >= windowEnd) {
        el.style.opacity = '0';
        return;
      }
      const u = (progress - windowStart) / (windowEnd - windowStart);
      const scale = 0.72 + u * 1.15;
      const alpha = Math.sin(u * Math.PI) * 0.42;
      el.style.opacity = alpha.toFixed(3);
      el.style.transform = `scale(${scale.toFixed(3)})`;
    };

    const applyFrame = (frame: IntroFrameState, reduced: boolean) => {
      // 1. Illustrated Catacombs Stairs 2.5D zoom + pitch + step bob
      const stairsEl = stairsLayerRef.current;
      if (stairsEl) {
        const yPct = frame.stairShiftY.toFixed(3);
        const bobPx = frame.stepBob.toFixed(2);
        const zoom = frame.stairZoom.toFixed(4);
        stairsEl.style.transform = `translate3d(0, calc(${yPct}% + ${bobPx}px), 0) scale(${zoom})`;
      }

      // Subtle passing foreground stone arch silhouettes during staircase descent
      applyArchParallax(archParallaxARef.current, frame.stairProgress, 0.04, 0.62, reduced);
      applyArchParallax(archParallaxBRef.current, frame.stairProgress, 0.34, 0.9, reduced);

      // 2. Illustrated Castle Exterior zoom + opacity fade
      const castleEl = castleLayerRef.current;
      if (castleEl) {
        const visible = frame.castleOpacity > 0.005;
        castleEl.style.opacity = visible ? frame.castleOpacity.toFixed(3) : '0';
        castleEl.style.visibility = visible ? 'visible' : 'hidden';
        castleEl.style.transform = `scale(${frame.castleZoom.toFixed(4)})`;
      }

      // 3D Swinging Double Oak Doors (hinged at outer edges)
      const doorDeg = frame.doorOpen * 82;
      if (leftDoorRef.current) {
        leftDoorRef.current.style.transform = `rotateY(${doorDeg.toFixed(2)}deg)`;
      }
      if (rightDoorRef.current) {
        rightDoorRef.current.style.transform = `rotateY(${(-doorDeg).toFixed(2)}deg)`;
      }

      // Warm golden seam sheen peeking out as doors part
      if (doorGlowRef.current) {
        const seamGlow =
          frame.doorOpen > 0.02 && frame.doorOpen < 0.98
            ? Math.sin(frame.doorOpen * Math.PI) * 0.72
            : 0;
        doorGlowRef.current.style.opacity = seamGlow.toFixed(3);
      }

      // Lifting Iron Portcullis in front of the oak doors
      if (portcullisRef.current) {
        const liftPct = (-frame.portcullisLift * 92).toFixed(2);
        portcullisRef.current.style.transform = `translate3d(0, ${liftPct}%, 0)`;
      }

      // Warm golden spill across the cobblestone bridge as the doors open
      if (spillRef.current) {
        spillRef.current.style.opacity = (frame.interiorGlow * 0.65).toFixed(3);
      }

      // 3. Title Emblem & Prompt transforms
      const titleEl = titleRef.current;
      if (titleEl) {
        if (reduced) {
          titleEl.style.opacity = '1';
          titleEl.style.transform = 'none';
        } else {
          const tOpacity = frame.titleReveal;
          const tScale = 0.88 + 0.12 * frame.titleReveal;
          const tY = (1 - frame.titleReveal) * 18;
          titleEl.style.opacity = tOpacity.toFixed(3);
          titleEl.style.transform = `translate3d(0, ${tY.toFixed(2)}px, 0) scale(${tScale.toFixed(3)})`;
        }
      }

      const hintEl = hintRef.current;
      if (hintEl) {
        if (reduced) {
          hintEl.style.opacity = '0.9';
          hintEl.style.transform = 'none';
        } else {
          hintEl.style.opacity = (frame.hintReveal * 0.9).toFixed(3);
          hintEl.style.transform = `translate3d(0, ${((1 - frame.hintReveal) * 10).toFixed(2)}px, 0)`;
        }
      }
    };

    const renderFrame = (elapsedSec: number) => {
      const reduced = reducedMotionRef.current;
      const frame = computeIntroFrame(elapsedSec, reduced);
      applyFrame(frame, reduced);

      if (ctx) {
        drawAtmosphereCanvas(ctx, width, height, frame, elapsedSec, reduced);
      }

      if (frame.shouldAutoExit && !dismissedRef.current) {
        handleDismiss();
      }
    };

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function' && canvas) {
      ro = new ResizeObserver(() => {
        resize();
        renderFrame((performance.now() - startMs) / 1000);
      });
      ro.observe(canvas);
    }
    const handleWindowResize = () => {
      resize();
      renderFrame((performance.now() - startMs) / 1000);
    };
    window.addEventListener('resize', handleWindowResize);

    const tick = (nowMs: number) => {
      const elapsedSec = Math.max(0, (nowMs - startMs) / 1000);
      renderFrame(elapsedSec);
      if (!dismissedRef.current) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    renderFrame(0);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (ro) {
        ro.disconnect();
      }
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [assetsReady, handleDismiss]);

  const handleSkipClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    SoundFX.playClick();
    handleDismiss();
  };

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="castle-intro-title"
      tabIndex={-1}
      data-closing={isExiting ? '' : undefined}
      onClick={handleDismiss}
      className="castle-intro-overlay fixed inset-0 z-[60] flex cursor-pointer items-center justify-center overflow-hidden bg-[#0E121D] select-none outline-none"
    >
      {/* Shared 1:1 square stage guaranteeing exact UV alignment on portrait & desktop */}
      <div
        className="castle-intro-stage pointer-events-none transition-opacity duration-200"
        style={{ opacity: assetsReady ? 1 : 0 }}
        aria-hidden="true"
      >
        {/* Layer 1: Illustrated Torchlit Catacombs Descending Staircase */}
        <div
          ref={stairsLayerRef}
          className="absolute inset-0 z-0"
          style={{
            transformOrigin: STAIRS_VP_ORIGIN,
            willChange: 'transform',
          }}
        >
          <img
            src={STAIRS_SRC}
            alt=""
            decoding="sync"
            draggable={false}
            className="block h-full w-full object-cover"
          />

          {/* Live flickering warm firelight halos pinned to painted wall torches */}
          {CATACOMB_TORCHES.map((t, idx) => (
            <span
              key={`st-${idx}`}
              className={`pointer-events-none absolute rounded-full mix-blend-screen ${
                t.alt ? 'anim-torch-flicker-alt' : 'anim-torch-flicker'
              }`}
              style={{
                left: `${t.u}%`,
                top: `${t.v}%`,
                width: `${t.sizePct}%`,
                height: `${t.sizePct}%`,
                transform: 'translate(-50%, -50%)',
                background:
                  'radial-gradient(circle, rgba(254, 240, 138, 0.42) 0%, rgba(245, 158, 11, 0.24) 38%, rgba(234, 88, 12, 0) 72%)',
              }}
            />
          ))}
        </div>

        {/* Passing foreground stone arch silhouettes for 2.5D staircase parallax */}
        <div
          ref={archParallaxARef}
          className="pointer-events-none absolute inset-0 z-[5]"
          style={{ opacity: 0, transformOrigin: STAIRS_VP_ORIGIN, willChange: 'transform, opacity' }}
        >
          <ArchParallaxSilhouette />
        </div>
        <div
          ref={archParallaxBRef}
          className="pointer-events-none absolute inset-0 z-[5]"
          style={{ opacity: 0, transformOrigin: STAIRS_VP_ORIGIN, willChange: 'transform, opacity' }}
        >
          <ArchParallaxSilhouette />
        </div>

        {/* Layer 2: Alpha-Cutout Painted Castle Fortress + 3D Doors + Lifting Portcullis */}
        <div
          ref={castleLayerRef}
          className="absolute inset-0 z-10"
          style={{
            transformOrigin: DOOR_CENTER_ORIGIN,
            willChange: 'transform, opacity',
          }}
        >
          {/* Doorway Cutout Chamber behind the painted stone arch mask */}
          <div
            className="absolute z-10 flex overflow-hidden"
            style={{
              left: `${DOOR_BLEED_UV.leftPct}%`,
              top: `${DOOR_BLEED_UV.topPct}%`,
              width: `${DOOR_BLEED_UV.widthPct}%`,
              height: `${DOOR_BLEED_UV.heightPct}%`,
              perspective: '720px',
              perspectiveOrigin: '50% 52%',
            }}
          >
            {/* Left swinging oak door leaf */}
            <div
              ref={leftDoorRef}
              className="relative h-full w-1/2 shrink-0"
              style={{
                backgroundImage: `url(${DOOR_SRC})`,
                backgroundSize: '200% 100%',
                backgroundPosition: '0% 50%',
                backgroundRepeat: 'no-repeat',
                transformOrigin: 'left center',
                backfaceVisibility: 'visible',
                willChange: 'transform',
                boxShadow: 'inset -6px 0 12px rgba(10, 12, 18, 0.55)',
              }}
            />

            {/* Right swinging oak door leaf */}
            <div
              ref={rightDoorRef}
              className="relative h-full w-1/2 shrink-0"
              style={{
                backgroundImage: `url(${DOOR_SRC})`,
                backgroundSize: '200% 100%',
                backgroundPosition: '100% 50%',
                backgroundRepeat: 'no-repeat',
                transformOrigin: 'right center',
                backfaceVisibility: 'visible',
                willChange: 'transform',
                boxShadow: 'inset 6px 0 12px rgba(10, 12, 18, 0.55)',
              }}
            />

            {/* Warm amber rim glow peeking down the center seam as doors part */}
            <div
              ref={doorGlowRef}
              className="pointer-events-none absolute inset-y-0 left-1/2 w-[36%] -translate-x-1/2 mix-blend-screen"
              style={{
                opacity: 0,
                background:
                  'radial-gradient(ellipse at center, rgba(254, 240, 138, 0.72) 0%, rgba(245, 158, 11, 0.25) 55%, rgba(245, 158, 11, 0) 80%)',
              }}
            />

            {/* Lifting iron portcullis grate in front of the double oak doors */}
            <div
              ref={portcullisRef}
              className="pointer-events-none absolute inset-0 z-10"
              style={{ willChange: 'transform' }}
            >
              <PortcullisGrate />
            </div>
          </div>

          {/* Opaque painted castle facade with transparent Gothic archway cutout */}
          <img
            src={EXTERIOR_SRC}
            alt=""
            decoding="sync"
            draggable={false}
            className="relative z-20 block h-full w-full object-cover"
          />

          {/* Warm golden firelight spill washing across the cobblestone bridge */}
          <div
            ref={spillRef}
            className="pointer-events-none absolute z-30 mix-blend-screen"
            style={{
              left: '36%',
              top: '76.8%',
              width: '28%',
              height: '18%',
              opacity: 0,
              clipPath: 'polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)',
              background:
                'linear-gradient(to bottom, rgba(254, 240, 138, 0.55) 0%, rgba(245, 158, 11, 0.25) 52%, rgba(245, 158, 11, 0) 100%)',
            }}
          />

          {/* Live flickering warm halos on both exterior gatehouse wall torches */}
          {EXTERIOR_TORCHES.map((t, idx) => (
            <span
              key={`ex-${idx}`}
              className={`pointer-events-none absolute z-30 rounded-full mix-blend-screen ${
                t.alt ? 'anim-torch-flicker-alt' : 'anim-torch-flicker'
              }`}
              style={{
                left: `${t.u}%`,
                top: `${t.v}%`,
                width: `${t.sizePct}%`,
                height: `${t.sizePct}%`,
                transform: 'translate(-50%, -50%)',
                background:
                  'radial-gradient(circle, rgba(254, 240, 138, 0.48) 0%, rgba(245, 158, 11, 0.26) 40%, rgba(234, 88, 12, 0) 74%)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Layer 3: Lightweight atmospheric embers, cool subterranean mist & vignette */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[15] block h-full w-full"
      />

      {/* Top-right Skip button */}
      <button
        type="button"
        onClick={handleSkipClick}
        aria-label="Skip intro animation"
        className="fixed right-3 z-30 inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#1E2436] bg-[#FFFDF8]/92 px-3.5 text-xs font-extrabold tracking-wide text-[#1E2436] shadow-[0_3px_0_#1E2436] transition-transform hover:bg-[#FFFDF8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] active:translate-y-[2px]"
        style={{ top: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
      >
        <FastForward className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Skip</span>
      </button>

      {/* Layer 4: Centered Cel-Shaded Title Emblem (driven smoothly via refs) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center px-4">
        <div
          ref={titleRef}
          className="flex flex-col items-center text-center"
          style={{
            opacity: reducedMotion ? 1 : 0,
            willChange: 'opacity, transform',
          }}
        >
          {/* Decorative cel-shaded shield & sword crest */}
          <svg
            viewBox="0 0 64 64"
            className="mb-3 h-16 w-16 drop-shadow-[0_4px_0_rgba(14,18,29,0.9)] sm:h-20 sm:w-20"
            aria-hidden="true"
          >
            <path
              d="M15 51L48 18L52 22L19 55Z"
              fill="#93C5FD"
              stroke="#1E2436"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M44 12L54 22M49 17L55 11"
              stroke="#F59E0B"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M44 12L54 22"
              stroke="#1E2436"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path
              d="M32 7L51 15.5V30.5C51 43.2 42.8 52.6 32 56.5C21.2 52.6 13 43.2 13 30.5V15.5L32 7Z"
              fill="#F59E0B"
              stroke="#1E2436"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path
              d="M32 13.5L45 19.5V29.8C45 38.8 39.4 45.8 32 48.8C24.6 45.8 19 38.8 19 29.8V19.5L32 13.5Z"
              fill="#FFFDF8"
              stroke="#1E2436"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M32 20L40 31L32 42L24 31L32 20Z"
              fill="#2563EB"
              stroke="#1E2436"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M32 23.2L36.2 29.5L32 28.2L27.8 29.5L32 23.2Z" fill="#93C5FD" />
          </svg>

          <h1
            id="castle-intro-title"
            className="font-display text-3xl font-extrabold tracking-[0.08em] text-[#FFFDF8] uppercase drop-shadow-[0_4px_0_#1E2436] sm:text-5xl"
            style={{
              WebkitTextStroke: '1px rgba(30, 36, 54, 0.85)',
            }}
          >
            Castle Explorer
          </h1>

          {/* Gold rule divider with central diamond */}
          <div className="mt-2.5 flex items-center justify-center gap-2.5">
            <span className="h-[2.5px] w-12 rounded-full bg-[#F59E0B] shadow-[0_2px_0_#1E2436] sm:w-20" />
            <span className="h-2.5 w-2.5 rotate-45 border-[1.5px] border-[#1E2436] bg-[#FDE68A]" />
            <span className="h-[2.5px] w-12 rounded-full bg-[#F59E0B] shadow-[0_2px_0_#1E2436] sm:w-20" />
          </div>

          <p className="mt-2 text-xs font-extrabold tracking-[0.22em] text-[#FDE68A] uppercase drop-shadow-[0_2px_0_#1E2436] sm:text-sm">
            Into the Catacombs
          </p>
        </div>
      </div>

      {/* Bottom tap prompt */}
      <p
        ref={hintRef}
        className="pointer-events-none fixed inset-x-4 bottom-8 z-20 text-center text-[11px] font-bold tracking-[0.18em] text-[#FFFDF8]/90 uppercase drop-shadow-[0_2px_0_#1E2436] pb-safe"
        style={{
          opacity: reducedMotion ? 0.9 : 0,
          willChange: 'opacity, transform',
        }}
      >
        Tap anywhere to enter
      </p>
    </div>
  );
}
