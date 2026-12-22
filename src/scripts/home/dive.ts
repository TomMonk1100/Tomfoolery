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
import { clamp01, lerp, smoothstep } from '../sunroom/sky/types';

/** Where things are in the pictures, in their own pixels. */
const CUP = { w: 843, h: 681, x: 360, y: 340, rim: 330, flower: { x: 552, y: 191, r: 40 } } as const;
const BLOOM = { w: 691, x: 308, y: 440 } as const;
const PUP = { w: 732, h: 820, x: 613, y: 134 } as const;
/** One pixel of the bloom, in pixels of the drawing it was cut from. */
const BLOOM_IN_PUP = 0.27;

/** When each part of the shot happens. The anchors in Dive.astro use the same numbers. */
export const CUES = { leap: [0, 0.26], hold: [0.26, 0.42], push: [0.42, 0.62], bloom: [0.5, 0.63], flood: [0.61, 0.75], back: [0.68, 0.88], parade: [0.8, 0.97] } as const;

const part = (p: number, [a, b]: readonly [number, number]) => clamp01((p - a) / (b - a));
const smooth = (t: number) => smoothstep(0, 1, t);
/** Past the mark, then back to it. */
export const overshoot = (t: number, by = 1.7) => 1 + (by + 1) * (t - 1) ** 3 + by * (t - 1) ** 2;
const zoom = (from: number, to: number, t: number) => from * (to / from) ** t;

export interface Spot { readonly x: number; readonly y: number; readonly r: number }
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
export function shotAt(p: number, o: Spot, w: number, h: number): Shot {
  const tall = w / h < 0.8;
  const small = Math.min(w, h);
  const start = o.r / CUP.rim;
  const held = tall ? Math.min(w * 1.04, h * 0.49) / (2 * CUP.rim) : Math.max(w * 0.7, h * 1.1) / CUP.w;
  const at = tall ? { x: w * 0.5, y: h * 0.57 } : { x: w * 0.7, y: h * 0.57 };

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
  const height = tall ? Math.min(h * 0.42, (w * 0.8 * PUP.h) / PUP.w) : h * 0.7;
  const rest = height / PUP.h;
  const foot = tall ? h * 0.755 : h * 0.965;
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
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const find = <T extends HTMLElement>(selector: string) => dive.querySelector<T>(selector)!;
  const stage = find('[data-dive-stage]');
  const cup = find('[data-dive-cup]');
  const bloom = find('[data-dive-bloom]');
  const pink = find('[data-dive-pink]');
  const pup = find('[data-dive-pup]');
  const opening = find('[data-day]');

  let w = 1;
  let h = 1;
  let o: Spot = { x: 0, y: 0, r: 20 };
  let shown = -1;
  let last = 0;
  let frame = 0;

  /** Finds the letter to jump out of. The name moves with the shot, so it is put back to look. */
  function measure() {
    if (document.documentElement.classList.contains('is-sky-expanded')) return;
    w = stage.clientWidth;
    h = stage.clientHeight;
    dive.classList.add('is-measuring');
    const box = stage.getBoundingClientRect();
    const view = find('.day__now').dataset.view ?? 'town';
    const rounds = [...dive.querySelectorAll<HTMLElement>(`.skyline[data-view="${view}"] .skyline__words .o`)];
    const a = (rounds[1] ?? rounds[0])?.getBoundingClientRect();
    dive.classList.remove('is-measuring');
    if (a) o = { x: a.left - box.left + a.width / 2, y: a.top - box.top + a.height / 2, r: a.width / 2 };
    stage.style.setProperty('--ox', `${o.x.toFixed(1)}px`);
    stage.style.setProperty('--oy', `${o.y.toFixed(1)}px`);
  }

  const place = (el: HTMLElement, { x, y, r }: Spot, cx: number, cy: number, turn = 0) => {
    el.style.transform = `translate(${(x - cx).toFixed(2)}px, ${(y - cy).toFixed(2)}px) scale(${r.toFixed(4)}) rotate(${turn.toFixed(2)}deg)`;
  };

  function draw(p: number) {
    const shot = shotAt(p, o, w, h);
    place(cup, shot.cup, CUP.x, CUP.y, shot.cup.turn);
    place(bloom, shot.bloom, BLOOM.x, BLOOM.y, shot.bloom.turn);
    place(pup, shot.pup, PUP.x, PUP.y);
    cup.style.visibility = p > 0.004 && p < CUES.flood[1] ? 'visible' : 'hidden';
    bloom.style.visibility = p > CUES.bloom[0] && p < 0.72 ? 'visible' : 'hidden';
    pink.style.clipPath = p >= CUES.flood[1] ? 'none' : `circle(${shot.flood.toFixed(1)}px at ${shot.pup.x.toFixed(1)}px ${shot.pup.y.toFixed(1)}px)`;
    pink.style.visibility = shot.flood > 0 ? 'visible' : 'hidden';
    // Out of sight, the live sky stops drawing.
    opening.style.translate = p > CUES.flood[1] ? '-300vw 0' : '';
    for (const [name, cue] of [['--leap', CUES.leap], ['--parade', CUES.parade]] as const) stage.style.setProperty(name, part(p, cue).toFixed(4));
    stage.style.setProperty('--p', p.toFixed(4));
    stage.dataset.at = p < 0.17 ? 'town' : p < 0.47 ? 'cup' : p < 0.82 ? 'flower' : 'pup';
  }

  const target = () => clamp01(-dive.getBoundingClientRect().top / Math.max(1, dive.offsetHeight - h));

  /** Close behind the scroll, so a clicky wheel still looks smooth. */
  function step(now: number) {
    frame = 0;
    if (still.matches) return;
    const to = target();
    if (to === shown) return;
    const dt = last ? Math.min(50, now - last) : 16;
    const next = shown < 0 ? to : shown + (to - shown) * (1 - Math.exp(-dt / 70));
    last = now;
    shown = Math.abs(to - next) < 0.0004 ? to : next;
    draw(shown);
    if (shown !== to) ask(); else last = 0;
  }
  function ask() { if (!frame && !signal.aborted) frame = requestAnimationFrame(step); }

  function reset() {
    if (still.matches) {
      for (const el of [cup, bloom, pup, pink, opening]) el.removeAttribute('style');
      stage.removeAttribute('style');
      return;
    }
    measure();
    shown = -1;
    ask();
  }

  // A link further along the shot is brought into view when Tab reaches it.
  stage.addEventListener('focusin', (event) => {
    const el = event.target as HTMLElement;
    if (still.matches || !el.matches(':focus-visible')) return;
    const at = Number(el.closest<HTMLElement>('[data-cue]')?.dataset.cue ?? 0);
    if (Math.abs(target() - at) > 0.09) scrollTo({ top: scrollY + dive.getBoundingClientRect().top + at * (dive.offsetHeight - h), behavior: 'instant' });
  }, { signal });

  // Unpacked ahead of time, so nothing is late to its own entrance.
  for (const img of stage.querySelectorAll<HTMLImageElement>('img[decoding="sync"]')) img.decode().catch(() => {});

  const resize = new ResizeObserver(reset);
  resize.observe(stage);
  const swapped = new MutationObserver(reset);
  swapped.observe(find('.day__now'), { attributeFilter: ['data-view'] });
  void document.fonts.ready.then(() => { if (!signal.aborted) reset(); });
  addEventListener('scroll', ask, { passive: true, signal });
  still.addEventListener('change', reset, { signal });
  signal.addEventListener('abort', () => { resize.disconnect(); swapped.disconnect(); cancelAnimationFrame(frame); });
}
