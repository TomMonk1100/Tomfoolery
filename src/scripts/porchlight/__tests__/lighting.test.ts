import { describe, it, expect } from 'vitest';
import { resolveFixture, projectWindow, projectPropShadow, LIGHT_FIXTURES } from '../lighting';
import { frame } from '../composition';

describe('Porchlight Lighting & Composition', () => {
  it('verifies resolveFixture properties across all 5 fixtures', () => {
    const dusk = resolveFixture('dusk');
    const dawn = resolveFixture('dawn');
    const noon = resolveFixture('noon');
    const afternoon = resolveFixture('afternoon');
    const night = resolveFixture('night');

    // 1. dusk matches STUDY.time with sun.altitude in (0, 20), sunStrength === 1, nightWeight === 0
    expect(dusk.time).toBe(LIGHT_FIXTURES.dusk);
    expect(dusk.sun.altitude).toBeGreaterThan(0);
    expect(dusk.sun.altitude).toBeLessThan(20);
    expect(dusk.sunStrength).toBe(1);
    expect(dusk.nightWeight).toBe(0);

    // 2. dawn has sun.azimuth < 120, dawnWeight > 0.5, and distinct floorShear from dusk
    expect(dawn.sun.azimuth).toBeLessThan(120);
    expect(dawn.dawnWeight).toBeGreaterThan(0.5);
    expect(dawn.floorShear).not.toBe(dusk.floorShear);

    // 3. night has sun.altitude < 0, sunStrength === 0, nightWeight === 1, lampStrength === 1, moonStrength > 0.5
    expect(night.sun.altitude).toBeLessThan(0);
    expect(night.sunStrength).toBe(0);
    expect(night.nightWeight).toBe(1);
    expect(night.lampStrength).toBe(1);
    expect(night.moonStrength).toBeGreaterThan(0.5);

    // 4. All numeric fields across all 5 fixtures are finite
    const fixtures = [dusk, dawn, noon, afternoon, night];
    for (const f of fixtures) {
      expect(Number.isFinite(f.sun.altitude)).toBe(true);
      expect(Number.isFinite(f.sun.azimuth)).toBe(true);
      expect(Number.isFinite(f.sunStrength)).toBe(true);
      expect(Number.isFinite(f.nightWeight)).toBe(true);
      expect(Number.isFinite(f.dawnWeight)).toBe(true);
      expect(Number.isFinite(f.duskWeight)).toBe(true);
      expect(Number.isFinite(f.lampStrength)).toBe(true);
      expect(Number.isFinite(f.moonStrength)).toBe(true);
      expect(Number.isFinite(f.floorReach)).toBe(true);
      expect(Number.isFinite(f.floorShear)).toBe(true);
    }
  });

  it('verifies projectWindow changes quad/mullions while frame remains identical', () => {
    const dusk = resolveFixture('dusk');
    const dawn = resolveFixture('dawn');
    const noon = resolveFixture('noon');

    const winDusk = projectWindow(dusk);
    const winDawn = projectWindow(dawn);
    const winNoon = projectWindow(noon);

    expect(winDusk.quad).not.toEqual(winDawn.quad);
    expect(winDusk.mullions).not.toEqual(winNoon.mullions);

    const f1 = frame(1600, 900);
    const f2 = frame(360, 420);
    expect(frame(1600, 900)).toEqual(f1);
    expect(frame(360, 420)).toEqual(f2);
  });

  it('verifies projectPropShadow shifts polygon and center correctly with offset', () => {
    const dusk = resolveFixture('dusk');
    const dawn = resolveFixture('dawn');
    const night = resolveFixture('night');

    const footprint = { cx: 500, cy: 700, rx: 30, ry: 20, height: 50 };
    const offset = { x: 64, y: -18 };

    const base = projectPropShadow(footprint, dusk, { x: 0, y: 0 });
    const shifted = projectPropShadow(footprint, dusk, offset);

    expect(shifted.cx).toBeCloseTo(base.cx + offset.x, 1);
    expect(shifted.cy).toBeCloseTo(base.cy + offset.y, 1);
    expect(shifted.polygon[0].x).toBeCloseTo(base.polygon[0].x + offset.x, 1);
    expect(shifted.polygon[0].y).toBeCloseTo(base.polygon[0].y + offset.y, 1);

    const sDusk = projectPropShadow(footprint, dusk);
    const sDawn = projectPropShadow(footprint, dawn);
    const sNight = projectPropShadow(footprint, night);

    expect(sDusk.cx).not.toEqual(sDawn.cx);
    expect(sDawn.cx).not.toEqual(sNight.cx);
  });
});
