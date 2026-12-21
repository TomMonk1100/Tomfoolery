import { describe, expect, it } from 'vitest';
import { paintingFrame, clampWindowYaw, scheduledWindow, windowForAzimuth, WINDOW_CENTERS, WANDER_DWELL_MS } from '../sky/windows';

describe('Sky window navigation', () => {
  it('maps bearings to the closest panorama across north', () => {
    expect(WINDOW_CENTERS).toEqual({ ranch: 0, homestead: 90, town: 160, 'bridge-study': 270 });
    expect(windowForAzimuth(350)).toBe('ranch');
    expect(windowForAzimuth(92)).toBe('homestead');
    expect(windowForAzimuth(208)).toBe('town');
    expect(windowForAzimuth(242)).toBe('bridge-study'); // winter solstice sunset
    expect(windowForAzimuth(270)).toBe('bridge-study'); // equinox sunset
    expect(windowForAzimuth(298)).toBe('bridge-study'); // summer solstice sunset
    expect(windowForAzimuth(450)).toBe('homestead');
  });

  it('keeps the full horizontal field of view inside the panorama', () => {
    expect(clampWindowYaw('ranch', 30, 60)).toBe(30);
    expect(clampWindowYaw('ranch', 120, 60)).toBe(59.75);
    expect(clampWindowYaw('ranch', 240, 60)).toBe(300.25);
    expect(clampWindowYaw('bridge-study', 10, 60)).toBe(329.75);
    expect(clampWindowYaw('town', 250, 180)).toBe(160);
  });

  it('supports stay, timed wander and daylight schedules', () => {
    expect(scheduledWindow('stay', 0, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', 0, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', WANDER_DWELL_MS - 1, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', WANDER_DWELL_MS, 20, 14, 'town')).toBe('bridge-study');
    expect((['ranch', 'homestead', 'town', 'bridge-study'] as const).map((view) =>
      scheduledWindow('wander', WANDER_DWELL_MS, 20, 14, view)
    )).toEqual(['homestead', 'town', 'bridge-study', 'ranch']);
    expect(scheduledWindow('day', 0, -10, 5, 'town')).toBe('ranch');
    expect(scheduledWindow('day', 0, 2, 7, 'town')).toBe('homestead');
    expect(scheduledWindow('day', 0, 12, 9, 'town')).toBe('homestead');
    expect(scheduledWindow('day', 0, 22, 11, 'town')).toBe('town');
    expect(scheduledWindow('day', 0, 22, 14, 'town')).toBe('town');
    expect(scheduledWindow('day', 0, 8, 17, 'town')).toBe('bridge-study');
    expect(scheduledWindow('day', 0, -8, 19, 'town')).toBe('town');
    expect(scheduledWindow('day', 0, -20, 22, 'town')).toBe('ranch');
  });
});

describe('Fixed illustration framing', () => {
  it.each([[1280,720],[390,844],[3440,1440],[5120,1440]])('covers %i by %i without stretching', (w,h) => {
    // Match the stage's 265cqh upper bound for extra wide monitors.
    w = Math.min(w, 2.65 * h);
    const rect = paintingFrame(w,h);
    expect(rect.w / rect.h).toBeCloseTo(16/9);
    expect(rect.x).toBeLessThanOrEqual(0);
    expect(rect.y).toBeLessThanOrEqual(0);
    expect(rect.x+rect.w).toBeGreaterThanOrEqual(w);
    expect(rect.y+rect.h).toBeGreaterThanOrEqual(h);
    expect(rect.x+rect.w*.5).toBeCloseTo(w*.5);
    expect(rect.y+rect.h*.335).toBeGreaterThan(0);
    expect(rect.y+rect.h*.86).toBeLessThan(h);
  });
});

it.each([[375,812],[390,700],[1280,720],[2560,1080]])('keeps the B in the downtown crop at %i by %i', (w,h) => {
  const frame = paintingFrame(w,h,'town');
  expect(frame.x + frame.w * 1138/1672).toBeGreaterThan(0);
  expect(frame.x + frame.w * 1178/1672).toBeLessThan(w);
  expect(frame.y + frame.h * 140/940).toBeGreaterThan(0);
});
