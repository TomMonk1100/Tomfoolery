/** Choose a card: after a Gate, from a camp in the middle of a flight, or before the first one. Taking it bolts it on. */
import { CARD, withCard } from '../sim/cards';
import { PRICE } from '../sim/run';
import type { Run } from '../sim/run-types';
import type { Cards } from '../sim/types';
import { button, h } from './dom';
import { cardRow, heldRow } from './cards';

export function pickScreen(o: { run: Run; take(i: number | 'scrap'): void; shuffle(): void }) {
  const { run } = o;
  if (run.phase.at !== 'pick') return h('section');
  const { cards, takes } = run.phase;
  return h('section', { class: 'll-menu ll-pick', 'aria-label': `Choose ${takes > 1 ? takes : 'a card'}, ${cards.length} left` },
    h('header', {}, h('h2', {}, takes > 1 ? `Take ${takes} cards` : 'Take a card')),
    cardRow(cards, run.cards, o.take),
    heldRow(run.cards),
    h('footer', {}, run.shuffles ? button('shuffle', 'll-btn', o.shuffle, `Deal again (${run.shuffles})`) : null, button('scrap', 'll-btn', () => o.take('scrap'), `Take ${PRICE.instead} scrap instead`)));
}
/** What someone brought aboard. */
export function giftScreen(o: { who: string; gift: readonly string[]; cards: Cards; take(i: number): void }) {
  return h('section', { class: 'll-menu ll-pick ll-gift', 'aria-label': `${o.who} brought something` },
    h('header', {}, h('h2', {}, `${o.who} brought something`)),
    cardRow(o.gift, o.cards, o.take), heldRow(o.cards, false));
}
/** What a card did to the ship, for the line after taking it. */
export const tookIt = (cards: Cards, id: string) => { const level = withCard(cards, id)[id]; return level > 1 ? `${CARD[id].name}, level ${level}` : `${CARD[id].name} is on the ship`; };
