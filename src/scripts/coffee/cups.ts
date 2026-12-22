/**
 * The counter of cups. wall.ts says where each one stands; filtering puts the
 * others away and slides the rest along to close up.
 */
import { mountViewer, type Viewer, type ViewerItem } from '../viewer';
import { layoutCups } from './wall';

/** A narrow counter starts with this many cups, and adds as many each time. */
const BATCH = 30;
const EASE = 'cubic-bezier(0.3, 0.9, 0.25, 1)';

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

  const columns = () => Number(getComputedStyle(table).getPropertyValue('--k')) || 3;
  const nearView = (box: DOMRect) => box.width > 0 && box.bottom > -200 && box.top < innerHeight + 300;

  const arrange = (animate: boolean) => {
    const moving = animate && !still.matches;
    cups.forEach((cup) => cup.getAnimations().forEach((animation) => animation.cancel()));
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

    if (!moving) return;
    let order = 0;
    cups.forEach((cup) => {
      const was = before.get(cup);
      const delay = Math.min(order * 7, 200);
      if (seats.has(cup)) {
        const now = cup.getBoundingClientRect();
        if (!nearView(now) && !(was && nearView(was))) return;
        order += 1;
        if (was) {
          const dx = was.left + was.width / 2 - (now.left + now.width / 2);
          const dy = was.top + was.height / 2 - (now.top + now.height / 2);
          if (Math.abs(dx) + Math.abs(dy) < 1 && was.width === now.width) return;
          cup.animate(
            [{ translate: `${dx}px ${dy}px`, scale: String(was.width / now.width) }, { translate: '0 0', scale: '1' }],
            { duration: 460, delay, easing: EASE, fill: 'backwards' },
          );
        } else {
          cup.animate(
            [{ translate: '0 -1.5rem', scale: '1.16', opacity: 0 }, { translate: '0 0', scale: '1', opacity: 1 }],
            { duration: 340, delay: delay + 120, easing: EASE, fill: 'backwards' },
          );
        }
      } else if (was && nearView(was)) {
        // Put away: it lifts off where it stood while the others close up.
        cup.classList.add('is-leaving');
        cup.style.left = `${was.left - home.left}px`;
        cup.style.top = `${was.top - home.top}px`;
        cup.style.width = `${was.width}px`;
        cup.style.height = `${was.height}px`;
        const clear = () => {
          cup.classList.remove('is-leaving');
          cup.style.left = cup.style.top = cup.style.width = cup.style.height = '';
        };
        const away = cup.animate(
          [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: '0 -0.8rem', scale: '0.55', opacity: 0 }],
          { duration: 240, easing: 'ease-in', fill: 'forwards' },
        );
        away.onfinish = () => { clear(); away.cancel(); };
        away.oncancel = clear;
      }
    });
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
    controller.abort();
    viewer.destroy();
  };
}
