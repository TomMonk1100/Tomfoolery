/**
 * Serving: the cup slides along the wooden counter, one of the four cats comes
 * up behind it, looks, and says what it thinks. Then the photo. Loaded only when
 * a cup is served. With less motion asked for, everything is simply there and
 * waits for the button.
 */
import { drawCat, TROUPE, type Mood, type PoseName } from '../cats/draw';
import { DANCE, flipbook } from '../cats/stage';
import { playClick } from '../foley';
import type { Verdict } from './scoring';

/** The cat's one line, by how the cup came out. */
export const LINES: Record<Verdict['kind'], string> = {
  nailed: 'Oh. Oh, that is good.',
  close: 'Mm. Almost.',
  other: 'That is not what I ordered.',
  wild: 'I have seen puddles like that.',
  empty: 'You forgot the milk.',
  barely: 'Was that the milk?',
  flood: 'So it is my milk now.',
};

/** When each thing happens, in milliseconds. */
const POP = 620;
const REACT = 1650;
const DONE = 4400;

let turn = Math.floor(Math.random() * TROUPE.length);

export interface Counter {
  /** Put the scene away without going on to the photo. */
  stop(): void;
}

export function serveAtCounter(scene: HTMLElement, cup: HTMLCanvasElement, verdict: Verdict, done: () => void): Counter {
  const one = <T extends HTMLElement>(sel: string) => scene.querySelector<T>(sel)!;
  const seat = one('[data-latte-counter-cup]');
  const host = one('[data-latte-cat]');
  const line = one('[data-latte-cat-line]');
  const skip = one<HTMLButtonElement>('[data-latte-counter-skip]');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The next cat takes the next cup.
  const who = TROUPE[turn++ % TROUPE.length];
  const events = new AbortController();
  const timers: number[] = [];
  const moves: Animation[] = [];
  let boil = () => {};
  let over = false;

  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const move = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => moves.push(el.animate(frames, options));

  const wear = (poses: PoseName[], mood: Mood, ms: number) => {
    boil();
    const count = poses.length > 1 ? poses.length : 3;
    const frames = Array.from({ length: count }, (_, i) => drawCat(who, poses[i % poses.length], i + 3, mood));
    // A deadpan stare does not move at all.
    boil = flipbook(host, mood === 'flat' || still ? frames.slice(0, 1) : frames, ms);
  };

  const react = () => {
    const { stars, kind } = verdict;
    if (stars === 3) wear(still ? ['d1'] : DANCE, 'joy', 230);
    else wear(['tired'], stars === 2 ? 'tongue' : 'flat', 380);
    line.textContent = LINES[kind];
    line.classList.add('is-said');
    playClick();
    if (still) return;
    move(line, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { duration: 240, easing: 'cubic-bezier(0.3, 1.8, 0.5, 1)' });
    if (stars === 3) {
      move(host, [{ translate: '0 0', rotate: '0deg' }, { translate: '-6% -9%', rotate: '-6deg' }, { translate: '0 0', rotate: '0deg' }, { translate: '6% -9%', rotate: '6deg' }, { translate: '0 0', rotate: '0deg' }], { duration: 920, iterations: 3, easing: 'ease-in-out' });
    } else if (stars === 2) {
      move(host, [{ rotate: '0deg' }, { rotate: '-7deg', offset: 0.4 }, { rotate: '-7deg', offset: 0.8 }, { rotate: '0deg' }], { duration: 1600, easing: 'ease-in-out' });
    }
  };

  const stop = () => {
    if (over) return;
    over = true;
    events.abort();
    timers.forEach(clearTimeout);
    moves.forEach((m) => m.cancel());
    boil();
    scene.hidden = true;
    seat.replaceChildren();
    host.replaceChildren();
    line.textContent = '';
    line.classList.remove('is-said');
  };
  const finish = () => {
    if (over) return;
    stop();
    done();
  };

  seat.replaceChildren(cup);
  skip.textContent = still ? 'See the photo' : 'Skip';
  scene.hidden = false;
  scene.addEventListener('click', finish, { signal: events.signal });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    finish();
  }, { signal: events.signal });
  skip.focus({ preventScroll: true });

  if (still) react();
  else {
    move(seat, [{ translate: '-150% 0', rotate: '-50deg' }, { translate: '4% 0', rotate: '4deg', offset: 0.8 }, { translate: '0 0', rotate: '0deg' }], { duration: 760, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' });
    wear(['tired'], 'shy', 380);
    move(host, [{ translate: '0 105%' }, { translate: '0 0' }], { duration: 420, delay: POP, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)', fill: 'backwards' });
    // A long look down into the cup.
    later(() => move(host, [{ translate: '0 0', rotate: '0deg' }, { translate: '-4% 9%', rotate: '-8deg', offset: 0.4 }, { translate: '-4% 9%', rotate: '-8deg', offset: 0.75 }, { translate: '0 0', rotate: '0deg' }], { duration: REACT - POP - 420, easing: 'ease-in-out' }), POP + 420);
    later(react, REACT);
    later(finish, DONE);
  }
  return { stop };
}
