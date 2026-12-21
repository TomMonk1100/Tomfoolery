import { describe, expect, it } from 'vitest';
import { touchdownAdvice } from '../ui/mission';
import { assessApproach, evaluateLanding } from '../landing';

const base = { vx: 0, vy: 0, angle: 0, onPad: true, speedTolerance: 10, angleTolerance: 0.2 };

describe('evaluateLanding', () => {
  it('uses combined speed, separate approach components, and wrapped attitude', () => {
    expect(evaluateLanding({ ...base, vy: 9.9 }).safe).toBe(true);
    expect(evaluateLanding({ ...base, vy: 10 }).reason).toBe('vertical-speed');
    expect(evaluateLanding({ ...base, vx: 10 }).reason).toBe('horizontal-speed');
    expect(evaluateLanding({ ...base, vx: 8, vy: 8 }).reason).toBe('combined-speed');
    expect(evaluateLanding({ ...base, angle: Math.PI * 2 - 0.1 }).safe).toBe(true);
    expect(evaluateLanding({ ...base, angle: 0.2 }).reason).toBe('tilt');
  });

  it('requires a pad and evaluates moving-pad contact relatively', () => {
    expect(evaluateLanding({ ...base, onPad: false }).reason).toBe('off-pad');
    expect(evaluateLanding({ ...base, vx: 42, vy: 12, padVelocity: { vx: 42, vy: 12 } }).safe).toBe(true);
  });
});

describe('approach and touchdown agreement', () => {
  const terrain = {
    pad: { xStart: 100, xEnd: 160, y: 200, vx: 20, baseX: 100, range: 50 },
    start: { xStart: -90, xEnd: -50, y: 205 },
    camps: [{
      xStart: 20, xEnd: 50, y: 205, crew: { name: 'Scout', kind: 'dog' as const },
      status: 'waiting' as const, board: 0, fuel: 0, visited: false,
    }],
  };
  const stats = { padBonus: 0, landingSpeedTol: 10, landingAngleTol: 0.2,
    stickyPadStacks: 0, slideLanding: 0, slideLandingMult: 2 };
  const ship = { x: 120, vx: 20, vy: 8, angle: 0 };

  it('rejects diagonal approaches even when each component passes', () => {
    expect(assessApproach(ship, terrain, stats).landing.safe).toBe(true);
    expect(assessApproach({ ...ship, vx: 28 }, terrain, stats).landing.reason).toBe('combined-speed');
  });

  it('keeps strict edges, widened pads and stationary camps distinct', () => {
    const edge = { ...ship, x: 100 };
    expect(assessApproach(edge, terrain, stats).landing.safe).toBe(false);
    expect(assessApproach(edge, terrain, { ...stats, padBonus: 2 }).landing.safe).toBe(true);
    const camp = assessApproach({ ...ship, x: 30, vx: 0 }, terrain, stats);
    expect(camp.camp).toBe(terrain.camps[0]);
    expect(camp.target).toBe(terrain.camps[0]);
    expect(camp.landing.safe).toBe(true);
  });

  it('explains the actual miss and corrects drift relative to the moving pad', () => {
    const advice = (x: number, vx: number) => touchdownAdvice(
      assessApproach({ ...ship, x, vx }, terrain, stats), x, stats.landingAngleTol
    ).next;
    expect(advice(92, 0)).toContain('left of the flags');
    expect(advice(170, 0)).toContain('right of the flags');
    expect(advice(120, 5)).toContain('Tilt right');
    expect(advice(120, 35)).toContain('Tilt left');
    expect(advice(120, 35)).toContain('17 u/s at contact');
  });

  it('combines sticky pads and skates only within the slide angle', () => {
    const fast = { ...ship, vy: 22 };
    const gear = { ...stats, stickyPadStacks: 1, slideLanding: 1 };
    expect(assessApproach(fast, terrain, gear).landing.safe).toBe(true);
    expect(assessApproach({ ...fast, angle: 0.11 }, terrain, gear).landing.safe).toBe(false);
  });
});
