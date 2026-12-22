/**
 * The table of cups. Every cup's place comes from its --i in the page's CSS,
 * so filtering only renumbers the cups that stay and they slide together.
 */
import { mountViewer, type Viewer, type ViewerItem } from '../viewer';

export function mountCups(root: HTMLElement): (() => void) | null {
  const table = root.querySelector<HTMLElement>('[data-cups]');
  const dialog = root.querySelector<HTMLDialogElement>('[data-viewer="coffee"]');
  const data = root.querySelector<HTMLScriptElement>('[data-cup-photos]');
  if (!table || !dialog || !data) return null;

  const items = JSON.parse(data.textContent || '[]') as ViewerItem[];
  const cups = Array.from(table.querySelectorAll<HTMLElement>('[data-cup]'));
  const filters = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-coffee-filter]'));
  const status = root.querySelector<HTMLElement>('[data-coffee-filter-status]');
  const controller = new AbortController();
  const { signal } = controller;

  const viewer: Viewer = mountViewer({
    dialog,
    items,
    label: (position, total) => `Cup ${position} of ${total}`,
    source: (index) => cups[index]?.querySelector<HTMLElement>('.cup__rim') ?? null,
  });

  const filter = (button: HTMLButtonElement) => {
    const key = button.dataset.coffeeFilter ?? 'all';
    const kept: number[] = [];
    cups.forEach((cup, index) => {
      const match = key === 'all' || (cup.dataset.categories ?? '').split(',').includes(key);
      cup.classList.toggle('is-away', !match);
      cup.toggleAttribute('inert', !match);
      if (!match) return;
      cup.style.setProperty('--i', String(kept.length));
      kept.push(index);
    });
    table.style.setProperty('--count', String(kept.length));
    viewer.setOrder(kept);
    filters.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    if (status) {
      const name = button.dataset.label ?? 'All';
      status.textContent = key === 'all' ? `All ${kept.length} cups` : `${kept.length} of ${cups.length} cups: ${name}`;
    }
  };

  filters.forEach((button) => button.addEventListener('click', () => filter(button), { signal }));
  table.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cup-open]');
    if (button) viewer.open(Number(button.dataset.cupOpen), button);
  }, { signal });

  return () => {
    controller.abort();
    viewer.destroy();
  };
}
