import { describe, it, expect } from 'vitest';
import {
  evaluateLandingStyle,
  generateSignalRelays,
  findNewSynergies,
  UPGRADE_SYNERGIES,
  generateThermalVents,
  predictBallisticTrajectory,
  dailySeedForDate,
} from '../scoring';
import { levelConfigFor, generateTerrain, terrainYAt } from '../levels';
import { UPGRADES } from '../upgrades';

describe('lander v13 scoring, relays & synergies', () => {
  it('awards S-rank PERFECT with BULLSEYE + FEATHER TOUCH + streak multiplier', () => {
    const res = evaluateLandingStyle({
      shipX: 250,
      padX1: 210,
      padX2: 290,
      impactSpeed: 14,
      speedTolerance: 60,
      fuelRatio: 0.65,
      streakBefore: 2,
    });
    expect(res.grade).toBe('S');
    expect(res.gradeLabel).toBe('PERFECT');
    expect(res.tags).toEqual(['BULLSEYE', 'FEATHER TOUCH', 'FUEL SAVER']);
    expect(res.nextStreak).toBe(3);
    expect(res.streakMult).toBeCloseTo(1.3, 2);
    expect(res.totalMult).toBeGreaterThan(2.0);
  });

  it('resets streak on a rough edge B-rank landing', () => {
    const res = evaluateLandingStyle({
      shipX: 288,
      padX1: 210,
      padX2: 290,
      impactSpeed: 56,
      speedTolerance: 60,
      fuelRatio: 0.12,
      streakBefore: 4,
    });
    expect(res.grade).toBe('B');
    expect(res.gradeLabel).toBe('ROUGH');
    expect(res.nextStreak).toBe(0);
    expect(res.streakMult).toBe(1.0);
  });

  it('generates deterministic signal relays on level 2+ and none on level 1', () => {
    const cfg0 = levelConfigFor(0, 'pilot');
    const t0 = generateTerrain(cfg0, 960, 560);
    expect(generateSignalRelays(cfg0, t0, 960, 560, 0)).toHaveLength(0);

    const cfg2 = levelConfigFor(2, 'pilot');
    const t2 = generateTerrain(cfg2, 960, 560);
    const a = generateSignalRelays(cfg2, t2, 960, 560, 2);
    const b = generateSignalRelays(cfg2, t2, 960, 560, 2);
    expect(a).toHaveLength(1);
    expect(a).toEqual(b);

    const cfg5 = levelConfigFor(5, 'pilot');
    const t5 = generateTerrain(cfg5, 960, 560);
    expect(generateSignalRelays(cfg5, t5, 960, 560, 5)).toHaveLength(2);
  });

  it('detects newly unlocked upgrade synergies without re-triggering and uses only valid UpgradeIds', () => {
    const validIds = new Set(UPGRADES.map((u) => u.id));
    for (const syn of UPGRADE_SYNERGIES) {
      expect(validIds.has(syn.requires[0])).toBe(true);
      expect(validIds.has(syn.requires[1])).toBe(true);
    }

    const unlocked = new Set<string>();
    const first = findNewSynergies(['spaghetti_engine', 'boost_thrusters'], unlocked);
    expect(first.map((s) => s.id)).toEqual(['carb_overload']);
    unlocked.add('carb_overload');
    const second = findNewSynergies(['spaghetti_engine', 'boost_thrusters'], unlocked);
    expect(second).toHaveLength(0);
    expect(UPGRADE_SYNERGIES.length).toBeGreaterThanOrEqual(6);
  });

  it('generates thermal vents on level 3+ clear of the landing pad and predicts ballistic impact', () => {
    const cfg1 = levelConfigFor(1, 'pilot');
    const t1 = generateTerrain(cfg1, 960, 560);
    expect(generateThermalVents(cfg1, t1, 960, 560, 1, (x) => terrainYAt(t1.points, x))).toHaveLength(0);

    const cfg3 = levelConfigFor(3, 'pilot');
    const t3 = generateTerrain(cfg3, 960, 560);
    const vents = generateThermalVents(cfg3, t3, 960, 560, 3, (x) => terrainYAt(t3.points, x));
    expect(vents).toHaveLength(1);
    expect(vents[0].liftAccel).toBeGreaterThan(40);

    const padMid = (t3.pad.xStart + t3.pad.xEnd) * 0.5;
    const preview = predictBallisticTrajectory({
      x: padMid,
      y: t3.pad.y - 60,
      vx: 0,
      vy: 30,
      ax: 0,
      ay: 40,
      terrain: t3,
      sampleGroundY: (x) => terrainYAt(t3.points, x),
    });
    expect(preview.hitsGround).toBe(true);
    expect(preview.onPad).toBe(true);
    expect(dailySeedForDate(new Date('2026-12-02T12:00:00Z'))).toBe(20261202);
  });
});
