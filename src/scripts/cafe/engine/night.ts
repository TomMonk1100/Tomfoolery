import { DECOYS, TELLS, type Drink, type FidgetKind } from '../types';

/** One night at the café: twelve guests, three mistakes, then the horse. */
export const GUESTS_PER_NIGHT = 12;
export const MAX_STRIKES = 3;
/** A lizard always slips at least once within this many fidgets. */
export const SLIP_WITHIN = 3;

const ARRIVE_SEC = 0.7;
const LEAVE_SEC = 0.5;
const REACT_SEC = 3;
const SEAT_GAP_SEC = 0.5;

export type GuestPhase = 'arriving' | 'waiting' | 'reacting' | 'leaving';
export type Verdict = 'right' | 'wrong' | 'walkout';

export interface Guest {
  id: number;
  /** Index into PATRONS. The look is shared by lizards and people, so it is no clue. */
  look: number;
  lizard: boolean;
  /** Index into HUMANS, used when this guest turns out to be a person. */
  human: number;
  line: number;
  phase: GuestPhase;
  phaseSec: number;
  patience: number;
  patienceMax: number;
  fidget: { kind: FidgetKind; sec: number; duration: number } | null;
  nextFidgetSec: number;
  fidgetCount: number;
  slipAt: number;
  lastKind: FidgetKind | null;
  drink: Drink | null;
  verdict: Verdict | null;
  tip: number;
}

export type NightStatus = 'open' | 'horse' | 'closed' | 'blown';

export interface Night {
  number: number;
  status: NightStatus;
  lanes: (Guest | null)[];
  queue: Guest[];
  seated: number;
  served: number;
  right: number;
  strikes: number;
  tips: number;
  sinceSeated: number;
}

export type NightEvent =
  | { type: 'seated'; lane: number }
  | { type: 'verdict'; lane: number; guest: Guest }
  | { type: 'status'; status: NightStatus };

export type Rng = () => number;

export interface Difficulty {
  patience: number;
  fidgetGap: number;
  fidgetSec: number;
}

