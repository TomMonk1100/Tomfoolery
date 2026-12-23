import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import picks from '../../data/on-this-day.json';

interface Tweet { id: string; ts: string; text: string }

describe('the tweet picked for each day', () => {
  it('points at a real, short tweet from that day with no links or mentions', () => {
    const all = new Map<string, Tweet>();
    for (let m = 1; m <= 12; m++) {
      const file = new URL(`../../../public/archive/tweets-m${String(m).padStart(2, '0')}.json`, import.meta.url);
      for (const tweet of JSON.parse(readFileSync(file, 'utf-8')) as Tweet[]) all.set(tweet.id, tweet);
    }
    for (const [day, id] of Object.entries(picks)) {
      const tweet = all.get(id);
      expect(tweet?.ts.slice(5, 10), day).toBe(day);
      expect(tweet!.text, day).not.toMatch(/@|https?:|\bRT\b/);
      expect(tweet!.text.length, day).toBeLessThanOrEqual(100);
    }
    expect(Object.keys(picks).length).toBeGreaterThan(360);
  });
});
