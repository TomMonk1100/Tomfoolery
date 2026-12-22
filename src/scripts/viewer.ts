/**
 * The full-screen viewer shared by the coffee and art pages.
 *
 * It opens by growing out of the thing you pressed (a cup, a drawing) and
 * goes back into it when it closes, where the browser supports view
 * transitions. Arrow keys, Home, End, Escape and swipes all work.
 */
export interface ViewerItem {
  readonly src: string;
  readonly alt: string;
  readonly caption: string;
  readonly width: number;
  readonly height: number;
}

interface ViewerOptions {
  readonly dialog: HTMLDialogElement;
  readonly items: readonly ViewerItem[];
  /** The line above the picture, such as "Cup 4 of 100". */
  readonly label: (position: number, total: number, index: number) => string;
  /** The element an item came from, so closing can go back to it. */
  readonly source?: (index: number) => HTMLElement | null;
}

export interface Viewer {
  open(index: number, trigger: HTMLElement): void;
  /** Limit and reorder what the arrows step through. */
  setOrder(order: readonly number[]): void;
  destroy(): void;
}

const MORPH = 'viewer-picture';

function inView(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
}

/** Run a DOM change as an in-page transition from one element to another. */
function morph(from: HTMLElement | null, to: () => HTMLElement | null, change: () => void): void {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !from || !document.startViewTransition || !inView(from)) {
    change();
    return;
  }
  const root = document.documentElement;
  root.classList.add('is-morphing');
  from.style.viewTransitionName = MORPH;
  let target: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    target = to();
    if (target) target.style.viewTransitionName = MORPH;
  });
  // A second press skips the first one's animation, which is not an error.
  transition.ready.catch(() => {});
  transition.finished.finally(() => {
    if (target) target.style.viewTransitionName = '';
    root.classList.remove('is-morphing');
  });
}

export function mountViewer({ dialog, items, label, source }: ViewerOptions): Viewer {
  const controller = new AbortController();
  const { signal } = controller;
  const image = dialog.querySelector<HTMLImageElement>('[data-viewer-image]')!;
  const caption = dialog.querySelector<HTMLElement>('[data-viewer-caption]')!;
  const count = dialog.querySelector<HTMLElement>('[data-viewer-count]')!;
  const closeButton = dialog.querySelector<HTMLButtonElement>('[data-viewer-close]')!;
  const preloaded = new Set<string>();

  let order: readonly number[] = items.map((_, index) => index);
  let position = 0;
  let returnFocus: HTMLElement | null = null;
  let opening = false;
  let touch: { x: number; y: number } | null = null;

  const at = (pos: number) => order[(pos + order.length) % order.length];

  const preload = (index: number) => {
    const { src } = items[index];
    if (preloaded.has(src)) return;
    preloaded.add(src);
    const next = new Image();
    next.decoding = 'async';
    next.src = src;
  };

  const show = (pos: number) => {
    if (order.length === 0) return;
    position = (pos + order.length) % order.length;
    const index = order[position];
    const item = items[index];
    image.width = item.width;
    image.height = item.height;
    image.src = item.src;
    image.alt = item.alt;
    caption.textContent = item.caption;
    count.textContent = label(position + 1, order.length, index);
    preload(at(position - 1));
    preload(at(position + 1));
  };

  const close = () => {
    if (!dialog.open) return;
    const home = source?.(order[position]) ?? returnFocus;
    morph(home && inView(home) ? image : null, () => home, () => dialog.close());
  };

  dialog.querySelector('[data-viewer-prev]')?.addEventListener('click', () => show(position - 1), { signal });
  dialog.querySelector('[data-viewer-next]')?.addEventListener('click', () => show(position + 1), { signal });
  closeButton.addEventListener('click', close, { signal });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || (event.target as HTMLElement).matches('[data-viewer-figure]')) close();
  }, { signal });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  }, { signal });
  dialog.addEventListener('close', () => {
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }, { signal });
  dialog.addEventListener('keydown', (event) => {
    const step: Record<string, () => void> = {
      Escape: close,
      ArrowLeft: () => show(position - 1),
      ArrowRight: () => show(position + 1),
      Home: () => show(0),
      End: () => show(order.length - 1),
    };
    const run = step[event.key];
    if (!run) return;
    event.preventDefault();
    run();
  }, { signal });

  dialog.addEventListener('touchstart', (event) => {
    touch = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { signal, passive: true });
  dialog.addEventListener('touchend', (event) => {
    if (!touch || event.changedTouches.length === 0) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) show(dx < 0 ? position + 1 : position - 1);
    else if (dy > 90 && dy > Math.abs(dx) * 1.5) close();
  }, { signal, passive: true });
  dialog.addEventListener('touchcancel', () => { touch = null; }, { signal, passive: true });

  return {
    open(index, trigger) {
      // A double click must not start it twice while the picture is on its way.
      if (dialog.open || opening) return;
      opening = true;
      returnFocus = trigger;
      show(Math.max(0, order.indexOf(index)));
      const start = () => {
        opening = false;
        if (dialog.open || signal.aborted) return;
        morph(source?.(index) ?? trigger, () => image, () => {
          dialog.showModal();
          closeButton.focus({ preventScroll: true });
        });
      };
      // Give the picture a moment to arrive, so it grows out sharp.
      Promise.race([image.decode().catch(() => {}), new Promise((done) => setTimeout(done, 260))]).then(start);
    },
    setOrder(next) {
      order = next.length > 0 ? next : items.map((_, index) => index);
      position = 0;
    },
    destroy() {
      controller.abort();
      if (dialog.open) dialog.close();
    },
  };
}
