/**
 * The homepage is one day in Breckenridge. This is its timetable: where each
 * stop is, what time it is there, and what the camera does between two of them.
 * No DOM in here.
 */
import { sunPosition } from '../sky/astro';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  getZoneWallParts,
  resolveLocalWallTimeToUtcMs,
} from '../sky/observer';
import type { SceneViewId } from '../sunroom/sky/landmarks';
import { clamp01, lerp, resolveSkyWeather, smoothstep, wrap180, wrap360, type ResolvedSkyWeather } from '../sunroom/sky/types';
import { WINDOW_CENTERS } from '../sunroom/sky/windows';

export interface Stop {
  readonly id: string;
  readonly view: SceneViewId;
  readonly weather: ResolvedSkyWeather;
  /** How far the camera is tipped up when it is standing still. */
  readonly lookUp: number;
}

const MINUTE = 60_000;
const fair = (cloudCover: number, windSpeedMph = 8) =>
  resolveSkyWeather({ cloudCover, windSpeedMph, weatherCode: cloudCover < 12 ? 0 : 1, windDirectionDeg: 200 });

/** Every stop after the first, which is wherever and whenever the Sky Window is. */
export const STOPS: readonly Stop[] = [
  { id: 'good-morning', view: 'homestead', weather: fair(30), lookUp: 0 },
  { id: 'high-noon', view: 'ranch', weather: fair(44, 14), lookUp: 0 },
  { id: 'doodle-oclock', view: 'town', weather: fair(34), lookUp: 0 },
  { id: 'golden-hour', view: 'bridge-study', weather: fair(40), lookUp: 0 },
  { id: 'good-old-days', view: 'town', weather: fair(8), lookUp: 0 },
  { id: 'up-too-late', view: 'ranch', weather: fair(4), lookUp: 0 },
  // The Moon has no painting in the window, only a sky. Facing north keeps the real Moon out of it.
  { id: 'one-more-go', view: 'ranch', weather: fair(0, 0), lookUp: 0.5 },
];

/** The next time after `from` that the sun climbs, or sinks, past an altitude in degrees. */
export function nextSun(from: number, altitude: number, rising: boolean): number {
  const past = (ms: number) => {
    const height = sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
    return rising ? height >= altitude : height <= altitude;
  };
  const step = 10 * MINUTE;
  let before = from;
  while (past(before)) before += step;
  while (!past(before + step)) before += step;
  let after = before + step;
  while (after - before > 1000) {
    const middle = (before + after) / 2;
    if (past(middle)) after = middle;
    else before = middle;
  }
  return after;
}

/** The same local day as `ms`, or some days later, at a time on the clock. */
function clockTime(ms: number, daysLater: number, hour: number, minute: number): number {
  const { year, month, day } = getZoneWallParts(new Date(ms));
  return resolveLocalWallTimeToUtcMs(year, month, day + daysLater, hour, minute);
}

/** When each stop happens, starting now and only ever going forward. */
export function timetable(now: number): readonly number[] {
  const morning = nextSun(now, 4.5, true);
  const noon = (morning + nextSun(morning + 60 * MINUTE, 4.5, false)) / 2;
  const doodle = clockTime(noon, 0, 15, 30);
  const golden = nextSun(doodle, 1.2, false);
  const evening = nextSun(golden, -10, false);
  return [now, morning, noon, doodle, golden, evening, clockTime(noon, 1, 1, 15), clockTime(noon, 1, 3, 5)];
}

/** How much of the way between two stops is spent standing still at either one. */
const DWELL = 0.22;
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export interface Leg {
  /** The stop behind us and the one ahead. */
  readonly from: number;
  readonly to: number;
  /** The one whose place is on stage. They change over while there is only sky to see. */
  readonly stop: number;
  /** 0 at rest, 1 at the top of the swing between two places. */
  readonly lift: number;
  /** How far the stop's title has sunk behind its skyline. */
  readonly sink: number;
  /** How much of the time between the two stops has gone by. */
  readonly passed: number;
  /** Whether the camera is at rest. */
  readonly still: boolean;
}

/** What is going on at any point of the drive: 0 is now, 1 the first stop after it, and so on. */
export function legAt(p: number, last = STOPS.length): Leg {
  const from = Math.min(Math.floor(p), last);
  const to = Math.min(from + 1, last);
  const along = p - from;
  const u = clamp01((along - DWELL) / (1 - 2 * DWELL));
  const ahead = u >= 0.5;
  return {
    from,
    to,
    stop: ahead ? to : from,
    lift: smoothstep(0, 1, 1 - Math.abs(2 * u - 1)),
    sink: clamp01((ahead ? 1 - u : u) / 0.3),
    // A little time passes even while standing still, so the clock never stops.
    passed: 0.04 * along + 0.96 * ease(u),
    still: u === 0 || u === 1,
  };
}

/** What the window shows at a stop. The first one is up to its own controls. */
export interface Here {
  readonly view: SceneViewId;
  readonly weather: ResolvedSkyWeather;
  readonly lookUp: number;
}

function mixWeather(a: ResolvedSkyWeather, b: ResolvedSkyWeather, t: number): ResolvedSkyWeather {
  const mix = (key: 'cloudCover' | 'windSpeedMph' | 'overcastFactor' | 'stormFactor') => lerp(a[key], b[key], t);
  return {
    ...(t < 0.5 ? a : b),
    cloudCover: mix('cloudCover'),
    windSpeedMph: mix('windSpeedMph'),
    windDirectionDeg: wrap360(a.windDirectionDeg + wrap180(b.windDirectionDeg - a.windDirectionDeg) * t),
    overcastFactor: mix('overcastFactor'),
    stormFactor: mix('stormFactor'),
  };
}

export interface Shot {
  readonly view: SceneViewId;
  readonly utcMs: number;
  readonly weather: ResolvedSkyWeather;
  readonly lookUp: number;
  readonly yawDeg: number;
  readonly cloudShift: number;
}

/** Points the camera for one frame. */
export function shoot(p: number, times: readonly number[], first: Here): Shot {
  const leg = legAt(p, times.length - 1);
  const at = (i: number): Here => (i === 0 ? first : STOPS[i - 1]);
  const a = at(leg.from);
  const b = at(leg.to);
  const rest = leg.stop === leg.from ? a : b;
  const turn = smoothstep(0, 1, clamp01((p - leg.from - DWELL) / (1 - 2 * DWELL)));
  const yaw = WINDOW_CENTERS[a.view];
  return {
    view: rest.view,
    utcMs: lerp(times[leg.from], times[leg.to], leg.passed),
    weather: mixWeather(a.weather, b.weather, leg.passed),
    lookUp: rest.lookUp + (1 - rest.lookUp) * leg.lift,
    yawDeg: wrap360(yaw + wrap180(WINDOW_CENTERS[b.view] - yaw) * turn),
    // In steps, because every new value has the whole cloud map drawn again.
    cloudShift: Math.round((leg.from + leg.passed) * 120) * 2,
  };
}
