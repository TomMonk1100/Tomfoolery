/**
 * The pouring guides for the latte toy: what each design asks of the hand, when
 * a step counts as done, and the gestures that "Show me" plays back. Pure data
 * and arithmetic, so it is tested without a page. Coordinates run 0..1 across
 * the cup with y downwards, as in milk.ts.
 */

export type Order = 'heart' | 'tulip' | 'rosetta' | 'free';
export type Tool = 'pour' | 'cut' | 'etch' | 'toothpick';
export type Point = readonly [number, number];

export type Step =
  /** Hold here until the ring has filled. */
  | { kind: 'ring'; at: Point; radius: number; secs: number }
  /** One press on a numbered target. */
  | { kind: 'spot'; at: Point; radius: number; secs: number }
  /** Wiggle from the bottom of the ribbon to the top. */
  | { kind: 'zigzag' }
  /** Drag straight down through the milk. */
  | { kind: 'arrow'; from: Point; to: Point };

const arrow = (from: number, to: number): Step => ({ kind: 'arrow', from: [0.5, from], to: [0.5, to] });
const spot = (y: number, secs: number): Step => ({ kind: 'spot', at: [0.5, y], radius: 0.065, secs });

export const STEPS: Record<Order, readonly Step[]> = {
  heart: [{ kind: 'ring', at: [0.5, 0.47], radius: 0.215, secs: 1.5 }, arrow(0.2, 0.8)],
  tulip: [spot(0.64, 0.8), spot(0.5, 0.6), spot(0.37, 0.45), arrow(0.18, 0.86)],
  rosetta: [{ kind: 'zigzag' }, arrow(0.2, 0.86)],
  free: [],
};

/** The rosetta's ribbon: up the cup, narrowing as it goes. */
export function zigzag(u: number): Point {
  const amp = 0.17 * (1 - u * 0.72);
  return [0.5 + Math.sin(u * 8 * Math.PI) * amp, 0.68 - u * 0.38];
}
export const ZIGZAG_SECONDS = 3;

/** How near a pour must be to a target to count towards it. */
const NEAR = 0.12;

export interface Guide {
  readonly order: Order;
  /** The step in hand. STEPS[order].length once all are done. */
  readonly step: number;
  /** Seconds of milk poured on the current target. */
  readonly poured: number;
  /** The step the current stroke began on. */
  readonly began: number;
  /** Highest point this stroke has reached near the middle of the cup. */
  readonly top: number;
  /** This stroke has pulled down through most of the pool. */
  readonly crossed: boolean;
  /* The wiggle: how low it started, how high it got, and its turns. */
  readonly low: number;
  readonly high: number;
  readonly way: number;
  readonly far: number;
  readonly turns: number;
}

export function startGuide(order: Order): Guide {
  return { order, step: 0, poured: 0, began: 0, top: 1, crossed: false, low: 0, high: 1, way: 0, far: 0.5, turns: 0 };
}

export const currentStep = (g: Guide): Step | undefined => STEPS[g.order][g.step];
export const finished = (g: Guide) => STEPS[g.order].length > 0 && g.step >= STEPS[g.order].length;

/** How full the current target is, 0..1. */
export function progress(g: Guide): number {
  const s = currentStep(g);
  return s && (s.kind === 'ring' || s.kind === 'spot') ? Math.min(1, g.poured / s.secs) : 0;
}

const next = (g: Guide, step = g.step + 1): Guide => ({ ...g, step, poured: 0 });

export function press(g: Guide, x: number): Guide {
  return { ...g, began: g.step, top: 1, crossed: false, way: 0, far: x };
}

/** The hand has moved to (x, y) over dt seconds with this tool. */
export function move(g: Guide, tool: Tool, x: number, y: number, dt: number): Guide {
  const steps = STEPS[g.order];
  let now = g;
  if (Math.abs(x - 0.5) <= 0.16 && y < now.top) now = { ...now, top: y };
  const pulled = Math.abs(x - 0.5) <= 0.16 ? y - now.top : 0;
  const last = steps.length - 1;
  // A cut heading down means the hand has moved on to the arrow.
  if (tool !== 'pour' && now.step < last && pulled >= 0.06) now = { ...next(now, last), began: last };
  const s = steps[now.step];
  if (!s) return now;

  if (s.kind === 'arrow') {
    // A pour that was already under way when the arrow lit does not count.
    return pulled >= 0.28 && (tool !== 'pour' || now.began === now.step) ? { ...now, crossed: true } : now;
  }
  if (tool !== 'pour') return now;

  if (s.kind === 'zigzag') {
    let { way, far, turns } = now;
    if (way === 0) {
      if (Math.abs(x - far) > 0.03) [way, far] = [Math.sign(x - far), x];
    } else if ((x - far) * way > 0) far = x;
    else if ((far - x) * way > 0.025) [way, far, turns] = [-way, x, turns + 1];
    const low = Math.max(now.low, y);
    now = { ...now, way, far, turns, low, high: Math.min(now.high, y) };
    return turns >= 4 && y <= 0.34 && low - y >= 0.22 ? next(now) : now;
  }

  if (Math.hypot(x - s.at[0], y - s.at[1]) > (s.kind === 'ring' ? NEAR + 0.02 : NEAR)) return now;
  now = { ...now, poured: now.poured + dt };
  return s.kind === 'ring' && now.poured >= s.secs - 0.1 ? next(now) : now;
}

