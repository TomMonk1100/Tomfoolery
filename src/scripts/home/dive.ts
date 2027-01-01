/**
 * The top of the homepage is one long shot, run by the scroll: a latte jumps
 * out of the name, fills the window over downtown, and the camera goes in after
 * the flower in the foam. The flower blooms into the one Tom drew, the window
 * turns pink, and the camera backs out to Tom's drawing holding it.
 *
 * The page scrolls as usual the whole time. The stage is sticky, and this turns
 * how far it has been scrolled (p, 0 to 1) into where everything is. It never
 * scrolls anything itself, except to bring a link you Tab to into view.
 */
import { lerp } from '../sunroom/sky/types';
import { mountTrack, overshoot, part, place, smooth, zoom, type Spot } from './track';

/** Where things are in the pictures, in their own pixels. */
const CUP = { w: 843, h: 681, x: 360, y: 340, rim: 330, flower: { x: 552, y: 191, r: 40 } } as const;
const BLOOM = { w: 691, x: 308, y: 440 } as const;
const PUP = { w: 732, h: 820, x: 613, y: 134 } as const;
/** One pixel of the bloom, in pixels of the drawing it was cut from. */
const BLOOM_IN_PUP = 0.27;

/** When each part of the shot happens. The anchors in Dive.astro use the same numbers. */
export const CUES = { leap: [0, 0.26], hold: [0.26, 0.42], push: [0.42, 0.62], bloom: [0.5, 0.63], flood: [0.61, 0.75], back: [0.68, 0.88], parade: [0.78, 0.93] } as const;

export interface Shot {
  /** Middle of the cup, its size and turn. */
  readonly cup: Spot & { readonly turn: number };
  readonly bloom: Spot & { readonly turn: number };
  /** The flower in the drawing: the drawing is placed by it. */
  readonly pup: Spot;
  /** How far the pink has spread, in pixels from the flower. */
  readonly flood: number;
}

/**
 * @param o  the round letter the cup jumps out of
 * @param w  how wide the window is
 * @param h  how tall
 */
/**
 * `bar` is how much of the bottom a phone browser's own bar can cover.
 * `clear` is where "Good morning" ends on a wide window: the cup stays right of it.
 */
export function shotAt(p: number, o: Spot, w: number, h: number, bar = 0, clear = 0): Shot {
  const tall = w / h < 0.8;
  const small = Math.min(w, h);
  const start = o.r / CUP.rim;
  let held = tall ? Math.min(w * 1.04, h * 0.49) / (2 * CUP.rim) : Math.max(w * 0.7, h * 1.1) / CUP.w;
  const at = tall ? { x: w * 0.5, y: h * 0.57 } : { x: w * 0.72, y: h * 0.57 };
  if (!tall && clear) {
    // The cup swells a little while it is held, and has to clear the words even then.
    const rim = CUP.rim * 1.07;
    const left = clear + w * 0.02;
    at.x = Math.min(w * 0.78, Math.max(at.x, left + rim * held));
    held = Math.min(held, (at.x - left) / rim);
  }

  const leap = part(p, CUES.leap);
  const push = smooth(part(p, CUES.push));
  const jump = smooth(leap);
  const grown = zoom(start, held, jump) * (1 + 0.07 * part(p, CUES.hold));
  const turn = (1 - overshoot(smooth(leap), 0.9)) * -340;
  const arc = Math.sin(Math.PI * jump) * h * -0.1;
  const middle = { x: lerp(o.x, at.x, jump), y: lerp(o.y, at.y, jump) + arc };

  // Going in: the flower in the foam slides to the middle of the window as it grows.
  const closest = (small * 0.34) / CUP.flower.r;
  const scale = zoom(grown, closest, push);
  const off = { x: CUP.flower.x - CUP.x, y: CUP.flower.y - CUP.y };
  const eye = { x: w / 2, y: h * 0.47 };
  const near = push > 0 ? (1 / grown - 1 / scale) / (1 / grown - 1 / closest) : 0;
  const flower = { x: lerp(middle.x + off.x * grown, eye.x, near), y: lerp(middle.y + off.y * grown, eye.y, near) };
  const cup = push > 0
    ? { x: flower.x - off.x * scale, y: flower.y - off.y * scale, r: scale, turn }
    : { ...middle, r: scale, turn };

  // Backing out: the same flower shrinks into the paw that holds it.
  const back = smooth(part(p, CUES.back));
  const big = (small * 0.68) / BLOOM.w / BLOOM_IN_PUP;
  const height = tall ? Math.min((h - bar) * 0.42, (w * 0.8 * PUP.h) / PUP.w) : h * 0.7;
  const rest = height / PUP.h;
  const foot = tall ? (h - bar) * 0.755 : h * 0.965;
  const left = w * (tall ? 0.5 : 0.52) - (PUP.w * rest) / 2;
  const out = { x: left + PUP.x * rest, y: foot - (PUP.h - PUP.y) * rest };
  const pup = { r: zoom(big, rest, back), x: lerp(eye.x, out.x, back), y: lerp(eye.y, out.y, back) };

  const open = part(p, CUES.bloom);
  const bloom = {
    x: p < CUES.flood[0] ? flower.x : pup.x,
    y: p < CUES.flood[0] ? flower.y : pup.y,
    r: Math.max(0, overshoot(open, 1.4)) * (p < CUES.flood[0] ? Math.min(big, (scale * CUP.flower.r * 2) / BLOOM.w / BLOOM_IN_PUP) : pup.r) * BLOOM_IN_PUP,
    turn: (1 - smooth(open)) * -200,
  };
  return { cup, bloom, pup, flood: part(p, CUES.flood) ** 2 * Math.hypot(w, h) * 1.02 };
}

