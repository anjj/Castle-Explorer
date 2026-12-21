import { useEffect } from 'react';

export interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface WakeLockApiLike {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>;
}

export interface WakeLockDocumentLike {
  visibilityState: string;
  addEventListener: (type: 'visibilitychange', listener: () => void) => void;
  removeEventListener: (type: 'visibilitychange', listener: () => void) => void;
}

export interface WakeLockController {
  start: () => void;
  stop: () => Promise<void>;
  isHeld: () => boolean;
}

/**
 * Framework-agnostic Screen Wake Lock controller that acquires `'screen'` lock,
 * releases when hidden/stopped, re-acquires when returning to foreground (`visibilitychange`),
 * and ignores OS/browser rejections cleanly.
 */
export function createScreenWakeLockController(
  wakeLockApi: WakeLockApiLike | undefined,
  doc: WakeLockDocumentLike | undefined,
): WakeLockController {
  let active = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;

  const releaseCurrent = async () => {
    const current = sentinel;
    sentinel = null;
    if (!current) return;
    try {
      if (!current.released) {
        await current.release();
      }
    } catch {
      // Ignore release errors when browser already dropped the sentinel
    }
  };

  const requestLock = async () => {
    if (!active || requesting || sentinel || !wakeLockApi || !doc) return;
    if (doc.visibilityState !== 'visible') return;
    requesting = true;
    try {
      const next = await wakeLockApi.request('screen');
      if (!active) {
        try {
          await next.release();
        } catch {
          // Ignore
        }
        return;
      }
      sentinel = next;
      next.addEventListener?.('release', () => {
        if (sentinel === next) {
          sentinel = null;
        }
      });
    } catch {
      // Gracefully ignore NotAllowedError / Low-Power-Mode rejections
    } finally {
      requesting = false;
    }
  };

  const handleVisibilityChange = () => {
    if (!doc) return;
    if (doc.visibilityState === 'visible') {
      void requestLock();
    } else {
      void releaseCurrent();
    }
  };

  return {
    start() {
      if (active || !wakeLockApi || !doc) return;
      active = true;
      doc.addEventListener('visibilitychange', handleVisibilityChange);
      void requestLock();
    },
    async stop() {
      if (!active) return;
      active = false;
      doc?.removeEventListener('visibilitychange', handleVisibilityChange);
      await releaseCurrent();
    },
    isHeld() {
      return sentinel !== null && !sentinel.released;
    },
  };
}

/**
 * Acquires the browser Screen Wake Lock while `enabled` is true so mobile screens
 * stay awake during active combat runs and Auto-Play floor chaining.
 */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    if (typeof navigator === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const nav = navigator as { wakeLock?: WakeLockApiLike };
    const wakeLockApi = nav.wakeLock;
    if (!wakeLockApi || typeof wakeLockApi.request !== 'function') {
      return;
    }

    const controller = createScreenWakeLockController(wakeLockApi, document);
    controller.start();

    return () => {
      void controller.stop();
    };
  }, [enabled]);
}
