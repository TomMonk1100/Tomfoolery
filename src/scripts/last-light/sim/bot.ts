// A pilot for the tests: flies camps, then whatever the stop asks, then the Gate. `careful` also keeps away from what hurts, and uses the buttons.
import { groundAt } from './ground';
import { CEILING } from './physics';
import type { Flight, Foe, Input, Pad } from './types';

const CLEARANCE = 40, HOVER = 40;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const spot: Pad = { x: 0, y: 0, half: 0, kind: 'camp', scrap: 0, done: false };
const at = (f: Flight, x: number, y: number): Pad => { spot.x = clamp(x, 30, f.width - 30); spot.y = y + f.stats.feet; return spot; };

/** The next pad, or a point to hover at (`spot`). */
function targetOf(f: Flight): Pad {
  const { ship } = f, camp = f.pads.find((p) => p.kind === 'camp' && !p.done), gate = f.pads[f.pads.length - 1];
  const boss = f.spec.kind === 'boss' ? f.foes.find((e) => e.marked && e.mode !== 'dead') : undefined;
  if (boss) {
    const lamp = f.things.filter((t) => t.kind === 'lantern' && !t.done).sort((a, b) => Math.abs(a.x - ship.x) - Math.abs(b.x - ship.x))[0];
    if (lamp && boss.mode !== 'blind') return at(f, lamp.x, lamp.y);
    const side = ship.x < boss.x ? -1 : 1, far = boss.kind === 'undertow' ? 190 : 165;
    return at(f, boss.x + side * far, Math.min(boss.y - 30, groundAt(f.ground, ship.x) - 120));
  }
  let x = Infinity, y = 0;
  if (!f.gateOpen) {
    for (const t of f.things) {
      if (t.done || t.kind === 'star' && !t.vy) continue;
      const near = f.spec.kind === 'starfall' ? Math.abs(t.x - ship.x) < Math.abs(x - ship.x) : t.x < x;
      if (near) { x = t.x; y = t.kind === 'star' ? Math.min(t.y + 30, groundAt(f.ground, t.x) - 40) : t.y - HOVER * 0.6; }
    }
    if (f.spec.kind === 'hunt') for (const e of f.foes) if (e.marked && e.hp > 0 && e.x < x) { x = e.x; y = Math.min(e.y, groundAt(f.ground, e.x) - 50) - 70; }
  }
  if (x === Infinity || (camp && camp.x < x)) return camp ?? gate;
  return at(f, x, y);
}

/** The speed to want right now. */
function steer(f: Flight, pad: Pad): { wantX: number; wantY: number } {
  const { ship, stats } = f, padV = pad.vx ?? 0, hover = pad === spot;
  const dx = pad.x - ship.x, top = pad.y - stats.feet, far = Math.abs(dx) > (hover ? 45 : Math.min(60, pad.half * 0.8));
  if (!far) return hover ? { wantX: dx * 0.9, wantY: clamp((top - ship.y) * 1.5, -80, 60) } : { wantX: dx * 0.6 + padV, wantY: clamp((top - ship.y) * 0.9, 26, 78) };
  const dir = Math.sign(dx), reach = Math.min(Math.abs(dx), 300);
  let summit = Infinity;
  for (let d = -20; d <= reach; d += 15) summit = Math.min(summit, groundAt(f.ground, ship.x + dir * d));
  const cruise = Math.max(CEILING + 12, Math.min(hover ? top : Infinity, summit - CLEARANCE - stats.feet));
  const wantX = dir * Math.min(130, Math.sqrt(Math.abs(dx) * 25)) * clamp(1 - (ship.y - cruise - 30) / 80, 0.04, 1);
  return { wantX, wantY: clamp((cruise - ship.y) * 0.9, -95, 90) };
}

