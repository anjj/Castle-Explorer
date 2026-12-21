import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { EVOLUTION_MAX_FLOOR, HEROES_BY_ID, HERO_IDS } from './data';
import { getHeroIdForArchetype, getOfflineCapHours } from './engine';
import {
  createCombatState,
  dispatchCombatCommand,
  extractCombatResult,
  stepCombat,
} from './engine/combat';
import { useGameStore } from './store/gameStore';
import type {
  CombatCommand,
  CombatInput,
  CombatResult,
  CombatState,
  GearSlot,
  HeroId,
  SaveDataV1,
} from './types/game';
import { CastleTab } from './ui/castle';
import { CombatView, type EquippedSlotSummary } from './ui/combat';
import { DungeonTab, OfflineSummaryModal } from './ui/dungeon';
import { ForgeTab } from './ui/forge';
import { InventoryTab } from './ui/inventory';
import { AppShell, CastleIntroOverlay } from './ui/layout';
import { PartyTab } from './ui/party';
import { useWakeLock } from './ui/shared';

const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'armor', 'trinket'];

function computeEquippedGsByHero(
  save: SaveDataV1,
): Record<HeroId, Record<GearSlot, number>> {
  const byId = new Map(save.inventory.map((item) => [item.id, item]));
  const result = {} as Record<HeroId, Record<GearSlot, number>>;

  for (const heroId of HERO_IDS) {
    const eq = save.heroes[heroId].equipment;
    result[heroId] = {
      weapon: eq.weaponId ? (byId.get(eq.weaponId)?.gearScore ?? 0) : 0,
      armor: eq.armorId ? (byId.get(eq.armorId)?.gearScore ?? 0) : 0,
      trinket: eq.trinketId ? (byId.get(eq.trinketId)?.gearScore ?? 0) : 0,
    };
  }

  return result;
}

function computeEquippedSlotsSummary(
  save: SaveDataV1,
): Partial<Record<GearSlot, EquippedSlotSummary>> {
  const byId = new Map(save.inventory.map((item) => [item.id, item]));
  const summary: Partial<Record<GearSlot, EquippedSlotSummary>> = {};

  for (const slot of GEAR_SLOTS) {
    let lowestGS = Number.POSITIVE_INFINITY;
    let lowestHeroId: HeroId | undefined;

    for (const heroId of save.party.activeHeroIds) {
      const eq = save.heroes[heroId].equipment;
      const equippedId =
        slot === 'weapon'
          ? eq.weaponId
          : slot === 'armor'
            ? eq.armorId
            : eq.trinketId;
      const gs = equippedId ? (byId.get(equippedId)?.gearScore ?? 0) : 0;
      if (gs < lowestGS) {
        lowestGS = gs;
        lowestHeroId = heroId;
      }
    }

    if (lowestHeroId) {
      summary[slot] = {
        lowestGS,
        heroId: lowestHeroId,
        heroName: HEROES_BY_ID[lowestHeroId].name,
      };
    }
  }

  return summary;
}

interface ActiveCombatSessionProps {
  combatInput: CombatInput;
  save: SaveDataV1;
  result: CombatResult | null;
  showFloatingText: boolean;
  onResolveResult: (result: CombatResult) => void;
  onStartCombat: (floor: number) => void;
  onExitCombat: () => void;
  onEquipItem: (heroId: HeroId, itemId: string) => void;
  onSalvageItem: (itemId: string) => void;
  onSetCombatToggles: (patch: {
    autoUltimate?: boolean;
    autoPotion?: boolean;
    autoPlay?: boolean;
  }) => void;
  onSetCombatSpeed: (speed: 1 | 2) => void;
}

