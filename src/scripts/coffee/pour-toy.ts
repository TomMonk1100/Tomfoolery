/**
 * The page side of the latte toy (LattePourToy.astro): the hand on the cup, the
 * tools, the guides drawn over it, undo, "Show me" and serving. The milk is
 * milk.ts, the guides' rules are guides.ts and the toothpick is toothpick.ts.
 */

import { liftSetting, streamMotion } from './pour-motion';
import { playChime } from '../foley';
import { openCup, packCup, pileOn, type PackedCup } from './history';
import { CUP_PX, createCup } from './milk';
import type { Counter } from './counter';
import { jugArt } from './jug';
import { setupStudio } from './studio';
import { portrait } from './portrait';
import { drawPhoto, type Glaze } from './photo';
import { drawTable, drawFinish } from './ceramics';
import { playback, record, type Trace } from './replay';
import { score, type Verdict } from './scoring';
import {
  practiceSteps, correction, DEMOS, NAMES, STEPS, ZIGZAG_SECONDS, currentStep, finished, lift, move, press, progress, startGuide,
  statusFor, zigzag, type Guide, type Order, type Point, type Tool,
} from './guides';
import { createToothpick } from './toothpick';
import { createLatteGL, type LatteGL, type SceneMode } from './gl-latte';
import { createSteam, type SteamController } from './steam';
import { createPourAudio, type PourAudio } from './audio';

const TICK = 1 / 60;
/** A slow frame pours this much at most, so it never runs away. */
const MAX_DT = 1 / 30;
/** How long milk is held back while a press might turn out to be a cut. */
const HOLD_MS = 160;
/** A hand that has moved this far has made up its mind. */
const MOVED = 0.02;
const CREAM = '#FFF6E2';
const EDGE = '#3B1D0A';

/** How long the jug takes to come down to pour, and to lift away after. */
const DOWN_MS = 380;
const LIFT_MS = 620;

/** The jug just now: where the milk lands and how high it is held. */
interface Jug {
  at: Point;
  kind: Tool;
  /** 0 low over the cup, 1 lifted. */
  high: number;
  /** 0 while pouring, up to 1 as it lifts away. */
  away: number;
  /** On its way to the next spot, not yet pouring or cutting. */
  aiming: boolean;
}

/** A stroke of the person's own hand, from press to lift. */
interface Stroke {
  id: number;
  /** 'wait' while it could still be a pour or a cut. */
  kind: Tool | 'wait';
  start: Point;
  /** The last spot the milk or tool was moved to. */
  last: Point;
  latest: Point;
  queue: Point[];
  pressedAt: number;
  poured: number;
  /** The toothpick: the cup before it, kept only if it changes something. */
  before?: Entry;
  /** Where the hand is on the screen, for the close-up over a finger. */
  client: readonly [number, number];
  touch: boolean;
}

interface Demo {
  handoff?: number;
  move: number;
  tick: number;
  last: Point;
  /** Where the jug was when the pause in hand began. */
  from: Point;
  owed: number;
  /** The first showing, which nobody asked for and any press puts away. */
  unasked: boolean;
}

const DIP_SAY = 'Dip the tip in the dark crema, then draw on the foam. Hold for a bigger blot.';
const DRY_SAY = 'The tip is dry, so it only moves the foam. Dip again to draw.';
/** How much of the cup is milk before a press on the lip counts as a dip. */
const LITTLE_CREMA = 0.7;
/** The close-up over a finger: how wide, and how much bigger. */
const LOUPE = 88;
const ZOOM = 2;

/** 'mine' is anything the person has touched; 'demo' is untouched "Show me". */
type Owner = 'empty' | 'mine' | 'demo';

interface Entry {
  cup: PackedCup;
  guide: Guide;
  owner: Owner;
  milk: boolean;
  trace: Trace | null;
}

