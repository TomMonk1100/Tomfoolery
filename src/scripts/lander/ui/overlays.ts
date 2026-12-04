import { RARITY } from '../stats';
import { DIFF_MODS } from '../stats';
import { UPGRADES, PAINTS, TRAILS, SKIES } from '../upgrades';
import type { Difficulty, TrailDef, UpgradeId } from '../types';

export function upgradeListHtml(pickedUpgrades: UpgradeId[]): string {
  if (pickedUpgrades.length === 0) return '<p class="text-xs text-muted mt-2">No upgrades yet.</p>';
  const counts = new Map<UpgradeId, number>();
  pickedUpgrades.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
  return '<div class="flex flex-wrap gap-2 mt-3 justify-center">' +
    Array.from(counts.entries()).map(([id, n]) => {
      const def = UPGRADES.find((u) => u.id === id)!;
      const color = RARITY[def.rarity].color;
      return `<span class="badge border px-2 py-1" style="border-color:${color}">${def.icon} ${def.name}${n > 1 ? ` ×${n}` : ''}</span>`;
    }).join('') + '</div>';
}

export function shopItemHtml(
  kind: 'paint' | 'trail' | 'sky', id: string, name: string, price: number, swatch: string,
  cosmetics: { owned: string[]; paint: string; trail: string; sky: string }
): string {
  const owned = cosmetics.owned.includes(id);
  const equipped = cosmetics[kind] === id;
  // px-3 py-2.5 (not the tighter px-2 py-1 badges use elsewhere) keeps this
  // at/near the 44px touch-target minimum — these are tappable purchase
  // actions on a scrolling mobile list, not inline text badges.
  const action = equipped
    ? `<span class="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full" style="color:#74EC98;background:rgba(116,236,152,0.12);border:1px solid rgba(116,236,152,0.35)">equipped</span>`
    : owned
      ? `<button data-shop="equip:${kind}:${id}" class="hangar-pill px-3 py-1.5 cursor-pointer">equip</button>`
      : `<button data-shop="buy:${kind}:${id}" class="hangar-pill hangar-pill--accent px-3 py-1.5 cursor-pointer">✨ ${price}</button>`;
  return `
    <div class="flex items-center gap-3 py-2 border-b" style="border-color:rgba(166,184,212,0.16)">
      <span class="inline-block w-9 h-5 rounded border shrink-0" style="background:${swatch};border-color:rgba(255,247,232,0.28)"></span>
      <span class="flex-1 text-left font-mono text-xs sm:text-sm" style="color:${equipped ? '#74EC98' : '#FFF7E8'}">${name}</span>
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
  return `<div class="flex gap-2 justify-center mt-3">${(Object.keys(DIFF_MODS) as Difficulty[]).map((d) => {
    const mod = DIFF_MODS[d];
    const active = d === difficulty;
    return `<button data-diff="${d}" class="diff-card${active ? ' is-active' : ''}">
      <div class="diff-card-title">${mod.label}</div>
      <div class="diff-card-blurb">${mod.blurb}</div>
      <div class="diff-card-best">best: ${bestFor(d) || '—'}</div>
    </button>`;
  }).join('')}</div>`;
}

export { PAINTS, TRAILS, SKIES };
