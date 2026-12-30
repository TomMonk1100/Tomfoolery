/** The things you can poke at each stop of the homepage's day. */
import { playCardRustle } from '../foley';

const PIP_LINES = [
  'Oh, hi! Mind the wires.',
  'I only meant to build one of these.',
  'Tom said go to bed. Tom is also awake.',
  'Every one starts with a question I could not leave alone.',
  'Scout is not allowed in here anymore. Ask Scout why.',
];

const next = (i: number, by: number, of: number) => (((i + by) % of) + of) % of;

/** The cards tip toward the pointer, and the light runs across them. */
function mountCards(day: HTMLElement, signal: AbortSignal) {
  const cards = [...day.querySelectorAll<HTMLElement>('[data-holo-card]')];
  if (!matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
  for (const card of cards) {
    const parent = card.parentElement ?? card;
    let box: DOMRect | null = null;
    card.addEventListener('pointerenter', () => {
      box = parent.getBoundingClientRect();
      playCardRustle();
    }, { signal });
    card.addEventListener('pointermove', (event) => {
      box ??= parent.getBoundingClientRect();
      const x = (event.clientX - box.left) / Math.max(1, box.width);
      const y = (event.clientY - box.top) / Math.max(1, box.height);
      card.style.setProperty('--ry', `${((x - 0.5) * 26).toFixed(1)}deg`);
      card.style.setProperty('--rx', `${((0.5 - y) * 18).toFixed(1)}deg`);
      card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
      card.style.setProperty('--shine', '1');
    }, { signal });
    card.addEventListener('pointerleave', () => {
      box = null;
      for (const name of ['--rx', '--ry', '--shine']) card.style.removeProperty(name);
    }, { signal });
  }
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
  for (const mount of [mountCards, mountPip]) mount(day, signal);
}
