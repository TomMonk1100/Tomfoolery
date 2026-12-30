/**
 * What flies over a painted scene. Turkey vultures circle by day. At dusk and
 * through the night, bats pour out from behind the trees, the way they do in
 * Tom's photo. Two canvases: one behind the title, one in front of it, so the
 * river of bats runs through the letters.
 */
export interface Air { ctx: CanvasRenderingContext2D; w: number; h: number }

/** Half of a silhouette, nose to tail: how far forward, and how far out along the wing. */
type Half = readonly (readonly [forward: number, out: number])[];

const BAT: Half = [
  [0.27, 0], [0.36, 0.055], [0.23, 0.095], [0.16, 0.13], [0.35, 0.4], [0.06, 1], [0, 0.72], [-0.19, 0.68], [-0.05, 0.44], [-0.24, 0.35], [-0.1, 0.14], [-0.27, 0],
];
const SPECK: Half = [[0.2, 0], [0.08, 1], [-0.2, 0]];
const VULTURE: Half = [
  [0.33, 0], [0.3, 0.045], [0.2, 0.07], [0.21, 0.13], [0.26, 0.46], [0.2, 0.74], [0.17, 1], [0.1, 0.8], [0.06, 1.02], [0.01, 0.8], [-0.05, 0.98], [-0.07, 0.78], [-0.15, 0.91], [-0.14, 0.72], [-0.19, 0.54], [-0.2, 0.13], [-0.45, 0.12], [-0.47, 0],
];

/**
 * Adds one flier to the current path. It is left open: filling closes it, and
 * closing a thousand of them by hand took most of the frame. `lift` raises the wing tips, and `tilt`
 * is how much we see it from the side rather than from below.
 */
