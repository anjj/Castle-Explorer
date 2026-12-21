import { create } from 'zustand';
import { EVOLUTION_MAX_FLOOR, HERO_IDS, isValidHeroSkinId } from '../data';
import {
  addMaterials,
  allocateTalentNode,
  canHeroEquipItem,
  collectIdleLoot,
  computeIdleMetrics,
  computeOfflineProgress,
  computePartyGearScore,
  computePartyStats,
  craftSetItem,
  craftStandardItem,
  createInitialSave,
  deallocateTalentNode,
  deleteSaveSlotFromStorage,
  evolveDungeon,
  getEquippedItemIds,
  getMaxPresets,
  getOfflineCapHours,
  getTotalTalentPoints,
  getUnlockedPotions,
  listSaveSlotSummaries,
  loadActiveSaveSlot,
  loadSaveSlot,
  parseAndValidateSave,
  persistActiveSaveSlot,
  persistSaveSlot,
  resetHeroTalents,
  rollActiveCombatRewards,
  salvageItem as computeSalvageYield,
  serializeSave,
  simulateIdleClears,
  switchHeroBranch as switchHeroBranchEngine,
  upgradeBuilding as upgradeBuildingEngine,
  type SaveSlotId,
  type SaveSlotSummary,
} from '../engine';
import type {
  AppTab,
  AutoSalvageConfig,
  BranchId,
  CastleBuildingId,
  CombatInput,
  CombatResult,
  ForgeTier,
  FormationPos,
  GearItem,
  GearSlot,
  HeroEquipmentSlots,
  HeroId,
  HeroSaveState,
  HeroSkinId,
  ItemArchetype,
  MaterialsMap,
  OfflineSummary,
  PartyPreset,
  PotionId,
  Rarity,
  SaveDataV1,
  SetId,
} from '../types/game';

const IDLE_PERSIST_INTERVAL_MS = 5000;
const OFFLINE_MIN_ELAPSED_MS = 5000;

let lastPersistedAtMs = 0;
let currentActiveSlot: SaveSlotId = 1;

function persistImmediate(
  save: SaveDataV1,
  slot: SaveSlotId = currentActiveSlot,
): SaveDataV1 {
  const now = Date.now();
  const stamped: SaveDataV1 = { ...save, savedAt: now };
  persistSaveSlot(slot, stamped);
  lastPersistedAtMs = now;
  return stamped;
}

function slotToEquipmentKey(slot: GearSlot): keyof HeroEquipmentSlots {
  if (slot === 'weapon') return 'weaponId';
  if (slot === 'armor') return 'armorId';
  return 'trinketId';
}

function findAvailableTile(
  activeHeroIds: readonly HeroId[],
  formation: Record<HeroId, FormationPos>,
  movingHeroId: HeroId,
): FormationPos {
  const current = formation[movingHeroId];
  const occupied = new Set<string>();
  for (const id of activeHeroIds) {
    if (id === movingHeroId) continue;
    const pos = formation[id];
    if (pos) occupied.add(`${pos.row},${pos.col}`);
  }
  if (current && !occupied.has(`${current.row},${current.col}`)) {
    return current;
  }
  const rows: Array<0 | 1 | 2> = [0, 1, 2];
  const cols: Array<0 | 1 | 2> = [1, 0, 2];
  for (const row of rows) {
    for (const col of cols) {
      if (!occupied.has(`${row},${col}`)) {
        return { row, col };
      }
    }
  }
  return current ?? { row: 1, col: 1 };
}

function hydrateSaveWithOffline(
  loaded: SaveDataV1 | null,
  slot: SaveSlotId,
  nowMs: number,
): { save: SaveDataV1; offlineSummary: OfflineSummary | null } {
  if (!loaded) {
    const fresh = createInitialSave(nowMs);
    persistSaveSlot(slot, fresh);
    lastPersistedAtMs = nowMs;
    return { save: fresh, offlineSummary: null };
  }

  const elapsedMs = Math.max(0, nowMs - loaded.savedAt);
  if (loaded.progression.activeIdleFloor >= 1 && elapsedMs > OFFLINE_MIN_ELAPSED_MS) {
    const offline = computeOfflineProgress(loaded, nowMs);
    if (offline) {
      persistSaveSlot(slot, offline.nextSave);
      lastPersistedAtMs = nowMs;
      return {
        save: offline.nextSave,
        offlineSummary: offline.summary,
      };
    }

    // Fewer than 1 full clear elapsed; keep partial accumulator progress without modal noise.
    const capSec = getOfflineCapHours(loaded.castle.vaultLevel) * 3600;
    const effectiveSec = Math.min(elapsedMs / 1000, capSec);
    const updated: SaveDataV1 = {
      ...loaded,
      savedAt: nowMs,
      progression: {
        ...loaded.progression,
        idleAccumulatorSec: loaded.progression.idleAccumulatorSec + effectiveSec,
      },
    };
    persistSaveSlot(slot, updated);
    lastPersistedAtMs = nowMs;
    return { save: updated, offlineSummary: null };
  }

  const stamped: SaveDataV1 = { ...loaded, savedAt: nowMs };
  lastPersistedAtMs = nowMs;
  return { save: stamped, offlineSummary: null };
}

