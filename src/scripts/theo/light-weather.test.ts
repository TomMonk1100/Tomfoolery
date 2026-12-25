import { describe, expect, it, vi } from 'vitest';
import { lightAt, townHour } from './light.js';
import { makeWeather, outside } from './weather.js';

const BASE_DAY = new Date('2026-12-25T18:00:00Z');
const RGB_KEYS = ['sun', 'sky', 'gnd', 'top', 'mid', 'low', 'cloud', 'rim'] as const;

const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function makeMockRoom() {
  const flashes: number[] = [];
  return {
    flashes,
    windows: {
      back: { x0: -2, x1: 2, y0: 1, y1: 3.5 },
      left: { z0: -2, z1: 2, y0: 1, y1: 3.5 },
    },
    group: { add: vi.fn() },
    flash(v: number) {
      flashes.push(v);
    },
  };
}

function makeMockSound() {
  return {
    play: vi.fn(),
    rain: vi.fn(),
  };
}

describe('lightAt()', () => {
  it('computes finite linear RGB, sun altitude ordering, lamp state, and midnight rim luminance on 2026-12-25', () => {
    const hours = [7.9, 13, 17.1, 18.1, 21.5] as const;
    const states: any[] = hours.map((h) => lightAt(townHour(BASE_DAY, h)));
    const [morning, noon, sunset, blueHour, midnight] = states;

    for (const s of states) {
      for (const k of RGB_KEYS) {
        expect(s[k]).toHaveLength(3);
        for (const ch of s[k]) {
          expect(Number.isFinite(ch)).toBe(true);
          expect(ch).toBeGreaterThanOrEqual(0);
          expect(ch).toBeLessThanOrEqual(2);
        }
      }
      expect(Number.isFinite(s.si)).toBe(true);
      expect(Number.isFinite(s.hi)).toBe(true);
      expect(Number.isFinite(s.lamp)).toBe(true);
    }

    expect(noon.alt).toBeGreaterThan(morning.alt);
    expect(noon.alt).toBeGreaterThan(sunset.alt);
    expect(morning.alt).toBeGreaterThan(blueHour.alt);
    expect(sunset.alt).toBeGreaterThan(blueHour.alt);
    expect(blueHour.alt).toBeGreaterThan(midnight.alt);

    expect(midnight.lamp).toBe(1);
    expect(noon.lamp).toBe(0);
    expect(luminance(midnight.rim)).toBeGreaterThan(0.2);
  });
});

describe('outside()', () => {
  it('maps WMO codes 0, 45, 63, 73, and 95 accurately', () => {
    const clear = outside(0, 15, 7);
    expect(clear.rain).toBe(0);
    expect(clear.snow).toBe(0);
    expect(clear.fog).toBe(0);
    expect(clear.storm).toBe(0);
    expect(clear.cloud).toBeCloseTo(0.15, 5);

    const fog = outside(45, 50, 4);
    expect(fog.fog).toBe(1);
    expect(fog.rain).toBe(0);
    expect(fog.snow).toBe(0);
    expect(fog.storm).toBe(0);

    const rain = outside(63, 40, 14);
    expect(rain.rain).toBe(0.75);
    expect(rain.cloud).toBeGreaterThanOrEqual(0.85);
    expect(rain.storm).toBe(0);

    const snow = outside(73, 30, 10);
    expect(snow.snow).toBe(0.85);
    expect(snow.rain).toBe(0);
    expect(snow.cloud).toBeGreaterThanOrEqual(0.85);

    const storm = outside(95, 60, 28);
    expect(storm.rain).toBe(0.9);
    expect(storm.storm).toBe(1);
    expect(storm.wind).toBe(1);
    expect(storm.cloud).toBeGreaterThanOrEqual(0.85);
  });
});

describe('makeWeather()', () => {
  it('softens interior directional & sky light during storms and retires sheets cleanly when clear', () => {
    const room = makeMockRoom();
    const sound = makeMockSound();
    const weather = makeWeather(room, sound, { still: false });

    const noonBase = lightAt(townHour(BASE_DAY, 13));
    weather.set({ cloud: 1, rain: 0.9, snow: 0, fog: 0, storm: 0, wind: 0.5 });
    const rainLight = weather.dress({ ...noonBase });

    weather.set({ cloud: 1, rain: 0.9, snow: 0, fog: 0, storm: 1, wind: 1 });
    expect(weather.windStrength).toBe(1);
    const stormLight = weather.dress({ ...noonBase });

    expect(stormLight.si).toBeCloseTo(rainLight.si * 0.72, 4);
    expect(stormLight.hi).toBeCloseTo(rainLight.hi * 0.88, 4);

    // Run in storm with deterministic RNG until flash triggers, then check monotonic smooth decay (no strobe).
    const randSpy = vi.spyOn(Math, 'random').mockReturnValue(0.7);
    try {
      for (let i = 0; i < 600; i++) {
        weather.update(0.05, stormLight);
      }
    } finally {
      randSpy.mockRestore();
    }
    const peakIdx = room.flashes.findIndex((f) => f > 0.15);
    expect(peakIdx).toBeGreaterThan(-1);
    expect(room.flashes[peakIdx + 1]).toBeLessThan(room.flashes[peakIdx]);
    expect(room.flashes[peakIdx + 2]).toBeLessThanOrEqual(room.flashes[peakIdx + 1]);

    // Clear weather via pretend cycle so `now` decays from active storm rather than snapping in set().
    weather.set({ cloud: 0.2, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.3 });
    weather.turn(); // rain
    weather.turn(); // storm
    for (let i = 0; i < 60; i++) {
      weather.update(0.1, stormLight);
    }
    expect(weather.now.storm).toBeGreaterThan(0.8);
    expect(weather.sheets.every((s: any) => s.visible === true)).toBe(true);

    weather.turn(); // snow
    weather.turn(); // fog
    weather.turn(); // back to normal (NONE)
    for (let i = 0; i < 200; i++) {
      weather.update(0.1, noonBase);
    }

    expect(weather.now.rain).toBe(0);
    expect(weather.now.snow).toBe(0);
    expect(weather.now.fog).toBe(0);
    expect(weather.now.storm).toBe(0);
    expect(weather.sheets.length).toBe(4);
    for (const sheet of weather.sheets) {
      expect(sheet.visible).toBe(false);
    }
    expect(room.flashes[room.flashes.length - 1]).toBe(0);
  });

  it('keeps flash at 0 when still is true', () => {
    const room = makeMockRoom();
    const sound = makeMockSound();
    const weather = makeWeather(room, sound, { still: true });
    const noonBase = lightAt(townHour(BASE_DAY, 13));

    weather.set({ cloud: 1, rain: 1, snow: 0, fog: 0, storm: 1, wind: 0.8 });
    for (let i = 0; i < 400; i++) {
      weather.update(0.1, noonBase);
    }
    expect(room.flashes.every((f) => f === 0)).toBe(true);
  });
});
