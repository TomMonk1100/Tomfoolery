/** Keyboard, touch and gamepad, turned into the five buttons of section 11. */
import type { Input } from '../sim/types';
import { button, h, s } from './dom';
import { icon } from './icons';

type Key = keyof Input;
const KEYS: Record<string, Key> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'thrust', ArrowUp: 'thrust', KeyW: 'thrust', ShiftLeft: 'ability', ShiftRight: 'ability', ArrowDown: 'ability', KeyS: 'ability', KeyE: 'skill', KeyQ: 'skill', KeyF: 'skill' };
const NAMES: Record<Key, string> = { left: 'Turn left', right: 'Turn right', thrust: 'Thrust', ability: 'Dash', skill: 'Skill' };
const ICONS: Record<Key, string> = { left: 'M15 4L7 12l8 8', right: 'M9 4l8 8-8 8', thrust: 'M12 3l9 13-9-5-9 5zM8 18h8l-4 4z', ability: 'M12 3l9 9-9 9-9-9z', skill: 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z' };

export function createInput(o: { signal: AbortSignal; root: HTMLElement; touch: HTMLElement; playing(): boolean; pause(): void; toggle(): void }) {
  const { signal } = o;
  const keys = new Set<string>(), held = new Map<number, Key>();
  let latched = false, skilled = false, padStart = false, seenTouch = window.matchMedia('(pointer: coarse)').matches;

  const buttons = {} as Record<Key, HTMLButtonElement>;
  for (const k of Object.keys(NAMES) as Key[]) {
    const b = button(`t-${k}`, `ll-tbtn ll-t-${k}`, () => {}, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: ICONS[k] })));
    b.setAttribute('aria-label', NAMES[k]);
    b.tabIndex = -1;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); held.set(e.pointerId, k); if (k === 'ability') latched = true; if (k === 'skill') skilled = true; b.classList.add('ll-down'); }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(type, (e) => { held.delete(e.pointerId); b.classList.remove('ll-down'); }, { signal });
    b.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    buttons[k] = b;
  }
  const pair = h('div', { class: 'll-pair' }), zones = [h('div'), h('div'), h('div')];
  o.touch.replaceChildren(...zones);
  function layout(kind: 'corner' | 'classic') {
    o.touch.dataset.layout = kind;
    const { left, right, thrust, ability, skill } = buttons;
    pair.replaceChildren(skill, ability);
    if (kind === 'classic') { zones[0].append(left); zones[1].append(pair, thrust); zones[2].append(right); }
    else { zones[0].append(left, right); zones[2].append(pair, thrust); }
  }
  layout('corner');

  function clear() {
    keys.clear();
    held.clear();
    latched = skilled = false;
    Object.values(buttons).forEach((b) => b.classList.remove('ll-down'));
  }
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) o.toggle(); return; }
    const k = KEYS[e.code];
    // A key still held from the flight must not press the next screen's button.
    if (e.repeat && !o.playing() && (e.code === 'Space' || e.code === 'Enter') && o.root.contains(e.target as Node) && (e.target as Element).closest('button')) { e.preventDefault(); return; }
    if (!k || !o.playing()) return;
    // A focused button keeps Space for itself; the flight takes every other key.
    e.preventDefault();
    if (!keys.has(e.code) && k === 'ability') latched = true;
    if (!keys.has(e.code) && k === 'skill') skilled = true;
    keys.add(e.code);
  }, { signal });
  window.addEventListener('keyup', (e) => {
    if (keys.delete(e.code) && o.playing()) e.preventDefault();
  }, { signal });
  window.addEventListener('blur', clear, { signal });
  o.root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') seenTouch = true; }, { signal, capture: true });

  /** Called once a frame. */
  function read(): Input {
    const out: Input = { left: false, right: false, thrust: false, ability: latched, skill: skilled };
    for (const code of keys) out[KEYS[code]] = true;
    for (const k of held.values()) out[k] = true;
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const x = pad.axes[0] ?? 0, down = (i: number) => !!pad.buttons[i]?.pressed;
      out.left ||= x < -0.35 || down(14);
      out.right ||= x > 0.35 || down(15);
      out.thrust ||= down(0);
      out.ability ||= down(2);
      out.skill ||= down(3) || down(1);
      if (down(9) && !padStart) o.toggle();
      padStart = down(9);
      break;
    }
    return out;
  }
  /** Dresses the two action buttons: what is on them, and how far back they are, 0 to 1. */
  const worn: Partial<Record<Key, string>> = {};
  function dress(k: 'ability' | 'skill', id: string, back: number, teach: boolean) {
    const b = buttons[k];
    if (worn[k] !== id) { worn[k] = id; b.replaceChildren(icon(id)); }
    b.style.setProperty('--back', String(back));
    b.classList.toggle('ll-ready', back >= 1);
    b.classList.toggle('ll-teachme', teach);
  }
  return { read, clear, dress, layout, used: () => { latched = skilled = false; }, isTouch: () => seenTouch };
}