function initializeGameState(): {
  save: SaveDataV1;
  offlineSummary: OfflineSummary | null;
  activeSaveSlot: SaveSlotId;
  saveSlots: SaveSlotSummary[];
} {
  const nowMs = Date.now();
  const slot = loadActiveSaveSlot();
  currentActiveSlot = slot;
  const loaded = loadSaveSlot(slot);
  const hydrated = hydrateSaveWithOffline(loaded, slot, nowMs);
  return {
    ...hydrated,
    activeSaveSlot: slot,
    saveSlots: listSaveSlotSummaries(slot, hydrated.save),
  };
}

export interface CombatTogglesPatch {
  autoUltimate?: boolean;
  autoPotion?: boolean;
  autoPotionThreshold?: number;
  autoPlay?: boolean;
}

export interface GameStoreState {
  save: SaveDataV1;
  activeSaveSlot: SaveSlotId;
  saveSlots: SaveSlotSummary[];
  activeTab: AppTab;
  selectedHeroId: HeroId;
  offlineSummary: OfflineSummary | null;
  showFloatingText: boolean;
  inCombat: boolean;
  activeCombatFloor: number | null;
  activeCombatInput: CombatInput | null;
  combatRunId: number;
  combatSpeedMultiplier: 1 | 2;
  lastCombatResult: CombatResult | null;

  // Navigation & UI preferences
  setActiveTab: (tab: AppTab) => void;
  setSelectedHeroId: (heroId: HeroId) => void;
  toggleFloatingText: () => void;
  setCombatSpeedMultiplier: (speed: 1 | 2) => void;

  // Idle & Persistence
  tickIdle: (dtSec: number) => void;
  persistNow: () => void;
  claimIdleLoot: () => void;
  dismissOfflineSummary: () => void;
  setActiveIdleFloor: (floor: number) => void;
  evolveDungeonPath: () => { ok: boolean; nextEvolution?: number; error?: string };

  // Party, Formation, Potions & Presets
  toggleHeroInParty: (heroId: HeroId, swapOutHeroId?: HeroId) => void;
  setHeroFormation: (heroId: HeroId, pos: FormationPos) => void;
  setPartyPotions: (potions: [PotionId, PotionId | null]) => void;
  setCombatToggles: (patch: CombatTogglesPatch) => void;
  savePartyPreset: (name: string, presetIdToOverwrite?: string) => void;
  applyPartyPreset: (presetId: string) => void;
  deletePartyPreset: (presetId: string) => void;

  // WoW Talent Trees & Hero Skins
  switchHeroBranch: (heroId: HeroId, branch: BranchId) => void;
  setHeroSkin: (heroId: HeroId, skinId: HeroSkinId) => void;
  setAllHeroSkins: (skinId: HeroSkinId) => void;
  allocateTalent: (heroId: HeroId, nodeId: string) => void;
  deallocateTalent: (heroId: HeroId, nodeId: string) => void;
  resetTalents: (heroId: HeroId) => void;

  // Inventory & Salvage
  equipItem: (heroId: HeroId, itemId: string) => void;
  unequipSlot: (heroId: HeroId, slot: GearSlot) => void;
  salvageItem: (itemId: string) => void;
  bulkSalvageRarity: (rarity: Rarity) => void;
  bulkSalvageItems: (itemIds: string[]) => {
    salvagedCount: number;
    materials: MaterialsMap;
  };
  toggleLockItem: (itemId: string) => void;
  updateAutoSalvage: (cfg: AutoSalvageConfig) => void;

