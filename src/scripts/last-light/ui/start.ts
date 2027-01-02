/** The porch, for now: Play, Carry on, how hard, and the way back to the old game. */
import { PERSON } from '../data/people';
import type { Save } from '../save';
import type { Difficulty, FlyStyle } from '../sim/types';
import { button, h } from './dom';
import { FIRST_START, FLY, FLY_SAYS } from './words';

const HARD: [Difficulty, string, string][] = [['cadet', 'Cadet', '4 lights'], ['pilot', 'Pilot', '3 lights'], ['ace', 'Ace', '2 lights']];

export function startScreen(o: { save: Save; difficulty: Difficulty; fly: FlyStyle; flyAs(s: FlyStyle): void; choose(d: Difficulty): void; crew: string[]; coPilot: string; ride(id: string): void; play(): void; carryOn(): void; settings(): void }) {
  const waiting = !!o.save.run && o.save.run.phase.at !== 'over';
  return h('section', { class: 'll-menu ll-start', 'aria-label': 'Last Light' },
    h('header', {}, h('h2', {}, 'Last Light'), o.save.seen.includes('intro') ? null : h('p', { class: 'll-intro' }, FIRST_START.map((line) => h('span', {}, line)))),
    h('div', { class: 'll-go' },
      waiting ? button('carry', 'll-btn ll-main', o.carryOn, 'Carry on') : null,
      button('play', `ll-btn${waiting ? '' : ' ll-main'}`, o.play, waiting ? 'New run' : 'Play'),
      h('div', { class: 'll-hard', role: 'radiogroup', 'aria-label': 'Difficulty' }, HARD.map(([id, name, what]) =>
        h('button', { type: 'button', class: `ll-btn${o.difficulty === id ? ' ll-sel' : ''}`, role: 'radio', 'aria-checked': String(o.difficulty === id), 'data-key': `hard-${id}`, click: () => o.choose(id) }, name, h('small', {}, what)))),
      h('div', { class: 'll-hard', role: 'radiogroup', 'aria-label': 'Flying' }, (Object.keys(FLY) as FlyStyle[]).map((id) =>
        h('button', { type: 'button', class: `ll-btn${o.fly === id ? ' ll-sel' : ''}`, role: 'radio', 'aria-checked': String(o.fly === id), 'data-key': `fly-${id}`, click: () => o.flyAs(id) }, FLY[id], h('small', {}, FLY_SAYS[id])))),
      h('label', { class: 'll-copilot' }, h('span', {}, 'Co-pilot'), h('select', { 'data-key': 'ride', change: (e) => o.ride((e.target as HTMLSelectElement).value) },
        o.crew.map((id) => h('option', { value: id, selected: o.coPilot === id }, PERSON[id]?.name ?? id))),
        h('small', {}, PERSON[o.coPilot]?.gift)),
      h('div', { class: 'll-row' }, button('settings', 'll-btn', o.settings, 'Settings'), h('a', { class: 'll-btn', href: '/game/', 'data-key': 'old' }, 'The old game'))));
}
