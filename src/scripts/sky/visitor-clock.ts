/**
 * The site keeps the visitor's own time. When it is 9 PM where they are, the
 * sky is the one Breckenridge has at 9 PM, so the clocks and the light agree
 * without asking anyone where they live. In Texas the two are the same moment.
 */
import { BRECKENRIDGE_TZ, getZoneWallParts } from './observer';

const QUARTER = 15 * 60_000;

/** How far a zone's clocks are ahead of UTC at a moment, in ms. No zone means the visitor's own. */
function ahead(ms: number, zone?: string): number {
  if (!zone) return -new Date(ms).getTimezoneOffset() * 60_000;
  const p = getZoneWallParts(new Date(ms), zone);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

let quarter = NaN;
let shift = 0;

/** The moment when clocks in Breckenridge read what the visitor's read at `realMs`. */
export function skyNow(realMs: number = Date.now()): number {
  // Clocks everywhere only change on a quarter hour, and this is asked for on every frame.
  const now = Math.floor(realMs / QUARTER);
  if (now !== quarter) {
    quarter = now;
    const mine = ahead(realMs);
    shift = mine - ahead(realMs, BRECKENRIDGE_TZ);
    // Texas may change its clocks between the two moments.
    if (shift) shift = mine - ahead(realMs + shift, BRECKENRIDGE_TZ);
  }
  return realMs + shift;
}

export const skyDate = (): Date => new Date(skyNow());
