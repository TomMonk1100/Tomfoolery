/**
 * Low-precision Keplerian ephemeris for the 5 classic naked-eye planets
 * (Mercury, Venus, Mars, Jupiter, Saturn) — works offline with no API key.
 *
 * Uses Standish / JPL "Approximate Positions of the Major Planets" J2000
 * orbital elements and century rates (valid 1800–2050 AD), Meeus Ch. 41
 * visual magnitudes, and topocentric horizontal coordinates matching `astro.ts`.
 */

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const TWO_PI = Math.PI * 2;
/** Obliquity of the ecliptic (matches `astro.ts`). */
const OBLIQUITY = 23.4397 * RAD;

export type PlanetId = 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn';

export interface ProjectedPlanet {
  id: PlanetId;
  name: string;
  azimuth: number;         // 0..360 deg CW from North
  altitude: number;        // -90..90 deg
  magnitude: number;       // approximate apparent visual magnitude
  distanceAu: number;
  elongationDeg: number;   // angular separation from Sun (deg)
  color: string;
  hasRings: boolean;
  visibleAtNight: boolean; // altitude > 1 deg
}

interface OrbitalElements {
  a: number;          da: number;
  e: number;          de: number;
  I: number;          dI: number;
  L: number;          dL: number;
  longPeri: number;   dLongPeri: number;
  longNode: number;   dLongNode: number;
}

interface PlanetSpec {
  id: PlanetId;
  name: string;
  color: string;
  hasRings: boolean;
  elements: OrbitalElements;
}

/**
 * Standish / JPL J2000 orbital elements and rates per Julian century
 * (Table 1, valid 1800–2050 AD).
 */
const EARTH_ELEMENTS: OrbitalElements = {
  a: 1.00000261,   da: 0.00000562,
  e: 0.01671123,   de: -0.00004392,
  I: -0.00001531,  dI: -0.01294668,
  L: 100.46457166, dL: 35999.37244981,
  longPeri: 102.93768193, dLongPeri: 0.32327364,
  longNode: 0.0,   dLongNode: 0.0,
};

const PLANET_SPECS: readonly PlanetSpec[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    color: '#d8d2c7',
    hasRings: false,
    elements: {
      a: 0.38709927,   da: 0.00000037,
      e: 0.20563593,   de: 0.00001906,
      I: 7.00497902,   dI: -0.00594749,
      L: 252.25032350, dL: 149472.67411175,
      longPeri: 77.45779628, dLongPeri: 0.16047689,
      longNode: 48.33076593, dLongNode: -0.12534081,
    },
  },
  {
    id: 'venus',
    name: 'Venus',
    color: '#fff6dc',
    hasRings: false,
    elements: {
      a: 0.72333566,   da: 0.00000390,
      e: 0.00677672,   de: -0.00004107,
      I: 3.39467605,   dI: -0.00078890,
      L: 181.97909950, dL: 58517.81538729,
      longPeri: 131.60246718, dLongPeri: 0.00268329,
      longNode: 76.67984255,  dLongNode: -0.27769418,
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    color: '#f29b6e',
    hasRings: false,
    elements: {
      a: 1.52371034,   da: 0.00001847,
      e: 0.09339410,   de: 0.00007882,
      I: 1.84969142,   dI: -0.00813131,
      L: -4.55343205,  dL: 19140.30268499,
      longPeri: -23.94362959, dLongPeri: 0.44441088,
      longNode: 49.55953891,  dLongNode: -0.29257343,
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    color: '#f7dfae',
    hasRings: false,
    elements: {
      a: 5.20288700,   da: -0.00011607,
      e: 0.04838624,   de: -0.00013253,
      I: 1.30439695,   dI: -0.00183714,
      L: 34.39644051,  dL: 3034.74612775,
      longPeri: 14.72847983,  dLongPeri: 0.21252668,
      longNode: 100.47390909, dLongNode: 0.20469106,
    },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    color: '#ebd494',
    hasRings: true,
    elements: {
      a: 9.53667594,   da: -0.00125060,
      e: 0.05386179,   de: -0.00050991,
      I: 2.48599187,   dI: 0.00193609,
      L: 49.95424423,  dL: 1222.49362201,
      longPeri: 92.59887831,  dLongPeri: -0.41897216,
      longNode: 113.66242448, dLongNode: -0.28867794,
    },
  },
];

/** Days since the J2000.0 epoch (matches `astro.ts`). */
function toDays(date: Date): number {
  return date.valueOf() / 86400000 - 0.5 + 2440588 - 2451545;
}

/** Greenwich mean sidereal time corrected for observer longitude (matches `astro.ts`). */
function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function altitudeRad(H: number, phi: number, dec: number): number {
  return Math.asin(
    Math.max(-1, Math.min(1, Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)))
  );
}

function azimuthRad(H: number, phi: number, dec: number): number {
  return Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
}

