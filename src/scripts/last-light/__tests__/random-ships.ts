// Random legal ships, and how many of them the bot brings to the Gate. Shared by the tests that fly them.
import { botInput } from '../sim/bot';
import { COLS, problem, ROWS } from '../sim/build';
import { createFlight, DT, step } from '../sim/flight';
import { PARTS } from '../sim/parts';
import { mulberry32 } from '../sim/rng';
import type { Build, Placed } from '../sim/types';

const ship = (...list: [string, number, number][]): Build => ({ parts: list.map(([part, col, row]) => ({ part, col, row })) });

/** A legal ship: the Bell, an engine, then whatever will fit. */
export function randomBuild(r: () => number): Build {
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const engines = PARTS.filter((p) => p.class === 'engine'), others = PARTS.filter((p) => p.id !== 'core');
  for (;;) {
    const col = Math.floor(r() * COLS), engine = pick(engines);
    const b = ship(['core', col, engine.h], [engine.id, Math.min(col, COLS - engine.w), 0]);
    if (problem(b)) continue;
    for (let want = 2 + Math.floor(r() * 9), tries = 0; want > 0 && tries < 80; tries++) {
      const p: Placed = { part: pick(others).id, col: Math.floor(r() * COLS), row: Math.floor(r() * ROWS) };
      b.parts.push(p);
      if (problem(b)) b.parts.pop(); else want--;
    }
    return b;
  }
}

/** The share of ships `from` to `to` that get home. */
export function wins(from: number, to: number, act: (i: number) => 0 | 1 | 2, fullTank: boolean): number {
  const r = mulberry32(2027), builds = Array.from({ length: to }, () => randomBuild(r));
  let won = 0;
  for (let i = from; i < to; i++) {
    const f = createFlight({ seed: i, act: act(i), layer: i % 4, kind: 'rescue', difficulty: 'pilot', deeper: 0 }, { build: builds[i], lights: 3, coPilot: null });
    // Whether any legal ship can fly the route. Few random ships carry a gun, so the fight is left out.
    f.foes.length = 0;
    f.sent = Infinity;
    for (let n = 0; n < 240 / DT && f.state !== 'won' && f.state !== 'lost'; n++) {
      if (fullTank) f.ship.fuel = f.stats.maxFuel;
      step(f, botInput(f));
      f.foes.length = 0;
      f.events.length = 0;
    }
    if (f.state === 'won') won++;
  }
  return won / (to - from);
}
