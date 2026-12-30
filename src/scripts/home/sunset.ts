/** The gold off the cards shrinks into a sun over the lake, and the sun goes down. */
import { lerp } from '../sunroom/sky/types';
import { mountTrack, part, smooth, zoom, type Spot } from './track';

/** sunset.css times the title, the boats, the sign and the dark by the same clock. */
/** The stage comes to rest at p = 0.27. Until then the gold has to fill it, or its straight top edge shows. */
export const CUES = { form: [0, 0.3], arc: [0.1, 0.44], gather: [0.2, 0.46], set: [0.52, 0.96] } as const;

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

/** The forming sun swings up to its place from low on the left. t runs 0 to 1. */
export function arcAt(t: number, to: Pick<Spot, 'x' | 'y'>, w: number, h: number): Pick<Spot, 'x' | 'y'> {
  const s = smooth(t);
  const bend = (a: number, b: number, c: number) => lerp(lerp(a, b, s), lerp(b, c, s), s);
  return { x: bend(w * 0.04, w * 0.1, to.x), y: bend(h * 0.82, to.y - h * 0.08, to.y) };
}

export function mountSunset(root: HTMLElement, signal: AbortSignal, onSky?: () => void): void {
  const stage = root.querySelector<HTMLElement>('[data-sunset-stage]')!;
  const burst = stage.querySelector<HTMLElement>('[data-sunset-burst]')!;
  const motes = [...burst.querySelectorAll<HTMLElement>('i')];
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
      stage.style.setProperty('--sun-s', (r / 120).toFixed(4));
      // While the gold still fills the window the sun is already taking shape in it,
      // so the cards never leave behind a screen of nothing but rays.
      const size = sunAt(1, w, h).r;
      const form = Math.min(r, zoom(size * 0.3, size * 1.5, smooth(part(p, CUES.form))));
      stage.style.setProperty('--form-r', `${form.toFixed(1)}px`);
      stage.style.setProperty('--form-s', (form / 120).toFixed(4));
      // It gets there along an arc, with a glow of dust where it has just been.
      const t = part(p, CUES.arc);
      const sun = arcAt(t, { x, y }, w, h);
      stage.style.setProperty('--form-x', `${sun.x.toFixed(1)}px`);
      stage.style.setProperty('--form-y', `${sun.y.toFixed(1)}px`);
      const fade = 1 - part(p, [CUES.arc[1] - 0.06, CUES.gather[1]]);
      motes.forEach((mote, i) => {
        const back = arcAt(Math.max(0, t - (i + 1) * 0.052), { x, y }, w, h);
        const jitter = (i % 2 ? 1 : -1) * size * 0.14;
        mote.style.translate = `${(back.x + jitter * 0.5).toFixed(1)}px ${(back.y + jitter).toFixed(1)}px`;
        mote.style.opacity = (t > 0 ? fade * (1 - i / (motes.length + 1)) : 0).toFixed(3);
      });
      // The burst covers everything. Once it is the size of the sun, the one in the sky takes over.
      const over = p < CUES.gather[1];
      const nextAt = over ? 'burst' : 'sky';
      if (stage.dataset.at !== nextAt) {
        stage.dataset.at = nextAt;
        if (nextAt === 'sky') onSky?.();
      }
      burst.style.clipPath = `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
    },
    clear() { for (const el of [stage, burst]) el.removeAttribute('style'); for (const mote of motes) mote.removeAttribute('style'); delete stage.dataset.at; },
  }, signal);
}
