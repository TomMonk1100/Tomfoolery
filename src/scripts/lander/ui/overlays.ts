import { DIFF_MODS } from '../stats';
import type { Difficulty, TrailDef } from '../types';

interface ShopRow {
  kind: 'chassis' | 'charm' | 'paint' | 'trail' | 'sky';
  id: string;
  name: string;
  price: number;
  /** What the player has to spend. */
  stardust: number;
  owned: boolean;
  equipped: boolean;
  art?: string;
  about?: string;
  perk?: string;
}

/** One thing on the hangar's shelves, with the button that buys or fits it. */
export function shopRowHtml(item: ShopRow): string {
  const { kind, id, name, price } = item;
  const action = item.equipped
    ? '<span class="deck__chip deck__chip--on">In use</span>'
    : item.owned
      ? `<button data-shop="equip:${kind}:${id}" class="deck__chip" aria-label="Use ${name}">Use</button>`
      : `<button data-shop="buy:${kind}:${id}" class="deck__chip ${item.stardust >= price ? 'deck__chip--buy' : 'deck__chip--dear'}" aria-label="Buy ${name} for ${price} stardust">✦ ${price}</button>`;
  return `<div class="deck__row">
    ${item.art ?? ''}
    <div><strong>${name}</strong>${item.about ? `<small>${item.about}</small>` : ''}${item.perk ? `<small>${item.perk}</small>` : ''}</div>
    ${action}
  </div>`;
}

export function trailSwatch(td: TrailDef): string {
  return td.colors === 'rainbow'
    ? 'linear-gradient(90deg,#e05a5a,#d9a441,#94b03d,#7ba7c7,#b07bd6)'
    : td.colors === 'stardust'
      ? 'linear-gradient(90deg,#F4EBDA,#FFC94A)'
      : `linear-gradient(90deg,${(td.colors as string[]).join(',')})`;
}

export function diffButtonsHtml(difficulty: Difficulty, bestFor: (d: Difficulty) => number): string {
  return `<div class="launch-diff" role="group" aria-label="Difficulty">${(Object.keys(DIFF_MODS) as Difficulty[]).map(d => {
    const mod = DIFF_MODS[d];
    const best = bestFor(d);
    return `<button data-diff="${d}" aria-pressed="${d === difficulty}" title="${mod.blurb}${best ? ' · Best ' + best : ''}">${mod.label}</button>`;
  }).join('')}</div><p class="launch-note">${DIFF_MODS[difficulty].blurb}</p>`;
}
