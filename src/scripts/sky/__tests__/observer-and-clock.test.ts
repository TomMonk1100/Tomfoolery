import { describe, expect, it } from 'vitest';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  bearingAndDistance,
  formatLocalTime,
  getLocalDayBounds,
  resolveLocalWallTimeToUtcMs,
} from '../observer';
import { SceneClock } from '../scene-clock';
import {
  GEOGRAPHIC_REFERENCES,
  resolveReferenceBearing,
  resolveSceneCaption,
} from '../../sunroom/sky/landmarks';

describe('observer.ts — geographic bearings & DST-safe Chicago time', () => {
  it('reproduces all 5 published Spec §4 bearings within 0.2° and distances within 0.05 km', () => {
    const expected: Record<string, { bearing: number; distKm: number }> = {
      'stephens-courthouse': { bearing: 274.5, distKm: 0.212 },
      'burch-hotel': { bearing: 178.3, distKm: 0.053 },
      'us180-west-access': { bearing: 277.3, distKm: 10.57 },
      'paul-prater-landing': { bearing: 325.0, distKm: 8.44 },
      'lake-daniel': { bearing: 165.1, distKm: 12.36 },
    };

    for (const ref of GEOGRAPHIC_REFERENCES) {
      const res = resolveReferenceBearing(ref.featureId);
      expect(res).not.toBeNull();
      const target = expected[ref.featureId];
      expect(res!.coincident).toBe(false);
      expect(Math.abs(res!.bearingDeg! - target.bearing)).toBeLessThanOrEqual(0.2);
      expect(Math.abs(res!.distanceKm - target.distKm)).toBeLessThanOrEqual(0.05);
    }
  });

  it('flags coincident origin and target with null bearing', () => {
    const res = bearingAndDistance(BRECKENRIDGE_LAT, BRECKENRIDGE_LON, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    expect(res.coincident).toBe(true);
    expect(res.bearingDeg).toBeNull();
    expect(res.distanceKm).toBe(0);
  });

  it('handles 2026 DST spring-forward (23h), normal (24h), and fall-back (25h) days in America/Chicago', () => {
    const springDay = getLocalDayBounds(new Date('2026-03-08T18:00:00Z'));
    expect(springDay.dayKey).toBe('2026-03-08');
    expect(springDay.durationHours).toBe(23);
    expect(springDay.durationMinutes).toBe(1380);

    const summerDay = getLocalDayBounds(new Date('2026-06-21T18:00:00Z'));
    expect(summerDay.durationHours).toBe(24);
    expect(summerDay.durationMinutes).toBe(1440);

    const fallDay = getLocalDayBounds(new Date('2026-11-01T18:00:00Z'));
    expect(fallDay.dayKey).toBe('2026-11-01');
    expect(fallDay.durationHours).toBe(25);
    expect(fallDay.durationMinutes).toBe(1500);

    // Repeated wall time on Nov 1, 2026 at 1:30 AM yields two distinct UTC instants labeled CDT vs CST
    const first = resolveLocalWallTimeToUtcMs(2026, 11, 1, 1, 30, 0, 'America/Chicago', 'first');
    const second = resolveLocalWallTimeToUtcMs(2026, 11, 1, 1, 30, 0, 'America/Chicago', 'second');
    expect(second - first).toBe(3600_000);
    expect(formatLocalTime(first, { includeTz: true })).toContain('CDT');
    expect(formatLocalTime(second, { includeTz: true })).toContain('CST');

    // Spring-forward gap: 07:59 UTC (1:59 AM CST) -> 08:01 UTC (3:01 AM CDT)
    expect(formatLocalTime(Date.parse('2026-03-08T07:59:00Z'), { includeTz: true })).toBe('1:59 AM CST');
    expect(formatLocalTime(Date.parse('2026-03-08T08:01:00Z'), { includeTz: true })).toBe('3:01 AM CDT');

    // Non-existent 2:30 AM on March 8, 2026 advances FORWARD to post-transition 3:30 AM CDT (08:30 UTC)
    const gapResolved = resolveLocalWallTimeToUtcMs(2026, 3, 8, 2, 30, 0, 'America/Chicago');
    expect(gapResolved).toBe(Date.parse('2026-03-08T08:30:00Z'));
    expect(formatLocalTime(gapResolved, { includeTz: true })).toBe('3:30 AM CDT');
  });
});

describe('SceneClock — immutable snapshots & isolation', () => {
  it('separates astronomy UTC time from monotonic animTime, suppresses live weather in preview, and ignores sleep jumps', () => {
    let wall = Date.parse('2026-12-19T23:00:00Z');
    let mono = 1000;
    const clock = new SceneClock({ nowMs: () => wall, monoMs: () => mono });

    clock.setWeather({
      validAtMs: wall,
      fetchedAtMs: wall,
      source: 'open-meteo',
      cloudCover: 20,
      weatherCode: 1,
      windSpeedMph: 8,
      windDirectionDeg: 180,
      isStale: false,
    });

    const pose = { yawDeg: 270, pitchDeg: 5, zoom: 1 };
    const s1 = clock.snapshot(pose);
    expect(Object.isFrozen(s1)).toBe(true);
    expect(s1.isLiveDataAllowed).toBe(true);
    expect(s1.weather?.source).toBe('open-meteo');

    // Normal 50 ms frame step advances animTime
    clock.tick(8);
    mono += 50;
    clock.tick(8);
    const s2 = clock.snapshot(pose);
    expect(s2.animTimeSec).toBeCloseTo(0.05, 5);

    // Slow 2 fps settled cadence (500 ms delta) MUST still advance animTime (never freeze!)
    mono += 500;
    clock.tick(8);
    const sSlow = clock.snapshot(pose);
    expect(sSlow.animTimeSec).toBeCloseTo(0.55, 5);

    // 2-hour sleep gap clamps to 0 instead of fast-forwarding animations
    wall += 2 * 3600_000;
    mono += 2 * 3600_000;
    clock.tick(8);
    const s3 = clock.snapshot(pose);
    expect(s3.animTimeSec).toBeCloseTo(0.55, 5);
    expect(s3.utcMs).toBe(wall);

    // Preview with no forecast slice -> Light study, live weather suppressed
    const previewUtc = Date.parse('2026-06-21T18:38:00Z');
    clock.setPreviewInstant(previewUtc, false);
    const sPrev = clock.snapshot(pose);
    expect(sPrev.mode).toBe('light-study');
    expect(sPrev.weather).toBeNull();
    expect(sPrev.weatherAgeLabel).toBe('Light study');
    expect(sPrev.utcMs).toBe(previewUtc);

    // Pause holds preview instant; resume restores preview instant
    clock.pause();
    wall += 600_000;
    expect(clock.snapshot(pose).utcMs).toBe(previewUtc);
    clock.resume();
    expect(clock.snapshot(pose).mode).toBe('light-study');
    expect(clock.snapshot(pose).utcMs).toBe(previewUtc);

    // Return to live resumes actual wall clock
    clock.returnToLive();
    expect(clock.snapshot(pose).mode).toBe('live');
    expect(clock.snapshot(pose).utcMs).toBe(wall);
  });
});

describe('landmarks.ts — caption hysteresis & Overhead state', () => {
  it('reports Overhead above pitch 58° with hysteresis down to 50°', () => {
    expect(resolveSceneCaption('town', 274.5, 62, 'courthouse-west').isOverhead).toBe(true);
    expect(resolveSceneCaption('town', 274.5, 54, 'overhead').isOverhead).toBe(true);
    expect(resolveSceneCaption('town', 274.5, 45, 'overhead').isOverhead).toBe(false);
    expect(resolveSceneCaption('town', 318, 4, null).anchorId).toBe('hubbard-creek-nw');
    expect(resolveSceneCaption('town', 90, 4, null).anchorId).toBe('sunrise-road-east');
  });
});
