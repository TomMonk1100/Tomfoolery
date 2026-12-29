/**
 * The pouring guides for the latte toy: what each design asks of the hand, when
 * a step counts as done, and the gestures that "Show me" plays back. Pure data
 * and arithmetic, so it is tested without a page. Coordinates run 0..1 across
 * the cup with y downwards, as in milk.ts.
 */

export type Order = 'heart' | 'tulip' | 'rosetta' | 'bear' | 'flower' | 'free';
export type Tool = 'pour' | 'cut' | 'etch' | 'toothpick' | 'cocoa';
export type Point = readonly [number, number];

type Spot = { kind: 'spot'; at: Point; radius: number; secs: number };
type Cocoa = { kind: 'cocoa'; path: (u: number) => Point; radius: number; secs: number };

export type Step =
  /** Hold here until the ring has filled. */
  | { kind: 'ring'; at: Point; radius: number; secs: number }
  /** One press on a numbered target. */
  | Spot
  /** Trace a short drawing on the milk. */
  | Cocoa
  /** Wiggle from the bottom of the ribbon to the top. */
  | { kind: 'zigzag' }
  /** Drag straight down through the milk. */
  | { kind: 'arrow'; from: Point; to: Point };

const arrow = (from: number, to: number): Step => ({ kind: 'arrow', from: [0.5, from], to: [0.5, to] });
const spot = (y: number, secs: number, x = 0.5): Spot => ({ kind: 'spot', at: [x, y], radius: 0.065, secs });

/** Tom's sleepy bear. Each path is both the practice line and the demo gesture. */
const arc = (x: number, y: number, width: number, height: number, tilt = 0) =>
  (t: number): Point => [x - width * Math.cos(Math.PI * t), y - height * Math.sin(Math.PI * t) + tilt * (t - 0.5)];
const cocoa = (path: Cocoa['path'], radius: number, secs = 0.3): Cocoa => ({ kind: 'cocoa', path, radius, secs });
const BEAR: { step: Spot | Cocoa; say: string }[] = [
  { step: spot(0.51, 2.4), say: 'Hold on 1 for a big round face, then lift.' },
  { step: spot(0.25, 0.25, 0.29), say: 'Tap 2 for the left ear.' },
  { step: spot(0.25, 0.25, 0.71), say: 'Tap 3 for the right ear.' },
  { step: cocoa(arc(0.29, 0.305, 0.04, 0.035, -0.03), 0.011), say: 'Trace the left ear with Cocoa.' },
  { step: cocoa(arc(0.71, 0.305, 0.04, 0.035, 0.03), 0.011), say: 'Match it on the right.' },
  { step: cocoa(arc(0.404, 0.495, 0.034, 0.015), 0.01), say: 'Draw one sleepy eye.' },
  { step: cocoa(arc(0.596, 0.495, 0.034, 0.015), 0.01), say: 'Draw the other eye.' },
  { step: cocoa(arc(0.5, 0.722, 0.172, 0.17), 0.0065, 0.7), say: 'Trace a big arch for the muzzle.' },
  { step: cocoa(t => [0.5 + 0.011 * Math.sin(2 * Math.PI * t), 0.619 + 0.012 * Math.cos(2 * Math.PI * t)], 0.014),
    say: 'Dot a little nose.' },
  { step: cocoa(t => [0.5 + 0.135 * (t - 0.5), 0.637 + 0.028 * Math.abs(Math.sin(2 * Math.PI * t))], 0.007, 0.45),
    say: 'Finish with a little W for the smile.' },
];

// A spiral of petals. Pour a little longer at the top to balance the
// downward push of the jug. The last pour opens the flower from its centre.
const FLOWER = Array.from({ length: 7 }, (_, i) => {
  const a = 2 * Math.PI * i / 7;
  const x = 0.5 + 0.16 * Math.sin(a);
  const y = 0.46 - 0.16 * Math.cos(a);
  return { ...spot(y, 0.37 + 0.1 * Math.cos(a), x), radius: 0.052 };
});
FLOWER.push({ ...spot(0.43, 0.25), radius: 0.052 });

function flowerCue(i: number) {
  if (i === 0) return 'Hold on 1 until the ring fills, then lift.';
  if (i === 7) return 'One last dab on 8 to open the flower.';
  return `A short pour on ${i + 1}, then lift.`;
}

export const STEPS: Record<Order, readonly Step[]> = {
  heart: [{ kind: 'ring', at: [0.5, 0.42], radius: 0.215, secs: 1.5 }, arrow(0.12, 0.8)],
  tulip: [spot(0.55, 0.8), spot(0.42, 0.6), spot(0.29, 0.45), arrow(0.12, 0.86)],
  rosetta: [{ kind: 'zigzag' }, arrow(0.12, 0.88)],
  flower: FLOWER,
  bear: BEAR.map(({ step }) => step),
  free: [],
};

