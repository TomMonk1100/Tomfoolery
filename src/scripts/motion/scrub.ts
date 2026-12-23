/**
 * Motion that follows the hand on a painted opening: p is 0 with the scene at
 * the top of the window and 1 once `over` of its height has gone past. It runs
 * backwards on the way up. Nothing is drawn with reduced motion.
 */
export interface Scrub {
  draw(p: number): void;
  /** Called as it starts and stops moving, for will-change. */
  moving?(on: boolean): void;
  /** Puts everything back as the stylesheet has it. */
  clear(): void;
}

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
/** How far p is from a to b, eased at both ends. */
export const ease = (p: number, a = 0, b = 1) => {
  const t = clamp01((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function scrub(scene: HTMLElement, over: number, shot: Scrub, signal: AbortSignal): void {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let shown = 0;
  let last = 0;
  let near = true;
  let moving = false;

  const target = () => clamp01(-scene.getBoundingClientRect().top / Math.max(1, scene.offsetHeight * over));
  const settle = (on: boolean) => {
    if (on !== moving) shot.moving?.((moving = on));
  };

  function step(now: number) {
    frame = 0;
    if (still.matches || signal.aborted) return;
    const to = target();
    // Close behind the scroll, so a clicky wheel still looks smooth.
    const dt = last ? Math.min(50, now - last) : 16;
    let next = shown + (to - shown) * (1 - Math.exp(-dt / 70));
    if (Math.abs(to - next) < 0.001) next = to;
    if (next !== shown) {
      settle(next !== to);
      shot.draw((shown = next));
    }
    if (shown !== to) { last = now; ask(); } else { last = 0; settle(false); }
  }
  function ask() { if (!frame && near && !signal.aborted) frame = requestAnimationFrame(step); }

  const seen = new IntersectionObserver((entries) => {
    near = entries[entries.length - 1].isIntersecting;
    if (near) ask();
    // Left in one jump: finish where it would have ended up.
    else if (!still.matches) { shown = target(); shot.draw(shown); settle(false); }
  });
  seen.observe(scene);
  addEventListener('scroll', ask, { passive: true, signal });
  addEventListener('resize', ask, { signal });
  still.addEventListener('change', () => {
    shown = 0;
    if (still.matches) { shot.clear(); settle(false); } else ask();
  }, { signal });
  signal.addEventListener('abort', () => { seen.disconnect(); cancelAnimationFrame(frame); });
}
