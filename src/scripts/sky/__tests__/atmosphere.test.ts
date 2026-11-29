import { describe, expect, it } from 'vitest';
import {
  computeBreckenridgeTheme,
  nextSkyMode,
  resolveSkyTheme,
  skyModeLabel,
} from '../../atmosphere';

describe('circadian sky atmosphere', () => {
  it('resolves Breckenridge solar noon to paper and midnight to night', () => {
    // Mid-June in Breckenridge, TX (CDT = UTC-5): 18:30 UTC is ~1:30 PM local (high sun)
    expect(computeBreckenridgeTheme(new Date('2026-06-21T18:30:00Z'))).toBe('paper');
    // 06:30 UTC is ~1:30 AM local (deep night)
    expect(computeBreckenridgeTheme(new Date('2026-06-21T06:30:00Z'))).toBe('night');
  });

  it('cycles modes deterministically and respects explicit overrides', () => {
    expect(nextSkyMode('live')).toBe('paper');
    expect(nextSkyMode('paper')).toBe('golden');
    expect(nextSkyMode('golden')).toBe('night');
    expect(nextSkyMode('night')).toBe('live');

    expect(resolveSkyTheme('night', new Date('2026-06-21T18:30:00Z'))).toBe('night');
    expect(resolveSkyTheme('golden', new Date('2026-06-21T06:30:00Z'))).toBe('golden');
    expect(skyModeLabel('night', 'night')).toBe('☾ night');
    expect(skyModeLabel('live', 'night')).toBe('☾ sky');
  });
});