function ActiveCombatSession({
  combatInput,
  save,
  result,
  showFloatingText,
  onResolveResult,
  onStartCombat,
  onExitCombat,
  onEquipItem,
  onSalvageItem,
  onSetCombatToggles,
  onSetCombatSpeed,
}: ActiveCombatSessionProps) {
  const [combatStateRef] = useState<MutableRefObject<CombatState>>(() => ({
    current: createCombatState(combatInput),
  }));
  const resolvedRef = useRef(false);

  const equippedSlotsSummary = useMemo(
    () => computeEquippedSlotsSummary(save),
    [save],
  );
  const equippedGsByHero = useMemo(
    () => computeEquippedGsByHero(save),
    [save],
  );

  const handleStepFrame = useCallback(
    (dtSec: number) => {
      const state = combatStateRef.current;
      stepCombat(state, dtSec);
      if (state.status !== 'running' && !resolvedRef.current) {
        resolvedRef.current = true;
        onResolveResult(extractCombatResult(state));
      }
    },
    [onResolveResult],
  );

  const handleCommand = useCallback(
    (cmd: CombatCommand) => {
      const state = combatStateRef.current;
      // Enforce Alchemy Lv. 2 gate on Auto-Potion toggle inside Combat HUD
      if (cmd.type === 'toggle_auto_potion' && save.castle.alchemyLevel < 2) {
        return;
      }
      dispatchCombatCommand(state, cmd);
      if (cmd.type === 'toggle_auto_ultimate') {
        onSetCombatToggles({ autoUltimate: state.autoUltimate });
      } else if (cmd.type === 'toggle_auto_potion') {
        onSetCombatToggles({ autoPotion: state.autoPotion });
      } else if (cmd.type === 'set_speed') {
        onSetCombatSpeed(state.speedMultiplier);
      }
    },
    [save.castle.alchemyLevel, onSetCombatToggles, onSetCombatSpeed],
  );

  const handleContinueAfterResult = useCallback(
    (action: 'next_floor' | 'retry' | 'castle') => {
      if (action === 'next_floor') {
        if (combatInput.floor >= EVOLUTION_MAX_FLOOR) {
          onExitCombat();
        } else {
          onStartCombat(combatInput.floor + 1);
        }
      } else if (action === 'retry') {
        onStartCombat(combatInput.floor);
      } else {
        onExitCombat();
      }
    },
    [combatInput.floor, onStartCombat, onExitCombat],
  );

  const handleEquipLoot = useCallback(
    (itemId: string) => {
      const item = save.inventory.find((i) => i.id === itemId);
      if (!item) return;
      const targetHeroId = item.archetype
        ? getHeroIdForArchetype(item.archetype)
        : (equippedSlotsSummary[item.slot]?.heroId ?? save.party.activeHeroIds[0]);
      if (targetHeroId) {
        onEquipItem(targetHeroId, itemId);
      }
    },
    [save.inventory, save.party.activeHeroIds, equippedSlotsSummary, onEquipItem],
  );

  return (
    <CombatView
      combatStateRef={combatStateRef}
      onStepFrame={handleStepFrame}
      onCommand={handleCommand}
      onRetreat={onExitCombat}
      result={result}
      onContinueAfterResult={handleContinueAfterResult}
      onEquipLoot={handleEquipLoot}
      onSalvageLoot={onSalvageItem}
      equippedSlotsSummary={equippedSlotsSummary}
      equippedGsByHero={equippedGsByHero}
      showFloatingText={showFloatingText}
      autoPotionUnlocked={save.castle.alchemyLevel >= 2}
      autoPlay={save.party.autoPlay}
      onToggleAutoPlay={() => onSetCombatToggles({ autoPlay: !save.party.autoPlay })}
    />
  );
}

