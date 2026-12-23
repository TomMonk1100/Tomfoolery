/** The gold off the cards shrinks into a sun over the lake, and the sun goes down. */
import { lerp } from '../sunroom/sky/types';
import { mountTrack, part, smooth, zoom, type Spot } from './track';

/** sunset.css times the title, the boats, the sign and the dark by the same clock. */
/** The stage comes to rest at p = 0.27. Until then the gold has to fill it, or its straight top edge shows. */
export const CUES = { form: [0, 0.3], gather: [0.2, 0.46], set: [0.52, 0.96] } as const;

/** Where the sun is. r is its radius, which starts out bigger than the window. */
export function sunAt(p: number, w: number, h: number): Spot {
  const tall = w / h < 0.8;
  const size = tall ? w * 0.23 : h * 0.19;
  const gather = smooth(part(p, CUES.gather));
  const down = smooth(part(p, CUES.set));
  const horizon = h * (tall ? 0.5 : 0.56);
  return {
    x: w * (tall ? 0.72 : 0.52),
    y: lerp(h * (tall ? 0.24 : 0.29), horizon + size * 0.72, down),
    r: zoom(Math.hypot(w, h) * 1.02, size, gather),
  };
}

export function mountSunset(root: HTMLElement, signal: AbortSignal): void {
  const stage = root.querySelector<HTMLElement>('[data-sunset-stage]')!;
  const burst = stage.querySelector<HTMLElement>('[data-sunset-burst]')!;
  let w = 1;
  let h = 1;
  mountTrack(root, stage, {
    lead: 0.5,
    measure(width, height) { w = width; h = height; },
    draw(p) {
      const { x, y, r } = sunAt(p, w, h);
      stage.style.setProperty('--sun-x', `${x.toFixed(1)}px`);
      stage.style.setProperty('--sun-y', `${y.toFixed(1)}px`);
      stage.style.setProperty('--sun-r', `${r.toFixed(1)}px`);
      stage.style.setProperty('--p', p.toFixed(4));
      // While the gold still fills the window the sun is already taking shape in it,
      // so the cards never leave behind a screen of nothing but rays.
      const size = sunAt(1, w, h).r;
      stage.style.setProperty('--form-r', `${Math.min(r, zoom(size * 0.3, size * 1.5, smooth(part(p, CUES.form)))).toFixed(1)}px`);
      // The burst covers everything. Once it is the size of the sun, the one in the sky takes over.
      const over = p < CUES.gather[1];
      stage.dataset.at = over ? 'burst' : 'sky';
      burst.style.clipPath = `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
    },
    clear() { for (const el of [stage, burst]) el.removeAttribute('style'); delete stage.dataset.at; },
  }, signal);
}
