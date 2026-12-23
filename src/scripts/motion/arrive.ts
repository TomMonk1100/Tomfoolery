/**
 * Things that make an entrance as they are reached. Only what is still below the
 * window is held back (`is-waiting`, which the page's stylesheet hides), so
 * without a script or with reduced motion everything simply lies there.
 */
export interface Arrivals {
  /** Holds back whichever of these are below the window. */
  arm(elements: readonly HTMLElement[]): void;
  /** Lets everything be where it is. */
  reset(): void;
}

export function arrivals(enter: (element: HTMLElement, order: number) => void, signal: AbortSignal): Arrivals {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const waiting = new Set<HTMLElement>();
  const release = (element: HTMLElement) => {
    waiting.delete(element);
    seen.unobserve(element);
    element.classList.remove('is-waiting');
  };
  const seen = new IntersectionObserver((entries) => {
    entries
      .filter((entry) => entry.isIntersecting && waiting.has(entry.target as HTMLElement))
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
      .forEach((entry, order) => {
        const element = entry.target as HTMLElement;
        release(element);
        enter(element, order);
      });
  });
  const reset = () => [...waiting].forEach(release);

  still.addEventListener('change', () => { if (still.matches) reset(); }, { signal });
  addEventListener('beforeprint', reset, { signal });
  signal.addEventListener('abort', () => { reset(); seen.disconnect(); });

  return {
    reset,
    arm(elements) {
      if (still.matches) return;
      const below = elements.filter((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.top > innerHeight;
      });
      below.forEach((element) => {
        waiting.add(element);
        element.classList.add('is-waiting');
        seen.observe(element);
      });
    },
  };
}