function normalizeDeg(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

function wrapSignedRad(rad: number): number {
  let r = (rad + Math.PI) % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r - Math.PI;
}

/** Solve Kepler's equation `M = E - e * sin(E)` via Newton-Raphson. */
function solveEccentricAnomaly(M: number, e: number): number {
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return E;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Compute J2000 heliocentric ecliptic rectangular coordinates (AU) at Julian centuries `T`. */
function heliocentricEcliptic(el: OrbitalElements, T: number): Vec3 {
  const a = el.a + el.da * T;
  const e = el.e + el.de * T;
  const I = (el.I + el.dI * T) * RAD;
  const L = (el.L + el.dL * T) * RAD;
  const longPeri = (el.longPeri + el.dLongPeri * T) * RAD;
  const longNode = (el.longNode + el.dLongNode * T) * RAD;

  const omega = longPeri - longNode;
  const M = wrapSignedRad(L - longPeri);
  const E = solveEccentricAnomaly(M, e);

  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const cosN = Math.cos(longNode);
  const sinN = Math.sin(longNode);
  const cosI = Math.cos(I);
  const sinI = Math.sin(I);

  return {
    x: (cosO * cosN - sinO * sinN * cosI) * xp + (-sinO * cosN - cosO * sinN * cosI) * yp,
    y: (cosO * sinN + sinO * cosN * cosI) * xp + (-sinO * sinN + cosO * cosN * cosI) * yp,
    z: (sinO * sinI) * xp + (cosO * sinI) * yp,
  };
}

function norm(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

/**
 * Approximate apparent visual magnitude (Meeus Ch. 41) from heliocentric
 * distance `r` (AU), geocentric distance `delta` (AU), phase angle `alphaDeg`,
 * and geocentric ecliptic `(xg, yg, zg)` (used for Saturn's ring tilt).
 */
function visualMagnitude(
  id: PlanetId,
  r: number,
  delta: number,
  alphaDeg: number,
  T: number,
  geoEcl: Vec3
): number {
  const distTerm = 5 * Math.log10(r * delta);
  const a = alphaDeg;
  switch (id) {
    case 'mercury':
      return -0.36 + distTerm + 0.038 * a - 0.000273 * a * a + 0.000002 * a * a * a;
    case 'venus':
      return -4.40 + distTerm + 0.0009 * a + 0.000239 * a * a - 0.00000065 * a * a * a;
    case 'mars':
      return -1.52 + distTerm + 0.016 * a;
    case 'jupiter':
      return -9.40 + distTerm + 0.005 * a;
    case 'saturn': {
      // Inclination and ascending node of Saturn's ring plane on the ecliptic (Meeus Ch. 41).
      const ir = (28.075216 - 0.012998 * T) * RAD;
      const nr = (169.50847 + 1.394681 * T) * RAD;
      const lam = Math.atan2(geoEcl.y, geoEcl.x);
      const beta = Math.asin(Math.max(-1, Math.min(1, geoEcl.z / delta)));
      const sinB = Math.sin(ir) * Math.cos(beta) * Math.sin(lam - nr) - Math.cos(ir) * Math.sin(beta);
      const absSinB = Math.abs(sinB);
      return -8.88 + distTerm + 0.044 * a - 2.60 * absSinB + 1.25 * absSinB * absSinB;
    }
  }
}

/**
 * Project the 5 classic naked-eye planets into topocentric horizontal coordinates
 * (azimuth CW from North, altitude in deg) plus visual magnitude and solar elongation
 * at observer `(lat, lon)` for `date`.
 */
export function projectPlanets(date: Date, lat: number, lon: number): ProjectedPlanet[] {
  const d = toDays(date);
  const T = d / 36525;
  const lw = RAD * -lon;
  const phi = lat * RAD;
  const lst = siderealTime(d, lw);

  const earth = heliocentricEcliptic(EARTH_ELEMENTS, T);
  const R = norm(earth);
  const cosEps = Math.cos(OBLIQUITY);
  const sinEps = Math.sin(OBLIQUITY);

  return PLANET_SPECS.map((spec) => {
    const helio = heliocentricEcliptic(spec.elements, T);
    const r = norm(helio);

    const xg = helio.x - earth.x;
    const yg = helio.y - earth.y;
    const zg = helio.z - earth.z;
    const delta = Math.hypot(xg, yg, zg);

    // Rotate geocentric ecliptic -> geocentric equatorial
    const xEq = xg;
    const yEq = yg * cosEps - zg * sinEps;
    const zEq = yg * sinEps + zg * cosEps;

    const ra = Math.atan2(yEq, xEq);
    const dec = Math.asin(Math.max(-1, Math.min(1, zEq / delta)));

    const H = lst - ra;
    const altDeg = altitudeRad(H, phi, dec) * DEG;
    const azDeg = normalizeDeg(azimuthRad(H, phi, dec) * DEG);

    // Solar elongation (angle at Earth between Sun and planet)
    const cosElong = Math.max(-1, Math.min(1, (R * R + delta * delta - r * r) / (2 * R * delta)));
    const elongationDeg = Math.acos(cosElong) * DEG;

    // Phase angle (angle at planet between Sun and Earth)
    const cosPhase = Math.max(-1, Math.min(1, (r * r + delta * delta - R * R) / (2 * r * delta)));
    const phaseDeg = Math.acos(cosPhase) * DEG;

    const magnitude = visualMagnitude(spec.id, r, delta, phaseDeg, T, { x: xg, y: yg, z: zg });

    return {
      id: spec.id,
      name: spec.name,
      azimuth: azDeg,
      altitude: altDeg,
      magnitude,
      distanceAu: delta,
      elongationDeg,
      color: spec.color,
      hasRings: spec.hasRings,
      visibleAtNight: altDeg > 1,
    };
  });
}
