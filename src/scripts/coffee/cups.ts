/**
 * The counter of cups. wall.ts says where each one stands. Cups slide on as you
 * reach them; filtering slides the others off and the rest along to close up.
 */
import { mountViewer, type Viewer, type ViewerItem } from '../viewer';
import { arrivals } from '../motion/arrive';
import { layoutCups } from './wall';

/** A narrow counter starts with this many cups, and adds as many each time. */
const BATCH = 30;
const EASE = 'cubic-bezier(0.3, 0.9, 0.25, 1)';
/** Slid across a table: a touch past the spot, and back. */
const SLIDE = 'cubic-bezier(0.22, 1.12, 0.36, 1)';

/** Rows come from the left and the right by turns. */
const sideOf = (cup: HTMLElement) => ((parseInt(cup.style.gridRowStart, 10) || 1) % 2 ? -1 : 1);
const reach = () => Math.min(innerWidth * 0.55, 460);

/** The latte is left behind as the cup moves, then swills back and settles. */
function slosh(cup: HTMLElement, side: number, delay: number, much = 1): void {
  // Only the big ones show it well enough to be worth a layer of their own.
  if (!cup.classList.contains('is-big')) return;
  cup.querySelector('.cup__rim img')?.animate(
    [
      { rotate: `${side * 75 * much}deg` },
      { rotate: `${side * -20 * much}deg`, offset: 0.55 },
      { rotate: `${side * 8 * much}deg`, offset: 0.78 },
      { rotate: '0deg' },
    ],
    { duration: 900, delay, easing: 'ease-out', fill: 'backwards' },
  );
}

