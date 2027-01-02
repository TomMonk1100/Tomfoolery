// The skill button: Steam Burst, or the skill card held. It comes back with time, and every kill hurries it.
import { CARD, heldIn } from './cards';
import { hurtFoe } from './foes';
import { groundAt } from './ground';
import { DT } from './physics';
import { blast, bolts, draw, hole, ignite, lv, might, nearest } from './powers';
import type { Flight, Input } from './types';

interface Skill { short: string; wait: number; use(f: Flight, level: number): void }
const PER_KILL = 0.12;
const UP = [1, 1, 1.5, 2.1];
/** The ship is caught, shots near it are gone, and nothing touches it for a moment. Every skill does this much. */
function breathe(f: Flight, reach: number, safe = 0.7): void {
  const { ship } = f;
  for (let i = f.shots.length - 1; i >= 0; i--) if (Math.hypot(f.shots[i].x - ship.x, f.shots[i].y - ship.y) < reach) f.shots.splice(i, 1);
  ship.vy = Math.min(ship.vy, -60);
  ship.vx *= 0.5;
  ship.safe = Math.max(ship.safe, safe);
}
export const SKILLS: Record<string, Skill> = {
  burst: { short: 'Steam Burst', wait: 14, use: (f) => {
    const { ship } = f;
    for (const foe of f.foes) {
      const dx = foe.x - ship.x, dy = foe.y - ship.y, d = Math.hypot(dx, dy) || 1;
      if (foe.mode === 'dead' || d > 160) continue;
      if (foe.of === undefined && !foe.marked && !['snuffer', 'leech', 'clockhand'].includes(foe.kind)) {
        foe.x = Math.max(5, Math.min(f.width - 5, foe.x + (dx / d) * 55));
        foe.y = Math.min(groundAt(f.ground, foe.x) - 10, foe.y + (dy / d) * 55);
      }
      hurtFoe(f, foe, 42 * (1 + f.spec.act * 0.6) * might(f));
    }
    draw(f, 'ring', ship.x, ship.y, 160, 0, 0.45);
    breathe(f, 160);
  } },
  sunrise: { short: 'Sunrise', wait: 24, use: (f, l) => { draw(f, 'sun', f.ship.x, f.ship.y, 290, 0, 0.7); blast(f, f.ship.x, f.ship.y, 290, 40 * UP[l] * might(f), true); breathe(f, 290); } },
  blackout: { short: 'Blackout', wait: 20, use: (f, l) => { bolts(f, 8, 62 * UP[l] * might(f), 2); breathe(f, 150); } },
  stop: { short: 'Stop the Clock', wait: 24, use: (f, l) => { f.frozen = 2 + l; breathe(f, 0); } },
  horizon: { short: 'Event Horizon', wait: 24, use: (f, l) => {
    // Where the crowd is thickest, or just ahead.
    let at = { x: f.ship.x + Math.sign(f.ship.vx || 1) * 130, y: f.ship.y - 20 }, most = 0;
    for (const foe of f.foes) {
      if (foe.mode === 'dead' || Math.hypot(foe.x - f.ship.x, foe.y - f.ship.y) > 380) continue;
      const n = f.foes.filter((e) => e.mode !== 'dead' && Math.hypot(e.x - foe.x, e.y - foe.y) < 110).length + (foe.marked ? 3 : 0);
      if (n > most) { most = n; at = { x: foe.x, y: foe.y }; }
    }
    hole(f, at.x, at.y, 270, 1.9, 130 * UP[l] * might(f));
    breathe(f, 120);
  } },
  cavalry: { short: 'Everyone', wait: 22, use: (f, l) => { f.timers.cavalry = Math.min(12, 2 + f.gear.friends.length + f.ship.aboard.length); f.timers.cavalryHit = 34 * UP[l] * might(f); f.timers.cavalryNext = 0; breathe(f, 120); } },
};
export const skillId = (f: Flight) => heldIn(f.cards, 'skill') ?? 'burst';
export const skillName = (id: string) => CARD[id]?.name ?? SKILLS[id].short;
/** Seconds the skill takes to come back. */
export function waitOf(f: Flight): number {
  const id = skillId(f), level = lv(f, id);
  return SKILLS[id].wait * (1 - 0.1 * Math.max(0, level - 1)) / ((1 + 0.2 * lv(f, 'capacitor')) * (f.gear.coPilot === 'fig' ? 1.15 : 1));
}

/** One by one the people you saved fly in and ram a light through a Hush. */
function cavalry(f: Flight, dt: number): void {
  if (!(f.timers.cavalry > 0) || (f.timers.cavalryNext -= dt) > 0) return;
  f.timers.cavalry--;
  f.timers.cavalryNext = 0.16;
  const seen: number[] = [], n = Math.floor(f.timers.cavalry) % 4;
  let foe = nearest(f, f.ship, 480);
  for (let i = 0; i < n && foe; i++) { seen.push(foe.id); foe = nearest(f, f.ship, 480, seen) ?? foe; }
  if (!foe) return;
  const way = f.timers.cavalry % 2 ? 1 : -1;
  f.events.push({ type: 'zap', from: { x: foe.x - way * 260, y: foe.y - 120 }, to: { x: foe.x, y: foe.y }, id: 'friend' });
  draw(f, 'zap', foe.x - way * 260, foe.y - 120, foe.x + way * 200, foe.y + 20, 0.3);
  if (lv(f, 'tinder')) ignite(f, foe);
  hurtFoe(f, foe, f.timers.cavalryHit);
}

export function setup(f: Flight): void { f.skillWait = 0; f.skillKills = 0; }

export function system(f: Flight, input: Input, dt: number): void {
  const { ship } = f, pressed = !!input.skill && !f.skillHeld;
  f.skillHeld = !!input.skill;
  const pace = (f.boil > 0 ? 2 : 1) * (f.edge && lv(f, 'overtime') ? 3 : 1);
  f.skillWait = Math.max(0, f.skillWait - DT * pace - PER_KILL * (f.kills - f.skillKills));
  f.skillKills = f.kills;
  cavalry(f, dt);
  // A press in the middle of a dash, or a moment too early, still counts.
  f.timers.skillAsk = pressed ? 0.35 : Math.max(0, (f.timers.skillAsk ?? 0) - DT);
  if (ship.landed !== null || !f.timers.skillAsk || f.skillWait > 0 || ship.flicker > 0 || f.spec.kind === 'engine') return;
  f.timers.skillAsk = 0;
  const id = skillId(f);
  SKILLS[id].use(f, Math.max(1, lv(f, id)));
  f.skillWait = waitOf(f);
  f.skillKills = f.kills; // what it kills itself does not hurry it
  f.events.push({ type: 'ability', id });
}