export function App() {
  const save = useGameStore((s) => s.save);
  const activeSaveSlot = useGameStore((s) => s.activeSaveSlot);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const activeTab = useGameStore((s) => s.activeTab);
  const selectedHeroId = useGameStore((s) => s.selectedHeroId);
  const offlineSummary = useGameStore((s) => s.offlineSummary);
  const showFloatingText = useGameStore((s) => s.showFloatingText);
  const inCombat = useGameStore((s) => s.inCombat);
  const activeCombatInput = useGameStore((s) => s.activeCombatInput);
  const combatRunId = useGameStore((s) => s.combatRunId);
  const lastCombatResult = useGameStore((s) => s.lastCombatResult);

  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setSelectedHeroId = useGameStore((s) => s.setSelectedHeroId);
  const toggleFloatingText = useGameStore((s) => s.toggleFloatingText);
  const tickIdle = useGameStore((s) => s.tickIdle);
  const persistNow = useGameStore((s) => s.persistNow);
  const claimIdleLoot = useGameStore((s) => s.claimIdleLoot);
  const dismissOfflineSummary = useGameStore((s) => s.dismissOfflineSummary);
  const setActiveIdleFloor = useGameStore((s) => s.setActiveIdleFloor);
  const toggleHeroInParty = useGameStore((s) => s.toggleHeroInParty);
  const setHeroFormation = useGameStore((s) => s.setHeroFormation);
  const setPartyPotions = useGameStore((s) => s.setPartyPotions);
  const setCombatToggles = useGameStore((s) => s.setCombatToggles);
  const setCombatSpeedMultiplier = useGameStore((s) => s.setCombatSpeedMultiplier);
  const savePartyPreset = useGameStore((s) => s.savePartyPreset);
  const applyPartyPreset = useGameStore((s) => s.applyPartyPreset);
  const deletePartyPreset = useGameStore((s) => s.deletePartyPreset);
  const switchHeroBranch = useGameStore((s) => s.switchHeroBranch);
  const allocateTalent = useGameStore((s) => s.allocateTalent);
  const deallocateTalent = useGameStore((s) => s.deallocateTalent);
  const resetTalents = useGameStore((s) => s.resetTalents);
  const setHeroSkin = useGameStore((s) => s.setHeroSkin);
  const setAllHeroSkins = useGameStore((s) => s.setAllHeroSkins);
  const equipItem = useGameStore((s) => s.equipItem);
  const unequipSlot = useGameStore((s) => s.unequipSlot);
  const salvageItem = useGameStore((s) => s.salvageItem);
  const bulkSalvageRarity = useGameStore((s) => s.bulkSalvageRarity);
  const bulkSalvageItems = useGameStore((s) => s.bulkSalvageItems);
  const toggleLockItem = useGameStore((s) => s.toggleLockItem);
  const updateAutoSalvage = useGameStore((s) => s.updateAutoSalvage);
  const craftStandard = useGameStore((s) => s.craftStandard);
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const startCombat = useGameStore((s) => s.startCombat);
  const resolveCombatVictoryOrDefeat = useGameStore(
    (s) => s.resolveCombatVictoryOrDefeat,
  );
  const exitCombat = useGameStore((s) => s.exitCombat);
  const evolveDungeonPath = useGameStore((s) => s.evolveDungeonPath);
  const exportSave = useGameStore((s) => s.exportSave);
  const importSave = useGameStore((s) => s.importSave);
  const resetSave = useGameStore((s) => s.resetSave);
  const refreshSaveSlots = useGameStore((s) => s.refreshSaveSlots);
  const saveNow = useGameStore((s) => s.saveNow);
  const switchSaveSlot = useGameStore((s) => s.switchSaveSlot);
  const copyActiveSaveToSlot = useGameStore((s) => s.copyActiveSaveToSlot);
  const deleteSaveSlot = useGameStore((s) => s.deleteSaveSlot);

  // Keep mobile screens awake during active combat and Auto-Play victory chaining
  // (held above ActiveCombatSession so floor-to-floor Auto-Play transitions never drop the lock).
  const keepScreenAwake =
    inCombat &&
    (lastCombatResult === null ||
      (lastCombatResult.outcome === 'victory' && save.party.autoPlay));
  useWakeLock(keepScreenAwake);

  // Live 1-second Idle ticker (pauses automatically during Active Combat)
  const activeIdleFloor = save.progression.activeIdleFloor;
  const vaultLevel = save.castle.vaultLevel;

  useEffect(() => {
    if (inCombat || activeIdleFloor < 1) return;

    let lastTickMs = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const rawDtSec = Math.max(0, (now - lastTickMs) / 1000);
      lastTickMs = now;
      const capSec = getOfflineCapHours(vaultLevel) * 3600;
      const clampedDtSec = Math.min(rawDtSec, capSec);
      if (clampedDtSec > 0) {
        tickIdle(clampedDtSec);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [inCombat, activeIdleFloor, vaultLevel, tickIdle]);

  // Immediate save persistence when hiding tab / backgrounding mobile PWA / closing window
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        persistNow();
      }
    };
    const handlePageHide = () => {
      persistNow();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [persistNow]);

  const [showIntro, setShowIntro] = useState(true);
  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
  }, []);
  const handleReplayIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  const handleClaimOffline = useCallback(() => {
    claimIdleLoot();
    dismissOfflineSummary();
  }, [claimIdleLoot, dismissOfflineSummary]);

  if (inCombat && activeCombatInput) {
    return (
      <ActiveCombatSession
        key={combatRunId}
        combatInput={activeCombatInput}
        save={save}
        result={lastCombatResult}
        showFloatingText={showFloatingText}
        onResolveResult={resolveCombatVictoryOrDefeat}
        onStartCombat={startCombat}
        onExitCombat={exitCombat}
        onEquipItem={equipItem}
        onSalvageItem={salvageItem}
        onSetCombatToggles={setCombatToggles}
        onSetCombatSpeed={setCombatSpeedMultiplier}
      />
    );
  }

  return (
    <>
      <div className="h-full w-full" inert={showIntro}>
        <AppShell
          save={save}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        >
          {activeTab === 'dungeon' && (
            <DungeonTab
              save={save}
              onStartCombat={startCombat}
              onEvolveDungeonPath={evolveDungeonPath}
              onSetActiveIdleFloor={setActiveIdleFloor}
              onClaimIdleLoot={claimIdleLoot}
              onToggleHeroInParty={toggleHeroInParty}
              onSwitchHeroBranch={switchHeroBranch}
              onSetHeroFormation={setHeroFormation}
              onSetPartyPotions={setPartyPotions}
              onSetCombatToggles={setCombatToggles}
            />
          )}

          {activeTab === 'party' && (
            <PartyTab
              save={save}
              selectedHeroId={selectedHeroId}
              onSelectHero={setSelectedHeroId}
              onToggleHeroInParty={toggleHeroInParty}
              onSwitchHeroBranch={switchHeroBranch}
              onAllocateTalent={allocateTalent}
              onDeallocateTalent={deallocateTalent}
              onResetTalents={resetTalents}
              onSetHeroSkin={setHeroSkin}
              onSetAllHeroSkins={setAllHeroSkins}
              onSavePartyPreset={savePartyPreset}
              onApplyPartyPreset={applyPartyPreset}
              onDeletePartyPreset={deletePartyPreset}
            />
          )}

          {activeTab === 'gear' && (
            <InventoryTab
              save={save}
              selectedHeroId={selectedHeroId}
              onSelectHero={setSelectedHeroId}
              onEquipItem={equipItem}
              onUnequipSlot={unequipSlot}
              onSalvageItem={salvageItem}
              onBulkSalvageRarity={bulkSalvageRarity}
              onBulkSalvageItems={bulkSalvageItems}
              onToggleLockItem={toggleLockItem}
              onUpdateAutoSalvage={updateAutoSalvage}
            />
          )}

          {activeTab === 'forge' && (
            <ForgeTab
              save={save}
              onCraftStandard={craftStandard}
              onEquipItem={equipItem}
              onSalvageItem={salvageItem}
            />
          )}

          {activeTab === 'castle' && (
            <CastleTab
              save={save}
              activeSaveSlot={activeSaveSlot}
              saveSlots={saveSlots}
              onSaveNow={saveNow}
              onSwitchSaveSlot={switchSaveSlot}
              onCopyActiveSaveToSlot={copyActiveSaveToSlot}
              onDeleteSaveSlot={deleteSaveSlot}
              onRefreshSaveSlots={refreshSaveSlots}
              onUpgradeBuilding={upgradeBuilding}
              onExportSave={exportSave}
              onImportSave={importSave}
              onResetSave={resetSave}
              showFloatingText={showFloatingText}
              onToggleFloatingText={toggleFloatingText}
              onReplayIntro={handleReplayIntro}
            />
          )}
        </AppShell>
      </div>

      {!showIntro && offlineSummary && (
        <OfflineSummaryModal
          summary={offlineSummary}
          onClaim={handleClaimOffline}
          onDismiss={dismissOfflineSummary}
        />
      )}

      {showIntro && <CastleIntroOverlay onComplete={handleIntroComplete} />}
    </>
  );
}

export default App;
