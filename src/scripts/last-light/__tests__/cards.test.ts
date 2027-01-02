import { describe, expect, it } from 'vitest';
import { FIRST_CARDS, SKY, STARS, unlockedCards } from '../data/sky';
import { CARD, CARDS, FAMILIES, gunsIn, maxLevel, offer, open, withCard } from '../sim/cards';
import { createFlight, step } from '../sim/flight';
import { mulberry32 } from '../sim/rng';
import type { Cards, Flight, FlightSpec } from '../sim/types';
import { fly, idle } from './pilot';

const ALL = CARDS.map((c) => c.id);
const spec = (more: Partial<FlightSpec> = {}): FlightSpec => ({ seed: 11, act: 1, layer: 2, kind: 'rescue', difficulty: 'pilot', hour: 0, ...more });
const make = (cards: Cards, more: Partial<FlightSpec> = {}) => createFlight(spec(more), { frame: 'ninth', cards, lights: 5, maxLights: 5, coPilot: null, perks: [], unlocked: ALL, friends: ['marlow', 'juno'], style: 'smooth' });
const sound = (f: Flight) => [f.ship.x, f.ship.y, f.ship.vx, f.ship.vy, f.darkX, f.heat, ...f.foes.flatMap((e) => [e.x, e.y, e.hp]), ...f.bolts.flatMap((b) => [b.x, b.y])].every(Number.isFinite);

describe('the cards', () => {
  it('says what each one does, and what more of it does', () => {
    expect(new Set(ALL).size).toBe(CARDS.length);
    for (const c of CARDS) { expect(c.text, c.id).toMatch(/\.$/); if (maxLevel(c.id) > 1) expect(c.more, c.id).toMatch(/\.$/); }
  });
  it('gives every family guns, a dash, a skill and charms', () => {
    for (const family of Object.keys(FAMILIES)) for (const slot of family === 'flight' ? ['charm'] : ['gun', 'dash', 'skill', 'charm']) expect(CARDS.some((c) => c.family === family && c.slot === slot), `${family} ${slot}`).toBe(true);
  });
  it('levels up to three, and a new dash takes the old one’s place', () => {
    let cards: Cards = {};
    for (let i = 0; i < 5; i++) cards = withCard(cards, 'comet');
    expect(cards).toEqual({ comet: 3 });
    expect(withCard(cards, 'skip')).toEqual({ skip: 1 });
    expect(withCard({ sunrise: 1, comet: 2 }, 'stop')).toEqual({ comet: 2, stop: 1 });
  });
  it('offers different cards, never one that cannot be taken', () => {
    for (let s = 0; s < 300; s++) {
      const r = mulberry32(s);
      let cards: Cards = { pilot: 1 };
      for (let n = 0; n < 40; n++) {
        const got = offer(r, 3, cards, ALL, n % 2 ? 'hollow' : undefined);
        expect(new Set(got).size).toBe(got.length);
        for (const id of got) { expect(open(cards, ALL).map((c) => c.id)).toContain(id); expect(cards[id] ?? 0).toBeLessThan(maxLevel(id)); }
        if (!got.length) break;
        cards = withCard(cards, got[0]);
        expect(gunsIn(cards).length).toBeLessThanOrEqual(4);
      }
    }
  });
  it('shows a gun while the ship has only its first one', () => {
    for (let s = 0; s < 100; s++) expect(offer(mulberry32(s), 3, { pilot: 1 }, FIRST_CARDS, 'clock').some((id) => CARD[id].slot === 'gun')).toBe(true);
  });
  it('can all be reached by lighting the sky, and each star adds something', () => {
    expect(new Set(unlockedCards(STARS.map((s) => s.id)))).toEqual(new Set(ALL));
    for (const c of SKY) for (const s of c.stars) expect(s.cost, s.id).toBeGreaterThan(0);
  });
});

describe.each(CARDS.map((c) => [c.name, c.id] as const))('%s', (_name, id) => {
  it('flies at every level, the same way twice', () => {
    for (const level of [1, maxLevel(id)]) {
      const once = () => { const f = make({ pilot: 1, sunspitter: 1, [id]: level }); fly(f, 5, { most: 25, each: (q) => { if (!sound(q)) throw new Error(`${id} made a number that is not one at ${q.time}`); } }); return [f.time, f.kills, f.ship.x, f.ship.pips]; };
      expect(once()).toEqual(once());
    }
  });
});

describe('guns', () => {
  it.each(CARDS.filter((c) => c.slot === 'gun').map((c) => c.id))('%s kills by itself, with no help from the pilot', (id) => {
    const f = make({ [id]: 2 });
    Object.assign(f.ship, { landed: null, x: 700, y: 300 });
    f.ship.aboard.push('marlow');
    f.state = 'flying';
    for (let n = 0; n < 120 * 25 && !f.kills; n++) { f.ship.safe = 9; f.ship.pips = 5; f.darkTime = -99; step(f, { ...idle, thrust: f.ship.y > 320 }); f.events.length = 0; }
    expect(f.kills).toBeGreaterThan(0);
  });
});

describe('skills', () => {
  it.each(['burst', ...CARDS.filter((c) => c.slot === 'skill').map((c) => c.id)])('%s goes off on the button, then needs time', (id) => {
    const f = make(id === 'burst' ? { pilot: 1 } : { pilot: 1, [id]: 1 });
    Object.assign(f.ship, { landed: null, x: 700, y: 300 });
    f.state = 'flying';
    f.events.length = 0;
    step(f, { ...idle, skill: true });
    expect(f.events.some((e) => e.type === 'ability')).toBe(true);
    expect(f.skillWait).toBeGreaterThan(3);
    for (let i = 0; i < 30; i++) step(f, idle);
    f.events.length = 0;
    step(f, { ...idle, skill: true });
    expect(f.events.some((e) => e.type === 'ability')).toBe(false);
  });
});
