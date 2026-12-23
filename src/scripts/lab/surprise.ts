/** The gumball machine, the bulbs on the shelves and the count of them. */
import { navigate } from 'astro:transitions/client';
import { pickUnlit, readLit } from './lit';

const PARTIED = 'tomfoolery:lab-party';

export function mountSurprise(signal: AbortSignal): void {
  const box = document.querySelector<HTMLElement>('[data-gumball]');
  if (!box) return;
  const crank = box.querySelector<HTMLButtonElement>('[data-crank]')!;
  const say = box.querySelector<HTMLElement>('[data-surprise-say]')!;
  const rest = say.textContent;
  const pieces = JSON.parse(box.dataset.pieces!) as [string, string][];
  const questions = new Map(pieces);
  const slugs = pieces.map(([slug]) => slug);
  let timers: number[] = [];
  let last = '';

  const count = () => {
    const lit = readLit();
    const n = slugs.filter((s) => lit.has(s)).length;
    for (const el of document.querySelectorAll<HTMLElement>('[data-lit-count]')) {
      el.textContent = n === slugs.length ? `All ${n} lit!` : `${n} of ${slugs.length} lit`;
      el.closest<HTMLElement>('[data-lit-plate]')!.hidden = false;
    }
    for (const piece of document.querySelectorAll<HTMLElement>('[data-piece]')) {
      piece.classList.toggle('is-lit', lit.has(piece.dataset.piece!));
    }
    return n;
  };

  const reset = () => {
    timers.forEach(clearTimeout);
    timers = [];
    box.classList.remove('is-turning', 'is-dropped');
    say.textContent = rest;
    crank.removeAttribute('aria-disabled');
  };

  /* Every bulb on: the cats come and dance. */
  const party = async () => {
    const floor = box.querySelector<HTMLElement>('[data-party]')!;
    const { troupeRow, conga } = await import('../cats/stage');
    if (signal.aborted) return;
    floor.hidden = false;
    troupeRow(floor, null);
    try {
      if (!localStorage.getItem(PARTIED)) {
        localStorage.setItem(PARTIED, '1');
        conga();
      }
    } catch { /* no storage, no parade */ }
  };

  crank.addEventListener('click', () => {
    if (crank.hasAttribute('aria-disabled')) return;
    const slug = pickUnlit(slugs, readLit(), last);
    if (!slug) return;
    last = slug;
    const go = () => void navigate(`/projects/${slug}/`);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
    // Not `disabled`: that would throw the keyboard's place away.
    crank.setAttribute('aria-disabled', 'true');
    box.classList.remove('is-dropped');
    void box.offsetWidth;
    box.classList.add('is-turning');
    say.textContent = 'Rolling…';
    timers = [
      window.setTimeout(() => box.classList.add('is-dropped'), 650),
      window.setTimeout(() => { say.textContent = questions.get(slug) ?? ''; }, 1400),
      window.setTimeout(go, 2600),
    ];
  }, { signal });

  /* Coming back with the back button must find the machine ready again. */
  addEventListener('pageshow', () => { reset(); count(); }, { signal });
  signal.addEventListener('abort', () => timers.forEach(clearTimeout));
  if (count() === slugs.length && slugs.length) void party();
}
