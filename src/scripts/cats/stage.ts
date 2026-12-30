/**
 * Where the cats turn up. Loaded only when one of them is about to: the drawings
 * are made here, on the spot, and thrown away afterwards.
 */
import css from '../../components/cats/cats.css?inline';
import { playClick, playStamp } from '../foley';
import { drawCat, peek, TROUPE, type CatName, type Mood, type PoseName } from './draw';

export const DANCE: PoseName[] = ['d1', 'd2', 'd3', 'd4'];
const CONGA: PoseName[] = ['c1', 'c2', 'c3', 'kick'];

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function dress() {
  if (document.getElementById('cats-css')) return;
  const style = document.createElement('style');
  style.id = 'cats-css';
  style.textContent = css;
  document.head.appendChild(style);
}

/** Shows one drawing at a time, in steps. Stops itself when the page lets go of it. */
export function flipbook(host: HTMLElement, frames: string[], ms: number): () => void {
  host.innerHTML = frames.join('');
  const pages = Array.from(host.children) as SVGElement[];
  let i = 0;
  const show = () => pages.forEach((page, n) => { page.style.display = n === i ? '' : 'none'; });
  show();
  if (still() || pages.length < 2) return () => {};
  const timer = window.setInterval(() => {
    if (!host.isConnected) return window.clearInterval(timer);
    i = (i + 1) % pages.length;
    show();
  }, ms);
  return () => window.clearInterval(timer);
}

function dancer(who: CatName, poses: PoseName[], ms: number, start = 0): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = 'cats__one';
  const order = poses.map((_, i) => poses[(i + start) % poses.length]);
  flipbook(el, (still() ? order.slice(1, 2) : order).map((pose, i) => drawCat(who, pose, i + start * 5 + 1)), ms);
  return el;
}

/** The whole troupe along the bottom of the search sign. */
export function troupeRow(box: HTMLElement, before: Element | null): void {
  if (box.querySelector('.cats-row')) return;
  dress();
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'cats-row';
  row.setAttribute('aria-label', 'Four cats dancing. Tap to send them home.');
  TROUPE.forEach((who, i) => row.append(dancer(who, DANCE, 300 + (i % 2) * 14, i % 2 ? 2 : 0)));
  const dlg = box.closest('dialog');
  const remove = () => {
    dlg?.removeEventListener('close', remove);
    row.remove();
  };
  row.addEventListener('click', () => { playClick(); remove(); });
  dlg?.addEventListener('close', remove, { once: true });
  box.insertBefore(row, before);
}

/** Once across the screen, paws on the one in front. Theo leads. */
export function conga(): void {
  if (still() || document.querySelector('.cats-conga')) return;
  dress();
  const line = document.createElement('div');
  line.className = 'cats-conga';
  line.setAttribute('aria-hidden', 'true');
  for (const who of [...TROUPE].reverse()) line.append(dancer(who, CONGA, 260));
  document.body.appendChild(line);
  const wide = line.offsetWidth;
  const across = window.innerWidth + wide;
  const walk = line.animate(
    [{ translate: `${-wide}px 0` }, { translate: `${window.innerWidth}px 0` }],
    { duration: Math.min(11000, Math.max(6500, across * 6)), easing: 'linear', fill: 'both' },
  );
  const leave = new AbortController();
  const gone = () => { leave.abort(); walk.cancel(); line.remove(); };
  walk.onfinish = gone;
  line.addEventListener('click', () => { playClick(); gone(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') gone(); }, { signal: leave.signal });
  document.addEventListener('astro:before-swap', gone, { signal: leave.signal });
}

const STATS = ['Points this season: 0', 'Naps this season: undefeated', 'Tongue: still out', 'Position: your chair'];
let stat = 0;
let stripTimer = 0;

/** The sports coverage nobody asked for. */
export function nameStrip(): void {
  dress();
  clearTimeout(stripTimer);
  document.querySelector('.cats-strip')?.remove();
  const strip = document.createElement('div');
  strip.className = 'cats-strip';
  strip.setAttribute('role', 'status');
  const face = document.createElement('span');
  face.className = 'cats-strip__face';
  face.setAttribute('aria-hidden', 'true');
  const words = document.createElement('span');
  words.className = 'sign sign--green cats-strip__name';
  document.body.appendChild(strip);
  strip.append(face, words);
  flipbook(face, [1, 2, 3].map((n) => drawCat('theo', 'tired', n)), 380);
  // Filled after it is on the page, so a screen reader hears it arrive.
  requestAnimationFrame(() => {
    const name = document.createElement('b');
    name.textContent = 'Theo';
    const line = document.createElement('span');
    line.textContent = STATS[stat++ % STATS.length];
    words.append(name, line);
  });
  playStamp();
  const gone = () => strip.remove();
  strip.addEventListener('click', gone);
  document.addEventListener('astro:before-swap', gone, { once: true });
  stripTimer = window.setTimeout(gone, 5200);
}

/** Theo over the top of the footer's green sign. `perch` sits on its top edge. */
export function peekOver(perch: HTMLElement): void {
  if (still() || perch.childElementCount) return;
  dress();
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cats-peek';
  button.setAttribute('aria-label', 'Theo is peeking over the sign. Tap to shoo.');
  const window_ = document.createElement('span');
  window_.className = 'cats-peek__window';
  const head = document.createElement('span');
  head.className = 'cats-peek__head';
  const paws = document.createElement('span');
  paws.className = 'cats-peek__paws';
  window_.append(head);
  button.append(window_, paws);
  perch.append(button);

  let boil = () => {};
  const wear = (mood: Mood) => {
    boil();
    boil = flipbook(head, [1, 2, 3].map((n) => peek(n, mood).head), 340);
  };
  wear('shy');
  paws.innerHTML = peek(1, 'shy').paws;

  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
  const leave = new AbortController();
  const up = head.animate([{ translate: '0 100%' }, { translate: '0 55%', offset: 0.4 }, { translate: '0 55%', offset: 0.6 }, { translate: '0 0' }], { duration: 2600, easing: 'ease-in-out', fill: 'both' });
  const pawsIn = paws.animate([{ opacity: 0, translate: '0 -8px' }, { opacity: 1, translate: '0 0' }], { duration: 180, delay: 500, fill: 'both' });
  const cleanup = () => {
    leave.abort();
    timers.forEach(clearTimeout);
    timers.length = 0;
    boil();
    up.cancel();
    pawsIn.cancel();
    button.remove();
  };
  document.addEventListener('astro:before-swap', cleanup, { once: true, signal: leave.signal });
  const down = (ms: number) => {
    paws.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: ms * 0.5, fill: 'forwards' });
    head.animate([{ translate: '0 100%' }], { duration: ms, easing: 'cubic-bezier(0.5, 0, 0.9, 0.4)', fill: 'forwards' }).onfinish = cleanup;
  };
  later(() => wear('tongue'), 3300);
  later(() => down(1500), 7200);
  button.addEventListener('click', () => {
    timers.forEach(clearTimeout);
    timers.length = 0;
    button.disabled = true;
    // Caught. Hold perfectly still, then go.
    up.pause();
    boil();
    playClick();
    later(() => down(190), 800);
  }, { signal: leave.signal });
}
