/**
 * The full-screen viewer shared by the coffee and art pages.
 *
 * It opens by growing out of the thing you pressed (a cup, a drawing) and
 * goes back into it when it closes, where the browser supports view
 * transitions. Arrow keys, Home, End, Escape and Back all work. The picture
 * follows a finger or a dragging mouse: sideways for the next one, down to
 * put it away.
 */
import { backCloses } from './back-closes';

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
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function inView(el: HTMLElement): boolean {
  const box = el.getBoundingClientRect();
  return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
}

let morphToken = 0;
let activeMorphFrom: HTMLElement | null = null;
let activeMorphTarget: HTMLElement | null = null;

/** Run a DOM change as an in-page transition from one element to another. */
function morph(from: HTMLElement | null, to: () => HTMLElement | null, change: () => void): void {
  if (still() || !from || !document.startViewTransition || !inView(from)) {
    change();
    return;
  }
  if (activeMorphFrom) activeMorphFrom.style.viewTransitionName = '';
  if (activeMorphTarget) activeMorphTarget.style.viewTransitionName = '';
  const token = ++morphToken;
  const root = document.documentElement;
  root.classList.add('is-morphing');
  activeMorphFrom = from;
  activeMorphTarget = null;
  from.style.viewTransitionName = MORPH;
  let target: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    if (token === morphToken) from.style.viewTransitionName = '';
    change();
    target = to();
    if (token === morphToken && target) {
      activeMorphTarget = target;
      target.style.viewTransitionName = MORPH;
    }
  });
  // A second press skips the first one's animation, which is not an error.
  transition.ready.catch(() => {});
  transition.finished.finally(() => {
    if (token !== morphToken) return;
    from.style.viewTransitionName = '';
    if (target) target.style.viewTransitionName = '';
    activeMorphFrom = null;
    activeMorphTarget = null;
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
  let closing = false;
  const figure = dialog.querySelector<HTMLElement>('[data-viewer-figure]')!;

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
    image.loading = 'eager';
    image.width = item.width;
    image.height = item.height;
    image.src = item.src;
    image.alt = item.alt;
    caption.textContent = item.caption;
    count.textContent = label(position + 1, order.length, index);
    preload(at(position - 1));
    preload(at(position + 1));
  };

  const settle = () => {
    figure.style.translate = figure.style.scale = figure.style.opacity = '';
  };

  const close = () => {
    if (!dialog.open || closing) return;
    closing = true;
    const home = source?.(order[position]) ?? returnFocus;
    // A dragged picture flies home from where the finger let go of it.
    morph(home && inView(home) ? image : null, () => home, () => {
      closing = false;
      if (dialog.open) dialog.close();
      settle();
    });
  };

  /** The next or previous picture slides in from its own side. */
  let sliding: Animation | null = null;
  const slide = (by: number, from = 56) => {
    if (order.length < 2) return;
    sliding?.cancel();
    settle();
    show(position + by);
    if (still()) return;
    sliding = figure.animate(
      [{ translate: `${by * from}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }],
      { duration: 260, easing: EASE },
    );
  };

  /** Back where it was, from wherever it had been dragged to. */
  const spring = () => {
    const from = { translate: figure.style.translate || '0 0', scale: figure.style.scale || '1', opacity: figure.style.opacity || '1' };
    settle();
    if (!still()) figure.animate([from, { translate: '0 0', scale: '1', opacity: 1 }], { duration: 240, easing: EASE });
  };

  const openedForBack = backCloses(dialog, close, signal);

  dialog.querySelector('[data-viewer-prev]')?.addEventListener('click', () => slide(-1), { signal });
  dialog.querySelector('[data-viewer-next]')?.addEventListener('click', () => slide(1), { signal });
  closeButton.addEventListener('click', close, { signal });
  let dragged = false;
  dialog.addEventListener('click', (event) => {
    // The click that ends a drag is not a tap on the backdrop.
    if (dragged) { dragged = false; return; }
    if (event.target === dialog || (event.target as HTMLElement).matches('[data-viewer-figure]')) close();
  }, { signal });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  }, { signal });
  dialog.addEventListener('close', () => {
    closing = false;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }, { signal });
  dialog.addEventListener('keydown', (event) => {
    const step: Record<string, () => void> = {
      Escape: close,
      ArrowLeft: () => slide(-1),
      ArrowRight: () => slide(1),
      Home: () => show(0),
      End: () => show(order.length - 1),
    };
    const run = step[event.key];
    if (!run) return;
    event.preventDefault();
    run();
  }, { signal });

  // Zoomed in with two fingers, one finger pans the picture instead.
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  window.visualViewport?.addEventListener('resize', () => figure.classList.toggle('is-zoomed', zoomed()), { signal });

  let drag: { id: number; x: number; y: number; at: number; axis: '' | 'x' | 'y' } | null = null;
  figure.addEventListener('pointerdown', (event) => {
    dragged = false;
    if (!event.isPrimary) { if (drag?.axis) spring(); drag = null; return; }
    if (event.button !== 0 || zoomed()) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, axis: '' };
  }, { signal });
  figure.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      figure.setPointerCapture(event.pointerId);
      sliding?.cancel();
    }
    if (drag.axis === 'x') {
      // One on its own only gives a little.
      figure.style.translate = `${order.length < 2 ? dx * 0.2 : dx}px 0`;
    } else {
      const down = Math.max(dy, dy * 0.2);
      figure.style.translate = `0 ${down}px`;
      figure.style.scale = String(Math.max(0.7, 1 - Math.max(0, down) / 900));
      figure.style.opacity = String(Math.max(0.45, 1 - Math.max(0, down) / 500));
    }
  }, { signal });
  const drop = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { axis, x, y, at } = drag;
    drag = null;
    if (!axis) return;
    dragged = true;
    const moved = axis === 'x' ? event.clientX - x : event.clientY - y;
    const flick = Math.abs(moved) > 30 && Math.abs(moved) / Math.max(1, event.timeStamp - at) > 0.45;
    if (event.type === 'pointerup' && axis === 'x' && order.length > 1 && (flick || Math.abs(moved) > figure.clientWidth * 0.25)) {
      slide(moved < 0 ? 1 : -1, Math.min(360, figure.clientWidth * 0.6));
    } else if (event.type === 'pointerup' && axis === 'y' && moved > 0 && (flick || moved > 110)) {
      close();
    } else {
      spring();
    }
  };
  figure.addEventListener('pointerup', drop, { signal });
  figure.addEventListener('pointercancel', drop, { signal });
  image.addEventListener('dragstart', (event) => event.preventDefault(), { signal });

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
          openedForBack();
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
      closing = false;
      if (dialog.open) dialog.close();
      controller.abort();
    },
  };
}
