/**
 * Drives the homepage. Scrolling moves the little red car along the road at the
 * bottom of the window, and the car's place on the road decides everything
 * else: the hour, the painting, the title, the sign in front of it. The Sky
 * Window asks for its pose at the start of every frame and that is when the
 * rest of the page moves too, so the letters never slip off their skyline.
 *
 * Without WebGL the same drive runs over still pictures. With reduced motion
 * there is no drive: the stops are laid out down the page, and only the first
 * one is live.
 */
import { getSavedSkyMode, type SkyMode } from '../atmosphere';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON, formatLocalTime } from '../sky/observer';
import { sunPosition } from '../sky/astro';
import type { DayPose, Director } from '../sunroom/sky/engine-v2';
import type { SceneViewId } from '../sunroom/sky/landmarks';
import { clamp, clamp01, lerp, smoothstep, wrap180, wrap360 } from '../sunroom/sky/types';
import { initAllSkyWindows, skyEngineOf } from '../sunroom/sky/ui-controller';
import { WINDOW_CENTERS, paintingFrame, type Painting } from '../sunroom/sky/windows';
import { STOPS, legAt, nextSun, shoot, timetable, type Here } from './hours';

type Rect = Pick<Painting, 'x' | 'y' | 'w' | 'h'>;

/** Everything at one stop that moves, and by how much more than the land does. */
interface Scenery {
  readonly el: HTMLElement;
  readonly skylines: readonly HTMLElement[];
  readonly front: readonly HTMLElement[];
}

const LAST = STOPS.length;
/** How long the camera takes to swing over to another place when the controls ask for one. */
const HOP_MS = 1500;
/** How far the land drops on the way, in window heights. */
const DROP = 1.15;
const DPR = 1.5;

const sunAltitude = (ms: number) => sunPosition(new Date(ms), BRECKENRIDGE_LAT, BRECKENRIDGE_LON).altitude;
const lightAt = (altitude: number) => (altitude < -4 ? 'night' : altitude <= 10 ? 'dusk' : 'day');

