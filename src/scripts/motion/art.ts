/**
 * The art page's moving parts. Tom's cutouts in the street are only ever moved,
 * turned and scaled; prints are dealt onto the wall and lean under the pointer.
 */
import { arrivals } from './arrive';
import { clamp01, ease, scrub } from './scrub';

interface Pose {
  readonly x?: number;
  readonly y?: number;
  readonly turn?: number;
  readonly sx?: number;
  readonly sy?: number;
  /** How much of its shadow is left on the ground. */
  readonly ground?: number;
}

interface Act {
  /** What it turns about. With the cutout's own offset, '0 0' is its feet and '0 -50%' its middle. */
  readonly pivot: string;
  pose(p: number, piece: { w: number; h: number; wide: number }): Pose;
}

const hop = (t: number) => Math.abs(Math.sin(t * Math.PI));

const ACTS: Record<string, Act> = {
  // Holding its stars like balloons, up it goes.
  'star-bouquet': {
    pivot: '0 -100%',
    pose: (p, { h }) => {
      const up = ease(p, 0.08, 1);
      return { y: -up * h * 2.6, x: Math.sin(up * 7) * h * 0.14 * up, turn: Math.sin(up * 9) * 11 * up, ground: 1 - up * 5 };
    },
  },
  // A little wheelie, then off down the street, the way it is facing.
  scooter: {
    pivot: '0 0',
    pose: (p, { wide }) => {
      const go = clamp01((p - 0.12) / 0.88) ** 2;
      return { x: -go * wide * 0.95, y: -Math.abs(Math.sin(go * 38)) * 3, turn: 14 * hop(clamp01(p / 0.34)) };
    },
  },
  // Rolls away: as far round as it has gone along.
  strawberry: {
    pivot: '0 -50%',
    pose: (p, { w, wide }) => {
      const go = ease(p, 0.05, 1.15);
      const x = go * wide * 0.62;
      return { x, y: -hop(go * 3) * w * 0.12, turn: (x / (w * 0.5)) * (180 / Math.PI), ground: 1 - go * 0.5 };
    },
  },
  // A big swing, and over it goes.
  golfer: {
    pivot: '0 0',
    pose: (p) => ({ turn: p < 0.22 ? -13 * ease(p, 0, 0.22) : -13 + 101 * ease(p, 0.22, 0.75) - 7 * hop(clamp01((p - 0.75) / 0.2)) }),
  },
  // Two happy hops toward its neighbour with the flower held out.
  'for-you': {
    pivot: '0 0',
    pose: (p, { h }) => {
      const t = clamp01(p / 0.85);
      return { x: -ease(t) * h * 0.22, y: -hop(t * 2) * h * 0.95, turn: Math.sin(t * Math.PI * 2) * 15, sy: 1 - 0.1 * hop(t * 2 + 0.5) * (t > 0 && t < 1 ? 1 : 0) };
    },
  },
  // Turns right round, like the piece of paper it is, and back again.
  'orange-hat': {
    pivot: '0 0',
    pose: (p, { h }) => {
      const t = ease(p, 0.05, 0.9);
      return { sx: Math.cos(t * Math.PI * 3), y: -hop(t * 3) * h * 0.22 };
    },
  },
};

