/** Binders slide onto their planks, and the last one tips over against its neighbour. */
import { arrive } from './motion';

export function slideBooks(row: HTMLElement, signal: AbortSignal): void {
  const books = [...row.querySelectorAll<HTMLElement>('.spine')];
  const far = Math.min(520, row.clientWidth);
  arrive(row, books.map((el, i) => {
    const slide = 560 + i * 45;
    if (!el.classList.contains('is-leaning')) return { el, from: [{ translate: `${far}px 0` }], delay: i * 45, duration: slide, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' };
    // It comes in upright, stands a moment, then goes over and bounces.
    const total = slide + 900;
    return {
      el,
      from: [
        { translate: `${far}px 0`, rotate: '0deg', easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        { translate: '0 0', rotate: '0deg', offset: slide / total },
        { translate: '0 0', rotate: '0.8deg', offset: (slide + 300) / total, easing: 'cubic-bezier(0.6, 0, 1, 0.6)' },
        { translate: '0 0', rotate: '-9.5deg', offset: (slide + 620) / total },
        { translate: '0 0', rotate: '-6.5deg', offset: (slide + 760) / total },
        { translate: '0 0', rotate: '-8deg' },
      ],
      delay: i * 45,
      duration: total,
      easing: 'linear',
    };
  }), signal);
}
