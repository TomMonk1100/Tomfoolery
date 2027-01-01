/**
 * Keeps the homepage's opening alive: the live Sky Window, the giant name lined
 * up with whichever skyline it is showing, and the little sign that opens its
 * controls. The window asks for a pose at the start of every frame, which is
 * only given while the camera is swinging over to another place. Nothing here
 * ever scrolls the page; what moves with the scroll is in day.css.
 *
 * Without WebGL the same opening runs over still pictures.
 */
import { getSavedSkyMode, type SkyMode } from '../atmosphere';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, formatLocalTime } from '../sky/observer';
import { sunPosition } from '../sky/astro';
import { skyNow } from '../sky/visitor-clock';
import type { DayPose, Director, SkyWindowEngine } from '../sunroom/sky/engine-v2';
import type { SceneViewId } from '../sunroom/sky/landmarks';
import { clamp01, smoothstep, wrap180, wrap360 } from '../sunroom/sky/types';
import { WINDOW_CENTERS, paintingFrame, type Painting } from '../sunroom/sky/windows';
import { nextSun } from './hours';

type SkyUiModule = typeof import('../sunroom/sky/ui-controller');
let loadedUi: SkyUiModule | null = null;
let uiLoadPromise: Promise<SkyUiModule> | null = null;
function loadSkyUi(): Promise<SkyUiModule> {
  return (uiLoadPromise ??= import('../sunroom/sky/ui-controller')
    .then((mod) => (loadedUi = mod))
    .catch((err) => { uiLoadPromise = null; throw err; }));
}

type Rect = Pick<Painting, 'x' | 'y' | 'w' | 'h'>;

/** How long the camera takes to swing over to another place when the controls ask for one. */
const HOP_MS = 1500;
/** How far the land drops on the way, in window heights. */
const DROP = 1.15;
const DPR = 1.5;
const PLACE_NAMES: Record<SceneViewId, string> = { ranch: 'Ranch', homestead: 'Homestead', town: 'Downtown', 'bridge-study': 'Hubbard Creek' };

const sunAltitude = (ms: number) => sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
const lightAt = (altitude: number) => (altitude < -4 ? 'night' : altitude <= 10 ? 'dusk' : 'day');

