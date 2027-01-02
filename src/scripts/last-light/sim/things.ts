// What a stop asks for, and the stars. Everything works by being close: nothing asks the player to aim.
import { groundAt } from './ground';
import { CEILING } from './physics';
import { stream } from './rng';
import type { Flight, Input, Thing } from './types';

const LIGHT = 0.8, VIGIL = 18, CATCH = 42, FALL = 38, EVERY = 1.9;
export const POST = 18, LAMPS = 3, FALLING = 6;
/** How close the ship has to be. The view draws it. */
export const NEARBY: Record<Thing['kind'], number> = { lantern: 105, star: CATCH, vigil: 165 };

function place(f: Flight): void {
  const { spec, ground } = f, rand = stream(spec.seed, 'things');
  const from = f.pads[0].x, to = f.pads[f.pads.length - 1].x;
  const clear = (x: number, gap: number) => f.pads.every((p) => Math.abs(x - p.x) > p.half + (p.range ?? 0) + gap) && f.things.every((t) => Math.abs(x - t.x) > 60);
  const add = (kind: Thing['kind'], x: number, y: number, more: Partial<Thing> = {}) => { f.things.push({ id: f.things.length, kind, x, y, heat: 0, done: false, ...more }); };

  if (spec.kind === 'boss' && spec.act === 0) for (const u of [0.24, 0.5, 0.76]) add('lantern', f.width * u, groundAt(ground, f.width * u) - 150 - (u === 0.5 ? 130 : 0));
  if (spec.kind === 'beacon') for (let i = 0; i < LAMPS; i++) {
    // The highest clear ground in this third of the route.
    const a = from + ((to - from) * i) / 3, b = from + ((to - from) * (i + 1)) / 3;
    let best = -1, top = Infinity;
    for (const gap of [40, 12]) {
      for (let x = a; x <= b; x += 6) if (clear(x, gap) && groundAt(ground, x) < top) { top = groundAt(ground, x); best = x; }
      if (best >= 0) break;
    }
    const x = best >= 0 ? best : (a + b) / 2;
    add('lantern', x, groundAt(ground, x) - POST);
  }
  if (spec.kind === 'vigil') { const x = (from + to) / 2; add('vigil', x, Math.max(CEILING + 90, groundAt(ground, x) - 175)); }
  if (spec.kind === 'boss' || spec.kind === 'engine') return;
  // Three lost stars in every sky, none of them quite on the way: one very high, one low, one anywhere.
  for (let i = 0; i < 3; i++) {
    const x = from + 150 + ((to - from - 250) * (i + 0.2 + rand() * 0.6)) / 3, floor = groundAt(ground, x);
    add('star', x, i === 0 ? CEILING + 25 : i === 1 ? floor - 48 : CEILING + 40 + rand() * (floor - CEILING - 110), { worth: 1 });
  }
}

/** Keeps the Gate and its reason up to date. Says 'gate-open' when a shut Gate opens. */
export function updateGate(f: Flight): void {
  const { kind } = f.spec;
  let of = 0, have = 0, text = '';
  if (kind === 'hunt') { of = f.goal?.of ?? f.foes.filter((e) => e.marked).length; have = of - f.foes.filter((e) => e.marked && e.hp > 0).length; text = 'Marked Hush'; }
  else if (kind === 'boss') { of = 1; have = Number(!f.foes.some((e) => e.marked && e.hp > 0)); text = 'Finish it'; }
  else if (kind === 'beacon') { const lamps = f.things.filter((t) => t.kind === 'lantern'); of = lamps.length; have = lamps.filter((t) => t.done).length; text = 'Light the lanterns'; }
  else if (kind === 'starfall') { of = FALLING; have = Math.min(of, f.goal?.have ?? 0); text = 'Catch stars'; }
  else if (kind === 'vigil') { of = VIGIL; have = Math.floor((f.things.find((t) => t.kind === 'vigil')?.heat ?? 1) * VIGIL + 1e-6); text = 'Stay by the dying star'; }
  else return;
  const was = f.gateOpen;
  f.goal = { have, of };
  f.gateOpen = have >= of;
  f.need = f.gateOpen ? '' : text;
  if (f.gateOpen && !was) f.events.push({ type: 'gate-open' });
}

export function setup(f: Flight): void { place(f); }

/** Stars come down ahead of the ship, a little to either side, and lie a while where they land. */
function fall(f: Flight, dt: number): void {
  if (f.spec.kind !== 'starfall' || f.gateOpen || f.ship.landed === 0 || (f.nextStar -= dt) > 0) return;
  f.nextStar = EVERY;
  const r = f.luck, way = Math.sign(f.pads[f.pads.length - 1].x - f.ship.x) || 1;
  const x = Math.max(60, Math.min(f.width - 60, f.ship.x + f.ship.vx * 0.8 + way * 90 + (r() - 0.5) * 330));
  f.things.push({ id: 100 + Math.floor(f.time * 10), kind: 'star', x, y: CEILING - 40, heat: 0, done: false, vy: FALL + r() * 25, life: 4, worth: 1 });
}

export function system(f: Flight, _input: Input, dt: number): void {
  const { ship } = f, juno = f.gear.coPilot === 'juno' ? 2 : 1;
  fall(f, dt);
  for (let i = f.things.length - 1; i >= 0; i--) {
    const t = f.things[i];
    if (t.done) { if (t.kind === 'star') f.things.splice(i, 1); continue; }
    if (t.vy) {
      const floor = groundAt(f.ground, t.x) - 12;
      if (t.y < floor) t.y = Math.min(floor, t.y + t.vy * dt);
      else if ((t.life = (t.life ?? 4) - dt) <= 0) { f.things.splice(i, 1); continue; }
    }
    const d = Math.hypot(ship.x - t.x, ship.y - t.y);
    if (ship.landed === 0 || d > NEARBY[t.kind]) continue;
    if (t.kind === 'star') {
      t.done = true;
      f.stars += t.worth ?? 1;
      if (t.vy && f.goal) f.goal.have++;
      f.events.push({ type: 'star', x: t.x, y: t.y, worth: t.worth ?? 1 });
      continue;
    }
    t.heat = Math.min(1, t.heat + (dt * juno) / (t.kind === 'lantern' ? LIGHT : VIGIL));
    if (t.heat < 1 - 1e-9) continue;
    t.heat = 1;
    t.done = true;
    if (t.kind === 'vigil') f.stars += 3;
    f.events.push({ type: 'lantern', thing: t.id });
  }
  updateGate(f);
}
