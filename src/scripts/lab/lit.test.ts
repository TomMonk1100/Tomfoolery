import { describe, expect, it } from 'vitest';
import { pickUnlit } from './lit';

describe('pickUnlit', () => {
  it('picks among the unopened', () => {
    expect(pickUnlit(['a', 'b', 'c'], new Set(['a', 'c']))).toBe('b');
  });
  it('picks any but the last one when all are lit', () => {
    expect(pickUnlit(['a', 'b'], new Set(['a', 'b']), 'a', () => 0)).toBe('b');
  });
});
