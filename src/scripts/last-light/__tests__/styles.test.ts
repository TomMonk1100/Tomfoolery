import { describe, expect, it } from 'vitest';
import { botInput } from '../sim/bot';
import { STARTER } from '../sim/build';
import { createFlight, DT, step } from '../sim/flight';
import { mulberry32 } from '../sim/rng';
import type { Flight, FlightSpec, FlyStyle, Input } from '../sim/types';

const idle: Input = { left: false, right: false, thrust: false, ability: false };
const EASY: FlyStyle[] = ['smooth', 'hover'];
const spec = (seed: number, more: Partial<FlightSpec> = {}): FlightSpec => ({ seed, act: 0, layer: 1, kind: 'rescue', difficulty: 'pilot', deeper: 0, ...more });
const make = (style: FlyStyle, s = spec(3)) => createFlight(s, { build: STARTER, lights: 3, coPilot: null, style });
function air(style: FlyStyle): Flight {
  const f = make(style);
  f.foes.length = 0;
  f.sent = Infinity;
  f.wind = f.gust = 0;
  Object.assign(f.ship, { landed: null, x: 480, y: 250, armor: 0 });
  f.state = 'flying';
  return f;
}
const hold = (f: Flight, seconds: number, keys: Partial<Input>) => { for (let i = 0; i < seconds / DT; i++) step(f, { ...idle, ...keys }); };

describe.each(EASY)('the %s style', (style) => {
  it('goes the way it is told without the engine, and stops when let go', () => {
    const f = air(style);
    hold(f, 0.5, { right: true });
    expect(f.ship.vx).toBeGreaterThan(90);
    hold(f, 1.5, {});
    expect(Math.abs(f.ship.vx)).toBeLessThan(12);
    expect(Math.abs(f.ship.angle)).toBeLessThan(0.03);
  });

  it('comes down onto a pad unhurt with no buttons at all', () => {
    const f = air(style), pad = f.pads[1];
    f.ship.x = pad.x;
    hold(f, 9, {});
    expect([f.ship.landed, f.ship.pips, f.build.parts.some((p) => p.broken)]).toEqual([1, 3, false]);
  });

  it('turns a gentle brush with the ground into a bump', () => {
    const f = air(style);
    f.ship.x = f.pads[0].x + f.pads[0].half + 60;
    for (let i = 0; i < 9 / DT && !f.events.some((e) => e.type === 'bump'); i++) step(f, idle);
    expect(f.events.some((e) => e.type === 'bump')).toBe(true);
    expect([f.ship.pips, f.rewind]).toEqual([3, 0]);
  });

  it('forgives a clumsy pilot in act 1, lanterns too', () => {
    // Looks 5 times a second, acts 0.2 s late, presses the wrong thing 8% of the time.
    for (const kind of ['rescue', 'beacon', 'salvage'] as const) {
      let won = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const f = make(style, spec(seed, { kind, layer: 2 })), r = mulberry32(seed);
        let now = idle, next = idle;
        for (let n = 0; n < 150 / DT && f.state !== 'won' && f.state !== 'lost'; n++) {
          if (n % 24 === 0) {
            now = next;
            next = { ...botInput(f) };
            const full = f.ship.aboard.length >= f.stats.seats, pad = f.pads.find((p) => p.kind === 'camp' && !p.done && !full) ?? f.pads[f.pads.length - 1];
            const off = pad.x - f.ship.x - f.ship.vx * 0.6, way = Number(next.right) - Number(next.left);
            if (way * f.ship.vx < -400 || (!f.need && (Math.abs(off) < pad.half * 0.6 || Math.sign(off) !== way))) next.left = next.right = false; // a person lets go in time
            if (r() < 0.08) Object.assign(next, { left: r() < 0.3, right: r() < 0.3, thrust: r() < 0.5 });
          }
          step(f, now);
          f.events.length = 0;
        }
        if (f.state === 'won') won++;
      }
      expect(won, kind).toBeGreaterThanOrEqual(8);
    }
  });
});

it('dashes toward the held side, or to whoever is nearest', () => {
  for (const [keys, dx] of [[{ right: true }, 110], [{}, -110]] as const) {
    const f = air('smooth');
    const foe = { id: 1, kind: 'target', x: f.ship.x + dx, y: f.ship.y + 20, vx: 0, vy: 0, hp: 20, max: 20, t: 0, mode: 'idle' };
    f.foes.push(foe);
    step(f, { ...idle, ...keys, ability: true });
    hold(f, 0.3, {});
    expect(foe.mode).toBe('dead');
  }
});
