import { describe, expect, it } from 'vitest';
import {
  DUNGEON_ZONE_LIST,
  getDungeonZoneForFloor,
  getDungeonZoneForWingName,
  getFloorDepthInfo,
  resolveDungeonZone,
} from '../src/data/dungeonZones';

describe('Descending 10-floor Dungeon Zone registry', () => {
  it('defines 5 distinct 10-level zones with unique banners, arenas, and torch anchors', () => {
    expect(DUNGEON_ZONE_LIST).toHaveLength(5);

    const banners = new Set(DUNGEON_ZONE_LIST.map((z) => z.bannerSrc));
    const arenas = new Set(DUNGEON_ZONE_LIST.map((z) => z.arenaFloorSrc));
    expect(banners.size).toBe(5);
    expect(arenas.size).toBe(5);

    for (const zone of DUNGEON_ZONE_LIST) {
      expect(zone.arena.torchAnchors.length).toBeGreaterThanOrEqual(8);
      for (const anchor of zone.arena.torchAnchors) {
        expect(anchor.u).toBeGreaterThan(0);
        expect(anchor.u).toBeLessThan(1);
        expect(anchor.v).toBeGreaterThan(0);
        expect(anchor.v).toBeLessThan(1);
      }
    }
  });

  it('cycles zones cleanly every 10 floors and increases depth monotonically', () => {
    expect(getDungeonZoneForFloor(1).id).toBe('catacombs');
    expect(getDungeonZoneForFloor(10).id).toBe('catacombs');
    expect(getDungeonZoneForFloor(11).id).toBe('garrison');
    expect(getDungeonZoneForFloor(20).id).toBe('garrison');
    expect(getDungeonZoneForFloor(21).id).toBe('arcane_spire');
    expect(getDungeonZoneForFloor(30).id).toBe('arcane_spire');
    expect(getDungeonZoneForFloor(31).id).toBe('blood_crypt');
    expect(getDungeonZoneForFloor(40).id).toBe('blood_crypt');
    expect(getDungeonZoneForFloor(41).id).toBe('obsidian_keep');
    expect(getDungeonZoneForFloor(50).id).toBe('obsidian_keep');
    expect(getDungeonZoneForFloor(51).id).toBe('catacombs');

    let prevDepth = 0;
    for (const floor of [1, 5, 10, 11, 21, 31, 41, 50, 51, 61]) {
      const info = getFloorDepthInfo(floor);
      expect(info.depthMeters).toBeGreaterThan(prevDepth);
      prevDepth = info.depthMeters;
    }

    const f25 = getFloorDepthInfo(25);
    expect(f25.zoneTier).toBe(3);
    expect(f25.stepInZone).toBe(5);
    expect(f25.zoneStartFloor).toBe(21);
    expect(f25.zoneEndFloor).toBe(30);
    expect(f25.depthBadgeLabel).toContain('DEPTH III');
  });

  it('resolves zones from floor first and falls back to wingName', () => {
    expect(resolveDungeonZone(35, 'Welcome Back!').id).toBe('blood_crypt');
    expect(resolveDungeonZone(undefined, 'Arcane Spire II').id).toBe(
      'arcane_spire',
    );
    expect(getDungeonZoneForWingName('Obsidian Keep III').id).toBe(
      'obsidian_keep',
    );
  });
});
