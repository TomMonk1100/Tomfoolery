// The skill button: Steam Burst, or whatever skill is bolted on. It comes back with time, and kills hurry it.
import { draw, power, zap } from './behaviors/power';
import { rocketRing } from './behaviors/weapons';
import { boilOver } from './fight';
import { hurtFoe } from './foes';
import { groundAt } from './ground';
import { CEILING, DT } from './physics';
import type { Flight, Input } from './types';

interface Skill { name: string; wait: number; use(f: Flight, hot: boolean): boolean }
const BURST = { reach: 150, damage: 40, push: 55 };
const REEL = 320, REEL_SPEED = 130, REEL_LIMIT = 6, DOOR_UP = 120;
/** A hot skill comes back a third sooner; each kill takes this many seconds off the wait. */
const HOT = 0.67, PER_KILL = 0.5;

/** `use` returns false when there is nothing to use it on, and then it is not spent. */
export const SKILLS: Record<string, Skill> = {
  burst: { name: 'Steam Burst', wait: 12, use: (f) => {
    const { ship } = f;
    for (const foe of f.foes) {
      const dx = foe.x - ship.x, dy = foe.y - ship.y, d = Math.hypot(dx, dy) || 1;
      if (foe.mode === 'dead' || d > BURST.reach) continue;
      if (foe.kind !== 'snuffer' && foe.kind !== 'leech' && foe.kind !== 'clockhand') {
        foe.x = Math.max(5, Math.min(f.width - 5, foe.x + (dx / d) * BURST.push));
        foe.y = Math.min(groundAt(f.ground, foe.x) - 10, foe.y + (dy / d) * BURST.push);
      }
      hurtFoe(f, foe, BURST.damage * f.stats.dmgX);
    }
    for (let i = f.shots.length - 1; i >= 0; i--) if (!f.shots[i].mine && Math.hypot(f.shots[i].x - ship.x, f.shots[i].y - ship.y) < BURST.reach) f.shots.splice(i, 1);
    ship.vy = Math.min(ship.vy, -70); // it also catches a fall
    ship.vx *= 0.5;
    ship.safe = Math.max(ship.safe, 0.6);
    draw(f, 'ring', ship.x, ship.y, BURST.reach, 0, 0.45);
    return true;
  } },
  shell: { name: 'Hard Shell', wait: 17, use: (f, hot) => { f.shell = hot ? 4.5 : 3; f.ship.safe = Math.max(f.ship.safe, f.shell); return true; } },
  overload: { name: 'Red Button', wait: 26, use: (f) => { boilOver(f); return true; } },
  firework: { name: 'Firework Crate', wait: 13, use: (f, hot) => { rocketRing(f, hot ? 12 : 8); return true; } },
  hourglass: { name: 'Hourglass', wait: 17, use: (f, hot) => { f.slow = hot ? 5 : 3; return true; } },
  hook: { name: 'Pad Hook', wait: 9, use: (f) => {
    const { ship } = f;
    let near = REEL, to = -1;
    for (let i = 0; i < f.pads.length; i++) {
      const d = Math.hypot(f.pads[i].x - ship.x, f.pads[i].y - ship.y);
      if (d <= near) { near = d; to = i; }
    }
    if (to < 0) return false;
    f.reel = to;
    f.reelTime = 0;
    return true;
  } },
  door: { name: 'Side Door', wait: 15, use: (f, hot) => {
    const { ship, stats } = f, pad = f.pads.find((p) => p.x - p.half > ship.x);
    if (!pad) return false;
    if (hot) for (const foe of f.foes) if (Math.hypot(foe.x - ship.x, foe.y - ship.y) < 90) hurtFoe(f, foe, 50);
    zap(f, 'bubble', ship, ship);
    ship.x = pad.x;
    ship.y = Math.max(CEILING, pad.y - DOOR_UP - stats.feet);
    ship.vx = ship.vy = ship.omega = 0;
    return true;
  } },
};

/** Worked out again only when a part breaks. */
const which = new WeakMap<object, { id: string; hot: boolean }>();
export function skillOf(f: Flight): { id: string; hot: boolean } {
  let out = which.get(f.stats);
  if (!out) {
    const own = f.stats.behaviors.find((b) => Object.hasOwn(SKILLS, b.replace('+', '')));
    which.set(f.stats, (out = own ? { id: own.replace('+', ''), hot: own.endsWith('+') } : { id: 'burst', hot: false }));
  }
  return out;
}

/** Pulls toward a point just over the pad, then lets go to settle on it. */
function reel(f: Flight, dt: number): void {
  const { ship, stats } = f, pad = f.pads[f.reel!];
  f.reelTime = (f.reelTime ?? 0) + dt;
  ship.vx = ship.vy = ship.omega = ship.angle = 0;
  const top = pad.y - stats.feet - 3, dx = pad.x - ship.x, dy = top - ship.y, d = Math.hypot(dx, dy);
  if (d < 2 || f.reelTime > REEL_LIMIT) { f.reel = undefined; ship.vx = pad.vx ?? 0; ship.vy = stats.speedTol * 0.4; return; }
  const step = Math.min(d, REEL_SPEED * dt);
  let x = ship.x + (dx / d) * step, y = ship.y + (dy / d) * step;
  if (Math.abs(x - pad.x) > pad.half * 0.5) {
    // Over the ground between: stay clear, going straight up a wall.
    const floor = groundAt(f.ground, x) - stats.feet - 8;
    if (y > floor) {
      if (floor < ship.y - 2 * step) { x = ship.x; y = ship.y - step; }
      else y = floor;
    }
  }
  ship.x = x;
  ship.y = Math.max(CEILING, y);
}

export function setup(f: Flight): void { power(f); f.skillWait = 0; f.skillKills = 0; }

export function system(f: Flight, input: Input, dt: number): void {
  const { ship } = f, pressed = !!input.skill && !f.skillHeld;
  f.skillHeld = !!input.skill;
  f.skillWait = Math.max(0, (f.skillWait ?? 0) - DT * (f.boil > 0 ? 2 : 1) - PER_KILL * (f.kills - (f.skillKills ?? 0)));
  f.skillKills = f.kills;
  if (f.shell) f.shell = Math.max(0, f.shell - dt);
  if (ship.landed !== null) { f.reel = undefined; return; }
  if (pressed && f.skillWait === 0 && ship.flicker <= 0 && f.reel === undefined) {
    const { id, hot } = skillOf(f), skill = SKILLS[id];
    if (skill.use(f, hot)) {
      f.skillWait = skill.wait * (hot ? HOT : 1);
      f.events.push({ type: 'ability', id });
    }
  }
  if (f.reel !== undefined && ship.flicker <= 0) reel(f, dt);
}
