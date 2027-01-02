/** Pause, with the settings under it. The same panel opens from the start screen and the chart. */
import type { Settings } from '../save';
import type { Cards } from '../sim/types';
import { heldRow } from './cards';
import { button, h } from './dom';
import { FLY } from './words';

export function pauseScreen(o: { title: string; settings: Settings; change(next: Settings): void; resume(): void; quit: { label: string; run(): void } | null; home: (() => void) | null; cards: Cards | null }) {
  const s = o.settings, set = (patch: Partial<Settings>) => o.change({ ...s, ...patch });
  const slider = (key: 'effects', name: string) => h('label', {}, h('span', {}, name),
    h('input', { type: 'range', min: 0, max: 100, step: 10, value: Math.round(s[key] * 100), 'data-key': `set-${key}`, change: (e) => set({ [key]: Number((e.target as HTMLInputElement).value) / 100 }) }));
  const flip = (key: string, name: string, value: string, patch: Partial<Settings>) => {
    const b = button(`set-${key}`, 'll-btn', () => set(patch), h('span', {}, name), h('b', {}, value));
    return b;
  };
  const STYLES = ['smooth', 'hover', 'classic'] as const;
  return h('section', { class: 'll-menu ll-pause', role: 'dialog', 'aria-label': o.title },
    h('header', {}, h('h2', {}, o.title)),
    h('div', { class: 'll-go' },
      button('resume', 'll-btn ll-main', o.resume, o.title === 'Paused' ? 'Resume' : 'Done'),
      o.quit ? button('quit', 'll-btn', o.quit.run, o.quit.label) : null,
      o.home ? button('porch', 'll-btn', o.home, 'Start screen') : null),
    o.cards ? heldRow(o.cards) : null,
    h('div', { class: 'll-settings', role: 'group', 'aria-label': 'Settings' },
      flip('fly', 'Flying', FLY[s.fly], { fly: STYLES[(STYLES.indexOf(s.fly) + 1) % 3] }),
      flip('gentle', 'Gentle night', s.gentle ? 'on' : 'off', { gentle: !s.gentle }),
      slider('effects', 'Sound'),
      flip('shake', 'Shake', s.shake ? 'on' : 'off', { shake: !s.shake }),
      flip('touch', 'Touch buttons', s.touch, { touch: s.touch === 'corner' ? 'classic' : 'corner' }),
      flip('look', 'Picture', s.quality === 'flat' ? 'flat' : s.quality === 'low' ? 'light 3D' : 'full 3D', { quality: s.quality === 'flat' ? 'auto' : s.quality === 'low' ? 'flat' : 'low' }),
      flip('slow', 'Slower game', s.slow ? 'on' : 'off', { slow: !s.slow })),
    h('p', { class: 'll-sub' }, 'Gentle night: more hull, softer falls and weaker Hush, from your next run.'));
}
