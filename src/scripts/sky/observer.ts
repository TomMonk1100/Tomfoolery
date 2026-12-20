/**
 * Single side-effect-free observer, geographic bearing, and DST-safe
 * America/Chicago time utilities for the Breckenridge Sky Window.
 *
 * Provisional town origin: the existing public Breckenridge simulation point
 * (not a private residence or physical camera).
 */

export const BRECKENRIDGE_OBSERVER_ID = 'breckenridge-town' as const;
export const BRECKENRIDGE_LAT = 32.7557;
export const BRECKENRIDGE_LON = -98.9023;
export const BRECKENRIDGE_TZ = 'America/Chicago' as const;
export const EARTH_MEAN_RADIUS_KM = 6371.0088;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export interface ObserverOrigin {
  id: string;
  label: string;
  lat: number;
  lon: number;
  timeZone: string;
  isPublicReference: true;
  elevationM?: number;
}

export const BRECKENRIDGE_TOWN_OBSERVER: ObserverOrigin = {
  id: BRECKENRIDGE_OBSERVER_ID,
  label: 'Breckenridge, TX',
  lat: BRECKENRIDGE_LAT,
  lon: BRECKENRIDGE_LON,
  timeZone: BRECKENRIDGE_TZ,
  isPublicReference: true,
  elevationM: 366,
};

/**
 * Separate illustrated observer at the west ramp of the Mile-Long Bridge
 * (TPWD 2015 Table 2, US-180 / Bob Clark Landing).
 */
export const HUBBARD_BRIDGE_OBSERVER: ObserverOrigin = {
  id: 'hubbard-bridge-west',
  label: 'Hubbard Creek · Mile-Long Bridge',
  lat: 32.767802,
  lon: -99.014456,
  timeZone: BRECKENRIDGE_TZ,
  isPublicReference: true,
  elevationM: 361,
};

export interface BearingDistanceResult {
  /** True bearing clockwise from North in [0, 360), or null if origin === target. */
  bearingDeg: number | null;
  /** Great-circle spherical distance in kilometers (mean Earth radius 6371.0088 km). */
  distanceKm: number;
  /** True when origin and target coincide within numerical tolerance. */
  coincident: boolean;
}

export function wrap360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * Computes spherical initial true bearing (CW from North) and great-circle
 * distance using east-positive longitude and mean Earth radius 6371.0088 km.
 * Flags identical target and origin (bearing is undefined).
 */
export function bearingAndDistance(
  originLatDeg: number,
  originLonDeg: number,
  targetLatDeg: number,
  targetLonDeg: number
): BearingDistanceResult {
  const lat1 = originLatDeg * DEG2RAD;
  const lat2 = targetLatDeg * DEG2RAD;
  const dLon = (targetLonDeg - originLonDeg) * DEG2RAD;

  const sinDlon = Math.sin(dLon);
  const cosDlon = Math.cos(dLon);
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinLat2 = Math.sin(lat2);
  const cosLat2 = Math.cos(lat2);

  const east = sinDlon * cosLat2;
  const north = cosLat1 * sinLat2 - sinLat1 * cosLat2 * cosDlon;
  const dot = sinLat1 * sinLat2 + cosLat1 * cosLat2 * cosDlon;
  const crossMag = Math.hypot(east, north);
  const distanceKm = EARTH_MEAN_RADIUS_KM * Math.atan2(crossMag, dot);

  if (crossMag < 1e-12 && dot >= 0) {
    return { bearingDeg: null, distanceKm: 0, coincident: true };
  }

  return {
    bearingDeg: wrap360(Math.atan2(east, north) * RAD2DEG),
    distanceKm,
    coincident: false,
  };
}

// ---------------------------------------------------------------------------
// Cached Intl Formatters & DST-Safe America/Chicago Calendar Math
// ---------------------------------------------------------------------------

export interface ZoneWallParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number; // 0..23
  minute: number; // 0..59
  second: number; // 0..59
  tzName: string; // e.g., 'CDT' or 'CST'
  dayKey: string; // YYYY-MM-DD
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function getZoneWallParts(date: Date, timeZone: string = BRECKENRIDGE_TZ): ZoneWallParts {
  const parts = getPartsFormatter(timeZone).formatToParts(date);
  const getStr = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  const year = Number(getStr('year'));
  const month = Number(getStr('month'));
  const day = Number(getStr('day'));
  const hour = Number(getStr('hour')) % 24;
  const minute = Number(getStr('minute'));
  const second = Number(getStr('second'));
  const tzName = getStr('timeZoneName') || 'CT';
  const dayKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hour, minute, second, tzName, dayKey };
}

