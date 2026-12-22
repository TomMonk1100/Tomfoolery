/** The things you can poke at each stop of the homepage's day. */
import { dayName, today } from '../archive/calendar';
import { loadMonth, on, writeTweet, yearOf, type Tweet } from '../archive/tweets';
import { playCardRustle, playPaperFlick } from '../foley';

interface Pour { disc: string; caption: string }
interface Sketch { thumbnail: string; alt: string }

const PIP_LINES = [
  'Oh, hi! Mind the wires.',
  'I only meant to build one of these.',
  'Tom said go to bed. Tom is also awake.',
  'Every one starts with a question I could not leave alone.',
  'Scout is not allowed in here anymore. Ask Scout why.',
];

const next = (i: number, by: number, of: number) => (((i + by) % of) + of) % of;

/** Another of Tom's lattes swirls into the giant mug. */
function mountMug(day: HTMLElement, signal: AbortSignal) {
  const cup = day.querySelector<HTMLButtonElement>('[data-latte-cup]');
  const foam = day.querySelector<HTMLElement>('[data-latte-foam]');
  const name = day.querySelector<HTMLElement>('[data-latte-design]');
  if (!cup || !foam || !name) return;
  const pours = JSON.parse(cup.dataset.pours ?? '[]') as Pour[];
  let i = 0;
  const load = (n: number) => {
    const img = new Image(480, 480);
    img.src = pours[n].disc;
    img.alt = '';
    return img;
  };
  let ready = load(1);
  cup.addEventListener('pointerenter', () => { void ready.decode().catch(() => {}); }, { signal });
  cup.addEventListener('click', () => {
    i = next(i, 1, pours.length);
    // Two cups' worth is enough: the one going under and the one on top.
    while (foam.childElementCount > 1) foam.firstElementChild!.remove();
    foam.append(ready);
    name.textContent = pours[i].caption;
    ready = load(next(i, 1, pours.length));
  }, { signal });
}

/** The two cards tip toward the pointer, and the light runs across them. */
function mountCards(day: HTMLElement, signal: AbortSignal) {
  const cards = [...day.querySelectorAll<HTMLElement>('[data-holo-card]')];
  if (!matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  for (const card of cards) {
    card.addEventListener('pointerenter', () => playCardRustle(), { signal });
    card.addEventListener('pointermove', (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      card.style.setProperty('--ry', `${((x - 0.5) * 26).toFixed(1)}deg`);
      card.style.setProperty('--rx', `${((0.5 - y) * 18).toFixed(1)}deg`);
      card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
      card.style.setProperty('--shine', '1');
    }, { signal });
    card.addEventListener('pointerleave', () => {
      for (const name of ['--rx', '--ry', '--shine']) card.style.removeProperty(name);
    }, { signal });
  }
}

/** Rub across the sketchbook to flip through it, newest drawing first. */
function mountSketchbook(day: HTMLElement, signal: AbortSignal) {
  const page = day.querySelector<HTMLElement>('[data-snoopy-stage]');
  const img = day.querySelector<HTMLImageElement>('[data-snoopy-img]');
  const counter = day.querySelector<HTMLElement>('[data-snoopy-counter]');
  if (!page || !img || !counter) return;
  const sketches = JSON.parse(page.dataset.snoopyThumbs ?? '[]') as Sketch[];
  const total = sketches.length;
  let i = 0;
  let before = 0;
  let held = false;

  const ahead = (n: number) => { new Image().src = sketches[next(n, 0, total)].thumbnail; };
  function turnTo(n: number, speed = 1) {
    const to = next(n, 0, total);
    if (to === i) return;
    i = to;
    img!.src = sketches[i].thumbnail;
    img!.alt = sketches[i].alt;
    counter!.textContent = `No. ${String(i + 1).padStart(2, '0')} / ${total}`;
    ahead(i - 1);
    ahead(i + 1);
    playPaperFlick(speed);
  }

  day.querySelector('[data-snoopy-prev]')?.addEventListener('click', () => turnTo(i - 1), { signal });
  day.querySelector('[data-snoopy-next]')?.addEventListener('click', () => turnTo(i + 1), { signal });
  const rub = (event: PointerEvent) => {
    const box = page.getBoundingClientRect();
    const across = Math.min(0.9999, Math.max(0, (event.clientX - box.left) / box.width));
    const t = performance.now();
    turnTo(Math.floor(across * total), Math.max(0.6, Math.min(2.2, 60 / Math.max(16, t - before))));
    before = t;
  };
  page.addEventListener('pointerdown', (event) => { held = event.button === 0; if (held) rub(event); }, { signal });
  page.addEventListener('pointermove', (event) => { if (held || event.pointerType === 'mouse') rub(event); }, { signal });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = false; }, { signal });
}