export function mountDay(day: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(selector: string) => day.querySelector<T>(selector)!;
  const stage = find('[data-day-stage]');
  const scene = find('[data-day-scene]');
  const road = find<HTMLInputElement>('#day-road');
  const lane = road.closest<HTMLElement>('.road')!;
  const clock = find('[data-day-clock]');
  const miles = [...day.querySelectorAll<HTMLAnchorElement>('[data-mile]')];
  const hours: Scenery[] = [...scene.querySelectorAll<HTMLElement>('[data-hour]')].map((el) => ({
    el,
    skylines: [...el.querySelectorAll<HTMLElement>('.skyline')],
    front: [...el.querySelectorAll<HTMLElement>('.hour__front, .sky-v2__chrome')],
  }));
  const [now] = hours;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  initAllSkyWindows();
  const engine = skyEngineOf(find('[data-sky-v2-root]'));
  const expanded = () => document.documentElement.classList.contains('is-sky-expanded');

  let height = 1;
  let start = 0;
  let range = 1;
  /** Where the car is and where the scroll wants it: 0 is now, 7 the last stop. */
  let p = 0;
  let target = 0;
  let stop = -1;
  let last = 0;
  let frame = 0;
  let times = timetable(Date.now());
  let first: Here = { view: 'town', weather: STOPS[0].weather, lookUp: 0 };
  let shownTime = '';
  let shownLight = '';
  /** The controls are taking us to another place, at the same hour. */
  let hop: { from: SceneViewId; since: number; swap: (() => void) | null } | null = null;
  let ride = 0;
  let idle = 0;
  let heading = 1;

  /* ---- Measuring --------------------------------------------------------- */

  const rects = new Map<HTMLElement, Rect>();
  const view = () => engine?.view ?? (now.el.dataset.view as SceneViewId | undefined) ?? 'town';
  const skylineOf = (id: SceneViewId) => now.skylines.find((el) => el.dataset.view === id) ?? now.skylines[0];
  const rectOf = (skyline: HTMLElement) => rects.get(skyline) ?? { x: 0, y: 0, w: 16, h: 9 };

  function measure() {
    if (expanded()) return;
    const box = scene.getBoundingClientRect();
    height = scene.clientHeight || 1;
    start = day.getBoundingClientRect().top + scrollY;
    range = Math.max(1, day.offsetHeight - stage.offsetHeight);
    for (const { skylines } of still.matches ? [now] : hours) {
      for (const el of skylines) {
        const a = el.getBoundingClientRect();
        rects.set(el, { x: a.left - box.left, y: a.top - box.top, w: a.width, h: a.height });
      }
    }
  }

  /* ---- Moving things ------------------------------------------------------ */

  /** Drops a stop's land by some pixels, with whatever stands on it and the sign in front. */
  function lower({ skylines, front }: Scenery, by: number, sink: number) {
    for (const el of skylines) {
      el.style.setProperty('--drop', `${by.toFixed(1)}px`);
      el.style.setProperty('--sink', sink.toFixed(3));
    }
    for (const el of front) el.style.translate = by ? `0 ${(by * 1.2).toFixed(1)}px` : '';
  }

  function arrive(next: number) {
    if (next === stop) return;
    if (stop >= 0) lower(hours[stop], 0, 0);
    stop = next;
    hours.forEach(({ el }, i) => el.classList.toggle('is-away', i !== next));
    miles.forEach((mile, i) => { if (i === next) mile.setAttribute('aria-current', 'true'); else mile.removeAttribute('aria-current'); });
    scene.dataset.at = hours[next].el.dataset.hour;
    hours[next].el.dispatchEvent(new CustomEvent('day:arrive', { bubbles: true }));
  }

  /** The still pictures stand in until the window has the painting. */
  function handOver(id: SceneViewId): boolean {
    const live = engine?.shows(id) ?? false;
    hours[stop].el.classList.toggle('is-live', live);
    scene.classList.toggle('has-window', live);
    return live;
  }

  function tell(utcMs: number) {
    const text = formatLocalTime(utcMs);
    if (text === shownTime) return;
    shownTime = text;
    clock.textContent = text;
    road.setAttribute('aria-valuetext', `${miles[Math.round(p)].title}, ${text}`);
    stage.style.setProperty('--beam', String(1 - smoothstep(-6, 3, sunAltitude(utcMs))));
  }

  function drive(place: number) {
    lane.style.setProperty('--along', (place / LAST).toFixed(4));
    if (document.activeElement !== road || Math.abs(Number(road.value) - place) > 0.5) road.value = String(place);
  }

  /** The first stop keeps to whatever the window's own controls are showing. */
  function follow(utcMs: number, id: SceneViewId) {
    now.el.dataset.view = id;
    const light = lightAt(sunAltitude(utcMs));
    if (light !== shownLight) {
      shownLight = light;
      for (const el of now.skylines) el.dataset.light = light;
    }
    tell(utcMs);
  }

  /* ---- One frame ---------------------------------------------------------- */

  function depart() {
    const showing = engine?.showing;
    times = timetable(showing?.utcMs ?? Date.now());
    first = { view: view(), weather: showing?.weather ?? first.weather, lookUp: showing?.lookUp ?? 0 };
  }

  /** Moves the car on, and says what the window should show. Null means it is up to the window. */
  function advance(nowMs: number): DayPose | null {
    if (still.matches || expanded()) return null;
    const dt = Math.min(64, Math.max(0, nowMs - last));
    last = nowMs;
    if (p === 0 && target > 0) depart();
    p += (target - p) * (1 - Math.exp(-dt / 80));
    if (Math.abs(target - p) < 0.0008) p = target;
    else keepGoing();
    drive(p);
    if (p === 0) return hop ? swing(nowMs) : null;
    if (hop) { hop.swap?.(); hop = null; }

    const leg = legAt(p);
    const shot = shoot(p, times, first);
    arrive(leg.stop);
    handOver(shot.view);
    const here = hours[leg.stop];
    // Leaving with the camera already tipped up: the land is out of sight, and stays there.
    const tipped = leg.stop === 0 ? first.lookUp : 0;
    const drop = (tipped + (1 - tipped) * leg.lift) * DROP * height;
    here.el.style.setProperty('--near', (p - leg.stop).toFixed(4));
    lower(here, drop, leg.sink);
    if (leg.stop === 0) follow(shot.utcMs, first.view);
    else tell(shot.utcMs);
    const skyline = leg.stop === 0 ? skylineOf(first.view) : here.skylines[0];
    return {
      ...shot,
      frame: rectOf(skyline),
      // There is no painting of the Moon in the window. Ours stands in front of a bare sky.
      drop: leg.stop === LAST ? DROP * height : drop,
    };
  }

  /** The camera swings up, over and down to the place the controls asked for. */
  function swing(nowMs: number): DayPose {
    const { from, since } = hop!;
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
    const yaw = WINDOW_CENTERS[from];
    if (t >= 1) hop = null;
    else keepGoing();
    follow(utcMs, id);
    handOver(id);
    lower(now, drop, clamp01((arrived ? 1 - t : t) / 0.32));
    return {
      view: id,
      utcMs,
      weather,
      lookUp: lift,
      yawDeg: wrap360(yaw + wrap180(WINDOW_CENTERS[view()] - yaw) * (arrived ? smoothstep(0, 1, t) : 0)),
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
      // The window has this. Look in again while there is still something moving.
      if (p !== target || hop) keepGoing();
      return;
    }
    advance(nowMs);
    if (p === 0 && !hop) rest();
    if (p !== target) keepGoing();
  }

  /** The first stop, standing still, when the window itself cannot say where things are. */
  function rest() {
    arrive(0);
    const id = view();
    if (handOver(id)) return;
    lower(now, 0, 0);
    follow(engine?.showing.utcMs ?? Date.now(), id);
  }

  const director: Director = {
    frame: (id, w, h) => (expanded() ? paintingFrame(w, h, id) : rectOf(skylineOf(id))),
    pose: advance,
    onPainting(painting, id) {
      if (expanded()) return;
      arrive(0);
      handOver(id);
      follow(engine!.showing.utcMs, id);
      // Looking up slides the painting down the window. The title goes with it.
      lower(now, painting.y - rectOf(skylineOf(id)).y, 0);
      for (const el of now.skylines) el.style.setProperty('--fade', painting.opacity.toFixed(3));
      now.el.style.setProperty('--near', '0');
    },
    change(swap) {
      if (p > 0 || expanded()) { queueMicrotask(swap); return; }
      hop?.swap?.();
      hop = { from: view(), since: performance.now(), swap };
      keepGoing();
    },
  };

  /* ---- The road ------------------------------------------------------------ */

  const placeOf = (i: number) => start + (i / LAST) * range;

  function stopRide() {
    cancelAnimationFrame(ride);
    ride = 0;
  }

  /** Drives to a stop, instead of jumping there. */
  function rideTo(place: number, ms?: number) {
    stopRide();
    const from = scrollY;
    const to = placeOf(place);
    const long = Math.abs(to - from) / (range / LAST);
    const total = ms ?? Math.min(4200, 1100 * long ** 0.7);
    if (total < 30) { scrollTo(0, to); return; }
    let began = 0;
    const go = (t: number) => {
      began ||= t;
      const u = clamp01((t - began) / total);
      scrollTo({ top: lerp(from, to, u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2), behavior: 'instant' });
      ride = u < 1 ? requestAnimationFrame(go) : 0;
    };
    ride = requestAnimationFrame(go);
  }

  /** Nobody should be left staring at an empty sky: after a pause, the drive finishes the hop it is on. */
  function settle() {
    if (ride || still.matches || expanded()) return;
    const { from, to, still: resting } = legAt(target);
    if (resting || from === to) return;
    const along = target - from;
    rideTo(along > (heading > 0 ? 0.36 : 0.64) ? to : from, 900);
  }

  function onScroll() {
    if (still.matches || expanded()) return;
    const next = clamp(((scrollY - start) / range) * LAST, 0, LAST);
    if (next === target) return;
    heading = Math.sign(next - target);
    target = next;
    clearTimeout(idle);
    idle = window.setTimeout(settle, 700);
    keepGoing();
  }

  function goTo(hash: string, instantly = false): boolean {
    const i = hours.findIndex(({ el }) => `#${el.dataset.hour}` === hash);
    if (i < 0 || still.matches) return false;
    if (instantly) scrollTo({ top: placeOf(i), behavior: 'instant' });
    else rideTo(i);
    return true;
  }

  day.addEventListener('click', (event) => {
    const mile = (event.target as Element).closest<HTMLAnchorElement>('[data-mile]');
    if (!mile || event.metaKey || event.ctrlKey || event.shiftKey || !goTo(mile.hash)) return;
    event.preventDefault();
    history.replaceState(history.state, '', mile.hash === '#now' ? location.pathname : mile.hash);
    // Tab carries on from the stop we are driving to.
    const title = document.getElementById(`${mile.hash.slice(1)}-title`);
    if (event.detail === 0) title?.focus({ preventScroll: true });
  }, { signal });

  road.addEventListener('input', () => {
    stopRide();
    scrollTo({ top: placeOf(road.valueAsNumber), behavior: 'instant' });
  }, { signal });
  road.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    rideTo(clamp((step > 0 ? Math.floor(target + 0.01) : Math.ceil(target - 0.01)) + step, 0, LAST));
  }, { signal });

  // Every stop can be reached with Tab. The one that gets the focus comes to you.
  scene.addEventListener('focusin', (event) => {
    if (still.matches || expanded()) return;
    const i = hours.findIndex(({ el }) => el.contains(event.target as Node));
    // Not rounded: a second Tab stops the ride part way, and it has to set off again.
    if (i >= 0 && Math.abs(target - i) > 0.01) rideTo(i);
  }, { signal });

  for (const type of ['wheel', 'touchstart', 'pointerdown']) addEventListener(type, stopRide, { passive: true, signal });
  addEventListener('keydown', (event) => { if (event.target !== road) stopRide(); }, { signal });
  addEventListener('scroll', onScroll, { passive: true, signal });
  addEventListener('hashchange', () => goTo(location.hash), { signal });

  /* ---- The day, dusk and night button ---------------------------------------- */

  function preview(mode: SkyMode) {
    if (!engine) return;
    if (mode === 'live') { engine.returnToLive(); return; }
    const midnight = Date.now() - 12 * 3600_000;
    engine.previewExactInstant(
      mode === 'paper' ? (nextSun(midnight, 20, true) + nextSun(nextSun(midnight, 20, true), 20, false)) / 2
        : nextSun(midnight, mode === 'golden' ? 2.5 : -16, false),
    );
  }

  addEventListener('tomfoolery:sky-change', (event) => {
    const { mode } = (event as CustomEvent<{ mode: SkyMode }>).detail;
    if (mode !== lastMode) { lastMode = mode; preview(mode); }
  }, { signal });
  let lastMode = getSavedSkyMode();
  if (lastMode !== 'live') preview(lastMode);

  /* ---- Starting ---------------------------------------------------------------- */

  measure();
  // A turned or resized screen keeps its place on the road, not its pixel. The
  // resize event comes ahead of the scroll that the new height brings.
  let held: number | null = null;
  addEventListener('resize', () => { held ??= target; }, { signal });
  const resize = new ResizeObserver(() => {
    const before = height;
    const was = range;
    const at = held ?? target;
    held = null;
    measure();
    // Not from the last stop: that is also where you are once you are down in the footer.
    if (range !== was && at > 0 && at < LAST && !still.matches && !expanded()) {
      stopRide();
      scrollTo({ top: placeOf(at), behavior: 'instant' });
    }
    onScroll();
    if (before !== height) engine?.wake(200);
    keepGoing();
  });
  resize.observe(scene);
  resize.observe(day);
  still.addEventListener('change', () => { for (const hour of hours) lower(hour, 0, 0); p = target = 0; measure(); keepGoing(); }, { signal });
  signal.addEventListener('abort', () => {
    stopRide();
    cancelAnimationFrame(frame);
    clearTimeout(idle);
    resize.disconnect();
    engine?.setDirector(null);
  });

  if (!goTo(location.hash, true)) onScroll();
  p = target;
  if (p > 0) depart();
  arrive(legAt(p).stop);
  engine?.setDirector(director, DPR);
  keepGoing();

  // Parked, only the first two stops are fetched. The first sign of life gets the next
  // painting and the stills further down the road, and setting off gets the rest.
  const signs = ['scroll', 'pointermove', 'pointerdown', 'touchstart', 'keydown'];
  const unpark = () => {
    for (const type of signs) removeEventListener(type, unpark);
    day.classList.remove('is-parked');
    void engine?.preload('homestead');
  };
  for (const type of signs) addEventListener(type, unpark, { passive: true, signal });
  if (p > 0) unpark();
  addEventListener('scroll', () => {
    void engine?.preload('ranch').then(() => engine.preload('town')).then(() => engine.preload('bridge-study'));
  }, { once: true, passive: true, signal });
}
