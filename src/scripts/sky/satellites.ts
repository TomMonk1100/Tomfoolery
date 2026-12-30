/**
 * Pure-TypeScript J2-perturbed LEO orbital propagator, pass finder, and
 * satellite catalog loader for Sky Window.
 *
 * Propagates TLE/GP-style mean orbital elements using secular J2 nodal and
 * apsidal precession, solves Kepler's equation via Newton-Raphson, transforms
 * perifocal -> ECI -> ECEF (via GMST) -> topocentric SEZ, and tests Earth
 * cylindrical umbra entry against Meeus solar coordinates.
 */

import { sunPosition } from './astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from './observer';

export type SatelliteCategory = 'iss' | 'station' | 'telescope' | 'bright';

export interface OrbitalElement {
  id: number;
  name: string;
  category: SatelliteCategory;
  epoch: string;         // ISO UTC timestamp
  meanMotion: number;    // revolutions per day
  eccentricity: number;
  inclination: number;   // degrees
  raan: number;          // degrees (right ascension of ascending node)
  argPerigee: number;    // degrees
  meanAnomaly: number;   // degrees
  bstar?: number;
}

export interface SatellitePoint {
  az: number;
  alt: number;
  t: number;             // epoch milliseconds
  sunlit: boolean;
}

export interface SatellitePropagation {
  azimuth: number;       // 0..360 deg CW from North
  elevation: number;     // -90..90 deg
  rangeKm: number;
  altitudeKm: number;
  eciKm: [number, number, number];
  sunlit: boolean;
}

export interface SatelliteTrack {
  sat: OrbitalElement;
  label: string;
  category: SatelliteCategory;
  current: {
    az: number;
    alt: number;
    rangeKm: number;
    altitudeKm: number;
    sunlit: boolean;
  };
  isAboveHorizon: boolean;
  isBright: boolean;
  estimatedMag: number;
  points: SatellitePoint[];
}

export interface VisiblePass {
  sat: OrbitalElement;
  label: string;
  riseTime: Date;
  peakTime: Date;
  setTime: Date;
  riseAz: number;
  peakAz: number;
  peakAlt: number;
  setAz: number;
  sunlitPeak: boolean;
  daylight: boolean;
  points: SatellitePoint[];
}

export interface OfficialIssPassHint {
  riseTime: string;
  peakTime?: string;
  setTime?: string;
  riseCompass?: string;
  setCompass?: string;
  peakElevationDeg?: number;
  durationSec?: number;
}

export interface SatelliteCatalogState {
  satellites: readonly OrbitalElement[];
  source: 'api' | 'celestrak' | 'fallback';
  fetchedAt: string;
  nextOfficialIssPass?: OfficialIssPassHint | null;
}

// ---------------------------------------------------------------------------
// Physical & Astronomical Constants
// ---------------------------------------------------------------------------

const MU = 398600.4418;          // Earth gravitational parameter (km^3 / s^2)
const RE = 6378.137;             // WGS-84 equatorial radius (km)
const J2 = 1.08262668e-3;        // Earth dynamical form factor
const F = 1 / 298.257223563;     // WGS-84 flattening
const E2 = F * (2 - F);          // First eccentricity squared

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;
const OBLIQUITY = 23.4397 * DEG2RAD;

const CATALOG_CACHE_KEY = 'tomfoolery:sat-catalog-v1';
const CATALOG_TTL_MS = 4 * 60 * 60 * 1000;
const OUTSIDE_ISS_CACHE_KEY = 'outside:breckenridge-iss';
const FETCH_TIMEOUT_MS = 4500;
const CELESTRAK_VISUAL_URL =
  'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=json';
const POLLUX_ISS_URL =
  `https://iss-api.polluxlabs.io/iss-pass?lat=${BRECKENRIDGE_LAT}&lon=${BRECKENRIDGE_LON}` +
  '&visible_only=true&n=3&days_ahead=5&min_elevation=10';

// ---------------------------------------------------------------------------
// Curated Fallback Catalog (~22 bright LEO satellites)
// ---------------------------------------------------------------------------

const FALLBACK_EPOCH = '2026-11-30T12:00:00.000Z';

export const STALE_EPOCH_MS = 48 * 60 * 60 * 1000;

/** Return true when orbital element epoch is missing, invalid, or >48h old. */
export function isEpochStale(epochIso: string | undefined, refDate = new Date()): boolean {
  if (!epochIso) return true;
  const ms = Date.parse(epochIso);
  if (!Number.isFinite(ms)) return true;
  return Math.abs(refDate.valueOf() - ms) > STALE_EPOCH_MS;
}

/** Honest pass visibility label distinguishing daylight/unlit/stale passes. */
export function passVisibilityLabel(pass: VisiblePass, refDate = new Date()): string {
  if (isEpochStale(pass.sat.epoch, refDate)) return 'Estimated pass (stale elements)';
  if (pass.daylight) return 'Daylight pass';
  if (pass.sunlitPeak) return 'Likely visible';
  return 'Pass above horizon';
}

