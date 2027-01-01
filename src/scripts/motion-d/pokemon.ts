/** The cards in the grass catch the wind, the binders open, the prints are dealt. */
import { arrive, clamp01, follow, onPage, still } from './motion';

const SPIN = 'perspective(700px) rotateY';

function hero(root: HTMLElement, signal: AbortSignal) {
  const place = root.querySelector<HTMLElement>('.place');
  if (!place) return;
  const cards = [...place.querySelectorAll<HTMLElement>('.cutout')];
  const papers = cards.map((card) => card.querySelector<HTMLElement>('.cutout__paper')!);

  // A function of the scroll alone, so it unwinds on the way back up.
  follow(place, (box) => {
    const p = clamp01(-box.top / box.height);
    const gust = clamp01(p * 4);
    papers.forEach((paper, i) => {
      const turn = Math.sin(p * 9 + i * 1.7) * 62 * gust;
      const lean = (Math.sin(p * 11 + i * 2.3) * 13 + 20 * p) * gust;
      paper.style.transform = p ? `perspective(700px) rotateY(${turn.toFixed(1)}deg) rotate(${lean.toFixed(1)}deg) translateY(${(-p * (14 + (i % 3) * 9)).toFixed(1)}%)` : '';
    });
  }, signal, papers);

  if (still()) return;
  for (const card of cards) {
    const name = card.querySelector('img')!.src.match(/card-([a-z-]+)\./)?.[1].replace('-', ' and ') ?? 'the';
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Spin the ${name} card`);
    card.tabIndex = 0;
    card.classList.add('is-spinnable');
    let flash: HTMLSpanElement | null = null;
    let spinning = false;
    const spin = () => {
      if (spinning) return;
      spinning = true;
      if (!flash) {
        flash = document.createElement('span');
        flash.className = 'cutout__flash';
        flash.setAttribute('aria-hidden', 'true');
        card.append(flash);
      }
      card.animate(
        [{ transform: `${SPIN}(0deg) translateY(0)` }, { transform: `${SPIN}(180deg) translateY(-14%)`, offset: 0.45 }, { transform: `${SPIN}(360deg) translateY(0)` }],
        // Added on top of the transform that stands the card in the grass, not
        // in place of it, or the card jumps out of the picture as it turns.
        { duration: 720, easing: 'cubic-bezier(0.3, 0.1, 0.3, 1)', composite: 'add' },
      ).onfinish = () => { spinning = false; };
      flash.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.55 }, { opacity: 0 }], { duration: 1000, easing: 'ease-out' });
    };
    card.addEventListener('click', spin, { signal });
    card.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      spin();
    }, { signal });
    signal.addEventListener('abort', () => flash?.remove());
  }
}

function binders(root: HTMLElement, signal: AbortSignal) {
  for (const folder of root.querySelectorAll<HTMLElement>('.folder')) {
    // The cards rise out of the top as the binder comes up the window.
    follow(folder, (box, view) => {
      folder.style.setProperty('--open', clamp01((view - box.top - view * 0.08) / (view * 0.45)).toFixed(3));
    }, signal);
    // And the cover lifts once, to show there are pages in there.
    const cover = folder.querySelector<HTMLElement>('.folder__cover')!;
    const flat = 'perspective(1500px) rotateY(0deg)';
    arrive(folder, [{ el: cover, from: [{ transform: flat }, { transform: 'perspective(1500px) rotateY(-19deg)', offset: 0.45 }, { transform: flat }], delay: 260, duration: 1100, easing: 'ease-in-out' }], signal);
  }
}

/** The first hand is dealt off a deck in the corner. Later hands are hand.ts's own. */
function deal(root: HTMLElement, signal: AbortSignal) {
  const spread = root.querySelector<HTMLElement>('[data-hand-spread]');
  if (!spread) return;
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  const startWidth = innerWidth;
  signal.addEventListener('abort', stop, { once: true });
  root.querySelector('[data-hand-shuffle]')?.addEventListener('click', stop, { once: true, signal: cancel.signal });
  addEventListener('resize', () => { if (innerWidth !== startWidth) stop(); }, { signal: cancel.signal });
  // After the page's own script has laid out the first hand.
  requestAnimationFrame(() => {
    if (cancel.signal.aborted) return;
    const prints = [...spread.children].filter((li): li is HTMLElement => !(li as HTMLElement).hidden);
    const table = spread.getBoundingClientRect();
    arrive(spread, prints.map((li, i) => {
      const box = li.getBoundingClientRect();
      const x = table.right - box.right;
      const y = table.top - box.top - box.height * 0.6;
      return { el: li, from: [{ translate: `${x}px ${y}px`, rotate: `${18 - (i % 4) * 7}deg`, scale: 1.1 }], delay: i * 80, duration: 560 };
    }), cancel.signal);
  });
}

onPage('[data-pokemon]', (root, signal) => {
  hero(root, signal);
  binders(root, signal);
  deal(root, signal);
});
