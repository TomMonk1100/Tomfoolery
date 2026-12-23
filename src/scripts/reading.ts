/**
 * The table keeps your place. A pencil walks down the margin as you read, the
 * cup beside the page empties, and the sign to the next one nudges when you
 * reach it. With less motion asked for, everything stays where it was set.
 */
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function mountReading(root: HTMLElement, signal: AbortSignal): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const next = root.querySelector('.is-next');
  if (next) {
    const seen = new IntersectionObserver(([entry]) => next.classList.toggle('is-seen', entry.isIntersecting));
    seen.observe(next);
    signal.addEventListener('abort', () => seen.disconnect());
  }

  const paper = root.querySelector<HTMLElement>('[data-read]');
  if (!paper) return;
  const pencil = root.querySelector<HTMLElement>('[data-pencil]');
  const cup = root.querySelector<HTMLElement>('[data-cup]');
  root.dataset.reading = '';

  let frame = 0;
  const place = () => {
    frame = 0;
    const page = paper.getBoundingClientRect();
    const read = clamp((innerHeight * 0.55 - page.top) / page.height);
    if (pencil) pencil.style.translate = `0 ${Math.round(read * Math.max(0, page.height - pencil.offsetHeight))}px`;
    if (cup) {
      // Beside the page, the cup lasts as long as the reading does. Below it, it
      // is drunk as it comes up the screen.
      const box = cup.getBoundingClientRect();
      const beside = box.left >= page.right || box.right <= page.left;
      const drunk = beside ? read : clamp((innerHeight * 0.95 - box.top) / (innerHeight * 0.55));
      cup.style.setProperty('--drunk', drunk.toFixed(3));
    }
  };
  const ask = () => { frame ||= requestAnimationFrame(place); };
  addEventListener('scroll', ask, { passive: true, signal });
  addEventListener('resize', ask, { passive: true, signal });
  const grown = new ResizeObserver(ask);
  grown.observe(paper);
  signal.addEventListener('abort', () => { grown.disconnect(); cancelAnimationFrame(frame); });
  place();
}