/** The rosetta's ribbon: up the cup, narrowing as it goes. */
export function zigzag(u: number): Point {
  // Sweep slightly lower at the sides so each leaf curls back on itself.
  const wave = Math.sin(9 * Math.PI * u);
  const width = 0.15 - 0.115 * u ** 1.5;
  return [0.5 + wave * width, 0.635 - 0.375 * u + 0.045 * wave ** 2];
}
export const ZIGZAG_SECONDS = 2.95;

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
  /** Which parts of the current cocoa line have been touched. */
  readonly traced: number;
}

export function startGuide(order: Order): Guide {
  return { order, step: 0, poured: 0, began: 0, top: 1, crossed: false, low: 0, high: 1, way: 0, far: 0.5, turns: 0, traced: 0 };
}

export const currentStep = (g: Guide): Step | undefined => STEPS[g.order][g.step];
export const finished = (g: Guide) => STEPS[g.order].length > 0 && g.step >= STEPS[g.order].length;

/** How full the current target is, 0..1. */
export function progress(g: Guide): number {
  const s = currentStep(g);
  return s && (s.kind === 'ring' || s.kind === 'spot') ? Math.min(1, g.poured / s.secs) : 0;
}

const next = (g: Guide, step = g.step + 1): Guide => ({ ...g, step, poured: 0, traced: 0 });

export function press(g: Guide, x: number): Guide {
  return { ...g, began: g.step, top: 1, crossed: false, way: 0, far: x };
}

/** The hand has moved to (x, y) over dt seconds with this tool. */
export function move(g: Guide, tool: Tool, x: number, y: number, dt: number): Guide {
  const steps = STEPS[g.order];
  if (tool === 'cocoa') {
    const s = currentStep(g);
    if (s?.kind !== 'cocoa') return g;
    // Let a hand trace in either direction, including across multiple strokes.
    let traced = g.traced;
    for (let i = 0; i < 5; i++) {
      const [tx, ty] = s.path(i / 4);
      if (Math.hypot(tx - x, ty - y) < 0.052) traced |= 1 << i;
    }
    return { ...g, traced };
  }
  let now = g;
  if (Math.abs(x - 0.5) <= 0.16 && y < now.top) now = { ...now, top: y };
  const pulled = Math.abs(x - 0.5) <= 0.16 ? y - now.top : 0;
  const last = steps.length - 1;
  // A cut heading down means the hand has moved on to the arrow.
  if (steps[last]?.kind === 'arrow' && tool !== 'pour' && now.step < last && pulled >= 0.06) now = { ...next(now, last), began: last };
  const s = steps[now.step];
  if (!s) return now;

  if (s.kind === 'arrow') {
    // A pour that was already under way when the arrow lit does not count.
    return pulled >= 0.28 && (tool !== 'pour' || now.began === now.step) ? { ...now, crossed: true } : now;
  }
  if (s.kind === 'cocoa' || tool !== 'pour') return now;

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

  if (Math.hypot(x - s.at[0], y - s.at[1]) > (s.kind === 'ring' ? NEAR + 0.02 : g.order === 'flower' ? 0.09 : NEAR)) return now;
  now = { ...now, poured: now.poured + dt };
  return s.kind === 'ring' && now.poured >= s.secs - 0.1 ? next(now) : now;
}

/** The hand is off the cup. */
export function lift(g: Guide): Guide {
  const s = currentStep(g);
  if (!s) return g;
  if (s.kind === 'cocoa') {
    // Reach both halves, with some leeway for fingers covering the line.
    return (g.traced & 3) && (g.traced & 24) ? next(g) : g;
  }
  if (s.kind === 'arrow') return g.crossed ? next(g) : g;
  if (s.kind === 'zigzag') return g.low >= 0.5 && g.high <= 0.4 ? next(g) : g;
  if (s.kind === 'ring') return g.poured >= s.secs * 0.75 ? next(g) : g;
  return g.poured >= s.secs * 0.3 ? next(g) : g;
}

export const NAMES: Record<Order, string> = { heart: 'heart', tulip: 'tulip', rosetta: 'rosetta', bear: 'bear', flower: 'flower', free: 'free pour' };

const PULL = 'Now start on the dot above the milk and drag straight down.';