const away = (f: Flight, x: number, y: number, reach: number, out: { x: number; y: number }, force: number) => {
  const dx = f.ship.x - x, dy = f.ship.y - y, d = Math.hypot(dx, dy) || 1;
  if (d < reach) { const k = (force * (reach - d)) / reach / d; out.x += dx * k; out.y += dy * k; }
};
/** Where a person with eyes would lean: off needle lines, out of the way of shots and bodies. */
function fear(f: Flight): { x: number; y: number } {
  const out = { x: 0, y: 0 };
  for (const s of f.shots) away(f, s.x + s.vx * 0.3, s.y + s.vy * 0.3, 75, out, 190);
  for (const e of f.foes) {
    if (e.mode === 'dead' || e.kind === 'moth') continue;
    if (e.kind === 'gnat') away(f, e.x, e.y, 60, out, 60);
    else if (e.kind === 'undertow' || e.kind === 'coil') away(f, e.x + e.vx * 0.25, e.y + e.vy * 0.25, 105, out, 200);
    else if (e.kind === 'lasthour') { for (const [a, l] of [[e.a!, 300], [e.b!, 205]]) hand(f, e, a, l, out); away(f, e.x, e.y, 120, out, 160); }
    else if (e.kind === 'lamplighter') { if (e.b === 0 && (e.mode === 'tell' || e.mode === 'swing')) away(f, e.x, e.y, 230, out, 420); }
    else away(f, e.x, e.y, 55, out, 150);
    if (e.kind === 'needle' && e.mode === 'tell' || e.kind === 'undertow' && e.mode === 'tell') {
      const ux = Math.cos(e.a ?? 0), uy = Math.sin(e.a ?? 0), dx = f.ship.x - e.x, dy = f.ship.y - e.y, off = dx * -uy + dy * ux;
      if (dx * ux + dy * uy > 0 && Math.abs(off) < 50) { const k = (off < 0 ? -1 : 1) * 130; out.x += -uy * k; out.y += ux * k; }
    }
  }
  return out;
}
function hand(f: Flight, e: Foe, a: number, long: number, out: { x: number; y: number }) {
  const ux = Math.sin(a), uy = -Math.cos(a), along = clamp((f.ship.x - e.x) * ux + (f.ship.y - e.y) * uy, 0, long);
  away(f, e.x + ux * along, e.y + uy * along, 80, out, 230);
}

const input: Input = { left: false, right: false, thrust: false, ability: false, skill: false };

/** The same object every call; read it at once. Flies the easy styles only. */
export function botInput(f: Flight, careful = false): Input {
  const pad = targetOf(f), { ship } = f;
  input.left = input.right = input.ability = input.skill = false;
  if (ship.landed !== null) {
    const here = f.pads[ship.landed];
    input.thrust = !(here.kind === 'camp' && !here.done) && here !== pad;
    return input;
  }
  let { wantX, wantY } = steer(f, pad);
  const down = pad !== spot && Math.abs(pad.x - ship.x) < pad.half * 0.8;
  if (careful) {
    const no = fear(f);
    wantX = clamp(wantX + no.x, -140, 140); wantY = clamp(wantY + no.y, -120, 100);
    const close = f.foes.filter((e) => e.mode !== 'dead' && Math.hypot(e.x - ship.x, e.y - ship.y) < 150);
    input.skill = f.skillWait <= 0 && (close.length >= 3 || close.some((e) => e.marked || e.crown));
    input.ability = f.ship.charge > 0 && !down && close.some((e) => e.kind !== 'lamplighter' && e.kind !== 'lasthour' && e.kind !== 'undertow');
  }
  input.left = ship.vx > wantX + 9;
  input.right = ship.vx < wantX - 9;
  // Over a pad: fall, then brake in time, or the landing costs hull. A third of a second early, for slow hands.
  const high = Math.max(0, pad.y - f.stats.feet - ship.y - ship.vy * 0.35 - 12);
  input.thrust = ship.vy > (down ? 44 + Math.sqrt(150 * high) : wantY + 4);
  return input;
}
