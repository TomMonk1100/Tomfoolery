/**
 * Motion for the inner pages: things that follow the scroll, and things that
 * arrive once. Both leave the page exactly as the stylesheet has it when they
 * are not running, so no script and reduced motion need nothing.
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Draws while `el` is near the window: once now, then once a frame as the page
 * scrolls. The things in `moving` are promoted only while it does.
 */
export function follow(el: HTMLElement, draw: (box: DOMRect, view: number) => void, signal: AbortSignal, moving: HTMLElement[] = []): void {
  if (still()) return;
  let near = false;
  let frame = 0;
  let idle = 0;
  const run = () => {
    frame = 0;
    draw(el.getBoundingClientRect(), document.documentElement.clientHeight);
  };
  const ask = () => { if (near && !signal.aborted) frame ||= requestAnimationFrame(run); };
  const scroll = () => {
    if (!near) return;
    if (!idle) for (const part of moving) part.style.willChange = 'transform';
    clearTimeout(idle);
    idle = window.setTimeout(() => { idle = 0; for (const part of moving) part.style.willChange = ''; }, 200);
    ask();
  };
  const seen = new IntersectionObserver(([entry]) => {
    near = true;
    ask();
    near = entry.isIntersecting;
  }, { rootMargin: '20% 0px' });
  seen.observe(el);
  addEventListener('scroll', scroll, { passive: true, signal });
  addEventListener('resize', ask, { signal });
  signal.addEventListener('abort', () => { seen.disconnect(); cancelAnimationFrame(frame); clearTimeout(idle); });
}

export interface Entrance { el: Element; from: Keyframe[]; delay?: number; duration?: number; easing?: string }

/**
 * Holds each part in its first pose until `trigger` comes into the window, then
 * lets it go to where the stylesheet has it. Anything already scrolled past is
 * left alone, and tabbing into the trigger finishes it at once.
 */
export function arrive(trigger: Element, parts: Entrance[], signal: AbortSignal): void {
  if (still() || !parts.length || trigger.getBoundingClientRect().bottom < 0) return;
  const moves = parts.map(({ el, from, delay = 0, duration = 620, easing = 'cubic-bezier(0.3, 1.25, 0.5, 1)' }) => {
    // One keyframe is the start; the end is wherever the element already belongs.
    const keys = from.length === 1 ? [{ ...from[0], offset: 0 }] : from;
    const move = el.animate(keys, { duration, delay, easing, fill: 'backwards' });
    move.pause();
    return move;
  });
  const go = () => { seen.disconnect(); for (const move of moves) if (move.playState === 'paused') move.play(); };
  const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) go(); }, { rootMargin: '0px 0px -10% 0px' });
  seen.observe(trigger);
  trigger.addEventListener('focusin', () => { seen.disconnect(); for (const move of moves) move.cancel(); }, { once: true, signal });
  signal.addEventListener('abort', () => { seen.disconnect(); for (const move of moves) move.cancel(); });
}

/** Sets a page's motion up each time the page is shown, and takes it down on the way out. */
export function onPage(selector: string, mount: (root: HTMLElement, signal: AbortSignal) => void): void {
  let page: AbortController | undefined;
  document.addEventListener('astro:before-swap', () => page?.abort());
  document.addEventListener('astro:page-load', () => {
    page?.abort();
    const root = document.querySelector<HTMLElement>(selector);
    if (!root) return;
    page = new AbortController();
    mount(root, page.signal);
  });
}
