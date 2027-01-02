/** One of three parts, each shown with what it does to your ship. */
import { PART } from '../sim/parts';
import { rewardOf } from '../sim/rewards';
import type { Run } from '../sim/run-types';
import { button, h } from './dom';
import { icon, rewardBadge } from './icons';
import { bestWith, sparks, statList } from './stats';

export function pickScreen(o: { run: Run; chosen: number; choose(i: number): void; take(i: number | 'scrap'): void }) {
  const { run } = o;
  if (run.phase.at !== 'pick') return h('section');
  const offers = run.phase.offers, at = Math.min(o.chosen, offers.length - 1), part = PART[offers[at].part], after = bestWith(run.build, part.id, run.act);
  return h('section', { class: 'll-menu ll-pick', 'aria-label': 'Pick one' },
    h('header', {}, h('h2', {}, 'Pick one'), h('p', {}, h('span', {}, `Scrap ${run.scrap}`))),
    h('div', { class: 'll-offers', role: 'group', 'aria-label': 'Parts on offer' }, offers.map((offer, i) => {
      const d = PART[offer.part], spark = sparks(run.build, d.id, run.act), gives = rewardOf(d.id);
      const b = button(`offer-${i}`, `ll-offer ll-r-${d.rarity}${i === at ? ' ll-sel' : ''}`, () => o.choose(i), icon(d.id), h('b', {}, d.name), gives ? rewardBadge(gives) : null, h('small', {}, `${d.rarity} ${d.class}`), spark ? h('em', {}, spark) : null);
      b.setAttribute('aria-pressed', String(i === at));
      return b;
    })),
    h('div', { class: 'll-detail', 'aria-live': 'polite' },
      h('div', {}, h('p', {}, part.text), part.hotText ? h('p', { class: 'll-hottext' }, `♨ By a boiler: ${part.hotText}`) : null, h('p', { class: 'll-sub' }, after ? 'On your ship, in its best place:' : 'No room for it as the ship is. It goes to the hold.')),
      after ? statList(run.build, after, run.act) : null),
    h('footer', {}, button('take-scrap', 'll-btn', () => o.take('scrap'), 'Take 20 scrap instead'), button('take', 'll-btn ll-main', () => o.take(at), 'Take it')));
}