/** Something Tom tweeted on this day, years ago, back up in lights. */
function mountMarquee(day: HTMLElement, signal: AbortSignal) {
  const marquee = day.querySelector<HTMLElement>('[data-marquee]');
  const when = day.querySelector<HTMLElement>('[data-marquee-when]');
  const text = day.querySelector<HTMLElement>('[data-marquee-text]');
  const another = day.querySelector<HTMLButtonElement>('[data-marquee-next]');
  if (!marquee || !when || !text || !another) return;
  let bill: Tweet[] = [];
  let i = 0;

  function show() {
    const tweet = bill[i];
    when!.textContent = `${dayName(today())}, ${yearOf(tweet)}`;
    text!.replaceChildren();
    writeTweet(text!, tweet);
    const length = text!.textContent!.length;
    text!.dataset.size = length < 34 ? 'xl' : length < 72 ? 'l' : length < 112 ? 'm' : 's';
  }

  async function open() {
    const here = today();
    // Short ones that read well from the road, without the replies to people who are not here.
    const month = (await loadMonth(here.m)).filter((t) => !/^(@|RT )/.test(t.text) && t.text.length > 14 && t.text.length <= 140);
    const mine = on(month, here);
    bill = (mine.length > 2 ? mine : month).map((tweet) => ({ tweet, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ tweet }) => tweet);
    if (!bill.length || signal.aborted) return;
    if (mine.length <= 2) when!.textContent = 'Now showing';
    show();
    another!.hidden = false;
  }

  another.addEventListener('click', () => { i = next(i, 1, bill.length); show(); }, { signal });
  // The old tweets are only fetched once the sign is in sight.
  const once = () => { seen.disconnect(); void open().catch(() => {}); };
  const seen = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) once(); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) seen.observe(marquee);
  else marquee.closest('[data-hour]')?.addEventListener('day:arrive', once, { once: true, signal });
  signal.addEventListener('abort', () => seen.disconnect());
}

function mountPip(day: HTMLElement, signal: AbortSignal) {
  const pip = day.querySelector<HTMLButtonElement>('[data-pip-poke]');
  const says = day.querySelector<HTMLElement>('[data-pip-says]');
  if (!pip || !says) return;
  let i = -1;
  let waving = 0;
  let talking = 0;
  const wave = () => {
    pip.classList.remove('is-waving');
    void pip.offsetWidth;
    pip.classList.add('is-waving');
    clearTimeout(waving);
    waving = window.setTimeout(() => pip.classList.remove('is-waving'), 1600);
  };
  pip.addEventListener('click', () => {
    i = next(i, 1, PIP_LINES.length);
    says.textContent = PIP_LINES[i];
    says.hidden = false;
    clearTimeout(talking);
    talking = window.setTimeout(() => { says.hidden = true; }, 5200);
    wave();
  }, { signal });
  pip.closest('[data-hour]')?.addEventListener('day:arrive', () => { waving = window.setTimeout(wave, 900); }, { signal });
  signal.addEventListener('abort', () => { clearTimeout(waving); clearTimeout(talking); });
}

export function mountToys(day: HTMLElement, signal: AbortSignal): void {
  for (const mount of [mountMug, mountCards, mountSketchbook, mountMarquee, mountPip]) mount(day, signal);
}
