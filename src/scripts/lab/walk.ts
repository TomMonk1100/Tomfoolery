/**
 * The walk up to the barn. Scrolling moves you across the pasture: everything
 * grows about the barn doorway, near things faster than far ones, until the
 * doors fill the window. Then they slide open and you are standing in the lab.
 *
 * The page works without any of this. The stylesheet only sets up the long
 * scroll when motion is welcome; otherwise the room simply follows the barn.
 */
const ARRIVE = 0.6;
const DOORS = [0.63, 0.93] as const;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

export interface WalkOptions {
  /** Called when the room goes in or out of sight behind the barn. */
  covered(hidden: boolean): void;
  /** Called the first time the doors are open. */
  arrived(): void;
  /** Called once as the user starts approaching the barn so room textures can warm up. */
  warm?(): void;
}

export function mountWalk(root: HTMLElement, options: WalkOptions, signal: AbortSignal): void {
  const stage = root.querySelector<HTMLElement>('[data-walk-stage]')!;
  const outside = root.querySelector<HTMLElement>('[data-walk-outside]')!;
  const frame = outside.querySelector<HTMLElement>('.place__frame')!;
  const doorway = outside.querySelector<HTMLElement>('[data-doorway]')!;
  const barn = outside.querySelector<HTMLElement>('[data-barn]')!;
  const layers = [...outside.querySelectorAll<HTMLElement>('[data-depth]')];
  const doors = root.querySelector<HTMLElement>('[data-walk-doors]')!;
  const inside = root.querySelector<HTMLElement>('[data-walk-inside]')!;
  const leaves = [...doors.querySelectorAll<HTMLElement>('[data-leaf]')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const walking = () => getComputedStyle(stage).position === 'sticky';

  let W = 0, H = 0, span = 1, fx = 0, fy = 0;
  const door = { x: 0, y: 0, w: 1 };
  let full = 1;
  let now = -1;
  let goal = 0;
  let raf = 0;
  let last = 0;
  let hidden: boolean | null = null;
  let arrived = false;
  let approaching = false;
  let warmed = false;
  const markApproaching = () => {
    if (approaching) return;
    approaching = true;
    root.classList.add('is-approaching');
  };
  const triggerWarm = () => {
    if (warmed) return;
    warmed = true;
    options.warm?.();
  };

  function measure() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    span = Math.max(1, root.offsetHeight - H);
    fx = frame.offsetLeft;
    fy = frame.offsetTop;
    /* The barn is laid out at twice its size so it stays sharp up close. */
    door.x = barn.offsetLeft + doorway.offsetLeft + doorway.offsetWidth / 2;
    door.y = barn.offsetTop + doorway.offsetTop + doorway.offsetHeight / 2;
    door.w = doorway.offsetWidth / 2;
    full = Math.max(W, (H * 16) / 9);
    for (const el of layers) el.style.transformOrigin = `${door.x - el.offsetLeft}px ${door.y - el.offsetTop}px`;
  }

  function paint(p: number) {
    if (p > 0.03) markApproaching();
    if (p > 0.12) triggerWarm();
    const w = clamp(p / ARRIVE);
    const o = smooth(clamp((p - DOORS[0]) / (DOORS[1] - DOORS[0])));
    const e = w * 0.72 + w * w * 0.28;
    const S = Math.exp(e * Math.log(full / door.w));
    const drift = smooth(w) ** 1.5;
    const step = Math.sin(e * 26) * 3 * Math.sin(w * Math.PI);
    const x = fx + door.x, y = fy + door.y;
    const cx = x + (W / 2 - x) * drift;
    const cy = y + (H / 2 - y) * drift + step;

    outside.style.visibility = w < 1 ? '' : 'hidden';
    if (w < 1) {
      for (const el of layers) {
        const depth = Number(el.dataset.depth);
        const scale = S ** depth * (el === barn ? 0.5 : 1);
        el.style.transform = `translate3d(${(cx - x).toFixed(2)}px,${(cy - y).toFixed(2)}px,0) scale(${scale.toFixed(4)})`;
        /* Things right in front of us slip out of view before they turn to mush. */
        if (depth >= 1.05) el.style.opacity = String(clamp(1 - (S - 2.4) / 2.2));
      }
    }
    doors.style.transform = `translate3d(${(cx - W / 2).toFixed(2)}px,${(cy - H / 2).toFixed(2)}px,0) scale(${(S * door.w / full).toFixed(4)})`;
    doors.style.opacity = String(clamp((S - 1.5) / 1.4));
    doors.style.visibility = o >= 1 || S < 1.5 ? 'hidden' : '';
    doors.style.setProperty('--open', o.toFixed(4));
    leaves.forEach((leaf, i) => { leaf.style.transform = `translate3d(${((i ? 1 : -1) * o * 101).toFixed(3)}%,0,0)`; });
    inside.style.transform = o >= 1 ? '' : `scale(${(1.16 - 0.16 * o).toFixed(4)})`;
    inside.style.setProperty('--dim', (1 - o).toFixed(3));

    const behind = p < ARRIVE;
    if (behind !== hidden) { hidden = behind; options.covered(behind); }
    if (o > 0.86 && !arrived) { arrived = true; options.arrived(); }
  }

  function target() { return clamp((scrollY - (root.getBoundingClientRect().top + scrollY)) / span); }

  function frameTick(t: number) {
    raf = 0;
    if (signal.aborted) return;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    now += (goal - now) * (1 - Math.exp(-dt * 13));
    if (Math.abs(goal - now) < 0.0004) now = goal;
    paint(now);
    if (now !== goal) raf = requestAnimationFrame(frameTick);
  }

  function follow() {
    if (!walking()) return;
    goal = target();
    if (now < 0) now = goal;
    if (!raf) { last = performance.now() - 16; raf = requestAnimationFrame(frameTick); }
  }

  let stroll = 0;
  const stop = () => { cancelAnimationFrame(stroll); stroll = 0; };

  function reset() {
    stop();
    cancelAnimationFrame(raf);
    raf = 0;
    if (walking()) {
      root.classList.add('is-walking');
      measure();
      goal = target();
      now = goal;
      paint(now);
    } else {
      root.classList.remove('is-walking');
      markApproaching();
      triggerWarm();
      for (const el of [...layers, ...leaves, doors, inside, outside]) {
        for (const name of ['transform', 'transform-origin', 'opacity', 'visibility', '--dim', '--open']) el.style.removeProperty(name);
      }
      options.covered(false);
      options.arrived();
    }
  }

  /* Tabbing or linking into the room brings you through the doors first. */
  const end = () => root.getBoundingClientRect().top + scrollY + span;
  inside.addEventListener('focusin', () => {
    markApproaching();
    triggerWarm();
    if (walking() && goal < 0.97) { scrollTo({ top: end(), behavior: 'instant' }); follow(); }
  }, { signal });

  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#inside"]')) {
    link.addEventListener('click', (e) => {
      markApproaching();
      triggerWarm();
      if (!walking() || still.matches) return;
      e.preventDefault();
      stop();
      const from = scrollY, to = end(), t0 = performance.now(), ms = 3400;
      const go = (t: number) => {
        const k = clamp((t - t0) / ms);
        scrollTo({ top: from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2), behavior: 'instant' });
        stroll = k < 1 ? requestAnimationFrame(go) : 0;
      };
      stroll = requestAnimationFrame(go);
      history.replaceState(history.state, '', '#inside');
    }, { signal });
  }
  for (const kind of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(kind, stop, { signal, passive: true });

  addEventListener('scroll', follow, { signal, passive: true });
  still.addEventListener('change', reset, { signal });
  let width = 0, height = 0;
  const ro = new ResizeObserver((_, observer) => {
    if (signal.aborted) return observer.disconnect();
    if (stage.clientWidth === width && stage.clientHeight === height) return;
    width = stage.clientWidth;
    height = stage.clientHeight;
    reset();
  });
  ro.observe(stage);
  signal.addEventListener('abort', () => { stop(); cancelAnimationFrame(raf); raf = 0; ro.disconnect(); });
  reset();
}
