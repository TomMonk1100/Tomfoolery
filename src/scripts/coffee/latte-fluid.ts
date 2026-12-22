/**
 * High-resolution incompressible radial-bloom + pull-through fluid marbling
 * engine for LattePourToy.astro.
 *
 * Uses exact area-preserving radial displacement (the classic digital marbling
 * algorithm) so holding in place blooms crisp ivory microfoam rings that push
 * golden tiger-striped crema outward with ZERO gray-soup smearing, and pulling
 * through carves razor-sharp heart clefts, tulip stacks, and rosetta leaves.
 */

import { playChime } from '../foley';

type ToolMode = 'pour' | 'etch';
type OrderId = 'heart' | 'tulip' | 'rosetta' | 'free';

// The pour is worked out on a 260-unit cup and held in a finer buffer, so the
// big cup on the coffee page stays sharp.
const GRID = 260;
const DETAIL = 1.5;
const PX = Math.round(GRID * DETAIL);
/** How far apart the drops fall while the jug moves. */
const LEAF_GAP = 9;

/** The part of the cup a stroke changed, in buffer pixels. */
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const WHOLE: Box = { x0: 0, y0: 0, x1: PX - 1, y1: PX - 1 };

interface Color3 {
  r: number;
  g: number;
  b: number;
}

const MILK: Color3 = { r: 251, g: 245, b: 233 };
/** The thin dark line of crema that keeps two layers of milk apart. */
const SEAM: Color3 = { r: 122, g: 66, b: 28 };

function createCremaBuffer(size: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(size * size * 4);
  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      // Crema: deep red-brown at the rim, hazelnut in the middle, with slow
      // tiger mottling and a scatter of tiny bubbles.
      const stripe =
        Math.sin(dx * 11 + Math.cos(dy * 9) * 1.4) * 0.5 +
        Math.sin((dx * 7 - dy * 8) + Math.sin(ang * 3) * 0.8) * 0.5;
      const mottle = Math.sin(dx * 23 + Math.sin(dy * 17) * 2) * Math.sin(dy * 21 + Math.sin(dx * 13) * 2);
      const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const speck = grain - Math.floor(grain) > 0.993 ? 34 : (grain - Math.floor(grain) - 0.5) * 7;
      const rim = Math.max(0, Math.min(1, (r - 0.52) / 0.48)) ** 1.3;
      const baseR = 160 + stripe * 17 + mottle * 11 + speck - rim * 92;
      const baseG = 88 + stripe * 12 + mottle * 7 + speck * 0.8 - rim * 62;
      const baseB = 37 + stripe * 6 + mottle * 3 + speck * 0.5 - rim * 28;

      const idx = (y * size + x) * 4;
      buf[idx] = Math.max(0, Math.min(255, Math.round(baseR)));
      buf[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG)));
      buf[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB)));
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

/** The crema is worked out once; each fresh shot is a copy of it. */
let crema: Uint8ClampedArray | null = null;
const freshShot = () => new Uint8ClampedArray(crema ??= createCremaBuffer(PX));

/**
 * Incompressible radial milk drop: every pixel outside radius R maps backward
 * from sqrt(d^2 - R^2), preserving total area and pushing crema outward crisply.
 */
function applyMilkDrop(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  size: number,
  cx: number,
  cy: number,
  dropR: number,
  milkColor: Color3 = MILK,
  reach = dropR * 7
): Box {
  const r2 = dropR * dropR;
  // The push fades out at the edge of the area we touch, so it leaves no seam.
  const maxCheck = Math.min(size, Math.ceil(Math.max(dropR, reach)));
  const fadeFrom = maxCheck * 0.5;
  const x0 = Math.max(0, Math.floor(cx - maxCheck));
  const x1 = Math.min(size - 1, Math.ceil(cx + maxCheck));
  const y0 = Math.max(0, Math.floor(cy - maxCheck));
  const y1 = Math.min(size - 1, Math.ceil(cy + maxCheck));

  dst.set(src);

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const rowOff = y * size;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      const dstIdx = (rowOff + x) * 4;

      if (d2 <= r2) {
        // Soft 1.5px anti-aliased velvety edge on the freshly poured milk
        const d = Math.sqrt(d2);
        const edge = Math.max(0, Math.min(1, (dropR - d) / 1.4));
        const inv = 1 - edge;
        dst[dstIdx] = Math.round(milkColor.r * edge + src[dstIdx] * inv);
        dst[dstIdx + 1] = Math.round(milkColor.g * edge + src[dstIdx + 1] * inv);
        dst[dstIdx + 2] = Math.round(milkColor.b * edge + src[dstIdx + 2] * inv);
        dst[dstIdx + 3] = 255;
      } else {
        // Area-preserving inverse radial displacement
        const d = Math.sqrt(d2);
        if (d >= maxCheck) continue;
        const fade = d <= fadeFrom ? 1 : 1 - ((d - fadeFrom) / (maxCheck - fadeFrom)) ** 2;
        const scale = Math.sqrt(1 - (r2 * fade) / d2);
        const sx = cx + dx * scale;
        const sy = cy + dy * scale;
        const ix = Math.floor(sx);
        const iy = Math.floor(sy);
        if (ix >= 0 && ix < size - 1 && iy >= 0 && iy < size - 1) {
          const fx = sx - ix;
          const fy = sy - iy;
          const i00 = (iy * size + ix) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + size * 4;
          const i11 = i01 + 4;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;
          dst[dstIdx] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
          dst[dstIdx + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
          dst[dstIdx + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
          dst[dstIdx + 3] = 255;
        }
      }
    }
  }
  return { x0, y0, x1, y1 };
}

