import { expect, it } from 'vitest';
import { CloudDrift } from '../sky/cloud-drift';

it('turns clouds without rotating hours of accumulated travel', () => {
  const drift = new CloudDrift();
  drift.advance(0, 0, false);
  drift.advance(7200, 0, false);
  drift.advance(7200.1, Math.PI / 2, false);
  expect(drift.z).toBeCloseTo(-7200.1, 3);
  expect(drift.x).toBeLessThan(0);
  expect(Math.abs(drift.x)).toBeLessThan(.01);
});

it('does not catch up after a reduced motion interval', () => {
  const drift = new CloudDrift();
  drift.advance(0, 0, false);
  drift.advance(300, Math.PI, true);
  expect(drift.z).toBe(0);
  drift.advance(300.1, 0, false);
  expect(drift.z).toBeCloseTo(-.1);
});
