import { expect, it } from 'vitest';
import { wins } from './random-ships';

it('the bot flies at least 96% of random ships on the early routes', () => {
  expect(wins(0, 400, () => 0, false)).toBeGreaterThanOrEqual(0.96);
}, 40000);