export const FALLBACK_SATELLITES: readonly OrbitalElement[] = [
  {
    id: 25544,
    name: 'ISS (ZARYA)',
    category: 'iss',
    epoch: FALLBACK_EPOCH,
    meanMotion: 15.501,
    eccentricity: 0.00055,
    inclination: 51.64,
    raan: 15.0,
    argPerigee: 95.0,
    meanAnomaly: 40.0,
    bstar: 0.00018,
  },
  {
    id: 48274,
    name: 'CSS (TIANHE)',
    category: 'station',
    epoch: FALLBACK_EPOCH,
    meanMotion: 15.602,
    eccentricity: 0.00062,
    inclination: 41.47,
    raan: 32.0,
    argPerigee: 140.0,
    meanAnomaly: 120.0,
    bstar: 0.00016,
  },
  {
    id: 20580,
    name: 'HST',
    category: 'telescope',
    epoch: FALLBACK_EPOCH,
    meanMotion: 15.171,
    eccentricity: 0.00028,
    inclination: 28.47,
    raan: 48.0,
    argPerigee: 210.0,
    meanAnomaly: 265.0,
    bstar: 0.00008,
  },
  {
    id: 33591,
    name: 'NOAA 19',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.125,
    eccentricity: 0.00138,
    inclination: 99.10,
    raan: 64.0,
    argPerigee: 85.0,
    meanAnomaly: 15.0,
    bstar: 0.00005,
  },
  {
    id: 28654,
    name: 'NOAA 18',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.132,
    eccentricity: 0.00142,
    inclination: 98.85,
    raan: 80.0,
    argPerigee: 112.0,
    meanAnomaly: 195.0,
    bstar: 0.00005,
  },
  {
    id: 25338,
    name: 'NOAA 15',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.261,
    eccentricity: 0.00105,
    inclination: 98.55,
    raan: 96.0,
    argPerigee: 165.0,
    meanAnomaly: 70.0,
    bstar: 0.00004,
  },
  {
    id: 25994,
    name: 'TERRA',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.571,
    eccentricity: 0.00014,
    inclination: 98.21,
    raan: 112.0,
    argPerigee: 90.0,
    meanAnomaly: 285.0,
    bstar: 0.00003,
  },
  {
    id: 27424,
    name: 'AQUA',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.572,
    eccentricity: 0.00018,
    inclination: 98.25,
    raan: 128.0,
    argPerigee: 78.0,
    meanAnomaly: 145.0,
    bstar: 0.00003,
  },
  {
    id: 27386,
    name: 'ENVISAT',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.374,
    eccentricity: 0.00014,
    inclination: 98.35,
    raan: 144.0,
    argPerigee: 102.0,
    meanAnomaly: 35.0,
    bstar: 0.00003,
  },
  {
    id: 38771,
    name: 'METOP-B',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.215,
    eccentricity: 0.00019,
    inclination: 98.69,
    raan: 160.0,
    argPerigee: 92.0,
    meanAnomaly: 225.0,
    bstar: 0.00002,
  },
  {
    id: 43689,
    name: 'METOP-C',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.215,
    eccentricity: 0.00017,
    inclination: 98.67,
    raan: 176.0,
    argPerigee: 95.0,
    meanAnomaly: 110.0,
    bstar: 0.00002,
  },
  {
    id: 39766,
    name: 'ALOS-2',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.794,
    eccentricity: 0.00012,
    inclination: 97.92,
    raan: 192.0,
    argPerigee: 88.0,
    meanAnomaly: 310.0,
    bstar: 0.00004,
  },
  {
    id: 36508,
    name: 'CRYOSAT-2',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.521,
    eccentricity: 0.00131,
    inclination: 92.02,
    raan: 208.0,
    argPerigee: 135.0,
    meanAnomaly: 55.0,
    bstar: 0.00003,
  },
  {
    id: 39634,
    name: 'SENTINEL-1A',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.592,
    eccentricity: 0.00013,
    inclination: 98.18,
    raan: 224.0,
    argPerigee: 91.0,
    meanAnomaly: 180.0,
    bstar: 0.00003,
  },
  {
    id: 40697,
    name: 'SENTINEL-2A',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.308,
    eccentricity: 0.00011,
    inclination: 98.57,
    raan: 240.0,
    argPerigee: 89.0,
    meanAnomaly: 250.0,
    bstar: 0.00002,
  },
  {
    id: 41335,
    name: 'SENTINEL-3A',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.267,
    eccentricity: 0.00012,
    inclination: 98.62,
    raan: 256.0,
    argPerigee: 94.0,
    meanAnomaly: 95.0,
    bstar: 0.00002,
  },
  {
    id: 41240,
    name: 'JASON-3',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 12.809,
    eccentricity: 0.00078,
    inclination: 66.04,
    raan: 272.0,
    argPerigee: 270.0,
    meanAnomaly: 20.0,
    bstar: 0.00001,
  },
  {
    id: 24277,
    name: 'ADEOS',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.303,
    eccentricity: 0.00022,
    inclination: 98.62,
    raan: 288.0,
    argPerigee: 105.0,
    meanAnomaly: 165.0,
    bstar: 0.00003,
  },
  {
    id: 25400,
    name: 'SL-16 R/B',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.155,
    eccentricity: 0.00148,
    inclination: 71.00,
    raan: 304.0,
    argPerigee: 190.0,
    meanAnomaly: 335.0,
    bstar: 0.00006,
  },
  {
    id: 44704,
    name: 'CZ-2C R/B',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.655,
    eccentricity: 0.00118,
    inclination: 98.10,
    raan: 320.0,
    argPerigee: 60.0,
    meanAnomaly: 210.0,
    bstar: 0.00008,
  },
  {
    id: 25995,
    name: 'ARIANE 5 R/B',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.602,
    eccentricity: 0.00155,
    inclination: 98.20,
    raan: 336.0,
    argPerigee: 120.0,
    meanAnomaly: 80.0,
    bstar: 0.00007,
  },
  {
    id: 26407,
    name: 'DELTA 2 R/B',
    category: 'bright',
    epoch: FALLBACK_EPOCH,
    meanMotion: 14.554,
    eccentricity: 0.00175,
    inclination: 98.30,
    raan: 352.0,
    argPerigee: 245.0,
    meanAnomaly: 295.0,
    bstar: 0.00007,
  },
];