/** The hand is off the cup. */
export function lift(g: Guide): Guide {
  const s = currentStep(g);
  if (!s) return g;
  if (s.kind === 'arrow') return g.crossed ? next(g) : g;
  if (s.kind === 'zigzag') return g.low >= 0.5 && g.high <= 0.4 ? next(g) : g;
  if (s.kind === 'ring') return g.poured >= s.secs * 0.75 ? next(g) : g;
  return g.poured >= s.secs * 0.3 ? next(g) : g;
}

export const NAMES: Record<Order, string> = { heart: 'heart', tulip: 'tulip', rosetta: 'rosetta', free: 'free pour' };

const PULL = 'Now start on the dot above the milk and drag straight down.';

/** One plain sentence for the step in hand. */
export function statusFor(g: Guide): string {
  if (finished(g)) return `That is a ${NAMES[g.order]}. Press Serve it when you are happy.`;
  const s = currentStep(g);
  if (!s) return 'Hold to pour. Cut and Etch shape the milk, and the Toothpick draws on it.';
  if (s.kind === 'ring') return 'Hold in the ring until it fills.';
  if (s.kind === 'zigzag') return 'Start on the low dot and wiggle side to side as you move up.';
  if (s.kind === 'arrow') return PULL;
  return [
    'Three pours. Hold on 1 until its ring fills, then lift.',
    'Now hold on 2, a little shorter, then lift.',
    'Last pour: a short one on 3.',
  ][g.step];
}

/* ---- "Show me" ------------------------------------------------------------- */

export type Move =
  | { kind: 'pour'; path: (u: number) => Point; secs: number; press: boolean }
  /** A pause: the jug eases over to the next spot while its caption is read. */
  | { kind: 'aim'; to: Point; secs: number; say: string; next: 'pour' | 'cut' }
  | { kind: 'cut'; from: Point; to: Point; secs: number };

const hold = (y: number, secs: number, press = true): Move => ({ kind: 'pour', path: () => [0.5, y], secs, press });
const aim = (to: Point, secs: number, say: string): Move => ({ kind: 'aim', to, secs, say, next: 'pour' });
/** The jug lifts and waits above the cup, then draws straight down. */
const cut = (number: number, from: number, to: number, secs: number, wait: number): Move[] => [
  { kind: 'aim', to: [0.5, from], secs: wait, say: `${number}. Lift the jug and cut straight down.`, next: 'cut' },
  { kind: 'cut', from: [0.5, from], to: [0.5, to], secs },
];

/* The pours and cuts keep the speed that makes good shapes, since slowing the
   hand would change the design. The lesson takes its time in the pauses. */
const ROSETTA: Move[] = [
  aim(zigzag(0), 1, '1. Start low and wiggle side to side as you move up.'),
  { kind: 'pour', path: zigzag, secs: ZIGZAG_SECONDS, press: true },
  hold(0.3, 0.35, false),
  ...cut(2, 0.2, 0.86, 0.7, 1),
];

export const DEMOS: Record<Order, readonly Move[]> = {
  heart: [aim([0.5, 0.47], 1.6, '1. Hold in the middle and let the pool grow.'), hold(0.47, 1.6), ...cut(2, 0.2, 0.8, 0.5, 1.7)],
  tulip: [
    aim([0.5, 0.64], 1, '1. Pour in the lower half, then stop.'),
    hold(0.64, 0.8),
    aim([0.5, 0.5], 0.8, '2. Pour again, a little higher.'),
    hold(0.5, 0.6),
    aim([0.5, 0.37], 0.8, '3. One short pour near the top.'),
    hold(0.37, 0.45),
    ...cut(4, 0.18, 0.86, 0.6, 1),
  ],
  rosetta: ROSETTA,
  free: ROSETTA,
};