/** One plain sentence for the step in hand. */
export function statusFor(g: Guide): string {
  if (finished(g)) return `That is a ${NAMES[g.order]}. Press Serve it when you are happy.`;
  if (g.order === 'flower') return flowerCue(g.step);
  if (g.order === 'bear') return BEAR[g.step].say;
  const s = currentStep(g);
  if (!s) return 'Hold to pour. Shape the milk with Cut or Etch, then draw with Cocoa or the Toothpick.';
  if (s.kind === 'ring') return 'Hold in the ring until it fills.';
  if (s.kind === 'zigzag') return 'Start on the low dot and wiggle side to side as you move up.';
  if (s.kind === 'arrow') return PULL;
  return [
    'Three pours. Hold on 1 until its ring fills, then lift.',
    'Now hold on 2, a little shorter, then lift.',
    'Finish with a short pour on 3.',
  ][g.step];
}

/* ---- "Show me" ------------------------------------------------------------- */

export type Move =
  | { kind: 'pour'; path: (u: number) => Point; secs: number; press: boolean }
  /** A pause: the jug eases over to the next spot while its caption is read. */
  | { kind: 'aim'; to: Point; secs: number; say: string; next: 'pour' | 'cut' | 'cocoa' }
  | Cocoa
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
  hold(zigzag(1)[1], 0.27, false),
  ...cut(2, 0.12, 0.88, 0.7, 1),
];

export const DEMOS: Record<Order, readonly Move[]> = {
  heart: [aim([0.5, 0.42], 1.6, '1. Hold in the middle and let the pool grow.'), hold(0.42, 1.6), ...cut(2, 0.12, 0.8, 0.5, 1.7)],
  tulip: [
    aim([0.5, 0.55], 1, '1. Pour in the lower half, then stop.'),
    hold(0.55, 0.8),
    aim([0.5, 0.42], 0.8, '2. Pour again, a little higher.'),
    hold(0.42, 0.6),
    aim([0.5, 0.29], 0.8, '3. One short pour near the top.'),
    hold(0.29, 0.45),
    ...cut(4, 0.12, 0.86, 0.6, 1),
  ],
  rosetta: ROSETTA,
  flower: FLOWER.flatMap<Move>(({ at, secs }, i) => [
    aim(at, i === 0 ? 1 : 0.48, `${i + 1}. ${flowerCue(i)}`),
    { kind: 'pour', path: () => at, secs, press: true },
  ]),
  bear: BEAR.flatMap<Move>(({ step, say }, i) => {
    const label = `${i + 1}. ${say}`;
    if (step.kind === 'spot') {
      return [aim(step.at, i === 0 ? 1 : 0.65, label), { kind: 'pour', path: () => step.at, secs: step.secs, press: true }];
    }
    return [{ kind: 'aim', to: step.path(0), secs: i === 3 ? 0.95 : 0.5, say: label, next: 'cocoa' }, step];
  }),
  free: ROSETTA,
};

/** Index the pauses, not every gesture. A rosetta ends with a connected hold. */
export function practiceSteps(order: Order) {
  if (order === 'free') return [];
  const labels = {
    heart: ['Build the pool', 'Cut the heart'],
    tulip: ['Base layer', 'Middle layer', 'Top layer', 'Draw the stem'],
    rosetta: ['Wiggle the leaves', 'Draw the stem'],
    bear: ['Face', 'Left ear', 'Right ear', 'Left ear detail', 'Right ear detail', 'Left eye', 'Right eye', 'Muzzle', 'Nose', 'Smile'],
    flower: ['Petal 1', 'Petal 2', 'Petal 3', 'Petal 4', 'Petal 5', 'Petal 6', 'Petal 7', 'Open the center'],
  }[order];
  let step = 0;
  return DEMOS[order].flatMap((m,index) => m.kind === 'aim' ? [{ index, label: labels[step++] }] : []);
}

/** Give one useful correction immediately after an unfinished stroke. */
export function correction(g: Guide, tool: Tool, height: number, x: number, y: number) {
  const s = currentStep(g);
  if (!s) return '';
  if (s.kind === 'arrow') return 'Start above the foam and pull down past the bottom edge in one stroke.';
  if (s.kind === 'cocoa') return g.traced ? 'Follow the whole curve, including both ends.' : 'Start on the dotted line with Cocoa.';
  if (tool !== 'pour') return 'Switch to Pour to build the foam.';
  if (height >= 65) return 'The milk is sinking. Lower Height to Low for a white line.';
  if (s.kind === 'zigzag') return g.turns < 4 ? 'Make four wider turns as you move up.' : 'Carry the wiggle farther up the cup.';
  if (g.poured > 0) return 'Stay on the same spot until the ring fills. Then lift.';
  const dx = s.at[0] - x, dy = s.at[1] - y;
  const direction = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
  return `Move ${direction} into the ring, then hold still.`;
}
