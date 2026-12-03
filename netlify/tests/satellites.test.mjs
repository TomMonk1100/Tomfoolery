import { describe, expect, it, vi } from 'vitest';
import { createSatellitesHandler, normalizeVisualCatalog } from '../functions/satellites.mjs';

class FakeStore {
  constructor(initialData = null) {
    this.data = initialData;
    this.writes = [];
  }

  async get(key, options) {
    if (key === 'visual-gp-v1' && options?.type === 'json') {
      return this.data;
    }
    return null;
  }

  async setJSON(key, value) {
    if (key === 'visual-gp-v1') {
      this.data = value;
      this.writes.push(value);
    }
  }
}

const mockRow = (id, name, meanMotion = 15.5, eccentricity = 0.001) => ({
  NORAD_CAT_ID: String(id),
  OBJECT_NAME: name,
  EPOCH: '2026-11-30T12:00:00.000000',
  MEAN_MOTION: meanMotion,
  ECCENTRICITY: eccentricity,
  INCLINATION: 51.6,
  RA_OF_ASC_NODE: 120.0,
  ARG_OF_PERICENTER: 30.0,
  MEAN_ANOMALY: 45.0,
  BSTAR: 0.0001,
});

describe('satellites function and normalization', () => {
  it('prioritizes ISS, Tiangong, and Hubble, drops malformed, and caps at 28', () => {
    const rows = [
      mockRow(25544, 'ISS (ZARYA)'),
      mockRow(48274, 'CSS (TIANHE)'),
      mockRow(20580, 'HST'),
      mockRow(1, 'BAD ID'), // invalid id
      { NORAD_CAT_ID: '99999' }, // missing name/fields
      mockRow(3000, 'NOAA 19'),
      mockRow(3001, 'TERRA'),
      // Add many more to exceed 28
      ...Array.from({ length: 40 }, (_, i) => mockRow(4000 + i, `SAT ${i}`))
    ];

    const normalized = normalizeVisualCatalog(rows);
    expect(normalized.length).toBe(28);
    expect(normalized[0].id).toBe(25544);
    expect(normalized[0].category).toBe('iss');
    expect(normalized[1].id).toBe(48274);
    expect(normalized[1].category).toBe('station');
    expect(normalized[2].id).toBe(20580);
    expect(normalized[2].category).toBe('telescope');
  });

  it('returns cached Blob payload within TTL without calling fetch', async () => {
    const cachedPayload = {
      fetchedAt: '2026-11-30T10:00:00.000Z',
      source: 'celestrak-visual',
      satellites: [normalizeVisualCatalog([mockRow(25544, 'ISS (ZARYA)')])[0]],
    };
    const store = new FakeStore(cachedPayload);
    const fetchImpl = vi.fn();
    const now = () => new Date('2026-11-30T12:00:00.000Z').getTime(); // 2 hours later

    const handler = createSatellitesHandler({ fetchImpl, getStoreImpl: () => store, now });
    const req = new Request('https://example.test/api/satellites');
    const res = await handler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.satellites.length).toBe(1);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refreshes upstream after TTL expires and stores updated payload', async () => {
    const cachedPayload = {
      fetchedAt: '2026-11-30T00:00:00.000Z',
      source: 'celestrak-visual',
      satellites: [normalizeVisualCatalog([mockRow(25544, 'ISS (ZARYA)')])[0]],
    };
    const store = new FakeStore(cachedPayload);
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [mockRow(25544, 'ISS (ZARYA)'), mockRow(20580, 'HST')]
    });
    const now = () => new Date('2026-11-30T08:00:00.000Z').getTime(); // 8 hours later (> 6h TTL)

    const handler = createSatellitesHandler({ fetchImpl, getStoreImpl: () => store, now });
    const req = new Request('https://example.test/api/satellites');
    const res = await handler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(body.satellites.length).toBe(2);
    expect(store.writes.length).toBe(1);
  });

  it('falls back to stale Blob cache when upstream fetch throws', async () => {
    const cachedPayload = {
      fetchedAt: '2026-11-30T00:00:00.000Z',
      source: 'celestrak-visual',
      satellites: [normalizeVisualCatalog([mockRow(25544, 'ISS (ZARYA)')])[0]],
    };
    const store = new FakeStore(cachedPayload);
    const fetchImpl = vi.fn().mockRejectedValue(new Error('Network failure'));
    const now = () => new Date('2026-11-30T08:00:00.000Z').getTime();

    const handler = createSatellitesHandler({ fetchImpl, getStoreImpl: () => store, now });
    const req = new Request('https://example.test/api/satellites');
    const res = await handler(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=300');
    expect(body.stale).toBe(true);
    expect(body.satellites.length).toBe(1);
  });

  it('returns 503 with no-store when upstream fails and no cache exists', async () => {
    const store = new FakeStore(null);
    const fetchImpl = vi.fn().mockRejectedValue(new Error('Network failure'));

    const handler = createSatellitesHandler({ fetchImpl, getStoreImpl: () => store });
    const res = await handler(new Request('https://example.test/api/satellites'));

    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('returns 405 with no-store on POST and 204 on OPTIONS', async () => {
    const handler = createSatellitesHandler();
    
    const optionsRes = await handler(new Request('https://example.test/api/satellites', { method: 'OPTIONS' }));
    expect(optionsRes.status).toBe(204);

    const postRes = await handler(new Request('https://example.test/api/satellites', { method: 'POST' }));
    expect(postRes.status).toBe(405);
    expect(postRes.headers.get('cache-control')).toBe('no-store');
  });
});