function mountParade(root: HTMLElement, signal: AbortSignal): void {
  const hero = root.querySelector<HTMLElement>('.place');
  if (!hero) return;
  const cast = [...hero.querySelectorAll<HTMLElement>('.cutout')].flatMap((el) => {
    const image = el.querySelector<HTMLImageElement>('img');
    const act = ACTS[image?.src.match(/snoopy-([a-z-]+)\.webp/)?.[1] ?? ''];
    if (!image || !act) return [];
    el.style.transformOrigin = act.pivot;
    return [{ el, image, act, shadow: el.querySelector<HTMLElement>('.cutout__shadow') }];
  });

  const clear = () => cast.forEach(({ el, shadow }) => {
    el.style.translate = el.style.rotate = el.style.scale = '';
    if (shadow) shadow.style.opacity = '';
  });

  let sizes: Array<{ w: number; h: number; wide: number }> = [];
  const measure = () => {
    const wide = hero.clientWidth;
    sizes = cast.map(({ el }) => ({ w: el.offsetWidth, h: el.offsetHeight, wide }));
  };
  measure();
  const watch = new ResizeObserver(measure);
  watch.observe(hero);
  for (const { el } of cast) watch.observe(el);
  signal.addEventListener('abort', () => watch.disconnect());

  scrub(hero, 0.62, {
    clear,
    moving: (on) => cast.forEach(({ el }) => { el.style.willChange = on ? 'translate, rotate, scale' : ''; }),
    draw(p) {
      cast.forEach(({ el, act, shadow }, i) => {
        const { x = 0, y = 0, turn = 0, sx = 1, sy = 1, ground = 1 } = act.pose(p, sizes[i]);
        el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        el.style.rotate = `${turn.toFixed(2)}deg`;
        el.style.scale = `${sx.toFixed(3)} ${sy.toFixed(3)}`;
        if (shadow) shadow.style.opacity = clamp01(ground).toFixed(2);
      });
    },
  }, signal);

  // Back from its drawing, the one you picked gives a hop.
  const dialog = root.querySelector<HTMLDialogElement>('[data-viewer="art"]');
  let picked: HTMLImageElement | null = null;
  hero.addEventListener('click', (event) => {
    const el = (event.target as HTMLElement).closest('.cutout');
    picked = cast.find((piece) => piece.el === el)?.image ?? null;
  }, { signal });
  dialog?.addEventListener('close', () => {
    if (!picked || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    picked.animate(
      [
        { translate: '0 0', scale: '1' },
        { translate: '0 0', scale: '1.12 0.84', offset: 0.18 },
        { translate: '0 -28%', scale: '0.94 1.08', offset: 0.5 },
        { translate: '0 0', scale: '1.07 0.92', offset: 0.78 },
        { translate: '0 0', scale: '1' },
      ],
      { duration: 620, delay: 160, easing: 'ease-out' },
    );
    picked = null;
  }, { signal });
}

/** Prints are dealt from below, to one side and then the other. */
function mountDeal(root: HTMLElement, signal: AbortSignal): void {
  const prints = [...root.querySelectorAll<HTMLElement>('.art-print')];
  const deals = arrivals((print, order) => {
    const turn = parseFloat(print.style.getPropertyValue('--turn')) || 0;
    const side = prints.indexOf(print) % 2 ? 1 : -1;
    print.animate(
      [
        { translate: `${side * 34}px 70px`, rotate: `${turn + side * 13}deg`, scale: '1.14', opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { translate: '0 0', rotate: `${turn}deg`, scale: '1', opacity: 1 },
      ],
      { duration: 420, delay: Math.min(order * 55, 280), easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.15)', fill: 'backwards' },
    );
  }, signal);
  deals.arm(prints);

  // And each one leans under the finger or the pointer.
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const wall = root.querySelector<HTMLElement>('[data-gallery]');
  let held: HTMLElement | null = null;
  const rest = () => {
    if (held) held.style.transform = '';
    held = null;
  };
  const lean = (event: PointerEvent) => {
    const print = (event.target as HTMLElement).closest<HTMLElement>('.art-print');
    if (print !== held) rest();
    if (!print || still.matches) return;
    held = print;
    const box = print.getBoundingClientRect();
    const x = clamp01((event.clientX - box.left) / box.width) - 0.5;
    const y = clamp01((event.clientY - box.top) / box.height) - 0.5;
    print.style.transform = `perspective(600px) rotateX(${(-y * 16).toFixed(1)}deg) rotateY(${(x * 16).toFixed(1)}deg)`;
  };
  for (const type of ['pointerdown', 'pointermove'] as const) wall?.addEventListener(type, lean, { signal });
  wall?.addEventListener('pointerleave', rest, { signal });
  wall?.addEventListener('pointercancel', rest, { signal });
  wall?.addEventListener('pointerup', (event) => { if (event.pointerType !== 'mouse') rest(); }, { signal });
  signal.addEventListener('abort', rest);
}

export function mountArtMotion(root: HTMLElement): () => void {
  const controller = new AbortController();
  mountParade(root, controller.signal);
  mountDeal(root, controller.signal);
  return () => controller.abort();
}