/**
 * Resolves a UTC timestamp corresponding to a given local wall date/time.
 * Uses iterative offset refinement and handles DST spring-forward / fall-back
 * cleanly. For repeated wall times (fall-back 1:00–1:59 AM), `preferOccurrence`
 * picks either `'first'` (CDT, earlier UTC instant) or `'second'` (CST).
 */
export function resolveLocalWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0,
  timeZone: string = BRECKENRIDGE_TZ,
  preferOccurrence: 'first' | 'second' = 'first'
): number {
  const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);

  // Sample UTC guesses spanning possible CST (-6h) and CDT (-5h) offsets.
  const refine = (initialGuessMs: number): { ms: number; deltaMs: number } => {
    let candidate = initialGuessMs;
    let lastDelta = Infinity;
    for (let i = 0; i < 4; i++) {
      const actual = getZoneWallParts(new Date(candidate), timeZone);
      const actualWallMs = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        actual.second,
        0
      );
      lastDelta = targetWallMs - actualWallMs;
      if (lastDelta === 0) break;
      candidate += lastDelta;
    }
    return { ms: candidate, deltaMs: lastDelta };
  };

  // Start from both -5h (CDT) and -6h (CST) to catch repeated fall-back hours.
  const cdt = refine(targetWallMs + 5 * 3600_000);
  const cst = refine(targetWallMs + 6 * 3600_000);

  const exactMatches = [cdt, cst]
    .filter((r) => r.deltaMs === 0)
    .map((r) => r.ms)
    .sort((a, b) => a - b);

  if (exactMatches.length === 1) return exactMatches[0];
  if (exactMatches.length >= 2) {
    return preferOccurrence === 'second' ? exactMatches[exactMatches.length - 1] : exactMatches[0];
  }

  // Non-existent wall hour (spring-forward gap, e.g. 2:30 AM on March 8, 2026):
  // advance cleanly forward to the post-transition instant (e.g. 3:30 AM CDT).
  return Math.max(cdt.ms, cst.ms);
}

export interface LocalDayBounds {
  dayKey: string;
  year: number;
  month: number;
  day: number;
  /** Exact UTC ms of local 00:00:00 on this calendar date. */
  startMs: number;
  /** Exact UTC ms of local 00:00:00 on the NEXT calendar date. */
  endMs: number;
  /** Actual duration of this local day in hours (23 on spring-forward, 25 on fall-back, else 24). */
  durationHours: number;
  /** Actual duration of this local day in integer minutes (1380, 1440, or 1500). */
  durationMinutes: number;
  timeZone: string;
}

/**
 * Computes exact local midnight and next local midnight independently so DST
 * transitions produce accurate 23-, 24-, or 25-hour days.
 */
export function getLocalDayBounds(
  date: Date,
  timeZone: string = BRECKENRIDGE_TZ
): LocalDayBounds {
  const parts = getZoneWallParts(date, timeZone);
  const startMs = resolveLocalWallTimeToUtcMs(parts.year, parts.month, parts.day, 0, 0, 0, timeZone);

  const nextCalendar = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1, 12, 0, 0));
  const endMs = resolveLocalWallTimeToUtcMs(
    nextCalendar.getUTCFullYear(),
    nextCalendar.getUTCMonth() + 1,
    nextCalendar.getUTCDate(),
    0,
    0,
    0,
    timeZone
  );

  const durationMinutes = Math.round((endMs - startMs) / 60_000);
  return {
    dayKey: parts.dayKey,
    year: parts.year,
    month: parts.month,
    day: parts.day,
    startMs,
    endMs,
    durationHours: durationMinutes / 60,
    durationMinutes,
    timeZone,
  };
}

/**
 * Formats an absolute UTC instant in local wall time with optional CDT/CST zone tag.
 */
export function formatLocalTime(
  instantMs: number,
  options?: {
    includeSeconds?: boolean;
    includeTz?: boolean;
    compact?: boolean;
    timeZone?: string;
  }
): string {
  const tz = options?.timeZone ?? BRECKENRIDGE_TZ;
  const parts = getZoneWallParts(new Date(instantMs), tz);
  const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const min = String(parts.minute).padStart(2, '0');
  const sec = options?.includeSeconds ? `:${String(parts.second).padStart(2, '0')}` : '';
  const suffix = options?.compact
    ? parts.hour >= 12 ? 'p' : 'a'
    : parts.hour >= 12 ? ' PM' : ' AM';
  const tzSuffix = options?.includeTz ? ` ${parts.tzName}` : '';
  return `${h12}:${min}${sec}${suffix}${tzSuffix}`;
}