  // Forge & Castle
  craftStandard: (
    slot: GearSlot,
    tier: ForgeTier,
    count: 1 | 5,
    setId?: SetId | null,
    archetype?: ItemArchetype,
  ) => GearItem[];
  craftSet: (
    setId: SetId,
    slot: GearSlot,
    archetype?: ItemArchetype,
  ) => GearItem | null;
  upgradeBuilding: (buildingId: CastleBuildingId) => void;

  // Active Combat Lifecycle
  startCombat: (floor: number) => CombatInput;
  resolveCombatVictoryOrDefeat: (result: CombatResult) => void;
  exitCombat: () => void;

  // Save Slots, Backup & Reset
  refreshSaveSlots: () => void;
  saveNow: () => { ok: boolean; savedAt: number };
  switchSaveSlot: (slot: SaveSlotId) => {
    ok: boolean;
    createdNew: boolean;
    offlineSummary: OfflineSummary | null;
  };
  copyActiveSaveToSlot: (targetSlot: SaveSlotId) => {
    ok: boolean;
    error?: string;
  };
  deleteSaveSlot: (slot: SaveSlotId) => { ok: boolean };
  exportSave: () => string;
  importSave: (json: string) => { ok: boolean; error?: string };
  resetSave: () => void;
}

const initialBoot = initializeGameState();

