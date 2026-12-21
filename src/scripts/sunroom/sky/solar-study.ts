import { sunPosition } from '../../sky/astro';
import {
  BRECKENRIDGE_LAT,
  BRECKENRIDGE_LON,
  BRECKENRIDGE_TZ,
  formatLocalTime,
  getLocalDayBounds,
} from '../../sky/observer';

type SolarEvents = { startMs: number; endMs: number; sunrise: number; sunset: number; dusk: number };

const HORIZON_DEG = -0.83;
const DUSK_DEG = -6;
const MINUTE = 60_000;
const days: SolarEvents[] = [];

function altitude(ms: number): number {
  return sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
}

/** Refine a bracket containing a crossing to within one second. */
function crossing(lo: number, hi: number, target: number, rising: boolean): number {
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2;
    if ((altitude(mid) < target) === rising) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}

function eventsForDay(ms: number): SolarEvents {
  const cached = days.find((day) => ms >= day.startMs && ms < day.endMs);
  if (cached) return cached;

  const { startMs, endMs } = getLocalDayBounds(new Date(ms), BRECKENRIDGE_TZ);
  let sunrise = NaN;
  let sunset = NaN;
  let dusk = NaN;
  let prev = altitude(startMs);
  for (let lo = startMs; lo < endMs; lo += 10 * MINUTE) {
    const hi = Math.min(lo + 10 * MINUTE, endMs);
    const next = altitude(hi);
    if (prev < HORIZON_DEG && next >= HORIZON_DEG) sunrise = crossing(lo, hi, HORIZON_DEG, true);
    if (prev >= HORIZON_DEG && next < HORIZON_DEG) sunset = crossing(lo, hi, HORIZON_DEG, false);
    if (prev >= DUSK_DEG && next < DUSK_DEG) dusk = crossing(lo, hi, DUSK_DEG, false);
    prev = next;
  }
  const result = { startMs, endMs, sunrise, sunset, dusk };
  days.push(result);
  if (days.length > 4) days.shift();
  return result;
}

/** Study interval around the event on the current Breckenridge calendar date. */
export function solarStudyRange(nowMs: number, kind: 'sunrise' | 'sunset'): { from: number; to: number } {
  const day = eventsForDay(nowMs);
  const center = day[kind];
  return kind === 'sunrise'
    ? { from: center - 45 * MINUTE, to: center + 50 * MINUTE }
    : { from: center - 50 * MINUTE, to: center + 45 * MINUTE };
}

/** Label the next sunrise, sunset, or end of civil twilight in local time. */
export function nextSunTransition(nowMs: number): string {
  let day = eventsForDay(nowMs);
  for (let i = 0; i < 2; i++) {
    for (const [label, time] of [
      ['Sunrise', day.sunrise],
      ['Sunset', day.sunset],
      ['Dusk ends', day.dusk],
    ] as const) {
      if (time > nowMs) return `${label} ${formatLocalTime(time)}`;
    }
    day = eventsForDay(day.endMs);
  }
  return 'Night settling in';
}
