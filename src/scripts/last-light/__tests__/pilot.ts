// A whole run flown by a clumsy person: looks five times a second, acts a fifth of a second late, presses the wrong thing now and then.
import { botInput } from '../sim/bot';
import { CARD } from '../sim/cards';
import { choose, createFlight, DT, resultOf, step } from '../sim/flight';
import { answer, enter, finish, flightFor, leave, mend, newRun, type NewRun, pick, reachable, sharpen } from '../sim/run';
import { mulberry32 } from '../sim/rng';
import type { Run } from '../sim/run-types';
import type { Cards, Flight, Input } from '../sim/types';

export const idle: Input = { left: false, right: false, thrust: false, ability: false, skill: false };
/** Guns first, then more of what it has. */
export function prefer(cards: Cards, ids: readonly string[], r: () => number): number {
  const worth = (id: string) => (CARD[id].slot === 'gun' ? 3 : 0) + (cards[id] ? 1.5 : 0) + (CARD[id].slot === 'fusion' ? 2 : 0) + r() * 2;
  let best = 0, most = -1;
  ids.forEach((id, i) => { const w = worth(id); if (w > most) { most = w; best = i; } });
  return best;
}
export function fly(f: Flight, seed: number, o: { clumsy?: number; careful?: boolean; most?: number; each?: (f: Flight) => void } = {}): Flight {
  const r = mulberry32(seed), wrong = o.clumsy ?? 0.05, careful = o.careful ?? true;
  let now = idle, next = idle;
  for (let n = 0; n < (o.most ?? 200) / DT && f.state !== 'won' && f.state !== 'lost'; n++) {
    if (f.gift) choose(f, prefer(f.cards, f.gift, r));
    if (n % 24 === 0) {
      now = next;
      next = { ...botInput(f, careful) };
      if (r() < wrong) Object.assign(next, { left: r() < 0.3, right: r() < 0.3, thrust: r() < 0.5 });
    }
    step(f, now);
    o.each?.(f);
    f.events.length = 0;
  }
  return f;
}
export function play(o: NewRun, seed: number, fly1: Parameters<typeof fly>[2] = {}, flown?: (f: Flight, run: Run) => void): Run {
  const r = mulberry32(seed * 7 + 1);
  let run = newRun(o);
  for (let n = 0; n < 200 && run.phase.at !== 'over'; n++) {
    switch (run.phase.at) {
      case 'map': { const open = reachable(run); run = enter(run, open[Math.floor(r() * open.length)].lane, o.unlocked); break; }
      case 'flying': { const { spec, gear } = flightFor(run, o.unlocked), f = fly(createFlight(spec, { ...gear, style: 'smooth' }), seed + n, fly1); if (f.state !== 'won' && f.state !== 'lost') f.state = 'lost', f.why = 'stuck'; flown?.(f, run); run = finish(run, resultOf(f), o.unlocked); break; }
      case 'pick': run = pick(run, prefer(run.cards, run.phase.cards, r)); break;
      case 'forge': { while (run.lights < run.maxLights - 1) { const m = mend(run); if (m === run) break; run = m; } for (const id of Object.keys(run.cards)) run = sharpen(run, id); run = leave(run); break; }
      case 'signal': { const a = answer(run, r() < 0.5 ? 0 : 1, o.unlocked); run = a === run ? answer(run, 1, o.unlocked) : a; if (run === a || run.phase.at !== 'signal') break; run = { ...run, phase: { at: 'map' } }; }
    }
  }
  return run;
}
