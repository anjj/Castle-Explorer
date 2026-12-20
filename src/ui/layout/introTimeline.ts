/**
 * Pure deterministic animation timeline for the Castle Explorer loading intro.
 *
 * Sequence (~4.65s total):
 * 1. `exterior`   (0.00s → 0.45s): Twilight castle gatehouse establishing shot.
 * 2. `opening`    (0.45s → 1.25s): Iron portcullis lifts; double oak doors swing inward.
 * 3. `entering`   (1.25s → 1.85s): Camera pushes through the open archway into the stairwell.
 * 4. `descending` (1.85s → 3.45s): Torchlit Gothic catacombs staircase descent with gentle bob.
 * 5. `title`      (3.45s → 4.65s): Title reveal on the catacombs landing before fading out.
 *
 * Zero React, DOM, or store imports so the timeline stays cleanly unit-testable.
 */

export const INTRO_TOTAL_SEC = 4.65;
export const INTRO_REDUCED_HOLD_SEC = 1.6;
export const INTRO_EXIT_MS = 450;
export const INTRO_REDUCED_EXIT_MS = 180;

export const INTRO_DOOR_START_SEC = 0.45;
export const INTRO_DOOR_END_SEC = 1.25;

export const INTRO_PORTCULLIS_START_SEC = 0.4;
export const INTRO_PORTCULLIS_END_SEC = 0.9;

export const INTRO_ZOOM_SLOW_END_SEC = 0.7;
export const INTRO_ZOOM_END_SEC = 1.85;
export const INTRO_CASTLE_FADE_START_SEC = 1.58;
export const INTRO_CASTLE_FADE_END_SEC = 1.9;

export const INTRO_STAIR_START_SEC = 1.55;
export const INTRO_STAIR_END_SEC = 3.45;
export const INTRO_DESCENT_CYCLES = 4.2;

export const INTRO_TITLE_START_SEC = 3.15;
export const INTRO_TITLE_END_SEC = 3.85;

export const INTRO_HINT_START_SEC = 3.6;
export const INTRO_HINT_END_SEC = 4.1;

export type IntroPhase =
  | 'exterior'
  | 'opening'
  | 'entering'
  | 'descending'
  | 'title';

export interface IntroFrameState {
  phase: IntroPhase;
  /** 0 = closed, 1 = swung fully inward */
  doorOpen: number;
  /** 0 = lowered across arch, 1 = fully lifted */
  portcullisLift: number;
  /** Camera zoom factor centered on the gatehouse archway */
  castleZoom: number;
  /** Exterior castle layer opacity (fades to 0 once inside the doorway) */
  castleOpacity: number;
  /** Warm amber spill intensity behind the opening doors */
  interiorGlow: number;
  /** 0..1 normalized progress down the catacombs staircase */
  stairProgress: number;
  /** 2.5D zoom factor into the illustrated catacombs staircase */
  stairZoom: number;
  /** Subtle vertical descent camera pitch offset (%) */
  stairShiftY: number;
  /** 0..4.2 arch/step cycles driven by stairProgress */
  descentUnits: number;
  /** Gentle rhythmic vertical descent bob in CSS px (fades to 0 at start & landing) */
  stepBob: number;
  /** 0..1 title emblem & heading reveal opacity/motion driver */
  titleReveal: number;
  /** 0..1 "Tap anywhere to enter" prompt reveal */
  hintReveal: number;
  /** 0..1 vignette depth for high contrast behind the title */
  vignetteStrength: number;
  /** True when the intro has completed its hold window and should begin exit fade */
  shouldAutoExit: boolean;
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function segmentProgress(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return clamp01((t - start) / (end - start));
}

function easeOutCubic(u: number): number {
  const inv = 1 - u;
  return 1 - inv * inv * inv;
}

function easeInOutCubic(u: number): number {
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function easeInExpo(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return Math.pow(2, 10 * u - 10);
}

function resolvePhase(t: number): IntroPhase {
  if (t < INTRO_DOOR_START_SEC) return 'exterior';
  if (t < INTRO_DOOR_END_SEC) return 'opening';
  if (t < INTRO_ZOOM_END_SEC) return 'entering';
  if (t < INTRO_STAIR_END_SEC) return 'descending';
  return 'title';
}

export function computeIntroFrame(
  elapsedSec: number,
  reducedMotion: boolean,
): IntroFrameState {
  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;

  if (reducedMotion) {
    return {
      phase: 'title',
      doorOpen: 1,
      portcullisLift: 1,
      castleZoom: 5.8,
      castleOpacity: 0,
      interiorGlow: 1,
      stairProgress: 1,
      stairZoom: 1.36,
      stairShiftY: -3.5,
      descentUnits: INTRO_DESCENT_CYCLES,
      stepBob: 0,
      titleReveal: 1,
      hintReveal: 1,
      vignetteStrength: 1,
      shouldAutoExit: t >= INTRO_REDUCED_HOLD_SEC,
    };
  }

  const doorOpen = easeInOutCubic(
    segmentProgress(t, INTRO_DOOR_START_SEC, INTRO_DOOR_END_SEC),
  );
  const portcullisLift = easeOutCubic(
    segmentProgress(t, INTRO_PORTCULLIS_START_SEC, INTRO_PORTCULLIS_END_SEC),
  );

  let castleZoom: number;
  if (t <= INTRO_ZOOM_SLOW_END_SEC) {
    const u = segmentProgress(t, 0, INTRO_ZOOM_SLOW_END_SEC);
    castleZoom = 1.0 + 0.06 * easeOutCubic(u);
  } else {
    const u = segmentProgress(t, INTRO_ZOOM_SLOW_END_SEC, INTRO_ZOOM_END_SEC);
    castleZoom = 1.06 + (5.8 - 1.06) * easeInExpo(u);
  }

  const castleFade = easeOutCubic(
    segmentProgress(t, INTRO_CASTLE_FADE_START_SEC, INTRO_CASTLE_FADE_END_SEC),
  );
  const castleOpacity = 1 - castleFade;

  const interiorGlow = clamp01(doorOpen * 1.15);

  const stairProgress = easeInOutCubic(
    segmentProgress(t, INTRO_STAIR_START_SEC, INTRO_STAIR_END_SEC),
  );
  const stairZoom = 1.0 + stairProgress * 0.48;
  const stairShiftY = -stairProgress * 4.5;
  const descentUnits = stairProgress * INTRO_DESCENT_CYCLES;

  // Smoothly fade step bob in after entering and out to 0 before the landing.
  const envelope =
    stairProgress > 0 && stairProgress < 1
      ? Math.sin(stairProgress * Math.PI)
      : 0;
  const stepBob = Math.sin(descentUnits * Math.PI * 2) * 3.5 * envelope;

  const titleReveal = easeOutCubic(
    segmentProgress(t, INTRO_TITLE_START_SEC, INTRO_TITLE_END_SEC),
  );
  const hintReveal = easeOutCubic(
    segmentProgress(t, INTRO_HINT_START_SEC, INTRO_HINT_END_SEC),
  );

  const vignetteStrength = clamp01(0.32 + stairProgress * 0.28 + titleReveal * 0.4);

  return {
    phase: resolvePhase(t),
    doorOpen,
    portcullisLift,
    castleZoom,
    castleOpacity,
    interiorGlow,
    stairProgress,
    stairZoom,
    stairShiftY,
    descentUnits,
    stepBob,
    titleReveal,
    hintReveal,
    vignetteStrength,
    shouldAutoExit: t >= INTRO_TOTAL_SEC,
  };
}
