import { describe, it, expect } from 'vitest';
import { projectPlanets, type PlanetId } from '../planets';

// Breckenridge, TX — the widget's default location.
const BRECKENRIDGE_LAT = 32.7557;
const BRECKENRIDGE_LON = -98.9023;

describe('projectPlanets', () => {
  it('returns all 5 naked-eye planets with valid coordinates, colors, distances, and magnitudes', () => {
    const date = new Date(Date.UTC(2026, 9, 15, 4, 0));
    const planets = projectPlanets(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);

    expect(planets).toHaveLength(5);

    const expectedIds: PlanetId[] = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'];
    expect(planets.map((p) => p.id)).toEqual(expectedIds);

    const expectedColors: Record<PlanetId, string> = {
      mercury: '#d8d2c7',
      venus: '#fff6dc',
      mars: '#f29b6e',
      jupiter: '#f7dfae',
      saturn: '#ebd494',
    };

    for (const p of planets) {
      expect(Number.isFinite(p.azimuth)).toBe(true);
      expect(p.azimuth).toBeGreaterThanOrEqual(0);
      expect(p.azimuth).toBeLessThan(360);

      expect(Number.isFinite(p.altitude)).toBe(true);
      expect(p.altitude).toBeGreaterThanOrEqual(-90);
      expect(p.altitude).toBeLessThanOrEqual(90);

      expect(Number.isFinite(p.distanceAu)).toBe(true);
      expect(p.distanceAu).toBeGreaterThan(0);

      expect(Number.isFinite(p.elongationDeg)).toBe(true);
      expect(p.elongationDeg).toBeGreaterThanOrEqual(0);
      expect(p.elongationDeg).toBeLessThanOrEqual(180);

      expect(Number.isFinite(p.magnitude)).toBe(true);
      expect(p.color).toBe(expectedColors[p.id]);
      expect(p.hasRings).toBe(p.id === 'saturn');
      expect(p.visibleAtNight).toBe(p.altitude > 1);
    }

    const venus = planets.find((p) => p.id === 'venus')!;
    const jupiter = planets.find((p) => p.id === 'jupiter')!;
    expect(venus.magnitude).toBeLessThan(-3);
    expect(jupiter.magnitude).toBeLessThan(-1.5);
    expect(venus.magnitude).toBeLessThan(jupiter.magnitude);
  });

  it('keeps Venus elongation <= 48 deg and Mercury elongation <= 29 deg across 12 sampled dates over a year', () => {
    const startMs = Date.UTC(2026, 0, 15, 0, 0);
    let maxVenusElong = 0;
    let maxMercuryElong = 0;

    for (let month = 0; month < 12; month++) {
      const date = new Date(startMs + month * 30.4 * 86400_000);
      const planets = projectPlanets(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      const venus = planets.find((p) => p.id === 'venus')!;
      const mercury = planets.find((p) => p.id === 'mercury')!;

      expect(venus.elongationDeg).toBeLessThanOrEqual(48);
      expect(mercury.elongationDeg).toBeLessThanOrEqual(29);

      maxVenusElong = Math.max(maxVenusElong, venus.elongationDeg);
      maxMercuryElong = Math.max(maxMercuryElong, mercury.elongationDeg);
    }

    // Confirm both inferior planets actually range well away from 0 during the year
    expect(maxVenusElong).toBeGreaterThan(20);
    expect(maxMercuryElong).toBeGreaterThan(15);
  });

  it('allows outer planets Mars, Jupiter, and Saturn to reach opposition (~180 deg elongation)', () => {
    // Sample every 5 days across ~2.2 years (800 days) so Mars (~780d synodic),
    // Jupiter (~399d), and Saturn (~378d) each pass through opposition.
    const startMs = Date.UTC(2026, 0, 1, 0, 0);
    const maxElong: Record<'mars' | 'jupiter' | 'saturn', number> = {
      mars: 0,
      jupiter: 0,
      saturn: 0,
    };

    for (let day = 0; day <= 800; day += 5) {
      const date = new Date(startMs + day * 86400_000);
      const planets = projectPlanets(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
      for (const id of ['mars', 'jupiter', 'saturn'] as const) {
        const p = planets.find((item) => item.id === id)!;
        maxElong[id] = Math.max(maxElong[id], p.elongationDeg);
      }
    }

    expect(maxElong.mars).toBeGreaterThan(170);
    expect(maxElong.jupiter).toBeGreaterThan(175);
    expect(maxElong.saturn).toBeGreaterThan(175);
  });

  it('moves a planet westward across the Breckenridge sky over 4 hours due to Earth rotation', () => {
    // Find a time on 2026-10-04 when Saturn (near opposition) is well above the eastern/southeastern horizon,
    // then verify 4 hours later it has moved westward (higher azimuth clockwise from North).
    const baseMs = Date.UTC(2026, 9, 4, 0, 0);
    let startDate: Date | null = null;

    for (let h = 0; h < 24; h++) {
      const candidate = new Date(baseMs + h * 3600_000);
      const saturn = projectPlanets(candidate, BRECKENRIDGE_LAT, BRECKENRIDGE_LON).find(
        (p) => p.id === 'saturn'
      )!;
      if (saturn.altitude > 10 && saturn.azimuth >= 90 && saturn.azimuth <= 140) {
        startDate = candidate;
        break;
      }
    }

    expect(startDate).not.toBeNull();
    const t0 = startDate!;
    const t4 = new Date(t0.valueOf() + 4 * 3600_000);

    const s0 = projectPlanets(t0, BRECKENRIDGE_LAT, BRECKENRIDGE_LON).find((p) => p.id === 'saturn')!;
    const s4 = projectPlanets(t4, BRECKENRIDGE_LAT, BRECKENRIDGE_LON).find((p) => p.id === 'saturn')!;

    // Rising in the ESE (~90-140 deg) -> 4h later transiting toward SSW/SW (> 150 deg, < 260 deg)
    expect(s4.azimuth).toBeGreaterThan(s0.azimuth + 35);
    expect(s4.azimuth).toBeLessThan(260);
    expect(s4.altitude).toBeGreaterThan(10);
  });
});
