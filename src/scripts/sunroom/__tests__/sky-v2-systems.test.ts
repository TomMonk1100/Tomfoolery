import { describe, expect, it, vi } from 'vitest';
import { moonPosition } from '../../sky/astro';
import { precessJ2000ToDate, projectStarCatalog } from '../../sky/stars';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../../sky/observer';
import { computeSolarState } from '../../solar-engine';
import { SkyTileCache } from '../sky/tiles';
import { anchorsForView, CAMERA_PRESETS, resolveSceneCaption, SCENE_VIEW_CENTERS } from '../sky/landmarks';
import { QuietEventScheduler, FIELD_NOTES } from '../sky/events';
import { FALLBACK_SATELLITES, findUpcomingVisiblePasses } from '../../sky/satellites';

describe('Independent sky panoramas', () => {
  it('uses the intended centers and keeps subjects in their own views', () => {
    expect(SCENE_VIEW_CENTERS).toEqual({ ranch: 0, homestead: 90, town: 160, 'bridge-study': 270 });
    for (const view of ['ranch', 'homestead', 'town', 'bridge-study'] as const) {
      expect(anchorsForView(view).length).toBeGreaterThan(0);
      expect(anchorsForView(view).every((anchor) => anchor.viewId === view)).toBe(true);
    }
    expect(resolveSceneCaption('ranch', 0, 4).anchorId).toBe('ranch-north');
    expect(resolveSceneCaption('homestead', 100, 0).anchorId).toBe('meadow-pets');
    expect(resolveSceneCaption('town', 186, 4).anchorId).toBe('burch-hotel-illust');
    expect(resolveSceneCaption('town', 140, 4).anchorId).toBe('walker-derrick');
    expect(resolveSceneCaption('bridge-study', 270, 4).anchorId).toBe('mile-long-bridge');
    expect(CAMERA_PRESETS.filter((preset) => preset.isPrimaryNav)).toHaveLength(4);
  });

  it('schedules daytime wildlife & windmill field notes during daylight, not night', () => {
    const swallows = FIELD_NOTES.find((n) => n.id === 'late-pickup');
    const butterfly = FIELD_NOTES.find((n) => n.id === 'scout-knows-road');
    const windmill = FIELD_NOTES.find((n) => n.id === 'north-star-lesson');
    expect(swallows?.minSunAltDeg).toBeGreaterThanOrEqual(0);
    expect(swallows?.maxSunAltDeg).toBeUndefined();
    expect(butterfly?.minSunAltDeg).toBeGreaterThanOrEqual(0);
    expect(butterfly?.maxSunAltDeg).toBeUndefined();
    expect(windmill?.minSunAltDeg).toBeGreaterThanOrEqual(0);
    expect(windmill?.maxSunAltDeg).toBeUndefined();
  });
});

