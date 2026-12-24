import { afterEach, describe, expect, it, vi } from 'vitest';
import { getZoneWallParts } from '../observer';

const home = process.env.TZ;
afterEach(() => { process.env.TZ = home; if (home === undefined) delete process.env.TZ; });

async function skyIn(zone: string, iso: string) {
  process.env.TZ = zone;
  vi.resetModules();
  const { skyNow } = await import('../visitor-clock');
  const real = Date.parse(iso);
  const sky = skyNow(real);
  const wall = (ms: number, tz: string) => { const p = getZoneWallParts(new Date(ms), tz); return `${p.dayKey} ${p.hour}:${p.minute}`; };
  return { real, sky, mine: wall(real, zone), texas: wall(sky, 'America/Chicago') };
}

describe('the visitor’s own time', () => {
  it('changes nothing in Texas, even in the hour that happens twice', async () => {
    for (const iso of ['2026-12-24T16:42:00Z', '2026-11-01T06:30:00Z', '2026-11-01T07:30:00Z']) {
      const { real, sky } = await skyIn('America/Chicago', iso);
      expect(sky).toBe(real);
    }
  });

  it('shows Breckenridge at the hour the visitor’s clock reads', async () => {
    for (const zone of ['America/New_York', 'Europe/London', 'Asia/Tokyo', 'Asia/Kolkata', 'Pacific/Honolulu', 'Australia/Sydney']) {
      // Winter, summer, and the day either side of a Texas clock change.
      for (const iso of ['2026-12-24T16:42:00Z', '2026-07-04T02:10:00Z', '2026-03-08T16:00:00Z', '2026-11-01T20:00:00Z']) {
        const { mine, texas } = await skyIn(zone, iso);
        expect(texas).toBe(mine);
      }
    }
  });
});
