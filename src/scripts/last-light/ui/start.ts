/** The porch: what the game is for, the clock, and one big button. */
import { HOURS } from '../data/hours';
import { PERSON } from '../data/people';
import { canLight, STARS, unlockedFrames } from '../data/sky';
import type { Save } from '../save';
import { FRAMES } from '../sim/ship';
import { clockFace } from './clock';
import { button, h } from './dom';
import { starIcon } from './icons';
import { FIRST_START } from './words';

export function startScreen(o: { save: Save; hour: number; setHour(h: number): void; board(frame: string): void; ride(id: string): void; play(): void; carryOn(): void; sky(): void; settings(): void }) {
  const { save } = o, waiting = !!save.run && save.run.phase.at !== 'over', fresh = !save.runs && !waiting && !save.hour;
  const open = unlockedFrames(save.lit), most = Math.min(HOURS.length - 1, save.hour), frame = FRAMES.find((f) => f.id === save.frame) ?? FRAMES[0];
  const buy = STARS.some((s) => canLight(save.lit, s.id) && s.cost <= save.starlight), people = [...new Set(['bramble', ...save.people])];
  const turn = (by: number, label: string, text: string) => { const b = button(`hour-${by}`, 'll-btn', () => o.setHour(o.hour + by), text); b.setAttribute('aria-label', label); b.disabled = o.hour + by < 0 || o.hour + by > most; return b; };
  return h('section', { class: `ll-menu ll-start${fresh ? ' ll-fresh' : ''}`, 'aria-label': 'Last Light' },
    h('div', { class: 'll-start-main' },
      h('h2', {}, 'Last Light'),
      fresh ? h('p', { class: 'll-intro' }, FIRST_START.map((line) => h('span', {}, line))) : null,
      h('div', { class: 'll-start-clock' }, clockFace(save.hour, o.hour),
        h('div', {},
          most ? h('div', { class: 'll-hour' }, turn(-1, 'An easier hour', '◀'), h('b', {}, HOURS[o.hour].time), turn(1, 'A harder hour', '▶')) : h('b', {}, HOURS[0].time),
          most ? h('p', { class: 'll-rule' }, o.hour ? [h('b', {}, `${o.hour + 1} of 12. New: `), HOURS[o.hour].rule, o.hour > 1 ? ' And everything before it.' : null] : HOURS[0].rule) : null,
          h('p', { class: 'll-goal' }, save.hour >= HOURS.length ? 'The sun is up. You can still fly any hour of the night.' : ['Reach the First Engine and the night gets ', h('b', {}, 'one hour shorter'), `. ${save.hour ? `${HOURS.length - save.hour} to go` : 'Twelve hours'} until dawn.`]))),
      h('div', { class: 'll-go' },
        waiting ? button('carry', 'll-btn ll-main', o.carryOn, 'Carry on') : null,
        button('play', `ll-btn${waiting ? '' : ' ll-main'}`, o.play, waiting ? 'New run' : 'Fly'),
        h('div', { class: 'll-row' }, fresh && !save.starlight ? null : button('sky', `ll-btn${buy ? ' ll-glow' : ''}`, o.sky, starIcon(), `The sky, ${save.starlight} starlight`), button('settings', 'll-btn', o.settings, 'Settings'))),
      fresh ? null : h('div', { class: 'll-crew' },
        h('label', {}, h('span', {}, 'Ship'), h('select', { 'data-key': 'frame', change: (e) => o.board((e.target as HTMLSelectElement).value) }, FRAMES.map((f) => h('option', { value: f.id, selected: f.id === frame.id, disabled: !open.includes(f.id) }, open.includes(f.id) ? f.name : `${f.name} (in the sky)`))), h('small', {}, frame.text)),
        h('label', {}, h('span', {}, 'Co-pilot'), h('select', { 'data-key': 'ride', change: (e) => o.ride((e.target as HTMLSelectElement).value) }, people.map((id) => h('option', { value: id, selected: save.coPilot === id }, PERSON[id].name))), h('small', {}, PERSON[save.coPilot].gift))),
      h('a', { class: 'll-oldgame', href: '/game/', 'data-key': 'old' }, 'The old Moon Lander')));
}
