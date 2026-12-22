/**
 * Tells every [data-scroll] scene on the homepage where it is in the window:
 *   --in   0 when its top edge comes into the window, 1 once it has settled
 *   --q    0 when its top edge comes in, 1 when its bottom edge does
 *   --out  0 until its top edge leaves the window, 1 when all of it has gone
 * The stylesheets move things with these, so motion follows the hand: it stops
 * when the scroll stops and runs backwards on the way up. Nothing in here ever
 * scrolls the page. Without a script or with reduced motion neither is set, so
 * write them as var(--in, 1) and var(--out, 0): settled is the default.
 */
export interface Travel { readonly in: number; readonly out: number }

/** How far up the window a scene's top edge has to come before it has settled. */
const SETTLED = 0.4;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * @param top     the scene's top edge, from the top of the window
 * @param height  how tall the scene is
 * @param rest    where the top edge is before any scrolling
 * @param view    how tall the window is
 */
export function travel(top: number, height: number, rest: number, view: number): Travel {
  // A scene that is already showing when the page opens starts its move from there.
  const from = Math.min(view, rest);
  const to = from * SETTLED;
  return { in: from <= 0 ? 1 : clamp01((from - top) / (from - to)), out: clamp01(-top / Math.max(1, height)) };
}

/** From the scene's top edge meeting the bottom of the window, to its bottom edge getting there. */
export const passage = (top: number, height: number, view: number) => clamp01((view - top) / Math.max(1, height));

export function mountScroll(root: HTMLElement, signal: AbortSignal): void {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const scenes = [...root.querySelectorAll<HTMLElement>('[data-scroll]')];
  const near = new Set<HTMLElement>();
  let frame = 0;

  function update() {
    frame = 0;
    if (still.matches) return;
    const view = document.documentElement.clientHeight;
    // Read everything first, then write.
    const moves = [...near].map((el) => {
      const { top, height } = el.getBoundingClientRect();
      return { el, ...travel(top, height, top + scrollY, view), q: passage(top, height, view) };
    });
    for (const move of moves) {
      move.el.style.setProperty('--in', move.in.toFixed(4));
      move.el.style.setProperty('--out', move.out.toFixed(4));
      move.el.style.setProperty('--q', move.q.toFixed(4));
    }
  }
  const ask = () => { frame ||= requestAnimationFrame(update); };

  // One window either side is enough. A scene that has just left gets one last update.
  const seen = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) near.add(target as HTMLElement);
      else { near.add(target as HTMLElement); update(); near.delete(target as HTMLElement); }
      target.classList.toggle('is-near', isIntersecting);
    }
    ask();
  }, { rootMargin: '60% 0px' });
  for (const el of scenes) seen.observe(el);

  addEventListener('scroll', ask, { passive: true, signal });
  addEventListener('resize', ask, { signal });
  still.addEventListener('change', () => {
    for (const { style } of scenes) { style.removeProperty('--in'); style.removeProperty('--out'); style.removeProperty('--q'); }
    ask();
  }, { signal });
  signal.addEventListener('abort', () => { seen.disconnect(); cancelAnimationFrame(frame); });
}