// ---------------------------------------------------------------------------
// Time & Solar Helpers
// ---------------------------------------------------------------------------

/** Days since J2000.0 (2000-01-01T12:00:00Z). */
function toDaysMs(ms: number): number {
  return ms / 86400000 - 0.5 + 2440588 - 2451545;
}

function toDays(date: Date): number {
  return toDaysMs(date.valueOf());
}

/** Greenwich Mean Sidereal Time in radians (IAU 1982). */
function gmstRadiansMs(ms: number): number {
  const d = toDaysMs(ms);
  const t = d / 36525;
  const deg =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * t * t -
    (t * t * t) / 38710000;
  const rad = (deg * DEG2RAD) % TWO_PI;
  return rad < 0 ? rad + TWO_PI : rad;
}

/** Unit vector from Earth to Sun in ECI coordinates (Meeus solar longitude). */
function sunUnitVectorEci(date: Date): [number, number, number] {
  const d = toDays(date);
  const M = DEG2RAD * (357.5291 + 0.98560028 * d);
  const C = DEG2RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + DEG2RAD * 102.9372 + Math.PI;

  const ra = Math.atan2(Math.sin(L) * Math.cos(OBLIQUITY), Math.cos(L));
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
  const cosDec = Math.cos(dec);

  return [cosDec * Math.cos(ra), cosDec * Math.sin(ra), Math.sin(dec)];
}

/**
 * Cylindrical Earth umbra illumination test.
 * Returns true if the satellite is on the sunward side of Earth or outside
 * Earth's cylindrical shadow cone (radius RE).
 */
export function isSatelliteSunlit(
  eciKm: readonly [number, number, number],
  date: Date
): boolean {
  const sunHat = sunUnitVectorEci(date);
  const rx = eciKm[0];
  const ry = eciKm[1];
  const rz = eciKm[2];
  const proj = rx * sunHat[0] + ry * sunHat[1] + rz * sunHat[2];
  if (proj > 0) return true;

  const px = rx - proj * sunHat[0];
  const py = ry - proj * sunHat[1];
  const pz = rz - proj * sunHat[2];
  return px * px + py * py + pz * pz > RE * RE;
}

// ---------------------------------------------------------------------------
// J2 Orbital Propagator
// ---------------------------------------------------------------------------

function normalizeDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

interface PrecomputedSat {
  sat: OrbitalElement;
  epochMs: number;
  a: number;
  e: number;
  sqrt1MinusE2: number;
  cosI: number;
  sinI: number;
  raan0: number;
  argp0: number;
  m0: number;
  raanDot: number;
  argPerigeeDot: number;
  meanAnomalyDot: number;
}

interface ObserverEcef {
  sinPhi: number;
  cosPhi: number;
  sinLam: number;
  cosLam: number;
  xObs: number;
  yObs: number;
  zObs: number;
}

function precomputeSat(sat: OrbitalElement): PrecomputedSat {
  const n = (sat.meanMotion * TWO_PI) / 86400; // rad/s
  const a = Math.cbrt(MU / (n * n));           // semi-major axis (km)
  const e = Math.max(0, Math.min(0.99, sat.eccentricity));
  const sqrt1MinusE2 = Math.sqrt(1 - e * e);
  const inc = sat.inclination * DEG2RAD;
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const epochMs = Date.parse(sat.epoch);

  // J2 secular precession rates
  const p = a * (1 - e * e);
  const j2Factor = 0.75 * n * J2 * Math.pow(RE / p, 2);
  return {
    sat,
    epochMs,
    a,
    e,
    sqrt1MinusE2,
    cosI,
    sinI,
    raan0: sat.raan * DEG2RAD,
    argp0: sat.argPerigee * DEG2RAD,
    m0: sat.meanAnomaly * DEG2RAD,
    raanDot: -2 * j2Factor * cosI,
    argPerigeeDot: j2Factor * (5 * cosI * cosI - 1),
    meanAnomalyDot: n + j2Factor * sqrt1MinusE2 * (3 * cosI * cosI - 1),
  };
}

function precomputeObserver(lat: number, lon: number): ObserverEcef {
  const phi = lat * DEG2RAD;
  const lambda = lon * DEG2RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinLam = Math.sin(lambda);
  const cosLam = Math.cos(lambda);

  const primeVertical = RE / Math.sqrt(1 - E2 * sinPhi * sinPhi);
  return {
    sinPhi,
    cosPhi,
    sinLam,
    cosLam,
    xObs: primeVertical * cosPhi * cosLam,
    yObs: primeVertical * cosPhi * sinLam,
    zObs: primeVertical * (1 - E2) * sinPhi,
  };
}

