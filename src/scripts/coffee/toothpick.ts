/**
 * The toothpick: dipped in the dark crema, then drawn over the foam. This is the
 * hand's side of it (how much is on the tip, dots, lines and their smoothing);
 * the crema it leaves is the ink in milk.ts. Lengths are in cup widths.
 */

import type { Cup } from './milk';
import type { Point } from './guides';

/** Length of line in a quick dip, and what a deep one adds. */
export const DIP = 0.2;
const DEEPER = 0.12;
/** Holding still in the crema takes this long to reach a deep dip. */
const DEEP_SECONDS = 1;
/** How much wider a deep dip's lines and dots are. */
const FATTER = 1.5;
/** How firmly the surface follows the tip: dry, and with crema on it. */
const DRY_TOUCH = 1;
const WET_TOUCH = 0.2;
/** Browner than this much milk is crema enough to dip in. */
export const BROWN = 0.5;
const LINE = 0.0045;
/** A tap leaves a dot this wide, and holding still swells it to the second. */
const DOT = 0.011;
const BIG_DOT = 0.019;
/** What a dot takes off the tip, as a length of line. */
const DOT_COST = 0.012;
/** Held this long without moving, the dot starts to swell, this much a second. */
const HOLD = 0.15;
const SWELL = 0.014;
/** Further than this from the press and it is a line, not a dot. */
const STILL = 0.009;
/** The share of each new spot taken up, which takes the shake out. */
const FOLLOW = 0.6;

export interface Toothpick {
  /** How much is on the tip, 0..1 of a full dip. */
  load(): number;
  /** How big the blot on the tip is, 0 for a quick dip to 1 for a deep one. */
  blot(): number;
  /** A clean, dry tip. */
  wipe(): void;
  /** The tip goes down. `lip` is a press off the coffee that still dips. */
  press(at: Point, lip?: boolean): void;
  /** The hand is now here, this long after the last call. */
  move(to: Point, seconds: number): void;
  lift(): void;
  /** Whether this stroke has changed the cup. */
  marked(): boolean;
  /** Whether this stroke tried to draw with nothing on the tip. */
  ranDry(): boolean;
}

const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export function createToothpick(cup: Pick<Cup, 'inkTo' | 'nudgeTo' | 'foamAt'>): Toothpick {
  let left = 0;
  /** How deep the last dip went, 0..1. */
  let depth = 0;
  let marked = false;
  let dry = false;
  let start: Point = [0, 0];
  /** The smoothed spot, where the line has got to, and where the hand is. */
  let smooth: Point = [0, 0];
  let drawn: Point = [0, 0];
  let hand: Point = [0, 0];
  let still = false;
  /** Pressed on foam, so holding or letting go makes a dot. */
  let dotting = false;
  let held = 0;
  let radius = 0;

  const full = () => DIP + DEEPER * depth;
  const blot = () => (depth * left) / full();
  /** The line thins and pales over the second half of a dip. */
  const fade = () => Math.min(1, left / DIP / 0.5);
  const width = (r: number) => r * (0.55 + 0.45 * fade()) * (1 + FATTER * blot());

  /** Leave crema from a to b, if there is foam to take it and any on the tip. */
  function mark(a: Point, b: Point, r: number, cost: number) {
    if (cup.foamAt(...mid(a, b)) < 0.3) return;
    if (left <= 0) {
      dry = true;
      return;
    }
    const before = width(r);
    const strength = 0.4 + 0.6 * fade();
    left = Math.max(0, left - cost);
    cup.inkTo(a[0], a[1], b[0], b[1], before, width(r), strength);
    marked = true;
  }

  /** A curve from where the line is, past `bend`, to `to`, in short pieces. */
  function curve(bend: Point, to: Point) {
    // The tip takes the surface with it, a little when wet and plainly when dry.
    const push = (a: Point, b: Point) => {
      cup.nudgeTo(a[0], a[1], b[0], b[1], left > 0 ? WET_TOUCH : DRY_TOUCH);
      marked = true;
    };
    const from = drawn;
    const long = Math.hypot(bend[0] - from[0], bend[1] - from[1]) + Math.hypot(to[0] - bend[0], to[1] - bend[1]);
    if (long < 1e-5) return;
    const pieces = Math.ceil(long / 0.006);
    for (let n = 1; n <= pieces; n++) {
      const t = n / pieces;
      const s = 1 - t;
      const next: Point = [s * s * from[0] + 2 * s * t * bend[0] + t * t * to[0], s * s * from[1] + 2 * s * t * bend[1] + t * t * to[1]];
      push(drawn, next);
      mark(drawn, next, LINE, Math.hypot(next[0] - drawn[0], next[1] - drawn[1]));
      drawn = next;
    }
  }

  return {
    load: () => left / full(),
    blot,
    wipe: () => {
      left = depth = 0;
      still = dotting = false;
    },
    press(at, lip = false) {
      start = smooth = drawn = hand = at;
      marked = dry = false;
      still = true;
      held = 0;
      radius = LINE;
      const brown = lip || cup.foamAt(...at) < BROWN;
      dotting = !brown;
      if (brown) {
        depth = 0;
        left = DIP;
      }
      // The line starts the moment the tip is down.
      else mark(at, at, LINE, 0);
    },
    move(to, seconds) {
      hand = to;
      if (still && Math.hypot(to[0] - start[0], to[1] - start[1]) > STILL) still = false;
      if (still) {
        held += seconds;
        if (!dotting) {
          // Kept in the crema, the tip picks up a bigger blot.
          depth = Math.min(1, Math.max(0, held - HOLD) / DEEP_SECONDS);
          left = full();
          return;
        }
        if (held < HOLD || radius >= BIG_DOT) return;
        const grown = Math.min(BIG_DOT, Math.max(radius, DOT) + SWELL * seconds);
        mark(start, start, grown, radius === LINE ? DOT_COST : (grown - radius) * 2);
        radius = grown;
        return;
      }
      const next: Point = [smooth[0] + (to[0] - smooth[0]) * FOLLOW, smooth[1] + (to[1] - smooth[1]) * FOLLOW];
      curve(smooth, mid(smooth, next));
      smooth = next;
    },
    lift() {
      if (!still) curve(smooth, hand);
      else if (dotting && radius === LINE) mark(start, start, DOT, DOT_COST);
      still = dotting = false;
    },
    marked: () => marked,
    ranDry: () => dry,
  };
}
