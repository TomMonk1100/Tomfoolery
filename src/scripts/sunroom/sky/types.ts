/**
 * Shared types and pure math/color/lighting helpers for the Sky Window modules.
 */

import { moonIllumination, moonPosition } from '../../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../../sky/observer';
import type { SolarState } from '../../solar-engine';

export interface SkyWeatherState {
  cloudCover: number; // 0..100
  weatherCode: number; // WMO weather code (0..99)
  windSpeedMph: number; // mph
  windDirectionDeg?: number; // 0..360
  temperatureF?: number;
  isOffline?: boolean;
}

export type RGB = readonly [number, number, number];

export interface SkyLighting {
  sunAlt: number;
  sunAz: number;
  dayFactor: number;
  goldenFactor: number;
  nightFactor: number;
  moonFrac: number;
  moonAlt: number;
  moonAz: number;
}

export type PrecipKind = 'none' | 'drizzle' | 'rain' | 'heavy-rain' | 'snow';

export interface ResolvedSkyWeather {
  cloudCover: number;
  weatherCode: number;
  windSpeedMph: number;
  windDirectionDeg: number;
  overcastFactor: number;
  stormFactor: number;
  precipKind: PrecipKind;
  isThunderstorm: boolean;
}

export const DEFAULT_SKY_WEATHER: ResolvedSkyWeather = {
  cloudCover: 28,
  weatherCode: 1,
  windSpeedMph: 8,
  windDirectionDeg: 180,
  overcastFactor: 0,
  stormFactor: 0,
  precipKind: 'none',
  isThunderstorm: false,
};

export function resolveSkyWeather(state: SkyWeatherState | null): ResolvedSkyWeather {
  if (!state) return DEFAULT_SKY_WEATHER;
  const cloudCover = clamp(Number.isFinite(state.cloudCover) ? state.cloudCover : 28, 0, 100);
  const weatherCode = clamp(Math.round(Number.isFinite(state.weatherCode) ? state.weatherCode : 1), 0, 99);
  const windSpeedMph = clamp(Number.isFinite(state.windSpeedMph) ? state.windSpeedMph : 8, 0, 150);
  const windDirectionDeg = wrap360(
    Number.isFinite(state.windDirectionDeg ?? 180) ? (state.windDirectionDeg ?? 180) : 180
  );

  let precipKind: PrecipKind = 'none';
  if (weatherCode >= 51 && weatherCode <= 57) {
    precipKind = 'drizzle';
  } else if (weatherCode === 65 || weatherCode === 67 || weatherCode === 82 || weatherCode >= 95) {
    precipKind = 'heavy-rain';
  } else if ((weatherCode >= 61 && weatherCode <= 66) || (weatherCode >= 80 && weatherCode <= 81)) {
    precipKind = 'rain';
  } else if ((weatherCode >= 71 && weatherCode <= 77) || weatherCode === 85 || weatherCode === 86) {
    precipKind = 'snow';
  }

  const isThunderstorm = weatherCode === 95 || weatherCode === 96 || weatherCode === 99;
  const stormFactor = isThunderstorm
    ? 1.0
    : precipKind === 'heavy-rain'
      ? 0.55
      : precipKind === 'rain'
        ? 0.25
        : 0;
  const codeOvercast =
    weatherCode === 3 || weatherCode === 45 || weatherCode === 48 || precipKind !== 'none'
      ? 0.35
      : 0;
  const overcastFactor = clamp01(smoothstep(52, 95, cloudCover) * 0.7 + codeOvercast);

  return {
    cloudCover,
    weatherCode,
    windSpeedMph,
    windDirectionDeg,
    overcastFactor,
    stormFactor,
    precipKind,
    isThunderstorm,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

export function wrap180(deg: number): number {
  const m = (((deg + 180) % 360) + 360) % 360 - 180;
  return m === -180 ? 180 : m;
}

export function rgbStr(c: RGB, alpha = 1): string {
  if (alpha >= 0.999) return `rgb(${c[0]},${c[1]},${c[2]})`;
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
}

export function computeSkyLighting(date: Date, solar: SolarState): SkyLighting {
  const sunAlt = solar.altitude;
  const sunAz = wrap360(solar.azimuth);
  const dayFactor = smoothstep(-3, 22, sunAlt);
  const nightFactor = smoothstep(2, -10, sunAlt);
  const goldenUp = smoothstep(-5, 3, sunAlt);
  const goldenDown = 1 - smoothstep(7, 22, sunAlt);
  const goldenFactor = clamp01(goldenUp * goldenDown * 1.25);

  const moonPos = moonPosition(date, BRECKENRIDGE_LAT, BRECKENRIDGE_LON);
  const moonIllum = moonIllumination(date);

  return {
    sunAlt,
    sunAz,
    dayFactor,
    goldenFactor,
    nightFactor,
    moonFrac: moonIllum.fraction,
    moonAlt: moonPos.altitude,
    moonAz: wrap360(moonPos.azimuth),
  };
}

export function gmstRadians(date: Date): number {
  const d = date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
  const t = d / 36525;
  const deg = 280.46061837 + 360.98564736629 * d + 0.000387933 * t * t - (t * t * t) / 38710000;
  return wrap360(deg) * (Math.PI / 180);
}