function propagatePrepared(
  pSat: PrecomputedSat,
  obs: ObserverEcef,
  tMs: number,
  includeSunlit: boolean
): SatellitePropagation {
  const { a, e, sqrt1MinusE2, cosI, sinI } = pSat;
  const dtSec = Number.isFinite(pSat.epochMs) ? (tMs - pSat.epochMs) / 1000 : 0;

  const raan = pSat.raan0 + pSat.raanDot * dtSec;
  const argp = pSat.argp0 + pSat.argPerigeeDot * dtSec;
  const rawM = pSat.m0 + pSat.meanAnomalyDot * dtSec;
  const M = ((rawM % TWO_PI) + TWO_PI) % TWO_PI;

  // Solve Kepler's equation M = E - e * sin(E) via 6 Newton-Raphson iterations
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 6; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    E -= f / fp;
  }

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const xp = a * (cosE - e);
  const yp = a * sqrt1MinusE2 * sinE;

  // Perifocal -> ECI
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosW = Math.cos(argp);
  const sinW = Math.sin(argp);

  const px = cosO * cosW - sinO * sinW * cosI;
  const py = sinO * cosW + cosO * sinW * cosI;
  const pz = sinW * sinI;

  const qx = -cosO * sinW - sinO * cosW * cosI;
  const qy = -sinO * sinW + cosO * cosW * cosI;
  const qz = cosW * sinI;

  const xEci = px * xp + qx * yp;
  const yEci = py * xp + qy * yp;
  const zEci = pz * xp + qz * yp;

  // ECI -> ECEF via exact GMST
  const thetaG = gmstRadiansMs(tMs);
  const cosG = Math.cos(thetaG);
  const sinG = Math.sin(thetaG);
  const xEcef = cosG * xEci + sinG * yEci;
  const yEcef = -sinG * xEci + cosG * yEci;
  const zEcef = zEci;

  // ECEF range vector -> Topocentric South-East-Zenith (SEZ)
  const dx = xEcef - obs.xObs;
  const dy = yEcef - obs.yObs;
  const dz = zEcef - obs.zObs;

  const south = obs.sinPhi * obs.cosLam * dx + obs.sinPhi * obs.sinLam * dy - obs.cosPhi * dz;
  const east = -obs.sinLam * dx + obs.cosLam * dy;
  const zenith = obs.cosPhi * obs.cosLam * dx + obs.cosPhi * obs.sinLam * dy + obs.sinPhi * dz;

  const rangeKm = Math.sqrt(south * south + east * east + zenith * zenith);
  const elevation = Math.asin(Math.max(-1, Math.min(1, zenith / rangeKm))) * RAD2DEG;
  const azimuth = normalizeDeg(Math.atan2(east, -south) * RAD2DEG);

  const rMag = Math.sqrt(xEci * xEci + yEci * yEci + zEci * zEci);
  const sinSubLat = zEcef / rMag;
  const localEarthRadius = RE * (1 - F * sinSubLat * sinSubLat);
  const altitudeKm = rMag - localEarthRadius;

  const eciKm: [number, number, number] = [xEci, yEci, zEci];

  return {
    azimuth,
    elevation,
    rangeKm,
    altitudeKm,
    eciKm,
    sunlit: includeSunlit ? isSatelliteSunlit(eciKm, new Date(tMs)) : false,
  };
}

/**
 * Propagate an orbital element set to `date` and compute topocentric
 * azimuth/elevation/range from observer `(lat, lon)` (geodetic degrees).
 */
export function propagateSatellite(
  sat: OrbitalElement,
  date: Date,
  lat: number,
  lon: number
): SatellitePropagation {
  return propagatePrepared(precomputeSat(sat), precomputeObserver(lat, lon), date.valueOf(), true);
}

// ---------------------------------------------------------------------------
// Naming & Brightness Helpers
// ---------------------------------------------------------------------------

export function formatSatelliteLabel(sat: OrbitalElement): string {
  const upper = sat.name.toUpperCase();
  if (sat.id === 25544 || /\bISS\b/.test(upper)) return 'ISS';
  if (sat.id === 48274 || /CSS|TIANHE|TIANGONG/.test(upper)) return 'Tiangong';
  if (sat.id === 20580 || /\bHST\b|HUBBLE/.test(upper)) return 'Hubble';
  return sat.name.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
}

function estimateVisualMagnitude(
  category: SatelliteCategory,
  rangeKm: number,
  sunlit: boolean
): number {
  if (!sunlit) return 8.0;
  // Intrinsic std mag at 1000 km range
  const baseMag =
    category === 'iss'
      ? -1.8
      : category === 'station'
        ? -0.4
        : category === 'telescope'
          ? 1.5
          : 2.3;
  const distTerm = 5 * Math.log10(Math.max(200, rangeKm) / 1000);
  return Number((baseMag + distTerm).toFixed(1));
}

// ---------------------------------------------------------------------------
// Active Sky Tracks & Pass Finder
// ---------------------------------------------------------------------------

