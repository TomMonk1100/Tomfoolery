import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Tweet Starfield Index', () => {
  const publicDir = path.resolve(process.cwd(), 'public/archive');
  const starfieldPath = path.join(publicDir, 'tweet-starfield.json');
  const metaPath = path.join(publicDir, 'tweets-meta.json');

  it('exists and matches tweets-meta.json total and ranges', () => {
    expect(fs.existsSync(starfieldPath)).toBe(true);
    expect(fs.existsSync(metaPath)).toBe(true);

    const starfield = JSON.parse(fs.readFileSync(starfieldPath, 'utf8'));
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

    expect(starfield.total).toBe(meta.total);
    expect(starfield.total).toBe(13686);
    expect(starfield.points.length).toBe(meta.total);
    expect(starfield.minYear).toBe(2008);
    expect(starfield.maxYear).toBe(2018);
  });

  it('contains valid point tuples and consistent counts', () => {
    const starfield = JSON.parse(fs.readFileSync(starfieldPath, 'utf8'));

    let yearCountsSum = 0;
    for (const count of Object.values(starfield.yearCounts)) {
      yearCountsSum += Number(count);
    }
    expect(yearCountsSum).toBe(starfield.total);

    let monthDayCountsSum = 0;
    for (const count of Object.values(starfield.monthDayCounts)) {
      monthDayCountsSum += Number(count);
    }
    expect(monthDayCountsSum).toBe(starfield.total);

    // Check first 100 points for valid ranges
    for (let i = 0; i < Math.min(starfield.points.length, 100); i++) {
      const [yearOffset, hour, month, day] = starfield.points[i];
      expect(yearOffset).toBeGreaterThanOrEqual(0);
      expect(yearOffset).toBeLessThanOrEqual(starfield.maxYear - starfield.minYear + 1);
      expect(hour).toBeGreaterThanOrEqual(0);
      expect(hour).toBeLessThan(24);
      expect(month).toBeGreaterThanOrEqual(1);
      expect(month).toBeLessThanOrEqual(12);
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).toBeLessThanOrEqual(31);
    }
  });
});