/**
 * Crisp directional pull-through / etching tine displacement:
 * pulls foam & crema cleanly along the stroke direction with Gaussian falloff.
 */
function applyTinePull(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  size: number,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  radius: number,
  strength: number
): Box | null {
  const vx = xB - xA;
  const vy = yB - yA;
  const segLen = Math.hypot(vx, vy);
  if (segLen < 0.25) return null;

  const inv2Sigma2 = 1 / (2 * radius * radius);
  const pad = Math.ceil(radius * 3.1);
  const x0 = Math.max(0, Math.floor(Math.min(xA, xB) - pad));
  const x1 = Math.min(size - 1, Math.ceil(Math.max(xA, xB) + pad));
  const y0 = Math.max(0, Math.floor(Math.min(yA, yB) - pad));
  const y1 = Math.min(size - 1, Math.ceil(Math.max(yA, yB) + pad));

  dst.set(src);

  for (let y = y0; y <= y1; y++) {
    const rowOff = y * size;
    for (let x = x0; x <= x1; x++) {
      // Closest point on segment AB
      const t = Math.max(0, Math.min(1, ((x - xA) * vx + (y - yA) * vy) / (segLen * segLen)));
      const px = xA + t * vx;
      const py = yA + t * vy;
      const d2 = (x - px) * (x - px) + (y - py) * (y - py);
      const w = Math.exp(-d2 * inv2Sigma2) * strength;
      if (w < 0.008) continue;

      const sx = x - vx * w;
      const sy = y - vy * w;
      const ix = Math.floor(sx);
      const iy = Math.floor(sy);
      if (ix >= 0 && ix < size - 1 && iy >= 0 && iy < size - 1) {
        const fx = sx - ix;
        const fy = sy - iy;
        const i00 = (iy * size + ix) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + size * 4;
        const i11 = i01 + 4;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;
        const dstIdx = (rowOff + x) * 4;
        dst[dstIdx] = src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11;
        dst[dstIdx + 1] = src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11;
        dst[dstIdx + 2] = src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11;
        dst[dstIdx + 3] = 255;
      }
    }
  }
  return { x0, y0, x1, y1 };
}

const ORDER_GUIDES: Record<OrderId, { hint: string; steps: string }> = {
  heart: {
    hint: 'Heart: hold in the middle to pour a round pool, then drag straight down through it.',
    steps: '1. Hold center · 2. Pull down',
  },
  tulip: {
    hint: 'Tulip: hold in three spots from bottom to top, then drag straight down through them.',
    steps: '1. Stack 3 blooms · 2. Pull down',
  },
  rosetta: {
    hint: 'Rosetta: hold and wiggle side to side as you move up, then cut straight down the middle.',
    steps: '1. Wiggle upward · 2. Slice down',
  },
  free: {
    hint: 'Free pour: hold to pour, drag fast to cut through, or switch to pull and etch.',
    steps: 'Free pour',
  },
};

