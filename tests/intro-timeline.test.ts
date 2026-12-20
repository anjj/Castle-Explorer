import { describe, expect, it } from 'vitest';
import {
  INTRO_CASTLE_FADE_END_SEC,
  INTRO_DESCENT_CYCLES,
  INTRO_DOOR_END_SEC,
  INTRO_DOOR_START_SEC,
  INTRO_HINT_END_SEC,
  INTRO_HINT_START_SEC,
  INTRO_PORTCULLIS_END_SEC,
  INTRO_PORTCULLIS_START_SEC,
  INTRO_REDUCED_HOLD_SEC,
  INTRO_STAIR_END_SEC,
  INTRO_STAIR_START_SEC,
  INTRO_TITLE_END_SEC,
  INTRO_TITLE_START_SEC,
  INTRO_TOTAL_SEC,
  INTRO_ZOOM_END_SEC,
  computeIntroFrame,
} from '../src/ui/layout/introTimeline';

describe('Castle Intro Timeline (computeIntroFrame)', () => {
  it('starts in the exterior phase with closed doors, lowered portcullis, and hidden title', () => {
    const start = computeIntroFrame(0, false);

    expect(start.phase).toBe('exterior');
    expect(start.doorOpen).toBe(0);
    expect(start.portcullisLift).toBe(0);
    expect(start.castleZoom).toBeCloseTo(1.0, 5);
    expect(start.castleOpacity).toBe(1);
    expect(start.interiorGlow).toBe(0);
    expect(start.stairProgress).toBe(0);
    expect(start.stairZoom).toBeCloseTo(1.0, 5);
    expect(start.stairShiftY).toBeCloseTo(0, 5);
    expect(start.descentUnits).toBe(0);
    expect(start.stepBob).toBe(0);
    expect(start.titleReveal).toBe(0);
    expect(start.hintReveal).toBe(0);
    expect(start.shouldAutoExit).toBe(false);
  });

  it('transitions smoothly across all 5 phases', () => {
    expect(computeIntroFrame(0.1, false).phase).toBe('exterior');
    expect(computeIntroFrame(0.8, false).phase).toBe('opening');
    expect(computeIntroFrame(1.5, false).phase).toBe('entering');
    expect(computeIntroFrame(2.5, false).phase).toBe('descending');
    expect(computeIntroFrame(3.6, false).phase).toBe('title');
    expect(computeIntroFrame(INTRO_TOTAL_SEC, false).phase).toBe('title');
  });

  it('opens the double doors and lifts the portcullis monotonically', () => {
    let prevDoor = -1;
    let prevPortcullis = -1;
    for (let i = 0; i <= 40; i += 1) {
      const t = (i / 40) * 1.4;
      const frame = computeIntroFrame(t, false);
      expect(frame.doorOpen).toBeGreaterThanOrEqual(prevDoor);
      expect(frame.portcullisLift).toBeGreaterThanOrEqual(prevPortcullis);
      prevDoor = frame.doorOpen;
      prevPortcullis = frame.portcullisLift;
    }

    expect(computeIntroFrame(INTRO_PORTCULLIS_START_SEC, false).portcullisLift).toBe(0);
    expect(computeIntroFrame(INTRO_PORTCULLIS_END_SEC, false).portcullisLift).toBe(1);
    expect(computeIntroFrame(INTRO_DOOR_START_SEC, false).doorOpen).toBe(0);
    expect(computeIntroFrame(INTRO_DOOR_END_SEC, false).doorOpen).toBe(1);
    expect(computeIntroFrame(1.3, false).doorOpen).toBe(1);
  });

  it('zooms continuously through the archway and fades out the castle exterior', () => {
    let prevZoom = 0;
    for (let i = 0; i <= 40; i += 1) {
      const t = (i / 40) * INTRO_ZOOM_END_SEC;
      const frame = computeIntroFrame(t, false);
      expect(frame.castleZoom).toBeGreaterThanOrEqual(prevZoom);
      prevZoom = frame.castleZoom;
    }

    expect(computeIntroFrame(0.7, false).castleZoom).toBeCloseTo(1.06, 4);
    expect(computeIntroFrame(INTRO_ZOOM_END_SEC, false).castleZoom).toBeCloseTo(5.8, 4);
    expect(computeIntroFrame(1.5, false).castleOpacity).toBe(1);
    expect(computeIntroFrame(INTRO_CASTLE_FADE_END_SEC, false).castleOpacity).toBe(0);
    expect(computeIntroFrame(1.95, false).castleOpacity).toBe(0);
  });

  it('descends the catacombs staircase monotonically and lands with zero step bob', () => {
    let prevStair = -1;
    let prevStairZoom = 0;
    let prevStairShiftY = 1;
    let maxAbsBob = 0;
    for (let i = 0; i <= 50; i += 1) {
      const t = INTRO_STAIR_START_SEC + (i / 50) * (INTRO_STAIR_END_SEC - INTRO_STAIR_START_SEC);
      const frame = computeIntroFrame(t, false);
      expect(frame.stairProgress).toBeGreaterThanOrEqual(prevStair);
      expect(frame.stairZoom).toBeGreaterThanOrEqual(prevStairZoom);
      expect(frame.stairShiftY).toBeLessThanOrEqual(prevStairShiftY);
      prevStair = frame.stairProgress;
      prevStairZoom = frame.stairZoom;
      prevStairShiftY = frame.stairShiftY;
      maxAbsBob = Math.max(maxAbsBob, Math.abs(frame.stepBob));
    }

    expect(maxAbsBob).toBeGreaterThan(0.5);
    expect(computeIntroFrame(INTRO_STAIR_START_SEC, false).stairProgress).toBe(0);
    expect(computeIntroFrame(INTRO_STAIR_START_SEC, false).stairZoom).toBeCloseTo(1.0, 5);
    expect(computeIntroFrame(INTRO_STAIR_START_SEC, false).stairShiftY).toBeCloseTo(0, 5);
    expect(computeIntroFrame(INTRO_STAIR_END_SEC, false).stairProgress).toBe(1);
    expect(computeIntroFrame(INTRO_STAIR_END_SEC, false).stairZoom).toBeCloseTo(1.48, 5);
    expect(computeIntroFrame(INTRO_STAIR_END_SEC, false).stairShiftY).toBeCloseTo(-4.5, 5);
    expect(computeIntroFrame(INTRO_STAIR_END_SEC, false).descentUnits).toBeCloseTo(
      INTRO_DESCENT_CYCLES,
      5,
    );
    expect(Math.abs(computeIntroFrame(3.5, false).stepBob)).toBeCloseTo(0, 5);
  });

  it('reveals the title and hint cleanly before signaling auto-exit', () => {
    expect(computeIntroFrame(INTRO_TITLE_START_SEC, false).titleReveal).toBe(0);
    expect(computeIntroFrame(3.5, false).titleReveal).toBeGreaterThan(0);
    expect(computeIntroFrame(3.5, false).titleReveal).toBeLessThan(1);
    expect(computeIntroFrame(INTRO_TITLE_END_SEC, false).titleReveal).toBe(1);

    expect(computeIntroFrame(INTRO_HINT_START_SEC, false).hintReveal).toBe(0);
    expect(computeIntroFrame(INTRO_HINT_END_SEC, false).hintReveal).toBe(1);

    expect(computeIntroFrame(INTRO_TOTAL_SEC - 0.01, false).shouldAutoExit).toBe(false);
    expect(computeIntroFrame(INTRO_TOTAL_SEC, false).shouldAutoExit).toBe(true);
  });

  it('immediately shows settled catacombs landing and title under reduced motion', () => {
    const start = computeIntroFrame(0, true);
    expect(start.phase).toBe('title');
    expect(start.doorOpen).toBe(1);
    expect(start.portcullisLift).toBe(1);
    expect(start.castleZoom).toBeCloseTo(5.8, 5);
    expect(start.castleOpacity).toBe(0);
    expect(start.interiorGlow).toBe(1);
    expect(start.stairProgress).toBe(1);
    expect(start.stairZoom).toBeCloseTo(1.36, 5);
    expect(start.stairShiftY).toBeCloseTo(-3.5, 5);
    expect(start.descentUnits).toBeCloseTo(INTRO_DESCENT_CYCLES, 5);
    expect(start.stepBob).toBe(0);
    expect(start.titleReveal).toBe(1);
    expect(start.hintReveal).toBe(1);
    expect(start.vignetteStrength).toBe(1);
    expect(start.shouldAutoExit).toBe(false);

    expect(computeIntroFrame(INTRO_REDUCED_HOLD_SEC - 0.01, true).shouldAutoExit).toBe(false);
    expect(computeIntroFrame(INTRO_REDUCED_HOLD_SEC, true).shouldAutoExit).toBe(true);
  });

  it('safely clamps negative, NaN, Infinity, and large timestamps', () => {
    const neg = computeIntroFrame(-5, false);
    const nan = computeIntroFrame(Number.NaN, false);
    const inf = computeIntroFrame(Number.POSITIVE_INFINITY, false);
    const negInf = computeIntroFrame(Number.NEGATIVE_INFINITY, false);
    const huge = computeIntroFrame(999, false);

    expect(neg.phase).toBe('exterior');
    expect(neg.doorOpen).toBe(0);
    expect(nan.phase).toBe('exterior');
    expect(nan.doorOpen).toBe(0);
    expect(inf.phase).toBe('exterior');
    expect(inf.doorOpen).toBe(0);
    expect(negInf.phase).toBe('exterior');
    expect(negInf.doorOpen).toBe(0);

    expect(huge.phase).toBe('title');
    expect(huge.doorOpen).toBe(1);
    expect(huge.castleOpacity).toBe(0);
    expect(huge.stairProgress).toBe(1);
    expect(huge.stepBob).toBe(0);
    expect(huge.titleReveal).toBe(1);
    expect(huge.hintReveal).toBe(1);
    expect(huge.shouldAutoExit).toBe(true);
  });
});
