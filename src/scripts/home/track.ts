/**
 * Runs a tall section with a sticky stage in it, like a camera on a track: how
 * far the page has been scrolled through the section (p, 0 to 1) decides
 * everything on the stage. The page scrolls as usual the whole time.
 */
import { clamp01, smoothstep } from '../sunroom/sky/types';

export interface Track {
  /** Looks up where things are. Runs before the first draw and after every change of size. */
  measure(w: number, h: number): void;
  draw(p: number): void;
  /** Puts everything back to how the stylesheet has it, for when the shot doesn't run. */
  clear(): void;
}

/** How far p is through a cue, 0 to 1. */
export const part = (p: number, [a, b]: readonly [number, number]) => clamp01((p - a) / (b - a));
export const smooth = (t: number) => smoothstep(0, 1, t);
/** Past the mark, then back to it. */
export const overshoot = (t: number, by = 1.7) => 1 + (by + 1) * (t - 1) ** 3 + by * (t - 1) ** 2;
/** From one size to another so that it looks like a steady approach. */
export const zoom = (from: number, to: number, t: number) => from * (to / from) ** t;

/** Something with a middle and a size. */
export interface Spot { readonly x: number; readonly y: number; readonly r: number }

/** Puts the point (cx, cy) of an element at a spot, scaled to it. Its transform-origin has to be that point too. */
export function place(el: HTMLElement, { x, y, r }: Spot, cx: number, cy: number, turn = 0): void {
  el.style.transform = `translate(${(x - cx).toFixed(2)}px, ${(y - cy).toFixed(2)}px) scale(${r.toFixed(4)}) rotate(${turn.toFixed(2)}deg)`;
}

/** Returns a function that measures and draws it all again. */
export function mountTrack(section: HTMLElement, stage: HTMLElement, track: Track, signal: AbortSignal): () => void {
  // The same line the stylesheets draw. A phone on its side is too low for a sticky stage.
  const still = matchMedia('(prefers-reduced-motion: reduce), not (min-height: 30rem)');
  let h = 1;
  let shown = -1;
  let last = 0;
  let frame = 0;

  const target = () => clamp01(-section.getBoundingClientRect().top / Math.max(1, section.offsetHeight - h));

  /** Close behind the scroll, so a clicky wheel still looks smooth. */
  function step(now: number) {
    frame = 0;
    if (still.matches) return;
    const to = target();
    if (to === shown) return;
    const dt = last ? Math.min(50, now - last) : 16;
    const next = shown < 0 ? to : shown + (to - shown) * (1 - Math.exp(-dt / 70));
    last = now;
    shown = Math.abs(to - next) < 0.0004 ? to : next;
    track.draw(shown);
    if (shown !== to) ask(); else last = 0;
  }
  function ask() { if (!frame && !signal.aborted) frame = requestAnimationFrame(step); }

  function reset() {
    if (still.matches) { track.clear(); return; }
    // Opened out to fill the window, the Sky Window has the stage to itself.
    if (document.documentElement.classList.contains('is-sky-expanded')) return;
    h = stage.clientHeight;
    section.classList.add('is-measuring');
    track.measure(stage.clientWidth, h);
    section.classList.remove('is-measuring');
    shown = -1;
    ask();
  }

  // A link further along is brought into view when Tab reaches it.
  stage.addEventListener('focusin', (event) => {
    const el = event.target as HTMLElement;
    if (still.matches || !el.matches(':focus-visible')) return;
    const at = Number(el.closest<HTMLElement>('[data-cue]')?.dataset.cue ?? 0);
    if (Math.abs(target() - at) > 0.09) scrollTo({ top: scrollY + section.getBoundingClientRect().top + at * (section.offsetHeight - h), behavior: 'instant' });
  }, { signal });

  // Unpacked ahead of time, so nothing is late to its own entrance.
  for (const img of stage.querySelectorAll<HTMLImageElement>('img[decoding="sync"]')) img.decode().catch(() => {});

  const resize = new ResizeObserver(reset);
  resize.observe(stage);
  void document.fonts.ready.then(() => { if (!signal.aborted) reset(); });
  addEventListener('scroll', ask, { passive: true, signal });
  still.addEventListener('change', reset, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); cancelAnimationFrame(frame); });
  return reset;
}