export function getActiveSatelliteTracks(
  catalog: readonly OrbitalElement[],
  date: Date,
  lat: number,
  lon: number,
  options?: { issOnly?: boolean; windowMinutes?: number; stepSeconds?: number }
): SatelliteTrack[] {
  const issOnly = options?.issOnly ?? false;
  const windowMinutes = options?.windowMinutes ?? 6;
  const stepSeconds = Math.max(5, options?.stepSeconds ?? 15);
  const nowMs = date.valueOf();

  const candidates = issOnly
    ? catalog.filter((s) => s.category === 'iss')
    : catalog;

  const tracks: SatelliteTrack[] = [];

  for (const sat of candidates) {
    const current = propagateSatellite(sat, date, lat, lon);
    let isNearIssPass = false;

    if (sat.category === 'iss' && current.elevation <= -1) {
      // Include ISS if it reaches above -1 deg within +/-10 min of `date`
      for (let dtSec = -600; dtSec <= 600; dtSec += 30) {
        if (dtSec === 0) continue;
        const probe = propagateSatellite(sat, new Date(nowMs + dtSec * 1000), lat, lon);
        if (probe.elevation > -1) {
          isNearIssPass = true;
          break;
        }
      }
    }

    const isAboveHorizon = current.elevation > -1;
    if (!isAboveHorizon && !isNearIssPass) continue;

    const effectiveWindowMin = isNearIssPass
      ? Math.max(windowMinutes, 10)
      : windowMinutes;
    const halfWindowSec = effectiveWindowMin * 60;

    const points: SatellitePoint[] = [];
    for (let dtSec = -halfWindowSec; dtSec <= halfWindowSec; dtSec += stepSeconds) {
      const t = nowMs + dtSec * 1000;
      const prop = propagateSatellite(sat, new Date(t), lat, lon);
      if (prop.elevation >= -2) {
        points.push({
          az: prop.azimuth,
          alt: prop.elevation,
          t,
          sunlit: prop.sunlit,
        });
      }
    }

    const estimatedMag = estimateVisualMagnitude(
      sat.category,
      current.rangeKm,
      current.sunlit
    );
    const isBright =
      current.sunlit &&
      (sat.category === 'iss' ||
        sat.category === 'station' ||
        sat.category === 'telescope' ||
        estimatedMag <= 2.5);

    tracks.push({
      sat,
      label: formatSatelliteLabel(sat),
      category: sat.category,
      current: {
        az: current.azimuth,
        alt: current.elevation,
        rangeKm: current.rangeKm,
        altitudeKm: current.altitudeKm,
        sunlit: current.sunlit,
      },
      isAboveHorizon,
      isBright,
      estimatedMag,
      points,
    });
  }

  tracks.sort((a, b) => {
    const prioA = a.category === 'iss' ? 0 : a.category === 'station' ? 1 : 2;
    const prioB = b.category === 'iss' ? 0 : b.category === 'station' ? 1 : 2;
    if (prioA !== prioB) return prioA - prioB;
    return b.current.alt - a.current.alt;
  });

  return tracks;
}