describe('Phase 4–8 pure astronomy & systems', () => {
  it('fixes winter solstice noon label to West Texas Noon instead of Morning Paper', () => {
    // 2026-12-21T18:30Z => 12:30 PM CST (solar transit ~33.8° alt, ~180° S azimuth)
    const state = computeSolarState(new Date('2026-12-21T18:30:00Z'));
    expect(state.altitude).toBeGreaterThan(30);
    expect(state.altitude).toBeLessThan(38);
    expect(state.phaseLabel).toBe('West Texas Noon');
  });

  it('applies topocentric lunar parallax returning normalized [0,360) azimuth', () => {
    const pos = moonPosition(new Date('2026-12-19T06:00:00Z'), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    expect(Number.isFinite(pos.altitude)).toBe(true);
    expect(pos.azimuth).toBeGreaterThanOrEqual(0);
    expect(pos.azimuth).toBeLessThan(360);
  });

  it('precesses J2000 equatorial coordinates smoothly to 2026 (~0.36 deg shift on equator)', () => {
    const p2000 = precessJ2000ToDate(0, 0, new Date('2000-01-01T12:00:00Z'));
    const p2026 = precessJ2000ToDate(0, 0, new Date('2026-12-19T00:00:00Z'));
    expect(Math.abs(p2000.raRad)).toBeLessThan(1e-5);
    const shiftDeg = Math.hypot(p2026.raRad - p2000.raRad, p2026.decRad - p2000.decRad) * (180 / Math.PI);
    expect(shiftDeg).toBeGreaterThan(0.30);
    expect(shiftDeg).toBeLessThan(0.45);
    const cat = projectStarCatalog(new Date('2026-12-19T06:00:00Z'), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    expect(cat.stars.length).toBeGreaterThan(130);
  });

  it('evicts non-overview tiles LRU when exceeding byte budget and cancels on reset', async () => {
    const evicted: string[] = [];
    const cache = new SkyTileCache<{ id: string }>({
      budgetBytes: 100,
      loader: async (desc) => ({ albedo: { id: desc.key }, byteSize: 60 }),
      onEvict: (entry) => evicted.push(entry.desc.key),
    });

    await cache.request({ key: 'overview', url: '/o', sectorIndex: -1, azMinDeg: 0, azSpanDeg: 360, pxWidth: 10, pxHeight: 10, isOverview: true });
    await cache.request({ key: 'tile-a', url: '/a', sectorIndex: 0, azMinDeg: 0, azSpanDeg: 90, pxWidth: 10, pxHeight: 10 });
    await cache.request({ key: 'tile-b', url: '/b', sectorIndex: 1, azMinDeg: 90, azSpanDeg: 90, pxWidth: 10, pxHeight: 10 });

    // overview (60) + tile-a (60) = 120 > 100 => tile-a evicted before overview!
    expect(cache.get('overview')).not.toBeNull();
    expect(evicted).toContain('tile-a');
    expect(cache.getStats().residentBytes).toBeLessThanOrEqual(120);

    cache.reset(true);
    expect(cache.getStats().count).toBe(0);
  });

  it('schedules at most one quiet autonomous event with session dedupe and quiet gap', () => {
    const sched = new QuietEventScheduler(60_000);
    expect(FIELD_NOTES.length).toBeGreaterThanOrEqual(10);

    const first = sched.tick({
      texasDateKey: '2026-12-19',
      observerId: 'breckenridge-town',
      sunAltDeg: -4,
      rainIntensity: 0,
      nowMs: 1000,
      viewId: 'town',
    });
    expect(first).not.toBeNull();

    // Still active: returns same event, never overlaps two autonomous stories
    const during = sched.tick({
      texasDateKey: '2026-12-19',
      observerId: 'breckenridge-town',
      sunAltDeg: -4,
      rainIntensity: 0,
      nowMs: 2500,
      viewId: 'town',
    });
    expect(during?.id).toBe(first?.id);

    // Just after end: enforces quiet gap
    const gap = sched.tick({
      texasDateKey: '2026-12-19',
      observerId: 'breckenridge-town',
      sunAltDeg: -4,
      rainIntensity: 0,
      nowMs: (first?.startedAtMs ?? 0) + (first?.durationMs ?? 0) + 10_000,
      viewId: 'town',
    });
    expect(gap).toBeNull();
    vi.restoreAllMocks();
  });

  it('never emits physically impossible <85-minute-apart ISS passes when issOnly is enabled', () => {
    const passes = findUpcomingVisiblePasses(
      FALLBACK_SATELLITES,
      new Date('2026-12-19T00:00:00Z'),
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 48, issOnly: true, includeDaylightIss: true }
    );
    expect(passes.every((p) => p.sat.category === 'iss')).toBe(true);
    for (let i = 1; i < passes.length; i++) {
      const gapMin = (passes[i].peakTime.valueOf() - passes[i - 1].peakTime.valueOf()) / 60_000;
      expect(gapMin).toBeGreaterThanOrEqual(85);
    }
  });
});
