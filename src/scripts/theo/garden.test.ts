import { describe, expect, it, vi } from 'vitest';
import { pickVisitor, visitorClock } from './garden.js';
import { seeded } from './util.js';

type VisitorKind = 'bird' | 'butterfly' | 'lights' | 'lizard' | 'squirrel' | 'cat';
type WeatherState = { wet: boolean; now: { snow: number; storm: number } };
type HourCounts = Record<VisitorKind, number> & { total: number };
type ActiveState = {
  kind: VisitorKind;
  focus: unknown;
  visible: boolean;
  phase: string;
  age: number;
  duration: number;
  familiar: boolean;
  blinking: boolean;
  pawWorld: unknown;
  visitId: number;
};

interface ClockSetupOpts {
  mode?: 'v2' | 'legacy';
  rand?: () => number;
  catChance?: number;
  isBusy?: () => boolean;
  witnessedCats?: number;
  still?: boolean;
}

const KINDS: readonly VisitorKind[] = ['bird', 'butterfly', 'lights', 'lizard', 'squirrel', 'cat'];
const clear: WeatherState = { wet: false, now: { snow: 0, storm: 0 } };

function emptyHourCounts(): HourCounts {
  return { bird: 0, butterfly: 0, lights: 0, lizard: 0, squirrel: 0, cat: 0, total: 0 };
}

function setup(opts: ClockSetupOpts = {}) {
  const { still = false, ...clockOpts } = opts;
  const guests = Object.fromEntries(KINDS.map((name) => [name, { visible: false }])) as Record<
    VisitorKind,
    { visible: boolean }
  >;
  const animate = vi.fn((kind: string) => (kind === 'bird' ? 'perch' : null));
  const play = vi.fn();
  const clock = visitorClock({ guests, animate }, { play }, still, clockOpts);
  return { clock, guests, animate, play };
}