export function mountLattePourToy(root: HTMLElement): () => void {
  const one = <T extends Element>(sel: string) => root.querySelector<T>(sel);
  const canvas = one<HTMLCanvasElement>('[data-latte-canvas]');
  const glCanvas = one<HTMLCanvasElement>('[data-latte-gl]');
  const steamCanvas = one<HTMLCanvasElement>('[data-latte-steam]');
  const air = one<HTMLCanvasElement>('[data-latte-air]');
  const ctx = canvas?.getContext('2d');
  const airCtx = air?.getContext('2d');
  const offscreen = document.createElement('canvas');
  offscreen.width = offscreen.height = CUP_PX;
  const offCtx = offscreen.getContext('2d');
  if (!canvas || !air || !ctx || !airCtx || !offCtx) return () => {};

  const statusEl = one<HTMLElement>('[data-latte-status]');
  const cue = one<HTMLElement>('[data-latte-cue]');
  const stage = one<HTMLElement>('[data-latte-stage]');
  const served = one<HTMLDialogElement>('[data-latte-served]');
  const demoBtn = one<HTMLButtonElement>('[data-latte-demo]');
  const serveBtn = one<HTMLButtonElement>('[data-latte-serve]');
  const loupe = one<HTMLCanvasElement>('[data-latte-loupe]');
  const rimEl = one<HTMLElement>('[data-latte-cup]');
  const keepBtn = one<HTMLButtonElement>('[data-latte-served-keep]');
  const undoBtn = one<HTMLButtonElement>('[data-latte-undo]');
  const swirlBtn = one<HTMLButtonElement>('[data-latte-swirl]');
  const guideBtn = one<HTMLButtonElement>('[data-latte-guide]');
  const counterEl = one<HTMLElement>('[data-latte-counter]');
  const pin = one<HTMLElement>('[data-latte-pin]');
  const getRefButtons = () => Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-latte-ref]'));
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-latte-tool-btn]'));
  const orderButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-latte-order]'));

  const gl: LatteGL | null = glCanvas ? createLatteGL(glCanvas) : null;
  let wasGL = Boolean(gl?.isAvailable());
  let lastGLValid = false;
  let lastGLSurface: Float32Array | null = null;
  let lastGLVersion = -1;
  let lastGLSize = 0;
  let lastGLJugX = -1;
  let lastGLJugY = -1;
  let lastGLJugHigh = -1;
  let lastGLJugAlpha = -1;
  let lastGLShowInk = true;
  let lastGLScene: SceneMode = 'live';
  let photoGl: ReturnType<typeof createLatteGL> | null = null;
  let photoGlTried = false;
  rimEl?.classList.toggle('has-gl', wasGL);
  const steam: SteamController | null = steamCanvas ? createSteam(steamCanvas) : null;
  const pourAudio: PourAudio = createPourAudio();
  const coffeePlate = document.createElement('canvas');

  const gantryEl = document.querySelector<HTMLElement>('.gantry');
  let canvasRect: DOMRect | null = null;
  let airRect: DOMRect | null = null;
  let gantryBottom = 0;

  const measure = () => {
    canvasRect = canvas.getBoundingClientRect();
    airRect = air.getBoundingClientRect();
    gantryBottom = gantryEl?.getBoundingClientRect().bottom ?? 0;
  };
  const getCanvasRect = () => {
    if (!canvasRect || canvasRect.width === 0) measure();
    return canvasRect!;
  };
  const getAirRect = () => {
    if (!airRect || airRect.width === 0) measure();
    return airRect!;
  };

  const tape = record(createCup());
  const { cup } = tape;
  const china = one<HTMLCanvasElement>('[data-latte-china]')!;
  const finish = one<HTMLCanvasElement>('[data-latte-finish]')!;
  const flow = one<HTMLInputElement>('[data-flow]')!;
  const height = one<HTMLInputElement>('[data-height]')!;
  const album = one<HTMLDialogElement>('[data-album]')!;
  const trace = one<HTMLElement>('[data-trace]')!;
  const opacity = trace.querySelector('input')!;
  const reference = pin?.querySelector('img');
  const redoBtn = one<HTMLButtonElement>('[data-redo]')!;
  const replayBtn = one<HTMLButtonElement>('[data-replay]')!;
  const film = one<HTMLElement>('[data-film]')!;
  const pauseBtn = one<HTMLButtonElement>('[data-pause]')!;
  const progressEl = film.querySelector('input')!;
  let glaze: Glaze = 'ivory';
  drawTable(china, glaze, false);
  drawFinish(finish);
  let replay: ReturnType<typeof playback> | null = null;
  let paused = false;
  const redo: Entry[] = [];
  const pitcher = () => cup.setPitcher(flow.valueAsNumber / 100, height.valueAsNumber / 100);
  const pick = createToothpick(cup);
  /** What to say while the toothpick is in hand. */
  let pickSay = DIP_SAY;
  const blank = packCup(cup.snapshotView());
  const picture = offCtx.createImageData(CUP_PX, CUP_PX);
  const preview = offCtx.createImageData(CUP_PX, CUP_PX);

  const listening = new AbortController();
  const on = (target: EventTarget | null, type: string, fn: (e: never) => void, options: AddEventListenerOptions = {}) =>
    target?.addEventListener(type, fn as EventListener, { ...options, signal: listening.signal });
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Narrow screens set the photo where the cup was, so it covers no buttons. */
  const narrow = window.matchMedia('(max-width: 699px)');

  let order: Order = 'heart';
  let tool: Tool = 'pour';
  let showGuide = true;
  let guide = startGuide(order);
  let owner: Owner = 'empty';
  /** Whether any milk is in the cup, looked up when a stroke ends. */
  let hasMilk = false;
  let stroke: Stroke | null = null;
  let demo: Demo | null = null;
  /** The person's own cup, put aside while a demonstration is in the way. */
  let kept: Entry | null = null;
  const undo: Entry[] = [];
  let hover: Point | null = null;

  let frame = 0;
  let lastTs = 0;
  let lastSteamTs = 0;
  /** The flow is still running on after the hand. */
  let moving = false;
  /** The picture of the cup is out of date. */
  let dirty = true;
  /** Overlay/jug needs a repaint even when the cup is otherwise idle. */
  let needsDraw = true;
  let swirlDir: 1 | -1 = 1;
  /** Running average frame time while pouring, to spot a slow phone. */
  let pace = 16;
  let frames = 0;
  let inView = true;
  let destroyed = false;
  let introduced = false;
  let introTimer = 0;
  let photo = '';
  let loopURL = '';
  let seekTo: number | null = null;
  /** Where the arrow's dot sits, found above the milk when the step arrives. */
  let dotAt: number | null = null;
  /** The jug lifting away from where it last poured. */
  let lifted: { at: Point; since: number; hits: [boolean, boolean, boolean] } | null = null;
  /** The cup on its way along the counter. */
  let counter: Counter | null = null;
  /** Counts servings, so a late one does not turn up after it was called off. */
  let serving = 0;

  /* ---- Words and buttons --------------------------------------------------- */

  const setStatus = (text: string) => {
    if (statusEl && statusEl.textContent !== text) statusEl.textContent = text;
  };

  /** The line for the move being shown: the last pause at or before it. */
  const caption = () => {
    for (let i = demo!.move; i >= 0; i--) {
      const m = DEMOS[order][i];
      if (m?.kind === 'aim') return m.say;
    }
    return '';
  };

  const practice = one<HTMLElement>('[data-practice]')!;
  const chooseStep = one<HTMLSelectElement>('#latte-step')!;
  const status = () => {
    if (replay) setStatus('Slide through your pour. Pick a moment to try a new ending.');
    else if (demo) setStatus(caption());
    else if (tool === 'cocoa' && currentStep(guide)?.kind !== 'cocoa' && !finished(guide)) setStatus('Draw with cocoa on the white foam. Flow sets the line width.');
    else if (tool === 'etch') setStatus('Drag the needle through the edge of the foam to curl it.');
    else if (tool === 'cut') setStatus('Pull from above the foam down through the middle.');
    else if (tool === 'toothpick') setStatus(hasMilk ? pickSay : 'Pour some milk first, then draw on it.');
    else if (owner === 'demo') setStatus(`That is a ${order === 'free' ? 'rosetta' : order}. Your turn: press the cup for a fresh one.`);
    else if (!showGuide || order === 'free') setStatus('Hold still for a pool of milk. Move slowly to leave a ribbon.');
    else if (guide.order !== order) setStatus(`Press Fresh shot to start a ${NAMES[order]}.`);
    else if (finished(guide)) setStatus(statusFor(guide));
    else setStatus(`${guide.step + 1} of ${STEPS[order].length} · ${statusFor(guide)}`);
  };

  /** The sticky note on the cup shows while the cup is waiting for you. */
  const syncCue = () => {
    if (!cue) return;
    const yours = owner === 'demo' && !demo;
    cue.classList.toggle('is-away', Boolean(stroke || demo || replay) || (hasMilk && !yours));
    if (yours) cue.textContent = 'Your turn';
    else if (tool === 'toothpick') cue.textContent = 'Pour some milk first';
    else if (tool !== 'pour') cue.textContent = 'Drag here to draw';
    else if (!showGuide || order === 'free') cue.textContent = 'Hold here to pour';
    else cue.textContent = order === 'heart' ? 'Hold in the ring' : (order === 'tulip' || order === 'bear' || order === 'flower') ? 'Hold on 1' : 'Start on the dot';
  };

  const sync = () => {
    if (demoBtn) demoBtn.textContent = demo ? 'Skip' : 'Show me';
    demoBtn?.classList.toggle('is-on', Boolean(demo));
    if (undoBtn) undoBtn.disabled = !kept && undo.length === 0;
    redoBtn.disabled = !redo.length || !!demo;
    replayBtn.disabled = !!demo || !!replay || !tape.head() || !!stroke;
    replayBtn.textContent = owner === 'demo' ? 'Slow replay' : 'Replay mine';
    film.hidden = !replay;
    practice.hidden = !!replay || order === 'free';
    if (chooseStep.dataset.order !== order) {
      chooseStep.dataset.order = order;
      chooseStep.replaceChildren(...practiceSteps(order).map(({label}, i) =>
        new Option(`${i+1}. ${label}`,String(i))));
      if (chooseStep.options.length > 1) chooseStep.selectedIndex = 1;
    }
    status();
    syncCue();
  };

  /* ---- The cup's history --------------------------------------------------- */

  const entry = (): Entry => ({ cup: packCup(cup.snapshotView()), guide, owner, milk: hasMilk, trace: tape.head() });
  const emptyEntry = (): Entry => ({ cup: blank, guide: startGuide(order), owner: 'empty', milk: false, trace: null });
  const remember = (e: Entry) => {
    redo.length = 0;
    pileOn(undo, e);
  };
  const dryTip = () => {
    pick.wipe();
    pickSay = DIP_SAY;
  };

  const clearCup = () => {
    demo = null;
    cup.reset();
    dryTip();
    guide = startGuide(order);
    owner = 'empty';
    hasMilk = false;
    moving = false;
    dirty = true;
    dotAt = null;
    lifted = null;
  };

  const clearServed = () => {
    serving++;
    studio?.activate(false);
    refreshStudio = undefined;
    if (loopURL) URL.revokeObjectURL(loopURL);
    loopURL = '';
    counter?.stop();
    counter = null;
    if (served?.open) served.close();
    stage?.classList.remove('is-served');
    pourAudio.stop();
  };

  /* ---- The hand ------------------------------------------------------------ */

  const toCup = (e: { clientX: number; clientY: number }, rect = getCanvasRect(), wall = 0.48): Point => {
    const clamp = (v: number) => Math.max(0.5 - wall - 0.001, Math.min(0.5 + wall + 0.001, v));
    let x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    let y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    // A stroke that leaves the cup carries on along its wall.
    const r = Math.hypot(x, y);
    if (r > wall) [x, y] = [(x * wall) / r, (y * wall) / r];
    return [clamp(x + 0.5), clamp(y + 0.5)];
  };

  const milkBelow = ([x, y]: Point) => {
    for (let d = 0.02; d <= 0.45 && y + d < 1; d += 0.02) if (cup.foamAt(x, y + d) > 0.5) return true;
    return false;
  };

  const startPour = (s: Stroke) => {
    s.kind = 'pour';
    pitcher();
    cup.press(...s.start);
    guide = press(guide, s.start[0]);
    owner = 'mine';
    dirty = true;
  };

  /** The toothpick's tip goes down: it dips, dots, or starts a line. */
  const startPick = (s: Stroke, lip: boolean) => {
    s.kind = 'toothpick';
    s.before = entry();
    pick.press(s.start, lip);
    if (pick.load() === 1) pickSay = DIP_SAY;
    if (pick.ranDry()) pickSay = DRY_SAY;
    dirty = true;
  };

  /** The first mark of a stroke puts the cup before it on the pile. */
  const keepMark = (s: Stroke) => {
    if (!s.before || !pick.marked()) return;
    // Drawing on a demonstration adopts it, as the needle does.
    if (kept || owner === 'demo') {
      remember(kept ?? emptyEntry());
      kept = null;
      guide = startGuide(order);
    } else remember(s.before);
    s.before = undefined;
    owner = 'mine';
    sync();
  };

  const startDrag = (s: Stroke, kind: 'cut' | 'etch' | 'cocoa') => {
    s.kind = kind;
    guide = press(guide, s.start[0]);
    owner = 'mine';
  };

  /** Make up its mind about a press that was holding the milk back. */
  const decide = (s: Stroke, released = false) => {
    const dx = s.latest[0] - s.start[0];
    const dy = s.latest[1] - s.start[1];
    if (Math.hypot(dx, dy) >= MOVED) {
      if (dy > Math.abs(dx) * 1.2) startDrag(s, 'cut');
      else startPour(s);
    } else if (released || performance.now() - s.pressedAt >= HOLD_MS) {
      startPour(s);
      s.queue = [];
    }
  };

  /** The guide only listens while it is the one for this cup. */
  const follow = (kind: Tool, [x, y]: Point, dt: number) => {
    if (kind === 'toothpick' || (kind === 'pour' && height.valueAsNumber >= 65)) return;
    if (guide.order !== order) return;
    // A cut in an empty cup is not the arrow yet.
    if (kind !== 'pour' && !hasMilk) return;
    guide = move(guide, kind, x, y, dt);
  };

  /** Carry the stroke through everywhere the hand has been since last time. */
  const carry = (s: Stroke, dt: number) => {
    if (s.kind === 'wait') decide(s);
    if (s.kind === 'wait') return;
    const points = s.queue;
    s.queue = [];
    if (s.kind === 'pour') {
      if (!points.length) points.push(s.latest);
      const each = dt / points.length;
      for (const p of points) {
        cup.pourTo(p[0], p[1], each);
        follow('pour', p, each);
        s.last = p;
      }
      s.poured += dt;
      dirty = true;
      return;
    }
    if (s.kind === 'cocoa') {
      const step = currentStep(guide);
      const r = showGuide && step?.kind === 'cocoa' ? step.radius : 0.0025 + flow.valueAsNumber * 0.00012;
      if (s.poured === 0) points.unshift(s.start);
      for (const p of points) {
        cup.inkTo(...s.last, ...p, r, r, 0.95);
        follow('cocoa', p, dt);
        s.last = p;
        dirty = true;
      }
      s.poured += dt;
    }
    const flowing = cup.settle(dt);
    if (flowing || moving) dirty = true;
    moving = flowing;
    if (s.kind === 'cocoa') return;
    if (s.kind === 'toothpick') {
      // A still hand keeps reporting, so a dot swells and a line catches up.
      if (!points.length) points.push(s.latest);
      for (const p of points) pick.move(p, dt / points.length);
      s.last = s.latest;
      if (pick.ranDry() && pickSay !== DRY_SAY) {
        pickSay = DRY_SAY;
        status();
      }
      keepMark(s);
      dirty = true;
      return;
    }
    for (const p of points) {
      if (s.kind === 'cut') cup.cutTo(s.last[0], s.last[1], p[0], p[1], 0);
      else cup.etchTo(s.last[0], s.last[1], p[0], p[1]);
      follow(s.kind, p, 0);
      s.last = p;
      dirty = true;
    }
  };

  const capturePointer = (id: number) => {
    if (id < 0) return;
    try { canvas.setPointerCapture?.(id); } catch { /* pointer may already be gone */ }
  };
  const releasePointer = (id: number) => {
    if (id < 0) return;
    try {
      if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    } catch { /* ignore invalid or already-released pointer */ }
  };

  let second: {id: number; y: number; start: number} | null = null;
  let wheelHeight: number | undefined;
  const liftReadout = one<HTMLElement>('[data-live-lift]')!;
  const endStroke = () => {
    const prevSecond = second;
    second = null;
    if (prevSecond) releasePointer(prevSecond.id);
    wheelHeight = undefined;
    liftReadout.hidden = true;
    const s = stroke;
    if (!s) return;
    if (s.kind === 'wait') decide(s, true);
    // A quick tap still leaves a dot of foam.
    const pad = s.kind === 'pour' && s.poured < 0.1 ? 0.12 - s.poured : 0;
    if (pad > 0 || (s.kind !== 'pour' && s.queue.length > 0)) carry(s, pad);
    if (s.kind === 'toothpick') {
      pick.lift();
      if (pick.ranDry()) pickSay = DRY_SAY;
      keepMark(s);
      dirty = true;
      if (loupe) loupe.hidden = true;
    }
    if (loupe) loupe.hidden = true;
    stroke = null;
    pourAudio.stop();
    if (s.kind === 'pour' && !motion.matches) lifted = { at: s.latest, since: performance.now(), hits: [false, false, false] };
    releasePointer(s.id);
    const beforeLift = guide;
    if (guide.order === order) guide = lift(guide);
    if (order === 'bear' && showGuide && !finished(guide) && currentStep(guide)?.kind === 'cocoa' && tool === 'pour') setTool('cocoa');
    hasMilk = cup.coverage() > 0.001;
    moving = true;
    needsDraw = true;
    sync();
    if (showGuide && guide.order === order && guide.step === beforeLift.began &&
        !finished(guide) && order !== 'free' && (s.kind === 'pour' || s.kind === 'cocoa' || s.kind === 'cut')) {
      setStatus(correction(guide, tool, height.valueAsNumber, ...s.latest));
    }
    wake();
  };

  const newStroke = (e: PointerEvent, at: Point): Stroke => ({
    id: e.pointerId, kind: 'wait', start: at, last: at, latest: at, queue: [], pressedAt: performance.now(), poured: 0,
    client: [e.clientX, e.clientY], touch: e.pointerType === 'touch',
  });

  const onDown = (e: PointerEvent, lip = false) => {
    // A second finger does not get the jug.
    if (stroke || replay || e.button !== 0) return;
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
    stopIntro();
    clearServed();
    measure();
    pin?.classList.remove('is-big');
    lifted = null;
    capturePointer(e.pointerId);
    const at = toCup(e, undefined, tool === 'toothpick' ? 0.495 : undefined);
    if (tool === 'toothpick') {
      // A demonstration stops where it is; the cup is taken over only by a mark.
      demo = null;
      hasMilk = cup.coverage() > 0.001;
      if (hasMilk) {
        stroke = newStroke(e, at);
        hover = null;
        lastTs = 0;
        startPick(stroke, lip);
      }
      needsDraw = true;
      sync();
      wake();
      return;
    }
    if (kept || demo || owner === 'demo') {
      const own = kept ?? emptyEntry();
      kept = null;
      // Pouring over a demonstration starts your own cup. The needle draws on what is there.
      if (tool === 'pour') clearCup();
      else demo = null;
      remember(own);
      if (tool !== 'pour') guide = startGuide(order);
    } else remember(entry());

    const s = newStroke(e, at);
    stroke = s;
    hover = null;
    lastTs = 0;
    if (tool !== 'pour') startDrag(s, tool);
    else if (height.valueAsNumber >= 65 || (showGuide && guide.order === order && currentStep(guide)?.kind === 'spot')) startPour(s);
    else if (showGuide && guide.order === order && currentStep(guide)?.kind === 'arrow' && Math.abs(at[0] - 0.5) < 0.12 && at[1] < 0.35) startDrag(s, 'cut');
    else if (!(cup.foamAt(...at) < 0.3 && milkBelow(at))) startPour(s);
    needsDraw = true;
    sync();
    wake();
  };

  const onMove = (e: PointerEvent) => {
    if (!stroke) {
      if (e.pointerType === 'mouse') {
        hover = toCup(e, undefined, tool === 'toothpick' ? 0.495 : undefined);
        needsDraw = true;
        wake();
      }
      return;
    }
    if (e.pointerId !== stroke.id) return;
    e.preventDefault();
    const rect = getCanvasRect();
    const all = e.getCoalescedEvents?.() ?? [];
    for (const each of all.length ? all : [e]) {
      stroke.latest = toCup(each, rect, stroke.kind === 'toothpick' ? 0.495 : undefined);
      stroke.queue.push(stroke.latest);
    }
    stroke.client = [e.clientX, e.clientY];
    // While it waits, only the newest spot matters, and the path is kept for the cut.
    if (stroke.kind === 'wait') decide(stroke);
    needsDraw = true;
    wake();
  };

  const onUp = (e: PointerEvent) => {
    if (second?.id === e.pointerId) {
      releasePointer(second.id);
      second = null;
    }
    if (stroke && e.pointerId === stroke.id) endStroke();
  };

  /* ---- "Show me" ----------------------------------------------------------- */

  const demoMove = () => (demo ? DEMOS[order][demo.move] : undefined);

  const demoPoint = (): Point | null => {
    const m = demoMove();
    return m && demo && (demo.tick > 0 || m.kind === 'aim') ? demo.last : null;
  };

  const ease = (u: number) => u * u * (3 - 2 * u);

  /** One sixtieth of a second of the demonstration. False when it is over. */
  const demoTick = (): boolean => {
    const d = demo!;
    const m = DEMOS[order][d.move];
    if (!m) return false;
    const n = Math.max(1, Math.round(m.secs * 60));
    if (m.kind === 'aim') {
      // The cup carries on settling while the jug moves over.
      if (d.tick === 0) d.from = d.last;
      const u = ease(Math.min(1, (d.tick + 1) / n / 0.65));
      d.last = [d.from[0] + (m.to[0] - d.from[0]) * u, d.from[1] + (m.to[1] - d.from[1]) * u];
      moving = cup.settle(TICK);
    } else {
      const path = m.kind !== 'cut' ? m.path : (u: number): Point => [m.from[0] + (m.to[0] - m.from[0]) * u, m.from[1] + (m.to[1] - m.from[1]) * u];
      if (d.tick === 0) {
        d.last = path(0);
        if (m.kind !== 'pour' || m.press) {
          if (m.kind === 'pour') cup.press(...d.last);
          guide = press(guide, d.last[0]);
        }
      }
      const p = path((d.tick + 1) / n);
      if (m.kind === 'pour') cup.pourTo(p[0], p[1], TICK);
      else if (m.kind === 'cocoa') {
        cup.settle(TICK);
        cup.inkTo(...d.last, ...p, m.radius, m.radius, 0.95);
      }
      else cup.cutTo(d.last[0], d.last[1], p[0], p[1], TICK);
      guide = move(guide, m.kind, p[0], p[1], TICK);
      d.last = p;
    }
    dirty = true;
    if (++d.tick >= n) {
      const after = DEMOS[order][d.move + 1];
      if (m.kind !== 'aim' && !(after?.kind === 'pour' && !after.press)) guide = lift(guide);
      d.move++;
      d.tick = 0;
    }
    return d.move < DEMOS[order].length && d.move !== d.handoff;
  };

  const endDemo = () => {
    const practiceMode = demo?.handoff !== undefined;
    demo = null;
    moving = true;
    hasMilk = cup.coverage() > 0.001;
    if (practiceMode) {
      if (kept) remember(kept);
      kept = null;
      owner = hasMilk ? 'mine' : 'empty';
      const step = currentStep(guide);
      setTool(step?.kind === 'cocoa' ? 'cocoa' : 'pour');
      needsDraw = true;
    }
    sync();
  };

  const finishDemo = () => {
    if (!demo) return;
    while (demoTick());
    endDemo();
  };

  const showDemo = (unasked = false, handoff?: number) => {
    endStroke();
    stopIntro();
    clearServed();
    if (owner === 'mine' && tape.head() && !demo) kept = entry();
    clearCup();
    setTool('pour');
    owner = 'demo';
    cup.setPitcher(0.6, 0.1);
    // The jug starts off to the upper right and comes over to the first spot.
    demo = { handoff, move: 0, tick: 0, last: [0.72, 0.3], from: [0.72, 0.3], owed: 0, unasked };
    lastTs = 0;
    if (handoff === 0) endDemo();
    else if (motion.matches && handoff !== undefined) finishDemo();
    else if (motion.matches) {
      // No moving picture, so the steps are given in words all at once.
      const steps = DEMOS[order].flatMap((m) => (m.kind === 'aim' ? [m.say] : []));
      finishDemo();
      while (cup.settle(0.25));
      sync();
      setStatus(`${steps.join(' ')} Your turn: press the cup for a fresh one.`);
    } else sync();
    wake();
  };

  /* ---- Drawing ------------------------------------------------------------- */

  /** Cream on a thin dark edge, so it reads on milk and on crema. */
  const inked = (w: number, width: number, dash: number[], trace: () => void) => {
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.setLineDash(dash.map((d) => d * w));
    for (const [wide, colour] of [[width + 0.008, EDGE], [width, CREAM]] as const) {
      ctx.lineWidth = wide * w;
      ctx.strokeStyle = colour;
      ctx.beginPath();
      trace();
      ctx.stroke();
    }
  };
  const dot = (w: number, [x, y]: Point, r: number) => {
    ctx.beginPath();
    ctx.arc(x * w, y * w, r * w, 0, Math.PI * 2);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.setLineDash([]);
    ctx.lineWidth = 0.006 * w;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
  };

  const arrowDot = (from: number) => {
    if (dotAt === null || (!stroke && !demo)) {
      let top = 0.1;
      while (top < 0.9 && cup.foamAt(0.5, top) < 0.3) top += 0.01;
      dotAt = Math.max(0.07, Math.min(from, top - 0.06));
    }
    return dotAt;
  };

  const drawGuide = (w: number) => {
    const steps = STEPS[order];
    // The arrows would lie across a face being drawn.
    if (!showGuide || tool === 'toothpick' || guide.order !== order || finished(guide) || (owner === 'demo' && !demo)) return;
    if (currentStep(guide)?.kind !== 'arrow') dotAt = null;
    const busy = stroke || demo ? 0.55 : 1;
    for (let i = steps.length - 1; i >= guide.step; i--) {
      const s = steps[i];
      const current = i === guide.step;
      ctx.save();
      ctx.globalAlpha = busy * (current ? 1 : 0.38);
      if (s.kind === 'ring' || s.kind === 'spot') {
        const [x, y] = [s.at[0] * w, s.at[1] * w];
        const r = s.radius * w;
        inked(w, 0.007, [0.022, 0.02], () => ctx.arc(x, y, r, 0, Math.PI * 2));
        const full = current ? progress(guide) : 0;
        if (full > 0) inked(w, 0.016, [], () => ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + full * Math.PI * 2));
        if (s.kind === 'spot') {
          ctx.font = `800 ${Math.round(w * 0.062)}px "Overpass Variable", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.setLineDash([]);
          ctx.lineWidth = w * 0.014;
          ctx.strokeStyle = EDGE;
          ctx.strokeText(String(i + 1), x, y + w * 0.004);
          ctx.fillStyle = CREAM;
          ctx.fillText(String(i + 1), x, y + w * 0.004);
        }
      } else if (s.kind === 'cocoa') {
        if (current) {
          inked(w, 0.005, [0.012, 0.009], () => {
            for (let k = 0; k <= 32; k++) {
              const [x, y] = s.path(k / 32);
              ctx[k ? 'lineTo' : 'moveTo'](x * w, y * w);
            }
          });
          dot(w, s.path(0), 0.011);
        }
      } else if (s.kind === 'zigzag') {
        inked(w, 0.008, [0.022, 0.02], () => {
          for (let k = 0; k <= 80; k++) {
            const [x, y] = zigzag(k / 80);
            ctx[k ? 'lineTo' : 'moveTo'](x * w, y * w);
          }
        });
        dot(w, zigzag(0), 0.022);
        // A dot to chase, at the pace that makes a good leaf.
        const t = demo ? (demoMove()?.kind === 'pour' && demo.move === 1 ? demo.tick / 60 : null) : stroke?.kind === 'pour' ? stroke.poured : null;
        if (t !== null && !motion.matches) dot(w, zigzag(Math.min(1, t / ZIGZAG_SECONDS)), 0.028);
      } else {
        const from = current ? arrowDot(s.from[1]) : s.from[1];
        const [x, a, b] = [s.to[0] * w, from * w, s.to[1] * w];
        inked(w, 0.008, [0.03, 0.024], () => {
          ctx.moveTo(x, a);
          ctx.lineTo(x, b);
        });
        inked(w, 0.01, [], () => {
          ctx.moveTo(x - w * 0.035, b - w * 0.045);
          ctx.lineTo(x, b);
          ctx.lineTo(x + w * 0.035, b - w * 0.045);
        });
        dot(w, [s.from[0], from], 0.022);
      }
      ctx.restore();
    }
  };

  const drawCup = (size: number, jug: Jug | null, usingGL: boolean) => {
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx.save();
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!usingGL) {
      ctx.drawImage(offscreen, 0, 0, size, size);
    }
    if (!demo && !replay && owner !== 'demo' && !trace.hidden && reference?.complete && reference.naturalWidth) {
      ctx.globalAlpha = opacity.valueAsNumber / 100;
      ctx.drawImage(reference, 0, 0, size, size);
      ctx.globalAlpha = 1;
    }
    if (!usingGL) {
      const art = jugArt(size);
      // The light on the surface leans towards whatever is disturbing it.
      const lean = jug ? 0.09 * (1 - jug.away) : 0;
      const [gx, gy] = [0.31 + ((jug?.at[0] ?? 0.31) - 0.31) * lean, 0.25 + ((jug?.at[1] ?? 0.25) - 0.25) * lean];
      ctx.drawImage(art.glint, gx * size - art.glint.width / 2, gy * size - art.glint.height / 2);
      if (jug && (jug.kind === 'pour' || jug.kind === 'cut')) {
        // The jug's shadow: close and dark when it is low, far and faint when lifted.
        ctx.globalAlpha = Math.max(0, 0.34 - jug.high * 0.2) * (1 - jug.away);
        ctx.drawImage(art.shadow, (jug.at[0] + 0.06 + 0.1 * jug.high) * size - art.lip[0], (jug.at[1] - 0.05 + 0.06 * jug.high) * size - art.lip[1]);
        ctx.globalAlpha = 1;
      }
    }
    if (replay) {
      const point = replay.current()?.at;
      if (point) dot(size, point, 0.016);
    } else drawGuide(size);
    if (hover && !stroke && !demo && !replay && tool !== 'toothpick') {
      ctx.strokeStyle = 'rgba(255, 248, 230, 0.85)';
      ctx.lineWidth = size * 0.004;
      ctx.beginPath();
      ctx.arc(hover[0] * size, hover[1] * size, size * (tool === 'pour' ? 0.028 : 0.012), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const repaint = () => {
    const buffer = replay ? preview : picture;
    (replay?.target ?? cup).paint(buffer.data);
    offCtx.putImageData(buffer, 0, 0);
    dirty = false;
  };

  /** A slim wooden toothpick coming from the lower right, its tip at (x, y). */
  const drawPick = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    const long = 0.36 * s;
    const fat = 0.011 * s;
    const load = pick.load();
    g.save();
    g.translate(x, y);
    g.rotate((48 * Math.PI) / 180);
    const shape = (dy: number) => {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(long * 0.12, dy - fat * 0.45, long * 0.34, dy - fat);
      g.lineTo(long * 0.97, dy - fat);
      g.quadraticCurveTo(long * 1.03, dy, long * 0.97, dy + fat);
      g.lineTo(long * 0.34, dy + fat);
      g.quadraticCurveTo(long * 0.12, dy + fat * 0.45, 0, 0);
    };
    g.fillStyle = 'rgba(40, 18, 4, 0.28)';
    shape(fat * 2.4);
    g.fill();
    const wood = g.createLinearGradient(0, -fat, 0, fat);
    wood.addColorStop(0, '#F7DDAE');
    wood.addColorStop(0.5, '#D9AC6E');
    wood.addColorStop(1, '#93653A');
    g.fillStyle = wood;
    shape(0);
    g.fill();
    g.strokeStyle = 'rgba(70, 40, 16, 0.6)';
    g.lineWidth = Math.max(1, s * 0.002);
    g.stroke();
    if (load > 0) {
      // Crema up the point, and a bead at the very end that shrinks with use.
      const r = s * (0.004 + 0.007 * Math.sqrt(load)) * (1 + 1.1 * pick.blot());
      g.fillStyle = '#3F1C08';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(long * 0.13, -fat * 0.5);
      g.lineTo(long * 0.13, fat * 0.5);
      g.fill();
      g.beginPath();
      g.arc(r * 0.6, 0, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255, 222, 180, 0.75)';
      g.beginPath();
      g.arc(r * 0.45, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };

  /** A finger hides the tip, so show the spot, twice the size, above it. */
  const drawLoupe = (s: Stroke, dpr: number) => {
    const g = loupe?.getContext('2d');
    if (!loupe || !g) return;
    const rect = getCanvasRect();
    const size = Math.round(LOUPE * dpr);
    if (loupe.width !== size) loupe.width = loupe.height = size;
    const wide = document.documentElement.clientWidth;
    const [cx, cy] = s.client;
    let left = cx - LOUPE / 2;
    // The page's sign hangs over the top of the screen.
    const ceiling = gantryBottom + 6;
    let top = cy - LOUPE - 48;
    // No room overhead: to the side away from the nearer edge.
    if (top < ceiling) {
      top = cy - LOUPE / 2;
      left = cx < wide / 2 ? cx + 56 : cx - LOUPE - 56;
    }
    loupe.style.left = `${Math.max(6, Math.min(wide - LOUPE - 6, left))}px`;
    loupe.style.top = `${Math.max(ceiling, Math.min(window.innerHeight - LOUPE - 6, top))}px`;
    const scale = canvas.width / Math.max(1, rect.width);
    const [x, y] = [s.latest[0] * canvas.width, s.latest[1] * canvas.height];
    const from = (LOUPE / ZOOM) * scale;
    g.fillStyle = '#F1E7D6';
    g.fillRect(0, 0, size, size);
    if (gl?.isAvailable()) {
      const glScale = gl.canvas.width / Math.max(1, rect.width);
      const [gx, gy] = [s.latest[0] * gl.canvas.width, s.latest[1] * gl.canvas.height];
      const gFrom = (LOUPE / ZOOM) * glScale;
      g.drawImage(gl.canvas, gx - gFrom / 2, gy - gFrom / 2, gFrom, gFrom, 0, 0, size, size);
    }
    g.drawImage(canvas, x - from / 2, y - from / 2, from, from, 0, 0, size, size);
    drawPick(g, size / 2, size / 2, rect.width * ZOOM * dpr);
    loupe.hidden = false;
  };

  /** Where the jug is now, if it is out at all. */
  const jugNow = (ts: number): Jug | null => {
    if (tool === 'toothpick' && !demo) return null;
    const demoNow = demoMove();
    const aiming = !stroke && demoNow?.kind === 'aim' ? demoNow : null;
    const kind = stroke ? stroke.kind : demoNow?.kind === 'aim' ? demoNow.next : demoNow?.kind;
    const at = stroke ? stroke.latest : demoPoint();
    if (at && kind && kind !== 'wait') {
      // How high it is held: down for a pour, lifted for a cut. Between moves it
      // hovers, and rises where you can see it before the cut.
      let high = kind === 'pour' ? 0 : 1;
      if (stroke && kind === 'pour' && !motion.matches) high = 1 - ease(Math.min(1, (performance.now() - stroke.pressedAt) / DOWN_MS));
      if (stroke && kind === 'pour') high = Math.max(high, height.valueAsNumber / 100);
      if (aiming && demo) {
        const u = ease(Math.min(1, demo.tick / (aiming.secs * 60) / 0.55));
        high = kind === 'pour' ? 0.3 + Math.sin(ts * 0.004) * 0.02 : u;
      }
      return { at, kind, high, away: 0, aiming: Boolean(aiming) };
    }
    if (!lifted || stroke || demo) return null;
    const away = (performance.now() - lifted.since) / LIFT_MS;
    if (away >= 1) {
      lifted = null;
      return null;
    }
    return { at: lifted.at, kind: 'pour', high: ease(away), away, aiming: false };
  };

  /**
   * The jug, the stream, the needle and the toothpick, on their own sheet above
   * the cup so they are not trimmed at its rim. The jug comes from the upper
   * right and stays clear of the milk under the hand.
   */
  const motionAtLip = streamMotion();
  const drawJug = (ts: number, dpr: number, jug: Jug | null) => {
    const sheet = getAirRect();
    const rect = getCanvasRect();
    const [wide, tall] = [Math.round(sheet.width * dpr), Math.round(sheet.height * dpr)];
    if (air.width !== wide || air.height !== tall) [air.width, air.height] = [wide, tall];
    airCtx.clearRect(0, 0, wide, tall);
    if (tool === 'toothpick' && !demo) {
      const spot = stroke ? stroke.latest : hover;
      if (!spot) return;
      const across = rect.width * dpr;
      drawPick(airCtx, (rect.left - sheet.left) * dpr + spot[0] * across, (rect.top - sheet.top) * dpr + spot[1] * across, across);
      if (stroke?.touch) drawLoupe(stroke, dpr);
      return;
    }
    if (!jug) return;
    const { at, kind, high, away, aiming } = jug;
    const s = rect.width * dpr;
    const x = (rect.left - sheet.left) * dpr + at[0] * s;
    const y = (rect.top - sheet.top) * dpr + at[1] * s;
    const g = airCtx;
    g.lineCap = 'round';

    if (kind === 'cocoa' || kind === 'etch') {
      // A needle with a wooden grip, its point on the spot.
      const part = (from: number, to: number, width: number, colour: string) => {
        g.strokeStyle = colour;
        g.lineWidth = width * s;
        g.beginPath();
        g.moveTo(x + from * s, y - from * s);
        g.lineTo(x + to * s, y - to * s);
        g.stroke();
      };
      part(0.006, 0.15, 0.014, 'rgba(40, 16, 4, 0.5)');
      if (kind === 'cocoa') {
        part(0, 0.2, 0.015, '#562509');
        part(0.06, 0.28, 0.045, '#3B1D0A');
        part(0.08, 0.26, 0.017, '#955831');
        if (stroke?.touch) drawLoupe(stroke, dpr);
        return;
      }
      part(0.002, 0.15, 0.008, '#E8ECF2');
      part(0.15, 0.26, 0.034, '#6B3F1F');
      part(0.155, 0.25, 0.012, '#B67B45');
      return;
    }

    const pouring = kind === 'pour';
    const t = motion.matches ? 0 : ts * 0.001;
    // Held in from the edge of its sheet, so a pour on the right keeps a whole jug.
    const bend = motionAtLip(at, ts, high, motion.matches || !!away || aiming);
    const tx = Math.min(x + s * (0.13 + 0.09 * high + bend.x), wide - s * 0.3);
    const ty = y - s * (0.15 + 0.16 * high - bend.y);
    const cx = x + (tx - x) * 0.22 - bend.x * s * .52 + Math.sin(t * 17) * s * 0.0025;
    const cy = ty + (y - ty) * 0.08 - bend.y * s * .45;
    // A low jug lays a fat ribbon, a high one a thin thread.
    const thin = pouring ? Math.max(0, 1 - high * (away ? 2.4 : 0.66)) : 0;
    const rate = stroke ? Math.sqrt(flow.valueAsNumber / 60) : 1;
    const top = pouring ? rate * (0.038 + Math.sin(t * 23) * 0.0018) * thin : 0.008;
    const foot = pouring ? rate * (0.023 + Math.sin(t * 19 + 2) * 0.0012) * thin : 0.0055;
    const ribbonPath = (wScale: number, dx = 0, dy = 0) => {
      const tw = top * s * 0.5 * wScale;
      const cw = (top * 0.78 + foot * 0.22) * s * 0.5 * wScale;
      const fw = foot * s * 0.5 * wScale;
      g.beginPath();
      g.moveTo(tx - tw + dx, ty + dy);
      g.quadraticCurveTo(cx - cw + dx, cy + dy, x - fw + dx, y + dy);
      g.lineTo(x + fw + dx, y + dy);
      g.quadraticCurveTo(cx + cw + dx, cy + dy, tx + tw + dx, ty + dy);
      g.closePath();
    };
    if (aiming) {
      // A subtle soft spot on the cup marks where the spout is heading.
      g.fillStyle = 'rgba(30, 12, 2, 0.24)';
      g.beginPath();
      g.arc(x, y, s * (0.026 - 0.008 * high), 0, Math.PI * 2);
      g.fill();
    } else if (top > 0) {
      // Photorealistic laminar liquid jet: soft cast shade, feathered edges, creamy body, warm entry tint, specular thread.
      g.fillStyle = 'rgba(36, 15, 4, 0.14)';
      ribbonPath(0.96, -s * 0.009, s * 0.014);
      g.fill();

      g.fillStyle = 'rgba(251, 245, 232, 0.28)';
      ribbonPath(1.24);
      g.fill();

      g.fillStyle = 'rgba(253, 248, 238, 0.56)';
      ribbonPath(1.1);
      g.fill();

      const jetGrad = g.createLinearGradient(tx, ty, x, y);
      jetGrad.addColorStop(0, '#FFFDF9');
      jetGrad.addColorStop(0.74, '#FBF5E8');
      jetGrad.addColorStop(0.92, '#F3E1C4');
      jetGrad.addColorStop(1, '#E3BF92');
      g.fillStyle = jetGrad;
      ribbonPath(1);
      g.fill();

      // Silky bright specular highlight thread along the upper-left edge.
      const specGrad = g.createLinearGradient(tx, ty, x, y);
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      specGrad.addColorStop(0.72, 'rgba(255, 254, 249, 0.72)');
      specGrad.addColorStop(1, 'rgba(255, 250, 238, 0.15)');
      g.strokeStyle = specGrad;
      g.lineWidth = Math.max(1, foot * s * 0.24);
      g.beginPath();
      g.moveTo(tx - top * s * 0.24, ty);
      g.quadraticCurveTo(cx - (top * 0.78 + foot * 0.22) * s * 0.22, cy, x - foot * s * 0.18, y);
      g.stroke();
    }

    if (away) {
      // Glossy translucent teardrop droplets falling off the spout lip.
      for (let i = 0; i < 3; i++) {
        const u = (away - 0.1 - i * 0.2) / 0.34;
        if (u <= 0 || u >= 1) continue;
        const fallen = u * u;
        const dx = (1 - fallen) * (1 - fallen) * tx + 2 * (1 - fallen) * fallen * cx + fallen * fallen * x;
        const dy = (1 - fallen) * (1 - fallen) * ty + 2 * (1 - fallen) * fallen * cy + fallen * fallen * y;
        const rx = s * (0.01 - i * 0.0018);
        const ry = s * (0.0155 - i * 0.0026);
        const angle = Math.atan2(dy - cy, dx - cx) + Math.PI * 0.5;
        g.save();
        g.translate(dx, dy);
        g.rotate(angle);
        g.beginPath();
        g.moveTo(0, -ry * 1.15);
        g.bezierCurveTo(rx * 0.72, -ry * 0.35, rx, ry * 0.2, 0, ry);
        g.bezierCurveTo(-rx, ry * 0.2, -rx * 0.72, -ry * 0.35, 0, -ry * 1.15);
        const dropGrad = g.createRadialGradient(-rx * 0.24, ry * 0.18, rx * 0.08, 0, ry * 0.15, ry * 1.15);
        dropGrad.addColorStop(0, 'rgba(255, 254, 250, 0.96)');
        dropGrad.addColorStop(0.55, 'rgba(251, 244, 230, 0.86)');
        dropGrad.addColorStop(0.88, 'rgba(244, 232, 212, 0.56)');
        dropGrad.addColorStop(1, 'rgba(235, 218, 195, 0.12)');
        g.fillStyle = dropGrad;
        g.fill();
        g.fillStyle = 'rgba(255, 255, 255, 0.86)';
        g.beginPath();
        g.ellipse(-rx * 0.24, ry * 0.14, rx * 0.22, ry * 0.28, -0.25, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    } else if (pouring && !aiming && top > 0) {
      // Soft realistic entry meniscus collar: translucent creamy swell + tiny crescent highlight.
      const mr = s * Math.max(0.017, foot * 1.05 + 0.01);
      g.save();
      g.translate(x, y);
      g.scale(1.14, 0.92);
      const collar = g.createRadialGradient(0, 0, 0, 0, 0, mr);
      collar.addColorStop(0, 'rgba(255, 253, 247, 0.95)');
      collar.addColorStop(0.38, 'rgba(251, 245, 232, 0.72)');
      collar.addColorStop(0.74, 'rgba(240, 221, 192, 0.28)');
      collar.addColorStop(1, 'rgba(227, 191, 146, 0)');
      g.fillStyle = collar;
      g.beginPath();
      g.arc(0, 0, mr, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = 'rgba(255, 255, 255, 0.78)';
      g.beginPath();
      g.ellipse(-mr * 0.26, -mr * 0.2, mr * 0.34, mr * 0.14, -0.58, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    const art = jugArt(s);
    g.save();
    g.globalAlpha = 1 - away * away;
    g.translate(tx, ty);
    // Upright while it only hovers, tipped further over the lower it pours.
    const tipAngle = pouring ? -.34 + .3 * high - (rate - 1) * .17 : .08;
    g.rotate(aiming && pouring ? .05 : tipAngle + bend.roll);
    g.drawImage(art.jug, -art.lip[0], -art.lip[1]);
    g.restore();
  };

  const draw = (ts: number): Jug | null => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = getCanvasRect();
    const size = Math.max(120, Math.round((rect.width || canvas.clientWidth || 320) * dpr));
    const jug = replay ? null : jugNow(ts);
    const activeCup = replay?.target ?? cup;
    let usingGL = Boolean(gl?.isAvailable());

    if (usingGL && gl) {
      const surf = activeCup.surface();
      const glSize = Math.max(512, Math.min(1024, size));
      const jugActive = Boolean(jug && (jug.kind === 'pour' || jug.kind === 'cut'));
      const jugPos = jugActive ? jug!.at : undefined;
      const jugX = jugPos ? jugPos[0] : -1;
      const jugY = jugPos ? jugPos[1] : -1;
      const jugHigh = jug?.high ?? 0;
      const jugAlpha = jugActive ? Math.max(0, 1 - jug!.away) : 0;
      const showInk = true;
      const sceneMode: SceneMode = 'live';
      const needsLoupe = Boolean(stroke?.touch && (tool === 'toothpick' || tool === 'cocoa'));
      const sameGL =
        lastGLValid &&
        surf.a === lastGLSurface &&
        surf.version === lastGLVersion &&
        glSize === lastGLSize &&
        jugX === lastGLJugX &&
        jugY === lastGLJugY &&
        jugHigh === lastGLJugHigh &&
        jugAlpha === lastGLJugAlpha &&
        showInk === lastGLShowInk &&
        sceneMode === lastGLScene;

      if (sameGL && !needsLoupe) {
        dirty = false;
      } else {
        const ok = gl.render(surf, glSize, {
          jugPos,
          jugHigh,
          jugAlpha,
          scene: sceneMode,
          showInk,
          time: ts * 0.001,
        });
        if (ok) {
          dirty = false;
          lastGLValid = true;
          lastGLSurface = surf.a;
          lastGLVersion = surf.version;
          lastGLSize = glSize;
          lastGLJugX = jugX;
          lastGLJugY = jugY;
          lastGLJugHigh = jugHigh;
          lastGLJugAlpha = jugAlpha;
          lastGLShowInk = showInk;
          lastGLScene = sceneMode;
        } else {
          lastGLValid = false;
          usingGL = false;
        }
      }
    } else {
      lastGLValid = false;
    }

    const glLost = wasGL && !usingGL;
    wasGL = usingGL;
    rimEl?.classList.toggle('has-gl', usingGL);
    if (!usingGL) {
      // A slow phone repaints the milk every other frame; force immediately when falling back from GL.
      if ((dirty || glLost) && (glLost || !((stroke || demo) && pace > 24 && frames % 2))) repaint();
    }
    drawCup(size, jug, usingGL);
    drawJug(ts, dpr, jug);
    needsDraw = false;
    return jug;
  };

  /* ---- The loop ------------------------------------------------------------ */

  const tick = (ts: number) => {
    frame = 0;
    if (destroyed) return;
    if (served?.open || counter) {
      steam?.clear();
      lastSteamTs = 0;
      pourAudio.stop();
      return;
    }
    const steamActive = Boolean(steam && inView && !document.hidden && !motion.matches && !served?.open && !counter);
    if (!replay && !stroke && !demo && !moving && !lifted && !needsDraw && !dirty && steamActive) {
      if (lastSteamTs && ts - lastSteamTs < 38) {
        wake();
        return;
      }
    }
    const gap = lastTs ? ts - lastTs : 1000 * TICK;
    lastTs = ts;
    const dt = Math.min(MAX_DT, Math.max(0, gap / 1000));
    frames++;
    const before = guide.order === order ? guide.step : -1;

    if (replay) {
      pourAudio.stop();
      let replayDirty = needsDraw || dirty;
      if (seekTo !== null) {
        const done = replay.seek(seekTo);
        dirty = true;
        replayDirty = true;
        if (!done) {
          if (steamActive) {
            steam!.tick(ts, null);
            lastSteamTs = ts;
          } else {
            steam?.clear();
            lastSteamTs = 0;
          }
          wake();
          return;
        }
        seekTo = null;
      } else if (!paused) {
        const more = replay.advance(dt * replaySpeed);
        progressEl.valueAsNumber = (replay.current()?.count ?? 0) / tape.head()!.count;
        dirty = true;
        replayDirty = true;
        if (!more) stopReplay();
      } else if (!replayDirty && steamActive && lastSteamTs && ts - lastSteamTs < 38) {
        wake();
        return;
      }
      if (replayDirty) draw(ts);
      if (steamActive) {
        steam!.tick(ts, null);
        lastSteamTs = ts;
      } else {
        steam?.clear();
        lastSteamTs = 0;
      }
      if ((replay && !paused) || steamActive) wake();
      else lastTs = 0;
      return;
    }
    if (stroke || demo) pace += (Math.min(gap, 100) - pace) * 0.1;
    if (stroke) {
      carry(stroke, dt);
    } else if (demo) {
      demo.owed += dt;
      while (demo && demo.owed >= TICK - 1e-6) {
        demo.owed -= TICK;
        if (!demoTick()) endDemo();
      }
      if (demo) status();
    } else if (moving) {
      moving = cup.settle(dt);
      dirty = true;
    }

    if (lifted && !stroke && !demo) {
      const away = (performance.now() - lifted.since) / LIFT_MS;
      for (let i = 0; i < 3; i++) {
        const u = (away - 0.1 - i * 0.2) / 0.34;
        if (u >= 1 && !lifted.hits[i]) {
          lifted.hits[i] = true;
          cup.dimple(lifted.at[0], lifted.at[1], 0.35);
          moving = true;
          dirty = true;
        }
      }
    }

    if (stroke?.kind === 'pour') {
      pourAudio.update(true, flow.valueAsNumber / 100, height.valueAsNumber / 100);
    }

    if (!demo && guide.order === order && guide.step !== before) status();
    const activeLoop = Boolean(stroke || demo || moving || lifted);
    let jug: Jug | null = null;
    if (needsDraw || dirty || activeLoop) {
      jug = draw(ts);
    }
    if (steamActive) {
      steam!.tick(ts, jug && !jug.aiming ? { x: jug.at[0], y: jug.at[1], active: true } : null);
      lastSteamTs = ts;
    } else {
      steam?.clear();
      lastSteamTs = 0;
    }
    if (activeLoop || steamActive) wake();
    else lastTs = 0;
  };

  function wake(): void {
    if (!frame && !destroyed && inView && !document.hidden) frame = requestAnimationFrame(tick);
  }

  const sleep = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTs = 0;
    pourAudio.stop();
  };

  /* ---- Buttons ------------------------------------------------------------- */

  /** The person has pressed something: the first showing is over, or never starts. */
  function stopIntro() {
    stopReplay();
    introduced = true;
    window.clearTimeout(introTimer);
    if (!demo?.unasked) return;
    clearCup();
    sync();
    needsDraw = true;
    wake();
  }

  const redraw = () => {
    dirty = true;
    needsDraw = true;
    sync();
    wake();
  };

  const choose = (buttons: HTMLButtonElement[], chosen: HTMLButtonElement) => {
    for (const b of buttons) {
      b.classList.toggle('is-active', b === chosen);
      b.setAttribute('aria-pressed', String(b === chosen));
    }
  };

  function setTool(next: Tool) {
    if (next !== tool) dryTip();
    tool = next;
    canvas!.style.cursor = tool === 'toothpick' ? 'none' : '';
    choose(toolButtons, toolButtons.find(b => b.dataset.latteToolBtn === next)!);
  }

  for (const btn of toolButtons) {
    on(btn, 'click', () => {
      endStroke();
      stopIntro();
      setTool(btn.dataset.latteToolBtn as Tool);
      redraw();
    });
  }

  function stopReplay() {
    if (!replay) return;
    replay = null;
    seekTo = null;
    lastTs = 0;
    // The targets alternate on the same display, so force a complete repaint.
    redraw();
  }

  on(replayBtn, 'click', () => {
    const head = tape.head();
    if (!head || demo || stroke) return;
    clearServed();
    lifted = null;
    hover = null;
    paused = false;
    pauseBtn.textContent = 'Pause';
    progressEl.valueAsNumber = 0;
    replay = playback(head, createCup());
    lastTs = 0;
    redraw();
    pauseBtn.focus({ preventScroll: true });
  });
  on(progressEl, 'input', () => {
    if (!replay) return;
    seekTo = progressEl.valueAsNumber;
    paused = true;
    pauseBtn.textContent = 'Resume';
    wake();
  });
  let replaySpeed = 0.5;
  const speedBtn = one<HTMLButtonElement>('[data-speed]')!;
  on(speedBtn, 'click', () => {
    replaySpeed = replaySpeed === 1 ? 0.25 : replaySpeed * 2;
    speedBtn.textContent = replaySpeed + '×';
  });
  on(pauseBtn, 'click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    lastTs = 0;
    wake();
  });
  on(one('[data-stop]'), 'click', () => {
    stopReplay();
    replayBtn.focus({ preventScroll: true });
  });
  on(one('[data-take]'), 'click', () => {
    if (!replay || seekTo !== null) return;
    if (kept) remember(kept);
    kept = null;
    remember(entry());
    cup.restore(replay.target.snapshot());
    tape.branch(replay.current());
    hasMilk = cup.coverage() > 0.001;
    moving = true;
    owner = 'mine';
    dryTip();
    order = 'free';
    guide = startGuide(order);
    choose(orderButtons, orderButtons.find(btn => btn.dataset.latteOrder === order)!);
    stopReplay();
    canvas.focus({ preventScroll: true });
  });

  const adjust = () => {
    stopIntro();
    one('[data-rate]')!.textContent = flow.value + '%';
    const h = height.valueAsNumber;
    one('[data-lift]')!.textContent = h < 30 ? 'Low' : h < 65 ? 'Mid' : 'High';
    if (stroke?.kind === 'pour') {
      pitcher();
      pourAudio.update(true, flow.valueAsNumber / 100, h / 100);
    }
    needsDraw = true;
    wake();
  };
  on(flow, 'input', adjust);
  on(height, 'input', adjust);
  const glazes = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-glaze]'));
  for (const btn of glazes) on(btn, 'click', () => {
    clearServed();
    glaze = btn.dataset.glaze as Glaze;
    choose(glazes, btn);
    drawTable(china, glaze, false);
  });

  for (const btn of orderButtons) {
    on(btn, 'click', () => {
      endStroke();
      stopIntro();
      order = btn.dataset.latteOrder as Order;
      if (order !== 'free') setTool('pour');
      choose(orderButtons, btn);
      // Your own milk stays. An empty or demonstration cup starts over.
      if (demo || owner !== 'mine' || !tape.head()) {
        if (kept) remember(kept);
        kept = null;
        clearServed();
        clearCup();
      }
      redraw();
    });
  }

  const freshShot = () => {
    endStroke();
    stopIntro();
    clearServed();
    const own = demo || owner === 'demo' ? kept : owner === 'mine' ? entry() : kept;
    if (own) remember(own);
    kept = null;
    clearCup();
    setTool('pour');
    redraw();
  };
  on(one('[data-latte-reset]'), 'click', freshShot);

  on(swirlBtn, 'click', () => {
    endStroke();
    stopIntro();
    clearServed();
    if (kept || demo || owner === 'demo') {
      remember(kept ?? emptyEntry());
      kept = null;
      demo = null;
      hasMilk = cup.coverage() > 0.001;
      if (hasMilk) owner = 'mine';
    } else {
      remember(entry());
    }
    cup.swirl(swirlDir);
    swirlDir = swirlDir === 1 ? -1 : 1;
    pourAudio.playSwirl();
    moving = true;
    dirty = true;
    needsDraw = true;
    sync();
    wake();
  });

  const rewind = (forward: boolean) => {
    endStroke();
    stopIntro();
    const back = forward ? redo.pop() : kept ?? undo.pop();
    if (!back) return;
    pileOn(forward ? undo : redo, entry());
    kept = null;
    demo = null;
    clearServed();
    dryTip();
    cup.restore(openCup(back.cup));
    tape.branch(back.trace);
    ({ guide, owner, milk: hasMilk } = back);
    if (!hasMilk) {
      guide = startGuide(order);
      owner = 'empty';
    } else {
      order = guide.order;
      choose(orderButtons, orderButtons.find(b => b.dataset.latteOrder === order)!);
    }
    if (order === 'bear') setTool(currentStep(guide)?.kind === 'cocoa' ? 'cocoa' : 'pour');
    moving = true;
    dotAt = null;
    redraw();
  };
  on(undoBtn, 'click', () => rewind(false));
  on(redoBtn, 'click', () => rewind(true));

  on(guideBtn, 'click', () => {
    stopIntro();
    showGuide = !showGuide;
    guideBtn?.setAttribute('aria-pressed', String(showGuide));
    redraw();
  });

  on(one('[data-start-step]'), 'click', () => {
    const target = practiceSteps(order)[chooseStep.selectedIndex];
    if (!target) return;
    showGuide = true;
    guideBtn?.setAttribute('aria-pressed','true');
    flow.value = '60';
    height.value = '10';
    adjust();
    showDemo(false, target.index);
    if (narrow.matches) statusEl?.scrollIntoView({block:'start', behavior:motion.matches ? 'auto':'smooth'});
    canvas.focus({preventScroll:true});
  });

  on(demoBtn, 'click', () => {
    window.clearTimeout(introTimer);
    introduced = true;
    if (demo) finishDemo();
    else {
      showDemo();
      // On a phone the button sits below the cup, so bring the lesson into view.
      if (narrow.matches && statusEl && statusEl.getBoundingClientRect().top < 80) {
        statusEl.scrollIntoView({ block: 'start', behavior: motion.matches ? 'auto' : 'smooth' });
      }
    }
    needsDraw = true;
    wake();
  });

  /* ---- Serving ------------------------------------------------------------- */

  const renderCoffeePlate = (targetCup: typeof cup, sceneMode: SceneMode, size = 768): HTMLCanvasElement => {
    if (gl?.isAvailable()) {
      if (!photoGlTried) {
        photoGlTried = true;
        const offGl = createLatteGL(document.createElement('canvas'));
        if (offGl.isAvailable()) photoGl = offGl;
        else offGl.dispose();
      }
      const plateGl = photoGl?.isAvailable() ? photoGl : gl;
      if (coffeePlate.width !== size || coffeePlate.height !== size) {
        coffeePlate.width = coffeePlate.height = size;
      }
      if (plateGl.renderToCanvas(targetCup.surface(), coffeePlate, size, {
        scene: sceneMode,
        showInk: true,
        jugAlpha: 0,
        time: performance.now() * 0.001,
      })) {
        if (plateGl === gl) {
          dirty = true;
          needsDraw = true;
          wake();
        }
        return coffeePlate;
      }
    }
    const buf = targetCup === replay?.target ? preview : picture;
    targetCup.paint(buf.data);
    offCtx.putImageData(buf, 0, 0);
    return offscreen;
  };

  const serve = () => {
    endStroke();
    introduced = true;
    window.clearTimeout(introTimer);
    stopReplay();
    clearServed();
    finishDemo();
    for (let i = 0; i < 40 && cup.settle(0.1); i++);
    moving = false;
    lifted = null;
    pin?.classList.remove('is-big');
    // Compare the bear’s cocoa against the plain foam.
    cup.paint(picture.data, false);
    const plain = order === 'bear' ? picture.data.slice() : picture.data;
    const verdict = order === 'bear'
      ? (cup.paint(picture.data), score(plain, CUP_PX, order, cup.inkShare(), picture.data))
      : score(plain, CUP_PX, order, cup.inkShare());
    if (!gl?.isAvailable()) repaint();
    hover = null;
    draw(performance.now());
    const mine = serving;
    if (!counterEl) return present(verdict);
    steam?.clear();
    setStatus('Served. Someone would like a look.');
    void import('./counter').then(({ serveAtCounter }) => {
      if (destroyed || mine !== serving) return;
      const full = drawPhoto(renderCoffeePlate(cup, 'classic', 768), glaze, false);
      const small = document.createElement('canvas');
      small.width = small.height = 540;
      small.getContext('2d')!.drawImage(full, 0, 0, 540, 540);
      counter = serveAtCounter(counterEl, small, verdict, () => {
        counter = null;
        present(verdict);
      });
      counterEl.scrollIntoView({ block: 'nearest', behavior: motion.matches ? 'auto' : 'smooth' });
    }).catch(() => { if (!destroyed && mine === serving) present(verdict); });
  };

  /** Set the finished cup down beside you as a photo. */
  const cameraBtn = one<HTMLButtonElement>('[data-camera]');
  let returnTo = serveBtn;
  let refreshStudio: (() => void) | undefined;
  const studio = served ? setupStudio(served, () => refreshStudio?.()) : null;
  let scene: 'mine' | 'portrait' | 'desk' | 'night' | 'classic' = 'desk';
  const present = (verdict?: Verdict) => {
    if (!served) return;
    returnTo = verdict ? serveBtn : cameraBtn;
    hover = null;
    steam?.clear();
    pourAudio.stop();
    airCtx.clearRect(0, 0, air.width, air.height);
    const mine = serving;
    const img = served.querySelector<HTMLImageElement>('[data-latte-served-img]')!;
    const save = served.querySelector<HTMLAnchorElement>('[data-latte-served-save]')!;
    const row = served.querySelector<HTMLElement>('[data-latte-served-stars]')!;
    row.hidden = !verdict;
    row.replaceChildren();
    const note = served.querySelector('[data-latte-served-note]')!;
    const feedback = served.querySelector<HTMLElement>('[data-feedback]')!;
    feedback.textContent = verdict?.feedback ?? '';
    feedback.hidden = !verdict?.feedback;
    if (verdict) {
      const {stars, quip} = verdict;
      setStatus(`${stars} of 3 stars. ${quip}`);
      row.setAttribute('aria-label', `${stars} of 3 stars`);
      for (let i=0; i<3; i++) {
        const star = document.createElement('b');
        star.textContent = i < stars ? '★' : '☆';
        star.classList.toggle('is-won', i < stars);
        row.append(star);
      }
      playChime();
    }
    const make = served.querySelector<HTMLButtonElement>('[data-loop]')!;
    const download = served.querySelector<HTMLAnchorElement>('[data-loop-save]')!;
    const head = replay ? replay.current() : tape.head();
    const activeCup = replay?.target ?? cup;
    const buttons = Array.from(served.querySelectorAll<HTMLButtonElement>('[data-scene]'));
    let version = 0;
    const render = async () => {
      const id = ++version;
      if (loopURL) URL.revokeObjectURL(loopURL);
      loopURL = '';
      make.hidden = false;
      make.disabled = true;
      make.textContent = 'Make a loop';
      download.hidden = true;
      download.removeAttribute('href');
      const stale = () => destroyed || mine !== serving || id !== version;
      choose(buttons, buttons.find(b => b.dataset.scene === scene)!);
      note.textContent = verdict?.quip ?? 'Choose a setting for your latte.';
      save.removeAttribute('href');
      img.style.opacity = '0.4';
      studio?.activate(scene === 'mine');
      const lighting = scene === 'mine' ? 'classic' : scene;
      const coffeeCanvas = renderCoffeePlate(activeCup, lighting, 768);
      let frame: HTMLCanvasElement;
      if (scene === 'mine') frame = studio!.render(coffeeCanvas,glaze);
      else if (scene === 'portrait') {
        const desk = new Image();
        desk.src = '/images/coffee/latte-art-cat-face-paws.webp';
        try {
          await desk.decode();
          if (stale()) return;
          frame = portrait(coffeeCanvas, desk);
        } catch {
          if (!stale()) note.textContent = 'Photo unavailable. Try another setting.';
          return;
        }
      } else frame = drawPhoto(coffeeCanvas, glaze, true, scene);
      img.classList.toggle('portrait', scene === 'portrait');
      frame.toBlob(blob => {
        if (stale()) return;
        if (!blob) { note.textContent = 'Could not save. Try another setting.'; return; }
        if (photo) URL.revokeObjectURL(photo);
        img.src = photo = URL.createObjectURL(blob);
        img.alt = 'Your latte · ' + buttons.find(b => b.dataset.scene === scene)?.textContent;
        img.style.opacity = '1';
        save.href = photo;
        make.disabled = !head || head.count >= 24000;
        make.onclick = async () => {
          if (!head || stale()) return;
          make.disabled = true;
          make.textContent = 'Starting…';
          try {
            const { makeLoop } = await import('./loop');
            if (stale()) return;
            const clip = await makeLoop(head,frame,lighting,stale,pct => {
              make.textContent = 'Making ' + pct + '%';
            },scene === 'mine' ? studio?.placement() : undefined);
            if (!clip || stale()) return;
            loopURL = URL.createObjectURL(clip);
            img.src = download.href = loopURL;
            download.download = `tomfoolery-${order}-${scene}.webp`;
            download.hidden = false;
            make.hidden = true;
            note.textContent = 'Loop ready. Save the animation or the still photo.';
            download.focus({ preventScroll: true });
          } catch {
            if (stale()) return;
            note.textContent = 'Could not encode animated WebP here. You can still save the photo.';
            make.textContent = 'Try again';
            make.disabled = false;
          }
        };
        save.download = `tomfoolery-latte-${order}-${scene}.png`;
      }, 'image/png');
    };
    refreshStudio = () => { scene = 'mine'; void render(); };
    for (const b of buttons) b.onclick = () => {
      if (b.dataset.scene === 'mine' && !studio?.ready()) {
        served.querySelector<HTMLInputElement>('[data-backdrop]')!.click();
        return;
      }
      scene = b.dataset.scene as typeof scene;
      void render();
    };
    served.showModal();
    served.scrollTop = 0;
    void render();
  };

  /** Put the photo away and leave the cup as it was. */
  const keepTweaking = () => {
    clearServed();
    redraw();
    returnTo?.focus({ preventScroll: true });
  };

  on(cameraBtn, 'click', () => {
    endStroke();
    introduced = true;
    window.clearTimeout(introTimer);
    clearServed();
    if (!gl?.isAvailable()) repaint();
    present();
  });
  on(serveBtn, 'click', () => serve());
  on(keepBtn, 'click', keepTweaking);
  on(one('[data-latte-served-close]'), 'click', () => {
    // Undo brings the served cup back, a demonstration's too.
    if (owner === 'demo' && !kept) remember(entry());
    freshShot();
    serveBtn?.focus({ preventScroll: true });
  });
  on(document, 'keydown', (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !served?.open) return;
    e.preventDefault();
    keepTweaking();
  });

  /* ---- One of Tom's cups, pinned up to copy --------------------------------- */

  const unpin = () => {
    if (!pin) return;
    pin.hidden = true;
    trace.hidden = true;
    needsDraw = true;
    wake();
    pin.classList.remove('is-big');
    for (const b of getRefButtons()) b.setAttribute('aria-pressed', 'false');
  };

  let albumBuilt = false;
  const ensureAlbum = () => {
    if (albumBuilt) return;
    albumBuilt = true;
    const grid = album.querySelector<HTMLElement>('[data-album-grid]');
    const dataEl = album.querySelector<HTMLScriptElement>('[data-album-items]');
    if (!grid || !dataEl) return;
    const items = JSON.parse(dataEl.textContent || '[]') as Array<{ d: string; a: string; c: string }>;
    const frag = document.createDocumentFragment();
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.latteRef = item.d;
      btn.dataset.alt = item.a;
      btn.setAttribute('aria-pressed', 'false');
      btn.title = item.c;
      const img = document.createElement('img');
      img.src = item.d.replace('.webp', '-240.webp');
      img.alt = item.c;
      img.width = 240;
      img.height = 240;
      img.loading = 'lazy';
      img.decoding = 'async';
      btn.append(img);
      frag.append(btn);
    }
    grid.append(frag);
  };

  on(one('[data-browse]'), 'click', () => {
    stopIntro();
    ensureAlbum();
    album.showModal();
  });
  on(opacity, 'input', () => { needsDraw = true; wake(); });
  on(reference ?? null, 'load', () => { needsDraw = true; wake(); });
  on(root, 'click', (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('button[data-latte-ref]');
    if (!btn || !root.contains(btn) || !pin) return;
    if (album.open) album.close();
    if (btn.getAttribute('aria-pressed') === 'true') return unpin();
    stopIntro();
    clearServed();
    unpin();
    if (owner === 'demo' || demo) {
      if (kept) remember(kept);
      kept = null;
      clearCup();
    }
    order = 'free';
    guide = startGuide(order);
    choose(orderButtons, orderButtons.find(b => b.dataset.latteOrder === 'free')!);
    setTool('pour');
    for (const b of getRefButtons()) b.setAttribute('aria-pressed', String(b.dataset.latteRef === btn.dataset.latteRef));
    trace.hidden = false;
    redraw();
    const img = pin.querySelector('img')!;
    img.src = btn.dataset.latteRef!;
    img.alt = btn.dataset.alt ?? '';
    pin.hidden = false;
    // The shelf may be below the cup, so go back up to where it is pinned.
    if (narrow.matches) statusEl?.scrollIntoView({ block: 'start', behavior: motion.matches ? 'auto' : 'smooth' });
  });
  on(one('[data-latte-pin-zoom]'), 'click', () => pin?.classList.toggle('is-big'));
  on(one('[data-latte-pin-off]'), 'click', () => {
    const was = getRefButtons().find((b) => b.getAttribute('aria-pressed') === 'true');
    unpin();
    was?.focus({ preventScroll: true });
  });

  /* ---- Coming and going ----------------------------------------------------- */

  // The second hand moves the pitcher vertically without breaking a stroke.
  const liftTo = (value: number) => {
    const h = liftSetting(value);
    if (height.valueAsNumber !== h) {
      height.valueAsNumber = h;
      adjust();
    }
    liftReadout.hidden = false;
    liftReadout.textContent = h + '% · ' + (h >= 65 ? 'Blend' : h >= 30 ? 'Ribbon' : 'Foam');
  };
  on(canvas, 'wheel', (e: WheelEvent) => {
    if (stroke?.kind !== 'pour' || e.ctrlKey || !e.deltaY) return;
    e.preventDefault();
    const pixels = e.deltaMode === 0 ? e.deltaY : e.deltaY * 18;
    wheelHeight = Math.max(0, Math.min(100, (wheelHeight ?? height.valueAsNumber) - pixels * .23));
    liftTo(wheelHeight);
  }, {passive:false});
  on(canvas, 'pointerdown', (e: PointerEvent) => {
    if (stroke?.touch && e.pointerType === 'touch' && e.pointerId !== stroke.id && !second && tool === 'pour') {
      e.preventDefault();
      if (stroke.kind === 'wait') startPour(stroke);
      if (stroke.kind !== 'pour') return;
      second = {id:e.pointerId, y:e.clientY, start:height.valueAsNumber};
      canvas.setPointerCapture(e.pointerId);
      liftTo(second.start);
      return;
    }
    onDown(e);
  });
  // Without this an iPhone takes a long hold for selecting text.
  on(canvas, 'touchstart', (e: TouchEvent) => e.cancelable && e.preventDefault(), { passive: false });
  // With the cup nearly all milk, a press on the lip beside it dips too.
  on(rimEl, 'pointerdown', (e: PointerEvent) => {
    if (e.target !== canvas && tool === 'toothpick' && cup.coverage() > LITTLE_CREMA) onDown(e, true);
  });
  on(canvas, 'pointermove', (e: PointerEvent) => {
    if (second?.id === e.pointerId) {
      liftTo(second.start + (second.y-e.clientY)*200/Math.max(1,getCanvasRect().width));
      return;
    }
    onMove(e);
  });
  on(canvas, 'pointerup', onUp);
  on(canvas, 'pointercancel', onUp);
  on(canvas, 'lostpointercapture', onUp);
  on(canvas, 'pointerleave', () => {
    if (!hover) return;
    hover = null;
    needsDraw = true;
    wake();
  });
  on(canvas, 'contextmenu', (e: Event) => e.preventDefault());
  // Keyboard strokes use the same solver and guide as a finger or stylus.
  let cursor: Point = [0.5, 0.47];
  on(canvas, 'focus', () => {
    if (stroke) return;
    const step = currentStep(guide);
    if (step && showGuide) cursor = step.kind === 'arrow' ? step.from : step.kind === 'zigzag' ? zigzag(0) : step.kind === 'cocoa' ? step.path(0) : step.at;
    hover = cursor;
    needsDraw = true;
    wake();
  });
  on(canvas, 'keydown', (e: KeyboardEvent) => {
    if (replay || e.altKey || e.metaKey || e.ctrlKey) return;
    if (stroke?.kind === 'pour' && (e.key === 'PageUp' || e.key === 'PageDown')) {
      e.preventDefault();
      liftTo(height.valueAsNumber + (e.key === 'PageUp' ? 5 : -5));
      return;
    }
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (!dx && !dy && e.code !== 'Space') return;
    e.preventDefault();
    if (stroke && stroke.id !== -1) return;
    const step = e.shiftKey ? 0.004 : 0.018;
    const rect = getCanvasRect();
    const event = new PointerEvent('pointermove', {
      pointerId: -1, pointerType: 'mouse', button: 0,
      clientX: rect.left + (cursor[0] + dx * step) * rect.width,
      clientY: rect.top + (cursor[1] + dy * step) * rect.height,
    });
    cursor = toCup(event, rect);
    if (dx || dy) onMove(event);
    else if (!e.repeat) onDown(event);
  });
  on(canvas, 'keyup', (e: KeyboardEvent) => {
    if (e.code === 'Space' && stroke?.id === -1) {
      endStroke();
      hover = cursor;
      needsDraw = true;
      wake();
    }
  });
  on(canvas, 'blur', () => {
    if (stroke?.id === -1) endStroke();
    hover = null;
    needsDraw = true;
    wake();
  });
  on(window, 'blur', endStroke);
  on(window, 'resize', () => {
    measure();
    needsDraw = true;
    wake();
  }, { passive: true });
  on(window, 'scroll', () => {
    canvasRect = null;
    airRect = null;
  }, { passive: true });
  on(glCanvas, 'webglcontextlost', () => {
    needsDraw = true;
    wake();
  });
  on(glCanvas, 'webglcontextrestored', () => {
    needsDraw = true;
    wake();
  });
  on(document, 'visibilitychange', () => {
    if (document.hidden) {
      endStroke();
      sleep();
      steam?.clear();
    } else {
      needsDraw = true;
      wake();
    }
  });
  on(motion, 'change', () => {
    if (motion.matches) steam?.clear();
    redraw();
  });

  const sized = new ResizeObserver(() => {
    measure();
    needsDraw = true;
    wake();
  });
  sized.observe(canvas);
  sized.observe(air);

  const seen = new IntersectionObserver(
    (entries) => {
      const last = entries[entries.length - 1];
      inView = last.isIntersecting;
      // Steam stops while nobody can see it.
      stage?.classList.toggle('is-unseen', !inView);
      if (!inView) {
        steam?.clear();
        return sleep();
      }
      wake();
      // The first time the cup is properly on screen, it shows what it does.
      if (!introduced && !motion.matches && last.intersectionRatio > 0.6) {
        introduced = true;
        introTimer = window.setTimeout(() => {
          if (!destroyed && owner === 'empty' && !stroke && !served?.open && !counter) showDemo(true);
        }, 700);
      }
    },
    { threshold: [0, 0.65] }
  );
  seen.observe(stage ?? canvas);

  measure();
  sync();
  draw(performance.now());
  if (steam && inView && !document.hidden && !motion.matches) wake();

  return () => {
    clearServed();
    destroyed = true;
    sleep();
    window.clearTimeout(introTimer);
    listening.abort();
    sized.disconnect();
    seen.disconnect();
    gl?.dispose();
    studio?.dispose();
    photoGl?.dispose();
    steam?.dispose();
    pourAudio.dispose();
    if (photo) URL.revokeObjectURL(photo);
  };
}
