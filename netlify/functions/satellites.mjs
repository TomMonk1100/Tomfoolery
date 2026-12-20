import { getStore } from '@netlify/blobs';

const CELESTRAK_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=json';
const STORE_NAME = 'sky-satellites';
const CACHE_KEY = 'visual-gp-v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const JSON_HEADERS = {
  'content-type': 'application/json',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'cache-control': 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400',
};

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function normalizeGpEpochUtc(rawEpoch) {
  if (typeof rawEpoch !== 'string') return null;
  const trimmed = rawEpoch.trim();
  if (!trimmed) return null;
  // CelesTrak GP JSON epochs often omit trailing 'Z' (always UTC per CCSDS OMM).
  const hasZone = /[Zz]|[+-]\d{2}:?\d{2}$/.test(trimmed);
  const iso = hasZone ? trimmed : `${trimmed}Z`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

export function normalizeVisualCatalog(rows) {
  if (!Array.isArray(rows)) return [];
  const valid = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const noradId = Number(row.NORAD_CAT_ID);
    if (!Number.isInteger(noradId) || noradId <= 0) continue;
    const name = typeof row.OBJECT_NAME === 'string' ? row.OBJECT_NAME.trim() : '';
    if (!name) continue;

    // Never fabricate a missing/invalid EPOCH as `now` (breaks SGP4 accuracy & staleness checks).
    const epoch = normalizeGpEpochUtc(row.EPOCH);
    if (!epoch) continue;

    const meanMotion = Number(row.MEAN_MOTION);
    const eccentricity = Number(row.ECCENTRICITY);
    const inclination = Number(row.INCLINATION);
    const raan = Number(row.RA_OF_ASC_NODE);
    const argPerigee = Number(row.ARG_OF_PERICENTER);
    const meanAnomaly = Number(row.MEAN_ANOMALY);

    if (!Number.isFinite(meanMotion) || !Number.isFinite(eccentricity) ||
        !Number.isFinite(inclination) || !Number.isFinite(raan) ||
        !Number.isFinite(argPerigee) || !Number.isFinite(meanAnomaly)) {
      continue;
    }

    let category = 'bright';
    if (noradId === 25544) category = 'iss';
    else if (noradId === 48274) category = 'station';
    else if (noradId === 20580) category = 'telescope';

    const optFinite = (v) => (v !== undefined && v !== null && Number.isFinite(Number(v)) ? Number(v) : undefined);

    valid.push({
      id: noradId,
      name,
      category,
      epoch,
      meanMotion,
      eccentricity,
      inclination,
      raan,
      argPerigee,
      meanAnomaly,
      bstar: Number(row.BSTAR ?? 0),
      meanMotionDot: optFinite(row.MEAN_MOTION_DOT),
      meanMotionDdot: optFinite(row.MEAN_MOTION_DDOT),
      revAtEpoch: optFinite(row.REV_AT_EPOCH),
      elementSetNo: optFinite(row.ELEMENT_SET_NO),
      ephemerisType: optFinite(row.EPHEMERIS_TYPE),
      classificationType: typeof row.CLASSIFICATION_TYPE === 'string' ? row.CLASSIFICATION_TYPE.trim() : undefined,
      objectId: typeof row.OBJECT_ID === 'string' ? row.OBJECT_ID.trim() : undefined,
    });
  }

  const iss = valid.find(s => s.id === 25544);
  const station = valid.find(s => s.id === 48274);
  const telescope = valid.find(s => s.id === 20580);

  const selectedMap = new Map();
  if (iss) selectedMap.set(iss.id, iss);
  if (station) selectedMap.set(station.id, station);
  if (telescope) selectedMap.set(telescope.id, telescope);

  const preferredPrefixes = ['NOAA', 'TERRA', 'AQUA', 'ENVISAT', 'METOP', 'ALOS', 'CRYOSAT', 'SENTINEL', 'ADEOS', 'SL-16', 'CZ-2', 'ARIANE', 'COSMOS'];
  
  const scoreCandidate = (s) => {
    if (selectedMap.has(s.id)) return -1000;
    if (s.meanMotion < 11 || s.eccentricity >= 0.15) return -999;
    let score = 0;
    const upperName = s.name.toUpperCase();
    if (preferredPrefixes.some(p => upperName.startsWith(p) || upperName.includes(p))) {
      score += 100;
    }
    score += Math.min(s.meanMotion, 20);
    return score;
  };

  const remaining = valid
    .filter(s => !selectedMap.has(s.id) && s.meanMotion >= 11 && s.eccentricity < 0.15)
    .sort((a, b) => scoreCandidate(b) - scoreCandidate(a));

  for (const item of remaining) {
    if (selectedMap.size >= 28) break;
    selectedMap.set(item.id, item);
  }

  if (selectedMap.size < 28) {
    for (const item of valid) {
      if (selectedMap.size >= 28) break;
      if (!selectedMap.has(item.id)) {
        selectedMap.set(item.id, item);
      }
    }
  }

  return Array.from(selectedMap.values()).slice(0, 28);
}

export function createSatellitesHandler({ fetchImpl = globalThis.fetch, getStoreImpl = getStore, now = Date.now } = {}) {
  return async function handler(req) {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }

    if (req.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...JSON_HEADERS, 'cache-control': 'no-store' },
      });
    }

    let store = null;
    try {
      store = getStoreImpl({ name: STORE_NAME, consistency: 'eventual' });
    } catch {
      // Blobs not available
    }

    let cached = null;
    let cacheTime = 0;
    if (store) {
      try {
        const rawCache = await store.get(CACHE_KEY, { type: 'json' });
        if (isRecord(rawCache) && Array.isArray(rawCache.satellites)) {
          cached = rawCache;
          cacheTime = new Date(rawCache.fetchedAt).getTime() || 0;
        }
      } catch {
        // Ignore
      }
    }

    const currentTime = now();
    const isCacheValid = cached && !Number.isNaN(cacheTime) && (currentTime - cacheTime < CACHE_TTL_MS);

    if (isCacheValid) {
      return new Response(JSON.stringify(cached), {
        status: 200,
        headers: JSON_HEADERS,
      });
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      let json;
      try {
        const res = await fetchImpl(CELESTRAK_URL, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Upstream status ${res.status}`);
        }
        json = await res.json();
      } finally {
        clearTimeout(timeoutId);
      }

      const satellites = normalizeVisualCatalog(json);
      if (satellites.length === 0) {
        throw new Error('Empty satellite catalog normalized');
      }

      const payload = {
        fetchedAt: new Date(currentTime).toISOString(),
        source: 'celestrak-visual',
        satellites,
      };

      if (store) {
        try {
          await store.setJSON(CACHE_KEY, payload);
        } catch {
          // Ignore
        }
      }

      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: JSON_HEADERS,
      });
    } catch (err) {
      if (cached) {
        return new Response(JSON.stringify({ ...cached, stale: true }), {
          status: 200,
          headers: { ...JSON_HEADERS, 'cache-control': 'public, max-age=60, s-maxage=300' },
        });
      }

      return new Response(JSON.stringify({ error: 'satellite catalog unavailable' }), {
        status: 503,
        headers: { ...JSON_HEADERS, 'cache-control': 'no-store' },
      });
    }
  };
}

export default createSatellitesHandler();
export const config = { path: '/api/satellites' };