export function mountLattePourToy(root: HTMLElement): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-latte-canvas]');
  const statusEl = root.querySelector<HTMLElement>('[data-latte-status]');
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-latte-tool-btn]'));
  const orderButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-latte-order]'));
  const demoBtn = root.querySelector<HTMLButtonElement>('[data-latte-demo]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-latte-reset]');
  const undoBtn = root.querySelector<HTMLButtonElement>('[data-latte-undo]');
  const serveBtn = root.querySelector<HTMLButtonElement>('[data-latte-serve]');

  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const offscreen = document.createElement('canvas');
  offscreen.width = PX;
  offscreen.height = PX;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return () => {};

  let front: Uint8ClampedArray = freshShot();
  let back: Uint8ClampedArray = new Uint8ClampedArray(front.length);
  const imgData = offCtx.createImageData(PX, PX);

  interface UndoSnapshot {
    buffer: Uint8ClampedArray;
    hasPoured: boolean;
  }

  const STEP_MS = 1000 / 60;
  const undoStack: UndoSnapshot[] = [];
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;
  let activeTool: ToolMode = 'pour';
  let activeOrder: OrderId = 'heart';
  let hasPoured = false;
  let isDown = false;
  let lastPt: { x: number; y: number } | null = null;
  let holdPt: { x: number; y: number } | null = null;
  /** When the hand last moved: milk only pools while it rests. */
  let restedAt = 0;
  let poured = false;
  let sweep = 0;
  let sinceDrop = 0;
  let pointerHover: { x: number; y: number } | null = null;
  let demoTimer: number | null = null;
  /** Pours the rest of a running demonstration at once. */
  let rushDemo: (() => void) | null = null;
  /** The photo of a served cup leaves out the pouring guide. */
  let photographing = false;
  let rafId = 0;
  /** What changed since the pour was last lit, so only that is lit again. */
  let stale: Box | null = { ...WHOLE };
  const touch = (box: Box) => {
    stale = stale
      ? { x0: Math.min(stale.x0, box.x0), y0: Math.min(stale.y0, box.y0), x1: Math.max(stale.x1, box.x1), y1: Math.max(stale.y1, box.y1) }
      : { ...box };
  };
  /** A finished demonstration is in the cup: the next press starts a fresh one. */
  let demonstrated = false;
  /** Where milk is falling, if it is. */
  let stream: { x: number; y: number } | null = null;
  let lastFrameTs = 0;
  let pourAccumMs = 0;
  let inView = true;
  let destroyed = false;
  let introduced = false;

  const cue = root.querySelector<HTMLElement>('[data-latte-cue]');
  /** The note on the cup shows while the cup is waiting for you. */
  const syncCue = () => {
    if (!cue) return;
    cue.textContent = activeTool === 'pour' ? 'Hold here to pour' : 'Drag here to draw';
    cue.classList.toggle('is-away', isDown || demoTimer !== null || (hasPoured && !demonstrated));
  };

  const setStatus = (msg: string) => {
    if (statusEl) statusEl.textContent = msg;
  };

  const syncUndoBtn = () => {
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  };

  const pushUndo = () => {
    undoStack.push({ buffer: new Uint8ClampedArray(front), hasPoured });
    if (undoStack.length > 10) undoStack.shift();
    syncUndoBtn();
  };

  const swapBuffers = () => {
    const tmp = front;
    front = back;
    back = tmp;
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTs = 0;
    pourAccumMs = 0;
  };

  /** Frames keep coming only while milk is falling. */
  const shouldAnimate = () => !destroyed && inView && !document.hidden && (stream !== null || (isDown && activeTool === 'pour'));

  let requestRender = () => {};

  /** A drop of milk, with an optional ring of crema laid down first. */
  const dropMilk = (gx: number, gy: number, r: number, seam = 0) => {
    if (r > 0 && (demoTimer !== null || isDown) && !reducedMotion) stream = { x: gx, y: gy };
    if (seam > 0) {
      touch(applyMilkDrop(front, back, PX, gx * DETAIL, gy * DETAIL, seam * DETAIL, SEAM));
      swapBuffers();
    }
    if (r > 0) {
      touch(applyMilkDrop(front, back, PX, gx * DETAIL, gy * DETAIL, r * DETAIL));
      swapBuffers();
    }
    hasPoured = true;
    requestRender();
  };

  const pullThrough = (xA: number, yA: number, xB: number, yB: number, r: number, str: number) => {
    stream = null;
    const box = applyTinePull(front, back, PX, xA * DETAIL, yA * DETAIL, xB * DETAIL, yB * DETAIL, r * DETAIL, str);
    if (!box) return;
    touch(box);
    swapBuffers();
    hasPoured = true;
    requestRender();
  };

  const stopDemo = () => {
    stream = null;
    if (demoTimer !== null) {
      window.clearInterval(demoTimer);
      demoTimer = null;
      rushDemo = null;
    }
  };

  const resetShot = (keepOrder = true) => {
    stopDemo();
    if (hasPoured) pushUndo();
    front = freshShot();
    touch(WHOLE);
    demonstrated = false;
    hasPoured = false;
    setStatus(keepOrder ? ORDER_GUIDES[activeOrder].hint : 'A fresh shot, ready for milk.');
    requestRender();
  };

  /** The moves that make each design, one per tick. */
  const demoSteps = (order: OrderId): Array<() => void> => {
    const c = GRID * 0.5;
    const steps: Array<() => void> = [];
    const cut = (from: number, to: number, wide: readonly [number, number], pull: readonly [number, number], n: number) => {
      const h = (to - from) / n;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const y = from + i * h;
        steps.push(() => pullThrough(c, y, c, y + h + 1, wide[0] + (wide[1] - wide[0]) * u, pull[0] + (pull[1] - pull[0]) * u));
      }
    };

    if (order === 'heart') {
      for (let i = 0; i < 17; i++) steps.push(() => dropMilk(c, c - 8, 14, i % 6 === 5 ? 6 : 0));
      cut(c - 74, c + 84, [9, 7], [0.42, 0.92], 14);
    } else if (order === 'tulip') {
      [18, 14.5, 10, 0].forEach((spread, n) => {
        const y = c + 44 - n * 30;
        steps.push(() => dropMilk(c, y, 0, 11));
        for (let i = 0; i < 6; i++) steps.push(() => dropMilk(c + ((i % 3) - 1) * spread, y, 13.8 - n * 1.7));
      });
      cut(c - 78, c + 96, [5.5, 6.5], [0.4, 0.93], 17);
    } else {
      const layers = 8;
      for (let i = 0; i < layers; i++) {
        const u = i / (layers - 1);
        const y = c + 50 - u * 92;
        const spread = 23 * (1 - u * 0.7);
        const r = 12.6 - u * 4.6;
        const seam = 8 - u * 2.6;
        steps.push(() => { dropMilk(c - spread, y, 0, seam); dropMilk(c + spread, y, 0, seam); });
        for (const side of [-1, 1, 0]) steps.push(() => dropMilk(c + side * spread, side === 0 ? y - 1 : y, r));
      }
      for (let i = 0; i < 4; i++) steps.push(() => dropMilk(c, c - 58, 8, i === 0 ? 7 : 0));
      cut(c - 96, c + 104, [4.4, 5.6], [0.62, 0.95], 20);
    }
    return steps;
  };

  const runDemoPour = (order: OrderId) => {
    stopDemo();
    pushUndo();
    front = freshShot();
    hasPoured = true;
    touch(WHOLE);
    demonstrated = false;
    const steps = demoSteps(order);
    const done = order === 'heart'
      ? 'That is a heart. Now you: press and hold on the cup.'
      : order === 'tulip'
        ? 'That is a tulip, four pours stacked. Press the cup to try it.'
        : 'That is a rosetta. Press the cup to pour your own.';
    const finish = () => {
      stopDemo();
      demonstrated = true;
      syncCue();
      setStatus(done);
    };

    if (reducedMotion) {
      steps.forEach((step) => step());
      finish();
      return;
    }

    setStatus(`Pouring a ${order === 'free' ? 'rosetta' : order}…`);
    let at = 0;
    rushDemo = () => {
      while (at < steps.length) steps[at++]();
      finish();
    };
    demoTimer = window.setInterval(() => {
      const step = steps[at++];
      if (destroyed) stopDemo();
      else if (step) step();
      else finish();
    }, 45);
  };

  const toGrid = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const u = (clientX - rect.left) / Math.max(1, rect.width);
    const v = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.max(12, Math.min(GRID - 12, u * GRID)),
      y: Math.max(12, Math.min(GRID - 12, v * GRID)),
    };
  };

  /** The finger that holds the jug. A second one does not get to pour. */
  let jug: number | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (isDown && e.pointerId !== jug) return;
    jug = e.pointerId;
    stopDemo();
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    pushUndo();
    // Pour mode starts a cup of your own; the needle draws on the one that is there.
    if (demonstrated && activeTool === 'pour') {
      front = freshShot();
      touch(WHOLE);
      hasPoured = false;
      setStatus(ORDER_GUIDES[activeOrder].hint);
    }
    demonstrated = false;
    const pt = toGrid(e.clientX, e.clientY);
    isDown = true;
    lastPt = pt;
    holdPt = pt;
    pointerHover = pt;
    lastFrameTs = 0;
    pourAccumMs = 0;
    restedAt = performance.now();
    poured = false;
    sweep = 0;
    sinceDrop = 0;
    syncCue();
    syncLoop();
  };

  /** Lay milk along a wiggle. Each change of direction starts a new leaf. */
  const layLeaf = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const dx = to.x - from.x;
    const length = Math.hypot(dx, to.y - from.y);
    const direction = Math.sign(dx);
    if (direction !== 0 && Math.abs(dx) > 1 && direction !== sweep) {
      sweep = direction;
      dropMilk(from.x, from.y, 0, 5.4);
      sinceDrop = LEAF_GAP;
    }
    for (let along = LEAF_GAP - sinceDrop; along <= length; along += LEAF_GAP) {
      const u = Math.max(0, along) / Math.max(0.001, length);
      dropMilk(from.x + dx * u, from.y + (to.y - from.y) * u, 6.6);
      sinceDrop = -Math.max(0, along);
    }
    sinceDrop += length;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (isDown && e.pointerId !== jug) return;
    const pt = toGrid(e.clientX, e.clientY);
    pointerHover = pt;
    if (!isDown || !lastPt) {
      requestRender();
      return;
    }
    e.preventDefault();
    const dx = pt.x - lastPt.x;
    const dy = pt.y - lastPt.y;
    const dist = Math.hypot(dx, dy);
    if (dist < (activeTool === 'pour' ? 2.4 : 1.2)) return;

    if (activeTool === 'etch') {
      pullThrough(lastPt.x, lastPt.y, pt.x, pt.y, 5, 0.92);
    } else if (dy > Math.abs(dx) * 1.5) {
      // Down the cup is a cut through what is already there.
      pullThrough(lastPt.x, lastPt.y, pt.x, pt.y, 7.5, 0.8);
    } else {
      layLeaf(lastPt, pt);
    }
    poured = true;
    restedAt = performance.now();
    lastPt = pt;
    holdPt = pt;
  };

  const onPointerUp = (e?: PointerEvent) => {
    if (e && isDown && e.pointerId !== jug) return;
    const wasDown = isDown;
    // A quick tap leaves one dot of foam.
    if (isDown && !poured && lastPt && activeTool === 'pour') dropMilk(lastPt.x, lastPt.y, 11.5);
    isDown = false;
    stream = null;
    lastPt = null;
    holdPt = null;
    lastFrameTs = 0;
    pourAccumMs = 0;
    syncCue();
    syncLoop();
    if (reducedMotion && wasDown) requestRender();
  };

  const onPointerLeave = (e: PointerEvent) => {
    if (isDown && e.pointerId !== jug) return;
    pointerHover = null;
    onPointerUp(e);
    requestRender();
  };

  const drawGuideOverlay = (w: number, h: number) => {
    if (photographing) return;
    if (hasPoured || activeOrder === 'free') return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.46)';
    ctx.fillStyle = 'rgba(255, 245, 224, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    const cx = w * 0.5;
    const cy = h * 0.5;
    if (activeOrder === 'heart') {
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.02, w * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.22);
      ctx.lineTo(cx, cy + h * 0.25);
      ctx.stroke();
    } else if (activeOrder === 'tulip') {
      for (const dy of [0.10, -0.02, -0.12]) {
        ctx.beginPath();
        ctx.arc(cx, cy + h * dy, w * 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx, cy - h * 0.22);
      ctx.lineTo(cx, cy + h * 0.25);
      ctx.stroke();
    } else if (activeOrder === 'rosetta') {
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const x = cx + Math.sin(u * Math.PI * 5) * w * 0.12 * (1 - u * 0.4);
        const y = cy + h * 0.18 - u * h * 0.34;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  /**
   * Milk foam stands a little proud of the crema. Light it from the upper left
   * by comparing each pixel with its neighbours. Only redone when the pour
   * changes.
   */
  const shadeSurface = (box: Box) => {
    const out = imgData.data;
    const step = (PX * 2 + 2) * 4;
    // Light reaches two pixels past a change.
    const x0 = Math.max(0, box.x0 - 2);
    const y0 = Math.max(0, box.y0 - 2);
    const x1 = Math.min(PX - 1, box.x1 + 2);
    const y1 = Math.min(PX - 1, box.y1 + 2);
    for (let y = y0; y <= y1; y++) {
      const row = y * PX * 4;
      out.set(front.subarray(row + x0 * 4, row + (x1 + 1) * 4), row + x0 * 4);
      if (y < 2 || y >= PX - 2) continue;
      for (let x = Math.max(2, x0); x <= Math.min(PX - 3, x1); x++) {
        const i = row + x * 4;
        const a = i + step;
        const b = i - step;
        const lift = (front[a] + front[a + 1] + front[a + 2] - front[b] - front[b + 1] - front[b + 2]) * -0.085;
        if (lift === 0) continue;
        out[i] += lift;
        out[i + 1] += lift;
        out[i + 2] += lift * 0.85;
      }
    }
    offCtx.putImageData(imgData, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  };

  /** Milk falling from the jug, which is held just off the upper right. */
  const drawStream = (w: number, h: number, ts: number) => {
    if (!stream) return;
    const t = reducedMotion ? 0 : ts * 0.001;
    const x = (stream.x / GRID) * w;
    const y = (stream.y / GRID) * h;
    const sx = w * 0.93 + (x - w * 0.5) * 0.25;
    const sy = h * 0.04 + (y - h * 0.5) * 0.25;
    const wobble = Math.sin(t * 17) * w * 0.004;
    const thick = w * 0.028 + Math.sin(t * 23) * w * 0.002;
    const angle = Math.atan2(y - sy, x - sx);
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const mx = (sx + x) / 2 + wobble;
    const my = Math.min(sy, y) - h * 0.04;
    const ribbon = (wide: number) => {
      ctx.beginPath();
      ctx.moveTo(sx + nx * wide * 1.9, sy + ny * wide * 1.9);
      ctx.quadraticCurveTo(mx + nx * wide * 1.1, my + ny * wide * 1.1, x + nx * wide * 0.6, y + ny * wide * 0.6);
      ctx.lineTo(x - nx * wide * 0.6, y - ny * wide * 0.6);
      ctx.quadraticCurveTo(mx - nx * wide * 1.1, my - ny * wide * 1.1, sx - nx * wide * 1.9, sy - ny * wide * 1.9);
      ctx.closePath();
    };
    // Its shadow on the coffee, then the milk, then the wet highlight.
    ctx.save();
    ctx.translate(-w * 0.012, h * 0.03);
    ctx.fillStyle = 'rgba(40, 16, 4, 0.22)';
    ribbon(thick);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#F6EDDC';
    ribbon(thick);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ribbon(thick * 0.34);
    ctx.fill();
    // Rings spreading from where it lands.
    ctx.lineWidth = Math.max(1, w * 0.005);
    for (let i = 0; i < 3; i++) {
      const u = reducedMotion ? (i + 1) / 4 : (t * 1.7 + i / 3) % 1;
      ctx.strokeStyle = `rgba(255, 250, 236, ${0.55 * (1 - u)})`;
      ctx.beginPath();
      ctx.arc(x, y, w * (0.03 + u * 0.11), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 252, 244, 0.92)';
    ctx.beginPath();
    ctx.arc(x, y, thick * 0.85, 0, Math.PI * 2);
    ctx.fill();
  };

  /** A window reflected on the surface, and the shade under the lip: painted once per size. */
  const gloss = document.createElement('canvas');
  const glossAt = (size: number) => {
    const g = gloss.getContext('2d')!;
    if (gloss.width === size) return gloss;
    gloss.width = gloss.height = size;
    const sheen = g.createRadialGradient(size * 0.3, size * 0.24, size * 0.02, size * 0.3, size * 0.24, size * 0.4);
    sheen.addColorStop(0, 'rgba(255, 250, 238, 0.2)');
    sheen.addColorStop(1, 'rgba(255, 250, 238, 0)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, size, size);
    const lip = g.createRadialGradient(size * 0.52, size * 0.55, size * 0.34, size * 0.5, size * 0.5, size * 0.5);
    lip.addColorStop(0, 'rgba(28, 12, 4, 0)');
    lip.addColorStop(1, 'rgba(28, 12, 4, 0.5)');
    g.fillStyle = lip;
    g.fillRect(0, 0, size, size);
    return gloss;
  };
  /** The canvas's width on screen, kept so a pour doesn't measure it every frame. */
  let shown = 0;
  const sized = 'ResizeObserver' in window
    ? new ResizeObserver(() => { shown = canvas.getBoundingClientRect().width; requestRender(); })
    : null;
  sized?.observe(canvas);

  const paintCanvas = (ts: number) => {
    if (destroyed) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!shown) shown = canvas.getBoundingClientRect().width;
    const w = Math.max(120, Math.round(shown * dpr));
    const h = w;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    if (stale) {
      shadeSurface(stale);
      stale = null;
    }

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, w, h);

    ctx.drawImage(glossAt(w), 0, 0);

    drawGuideOverlay(w, h);
    drawStream(w, h, ts);

    // Visual cursor ring (pitcher spout vs fine etching needle)
    if (pointerHover && !stream) {
      const px = (pointerHover.x / GRID) * w;
      const py = (pointerHover.y / GRID) * h;
      ctx.strokeStyle = activeTool === 'pour' ? 'rgba(255, 248, 230, 0.85)' : 'rgba(255, 214, 160, 0.95)';
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.arc(px, py, (activeTool === 'pour' ? 9 : 4.5) * dpr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  };

  const renderFrame = (ts: number) => {
    rafId = 0;
    if (destroyed) return;
    if (!shouldAnimate()) {
      lastFrameTs = 0;
      pourAccumMs = 0;
      paintCanvas(ts);
      return;
    }

    // Continuous velvety bloom while holding pointer steady in Pour mode,
    // fixed-timestep throttled (~60Hz) so 120Hz displays pour at the same rate.
    if (isDown && activeTool === 'pour' && holdPt && ts - restedAt > 90) {
      if (lastFrameTs > 0) {
        const dt = Math.min(50, Math.max(0, ts - lastFrameTs));
        pourAccumMs += dt;
        let steps = 0;
        while (pourAccumMs >= STEP_MS && steps < 3) {
          pourAccumMs -= STEP_MS;
          steps++;
        }
        if (steps > 0) {
          // Drops on one spot add up by area, so one wider drop does for several.
          const drop = 7.6 * DETAIL;
          touch(applyMilkDrop(front, back, PX, holdPt.x * DETAIL, holdPt.y * DETAIL, drop * Math.sqrt(steps), MILK, drop * 7));
          swapBuffers();
          hasPoured = true;
          poured = true;
          stream = { x: holdPt.x, y: holdPt.y };
        }
      }
      lastFrameTs = ts;
    } else {
      lastFrameTs = 0;
      pourAccumMs = 0;
    }

    paintCanvas(ts);
    rafId = requestAnimationFrame(renderFrame);
  };

  function syncLoop(): void {
    if (inView && !document.hidden) {
      if (!rafId) rafId = requestAnimationFrame(renderFrame);
    } else {
      stopLoop();
    }
  }

  requestRender = () => {
    if (!destroyed && inView && !document.hidden && !rafId) rafId = requestAnimationFrame(renderFrame);
  };

  const scoreAndServe = () => {
    rushDemo?.();
    let milkPixels = 0;
    let totalCircle = 0;
    let symDiff = 0;
    const half = PX * 0.5;
    for (let y = 0; y < PX; y += 3) {
      for (let x = 0; x < PX; x += 3) {
        if (Math.hypot(x - half, y - half) > half * 0.92) continue;
        totalCircle++;
        const idx = (y * PX + x) * 4;
        const lum = front[idx] * 0.3 + front[idx + 1] * 0.59 + front[idx + 2] * 0.11;
        if (lum > 180) milkPixels++;
        const mx = Math.min(PX - 1, Math.max(0, PX - 1 - x));
        const mIdx = (y * PX + mx) * 4;
        symDiff += Math.abs(front[idx] - front[mIdx]);
      }
    }
    const coverage = milkPixels / Math.max(1, totalCircle);
    const avgSym = 1 - Math.min(1, symDiff / Math.max(1, totalCircle * 90));
    const stars = coverage < 0.05 ? 1 : coverage > 0.14 && coverage < 0.68 && avgSym > 0.72 ? 3 : 2;
    const quips = [
      'Straight espresso. Bold choice.',
      'A cozy morning pour.',
      'Café ready. Scout and Theo approve.',
    ];
    const quip = quips[stars - 1];
    setStatus(`${stars} of 3 stars. ${quip}`);
    present(stars, quip);
  };

  const served = root.querySelector<HTMLElement>('[data-latte-served]');
  const stage = root.querySelector<HTMLElement>('[data-latte-stage]');

  const clearServed = () => {
    if (served) served.hidden = true;
    stage?.classList.remove('is-served');
  };

  /** Set the finished cup down beside you as a photo. */
  const present = (stars: number, quip: string) => {
    if (!served) return;
    stopDemo();
    pointerHover = null;
    photographing = true;
    paintCanvas(performance.now());
    photographing = false;
    canvas.toBlob((blob) => {
      if (!blob || destroyed) return;
      if (photo) URL.revokeObjectURL(photo);
      photo = URL.createObjectURL(blob);
      showPhoto(photo, stars, quip);
    }, 'image/png');
  };

  let photo = '';
  const showPhoto = (url: string, stars: number, quip: string) => {
    if (!served) return;
    served.querySelector<HTMLImageElement>('[data-latte-served-img]')!.src = url;
    const save = served.querySelector<HTMLAnchorElement>('[data-latte-served-save]')!;
    save.href = url;
    save.download = `tomfoolery-latte-${activeOrder}.png`;
    served.querySelector('[data-latte-served-stars]')!.replaceChildren(...[0, 1, 2].map((i) => {
      const star = document.createElement('b');
      star.textContent = i < stars ? '★' : '☆';
      return star;
    }));
    served.querySelector('[data-latte-served-note]')!.textContent = quip;
    clearServed();
    void served.offsetWidth;
    served.hidden = false;
    stage?.classList.add('is-served');
    served.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
    served.querySelector<HTMLElement>('[data-latte-served-close]')?.focus({ preventScroll: true });
    playChime();
  };

  const onServedClose = () => {
    clearServed();
    resetShot(true);
    syncCue();
    serveBtn?.focus({ preventScroll: true });
  };
  const closeBtn = root.querySelector<HTMLButtonElement>('[data-latte-served-close]');

  const toolHandlers: Array<() => void> = [];
  for (const btn of toolButtons) {
    const h = () => {
      activeTool = btn.dataset.latteToolBtn === 'etch' ? 'etch' : 'pour';
      toolButtons.forEach((b) => {
        const active = b.dataset.latteToolBtn === activeTool;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      syncCue();
      setStatus(
        activeTool === 'pour'
          ? 'Hold to pour the milk. Drag fast to cut through it.'
          : 'Drag through the foam to draw stems and details.'
      );
    };
    btn.addEventListener('click', h);
    toolHandlers.push(() => btn.removeEventListener('click', h));
  }

  const orderHandlers: Array<() => void> = [];
  for (const btn of orderButtons) {
    const h = () => {
      const next = (btn.dataset.latteOrder || 'heart') as OrderId;
      activeOrder = next;
      orderButtons.forEach((b) => {
        const active = b.dataset.latteOrder === activeOrder;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      setStatus(ORDER_GUIDES[activeOrder].hint);
      requestRender();
    };
    btn.addEventListener('click', h);
    orderHandlers.push(() => btn.removeEventListener('click', h));
  }

  const onDemo = () => { clearServed(); runDemoPour(activeOrder); syncCue(); };
  const onReset = () => { clearServed(); resetShot(true); syncCue(); };
  const onUndo = () => {
    stopDemo();
    const prev = undoStack.pop();
    if (prev) {
      front = prev.buffer;
      touch(WHOLE);
      demonstrated = false;
      hasPoured = prev.hasPoured;
      syncUndoBtn();
      syncCue();
      setStatus('Undid last pour.');
      requestRender();
    }
  };

  const onVisibilityChange = () => {
    syncLoop();
    if (!document.hidden && inView && reducedMotion) {
      paintCanvas(performance.now());
    }
  };

  const onMotionChange = () => {
    reducedMotion = reducedMotionQuery.matches;
    syncLoop();
    if (reducedMotion && inView && !document.hidden) {
      paintCanvas(performance.now());
    }
  };

  const onResize = () => {
    if (reducedMotion && inView && !document.hidden) {
      paintCanvas(performance.now());
    }
  };

  let io: IntersectionObserver | null = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        syncLoop();
        // The first time the cup is properly on screen, it shows what it does.
        if (!introduced && !reducedMotion && entries.some((entry) => entry.intersectionRatio > 0.6)) {
          introduced = true;
          window.setTimeout(() => {
            if (!destroyed && !hasPoured && !isDown && served?.hidden !== false) { runDemoPour(activeOrder); syncCue(); }
          }, 700);
        }
        if (inView && !document.hidden && reducedMotion) {
          paintCanvas(performance.now());
        }
      },
      { threshold: [0.01, 0.65] }
    );
    io.observe(root);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  demoBtn?.addEventListener('click', onDemo);
  resetBtn?.addEventListener('click', onReset);
  undoBtn?.addEventListener('click', onUndo);
  serveBtn?.addEventListener('click', scoreAndServe);
  closeBtn?.addEventListener('click', onServedClose);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize, { passive: true });
  reducedMotionQuery.addEventListener?.('change', onMotionChange);

  paintCanvas(performance.now());
  syncLoop();

  return () => {
    destroyed = true;
    sized?.disconnect();
    if (photo) URL.revokeObjectURL(photo);
    stopDemo();
    stopLoop();
    io?.disconnect();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    demoBtn?.removeEventListener('click', onDemo);
    resetBtn?.removeEventListener('click', onReset);
    undoBtn?.removeEventListener('click', onUndo);
    serveBtn?.removeEventListener('click', scoreAndServe);
    closeBtn?.removeEventListener('click', onServedClose);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);
    reducedMotionQuery.removeEventListener?.('change', onMotionChange);
    toolHandlers.forEach((fn) => fn());
    orderHandlers.forEach((fn) => fn());
  };
}