export function difficultyFor(night: number): Difficulty {
  const n = Math.max(0, night - 1);
  return {
    patience: Math.max(14, 24 - n * 1.6),
    fidgetGap: Math.max(1.1, 1.9 - n * 0.13),
    fidgetSec: Math.max(0.75, 1.35 - n * 0.1)
  };
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

export interface Cast {
  looks: number;
  humans: number;
  lines: number;
}

export function createNight(number: number, laneCount: number, cast: Cast, rng: Rng = Math.random): Night {
  const lizardCount = 5 + Math.floor(rng() * 3);
  const isLizard = shuffle(range(GUESTS_PER_NIGHT).map((i) => i < lizardCount), rng);
  const looks = shuffle(range(cast.looks), rng);
  const humans = shuffle(range(cast.humans), rng);
  const lines = shuffle(range(cast.lines), rng);
  const { patience } = difficultyFor(number);

  const queue = range(GUESTS_PER_NIGHT).map((i): Guest => ({
    id: i,
    look: looks[i % looks.length]!,
    lizard: isLizard[i]!,
    human: humans[i % humans.length]!,
    line: lines[i % lines.length]!,
    phase: 'arriving',
    phaseSec: 0,
    patience,
    patienceMax: patience,
    fidget: null,
    nextFidgetSec: 0.5 + rng() * 0.6,
    fidgetCount: 0,
    slipAt: Math.floor(rng() * SLIP_WITHIN),
    lastKind: null,
    drink: null,
    verdict: null,
    tip: 0
  }));

  return {
    number,
    status: 'open',
    lanes: range(laneCount).map(() => null),
    queue,
    seated: 0,
    served: 0,
    right: 0,
    strikes: 0,
    tips: 0,
    sinceSeated: SEAT_GAP_SEC
  };
}

/** How many guests should be at the counter right now. */
function wantedGuests(night: Night): number {
  const ramp = night.seated < 2 && night.number === 1 ? 1 : night.seated < 6 ? 2 : 3;
  return Math.min(ramp, night.lanes.length);
}

function pickFidget(guest: Guest, rng: Rng): FidgetKind {
  const slips = guest.lizard && (guest.fidgetCount === guest.slipAt || (guest.fidgetCount > guest.slipAt && rng() < 0.55));
  const pool: readonly FidgetKind[] = (slips ? TELLS : DECOYS).filter((k) => k !== guest.lastKind);
  return pool[Math.floor(rng() * pool.length)]!;
}

function settle(night: Night, guest: Guest, verdict: Verdict): void {
  guest.verdict = verdict;
  guest.phase = verdict === 'walkout' ? 'leaving' : 'reacting';
  guest.phaseSec = 0;
  guest.fidget = null;
  night.served += 1;
  if (verdict === 'right') {
    night.right += 1;
    guest.tip = 2 + Math.round((guest.patience / guest.patienceMax) * 6);
    night.tips += guest.tip;
    return;
  }
  night.strikes += 1;
  if (night.strikes >= MAX_STRIKES) {
    // Word gets around: nobody else comes in, and everyone waiting slips out.
    night.queue = [];
    for (const other of night.lanes) {
      if (other && other !== guest && (other.phase === 'waiting' || other.phase === 'arriving')) {
        other.phase = 'leaving';
        other.phaseSec = 0;
        other.fidget = null;
      }
    }
  }
}

export function serve(night: Night, lane: number, drink: Drink): Guest | null {
  const guest = night.lanes[lane];
  if (night.status !== 'open' || !guest || guest.phase !== 'waiting') return null;
  guest.drink = drink;
  settle(night, guest, guest.lizard === (drink === 'lukewarm') ? 'right' : 'wrong');
  return guest;
}

/** The horse accepts either cup. */
export function serveHorse(night: Night): boolean {
  if (night.status !== 'horse') return false;
  night.status = 'closed';
  return true;
}

export function tickNight(night: Night, dt: number, rng: Rng = Math.random): NightEvent[] {
  const events: NightEvent[] = [];
  if (night.status !== 'open') return events;
  const { fidgetGap, fidgetSec } = difficultyFor(night.number);
  night.sinceSeated += dt;

  for (const [lane, guest] of night.lanes.entries()) {
    if (!guest) continue;
    guest.phaseSec += dt;
    if (guest.phase === 'arriving' && guest.phaseSec >= ARRIVE_SEC) {
      guest.phase = 'waiting';
      guest.phaseSec = 0;
    } else if (guest.phase === 'reacting' && guest.phaseSec >= REACT_SEC) {
      guest.phase = 'leaving';
      guest.phaseSec = 0;
    } else if (guest.phase === 'leaving' && guest.phaseSec >= LEAVE_SEC) {
      night.lanes[lane] = null;
    } else if (guest.phase === 'waiting') {
      guest.patience -= dt;
      if (guest.patience <= 0) {
        guest.patience = 0;
        settle(night, guest, 'walkout');
        events.push({ type: 'verdict', lane, guest });
        continue;
      }
      if (guest.fidget) {
        guest.fidget.sec += dt;
        if (guest.fidget.sec >= guest.fidget.duration) {
          guest.fidget = null;
          guest.nextFidgetSec = fidgetGap * (0.75 + rng() * 0.5);
        }
      } else {
        guest.nextFidgetSec -= dt;
        if (guest.nextFidgetSec <= 0) {
          const kind = pickFidget(guest, rng);
          guest.fidget = { kind, sec: 0, duration: fidgetSec };
          guest.lastKind = kind;
          guest.fidgetCount += 1;
        }
      }
    }
  }

  const present = night.lanes.filter((g) => g !== null).length;
  if (night.queue.length > 0 && present < wantedGuests(night) && night.sinceSeated >= SEAT_GAP_SEC) {
    const empty = night.lanes.flatMap((g, i) => (g ? [] : [i]));
    const lane = empty[Math.floor(rng() * empty.length)]!;
    night.lanes[lane] = night.queue.shift()!;
    night.seated += 1;
    night.sinceSeated = 0;
    events.push({ type: 'seated', lane });
  } else if (present === 0 && night.queue.length === 0) {
    night.status = night.strikes >= MAX_STRIKES ? 'blown' : 'horse';
    events.push({ type: 'status', status: night.status });
  }
  return events;
}
