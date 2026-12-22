/** When the sun is next where a time of day needs it. No DOM in here. */
import { sunPosition } from '../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../sky/observer';

const MINUTE = 60_000;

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
