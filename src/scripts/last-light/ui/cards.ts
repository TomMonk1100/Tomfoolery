/** A card's face, the cards to choose from, and the row of everything held. */
import { CARD, FAMILIES, heldIn, maxLevel } from '../sim/cards';
import type { Cards } from '../sim/types';
import { button, h, type Child } from './dom';
import { icon } from './icons';
import { SLOT_HOW, SLOTS } from './words';

export const pips = (n: number, of: number) => h('span', { class: 'll-pips', role: 'img', 'aria-label': `Level ${n}` }, Array.from({ length: of }, (_, i) => h('i', { class: i < n ? 'll-on' : '' })));

/** One card as a button. It says what it does, what level it would be, and what it would replace. */
export function cardButton(key: string, id: string, cards: Cards, take: () => void, extra: Child = null, n = 0) {
  const c = CARD[id], have = cards[id] ?? 0, old = (c.slot === 'dash' || c.slot === 'skill') && !have ? heldIn(cards, c.slot) : undefined;
  const kind = c.with ? `${FAMILIES[c.family].name} + ${FAMILIES[c.with].name}` : FAMILIES[c.family].name;
  return button(key, `ll-card ll-f-${c.family}${c.with ? ` ll-fuse ll-w-${c.with}` : ''}`, take,
    h('span', { class: 'll-card-top' }, h('span', {}, kind), h('span', {}, SLOTS[c.slot])),
    icon(id), h('b', {}, c.name), h('span', { class: 'll-card-how' }, SLOT_HOW[c.slot]),
    h('span', { class: 'll-card-text' }, c.text, have ? h('strong', {}, `Level ${have + 1}: ${c.more.charAt(0).toLowerCase()}${c.more.slice(1)}`) : null),
    h('span', { class: 'll-card-foot' }, have ? [`Level ${have + 1}`, pips(have + 1, maxLevel(id))] : old ? `Replaces ${CARD[old].name}` : c.slot === 'fusion' ? 'New fusion' : 'New', extra, n ? h('kbd', {}, n) : null));
}

/** A row of cards. Left and right move between them, 1 to 5 take one; a click only counts once the row has settled. */
export function cardRow(ids: readonly string[], cards: Cards, take: (i: number) => void) {
  const born = performance.now(), row = h('div', { class: 'll-cards', role: 'group', tabindex: -1, 'data-key': 'cards', 'aria-label': 'Cards to choose from' });
  const safe = (i: number) => { if (performance.now() - born > 350) take(i); };
  const all = ids.map((id, i) => cardButton(`card-${i}`, id, cards, () => safe(i), null, i + 1));
  row.append(...all);
  row.addEventListener('keydown', (e) => {
    const at = all.indexOf(document.activeElement as HTMLButtonElement), way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, n = Number(e.key);
    if (way) { all[at < 0 ? (way > 0 ? 0 : all.length - 1) : (at + way + all.length) % all.length].focus(); e.preventDefault(); }
    else if (n >= 1 && n <= all.length) { safe(n - 1); e.preventDefault(); }
  });
  return row;
}

/** Everything on the ship, as small tiles; pressing one says what it does underneath. */
export function heldRow(cards: Cards, words = true) {
  const says = h('p', { class: 'll-held-says', 'aria-live': 'polite' });
  const ids = Object.keys(cards).filter((id) => CARD[id]);
  const order = ['gun', 'dash', 'skill', 'fusion', 'charm'];
  ids.sort((a, b) => order.indexOf(CARD[a].slot) - order.indexOf(CARD[b].slot));
  const tiles = ids.map((id) => {
    const c = CARD[id], b = button(`held-${id}`, `ll-tile ll-f-${c.family}`, () => { says.textContent = `${c.name}, ${SLOT_HOW[c.slot].toLowerCase()}. ${c.text}${cards[id] > 1 ? ` Level ${cards[id]}.` : ''}`; }, icon(id), maxLevel(id) > 1 ? pips(cards[id], maxLevel(id)) : null);
    b.setAttribute('aria-label', `${c.name}, level ${cards[id]}`);
    b.title = `${c.name}: ${c.text}`;
    return b;
  });
  return h('div', { class: 'll-held' }, h('div', { class: 'll-tiles', role: 'group', 'aria-label': 'On your ship' }, tiles), words ? says : null);
}
