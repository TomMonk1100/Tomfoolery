import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  FALLBACK_SATELLITES,
  propagateSatellite,
  isSatelliteSunlit,
  getActiveSatelliteTracks,
  findUpcomingVisiblePasses,
  loadSatelliteCatalog,
} from '../satellites';
import {
  BRIGHT_STARS,
  CONSTELLATIONS,
  bvToStarColor,
  projectStarCatalog,
} from '../stars';

const BRECKENRIDGE_LAT = 32.7557;
const BRECKENRIDGE_LON = -98.9023;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('propagateSatellite', () => {
  const iss = FALLBACK_SATELLITES.find((s) => s.id === 25544)!;

  it('produces valid azimuth, elevation, and realistic LEO altitude (~380-440 km) for ISS', () => {
    const t0 = new Date(iss.epoch);
    const prop = propagateSatellite(iss, t0, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);

    expect(prop.azimuth).toBeGreaterThanOrEqual(0);
    expect(prop.azimuth).toBeLessThan(360);
    expect(prop.elevation).toBeGreaterThanOrEqual(-90);
    expect(prop.elevation).toBeLessThanOrEqual(90);
    expect(prop.altitudeKm).toBeGreaterThan(380);
    expect(prop.altitudeKm).toBeLessThan(440);
    expect(prop.rangeKm).toBeGreaterThan(380);
  });

  it('advances ~360 deg in ECI orbital longitude over ~92.9 minutes (one ISS orbit)', () => {
    const t0 = new Date(iss.epoch);
    const periodMinutes = 1440 / iss.meanMotion; // ~92.90 min
    expect(periodMinutes).toBeGreaterThan(91);
    expect(periodMinutes).toBeLessThan(94);

    const p0 = propagateSatellite(iss, t0, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
    const pHalf = propagateSatellite(
      iss,
      new Date(t0.valueOf() + (periodMinutes * 60_000) / 2),
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON
    );
    const pFull = propagateSatellite(
      iss,
      new Date(t0.valueOf() + periodMinutes * 60_000),
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON
    );

    const norm = (v: readonly [number, number, number]) =>
      Math.hypot(v[0], v[1], v[2]);
    const dot = (
      a: readonly [number, number, number],
      b: readonly [number, number, number]
    ) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    // Half orbit later -> roughly opposite side of Earth (~180 deg apart in ECI)
    const cosHalf = dot(p0.eciKm, pHalf.eciKm) / (norm(p0.eciKm) * norm(pHalf.eciKm));
    expect(cosHalf).toBeLessThan(-0.98);

    // Full orbit later -> returns within ~2 deg in ECI (small J2 RAAN precession)
    const cosFull = dot(p0.eciKm, pFull.eciKm) / (norm(p0.eciKm) * norm(pFull.eciKm));
    expect(cosFull).toBeGreaterThan(0.995);
  });
});

describe('isSatelliteSunlit', () => {
  it('returns true on the sunward side of Earth and false deep inside Earth umbra', () => {
    // At ~Dec 21 (winter solstice), Sun is near RA ~ 18h (x ~ 0, y ~ -cos(23.4), z ~ -sin(23.4))
    // Use an equinox date (2026-03-20T12:00:00Z) where Sun is near +X_eci (RA ~ 0h, Dec ~ 0)
    const equinox = new Date('2026-03-20T12:00:00Z');
    const rLeo = 6800; // km (~422 km altitude)

    // Sunward side (+X): clearly sunlit
    expect(isSatelliteSunlit([rLeo, 0, 0], equinox)).toBe(true);
    // Terminator / high polar outside shadow cylinder: sunlit
    expect(isSatelliteSunlit([0, 0, rLeo], equinox)).toBe(true);
    // Deep inside night-side cylindrical umbra (-X): eclipsed
    expect(isSatelliteSunlit([-rLeo, 0, 0], equinox)).toBe(false);
    // Night side (-X) but well outside RE cylinder (|y| > 6378.137): sunlit
    expect(isSatelliteSunlit([-4000, 7000, 0], equinox)).toBe(true);
  });
});

describe('findUpcomingVisiblePasses & getActiveSatelliteTracks', () => {
  it('finds valid visible passes over 24h in Breckenridge using FALLBACK_SATELLITES', () => {
    expect(FALLBACK_SATELLITES.length).toBeGreaterThanOrEqual(22);

    const start = new Date('2026-11-30T18:00:00Z');
    const passes = findUpcomingVisiblePasses(
      FALLBACK_SATELLITES,
      start,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 24, minPeakAlt: 12 }
    );

    expect(passes.length).toBeGreaterThan(0);

    const darkPasses = passes.filter((p) => !p.daylight);
    expect(darkPasses.length).toBeGreaterThan(0);

    for (const pass of passes) {
      expect(pass.peakAlt).toBeGreaterThanOrEqual(12);
      expect(pass.riseTime.valueOf()).toBeLessThan(pass.peakTime.valueOf());
      expect(pass.peakTime.valueOf()).toBeLessThan(pass.setTime.valueOf());
      expect(pass.points.length).toBeGreaterThan(0);
    }
  });

  it('builds active satellite tracks around an active pass timestamp', () => {
    const start = new Date('2026-11-30T18:00:00Z');
    const passes = findUpcomingVisiblePasses(
      FALLBACK_SATELLITES,
      start,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON,
      { hoursAhead: 24, minPeakAlt: 12 }
    );
    const firstPass = passes[0];
    const tracks = getActiveSatelliteTracks(
      FALLBACK_SATELLITES,
      firstPass.peakTime,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON
    );

    expect(tracks.some((t) => t.sat.id === firstPass.sat.id)).toBe(true);
    const matched = tracks.find((t) => t.sat.id === firstPass.sat.id)!;
    expect(matched.isAboveHorizon).toBe(true);
    expect(matched.points.length).toBeGreaterThan(2);
  });

  it('finds dark twilight/night passes across multiple seasons with FALLBACK_SATELLITES', () => {
    for (const iso of ['2026-03-20T12:00:00Z', '2026-07-26T12:00:00Z', '2027-02-15T12:00:00Z']) {
      const passes = findUpcomingVisiblePasses(
        FALLBACK_SATELLITES,
        new Date(iso),
        BRECKENRIDGE_LAT,
        BRECKENRIDGE_LON,
        { hoursAhead: 24, minPeakAlt: 12 }
      );
      expect(passes.some((p) => !p.daylight)).toBe(true);
    }
  });
});