describe('outside Theo’s window', () => {
  it('legacy: keeps the first arrival unpredictable and shares a long rest between visitors', () => {
    const { clock, guests, play } = setup({ mode: 'legacy', rand: seeded(11) });
    expect(clock.next).toBeGreaterThanOrEqual(85);
    expect(clock.next).toBeLessThanOrEqual(200);
    clock.update(clock.next - 1, 1, clear);
    expect(clock.kind).toBeNull();
    clock.update(1, 1, clear);
    expect(Object.values(guests).filter((g) => g.visible)).toHaveLength(1);
    for (let i = 0; i < 16; i++) clock.update(1, 1, clear);
    expect(play.mock.calls.length).toBeLessThanOrEqual(1);
    expect(clock.kind).toBeNull();
    expect(clock.next).toBeGreaterThan(190);
    expect(clock.next).toBeLessThanOrEqual(420);
    clock.next = 0;
    expect(clock.update(0.1, 0, clear)).toBeNull();
    expect(guests.lights.visible || guests.cat.visible).toBe(true);
    expect(guests.bird.visible || guests.butterfly.visible).toBe(false);
  });

  it('legacy: uses one existing slot per clear active hour across day and night', () => {
    const { clock } = setup({ mode: 'legacy', rand: seeded(12) });
    for (const day of [1, 0, 1, 0]) {
      let cats = 0;
      for (let second = 0; second < 3600; second++) {
        const before = clock.kind;
        clock.update(1, day, clear);
        if (!before && clock.kind === 'cat') cats++;
      }
      expect(cats).toBe(1);
    }
  });

  it('preserves the daytime lizard and squirrel weights', () => {
    const rolls = Array.from({ length: 1000 }, (_, i) => (i + 0.5) / 1000);
    const visits = rolls.map((r) => pickVisitor(1, false, r));
    expect(visits.filter((k) => k === 'lizard')).toHaveLength(180);
    expect(visits.filter((k) => k === 'squirrel')).toHaveLength(115);
  });

  it('defers arrivals in rain, snow and storms in both legacy and v2 modes', () => {
    const badWeathers: WeatherState[] = [
      { ...clear, wet: true },
      { wet: false, now: { snow: 1, storm: 0 } },
      { wet: false, now: { snow: 0, storm: 1 } },
    ];

    const legacy = setup({ mode: 'legacy', rand: seeded(13) });
    for (const weather of badWeathers) {
      legacy.clock.next = 0;
      legacy.clock.update(0.1, 1, weather);
      expect(legacy.clock.kind).toBeNull();
      expect(legacy.clock.next).toBeGreaterThan(0);
    }

    for (const weather of badWeathers) {
      const { clock } = setup({ rand: seeded(14) });
      for (let s = 0; s < 3600; s += 5) {
        clock.update(5, 1, weather);
        expect(clock.kind).toBeNull();
      }
      expect(clock.stats.catVisible).toBe(0);
    }
  });

  it('v2: enforces hourly caps, ~15% cat opportunities, and zero false bird triggers across 10,000 dry hours', () => {
    const { clock } = setup({ rand: seeded(2026) });
    expect(clock.mode).toBe('v2');

    const hoursCount = 10000;
    const dt = 5;
    const steps = (hoursCount * 3600) / dt;
    const perHour: HourCounts[] = Array.from({ length: hoursCount }, () => emptyHourCounts());

    let prevKind: VisitorKind | null = null;
    let totalCats = 0;
    let maxCatsPerHour = 0;
    let birdFocusCount = 0;

    for (let step = 0; step < steps; step++) {
      const hourIdx = Math.floor((step * dt) / 3600);
      const res = clock.update(dt, 1, clear);
      if (res !== null) {
        expect(clock.kind).toBe('bird');
        birdFocusCount++;
      }
      const kind = clock.kind as VisitorKind | null;
      if (!prevKind && kind) {
        perHour[hourIdx][kind]++;
        perHour[hourIdx].total++;
        if (kind === 'cat') totalCats++;
      }
      prevKind = kind;
    }

    expect(clock.stats.hours).toBeGreaterThanOrEqual(10000);
    expect(clock.stats.hours).toBeLessThanOrEqual(10001);

    const oppRate = clock.stats.catOpportunities / clock.stats.hours;
    expect(oppRate).toBeGreaterThanOrEqual(0.14);
    expect(oppRate).toBeLessThanOrEqual(0.16);
    expect(clock.stats.catVisible).toBeGreaterThan(0);
    expect(clock.stats.catVisible).toBeLessThanOrEqual(clock.stats.catOpportunities);
    expect(totalCats).toBeGreaterThan(0);
    expect(birdFocusCount).toBeGreaterThan(0);

    for (const h of perHour) {
      if (h.cat > maxCatsPerHour) maxCatsPerHour = h.cat;
      expect(h.bird).toBeLessThanOrEqual(3);
      expect(h.butterfly).toBeLessThanOrEqual(2);
      expect(h.lizard).toBeLessThanOrEqual(1);
      expect(h.squirrel).toBeLessThanOrEqual(1);
      expect(h.cat).toBeLessThanOrEqual(1);
      expect(h.total).toBeGreaterThanOrEqual(4);
      expect(h.total).toBeLessThanOrEqual(7);
    }
    expect(maxCatsPerHour).toBeLessThanOrEqual(1);
  });

  it('v2: cancels reserved cat opportunities without rerolling during mixed weather and twilight (500 hours)', () => {
    const { clock } = setup({ rand: seeded(3030) });
    const dt = 5;
    const totalHours = 500;
    const steps = (totalHours * 3600) / dt;

    let prevKind: VisitorKind | null = null;
    let currentHour = -1;
    let catsThisHour = 0;
    let maxCatsPerHour = 0;

    for (let step = 0; step < steps; step++) {
      const t = step * dt;
      const hourIdx = Math.floor(t / 3600);
      if (hourIdx !== currentHour) {
        currentHour = hourIdx;
        catsThisHour = 0;
      }

      const phase = Math.floor(t / 900) % 6;
      let day = 1;
      let weather: WeatherState = clear;
      if (phase === 2) weather = { ...clear, wet: true };
      else if (phase === 3) weather = { wet: false, now: { snow: 0.8, storm: 0 } };
      else if (phase === 4) weather = { wet: false, now: { snow: 0, storm: 0.8 } };
      else if (phase === 5) day = 0.25;

      const suppressed = phase >= 2;
      clock.update(dt, day, weather);
      const kind = clock.kind as VisitorKind | null;

      if (!prevKind && kind) {
        expect(suppressed).toBe(false);
        if (kind === 'cat') {
          catsThisHour++;
          if (catsThisHour > maxCatsPerHour) maxCatsPerHour = catsThisHour;
        }
      }
      prevKind = kind;
    }

    expect(clock.stats.catOpportunities).toBeGreaterThan(0);
    expect(clock.stats.catVisible).toBeGreaterThan(0);
    expect(clock.stats.catVisible).toBeLessThan(clock.stats.catOpportunities);
    expect(maxCatsPerHour).toBeLessThanOrEqual(1);
  });

  it('v2: enforces >= 180s minimum spacing across hour boundaries (200 dry hours)', () => {
    const { clock } = setup({ rand: seeded(4040) });
    const dt = 5;
    const steps = (200 * 3600) / dt;
    const starts: Array<{ t: number; kind: VisitorKind }> = [];

    let prevKind: VisitorKind | null = null;
    for (let step = 0; step < steps; step++) {
      clock.update(dt, 1, clear);
      const kind = clock.kind as VisitorKind | null;
      if (!prevKind && kind) {
        starts.push({ t: (step + 1) * dt, kind });
      }
      prevKind = kind;
    }

    expect(starts.length).toBeGreaterThanOrEqual(200 * 4);
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i].t - starts[i - 1].t).toBeGreaterThanOrEqual(175);
    }
  });

  it('v2: skips missed slots and buffers 90s after a large hidden-tab jump', () => {
    const { clock } = setup({ rand: seeded(5050) });
    for (let t = 0; t < 400; t += 5) {
      clock.update(5, 1, clear);
    }

    const countStarts = () =>
      (Object.values(clock.stats.visitsByKind) as number[]).reduce((sum, n) => sum + n, 0);
    const startsBefore = countStarts();

    clock.update(1800, 1, clear);
    expect(clock.kind).toBeNull();
    expect(countStarts()).toBe(startsBefore);

    for (let s = 0; s < 80; s++) {
      clock.update(1, 1, clear);
      expect(clock.kind).toBeNull();
    }
  });

  it('v2: produces 1-3 lights clusters at dry night and zero starts in twilight', () => {
    const { clock } = setup({ rand: seeded(6060) });
    const dt = 5;
    const nightHours = 20;
    const nightCounts: HourCounts[] = Array.from({ length: nightHours }, () => emptyHourCounts());

    let prevKind: VisitorKind | null = null;
    for (let step = 0; step < (nightHours * 3600) / dt; step++) {
      const hourIdx = Math.floor((step * dt) / 3600);
      clock.update(dt, 0, clear);
      const kind = clock.kind as VisitorKind | null;
      if (!prevKind && kind) {
        nightCounts[hourIdx][kind]++;
        nightCounts[hourIdx].total++;
      }
      prevKind = kind;
    }

    for (const h of nightCounts) {
      expect(h.lights).toBeGreaterThanOrEqual(1);
      expect(h.lights).toBeLessThanOrEqual(3);
      expect(h.bird).toBe(0);
      expect(h.butterfly).toBe(0);
      expect(h.lizard).toBe(0);
      expect(h.squirrel).toBe(0);
    }

    const twilight = setup({ rand: seeded(6061) });
    for (let step = 0; step < (2 * 3600) / dt; step++) {
      twilight.clock.update(dt, 0.25, clear);
      expect(twilight.clock.kind).toBeNull();
    }
  });

  it('v2: supports reduced motion (still = true) across eligible species without error', () => {
    const { clock, animate } = setup({ still: true, rand: seeded(7070) });
    const seen = new Set<VisitorKind>();

    for (let step = 0; step < (200 * 3600) / 5; step++) {
      clock.update(5, 1, clear);
      if (clock.kind) seen.add(clock.kind as VisitorKind);
    }
    for (let step = 0; step < (30 * 3600) / 5; step++) {
      clock.update(5, 0, clear);
      if (clock.kind) seen.add(clock.kind as VisitorKind);
    }

    expect(seen.has('bird')).toBe(true);
    expect(seen.has('lizard')).toBe(true);
    expect(seen.has('squirrel')).toBe(true);
    expect(seen.has('cat')).toBe(true);
    expect(seen.has('lights')).toBe(true);
    expect(animate).toHaveBeenCalled();
  });

  it('v2: drives 32-second orange cat phases, familiarity, and cat witnessing cleanly', () => {
    const { clock, guests } = setup({ rand: seeded(8080), witnessedCats: 1 });
    const active = () => clock.active as ActiveState | null;
    expect(clock.witnessedCats).toBe(1);

    clock.stageCatForTest({ familiar: false, age: 0 });
    expect(clock.kind).toBe('cat');
    expect(guests.cat.visible).toBe(true);

    clock.update(1.5, 1, clear);
    expect(active()?.phase).toBe('ears');
    expect(active()?.familiar).toBe(false);

    clock.update(3.0, 1, clear);
    expect(active()?.phase).toBe('ear_cue');

    clock.update(4.5, 1, clear);
    expect(active()?.phase).toBe('climb');

    clock.update(6.5, 1, clear);
    expect(active()?.phase).toBe('blink');
    expect(active()?.blinking).toBe(true);

    clock.update(7.5, 1, clear);
    expect(active()?.phase).toBe('paw');
    expect(active()?.familiar).toBe(false);

    clock.update(6.0, 1, clear);
    expect(active()?.phase).toBe('leave');

    clock.update(3.5, 1, clear);
    expect(clock.kind).toBeNull();
    expect(guests.cat.visible).toBe(false);
    expect(clock.active).toBeNull();

    clock.stageCatForTest({ familiar: true, age: 22.5 });
    clock.update(0.1, 1, clear);
    expect(clock.kind).toBe('cat');
    expect(active()?.phase).toBe('paw');
    expect(active()?.familiar).toBe(true);

    clock.recordCatWitness();
    expect(clock.witnessedCats).toBe(2);
    clock.recordCatWitness();
    expect(clock.witnessedCats).toBe(3);
  });
});
