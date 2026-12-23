/** The sticker sheet: each one is slapped on as the sheet is reached, and peels up when tapped. */
import { arrivals } from './arrive';

export function mountPeel(root: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const spots = [...root.querySelectorAll<HTMLElement>('.stickers__sheet li')];

  const slaps = arrivals((spot, order) => {
    const sticker = spot.querySelector<HTMLElement>('img');
    if (!sticker) return;
    const turn = parseFloat(spot.style.getPropertyValue('--turn')) || 0;
    sticker.animate(
      [
        { opacity: 0, scale: '1.7', rotate: `${turn - 16}deg` },
        { opacity: 1, scale: '0.94 0.9', rotate: `${turn}deg`, offset: 0.65 },
        { opacity: 1, scale: '1.04', rotate: `${turn}deg`, offset: 0.83 },
        { opacity: 1, scale: '1', rotate: `${turn}deg` },
      ],
      { duration: 340, delay: order * 110, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'backwards' },
    );
  }, signal);
  slaps.arm(spots);

  // A tap peels it for a moment. Touching and holding never gets this far, so saving is untouched.
  let back = 0;
  root.addEventListener('click', (event) => {
    const spot = (event.target as HTMLElement).closest<HTMLElement>('.stickers__sheet li');
    if (!spot) return;
    spots.forEach((other) => other.classList.remove('is-peeled'));
    void spot.offsetWidth;
    spot.classList.add('is-peeled');
    clearTimeout(back);
    back = window.setTimeout(() => spot.classList.remove('is-peeled'), 1100);
  }, { signal });

  return () => { clearTimeout(back); controller.abort(); };
}
