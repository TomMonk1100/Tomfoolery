import { expect, it } from 'vitest';
import { wins } from './random-ships';

// Handling only. Most random ships carry no tank, and on the longer later routes
// no pilot can make 40 fuel and 15 seconds of Ember last.
it('the bot handles at least 96% of random ships at every gravity', () => {
  expect(wins(0, 1000, (i) => (i % 3) as 0 | 1 | 2, true)).toBeGreaterThanOrEqual(0.96);
}, 40000);