function trace(ctx: CanvasRenderingContext2D, shape: Half, x: number, y: number, size: number, heading: number, lift: number, tilt: number) {
  const c = Math.cos(heading), s = Math.sin(heading);
  const spread = Math.cos(lift), up = Math.sin(lift);
  const len = shape.length;
  for (let i = 0; i < len; i++) {
    const f = shape[i][0], v = shape[i][1];
    const px = x + size * (c * f - s * v * spread);
    const py = y + size * ((s * f + c * v * spread) * tilt - Math.abs(v) * up);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  for (let i = len - 2; i > 0; i--) {
    const f = shape[i][0], v = -shape[i][1];
    const px = x + size * (c * f - s * v * spread);
    const py = y + size * ((s * f + c * v * spread) * tilt - Math.abs(v) * up);
    ctx.lineTo(px, py);
  }
}

/* ---- The river of bats --------------------------------------------------- */

/** The way out: up from the trees, across, and over our heads. Fractions of the sky. */
const RIVER = [[0.075, 1.2], [0.08, 1.02], [0.105, 0.76], [0.22, 0.6], [0.37, 0.62], [0.5, 0.49], [0.63, 0.31], [0.79, 0.28], [0.93, 0.09], [1.12, -0.12]] as const;

interface Bat { at: number; pace: number; side: number; high: number; beat: number; phase: number; own: number }

const makeBats = (n: number): Bat[] => Array.from({ length: n }, () => {
  const spread = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  return { at: Math.random(), pace: 0.85 + Math.random() * 0.34, side: spread(), high: spread(), beat: 38 + Math.random() * 16, phase: Math.random() * 7, own: 0.8 + Math.random() * 0.45 };
});

function drawBats(far: Air, near: Air, bats: readonly Bat[], time: number, color: string) {
  const { w, h } = far;
  const scale = Math.min(1.25, Math.max(0.62, w / 1440));
  far.ctx.beginPath();
  near.ctx.beginPath();
  const riverMax = RIVER.length - 3.0001;
  const riverSpan = RIVER.length - 3;
  for (let bi = 0; bi < bats.length; bi++) {
    const b = bats[bi];
    // they seem to speed up and spread out as they come closer
    const t = ((b.at + time * 0.026 * b.pace) % 1) ** 2.3;
    const span = Math.min(riverMax, Math.max(0, t) * riverSpan);
    const i = Math.floor(span), f = span - i;
    const f2 = f * f, f3 = f2 * f;
    const a = RIVER[i], rp = RIVER[i + 1], c = RIVER[i + 2], d = RIVER[i + 3];
    const a0 = a[0], b0 = rp[0], c0 = c[0], d0 = d[0];
    const a1 = a[1], b1 = rp[1], c1 = c[1], d1 = d[1];
    const c2x = 2 * a0 - 5 * b0 + 4 * c0 - d0;
    const c3x = 3 * b0 - a0 - 3 * c0 + d0;
    const x = 0.5 * (2 * b0 + (c0 - a0) * f + c2x * f2 + c3x * f3);
    const vx = 0.5 * (c0 - a0 + 2 * c2x * f + 3 * c3x * f2);
    const c2y = 2 * a1 - 5 * b1 + 4 * c1 - d1;
    const c3y = 3 * b1 - a1 - 3 * c1 + d1;
    const y = 0.5 * (2 * b1 + (c1 - a1) * f + c2y * f2 + c3y * f3);
    const vy = 0.5 * (c1 - a1 + 2 * c2y * f + 3 * c3y * f2);
    const dx = vx * w, dy = vy * h, long = Math.hypot(dx, dy) || 1;
    // the whole river sways, and each bat wanders in it
    const sway = Math.sin(t * 9 - time * 0.42) * 0.05 * t + Math.sin(t * 21 + time * 0.7) * 0.016 * t;
    const width = 0.014 + 0.44 * t ** 1.5;
    const jitter = Math.sin(time * 2.3 * b.own + b.phase * 3) * 0.3 + Math.sin(time * 5.1 + b.phase) * 0.12;
    const off = (sway + width * (b.side + jitter * 0.24)) * h;
    const px = x * w + (-dy / long) * off + b.high * width * 0.5 * h;
    const py = y * h + (dx / long) * off;
    const size = (1.7 + 27 * t ** 2.7) * b.own * scale;
    // they fly at us, so the wings open left and right
    const roll = Math.PI / 2 + jitter * 1.5 + b.high * 0.5;
    const lift = Math.sin(time * b.beat * (1 - t * 0.55) + b.phase) * 0.85 + 0.1;
    trace((t > 0.5 && b.side > -0.1 ? near : far).ctx, size > 5 ? BAT : SPECK, px, py, size, roll, lift, 0.85);
  }
  far.ctx.fillStyle = color;
  far.ctx.fill();
  near.ctx.fillStyle = color;
  near.ctx.fill();
}

/* ---- Vultures on a warm afternoon ---------------------------------------- */

interface Bird { ring: number; angle: number; reach: number; size: number; pace: number; high: number }

const RINGS = [{ x: 0.77, y: 0.5, wide: 0.12 }, { x: 0.3, y: 0.72, wide: 0.075 }] as const;
const BIRDS: readonly Bird[] = [
  { ring: 0, angle: 0, reach: 1, size: 30, pace: 0.36, high: -0.12 },
  { ring: 0, angle: 2.4, reach: 0.72, size: 24, pace: 0.42, high: 0.02 },
  { ring: 0, angle: 4.3, reach: 1.25, size: 27, pace: 0.33, high: -0.22 },
  { ring: 0, angle: 5.2, reach: 0.9, size: 20, pace: 0.4, high: 0.12 },
  { ring: 1, angle: 1, reach: 1, size: 13, pace: 0.38, high: 0 },
  { ring: 1, angle: 3.6, reach: 0.7, size: 11, pace: 0.45, high: -0.08 },
  { ring: 1, angle: 5.1, reach: 1.3, size: 12, pace: 0.35, high: 0.06 },
];

function drawVultures(far: Air, near: Air, time: number, color: string) {
  const { w, h } = far;
  const scale = Math.min(1.2, Math.max(0.6, w / 1440));
  for (const air of [far, near]) air.ctx.beginPath();
  for (const [i, bird] of BIRDS.entries()) {
    const ring = RINGS[bird.ring];
    const a = bird.angle + time * bird.pace;
    const r = ring.wide * bird.reach * Math.max(w, 700);
    const x = (ring.x + Math.sin(time * 0.05 + bird.ring) * 0.03) * w + Math.cos(a) * r;
    const y = (ring.y + bird.high) * h + Math.sin(a) * r * 0.3;
    // now and then, two slow beats; the rest is gliding with the wings held up a little
    const beat = (time * 0.13 + i * 0.37) % 1;
    const lift = 0.24 + (beat < 0.13 ? Math.sin((beat / 0.13) * Math.PI * 4) * 0.42 : Math.sin(time * 1.1 + i) * 0.04);
    trace((i === 2 ? near : far).ctx, VULTURE, x, y, bird.size * scale, a + Math.PI / 2, lift, 0.42 + 0.1 * Math.sin(a));
  }
  for (const air of [far, near]) { air.ctx.fillStyle = color; air.ctx.fill(); }
}

/* ---- Putting them in the air --------------------------------------------- */

const LIGHTS = { paper: 'day', golden: 'dusk', night: 'night' } as const;
const COLORS = { day: 'rgba(33, 30, 62, 0.86)', dusk: 'rgba(38, 14, 48, 0.9)', night: 'rgba(142, 150, 212, 0.52)' } as const;

/**
 * Runs the life in `scene`'s sky while it is on screen. Needs a canvas marked
 * `data-flock="far"` and one marked `"near"`. A scene that can be on screen and
 * still out of sight says so with `awake`, and calls what this returns when that changes.
 */
export function mountFlock(scene: HTMLElement, signal: AbortSignal, awake = () => true): () => void {
  const canvases = ['far', 'near'].map((name) => scene.querySelector<HTMLCanvasElement>(`[data-flock="${name}"]`)!);
  const airs = canvases.map((canvas): Air => ({ ctx: canvas.getContext('2d')!, w: 0, h: 0 }));
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let bats: Bat[] = [];
  let frame = 0;
  let seen = false;
  // start with the river already flowing
  let time = 40;
  let last = 0;

  const light = () => (scene.dataset.light as keyof typeof COLORS | undefined)
    ?? LIGHTS[(document.documentElement.dataset.skyTheme ?? 'paper') as keyof typeof LIGHTS] ?? 'day';

  function draw() {
    const hour = light();
    for (const { ctx } of airs) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (hour === 'day') drawVultures(airs[0], airs[1], time, COLORS.day);
    else drawBats(airs[0], airs[1], bats, time, COLORS[hour]);
  }

  // Thirty frames a second is plenty for wings, and half the work.
  function step(now: number) {
    frame = 0;
    if (now - last < 30) return run();
    time += Math.min(0.05, (now - last) / 1000);
    last = now;
    draw();
    run();
  }

  function run() {
    if (frame || !seen || !awake() || document.hidden || still.matches || signal.aborted) return;
    frame = requestAnimationFrame(step);
  }

  function fit() {
    const { width, height } = canvases[0].getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvases.forEach((canvas, i) => {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      airs[i].ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      airs[i].w = width;
      airs[i].h = height;
    });
    const wanted = Math.round(Math.min(2400, Math.max(1000, width * 1.7)));
    if (bats.length !== wanted) bats = makeBats(wanted);
    draw();
  }

  const resize = new ResizeObserver(fit);
  resize.observe(canvases[0]);
  const watch = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) { last = performance.now(); run(); }
    else { cancelAnimationFrame(frame); frame = 0; }
  });
  watch.observe(scene);
  const wake = () => {
    if (!seen || document.hidden || !awake()) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    last = performance.now();
    draw();
    run();
  };
  document.addEventListener('visibilitychange', wake, { signal });
  window.addEventListener('tomfoolery:sky-change', wake, { signal });
  still.addEventListener('change', wake, { signal });
  signal.addEventListener('abort', () => { cancelAnimationFrame(frame); resize.disconnect(); watch.disconnect(); });
  return wake;
}
