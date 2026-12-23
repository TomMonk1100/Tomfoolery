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
export const outfit = (look: AppearanceRecipe, w: number, h: number, hideOuterwear = false) => picture(w, h, (ctx) => {
  const shown = hideOuterwear
    ? { ...look, wardrobe: { ...look.wardrobe, outerwear: 'none' as const } }
    : look;
  const s = h / 146;
  ctx.translate(w / 2 - 120 * s, -170 * s);
  ctx.scale(s, s);
  paintVillager(ctx, shown, { act: 'idle', mood: 'happy', still: true, shadow: false });
});

export type DockIconKind = 'care' | 'play' | 'work' | 'style' | 'home';

/** Bespoke vinyl-storybook icons for the 5-button dock. Clean soft ink, zero clutter. */
export const dockIcon = (kind: DockIconKind, size = 34) => picture(size, size, (ctx) => {
  const s = size / 40;
  ctx.save();
  ctx.scale(s, s);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const ink = '#4b3129';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.9;

  if (kind === 'care') {
    // Warm toast slice tucked behind a little cream mug.
    ctx.fillStyle = '#e5a45b';
    ctx.beginPath();
    ctx.roundRect(7, 8, 19, 20, [8, 8, 4, 4]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8e6bd';
    ctx.beginPath();
    ctx.roundRect(10.5, 11.5, 12, 13, [5, 5, 2.5, 2.5]);
    ctx.fill();
    // Mug
    ctx.fillStyle = '#d9765f';
    ctx.beginPath();
    ctx.arc(31, 24.5, 3.8, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(18, 19, 13.5, 12.5, [2, 2, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath();
    ctx.ellipse(24.75, 19.6, 5.8, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Gentle steam curl
    ctx.strokeStyle = '#9a7a6a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(23, 15.5); ctx.quadraticCurveTo(21.5, 12.5, 24, 10);
    ctx.moveTo(27.5, 15); ctx.quadraticCurveTo(26, 12.2, 28, 10.5);
    ctx.stroke();
  } else if (kind === 'play') {
    // Small golden loaf paired with a floating music note.
    ctx.fillStyle = '#f2c15d';
    ctx.beginPath();
    ctx.moveTo(6, 26);
    ctx.quadraticCurveTo(6, 13.5, 19, 13.5);
    ctx.quadraticCurveTo(32, 13.5, 32, 26);
    ctx.quadraticCurveTo(32, 30, 27, 30);
    ctx.lineTo(11, 30);
    ctx.quadraticCurveTo(6, 30, 6, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Soft highlight & slash scores
    ctx.fillStyle = '#ffe5a3';
    ctx.beginPath();
    ctx.ellipse(15.5, 19.5, 5.5, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9c5a26';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 19.5); ctx.lineTo(18.5, 22.8);
    ctx.moveTo(20.5, 18.8); ctx.lineTo(24.5, 22.2);
    ctx.stroke();
    // Note
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#2f7a5c';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(29.5, 16.5); ctx.lineTo(29.5, 7.5); ctx.lineTo(35.5, 6); ctx.lineTo(35.5, 14.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(27.8, 16.8, 2.7, 2.1, -0.3, 0, Math.PI * 2);
    ctx.ellipse(33.8, 14.8, 2.7, 2.1, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'work') {
    // Neat canvas satchel with warm stitched flap and brass clasp.
    ctx.fillStyle = '#c98650';
    ctx.beginPath();
    ctx.roundRect(7, 15, 26, 16.5, 4);
    ctx.fill();
    ctx.stroke();
    // Handle
    ctx.beginPath();
    ctx.arc(20, 15, 5.2, Math.PI, 0);
    ctx.stroke();
    // Flap
    ctx.fillStyle = '#dba069';
    ctx.beginPath();
    ctx.moveTo(7, 16);
    ctx.lineTo(33, 16);
    ctx.lineTo(33, 22);
    ctx.quadraticCurveTo(20, 26.5, 7, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brass clasp
    ctx.fillStyle = '#ffcf5c';
    ctx.beginPath();
    ctx.roundRect(17.5, 21.2, 5, 5, 1.8);
    ctx.fill();
    ctx.stroke();
    // Subtle stitch dashes
    ctx.strokeStyle = '#fff0d4';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 2.2]);
    ctx.beginPath();
    ctx.moveTo(10, 28.5); ctx.lineTo(30, 28.5);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'style') {
    // Wooden hanger holding a soft sage cardigan.
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(20, 8.8, 2.6, Math.PI * 0.9, Math.PI * 0.15);
    ctx.lineTo(20, 12.2);
    ctx.stroke();
    ctx.fillStyle = '#a5683f';
    ctx.beginPath();
    ctx.moveTo(20, 11.8); ctx.lineTo(7, 18.5); ctx.lineTo(9.5, 20.5); ctx.lineTo(20, 15.2); ctx.lineTo(30.5, 20.5); ctx.lineTo(33, 18.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cardigan draped gently
    ctx.fillStyle = '#6da486';
    ctx.beginPath();
    ctx.moveTo(10.5, 16.5);
    ctx.quadraticCurveTo(20, 14.5, 29.5, 16.5);
    ctx.lineTo(33, 27);
    ctx.lineTo(28.5, 28);
    ctx.lineTo(26.5, 22);
    ctx.lineTo(26.5, 32.5);
    ctx.lineTo(13.5, 32.5);
    ctx.lineTo(13.5, 22);
    ctx.lineTo(11.5, 28);
    ctx.lineTo(7, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Button placket
    ctx.beginPath();
    ctx.moveTo(20, 16.5); ctx.lineTo(20, 32.5);
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    for (const y of [21, 25, 29]) { ctx.beginPath(); ctx.arc(20, y, 1.05, 0, Math.PI * 2); ctx.fill(); }
  } else {
    // Cozy cottage with terracotta roof, cream wall, arched door & glowing window.
    ctx.fillStyle = '#fff3dc';
    ctx.beginPath();
    ctx.roundRect(9.5, 18.5, 21, 13.5, [0, 0, 3, 3]);
    ctx.fill();
    ctx.stroke();
    // Roof
    ctx.fillStyle = '#c86a4e';
    ctx.beginPath();
    ctx.moveTo(5.5, 20);
    ctx.lineTo(20, 7.5);
    ctx.lineTo(34.5, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Arched door
    ctx.fillStyle = '#8b573b';
    ctx.beginPath();
    ctx.roundRect(13.5, 23, 6.2, 9, [3.2, 3.2, 0, 0]);
    ctx.fill();
    ctx.stroke();
    // Warm lit window
    ctx.fillStyle = '#ffdf7e';
    ctx.beginPath();
    ctx.roundRect(22.5, 22, 5.2, 5.2, 1.4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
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
