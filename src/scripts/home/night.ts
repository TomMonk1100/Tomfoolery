/**
 * From Pip's barn to the Moon in one shot. The experiments that fly out of the
 * hayloft, the ranch, the stars and the Moon are moved by night.css, from the
 * numbers set here. The ship and the Earth it leaves behind are placed here.
 */
import { lerp } from '../sunroom/sky/types';
import { mountTrack, overshoot, part, place, smooth, zoom, type Spot } from './track';

const SHIP = { w: 502, h: 653, foot: 640 } as const;
const EARTH = 480;
/** The middle of the hayloft window, as fractions of the picture of the barn. */
const LOFT = { x: 0.427, y: 0.556 } as const;

export const CUES = { burst: [0.02, 0.32], away: [0.38, 0.48], launch: [0.4, 0.57], leave: [0.48, 0.66], moon: [0.66, 0.8], land: [0.7, 0.86], settle: [0.83, 0.91] } as const;

export interface Flight {
  /** The foot of the ship, its scale and how it leans. */
  readonly ship: Spot & { readonly turn: number };
  readonly flame: number;
  readonly earth: Spot;
}

/** @param loft  where the hayloft is in the window */
export function flightAt(p: number, loft: Pick<Spot, 'x' | 'y'>, w: number, h: number): Flight {
  const tall = w / h < 0.8;
  const size = (tall ? h * 0.21 : h * 0.36) / SHIP.h;
  // Clear of the sign, which fills the bottom of a phone and the right of a tablet.
  const rest = !tall ? { x: w * 0.5, y: h * 0.92 } : w > 640 ? { x: w * 0.27, y: h * 0.9 } : { x: w * 0.6, y: Math.min(h * 0.7, h - 232) };
  const mid = { x: w * 0.5, y: h * 0.74 };
  const high = { x: w * (tall ? 0.42 : 0.4), y: h * 0.5 };

  const launch = part(p, CUES.launch);
  const cruise = smooth(part(p, [CUES.launch[1], CUES.land[0]]));
  const land = part(p, CUES.land);
  const down = 1 - (1 - smooth(land)) ** 1.6;
  const out = smooth(launch);
  const from = { x: lerp(mid.x, high.x, cruise), y: lerp(mid.y, high.y, cruise) };
  const x = lerp(lerp(loft.x, from.x, out), rest.x, down);
  const y = lerp(lerp(loft.y, from.y, out), rest.y, down);

  const leave = smooth(part(p, [CUES.leave[0], CUES.moon[1]]));
  const globe = tall ? w * 0.42 : h * 0.3;
  return {
    ship: {
      x, y,
      r: zoom(size * 0.05, size * 1.3, overshoot(out, 0.5)) * lerp(1, 1 / 1.3, smooth(part(p, [CUES.launch[1], CUES.moon[1]]))),
      turn: (1 - out) * -38 + Math.sin(cruise * Math.PI) * -13 + Math.sin(land * Math.PI) * 9,
    },
    // Out as the feet touch: the ease has the ship all but down well before the cue ends.
    flame: p > CUES.launch[0] ? 1 - part(p, [CUES.land[1] - 0.05, CUES.land[1] - 0.02]) : 0,
    earth: {
      x: lerp(w * 0.5, w * (tall ? 0.76 : 0.84), leave),
      y: lerp(h * 1.95, h * (tall ? 0.21 : 0.27), leave),
      r: zoom(h * 1.5, globe, leave) / EARTH,
    },
  };
}

export function mountNight(root: HTMLElement, signal: AbortSignal): void {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const stage = find('[data-night-stage]');
  const ship = find('[data-night-ship]');
  const earth = find('[data-night-earth]');
  const barn = find('[data-night-barn]');
  const pip = find('[data-hour="up-too-late"]');
  let w = 1;
  let h = 1;
  let loft = { x: 0, y: 0 };
  let met = false;
  let landed = false;
  let unwink = 0;
  /** One eye and a tongue, for a beat. */
  const wink = () => {
    ship.classList.add('is-wink');
    clearTimeout(unwink);
    unwink = window.setTimeout(() => ship.classList.remove('is-wink'), 2200);
  };
  (ship as HTMLButtonElement).disabled = false;
  ship.addEventListener('click', () => {
    ship.classList.remove('is-hop');
    void ship.offsetWidth;
    ship.classList.add('is-hop');
    wink();
  }, { signal });
  signal.addEventListener('abort', () => clearTimeout(unwink));

  mountTrack(root, stage, {
    measure(width, height) {
      w = width;
      h = height;
      const box = stage.getBoundingClientRect();
      const a = barn.getBoundingClientRect();
      loft = { x: a.left - box.left + a.width * LOFT.x, y: a.top - box.top + a.height * LOFT.y };
      stage.style.setProperty('--loft-x', `${loft.x.toFixed(1)}px`);
      stage.style.setProperty('--loft-y', `${loft.y.toFixed(1)}px`);
    },
    draw(p) {
      const flight = flightAt(p, loft, w, h);
      place(ship, flight.ship, SHIP.w / 2, SHIP.foot, flight.ship.turn);
      ship.style.visibility = p > CUES.launch[0] ? 'visible' : 'hidden';
      ship.style.setProperty('--flame', flight.flame.toFixed(3));
      ship.classList.toggle('is-burning', flight.flame > 0);
      place(earth, flight.earth, EARTH / 2, EARTH / 2, p * 90 - 90);
      earth.style.visibility = p > CUES.leave[0] ? 'visible' : 'hidden';
      const down = p >= CUES.land[1] - 0.03;
      if (down && !landed) wink();
      landed = down;
      stage.style.setProperty('--p', p.toFixed(4));
      for (const name of ['burst', 'away', 'leave', 'moon', 'settle'] as const) stage.style.setProperty(`--${name}`, part(p, CUES[name]).toFixed(4));
      stage.dataset.at = p < CUES.leave[0] ? 'ranch' : p < CUES.moon[1] ? 'sky' : 'moon';
      if (p > 0 && !met) { met = true; pip.dispatchEvent(new Event('day:arrive')); }
    },
    clear() { for (const el of [stage, ship, earth]) el.removeAttribute('style'); ship.classList.remove('is-burning'); delete stage.dataset.at; },
  }, signal);
}