export const useGameStore = create<GameStoreState>((set, get) => ({
  save: initialBoot.save,
  activeSaveSlot: initialBoot.activeSaveSlot,
  saveSlots: initialBoot.saveSlots,
  activeTab: 'dungeon',
  selectedHeroId: 'valeria',
  offlineSummary: initialBoot.offlineSummary,
  showFloatingText: true,
  inCombat: false,
  activeCombatFloor: null,
  activeCombatInput: null,
  combatRunId: 0,
  combatSpeedMultiplier: 1,
  lastCombatResult: null,

  setActiveTab: (tab) => set({ activeTab: tab }),

  setSelectedHeroId: (heroId) => set({ selectedHeroId: heroId }),

  toggleFloatingText: () =>
    set((state) => ({ showFloatingText: !state.showFloatingText })),

  setCombatSpeedMultiplier: (speed) => set({ combatSpeedMultiplier: speed }),

  persistNow: () => {
    const stamped = persistImmediate(get().save);
    set({
      save: stamped,
      saveSlots: listSaveSlotSummaries(currentActiveSlot, stamped),
    });
  },

  tickIdle: (dtSec) => {
    const state = get();
    if (state.inCombat || dtSec <= 0 || !Number.isFinite(dtSec)) return;

    const { save } = state;
    const activeFloor = save.progression.activeIdleFloor;
    if (activeFloor < 1) return;

    const partyGS = computePartyGearScore(save);
    const metrics = computeIdleMetrics(
      partyGS,
      activeFloor,
      save.castle.vaultLevel,
      save.progression.evolution,
    );
    const totalAcc = save.progression.idleAccumulatorSec + dtSec;
    const completedClears = Math.floor(totalAcc / metrics.clearTimeSec);
    const remainingAcc = totalAcc - completedClears * metrics.clearTimeSec;

    let nextSave: SaveDataV1;
    if (completedClears > 0) {
      const sim = simulateIdleClears(save, completedClears);
      nextSave = {
        ...sim.nextSave,
        progression: {
          ...sim.nextSave.progression,
          idleAccumulatorSec: remainingAcc,
        },
      };
    } else {
      nextSave = {
        ...save,
        progression: {
          ...save.progression,
          idleAccumulatorSec: totalAcc,
        },
      };
    }

    const now = Date.now();
    if (completedClears > 0 || now - lastPersistedAtMs >= IDLE_PERSIST_INTERVAL_MS) {
      nextSave = persistImmediate(nextSave);
    }

    set({ save: nextSave });
  },

  claimIdleLoot: () => {
    const { save } = get();
    const collected = collectIdleLoot(save);
    const persisted = persistImmediate(collected);
    set({ save: persisted });
  },

  dismissOfflineSummary: () => set({ offlineSummary: null }),

  setActiveIdleFloor: (floor) => {
    const { save } = get();
    const maxFloor = save.progression.highestClearedFloor;
    if (maxFloor < 1) return;
    const clamped = Math.max(1, Math.min(maxFloor, Math.floor(floor)));
    if (clamped === save.progression.activeIdleFloor) return;

    const nextSave: SaveDataV1 = {
      ...save,
      progression: {
        ...save.progression,
        activeIdleFloor: clamped,
        idleAccumulatorSec: 0,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  evolveDungeonPath: () => {
    const { save, inCombat } = get();
    if (inCombat) {
      return { ok: false, error: 'Cannot evolve dungeon while in combat.' };
    }
    const res = evolveDungeon(save);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    const persisted = persistImmediate(res.nextSave);
    set({ save: persisted });
    return { ok: true, nextEvolution: res.nextEvolution };
  },

  toggleHeroInParty: (heroId, swapOutHeroId) => {
    const { save, inCombat } = get();
    if (inCombat) return;

    const active = [...save.party.activeHeroIds];
    const isActive = active.includes(heroId);
    const benchedHero = HERO_IDS.find((id) => !active.includes(id));

    let nextActive: HeroId[];
    let incomingHero: HeroId;

    if (isActive) {
      // Swap this active hero out with the single benched hero so party always stays at 4.
      if (!benchedHero) return;
      nextActive = active.map((id) => (id === heroId ? benchedHero : id));
      incomingHero = benchedHero;
    } else {
      // Bring benched hero into the 4-hero party.
      const outId =
        swapOutHeroId && active.includes(swapOutHeroId)
          ? swapOutHeroId
          : active[active.length - 1];
      nextActive = active.map((id) => (id === outId ? heroId : id));
      incomingHero = heroId;
    }

    const nextFormation: Record<HeroId, FormationPos> = {
      ...save.party.formation,
    };
    nextFormation[incomingHero] = findAvailableTile(
      nextActive,
      nextFormation,
      incomingHero,
    );

    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        activeHeroIds: nextActive,
        formation: nextFormation,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  setHeroFormation: (heroId, pos) => {
    const { save, inCombat } = get();
    if (inCombat) return;

    const currentPos = save.party.formation[heroId];
    if (currentPos && currentPos.row === pos.row && currentPos.col === pos.col) {
      return;
    }

    const nextFormation: Record<HeroId, FormationPos> = {
      ...save.party.formation,
    };

    // If another active hero occupies the target tile, swap their positions cleanly.
    const occupant = save.party.activeHeroIds.find(
      (id) =>
        id !== heroId &&
        nextFormation[id]?.row === pos.row &&
        nextFormation[id]?.col === pos.col,
    );

    nextFormation[heroId] = { row: pos.row, col: pos.col };
    if (occupant && currentPos) {
      nextFormation[occupant] = { row: currentPos.row, col: currentPos.col };
    }

    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        formation: nextFormation,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  setPartyPotions: (potions) => {
    const { save, inCombat } = get();
    if (inCombat) return;

    const unlocked = getUnlockedPotions(save.castle.alchemyLevel);
    const slot0: PotionId = unlocked.includes(potions[0])
      ? potions[0]
      : 'healing';
    let slot1: PotionId | null =
      potions[1] && unlocked.includes(potions[1]) ? potions[1] : null;
    if (slot1 === slot0) {
      slot1 = null;
    }

    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        potions: [slot0, slot1],
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  setCombatToggles: (patch) => {
    const { save } = get();
    const canAutoPotion = save.castle.alchemyLevel >= 2;
    const nextAutoUltimate =
      patch.autoUltimate !== undefined
        ? patch.autoUltimate
        : save.party.autoUltimate;
    const nextAutoPotion =
      patch.autoPotion !== undefined
        ? canAutoPotion && patch.autoPotion
        : save.party.autoPotion;
    const nextThreshold =
      patch.autoPotionThreshold !== undefined
        ? Math.max(0.15, Math.min(0.85, Number(patch.autoPotionThreshold.toFixed(2))))
        : save.party.autoPotionThreshold;
    const nextAutoPlay =
      patch.autoPlay !== undefined ? patch.autoPlay : save.party.autoPlay;

    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        autoUltimate: nextAutoUltimate,
        autoPotion: nextAutoPotion,
        autoPotionThreshold: nextThreshold,
        autoPlay: nextAutoPlay,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  savePartyPreset: (name, presetIdToOverwrite) => {
    const { save } = get();
    if (save.castle.barracksLevel < 3) return;
    const maxPresets = getMaxPresets(save.castle.barracksLevel);

    const trimmedName = name.trim() || `Preset ${save.party.presets.length + 1}`;
    const branches = {} as Record<HeroId, BranchId>;
    const formation = {} as Record<HeroId, FormationPos>;
    for (const id of HERO_IDS) {
      branches[id] = save.heroes[id].activeBranch;
      formation[id] = { ...save.party.formation[id] };
    }

    const existingIdx = presetIdToOverwrite
      ? save.party.presets.findIndex((p) => p.id === presetIdToOverwrite)
      : -1;

    const preset: PartyPreset = {
      id:
        existingIdx >= 0
          ? save.party.presets[existingIdx].id
          : `preset_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`,
      name: trimmedName,
      activeHeroIds: [...save.party.activeHeroIds],
      branches,
      formation,
      potions: [save.party.potions[0], save.party.potions[1]],
    };

    const nextPresets = [...save.party.presets];
    if (existingIdx >= 0) {
      nextPresets[existingIdx] = preset;
    } else if (nextPresets.length < maxPresets) {
      nextPresets.push(preset);
    } else {
      nextPresets[nextPresets.length - 1] = preset;
    }

    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        presets: nextPresets,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  applyPartyPreset: (presetId) => {
    const { save, inCombat } = get();
    if (inCombat) return;

    const preset = save.party.presets.find((p) => p.id === presetId);
    if (!preset) return;

    const nextHeroes = { ...save.heroes } as Record<HeroId, HeroSaveState>;
    const nextFormation = { ...save.party.formation } as Record<HeroId, FormationPos>;
    for (const id of HERO_IDS) {
      nextHeroes[id] = switchHeroBranchEngine(save.heroes[id], preset.branches[id]);
      nextFormation[id] = { ...preset.formation[id] };
    }

    const unlocked = getUnlockedPotions(save.castle.alchemyLevel);
    const slot0: PotionId = unlocked.includes(preset.potions[0])
      ? preset.potions[0]
      : 'healing';
    const slot1: PotionId | null =
      preset.potions[1] &&
      preset.potions[1] !== slot0 &&
      unlocked.includes(preset.potions[1])
        ? preset.potions[1]
        : null;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: nextHeroes,
      party: {
        ...save.party,
        activeHeroIds: [...preset.activeHeroIds],
        formation: nextFormation,
        potions: [slot0, slot1],
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  deletePartyPreset: (presetId) => {
    const { save } = get();
    const nextPresets = save.party.presets.filter((p) => p.id !== presetId);
    if (nextPresets.length === save.party.presets.length) return;
    const nextSave: SaveDataV1 = {
      ...save,
      party: {
        ...save.party,
        presets: nextPresets,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  switchHeroBranch: (heroId, branch) => {
    const { save, inCombat } = get();
    if (inCombat) return;
    const current = save.heroes[heroId];
    const nextHero = switchHeroBranchEngine(current, branch);
    if (nextHero === current) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: nextHero,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  setHeroSkin: (heroId, skinId) => {
    if (!isValidHeroSkinId(skinId)) return;
    const { save } = get();
    const current = save.heroes[heroId];
    if (!current || current.activeSkin === skinId) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: {
          ...current,
          activeSkin: skinId,
        },
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  setAllHeroSkins: (skinId) => {
    if (!isValidHeroSkinId(skinId)) return;
    const { save } = get();
    const nextHeroes = { ...save.heroes } as Record<HeroId, HeroSaveState>;
    let changed = false;
    for (const heroId of HERO_IDS) {
      if (nextHeroes[heroId].activeSkin !== skinId) {
        nextHeroes[heroId] = {
          ...nextHeroes[heroId],
          activeSkin: skinId,
        };
        changed = true;
      }
    }
    if (!changed) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: nextHeroes,
    };
    set({ save: persistImmediate(nextSave) });
  },

  allocateTalent: (heroId, nodeId) => {
    const { save, inCombat } = get();
    if (inCombat) return;
    const totalPoints = getTotalTalentPoints(
      save.progression.highestClearedFloor,
      save.castle.barracksLevel,
      save.progression.evolution,
    );
    const current = save.heroes[heroId];
    const nextHero = allocateTalentNode(current, nodeId, totalPoints);
    if (nextHero === current) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: nextHero,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  deallocateTalent: (heroId, nodeId) => {
    const { save, inCombat } = get();
    if (inCombat) return;
    const current = save.heroes[heroId];
    const nextHero = deallocateTalentNode(current, nodeId);
    if (nextHero === current) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: nextHero,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  resetTalents: (heroId) => {
    const { save, inCombat } = get();
    if (inCombat) return;
    const current = save.heroes[heroId];
    const nextHero = resetHeroTalents(current, heroId);

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: nextHero,
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  equipItem: (heroId, itemId) => {
    const { save } = get();
    const item = save.inventory.find((i) => i.id === itemId);
    if (!item || !canHeroEquipItem(heroId, item)) return;

    const key = slotToEquipmentKey(item.slot);
    if (save.heroes[heroId].equipment[key] === itemId) return;

    const nextHeroes = { ...save.heroes } as Record<HeroId, HeroSaveState>;
    // Ensure item isn't equipped simultaneously on another hero
    for (const id of HERO_IDS) {
      if (nextHeroes[id].equipment[key] === itemId) {
        nextHeroes[id] = {
          ...nextHeroes[id],
          equipment: {
            ...nextHeroes[id].equipment,
            [key]: null,
          },
        };
      }
    }

    nextHeroes[heroId] = {
      ...nextHeroes[heroId],
      equipment: {
        ...nextHeroes[heroId].equipment,
        [key]: itemId,
      },
    };

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: nextHeroes,
    };
    set({ save: persistImmediate(nextSave) });
  },

  unequipSlot: (heroId, slot) => {
    const { save } = get();
    const key = slotToEquipmentKey(slot);
    if (save.heroes[heroId].equipment[key] === null) return;

    const nextSave: SaveDataV1 = {
      ...save,
      heroes: {
        ...save.heroes,
        [heroId]: {
          ...save.heroes[heroId],
          equipment: {
            ...save.heroes[heroId].equipment,
            [key]: null,
          },
        },
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  salvageItem: (itemId) => {
    const { save } = get();
    const equippedIds = getEquippedItemIds(save);
    if (equippedIds.has(itemId)) return;

    const item = save.inventory.find((i) => i.id === itemId);
    if (!item || item.locked) return;

    const yieldMats = computeSalvageYield(item, save.castle.blacksmithLevel);
    const nextSave: SaveDataV1 = {
      ...save,
      materials: addMaterials(save.materials, yieldMats),
      inventory: save.inventory.filter((i) => i.id !== itemId),
    };
    set({ save: persistImmediate(nextSave) });
  },

  bulkSalvageRarity: (rarity) => {
    const { save } = get();
    const equippedIds = getEquippedItemIds(save);

    let gained = {
      ironShards: 0,
      arcaneDust: 0,
      starCores: 0,
      bossEssence: 0,
    };
    let salvagedCount = 0;

    const remaining: GearItem[] = [];
    for (const item of save.inventory) {
      if (item.rarity === rarity && !item.locked && !equippedIds.has(item.id)) {
        gained = addMaterials(
          gained,
          computeSalvageYield(item, save.castle.blacksmithLevel),
        );
        salvagedCount += 1;
      } else {
        remaining.push(item);
      }
    }

    if (salvagedCount === 0) return;

    const nextSave: SaveDataV1 = {
      ...save,
      materials: addMaterials(save.materials, gained),
      inventory: remaining,
    };
    set({ save: persistImmediate(nextSave) });
  },

  bulkSalvageItems: (itemIds) => {
    const zero: MaterialsMap = {
      ironShards: 0,
      arcaneDust: 0,
      starCores: 0,
      bossEssence: 0,
    };
    if (itemIds.length === 0) {
      return { salvagedCount: 0, materials: zero };
    }

    const { save } = get();
    const targetIds = new Set(itemIds);
    const equippedIds = getEquippedItemIds(save);

    let gained: MaterialsMap = { ...zero };
    let salvagedCount = 0;
    const remaining: GearItem[] = [];

    for (const item of save.inventory) {
      if (targetIds.has(item.id) && !item.locked && !equippedIds.has(item.id)) {
        gained = addMaterials(
          gained,
          computeSalvageYield(item, save.castle.blacksmithLevel),
        );
        salvagedCount += 1;
      } else {
        remaining.push(item);
      }
    }

    if (salvagedCount === 0) {
      return { salvagedCount: 0, materials: zero };
    }

    const nextSave: SaveDataV1 = {
      ...save,
      materials: addMaterials(save.materials, gained),
      inventory: remaining,
    };
    set({ save: persistImmediate(nextSave) });
    return { salvagedCount, materials: gained };
  },

  toggleLockItem: (itemId) => {
    const { save } = get();
    let changed = false;
    const nextInventory = save.inventory.map((item) => {
      if (item.id !== itemId) return item;
      changed = true;
      return { ...item, locked: !item.locked };
    });
    if (!changed) return;

    const nextSave: SaveDataV1 = {
      ...save,
      inventory: nextInventory,
    };
    set({ save: persistImmediate(nextSave) });
  },

  updateAutoSalvage: (cfg) => {
    const { save } = get();
    const bsLv = save.castle.blacksmithLevel;
    const allowedRarities = cfg.rarities.filter((r) => {
      if (r === 'mystic') return false;
      if (bsLv < 6 && r !== 'blue') return false;
      return true;
    });

    const nextSave: SaveDataV1 = {
      ...save,
      castle: {
        ...save.castle,
        autoSalvage: {
          enabled: bsLv >= 2 && cfg.enabled,
          rarities: allowedRarities,
          keepUpgrades: cfg.keepUpgrades,
        },
      },
    };
    set({ save: persistImmediate(nextSave) });
  },

  craftStandard: (slot, tier, count, setId, archetype) => {
    const { save } = get();
    const effectiveCount =
      count === 5 && save.castle.blacksmithLevel >= 10 ? 5 : 1;

    let currentSave = save;
    const crafted: GearItem[] = [];

    for (let i = 0; i < effectiveCount; i += 1) {
      const res = craftStandardItem(
        currentSave,
        slot,
        tier,
        undefined,
        archetype,
        setId ?? undefined,
      );
      if (!res.ok) break;
      crafted.push(res.item);
      currentSave = res.nextSave;
    }

    if (crafted.length > 0) {
      set({ save: persistImmediate(currentSave) });
    }
    return crafted;
  },

  craftSet: (setId, slot, archetype) => {
    const { save } = get();
    const res = craftSetItem(save, setId, slot, undefined, archetype);
    if (!res.ok) return null;
    set({ save: persistImmediate(res.nextSave) });
    return res.item;
  },

  upgradeBuilding: (buildingId) => {
    const { save } = get();
    const res = upgradeBuildingEngine(save, buildingId);
    if (!res.ok) return;
    set({ save: persistImmediate(res.nextSave) });
  },

  startCombat: (floor) => {
    const { save, combatRunId, combatSpeedMultiplier } = get();
    const evo = save.progression.evolution ?? 0;
    const maxAllowedFloor =
      save.progression.highestClearedFloor >= EVOLUTION_MAX_FLOOR
        ? EVOLUTION_MAX_FLOOR
        : save.progression.highestClearedFloor + 1;
    const safeFloor = Math.max(1, Math.min(maxAllowedFloor, Math.floor(floor)));
    const partyStats = computePartyStats(save, safeFloor, evo);

    const input: CombatInput = {
      floor: safeFloor,
      evolution: evo,
      party: save.party.activeHeroIds.map((heroId) => ({
        heroId,
        stats: partyStats[heroId],
        formation: { ...save.party.formation[heroId] },
        skinId: save.heroes[heroId].activeSkin ?? 'classic',
      })),
      potions: [save.party.potions[0], save.party.potions[1]],
      alchemyLevel: save.castle.alchemyLevel,
      autoUltimate: save.party.autoUltimate,
      autoPotion: save.castle.alchemyLevel >= 2 && save.party.autoPotion,
      autoPotionThreshold: save.party.autoPotionThreshold,
      speedMultiplier: combatSpeedMultiplier,
    };

    const persisted = persistImmediate(save);
    set({
      save: persisted,
      inCombat: true,
      activeCombatFloor: safeFloor,
      activeCombatInput: input,
      combatRunId: combatRunId + 1,
      lastCombatResult: null,
    });
    return input;
  },

  resolveCombatVictoryOrDefeat: (result) => {
    const state = get();
    if (state.lastCombatResult !== null) return;

    if (result.outcome === 'victory') {
      const { rewards, nextSave } = rollActiveCombatRewards(
        state.save,
        result.floor,
      );
      const enriched: CombatResult = {
        ...result,
        rewards,
      };
      const persisted = persistImmediate(nextSave);
      set({
        save: persisted,
        lastCombatResult: enriched,
      });
    } else {
      const persisted = persistImmediate(state.save);
      set({
        save: persisted,
        lastCombatResult: result,
      });
    }
  },

  exitCombat: () => {
    const { save } = get();
    const persisted = persistImmediate(save);
    set({
      save: persisted,
      inCombat: false,
      activeCombatFloor: null,
      activeCombatInput: null,
      lastCombatResult: null,
    });
  },

  refreshSaveSlots: () => {
    const { activeSaveSlot, save } = get();
    set({ saveSlots: listSaveSlotSummaries(activeSaveSlot, save) });
  },

  saveNow: () => {
    const now = Date.now();
    const stamped: SaveDataV1 = { ...get().save, savedAt: now };
    const ok = persistSaveSlot(currentActiveSlot, stamped);
    lastPersistedAtMs = now;
    set({
      save: stamped,
      saveSlots: listSaveSlotSummaries(currentActiveSlot, stamped),
    });
    return { ok, savedAt: now };
  },

  switchSaveSlot: (slot) => {
    const state = get();
    if (slot === state.activeSaveSlot) {
      const stamped = persistImmediate(state.save, slot);
      set({
        save: stamped,
        saveSlots: listSaveSlotSummaries(slot, stamped),
      });
      return { ok: true, createdNew: false, offlineSummary: null };
    }

    // Persist current active slot immediately so zero progress is lost before switching
    persistImmediate(state.save, state.activeSaveSlot);

    currentActiveSlot = slot;
    persistActiveSaveSlot(slot);

    const existing = loadSaveSlot(slot);
    const createdNew = existing === null;
    const hydrated = hydrateSaveWithOffline(existing, slot, Date.now());

    set({
      save: hydrated.save,
      activeSaveSlot: slot,
      saveSlots: listSaveSlotSummaries(slot, hydrated.save),
      activeTab: createdNew ? 'dungeon' : state.activeTab,
      selectedHeroId: 'valeria',
      offlineSummary: hydrated.offlineSummary,
      inCombat: false,
      activeCombatFloor: null,
      activeCombatInput: null,
      combatSpeedMultiplier: createdNew ? 1 : state.combatSpeedMultiplier,
      lastCombatResult: null,
    });

    return {
      ok: true,
      createdNew,
      offlineSummary: hydrated.offlineSummary,
    };
  },

  copyActiveSaveToSlot: (targetSlot) => {
    const state = get();
    if (targetSlot === state.activeSaveSlot) {
      return { ok: false, error: 'Cannot copy a slot onto itself.' };
    }
    const now = Date.now();
    const stamped: SaveDataV1 = { ...state.save, savedAt: now };
    const cloned = JSON.parse(JSON.stringify(stamped)) as SaveDataV1;
    const ok = persistSaveSlot(targetSlot, cloned);
    if (!ok) {
      return { ok: false, error: 'Failed to write save slot to local storage.' };
    }
    set({
      saveSlots: listSaveSlotSummaries(state.activeSaveSlot, state.save),
    });
    return { ok: true };
  },

  deleteSaveSlot: (slot) => {
    const state = get();
    if (slot === state.activeSaveSlot) {
      state.resetSave();
      return { ok: true };
    }
    deleteSaveSlotFromStorage(slot);
    set({
      saveSlots: listSaveSlotSummaries(state.activeSaveSlot, state.save),
    });
    return { ok: true };
  },

  exportSave: () => {
    const stamped: SaveDataV1 = { ...get().save, savedAt: Date.now() };
    return serializeSave(stamped);
  },

  importSave: (json) => {
    const parsed = parseAndValidateSave(json);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    const persisted = persistImmediate(parsed.save);
    set({
      save: persisted,
      saveSlots: listSaveSlotSummaries(currentActiveSlot, persisted),
      offlineSummary: null,
      inCombat: false,
      activeCombatFloor: null,
      activeCombatInput: null,
      lastCombatResult: null,
    });
    return { ok: true };
  },

  resetSave: () => {
    const fresh = persistImmediate(createInitialSave(Date.now()));
    set({
      save: fresh,
      saveSlots: listSaveSlotSummaries(currentActiveSlot, fresh),
      activeTab: 'dungeon',
      selectedHeroId: 'valeria',
      offlineSummary: null,
      inCombat: false,
      activeCombatFloor: null,
      activeCombatInput: null,
      combatSpeedMultiplier: 1,
      lastCombatResult: null,
    });
  },
}));
