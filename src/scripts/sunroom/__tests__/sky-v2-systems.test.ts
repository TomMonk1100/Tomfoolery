import { describe, expect, it, vi } from 'vitest';
import { moonPosition } from '../../sky/astro';
import { precessJ2000ToDate, projectStarCatalog } from '../../sky/stars';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../../sky/observer';
import { computeSolarState } from '../../solar-engine';
import { SkyTileCache } from '../sky/tiles';
import { QuietEventScheduler, FIELD_NOTES } from '../sky/events';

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
});
