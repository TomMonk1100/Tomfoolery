/**
 * Serving: the cup slides along the wooden counter, one of the four cats comes
 * up behind it, looks, and says what it thinks. Then the photo. Loaded only when
 * a cup is served. With less motion asked for, everything is simply there and
 * waits for the button.
 */
import { cat, TROUPE, type CatName, type Mood, type Pose } from '../cats/draw';
import { flipbook } from '../cats/stage';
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

/** Theo guards the desk, Marmalade wants breakfast, Tabby is the critic,
 * and the white cat is trying to get back to sleep. */
const VOICES: Record<CatName, typeof LINES> = {
  theo: {
    ...LINES, nailed: 'I’ll guard it. Go get Tom.',
    close: 'One more. I’ll stay.', other: 'Did you draw me?',
    wild: 'I sat on that part.', barely: 'One little whisker.',
  },
  marmalade: {
    ...LINES, nailed: 'Two, please. Both for me.',
    close: 'I’ll take the practice cup.', other: 'I ordered toast.',
    wild: 'Scrambled eggs!', empty: 'Check the fridge.',
  },
  tabby: {
    ...LINES, nailed: 'I take it all back.',
    close: 'I see what you did.', wild: 'Is that my paw print?',
    barely: 'Smallest cloud in Texas.', flood: 'Where’s the coffee?',
  },
  white: {
    ...LINES, nailed: 'Worth waking up for.',
    close: 'I’m listening. Mostly.', other: 'Am I still dreaming?',
    empty: 'Too early for this.', flood: 'That’s my pillow.',
  },
};

// A little inspection at the lip of the counter. Keep the body still and
// animate the head and individual forelegs, using the same pen seed throughout.
const resting: Pose = { sit: true, l: [[-9, 20], [-5, 41]], r: [[9, 20], [5, 41]] };
const sniff: Pose = { ...resting, lean: -18, tilt: -11, crouch: 6 };
const reach: Pose = { ...sniff, l: [[-36, 18], [-50, 25]], tilt: -6 };
const tap: Pose = { ...reach, l: [[-36, 14], [-56, 38]], lean: -23, crouch: 8 };
const wave: Pose = { ...resting, l: [[-38, 4], [-58, -18]], tilt: 7 };
const salute: Pose = { ...wave, l: [[-46, -3], [-52, -31]], tilt: 2 };

/** When each thing happens, in milliseconds. */
const POP = 150;
const REACT = 840;
const DONE = 2760;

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

  const wear = (poses: Pose[], mood: Mood, ms: number) => {
    boil();
    const frames = (still ? poses.slice(0, 1) : poses).map(pose => cat(who, pose, 3, mood));
    boil = flipbook(host, frames, ms);
  };

  const react = () => {
    const { stars, kind } = verdict;
    const tilt = who === 'white' ? 14 : who === 'tabby' ? -14 : 9;
    if (stars === 3) {
      // A paw raised for a high five. Marmalade tries to claim the cup.
      wear(who === 'marmalade' ? [tap, reach, tap, sniff] : [wave, salute, wave, resting], 'joy', 205);
    } else if (stars === 2) {
      wear([{ ...resting, tilt }, resting, { ...resting, tilt: -tilt / 2 }, resting], kind === 'other' ? 'shy' : 'tongue', 345);
    } else if (kind === 'flood') {
      wear([reach, tap, reach, sniff], 'tongue', 285);
    } else {
      // A single deadpan look is funnier than looping disbelief.
      wear([{ ...resting, tilt: kind === 'empty' ? 0 : tilt }], 'flat', 0);
    }
    line.textContent = VOICES[who][kind];
    line.classList.add('is-said');
    skip.textContent = 'See photo';
    playClick();
    if (still) return;
    move(line, [{ opacity: 0, scale: .9 }, { opacity: 1, scale: 1 }], { duration: 160, easing: 'ease-out' });
    if (stars === 3) {
      move(host, [{ translate: '0 0' }, { translate: '0 3%' }, { translate: '0 -5%' }, { translate: '0 0' }], { duration: 520, easing: 'ease-in-out' });
    } else if (kind === 'empty' || kind === 'barely') {
      move(host, [{ translate: '0 0' }, { translate: '0 28%' }], { delay: 950, duration: 580, easing: 'ease-in', fill: 'forwards' });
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
    move(seat, [{ translate: '-112% 0', rotate: '-8deg' }, { translate: '1.5% 0', rotate: '1deg', offset: .84 }, { translate: '0 0', rotate: '0deg' }], { duration: 510, easing: 'cubic-bezier(.2,.65,.4,1)' });
    wear([resting, sniff, reach, sniff], 'shy', 215);
    move(host, [{ translate: '0 105%' }, { translate: '0 0' }], { duration: 330, delay: POP, easing: 'cubic-bezier(.3,1.25,.5,1)', fill: 'backwards' });
    later(react, REACT);
    later(finish, DONE);
  }
  return { stop };
}
