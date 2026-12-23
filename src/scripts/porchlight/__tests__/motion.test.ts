import { describe, it, expect } from 'vitest';
import {
  CYCLE_SECONDS,
  REST_POSE,
  STILL_POSES,
  sampleMotion,
  poseChanged,
} from '../motion';

describe('Porchlight Motion System', () => {
  it('1. CYCLE_SECONDS is 45, sampleMotion wraps cleanly', () => {
    expect(CYCLE_SECONDS).toBe(45);
    expect(sampleMotion(0)).toEqual(REST_POSE);
    expect(sampleMotion(45)).toEqual(REST_POSE);
    expect(sampleMotion(-45)).toEqual(REST_POSE);
    expect(sampleMotion(90)).toEqual(REST_POSE);
  });

  it('2. Eyes lead head: at t=8.95s eyeX > 0.5 and headTilt < 0.1; at t=11.5s both are elevated', () => {
    const p1 = sampleMotion(8.95);
    expect(p1.eyeX).toBeGreaterThan(0.5);
    expect(p1.headTilt).toBeLessThan(0.1);

    const p2 = sampleMotion(11.5);
    expect(p2.eyeX).toBeGreaterThan(0.5);
    expect(p2.headTilt).toBeGreaterThan(0.5);
  });

  it('3. All quiet beats exist and stay bounded (|val| <= 1.01)', () => {
    const testTimes = [
      8.88,  // blink
      16.3,  // cat right ear flick
      24.0,  // torso settle / towel release
      31.2,  // curtain breeze
      32.9,  // cat left ear flick
      40.5,  // closing hold
      44.9,  // closing hold
    ];

    for (const t of testTimes) {
      const pose = sampleMotion(t);
      if (t >= 40.5 && t <= 44.9) {
        expect(pose).toEqual(REST_POSE);
      }
      for (const val of Object.values(pose)) {
        expect(Math.abs(val)).toBeLessThanOrEqual(1.01);
      }
    }
  });

  it('4. Long still holds: sample every 0.25s across [0, 45) and assert > 15% of samples match poseChanged(sample, prev, 0.004) === false (quiet study, no constant bobbing).', () => {
    const step = 0.25;
    let unchangedCount = 0;
    let totalSamples = 0;
    let prev = sampleMotion(0);

    for (let t = step; t < CYCLE_SECONDS; t += step) {
      const curr = sampleMotion(t);
      if (!poseChanged(curr, prev, 0.004)) {
        unchangedCount++;
      }
      prev = curr;
      totalSamples++;
    }

    const ratio = unchangedCount / totalSamples;
    expect(ratio).toBeGreaterThan(0.15);
  });

  it('5. STILL_POSES all have finite numeric values', () => {
    for (const [id, item] of Object.entries(STILL_POSES)) {
      expect(typeof item.time).toBe('number');
      expect(Number.isFinite(item.time)).toBe(true);
      for (const val of Object.values(item.pose)) {
        expect(typeof val).toBe('number');
        expect(Number.isFinite(val)).toBe(true);
      }
    }
  });
});
