/** The end of a run: the script of section 8, how far it got, and who is home. */
import { PERSON } from '../data/people';
import type { Run } from '../sim/run-types';
import { button, h } from './dom';
import { miniShip } from './map';
import { ACTS, BOSSES, CAME_BACK, ENDING, lastLight } from './words';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function overScreen(o: { run: Run; again(): void; home(): void }) {
  const { run } = o;
  if (run.phase.at !== 'over') return h('section');
  const { won, why } = run.phase;
  const stop = run.layer >= 4 ? BOSSES[run.act] : `stop ${Math.max(0, run.layer) + 1} of 5`;
  const fact = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));
  return h('section', { class: `ll-menu ll-over${won ? ' ll-won' : ''}`, 'aria-label': 'End of run' },
    h('header', {}, h('h2', {}, won ? 'The clock strikes one.' : 'Out of lights')),
    h('p', { class: 'll-says' }, won ? ENDING : lastLight(ACTS[run.act], run.home.length)),
    won ? null : h('p', { class: 'll-back' }, CAME_BACK),
    h('div', { class: 'll-tally' }, miniShip(run.build),
      h('dl', {}, fact('Reached', `Act ${run.act + 1}, ${stop}`), fact('Flights', String(run.flights)), fact('Time', clock(run.time)), !won && why ? fact('Last', why) : null)),
    run.home.length ? h('ul', { class: 'll-credits', 'aria-label': 'Brought home' }, run.home.map((id) => h('li', {}, h('b', {}, PERSON[id]?.name ?? id), ` “${PERSON[id]?.words ?? ''}”`))) : null,
    h('div', { class: 'll-row' }, button('again', 'll-btn ll-main', o.again, 'Again'), button('porch', 'll-btn', o.home, 'Start screen')));
}
