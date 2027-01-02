/** The end of a run: won or lost, what it brought home, and what it is for. */
import { HOURS } from '../data/hours';
import { PERSON } from '../data/people';
import type { Run } from '../sim/run-types';
import { heldRow } from './cards';
import { clockFace } from './clock';
import { button, h } from './dom';
import { starIcon } from './icons';
import { ACTS, BOSSES, lastLight } from './words';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** `hour` is the save's, after this run; `turned` whether this run was the one that turned it. */
export function overScreen(o: { run: Run; hour: number; turned: boolean; starlight: number; canBuy: boolean; again(): void; sky(): void; home(): void }) {
  const { run } = o;
  if (run.phase.at !== 'over') return h('section');
  const { won, why } = run.phase, dawn = won && o.turned && o.hour >= HOURS.length, next = HOURS[Math.min(HOURS.length - 1, o.hour)];
  const fact = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));
  const stop = run.layer >= 4 ? BOSSES[run.act] : `${ACTS[run.act]}, stop ${Math.max(0, run.layer) + 1} of 5`;
  return h('section', { class: `ll-menu ll-over${won ? ' ll-won' : ''}${dawn ? ' ll-dawn' : ''}`, 'aria-label': 'End of run' },
    clockFace(o.hour),
    h('h2', {}, dawn ? 'Good morning.' : won ? 'The Engine lights.' : 'The ship is lost'),
    h('p', { class: 'll-says' }, won ? HOURS[run.hour].says : lastLight(ACTS[run.act], run.home.length)),
    won && o.turned && !dawn ? h('p', { class: 'll-rule' }, h('b', {}, `The clock says ${next.time.toLowerCase()}. ${HOURS.length - o.hour} ${HOURS.length - o.hour === 1 ? 'hour' : 'hours'} to dawn.`), ` Next time: ${next.rule.charAt(0).toLowerCase()}${next.rule.slice(1)}`) : null,
    h('p', { class: 'll-earned' }, starIcon(), h('b', {}, `+${run.stars}`), h('span', {}, `starlight. You have ${o.starlight}.`)),
    h('dl', { class: 'll-facts' }, won ? null : fact('Reached', stop), !won && why ? fact('Last', why) : null, fact('Hush', String(run.kills)), fact('Flights', String(run.flights)), fact('Time', clock(run.time))),
    run.home.length ? h('p', { class: 'll-homes' }, h('b', {}, 'Home: '), run.home.map((id) => PERSON[id]?.name ?? id).join(', ')) : null,
    heldRow(run.cards),
    h('div', { class: 'll-row' }, button('sky', `ll-btn${o.canBuy ? ' ll-main' : ''}`, o.sky, o.canBuy ? 'Light a star' : 'The sky'), button('again', `ll-btn${o.canBuy ? '' : ' ll-main'}`, o.again, 'Fly again'), button('porch', 'll-btn', o.home, 'Home')));
}
