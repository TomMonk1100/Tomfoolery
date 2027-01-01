/**
 * Motion for the inner pages: things that follow the scroll, and things that
 * arrive once. Both leave the page exactly as the stylesheet has it when they
 * are not running, so no script and reduced motion need nothing.
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

interface Follower {
  el: HTMLElement;
  draw: (box: DOMRect, view: number) => void;
  box?: DOMRect;
}

const pending = new Set<Follower>();
let sharedFrame = 0;

function flushFollowers() {
  sharedFrame = 0;
  const batch = [...pending];
  pending.clear();
  const view = document.documentElement.clientHeight;
  // Read all target boxes before running any write callbacks.
  for (const target of batch) target.box = target.el.getBoundingClientRect();
  for (const target of batch) target.draw(target.box!, view);
}

function scheduleFollower(target: Follower) {
  pending.add(target);
  sharedFrame ||= requestAnimationFrame(flushFollowers);
}

/**
 * Draws while `el` is near the window: once now, then once a frame as the page
 * scrolls. The things in `moving` are promoted only while it does.
 */
export function follow(el: HTMLElement, draw: (box: DOMRect, view: number) => void, signal: AbortSignal, moving: HTMLElement[] = []): void {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches) return;
  let near = false;
  let idle = 0;
  const target: Follower = { el, draw };
  const clearWillChange = () => { idle = 0; for (const part of moving) part.style.willChange = ''; };
  const ask = () => { if (near && !reduce.matches && !signal.aborted) scheduleFollower(target); };
  const scroll = () => {
    if (!near || reduce.matches) return;
    if (!idle) for (const part of moving) part.style.willChange = 'transform';
    clearTimeout(idle);
    idle = window.setTimeout(clearWillChange, 200);
    ask();
  };
  const seen = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    near = true;
    ask();
    near = entry.isIntersecting;
  }, { rootMargin: '20% 0px' });
  seen.observe(el);
  addEventListener('scroll', scroll, { passive: true, signal });
  addEventListener('resize', ask, { signal });
  reduce.addEventListener('change', () => {
    if (!reduce.matches) return;
    pending.delete(target);
    clearTimeout(idle);
    clearWillChange();
  }, { signal });
  signal.addEventListener('abort', () => {
    seen.disconnect();
    pending.delete(target);
    if (!pending.size && sharedFrame) { cancelAnimationFrame(sharedFrame); sharedFrame = 0; }
    clearTimeout(idle);
    clearWillChange();
  });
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
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finish = () => { seen.disconnect(); for (const move of moves) move.cancel(); };
  const cancelPaused = () => {
    seen.disconnect();
    for (const move of moves) if (move.playState === 'paused') move.cancel();
  };
  const go = () => { seen.disconnect(); for (const move of moves) if (move.playState === 'paused') move.play(); };
  const seen = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (entry?.isIntersecting) go();
  }, { rootMargin: '0px 0px -10% 0px' });
  seen.observe(trigger);
  trigger.addEventListener('focusin', finish, { once: true, signal });
  addEventListener('beforeprint', cancelPaused, { signal });
  reduce.addEventListener('change', () => { if (reduce.matches) cancelPaused(); }, { signal });
  signal.addEventListener('abort', finish);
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