/** Binary-refine horizon crossing between tLo (below) and tHi (above) or vice-versa. */
function refineCrossing(
  sat: OrbitalElement,
  tA: number,
  tB: number,
  lat: number,
  lon: number
): number {
  let lo = tA;
  let hi = tB;
  const altA = propagateSatellite(sat, new Date(tA), lat, lon).elevation;
  for (let i = 0; i < 6; i++) {
    const mid = Math.round((lo + hi) / 2);
    const altMid = propagateSatellite(sat, new Date(mid), lat, lon).elevation;
    if ((altA >= 0) === (altMid >= 0)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.round((lo + hi) / 2);
}

interface RawPassWindow {
  sat: OrbitalElement;
  riseMs: number;
  setMs: number;
}

function buildVisiblePass(
  sat: OrbitalElement,
  riseMs: number,
  setMs: number,
  lat: number,
  lon: number,
  minPeakAlt: number
): VisiblePass | null {
  if (setMs <= riseMs) return null;

  const points: SatellitePoint[] = [];
  const stepMs = 15_000;

  let peakTimeMs = riseMs;
  let peakAlt = -90;
  let peakAz = 0;
  let sunlitPeak = false;
  let anySunlit = false;

  const sampleAt = (t: number) => {
    const p = propagateSatellite(sat, new Date(t), lat, lon);
    if (p.elevation > peakAlt) {
      peakAlt = p.elevation;
      peakTimeMs = t;
      peakAz = p.azimuth;
      sunlitPeak = p.sunlit;
    }
    if (p.sunlit && p.elevation >= 5) {
      anySunlit = true;
    }
    return p;
  };

  for (let t = riseMs; t <= setMs; t += stepMs) {
    const p = sampleAt(t);
    points.push({ az: p.azimuth, alt: p.elevation, t, sunlit: p.sunlit });
  }
  if (points.length === 0 || points[points.length - 1].t < setMs) {
    const p = sampleAt(setMs);
    points.push({ az: p.azimuth, alt: p.elevation, t: setMs, sunlit: p.sunlit });
  }

  // Refine peak around peakTimeMs using 3-second steps
  const fineStart = Math.max(riseMs, peakTimeMs - stepMs);
  const fineEnd = Math.min(setMs, peakTimeMs + stepMs);
  for (let t = fineStart; t <= fineEnd; t += 3000) {
    sampleAt(t);
  }

  if (peakAlt < minPeakAlt) return null;
  if (peakTimeMs <= riseMs) peakTimeMs = Math.round((riseMs + setMs) / 2);
  if (peakTimeMs >= setMs) peakTimeMs = Math.round((riseMs + setMs) / 2);
  if (!(riseMs < peakTimeMs && peakTimeMs < setMs)) return null;

  const riseProp = propagateSatellite(sat, new Date(riseMs), lat, lon);
  const setProp = propagateSatellite(sat, new Date(setMs), lat, lon);
  const sunAltAtPeak = sunPosition(new Date(peakTimeMs), lat, lon).altitude;
  const daylight = sunAltAtPeak > -3 || !anySunlit;

  return {
    sat,
    label: formatSatelliteLabel(sat),
    riseTime: new Date(riseMs),
    peakTime: new Date(peakTimeMs),
    setTime: new Date(setMs),
    riseAz: riseProp.azimuth,
    peakAz,
    peakAlt,
    setAz: setProp.azimuth,
    sunlitPeak,
    daylight,
    points,
  };
}

export function findUpcomingVisiblePasses(
  catalog: readonly OrbitalElement[],
  startDate: Date,
  lat: number,
  lon: number,
  options?: {
    hoursAhead?: number;
    minPeakAlt?: number;
    maxPasses?: number;
    issOnly?: boolean;
    includeDaylightIss?: boolean;
  }
): VisiblePass[] {
  const hoursAhead = options?.hoursAhead ?? 24;
  const minPeakAlt = options?.minPeakAlt ?? 12;
  const maxPasses = options?.maxPasses ?? 24;
  const issOnly = options?.issOnly ?? false;
  const includeDaylightIss = options?.includeDaylightIss ?? true;

  const startMs = startDate.valueOf();
  const endMs = startMs + hoursAhead * 3600 * 1000;
  const stepMs = 30_000;

  const candidates = issOnly
    ? catalog.filter((s) => s.category === 'iss')
    : catalog;

  const darkPasses: VisiblePass[] = [];
  const daylightIssPasses: VisiblePass[] = [];

  for (const sat of candidates) {
    const rawPasses: RawPassWindow[] = [];
    let inPass = false;
    let riseMs = startMs;

    const startElev = propagateSatellite(sat, new Date(startMs), lat, lon).elevation;
    if (startElev >= 0) {
      inPass = true;
      // Scan backward up to 15 min to find true rise time
      riseMs = startMs;
      for (let back = stepMs; back <= 15 * 60_000; back += stepMs) {
        const tBack = startMs - back;
        const elevBack = propagateSatellite(sat, new Date(tBack), lat, lon).elevation;
        if (elevBack < 0) {
          riseMs = refineCrossing(sat, tBack, tBack + stepMs, lat, lon);
          break;
        }
        riseMs = tBack;
      }
    }

    let prevT = startMs;
    let prevAlt = startElev;

    for (let t = startMs + stepMs; t <= endMs; t += stepMs) {
      const alt = propagateSatellite(sat, new Date(t), lat, lon).elevation;
      if (!inPass && prevAlt < 0 && alt >= 0) {
        inPass = true;
        riseMs = refineCrossing(sat, prevT, t, lat, lon);
      } else if (inPass && prevAlt >= 0 && alt < 0) {
        inPass = false;
        const setMs = refineCrossing(sat, prevT, t, lat, lon);
        rawPasses.push({ sat, riseMs, setMs });
      }
      prevT = t;
      prevAlt = alt;
    }

    if (inPass) {
      // Extend up to 15 min past endMs to finish the active pass cleanly
      let setMs = endMs;
      let tTailPrev = prevT;
      for (let fwd = stepMs; fwd <= 15 * 60_000; fwd += stepMs) {
        const tFwd = endMs + fwd;
        const altFwd = propagateSatellite(sat, new Date(tFwd), lat, lon).elevation;
        if (altFwd < 0) {
          setMs = refineCrossing(sat, tTailPrev, tFwd, lat, lon);
          break;
        }
        tTailPrev = tFwd;
        setMs = tFwd;
      }
      rawPasses.push({ sat, riseMs, setMs });
    }

    for (const raw of rawPasses) {
      const built = buildVisiblePass(
        raw.sat,
        raw.riseMs,
        raw.setMs,
        lat,
        lon,
        minPeakAlt
      );
      if (!built) continue;

      if (!built.daylight) {
        darkPasses.push(built);
      } else if (includeDaylightIss && built.sat.category === 'iss') {
        daylightIssPasses.push(built);
      }
    }
  }

  const hasDarkIss = darkPasses.some((p) => p.sat.category === 'iss');
  const combined = [...darkPasses];
  if (!hasDarkIss && includeDaylightIss && daylightIssPasses.length > 0) {
    // Include daylight ISS pass(es) so user can always click to view an ISS arc
    daylightIssPasses.sort((a, b) => b.peakAlt - a.peakAlt);
    combined.push(daylightIssPasses[0]);
  }

  combined.sort((a, b) => {
    const prioA = a.sat.category === 'iss' && !a.daylight ? 0 : !a.daylight ? 1 : 2;
    const prioB = b.sat.category === 'iss' && !b.daylight ? 0 : !b.daylight ? 1 : 2;
    if (prioA !== prioB) return prioA - prioB;
    return a.riseTime.valueOf() - b.riseTime.valueOf();
  });

  return combined.slice(0, maxPasses);
}

// ---------------------------------------------------------------------------
// Catalog Loader, Caching & Normalization
// ---------------------------------------------------------------------------

let memoryCatalogCache: {
  state: SatelliteCatalogState;
  expiresAt: number;
} | null = null;

function classifySatellite(id: number, name: string): SatelliteCategory {
  const upper = name.toUpperCase();
  if (id === 25544 || /\bISS\b/.test(upper)) return 'iss';
  if (id === 48274 || /CSS|TIANHE|TIANGONG/.test(upper)) return 'station';
  if (id === 20580 || /\bHST\b|HUBBLE/.test(upper)) return 'telescope';
  return 'bright';
}

function normalizeCelestrakEpoch(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/i.test(trimmed);
  const iso = hasZone ? trimmed : `${trimmed}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function normalizeElementRecord(raw: unknown): OrbitalElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  // Already normalized OrbitalElement shape
  if (
    typeof r.id === 'number' &&
    typeof r.name === 'string' &&
    typeof r.epoch === 'string' &&
    typeof r.meanMotion === 'number' &&
    typeof r.eccentricity === 'number' &&
    typeof r.inclination === 'number' &&
    typeof r.raan === 'number' &&
    typeof r.argPerigee === 'number' &&
    typeof r.meanAnomaly === 'number'
  ) {
    const trimmedName = r.name.trim();
    const epochMs = Date.parse(r.epoch);
    if (
      !trimmedName ||
      !Number.isFinite(epochMs) ||
      !Number.isFinite(r.id) ||
      !Number.isFinite(r.meanMotion) ||
      r.meanMotion <= 0 ||
      !Number.isFinite(r.eccentricity) ||
      !Number.isFinite(r.inclination) ||
      !Number.isFinite(r.raan) ||
      !Number.isFinite(r.argPerigee) ||
      !Number.isFinite(r.meanAnomaly)
    ) {
      return null;
    }
    const category: SatelliteCategory =
      r.category === 'iss' ||
      r.category === 'station' ||
      r.category === 'telescope' ||
      r.category === 'bright'
        ? r.category
        : classifySatellite(r.id, trimmedName);
    return {
      id: r.id,
      name: trimmedName,
      category,
      epoch: new Date(epochMs).toISOString(),
      meanMotion: r.meanMotion,
      eccentricity: r.eccentricity,
      inclination: r.inclination,
      raan: r.raan,
      argPerigee: r.argPerigee,
      meanAnomaly: r.meanAnomaly,
      bstar: typeof r.bstar === 'number' && Number.isFinite(r.bstar) ? r.bstar : undefined,
    };
  }

  // CelesTrak GP JSON shape
  const catId = Number(r.NORAD_CAT_ID);
  const name = typeof r.OBJECT_NAME === 'string' ? r.OBJECT_NAME.trim() : '';
  const epoch = normalizeCelestrakEpoch(r.EPOCH);
  const meanMotion = Number(r.MEAN_MOTION);
  const eccentricity = Number(r.ECCENTRICITY);
  const inclination = Number(r.INCLINATION);
  const raan = Number(r.RA_OF_ASC_NODE);
  const argPerigee = Number(r.ARG_OF_PERICENTER);
  const meanAnomaly = Number(r.MEAN_ANOMALY);
  const bstar = r.BSTAR !== undefined ? Number(r.BSTAR) : undefined;

  if (
    !Number.isFinite(catId) ||
    !name ||
    !epoch ||
    !Number.isFinite(meanMotion) ||
    meanMotion <= 0 ||
    !Number.isFinite(eccentricity) ||
    !Number.isFinite(inclination) ||
    !Number.isFinite(raan) ||
    !Number.isFinite(argPerigee) ||
    !Number.isFinite(meanAnomaly)
  ) {
    return null;
  }

  return {
    id: catId,
    name,
    category: classifySatellite(catId, name),
    epoch,
    meanMotion,
    eccentricity,
    inclination,
    raan,
    argPerigee,
    meanAnomaly,
    bstar: Number.isFinite(bstar) ? bstar : undefined,
  };
}

function normalizeCatalogPayload(payload: unknown): OrbitalElement[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as Record<string, unknown>).satellites)
      ? ((payload as Record<string, unknown>).satellites as unknown[])
      : [];

  const normalized: OrbitalElement[] = [];
  for (const item of list) {
    const el = normalizeElementRecord(item);
    if (el) normalized.push(el);
  }
  return normalized;
}

function readOutsideIssHint(): OfficialIssPassHint | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(OUTSIDE_ISS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      rise?: { time?: string; compass?: string };
      culmination?: { time?: string; elevation_deg?: number };
      set?: { time?: string; compass?: string };
      visible_duration_sec?: number;
      duration_sec?: number;
    };
    const riseStr = parsed?.rise?.time;
    if (!riseStr) return null;
    const riseMs = Date.parse(riseStr);
    const setMs = parsed?.set?.time ? Date.parse(parsed.set.time) : NaN;
    if (!Number.isFinite(riseMs)) return null;
    const relevantMs = Number.isFinite(setMs) ? setMs : riseMs;
    if (relevantMs <= Date.now()) return null;

    return {
      riseTime: new Date(riseMs).toISOString(),
      peakTime: parsed?.culmination?.time,
      setTime: Number.isFinite(setMs) ? new Date(setMs).toISOString() : undefined,
      riseCompass: parsed?.rise?.compass,
      setCompass: parsed?.set?.compass,
      peakElevationDeg:
        typeof parsed?.culmination?.elevation_deg === 'number'
          ? parsed.culmination.elevation_deg
          : undefined,
      durationSec:
        typeof parsed?.visible_duration_sec === 'number'
          ? parsed.visible_duration_sec
          : typeof parsed?.duration_sec === 'number'
            ? parsed.duration_sec
            : undefined,
    };
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  if (typeof fetch === 'undefined') {
    throw new Error('fetch unavailable');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function readLocalStorageCatalog(): SatelliteCatalogState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      satellites?: unknown;
      source?: unknown;
      fetchedAt?: unknown;
      expiresAt?: unknown;
    };
    if (typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      return null;
    }
    const satellites = normalizeCatalogPayload(parsed.satellites);
    if (satellites.length === 0) return null;
    const source =
      parsed.source === 'api' || parsed.source === 'celestrak'
        ? parsed.source
        : 'api';
    const fetchedAt =
      typeof parsed.fetchedAt === 'string'
        ? parsed.fetchedAt
        : new Date().toISOString();

    return {
      satellites,
      source,
      fetchedAt,
      nextOfficialIssPass: readOutsideIssHint(),
    };
  } catch {
    return null;
  }
}

function writeLocalStorageCatalog(state: SatelliteCatalogState): void {
  if (state.source === 'fallback') return;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      CATALOG_CACHE_KEY,
      JSON.stringify({
        satellites: state.satellites,
        source: state.source,
        fetchedAt: state.fetchedAt,
        expiresAt: Date.now() + CATALOG_TTL_MS,
      })
    );
  } catch {
    // Storage quota / private mode is optional
  }
}

function isIssPassHintExpired(
  hint: OfficialIssPassHint,
  refMs = Date.now()
): boolean {
  const riseMs = Date.parse(hint.riseTime);
  const setMs = hint.setTime ? Date.parse(hint.setTime) : NaN;
  if (!Number.isFinite(riseMs)) return true;
  const endMs = Number.isFinite(setMs) ? setMs : riseMs;
  return endMs <= refMs;
}

let officialIssRefreshStarted = false;

function scheduleOfficialIssEnrichment(): void {
  if (officialIssRefreshStarted) return;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (readOutsideIssHint()) return;
  officialIssRefreshStarted = true;

  void fetchJsonWithTimeout(POLLUX_ISS_URL, FETCH_TIMEOUT_MS)
    .then((payload) => {
      const passes =
        payload && typeof payload === 'object'
          ? (payload as { passes?: unknown[] }).passes
          : null;
      if (!Array.isArray(passes) || passes.length === 0) {
        officialIssRefreshStarted = false; // unusable payload: allow a retry on a later catalog load
        return;
      }
      const first = passes[0] as {
        rise?: { time?: string; compass?: string };
        culmination?: { time?: string; elevation_deg?: number };
        set?: { time?: string; compass?: string };
        visible_duration_sec?: number;
        duration_sec?: number;
      };
      if (!first?.rise?.time) {
        officialIssRefreshStarted = false; // unusable payload: allow a retry on a later catalog load
        return;
      }
      const hint: OfficialIssPassHint = {
        riseTime: first.rise.time,
        peakTime: first.culmination?.time,
        setTime: first.set?.time,
        riseCompass: first.rise.compass,
        setCompass: first.set?.compass,
        peakElevationDeg: first.culmination?.elevation_deg,
        durationSec: first.visible_duration_sec ?? first.duration_sec,
      };
      // Only cache the hint if its times parse and the pass has not
      // already ended; otherwise allow a retry on a later catalog load.
      if (isIssPassHintExpired(hint)) {
        officialIssRefreshStarted = false;
        return;
      }
      if (memoryCatalogCache) {
        memoryCatalogCache = {
          ...memoryCatalogCache,
          state: {
            ...memoryCatalogCache.state,
            nextOfficialIssPass: hint,
          },
        };
      }
    })
    .catch(() => {
      // Auxiliary hint is strictly non-blocking; reset the latch so a
      // later catalog load can retry the fetch.
      officialIssRefreshStarted = false;
    });
}

export async function loadSatelliteCatalog(): Promise<SatelliteCatalogState> {
  const now = Date.now();

  if (memoryCatalogCache && memoryCatalogCache.expiresAt > now) {
    const cachedHint =
      memoryCatalogCache.state.nextOfficialIssPass ?? readOutsideIssHint();
    return {
      ...memoryCatalogCache.state,
      // Drop a hint whose pass has already ended, falling back the same
      // way the code does when the hint is absent.
      nextOfficialIssPass:
        cachedHint && !isIssPassHintExpired(cachedHint) ? cachedHint : null,
    };
  }

  const cached = readLocalStorageCatalog();
  if (cached) {
    memoryCatalogCache = { state: cached, expiresAt: now + CATALOG_TTL_MS };
    scheduleOfficialIssEnrichment();
    return cached;
  }

  const hint = readOutsideIssHint();

  // 1. Try the droplet API service at /api/satellites first
  try {
    const apiPayload = await fetchJsonWithTimeout('/api/satellites', FETCH_TIMEOUT_MS);
    const satellites = normalizeCatalogPayload(apiPayload);
    if (satellites.length > 0) {
      const state: SatelliteCatalogState = {
        satellites,
        source: 'api',
        fetchedAt: new Date().toISOString(),
        nextOfficialIssPass: hint,
      };
      memoryCatalogCache = { state, expiresAt: Date.now() + CATALOG_TTL_MS };
      writeLocalStorageCatalog(state);
      scheduleOfficialIssEnrichment();
      return state;
    }
  } catch {
    // Fall through to CelesTrak direct fetch
  }

  // 2. Try CelesTrak GP JSON directly (fallback when the API service is
  // unreachable, e.g. local astro dev)
  try {
    const celestrakPayload = await fetchJsonWithTimeout(
      CELESTRAK_VISUAL_URL,
      FETCH_TIMEOUT_MS
    );
    const satellites = normalizeCatalogPayload(celestrakPayload);
    if (satellites.length > 0) {
      const state: SatelliteCatalogState = {
        satellites,
        source: 'celestrak',
        fetchedAt: new Date().toISOString(),
        nextOfficialIssPass: hint,
      };
      memoryCatalogCache = { state, expiresAt: Date.now() + CATALOG_TTL_MS };
      writeLocalStorageCatalog(state);
      scheduleOfficialIssEnrichment();
      return state;
    }
  } catch {
    // Fall through to offline fallback snapshot
  }

  // 3. Clean offline fallback
  const fallbackState: SatelliteCatalogState = {
    satellites: FALLBACK_SATELLITES,
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
    nextOfficialIssPass: hint,
  };
  memoryCatalogCache = { state: fallbackState, expiresAt: Date.now() + 60_000 };
  scheduleOfficialIssEnrichment();
  return fallbackState;
}
