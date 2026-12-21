import { describe, expect, it } from 'vitest';
import {
  createNight,
  difficultyFor,
  GUESTS_PER_NIGHT,
  MAX_STRIKES,
  serve,
  serveHorse,
  SLIP_WITHIN,
  tickNight,
  type Night
} from '../engine/night';
import { freshSave, parseSave } from '../engine/persistence';
import { TELLS } from '../types';

const CAST = { looks: 12, humans: 14, lines: 14 };

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays a night, calling `act` on every waiting guest each step. */
function play(night: Night, rng: () => number, act: (lane: number) => void): number {
  let sec = 0;
  while (night.status === 'open' && sec < 600) {
    tickNight(night, 0.05, rng);
    sec += 0.05;
    night.lanes.forEach((g, lane) => g?.phase === 'waiting' && act(lane));
  }
  return sec;
}

describe('a night at the café', () => {
  it('can be read perfectly by watching alone, at every difficulty', () => {
    for (const number of [1, 4, 12]) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const rng = seeded(seed);
        const night = createNight(number, 3, CAST, rng);
        play(night, rng, (lane) => {
          const g = night.lanes[lane]!;
          if (g.fidget && (TELLS as readonly string[]).includes(g.fidget.kind)) serve(night, lane, 'lukewarm');
          else if (g.fidgetCount >= SLIP_WITHIN && !g.fidget) serve(night, lane, 'hot');
        });
        expect(night.status).toBe('horse');
        expect(night.right).toBe(GUESTS_PER_NIGHT);
      }
    }
  });

  it('never shows a lizard tell on a person', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const rng = seeded(seed);
      const night = createNight(3, 3, CAST, rng);
      night.queue.forEach((g) => (g.patience = g.patienceMax = 9));
      play(night, rng, (lane) => {
        const g = night.lanes[lane]!;
        if (!g.lizard && g.fidget) expect(TELLS as readonly string[]).not.toContain(g.fidget.kind);
        if (g.patience < 1) serve(night, lane, g.lizard ? 'lukewarm' : 'hot');
      });
      expect(night.right).toBe(GUESTS_PER_NIGHT);
    }
  });

  it('ends after three mix-ups and sends everyone home', () => {
    const rng = seeded(7);
    const night = createNight(5, 3, CAST, rng);
    play(night, rng, (lane) => serve(night, lane, night.lanes[lane]!.lizard ? 'hot' : 'lukewarm'));
    expect(night.status).toBe('blown');
    expect(night.strikes).toBeGreaterThanOrEqual(MAX_STRIKES);
    expect(night.lanes.every((g) => g === null)).toBe(true);
    expect(serveHorse(night)).toBe(false);
  });

  it('counts ignoring people as a mix-up', () => {
    const rng = seeded(3);
    const night = createNight(1, 2, CAST, rng);
    play(night, rng, () => {});
    expect(night.status).toBe('blown');
    expect(night.right).toBe(0);
  });

  it('serves each guest once, and tips more for a quick read', () => {
    const rng = seeded(11);
    const night = createNight(1, 1, CAST, rng);
    while (night.lanes[0]?.phase !== 'waiting') tickNight(night, 0.05, rng);
    const guest = night.lanes[0]!;
    serve(night, 0, guest.lizard ? 'lukewarm' : 'hot');
    expect(serve(night, 0, 'hot')).toBeNull();
    expect(night.served).toBe(1);
    expect(guest.tip).toBe(8);
  });

  it('gets harder, but always leaves time for a lizard to slip', () => {
    for (let n = 1; n < 30; n += 1) {
      const now = difficultyFor(n);
      const next = difficultyFor(n + 1);
      expect(next.patience).toBeLessThanOrEqual(now.patience);
      expect(next.fidgetSec).toBeLessThanOrEqual(now.fidgetSec);
      expect(1.1 + SLIP_WITHIN * now.fidgetSec + (SLIP_WITHIN - 1) * now.fidgetGap * 1.25).toBeLessThan(now.patience - 3);
    }
  });

  it('takes either cup for the horse', () => {
    const night = createNight(1, 3, CAST, seeded(1));
    night.status = 'horse';
    expect(serveHorse(night)).toBe(true);
    expect(night.status).toBe('closed');
  });
});

describe('café save', () => {
  it('starts fresh from missing or damaged data', () => {
    expect(parseSave(null)).toEqual(freshSave());
    expect(parseSave('{nope')).toEqual(freshSave());
    expect(parseSave('null')).toEqual(freshSave());
    expect(parseSave('{"night":-2,"met":"x","bestTips":"9"}')).toEqual(freshSave());
  });

  it('round-trips progress', () => {
    const save = { night: 4, bestTips: 71, met: ['iggy_iguana'], muted: false };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });
});
