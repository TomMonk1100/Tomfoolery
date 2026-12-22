/**
 * High-resolution incompressible radial-bloom + pull-through fluid marbling
 * engine for LattePourToy.astro.
 *
 * Uses exact area-preserving radial displacement (the classic digital marbling
 * algorithm) so holding in place blooms crisp ivory microfoam rings that push
 * golden tiger-striped crema outward with ZERO gray-soup smearing, and pulling
 * through carves razor-sharp heart clefts, tulip stacks, and rosetta leaves.
 */

type ToolMode = 'pour' | 'etch';
type OrderId = 'heart' | 'tulip' | 'rosetta' | 'free';

// The pour is worked out on a 260-unit cup and held in a finer buffer, so the
// big cup on the coffee page stays sharp.
const GRID = 260;
const DETAIL = 1.5;
const PX = Math.round(GRID * DETAIL);
/** How far apart the drops fall while the jug moves. */
const LEAF_GAP = 9;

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

      // Rich tiger-striped espresso crema (dark roast rim -> warm hazelnut center)
      const stripe =
        Math.sin(dx * 11 + Math.cos(dy * 9) * 1.4) * 0.5 +
        Math.sin((dx * 7 - dy * 8) + Math.sin(ang * 3) * 0.8) * 0.5;
      const rim = Math.max(0, Math.min(1, (r - 0.58) / 0.42));
      const baseR = 148 + stripe * 14 - rim * 44;
      const baseG = 86 + stripe * 10 - rim * 32;
      const baseB = 42 + stripe * 6 - rim * 20;

      const idx = (y * size + x) * 4;
      buf[idx] = Math.max(0, Math.min(255, Math.round(baseR)));
      buf[idx + 1] = Math.max(0, Math.min(255, Math.round(baseG)));
      buf[idx + 2] = Math.max(0, Math.min(255, Math.round(baseB)));
      buf[idx + 3] = 255;
    }
  }
  return buf;
}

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
  milkColor: Color3 = MILK
): void {
  const r2 = dropR * dropR;
  // The push fades out at the edge of the area we touch, so it leaves no seam.
  const maxCheck = Math.min(size, Math.ceil(dropR * 7));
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
          dst[dstIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
          dst[dstIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
          dst[dstIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
          dst[dstIdx + 3] = 255;
        }
      }
    }
  }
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
): void {
  const vx = xB - xA;
  const vy = yB - yA;
  const segLen = Math.hypot(vx, vy);
  if (segLen < 0.25) return;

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
        dst[dstIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
        dst[dstIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
        dst[dstIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
        dst[dstIdx + 3] = 255;
      }
    }
  }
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

  let front: Uint8ClampedArray = createCremaBuffer(PX);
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
  let rafId = 0;
  let lastFrameTs = 0;
  let pourAccumMs = 0;
  let inView = true;
  let destroyed = false;
  let introduced = false;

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

  const shouldAnimate = () =>
    !destroyed && inView && !document.hidden && (!reducedMotion || (isDown && activeTool === 'pour'));

  let requestRender = () => {};

  /** A drop of milk, with an optional ring of crema laid down first. */
  const dropMilk = (gx: number, gy: number, r: number, seam = 0) => {
    if (seam > 0) {
      applyMilkDrop(front, back, PX, gx * DETAIL, gy * DETAIL, seam * DETAIL, SEAM);
      swapBuffers();
    }
    if (r > 0) {
      applyMilkDrop(front, back, PX, gx * DETAIL, gy * DETAIL, r * DETAIL);
      swapBuffers();
    }
    hasPoured = true;
    requestRender();
  };

  const pullThrough = (xA: number, yA: number, xB: number, yB: number, r: number, str: number) => {
    applyTinePull(front, back, PX, xA * DETAIL, yA * DETAIL, xB * DETAIL, yB * DETAIL, r * DETAIL, str);
    swapBuffers();
    hasPoured = true;
    requestRender();
  };

  const stopDemo = () => {
    if (demoTimer !== null) {
      window.clearInterval(demoTimer);
      demoTimer = null;
    }
  };

  const resetShot = (keepOrder = true) => {
    stopDemo();
    if (hasPoured) pushUndo();
    front = createCremaBuffer(PX);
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
    front = createCremaBuffer(PX);
    hasPoured = true;
    const steps = demoSteps(order);
    const done = order === 'heart'
      ? 'That is a heart. Press Fresh shot and pour your own.'
      : order === 'tulip'
        ? 'That is a tulip, four pours stacked. Press Fresh shot and try it.'
        : 'That is a rosetta. Drag to etch details, or press Fresh shot.';
    const finish = () => {
      stopDemo();
      setStatus(done);
    };

    if (reducedMotion) {
      steps.forEach((step) => step());
      finish();
      return;
    }

    setStatus(`Pouring a ${order === 'free' ? 'rosetta' : order}…`);
    let at = 0;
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

  const onPointerDown = (e: PointerEvent) => {
    stopDemo();
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    pushUndo();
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
    const pt = toGrid(e.clientX, e.clientY);
    pointerHover = pt;
    if (!isDown || !lastPt) {
      if (reducedMotion) requestRender();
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

  const onPointerUp = () => {
    // A quick tap leaves one dot of foam.
    if (isDown && !poured && lastPt && activeTool === 'pour') dropMilk(lastPt.x, lastPt.y, 11.5);
    isDown = false;
    lastPt = null;
    holdPt = null;
    lastFrameTs = 0;
    pourAccumMs = 0;
    syncLoop();
    if (reducedMotion) requestRender();
  };

  const onPointerLeave = () => {
    pointerHover = null;
    onPointerUp();
  };

  const drawGuideOverlay = (w: number, h: number) => {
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

  const paintCanvas = (ts: number) => {
    if (destroyed) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(120, Math.round(rect.width * dpr));
    const h = Math.max(120, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    imgData.data.set(front);
    offCtx.putImageData(imgData, 0, 0);

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, w * 0.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, w, h);

    // Subtle raking sunlight sheen & cup rim vignette
    const sheen = ctx.createRadialGradient(w * 0.32, h * 0.28, w * 0.05, w * 0.5, h * 0.5, w * 0.52);
    sheen.addColorStop(0, 'rgba(255, 250, 238, 0.14)');
    sheen.addColorStop(0.65, 'rgba(255, 250, 238, 0)');
    sheen.addColorStop(1, 'rgba(28, 16, 8, 0.26)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    drawGuideOverlay(w, h);

    // Subtle rising steam wisp (omitted under prefers-reduced-motion)
    if (!reducedMotion) {
      const t = ts * 0.001;
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.14)';
      ctx.lineWidth = Math.max(2, w * 0.012);
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const sx = w * (0.38 + i * 0.24) + Math.sin(t * 1.1 + i * 2) * w * 0.03;
        ctx.beginPath();
        ctx.moveTo(sx, h * 0.62);
        ctx.quadraticCurveTo(sx + Math.cos(t + i) * w * 0.05, h * 0.44, sx - Math.sin(t + i) * w * 0.04, h * 0.24);
        ctx.stroke();
      }
    }

    // Visual cursor ring (pitcher spout vs fine etching needle)
    if (pointerHover) {
      const px = (pointerHover.x / GRID) * w;
      const py = (pointerHover.y / GRID) * h;
      ctx.strokeStyle = activeTool === 'pour' ? 'rgba(255, 248, 230, 0.85)' : 'rgba(226, 152, 82, 0.9)';
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.arc(px, py, (activeTool === 'pour' ? 9 : 4.5) * dpr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  };

  const renderFrame = (ts: number) => {
    rafId = 0;
    if (!shouldAnimate()) {
      lastFrameTs = 0;
      pourAccumMs = 0;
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
          applyMilkDrop(front, back, PX, holdPt.x * DETAIL, holdPt.y * DETAIL, 7.6 * DETAIL);
          swapBuffers();
          hasPoured = true;
          poured = true;
          pourAccumMs -= STEP_MS;
          steps++;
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
    if (shouldAnimate()) {
      if (!rafId) rafId = requestAnimationFrame(renderFrame);
    } else {
      stopLoop();
    }
  }

  requestRender = () => {
    if (destroyed) return;
    if (shouldAnimate()) {
      if (!rafId) rafId = requestAnimationFrame(renderFrame);
    } else if (inView && !document.hidden) {
      paintCanvas(performance.now());
    }
  };

  const scoreAndServe = () => {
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
    const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    const quips = [
      'Straight espresso. Bold choice.',
      'A cozy morning pour.',
      'Café ready. Scout and Theo approve.',
    ];
    setStatus(`${starStr} ${quips[stars - 1]} Saved to your downloads.`);

    try {
      const link = document.createElement('a');
      link.download = `tomfoolery-latte-${activeOrder}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      // Ignore download errors in restricted contexts
    }
  };

  const toolHandlers: Array<() => void> = [];
  for (const btn of toolButtons) {
    const h = () => {
      activeTool = btn.dataset.latteToolBtn === 'etch' ? 'etch' : 'pour';
      toolButtons.forEach((b) => {
        const active = b.dataset.latteToolBtn === activeTool;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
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

  const onDemo = () => runDemoPour(activeOrder);
  const onReset = () => resetShot(true);
  const onUndo = () => {
    stopDemo();
    const prev = undoStack.pop();
    if (prev) {
      front = prev.buffer;
      hasPoured = prev.hasPoured;
      syncUndoBtn();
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
            if (!destroyed && !hasPoured && !isDown) runDemoPour(activeOrder);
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
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onResize, { passive: true });
  reducedMotionQuery.addEventListener?.('change', onMotionChange);

  paintCanvas(performance.now());
  syncLoop();

  return () => {
    destroyed = true;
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
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onResize);
    reducedMotionQuery.removeEventListener?.('change', onMotionChange);
    toolHandlers.forEach((fn) => fn());
    orderHandlers.forEach((fn) => fn());
  };
}