function slideIn(cup: HTMLElement, delay: number): void {
  const side = sideOf(cup);
  cup.animate(
    [
      { translate: `${side * reach()}px 0`, rotate: `${side * 40}deg`, opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { translate: '0 0', rotate: '0deg', opacity: 1 },
    ],
    { duration: 520, delay, easing: SLIDE, fill: 'backwards' },
  );
  slosh(cup, side, delay);
}

export function mountCups(root: HTMLElement): (() => void) | null {
  const table = root.querySelector<HTMLElement>('[data-cups]');
  const dialog = root.querySelector<HTMLDialogElement>('[data-viewer="coffee"]');
  const data = root.querySelector<HTMLScriptElement>('[data-cup-photos]');
  if (!table || !dialog || !data) return null;

  const items = JSON.parse(data.textContent || '[]') as ViewerItem[];
  const cups = Array.from(table.querySelectorAll<HTMLElement>('[data-cup]'));
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-coffee-filter]'));
  const status = root.querySelector<HTMLElement>('[data-coffee-filter-status]');
  const more = root.querySelector<HTMLButtonElement>('[data-coffee-more]');
  const controller = new AbortController();
  const { signal } = controller;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const viewer: Viewer = mountViewer({
    dialog,
    items,
    label: (position, total) => `Cup ${position} of ${total}`,
    source: (index) => cups[index]?.querySelector<HTMLElement>('.cup__rim') ?? null,
  });

  let key = 'all';
  let limit = BATCH;
  let cols = 0;

  const arriving = arrivals((cup, order) => slideIn(cup, Math.min(order * 40, 280)), signal);
  const columns = () => Number(getComputedStyle(table).getPropertyValue('--k')) || 3;
  const nearView = (box: DOMRect) => box.width > 0 && box.bottom > -200 && box.top < innerHeight + 300;

  const arrange = (animate: boolean) => {
    const moving = animate && !still.matches;
    arriving.reset();
    cups.forEach((cup) => cup.getAnimations({ subtree: true }).forEach((animation) => {
      // Only our own moves; a hover's transition can be left to finish.
      if (!(animation instanceof CSSTransition)) animation.cancel();
    }));
    const home = table.getBoundingClientRect();
    const before = new Map<HTMLElement, DOMRect>();
    if (moving) cups.forEach((cup) => { if (!cup.classList.contains('is-away')) before.set(cup, cup.getBoundingClientRect()); });

    const kept = cups.flatMap((cup, index) =>
      key === 'all' || (cup.dataset.categories ?? '').split(',').includes(key) ? [index] : []);
    cols = columns();
    const narrow = cols <= 4;
    const shown = narrow && kept.length > limit + 6 ? kept.slice(0, limit) : kept;
    const spots = layoutCups(shown.map((index) => cups[index].hasAttribute('data-favourite')), cols);
    const seats = new Map(shown.map((index, i) => [cups[index], spots[i]]));

    cups.forEach((cup) => {
      const spot = seats.get(cup);
      cup.classList.toggle('is-away', !spot);
      cup.toggleAttribute('inert', !spot);
      if (!spot) return;
      cup.classList.toggle('is-big', spot.big);
      cup.style.gridColumn = `${spot.col} / span ${spot.big ? 4 : 2}`;
      cup.style.gridRow = `${spot.row} / span ${spot.big ? 2 : 1}`;
      // A caption at the end of a row hangs inward, so the counter doesn't cut it off.
      const edge = spot.col === 1 ? 'left' : spot.col + (spot.big ? 4 : 2) > cols * 2 ? 'right' : '';
      if (edge) cup.dataset.edge = edge;
      else delete cup.dataset.edge;
    });
    viewer.setOrder(kept);
    // Nothing to step to from a cup on its own.
    dialog.toggleAttribute('data-single', kept.length === 1);

    if (more) {
      const waiting = kept.length - shown.length;
      more.hidden = waiting === 0;
      more.textContent = `More cups (${waiting})`;
    }

    // Cups still below the window make their entrance when they are reached.
    const later = () => arriving.arm(cups.filter((cup) => seats.has(cup) && !cup.getAnimations().length));
    if (!moving) { later(); return; }
    const after = new Map<HTMLElement, DOMRect>();
    cups.forEach((cup) => {
      if (seats.has(cup)) after.set(cup, cup.getBoundingClientRect());
    });
    let order = 0;
    cups.forEach((cup) => {
      const was = before.get(cup);
      const delay = Math.min(order * 7, 200);
      if (seats.has(cup)) {
        const now = after.get(cup)!;
        if (!nearView(now) && !(was && nearView(was))) return;
        order += 1;
        if (was) {
          const dx = was.left + was.width / 2 - (now.left + now.width / 2);
          const dy = was.top + was.height / 2 - (now.top + now.height / 2);
          if (Math.abs(dx) + Math.abs(dy) < 1 && was.width === now.width) return;
          if (Math.abs(dx) > 4) slosh(cup, Math.sign(dx), delay, 0.5);
          cup.animate(
            [{ translate: `${dx}px ${dy}px`, scale: String(was.width / now.width) }, { translate: '0 0', scale: '1' }],
            { duration: 460, delay, easing: EASE, fill: 'backwards' },
          );
        } else {
          slideIn(cup, delay + 140);
        }
      } else if (was && nearView(was)) {
        // Put away: it lifts off where it stood while the others close up.
        order += 1;
        cup.classList.add('is-leaving');
        cup.style.left = `${was.left - home.left}px`;
        cup.style.top = `${was.top - home.top}px`;
        cup.style.width = `${was.width}px`;
        cup.style.height = `${was.height}px`;
        const clear = () => {
          cup.classList.remove('is-leaving');
          cup.style.left = cup.style.top = cup.style.width = cup.style.height = '';
        };
        // Off the table the way it came.
        const side = sideOf(cup);
        const away = cup.animate(
          [{ translate: '0 0', opacity: 1 }, { opacity: 1, offset: 0.6 }, { translate: `${side * reach()}px 0`, opacity: 0 }],
          { duration: 320, delay: delay / 2, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'forwards' },
        );
        slosh(cup, -side, delay / 2, 0.7);
        away.onfinish = () => { clear(); away.cancel(); };
        away.oncancel = clear;
      }
    });
    later();
  };

  const count = () => cups.filter((cup) => key === 'all' || (cup.dataset.categories ?? '').split(',').includes(key)).length;

  filters.forEach((button) => button.addEventListener('click', () => {
    key = button.dataset.coffeeFilter ?? 'all';
    limit = BATCH;
    filters.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    arrange(true);
    if (status) {
      const name = button.dataset.label ?? 'All';
      status.textContent = key === 'all' ? `All ${cups.length} cups` : `${count()} of ${cups.length} cups: ${name}`;
    }
  }, { signal }));

  more?.addEventListener('click', () => {
    const first = cups.filter((cup) => !cup.classList.contains('is-away')).length;
    limit += BATCH;
    arrange(true);
    const shown = cups.filter((cup) => !cup.classList.contains('is-away'));
    shown[first]?.querySelector('button')?.focus({ preventScroll: true });
  }, { signal });

  table.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cup-open]');
    if (button) viewer.open(Number(button.dataset.cupOpen), button);
  }, { signal });

  // A cup under a finger lifts at once; the photo opens on the tap as ever.
  let held: HTMLElement | null = null;
  let letGo = 0;
  table.addEventListener('pointerdown', (event) => {
    held?.classList.remove('is-held');
    clearTimeout(letGo);
    held = (event.target as HTMLElement).closest<HTMLElement>('[data-cup-open]');
    held?.classList.add('is-held');
  }, { signal, passive: true });
  const drop = () => {
    clearTimeout(letGo);
    letGo = window.setTimeout(() => held?.classList.remove('is-held'), 320);
  };
  addEventListener('pointerup', drop, { signal, passive: true });
  addEventListener('pointercancel', drop, { signal, passive: true });

  let pending = 0;
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => { if (columns() !== cols) arrange(false); });
  });
  resize.observe(table);
  arrange(false);

  return () => {
    resize.disconnect();
    cancelAnimationFrame(pending);
    clearTimeout(letGo);
    controller.abort();
    viewer.destroy();
  };
}
