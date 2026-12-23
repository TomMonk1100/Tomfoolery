import { paintKitty, type KittyAct } from '../art/kitty';
import { paintProp, paintVillager, paintBust, type Prop } from '../art/villager';
import type { AppearanceRecipe } from '../sim/appearance';

export type Child = Node | string | null | undefined | false;

/** A tiny element maker. Everything in the game’s controls is built with it. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'dataset'>> & { aria?: Record<string, string>; data?: Record<string, string> } = {}, ...children: Child[]
): HTMLElementTagNameMap[K] {
  const { aria, data, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(aria ?? {})) node.setAttribute(`aria-${k}`, v);
  Object.assign(node.dataset, data);
  node.append(...children.filter((c): c is Node | string => Boolean(c)));
  return node;
}

export function button(label: Child, className: string, onclick: () => void, name?: string): HTMLButtonElement {
  return el('button', { type: 'button', className, onclick, ...(name ? { aria: { label: name } } : {}) }, label);
}

export function picture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const density = Math.min(2, window.devicePixelRatio || 1);
  const canvas = el('canvas', { width: w * density, height: h * density, aria: { hidden: 'true' } });
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(density, density);
    draw(ctx);
  }
  return canvas;
}

export const propIcon = (prop: Prop, size = 40) => picture(size, size, (ctx) => {
  const s = size / (prop === 'coin' ? 46 : 78);
  ctx.translate(size / 2, size / 2 + size * 0.04);
  ctx.scale(s, s);
  paintProp(ctx, prop, prop === 'coin' ? 0 : 0.24);
});
export const catIcon = (act: KittyAct, size = 40) => picture(size, size, (ctx) => {
  ctx.scale(size / 156, size / 156);
  ctx.translate(-22, -36);
  paintKitty(ctx, { act, still: true, shadow: false });
});
export const bust = (look: AppearanceRecipe, w: number, h: number) => {
  const c = picture(w, h, () => {});
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paintBust(ctx, look, 'calm');
  }
  return c;
};
export const wholePerson = (look: AppearanceRecipe, w: number, h: number) => picture(w, h, (ctx) => {
  const s = h / 268;
  ctx.translate(w / 2 - 120 * s, h - 312 * s);
  ctx.scale(s, s);
  paintVillager(ctx, look, { act: 'idle', mood: 'happy', still: true, shadow: false });
});

/** The same person, close enough to see what a shirt looks like. */
export const outfit = (look: AppearanceRecipe, w: number, h: number) => picture(w, h, (ctx) => {
  const s = h / 146;
  ctx.translate(w / 2 - 120 * s, -170 * s);
  ctx.scale(s, s);
  paintVillager(ctx, look, { act: 'idle', mood: 'happy', still: true, shadow: false });
});

export function tabs<T extends string>(names: Record<T, string>, label: string, choose: (id: T) => void) {
  const all = new Map<T, HTMLButtonElement>();
  const row = el('div', { className: 'pl-tabs', role: 'group', aria: { label } });
  for (const id of Object.keys(names) as T[]) {
    const b = button(names[id], 'pl-tab', () => choose(id));
    all.set(id, b);
    row.append(b);
  }
  return { row, show(id: T) { for (const [k, b] of all) b.setAttribute('aria-pressed', String(k === id)); } };
}

export const swatches = (label: string, colors: readonly { hex: string; label: string }[], current: string, choose: (hex: string) => void) =>
  el('div', { className: 'pl-swatches', role: 'group', aria: { label } }, ...colors.map(({ hex, label: name }) => {
    const b = el('button', { type: 'button', className: 'pl-swatch', title: name, onclick: () => choose(hex), aria: { label: `${label}: ${name}`, pressed: String(hex.toLowerCase() === current.toLowerCase()) } });
    b.style.background = hex;
    return b;
  }));

/** Rebuilds a panel without losing the reader’s place or the keyboard. */
export function redraw(host: HTMLElement, children: Child[]) {
  const active = document.activeElement;
  const at = active && host.contains(active) ? active.getAttribute('aria-label') ?? active.textContent : null;
  const scroller = host.closest<HTMLElement>('.pl-sheet-body');
  const top = scroller?.scrollTop ?? 0;
  host.replaceChildren(...children.filter((c): c is Node | string => Boolean(c)));
  if (scroller) scroller.scrollTop = top;
  if (at) [...host.querySelectorAll<HTMLElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === at)?.focus({ preventScroll: true });
}

export const words = (id: string) => { const s = id.replaceAll('_', ' '); return s[0].toUpperCase() + s.slice(1); };
