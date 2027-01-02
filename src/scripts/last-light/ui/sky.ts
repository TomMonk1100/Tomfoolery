/** The night sky, all of it out. Starlight lights it again, a star at a time, and every one is something new to fly with. */
import { canLight, SKY, STARS } from '../data/sky';
import type { Save } from '../save';
import { button, h } from './dom';
import { starIcon } from './icons';

export function skyScreen(o: { save: Save; chosen: string; choose(id: string): void; light(id: string): void; back(): void }) {
  const { save } = o, star = STARS.find((s) => s.id === o.chosen) ?? STARS.find((s) => canLight(save.lit, s.id)) ?? STARS[0];
  const lit = save.lit.includes(star.id), open = canLight(save.lit, star.id), short = star.cost - save.starlight;
  const go = button('light', 'll-btn ll-main', () => o.light(star.id), lit ? 'Lit' : !open ? 'Light the one before it first' : short > 0 ? `${short} more starlight` : `Light it, ${star.cost} starlight`);
  go.disabled = lit || !open || short > 0;
  return h('section', { class: 'll-menu ll-sky', 'aria-label': 'The night sky' },
    h('header', {}, h('h2', {}, 'The night sky'), h('p', { class: 'll-purse' }, starIcon(), h('b', {}, save.starlight), h('span', {}, `starlight. ${save.lit.length} of ${STARS.length} stars lit`))),
    h('div', { class: 'll-constellations' }, SKY.map((c) => h('div', { class: `ll-constellation${c.family ? ` ll-f-${c.family}` : ''}` }, h('h3', {}, c.name),
      h('div', { class: 'll-stars' }, c.stars.map((s) => {
        const is = save.lit.includes(s.id), can = canLight(save.lit, s.id);
        const b = button(`star-${s.id}`, `ll-starbtn${is ? ' ll-lit' : can ? ' ll-can' : ''}${can && s.cost <= save.starlight ? ' ll-afford' : ''}${s.id === star.id ? ' ll-sel' : ''}`, () => o.choose(s.id), starIcon(), h('small', {}, is ? 'lit' : s.cost));
        b.setAttribute('aria-label', `${s.name}, ${is ? 'lit' : `${s.cost} starlight`}`);
        b.setAttribute('aria-pressed', String(s.id === star.id));
        return b;
      }))))),
    h('aside', { 'aria-live': 'polite' }, h('div', {}, h('h3', {}, star.name), h('p', {}, star.text)), h('div', { class: 'll-row' }, go, button('back', 'll-btn', o.back, 'Back'))));
}
