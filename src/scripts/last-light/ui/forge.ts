/** The Night Market: three cards, one more level for something you have, and lights. */
import { CARD, maxLevel } from '../sim/cards';
import { buy, lightPrice, mend, PRICE, restock, restockPrice, sharpen } from '../sim/run';
import type { Run } from '../sim/run-types';
import { cardButton, pips } from './cards';
import { button, h } from './dom';
import { icon } from './icons';

export function forgeScreen(o: { run: Run; unlocked: readonly string[]; set(next: Run): void; leave(): void }) {
  const { run } = o;
  if (run.phase.at !== 'forge') return h('section');
  const buyable = <T extends HTMLButtonElement>(b: T, next: Run) => { b.disabled = next === run; return b; };
  const can = Object.keys(run.cards).filter((id) => CARD[id] && run.cards[id] < maxLevel(id));
  return h('section', { class: 'll-menu ll-market', 'aria-label': 'The Night Market' },
    h('header', {}, h('h2', {}, 'The Night Market'), h('p', {}, h('b', {}, `${run.scrap} scrap`), h('span', {}, `Lights ${run.lights} of ${run.maxLights}`))),
    h('div', { class: 'll-cards', role: 'group', 'aria-label': 'Cards for sale' }, run.phase.shelf.map((id, i) => (id
      ? buyable(cardButton(`shelf-${i}`, id, run.cards, () => o.set(buy(run, i)), h('em', {}, `${PRICE.card} scrap`)), buy(run, i))
      : h('div', { class: 'll-card ll-sold' }, 'Sold')))),
    can.length ? h('div', { class: 'll-sharpen' }, h('h3', {}, `One more level, ${PRICE.sharpen} scrap`), h('div', { class: 'll-tiles' }, can.map((id) => {
      const b = button(`sharpen-${id}`, `ll-tile ll-named ll-f-${CARD[id].family}`, () => o.set(sharpen(run, id)), icon(id), h('span', {}, CARD[id].name), pips(run.cards[id] + 1, maxLevel(id)));
      b.title = CARD[id].more;
      return buyable(b, sharpen(run, id));
    }))) : null,
    h('footer', {},
      buyable(button('mend', 'll-btn', () => o.set(mend(run)), run.lights >= run.maxLights ? 'All lights lit' : `A light back, ${lightPrice(run)} scrap`), mend(run)),
      buyable(button('restock', 'll-btn', () => o.set(restock(run, o.unlocked)), `New cards, ${restockPrice(run)} scrap`), restock(run, o.unlocked)),
      button('leave', 'll-btn ll-main', o.leave, 'Leave')));
}
