/** A radio, the words, two buttons. */
import { SIGNAL } from '../data/signals';
import { answer } from '../sim/run';
import type { Run } from '../sim/run-types';
import { button, h, s } from './dom';

export function signalScreen(o: { run: Run; unlocked: readonly string[]; answer(choice: 0 | 1): void }) {
  const { run } = o;
  if (run.phase.at !== 'signal') return h('section');
  const signal = SIGNAL[run.phase.id];
  return h('section', { class: 'll-menu ll-signal', 'aria-label': 'Signal' },
    h('header', {}, h('h2', {}, 'Signal'), h('p', {}, h('span', {}, `Scrap ${run.scrap}`), h('span', {}, `Lights ${run.lights}`))),
    s('svg', { class: 'll-radio', viewBox: '0 0 48 40', 'aria-hidden': 'true' }, s('path', { d: 'M4 14h40v24H4zM10 14L34 2M31 22a5 5 0 1 0 .1 0M10 22h12M10 27h12M10 32h12' })),
    h('p', { class: 'll-says' }, signal.says),
    h('div', { class: 'll-go' }, signal.choices.map((label, i) => {
      const b = button(`choice-${i}`, 'll-btn', () => o.answer(i as 0 | 1), label);
      b.disabled = answer(run, i as 0 | 1, o.unlocked) === run;
      return b;
    }), run.scrap < 40 && (run.phase.id === 'boiler' || run.phase.id === 'time') ? h('p', { class: 'll-why' }, 'Some of this needs more scrap.') : null));
}