describe('loadSatelliteCatalog', () => {
  it('falls back cleanly to FALLBACK_SATELLITES when network fetches fail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const state = await loadSatelliteCatalog();
    expect(state.source).toBe('fallback');
    expect(state.satellites.length).toBe(FALLBACK_SATELLITES.length);
    expect(state.satellites.some((s) => s.id === 25544)).toBe(true);
  });
});

describe('stars & constellations catalog', () => {
  it('contains ~140 unique Hipparcos stars and 7 valid constellations', () => {
    expect(BRIGHT_STARS.length).toBeGreaterThanOrEqual(135);
    expect(BRIGHT_STARS.length).toBeLessThanOrEqual(155);

    const ids = new Set(BRIGHT_STARS.map((s) => s.id));
    expect(ids.size).toBe(BRIGHT_STARS.length);
    expect(CONSTELLATIONS).toHaveLength(7);

    for (const c of CONSTELLATIONS) {
      for (const [a, b] of c.edges) {
        expect(ids.has(a)).toBe(true);
        expect(ids.has(b)).toBe(true);
      }
    }
  });

  it('maps B-V indices to blue-white for hot stars and warm gold-orange for cool giants', () => {
    const rigelColor = bvToStarColor(-0.03);
    const vegaColor = bvToStarColor(0.0);
    const betelgeuseColor = bvToStarColor(1.85);

    expect(rigelColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(vegaColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(betelgeuseColor).toMatch(/^#[0-9a-f]{6}$/);

    // Rigel blue channel > red channel; Betelgeuse red channel > blue channel
    const parseRgb = (hex: string) => [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16),
    ];
    const [rR, , bR] = parseRgb(rigelColor);
    const [rB, , bB] = parseRgb(betelgeuseColor);
    expect(bR).toBeGreaterThan(rR);
    expect(rB).toBeGreaterThan(bB);
  });

  it('places Polaris near north (az within +-3 deg of 0/360) and altitude within +-2 deg of 32.76 at Breckenridge midnight', () => {
    // 06:00 UTC is local midnight CST in Breckenridge, TX
    const midnightBreckenridge = new Date('2026-11-30T06:00:00Z');
    const { stars, constellations } = projectStarCatalog(
      midnightBreckenridge,
      BRECKENRIDGE_LAT,
      BRECKENRIDGE_LON
    );

    expect(stars.length).toBe(BRIGHT_STARS.length);
    expect(constellations).toHaveLength(7);

    const polaris = stars.find((s) => s.name === 'Polaris');
    expect(polaris).toBeDefined();

    const azDistFromNorth = Math.min(
      polaris!.azimuth,
      360 - polaris!.azimuth
    );
    expect(azDistFromNorth).toBeLessThanOrEqual(3);
    expect(Math.abs(polaris!.altitude - BRECKENRIDGE_LAT)).toBeLessThanOrEqual(2);
  });
});
