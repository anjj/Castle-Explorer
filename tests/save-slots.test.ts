import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_SLOT_STORAGE_KEY,
  SAVE_STORAGE_KEY,
  createInitialSave,
  deleteSaveSlotFromStorage,
  getSaveSlotStorageKey,
  listSaveSlotSummaries,
  loadActiveSaveSlot,
  loadSaveSlot,
  persistActiveSaveSlot,
  persistSaveSlot,
  serializeSave,
  summarizeSaveSlot,
} from '../src/engine';
import { useGameStore } from '../src/store/gameStore';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: vi.fn(() => {
      store.clear();
    }),
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    key: vi.fn((index: number) => Array.from(store.keys())[index] ?? null),
    removeItem: vi.fn((key: string) => {
      store.delete(key);
    }),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, String(value));
    }),
  };
}

describe('3-Slot Local Save Manager', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    useGameStore.getState().switchSaveSlot(1);
    useGameStore.getState().resetSave();
    deleteSaveSlotFromStorage(2);
    deleteSaveSlotFromStorage(3);
    useGameStore.getState().refreshSaveSlots();
  });

  afterEach(() => {
    useGameStore.getState().switchSaveSlot(1);
    useGameStore.getState().resetSave();
    deleteSaveSlotFromStorage(2);
    deleteSaveSlotFromStorage(3);
    vi.unstubAllGlobals();
  });

  it('reuses SAVE_STORAGE_KEY for Slot 1 and dedicated keys for Slots 2 and 3', () => {
    expect(getSaveSlotStorageKey(1)).toBe(SAVE_STORAGE_KEY);
    expect(getSaveSlotStorageKey(2)).toBe(`${SAVE_STORAGE_KEY}_slot2`);
    expect(getSaveSlotStorageKey(3)).toBe(`${SAVE_STORAGE_KEY}_slot3`);
  });

  it('defaults active slot to 1 and validates persisted slot IDs', () => {
    expect(loadActiveSaveSlot()).toBe(1);

    persistActiveSaveSlot(2);
    expect(storage.getItem(ACTIVE_SLOT_STORAGE_KEY)).toBe('2');
    expect(loadActiveSaveSlot()).toBe(2);

    persistActiveSaveSlot(3);
    expect(loadActiveSaveSlot()).toBe(3);

    storage.setItem(ACTIVE_SLOT_STORAGE_KEY, '99');
    expect(loadActiveSaveSlot()).toBe(1);

    storage.setItem(ACTIVE_SLOT_STORAGE_KEY, 'invalid');
    expect(loadActiveSaveSlot()).toBe(1);
  });

  it('summarizes empty and occupied slots accurately', () => {
    const empty = summarizeSaveSlot(2, null);
    expect(empty).toEqual({
      slot: 2,
      occupied: false,
      savedAt: null,
      highestClearedFloor: 0,
      evolution: 0,
      partyGS: 0,
      totalCastleLevel: 0,
      inventoryCount: 0,
    });

    const custom = createInitialSave(123456);
    custom.progression.highestClearedFloor = 24;
    custom.progression.evolution = 2;
    custom.castle.blacksmithLevel = 4;
    custom.castle.barracksLevel = 3;
    custom.castle.vaultLevel = 2;
    custom.castle.alchemyLevel = 5;
    persistSaveSlot(2, custom);

    const summaries = listSaveSlotSummaries(1, useGameStore.getState().save);
    expect(summaries).toHaveLength(3);
    expect(summaries[0].occupied).toBe(true);
    expect(summaries[1].occupied).toBe(true);
    expect(summaries[1].highestClearedFloor).toBe(24);
    expect(summaries[1].evolution).toBe(2);
    expect(summaries[1].totalCastleLevel).toBe(14);
    expect(summaries[1].partyGS).toBe(100);
    expect(summaries[1].savedAt).toBe(123456);
    expect(summaries[2].occupied).toBe(false);
  });

  it('supports saveNow, isolated copyActiveSaveToSlot, switchSaveSlot, deleteSaveSlot, and resetSave', () => {
    // 1. Seed progress in Slot 1 via import
    const slot1Seed = createInitialSave(Date.now());
    slot1Seed.progression.highestClearedFloor = 12;
    slot1Seed.materials.ironShards = 777;
    slot1Seed.castle.blacksmithLevel = 5;
    const imp = useGameStore.getState().importSave(serializeSave(slot1Seed));
    expect(imp.ok).toBe(true);

    // 2. Manual saveNow stamps & persists Slot 1
    const saved = useGameStore.getState().saveNow();
    expect(saved.ok).toBe(true);
    expect(loadSaveSlot(1)?.materials.ironShards).toBe(777);

    // 3. Copy Slot 1 -> Slot 2 (reject self-copy)
    expect(useGameStore.getState().copyActiveSaveToSlot(1).ok).toBe(false);
    expect(useGameStore.getState().copyActiveSaveToSlot(2).ok).toBe(true);
    expect(loadSaveSlot(2)?.progression.highestClearedFloor).toBe(12);
    expect(loadSaveSlot(2)?.materials.ironShards).toBe(777);

    // 4. Switch to empty Slot 3 -> auto-saves Slot 1 and creates fresh Floor 1 run in Slot 3
    const switchEmpty = useGameStore.getState().switchSaveSlot(3);
    expect(switchEmpty.ok).toBe(true);
    expect(switchEmpty.createdNew).toBe(true);
    expect(useGameStore.getState().activeSaveSlot).toBe(3);
    expect(useGameStore.getState().save.progression.highestClearedFloor).toBe(0);
    expect(useGameStore.getState().save.materials.ironShards).toBe(30);
    expect(loadActiveSaveSlot()).toBe(3);

    // 5. Importing into active Slot 3 does NOT touch Slots 1 or 2
    const slot3Seed = createInitialSave(Date.now());
    slot3Seed.progression.highestClearedFloor = 4;
    slot3Seed.materials.ironShards = 123;
    expect(useGameStore.getState().importSave(serializeSave(slot3Seed)).ok).toBe(true);
    expect(loadSaveSlot(1)?.materials.ironShards).toBe(777);
    expect(loadSaveSlot(2)?.materials.ironShards).toBe(777);
    expect(loadSaveSlot(3)?.materials.ironShards).toBe(123);

    // 6. Resetting active Slot 3 wipes ONLY Slot 3
    useGameStore.getState().deleteSaveSlot(3);
    expect(useGameStore.getState().activeSaveSlot).toBe(3);
    expect(useGameStore.getState().save.progression.highestClearedFloor).toBe(0);
    expect(loadSaveSlot(1)?.materials.ironShards).toBe(777);
    expect(loadSaveSlot(2)?.materials.ironShards).toBe(777);

    // 7. Deleting inactive Slot 2 empties only Slot 2
    expect(useGameStore.getState().deleteSaveSlot(2).ok).toBe(true);
    expect(loadSaveSlot(2)).toBeNull();
    expect(loadSaveSlot(1)?.materials.ironShards).toBe(777);

    // 8. Switching back to Slot 1 restores exact saved progress
    const switchBack = useGameStore.getState().switchSaveSlot(1);
    expect(switchBack.ok).toBe(true);
    expect(switchBack.createdNew).toBe(false);
    expect(useGameStore.getState().activeSaveSlot).toBe(1);
    expect(useGameStore.getState().save.progression.highestClearedFloor).toBe(12);
    expect(useGameStore.getState().save.materials.ironShards).toBe(777);
    expect(useGameStore.getState().save.castle.blacksmithLevel).toBe(5);
  });
});
