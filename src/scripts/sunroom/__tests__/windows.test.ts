import { describe, expect, it } from 'vitest';
import { clampWindowYaw, scheduledWindow, windowForAzimuth, WINDOW_CENTERS, WANDER_DWELL_MS } from '../sky/windows';

describe('Sky window navigation', () => {
  it('maps bearings to the closest panorama across north', () => {
    expect(WINDOW_CENTERS).toEqual({ ranch: 0, homestead: 90, town: 212, 'bridge-study': 290 });
    expect(windowForAzimuth(350)).toBe('ranch');
    expect(windowForAzimuth(92)).toBe('homestead');
    expect(windowForAzimuth(208)).toBe('town');
    expect(windowForAzimuth(290)).toBe('bridge-study');
    expect(windowForAzimuth(450)).toBe('homestead');
  });

  it('keeps the full horizontal field of view inside the panorama', () => {
    expect(clampWindowYaw('ranch', 30, 60)).toBe(30);
    expect(clampWindowYaw('ranch', 120, 60)).toBe(59.75);
    expect(clampWindowYaw('ranch', 240, 60)).toBe(300.25);
    expect(clampWindowYaw('bridge-study', 10, 60)).toBe(349.75);
    expect(clampWindowYaw('town', 250, 180)).toBe(212);
  });

  it('supports stay, timed wander and daylight schedules', () => {
    expect(scheduledWindow('stay', 0, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', 0, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', WANDER_DWELL_MS - 1, 20, 14, 'town')).toBe('town');
    expect(scheduledWindow('wander', WANDER_DWELL_MS, 20, 14, 'town')).toBe('bridge-study');
    expect((['ranch', 'homestead', 'town', 'bridge-study'] as const).map((view) =>
      scheduledWindow('wander', WANDER_DWELL_MS, 20, 14, view)
    )).toEqual(['homestead', 'town', 'bridge-study', 'ranch']);
    expect(scheduledWindow('day', 0, 2, 8, 'town')).toBe('ranch');
    expect(scheduledWindow('day', 0, 12, 10, 'town')).toBe('homestead');
    expect(scheduledWindow('day', 0, 22, 14, 'town')).toBe('town');
    expect(scheduledWindow('day', 0, 8, 17, 'town')).toBe('bridge-study');
    expect(scheduledWindow('day', 0, -8, 19, 'town')).toBe('town');
    expect(scheduledWindow('day', 0, -20, 22, 'town')).toBe('ranch');
  });
});
