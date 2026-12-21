import { describe, expect, it, vi } from 'vitest';
import {
  createScreenWakeLockController,
  type WakeLockApiLike,
  type WakeLockDocumentLike,
  type WakeLockSentinelLike,
} from '../src/ui/shared/useWakeLock';

function createMockEnv() {
  const listeners = new Set<() => void>();
  const doc: WakeLockDocumentLike = {
    visibilityState: 'visible',
    addEventListener(_type, fn) {
      listeners.add(fn);
    },
    removeEventListener(_type, fn) {
      listeners.delete(fn);
    },
  };

  const sentinels: Array<{
    sentinel: WakeLockSentinelLike;
    releaseSpy: ReturnType<typeof vi.fn>;
  }> = [];

  const requestSpy = vi.fn(async (): Promise<WakeLockSentinelLike> => {
    const releaseListeners = new Set<() => void>();
    const sentinel: WakeLockSentinelLike = {
      released: false,
      release: async () => {},
      addEventListener(type, fn) {
        if (type === 'release') releaseListeners.add(fn);
      },
    };
    const releaseSpy = vi.fn(async () => {
      sentinel.released = true;
      releaseListeners.forEach((fn) => fn());
    });
    sentinel.release = releaseSpy;
    sentinels.push({ sentinel, releaseSpy });
    return sentinel;
  });

  const api: WakeLockApiLike = { request: requestSpy };
  const setVisibility = (state: 'visible' | 'hidden') => {
    doc.visibilityState = state;
    listeners.forEach((fn) => fn());
  };

  return { doc, api, requestSpy, sentinels, setVisibility, listeners };
}

describe('Screen Wake Lock Controller', () => {
  it('acquires wake lock when started, releases on hidden, re-acquires on visible, and cleans up on stop', async () => {
    const { doc, api, requestSpy, sentinels, setVisibility, listeners } =
      createMockEnv();

    const controller = createScreenWakeLockController(api, doc);
    controller.start();
    await Promise.resolve();

    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(requestSpy).toHaveBeenCalledWith('screen');
    expect(controller.isHeld()).toBe(true);
    expect(listeners.size).toBe(1);

    // Switching apps / hiding tab releases the sentinel
    setVisibility('hidden');
    await Promise.resolve();
    expect(sentinels[0].releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isHeld()).toBe(false);

    // Returning to foreground automatically re-acquires the wake lock
    setVisibility('visible');
    await Promise.resolve();
    expect(requestSpy).toHaveBeenCalledTimes(2);
    expect(controller.isHeld()).toBe(true);

    // Stopping combat releases the sentinel and unsubscribes visibility listener
    await controller.stop();
    expect(sentinels[1].releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isHeld()).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it('gracefully handles rejected requests and unsupported environments without throwing', async () => {
    const { doc } = createMockEnv();
    const failingApi: WakeLockApiLike = {
      request: vi.fn(async () => {
        throw new Error('NotAllowedError');
      }),
    };

    const controller = createScreenWakeLockController(failingApi, doc);
    controller.start();
    await Promise.resolve();
    expect(controller.isHeld()).toBe(false);
    await expect(controller.stop()).resolves.toBeUndefined();

    // Unsupported browser (undefined API)
    const noopController = createScreenWakeLockController(undefined, doc);
    noopController.start();
    expect(noopController.isHeld()).toBe(false);
    await expect(noopController.stop()).resolves.toBeUndefined();
  });
});