export function mountDive(dive: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(selector: string) => dive.querySelector<T>(selector)!;
  const stage = find('[data-dive-stage]');
  const cup = find('[data-dive-cup]');
  const bloom = find('[data-dive-bloom]');
  const pink = find('[data-dive-pink]');
  const pup = find('[data-dive-pup]');
  const opening = find('[data-day]');

  let w = 1;
  let h = 1;
  let bar = 0;
  let clear = 0;
  let o: Spot = { x: 0, y: 0, r: 20 };

  const reset = mountTrack(dive, stage, {
    /** Finds the letter to jump out of. The name moves with the shot; .is-measuring puts it back. */
    measure(width, height) {
      w = width;
      h = height;
      bar = parseFloat(getComputedStyle(stage).getPropertyValue('--bar')) || 0;
      const words = find<HTMLElement>('.pour__title');
      clear = words.offsetLeft + words.offsetWidth;
      const box = stage.getBoundingClientRect();
      const view = find('.day__now').dataset.view ?? 'town';
      const rounds = [...dive.querySelectorAll<HTMLElement>(`.skyline[data-view="${view}"] .skyline__words .o`)];
      const a = (rounds[1] ?? rounds[0])?.getBoundingClientRect();
      if (a) o = { x: a.left - box.left + a.width / 2, y: a.top - box.top + a.height / 2, r: a.width / 2 };
      stage.style.setProperty('--ox', `${o.x.toFixed(1)}px`);
    },
    draw(p) {
      if (p > 0.001) warm();
      const shot = shotAt(p, o, w, h, bar, clear);
      place(cup, shot.cup, CUP.x, CUP.y, shot.cup.turn);
      place(bloom, shot.bloom, BLOOM.x, BLOOM.y, shot.bloom.turn);
      place(pup, shot.pup, PUP.x, PUP.y);
      cup.style.visibility = p > 0.004 && p < CUES.flood[1] ? 'visible' : 'hidden';
      bloom.style.visibility = p > CUES.bloom[0] && p < 0.72 ? 'visible' : 'hidden';
      pink.style.clipPath = p >= CUES.flood[1] ? 'none' : `circle(${shot.flood.toFixed(1)}px at ${shot.pup.x.toFixed(1)}px ${shot.pup.y.toFixed(1)}px)`;
      // Out of sight, the live sky stops drawing. Never apply translate while expanded or fixed positioning breaks.
      opening.style.translate =
        p > CUES.flood[1] && !document.documentElement.classList.contains('is-sky-expanded')
          ? '-300vw 0'
          : '';
      for (const [name, cue] of [['--leap', CUES.leap], ['--parade', CUES.parade]] as const) stage.style.setProperty(name, part(p, cue).toFixed(4));
      stage.style.setProperty('--p', p.toFixed(4));
      stage.dataset.at = p < 0.17 ? 'town' : p < 0.47 ? 'cup' : p < 0.82 ? 'flower' : 'pup';
    },
    clear() {
      for (const el of [cup, bloom, pup, pink, opening, stage]) el.removeAttribute('style');
    },
  }, signal);

  const dayNow = find('.day__now');
  let lastView = dayNow.dataset.view ?? '';
  const swapped = new MutationObserver(() => {
    const nextView = dayNow.dataset.view ?? '';
    if (nextView === lastView) return;
    lastView = nextView;
    reset();
  });
  swapped.observe(dayNow, { attributeFilter: ['data-view'] });
  signal.addEventListener('abort', () => swapped.disconnect());

  // Warm below-fold Dive cutouts on first interaction or dive scroll so initial load stays lean without blank frames later.
  let warmed = false;
  const warm = () => {
    if (warmed || signal.aborted) return;
    warmed = true;
    dive.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => {
      img.loading = 'eager';
      if (!img.complete) img.decode().catch(() => {});
    });
  };
  for (const kind of ['scroll', 'wheel', 'touchstart', 'keydown'] as const) {
    window.addEventListener(kind, warm, { once: true, passive: true, signal });
  }
}