export function mountDay(day: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(selector: string) => day.querySelector<T>(selector)!;
  const stage = find('[data-day-stage]');
  const scene = find('[data-day-scene]');
  const now = find('[data-hour="now"]');
  const skylines = [...now.querySelectorAll<HTMLElement>('.skyline')];
  const front = [...now.querySelectorAll<HTMLElement>('.hour__front, .sky-v2__chrome')];

  // The live window is the heaviest thing on the page, so the painted stills
  // stand in until the page has loaded and gone quiet, or someone reaches for it.
  const root = find('[data-sky-v2-root]');
  let engine: SkyWindowEngine | undefined = loadedUi?.skyEngineOf(root);
  const expanded = () => document.documentElement.classList.contains('is-sky-expanded');

  let height = 1;
  let last = 0;
  let frame = 0;
  let shownTime = '';
  let shownLight = '';
  let shownDrop = '';
  let shownSink = '';
  let shownFront = '';
  let shownFade = '';
  let isLive: boolean | null = null;
  /** The controls are taking us to another place. */
  let hop: { from: SceneViewId; to: SceneViewId; since: number; swap: (() => void) | null } | null = null;
  let needsMeasure = false;
  let expandedSize: { w: number; h: number } | null = null;

  /* ---- Measuring --------------------------------------------------------- */

  const rects = new Map<HTMLElement, Rect>();
  const view = () => engine?.view ?? (now.dataset.view as SceneViewId | undefined) ?? 'town';
  const skylineOf = (id: SceneViewId) => skylines.find((el) => el.dataset.view === id) ?? skylines[0];
  const rectOf = (skyline: HTMLElement) => rects.get(skyline) ?? { x: 0, y: 0, w: 16, h: 9 };

  function measure() {
    if (expanded() || !scene.clientHeight) {
      if (expanded()) needsMeasure = true;
      return;
    }
    const dive = day.closest('.dive');
    dive?.classList.add('is-measuring');
    const box = scene.getBoundingClientRect();
    height = scene.clientHeight || 1;
    for (const el of skylines) {
      const a = el.getBoundingClientRect();
      rects.set(el, { x: a.left - box.left, y: a.top - box.top, w: a.width, h: a.height });
    }
    dive?.classList.remove('is-measuring');
  }

  /* ---- Moving things ------------------------------------------------------ */

  /** Drops the land by some pixels, with whatever stands on it and the sign in front. */
  function lower(by: number, sink: number) {
    const safeBy = Math.abs(by) < 0.05 ? 0 : by;
    const drop = `${safeBy.toFixed(1)}px`;
    const hopSink = sink.toFixed(3);
    const move = safeBy ? `0 ${(safeBy * 1.2).toFixed(1)}px` : '';
    if (drop !== shownDrop || hopSink !== shownSink) {
      shownDrop = drop;
      shownSink = hopSink;
      for (const el of skylines) {
        el.style.setProperty('--drop', drop);
        el.style.setProperty('--hop-sink', hopSink);
      }
    }
    if (move !== shownFront) {
      shownFront = move;
      for (const el of front) el.style.translate = move;
    }
  }

  function setFade(opacity: number) {
    const fade = opacity.toFixed(3);
    if (fade === shownFade) return;
    shownFade = fade;
    for (const el of skylines) el.style.setProperty('--fade', fade);
  }

  /** The sky masks of the skylines, kept so they stay loaded. */
  const shapes = new Map<HTMLElement, { image: HTMLImageElement; ready: boolean }>();
  /** One that fails is asked for again, but not on every frame. */
  const retry = (skyline: HTMLElement) => { setTimeout(() => { shapes.delete(skyline); if (!signal.aborted) keepGoing(); }, 5000); };
  function shapeReady(skyline: HTMLElement): boolean {
    let shape = shapes.get(skyline);
    if (!shape) {
      const loading = { image: new Image(), ready: false };
      shape = loading;
      shapes.set(skyline, shape);
      // Fetched the way a mask is. Otherwise Safari counts it as another file and loads it again.
      shape.image.crossOrigin = 'anonymous';
      shape.image.src = `/images/places/${skyline.dataset.place}-sky-mask.webp`;
      shape.image.decode().then(
        () => {
          if (loading.image.naturalWidth > 0) {
            loading.ready = true;
            keepGoing();
          } else retry(skyline);
        },
        () => retry(skyline),
      );
    }
    return shape.ready;
  }

  /** The still pictures stand in until the window has the painting and the name can be cut to it. */
  function handOver(id: SceneViewId): boolean {
    const cut = shapeReady(skylineOf(id));
    const live = cut && (engine?.shows(id) ?? false);
    if (live !== isLive) {
      isLive = live;
      now.classList.toggle('is-live', live);
      scene.classList.toggle('has-window', live);
      // The other places too, ready for when the controls ask for one.
      if (live) skylines.forEach(shapeReady);
    }
    return live;
  }

  /** The place and time on the sign that opens the controls, and how dark it is out. */
  const placeName = find('[data-peek-place]');
  const clock = find('[data-peek-time]');
  function tell(utcMs: number, id: SceneViewId) {
    const text = formatLocalTime(utcMs);
    if (placeName.textContent !== PLACE_NAMES[id]) placeName.textContent = PLACE_NAMES[id];
    if (text === shownTime) return;
    shownTime = text;
    clock.textContent = text;
    stage.style.setProperty('--beam', String(1 - smoothstep(-6, 3, sunAltitude(utcMs))));
  }

  /** The name and the sign keep to whatever the window's own controls are showing. */
  function follow(utcMs: number, id: SceneViewId) {
    if (now.dataset.view !== id) now.dataset.view = id;
    const light = lightAt(sunAltitude(utcMs));
    if (light !== shownLight) {
      shownLight = light;
      for (const el of skylines) el.dataset.light = light;
    }
    tell(utcMs, id);
  }

  /* ---- One frame ---------------------------------------------------------- */

  /** Says what the window should show during a hop. Null means it is up to the window. */
  function pose(nowMs: number): DayPose | null {
    last = nowMs;
    if (!hop) return null;
    if (!expanded()) return swing(nowMs);
    const { swap } = hop;
    hop = null;
    lower(0, 0);
    if (swap) queueMicrotask(swap);
    return null;
  }

  /** The camera swings up, over and down to the place the controls asked for. */
  function swing(nowMs: number): DayPose {
    const { from, to, since } = hop!;
    const t = clamp01((nowMs - since) / HOP_MS);
    const over = t >= 0.5;
    if (over && hop!.swap) {
      const swap = hop!.swap;
      hop!.swap = null;
      // Swapping draws a frame of its own, so not from inside this one.
      queueMicrotask(swap);
    }
    const arrived = over && !hop!.swap && view() !== from;
    const id = arrived ? view() : from;
    const { utcMs, weather } = engine!.showing;
    const lift = arrived ? smoothstep(0, 1, 2 - 2 * t) : smoothstep(0, 1, Math.min(1, 2 * t));
    const drop = lift * DROP * height;
    const fromYaw = WINDOW_CENTERS[from];
    const toYaw = WINDOW_CENTERS[to];
    if (t >= 1) hop = null;
    else keepGoing();
    follow(utcMs, id);
    handOver(id);
    lower(drop, clamp01((arrived ? 1 - t : t) / 0.32));
    setFade(1);
    return {
      view: id,
      utcMs,
      weather,
      lookUp: lift,
      yawDeg: wrap360(fromYaw + wrap180(toYaw - fromYaw) * smoothstep(0, 1, t)),
      frame: rectOf(skylineOf(id)),
      drop,
      cloudShift: 0,
    };
  }

  /** Asks for another frame: from the window while it is drawing, otherwise our own. */
  function keepGoing() {
    engine?.wake(160);
    if (!frame && !signal.aborted) frame = requestAnimationFrame(alone);
  }

  /** Runs beside the window, for as long as it is not drawing: before it is ready, or without WebGL. */
  function alone(nowMs: number) {
    frame = 0;
    if (engine && nowMs - last < 50 && scene.classList.contains('has-window')) {
      // The window has this. Look in again while the camera is still swinging.
      if (hop) keepGoing();
      return;
    }
    pose(nowMs);
    if (hop) keepGoing();
    else rest();
  }

  /** Standing still, when the window itself cannot say where things are. */
  function rest() {
    const id = view();
    if (handOver(id)) return;
    lower(0, 0);
    setFade(1);
    follow(engine?.showing.utcMs ?? skyNow(), id);
  }

  const director: Director = {
    frame: (id, w, h) => (expanded() ? paintingFrame(w, h, id) : rectOf(skylineOf(id))),
    pose,
    onPainting(painting, id) {
      if (expanded()) return;
      handOver(id);
      follow(engine!.showing.utcMs, id);
      // Looking up slides the painting down the window. The title goes with it.
      lower(painting.y - rectOf(skylineOf(id)).y, 0);
      setFade(painting.opacity);
    },
    change(swap, to) {
      if (expanded()) { queueMicrotask(swap); return; }
      hop?.swap?.();
      hop = { from: view(), to, since: performance.now(), swap };
      keepGoing();
    },
    cancel() {
      if (!hop) return;
      hop = null;
      lower(0, 0);
      setFade(1);
    },
  };

  /* ---- The sign that opens the controls ------------------------------------ */

  const peek = find<HTMLButtonElement>('[data-sky-peek]');
  const tools = find('[data-sky-tools-panel]');
  const setOpen = (open: boolean) => {
    root.classList.toggle('is-open', open);
    peek.setAttribute('aria-expanded', String(open));
  };
  peek.addEventListener('click', () => setOpen(!root.classList.contains('is-open')), { signal });
  document.addEventListener('pointerdown', (event) => {
    if (!expanded() && !peek.parentElement!.contains(event.target as Node)) setOpen(false);
  }, { capture: true, signal });
  // Ahead of the window's own Escape, which closes the tools first.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || expanded() || !tools.hidden || !root.classList.contains('is-open')) return;
    const inside = root.contains(document.activeElement);
    setOpen(false);
    if (inside) peek.focus();
  }, { capture: true, signal });

  /* ---- The day, dusk and night button ---------------------------------------- */

  function preview(mode: SkyMode) {
    if (!engine) return;
    if (mode === 'live') { engine.returnToLive(); return; }
    const midnight = skyNow() - 12 * 3600_000;
    engine.previewExactInstant(
      mode === 'paper' ? (nextSun(midnight, 20, true) + nextSun(nextSun(midnight, 20, true), 20, false)) / 2
        : nextSun(midnight, mode === 'golden' ? 2.5 : -16, false),
    );
  }

  let lastMode = getSavedSkyMode();
  addEventListener('tomfoolery:sky-change', (event) => {
    const { mode } = (event as CustomEvent<{ mode: SkyMode }>).detail;
    start();
    if (mode !== lastMode) { lastMode = mode; preview(mode); }
  }, { signal });

  let starting = false;
  function start() {
    if (engine || starting || signal.aborted) return;
    starting = true;
    const mount = (ui: SkyUiModule) => {
      starting = false;
      if (engine || signal.aborted) return;
      ui.initAllSkyWindows();
      engine = ui.skyEngineOf(root);
      if (!engine) return;
      if (lastMode !== 'live') preview(lastMode);
      engine.setDirector(director, DPR);
      rest();
      keepGoing();
    };
    if (loadedUi) {
      mount(loadedUi);
      return;
    }
    loadSkyUi().then(mount, () => { starting = false; });
  }

  const soon = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 200));
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true, signal });
  for (const type of ['pointerdown', 'keydown'] as const) addEventListener(type, start, { capture: true, passive: true, signal });

  /* ---- Starting ---------------------------------------------------------------- */

  measure();
  const resize = new ResizeObserver(() => {
    const before = height;
    measure();
    if (before !== height) engine?.wake(200);
    keepGoing();
  });
  resize.observe(scene);
  // Without the window drawing, nothing else moves the clock on.
  const tick = window.setInterval(rest, 15_000);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    clearInterval(tick);
    resize.disconnect();
    engine?.setDirector(null);
  });

  // Already mounted when you come back to the page.
  if (engine) { engine.setDirector(director, DPR); if (lastMode !== 'live') preview(lastMode); }
  rest();
  keepGoing();
}
