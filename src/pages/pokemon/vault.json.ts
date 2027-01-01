import type { APIRoute } from 'astro';
import vault from '../../data/collection-vault.json';
import cardImagesData from '../../data/card-images.json';

interface VaultCard {
  category: string;
  set: string;
  name: string;
  number: string;
  rarity: string;
  variant: string;
  grade: string;
  condition: string;
  qty: number;
  dateAdded: string;
}

const PINNED_SETS = ['Chaos Rising', 'Destined Rivals'];

function numericOrder(num: string): number {
  const m = String(num || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 999999;
}

function hitRank(rarity: string): number {
  if (/special illustration|hyper/i.test(rarity)) return 5;
  if (/illustration rare|secret/i.test(rarity)) return 4;
  if (/ultra rare|shiny/i.test(rarity)) return 3;
  if (/double rare|holo/i.test(rarity)) return 2;
  return 1;
}

const IMG_BASES: Array<[string, string]> = [
  ['https://images.scrydex.com/pokemon/', '/small'],
  ['https://images.pokemontcg.io/', '.png'],
];

function packImg(url: string): string {
  if (!url) return '';
  for (let i = 0; i < IMG_BASES.length; i++) {
    const [prefix, suffix] = IMG_BASES[i];
    if (url.startsWith(prefix) && url.endsWith(suffix)) {
      return `${i}:${url.slice(prefix.length, url.length - suffix.length)}`;
    }
  }
  return url;
}

export const GET: APIRoute = () => {
  const imageMap = cardImagesData.images as Record<string, string>;
  const setMap = new Map<string, VaultCard[]>();
  for (const card of vault.cards as VaultCard[]) {
    if (!setMap.has(card.set)) setMap.set(card.set, []);
    setMap.get(card.set)!.push(card);
  }

  const sets = [...setMap.entries()]
    .map(([setName, cards]) => {
      const sortedCards = [...cards].sort((a, b) => {
        const diff = numericOrder(a.number) - numericOrder(b.number);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      });

      const totalQty = sortedCards.reduce((sum, c) => sum + (c.qty || 1), 0);
      const uniqueNumbers = new Set(sortedCards.map((c) => c.number || c.name)).size;
      const latestDate = sortedCards.reduce(
        (max, c) => (c.dateAdded && c.dateAdded > max ? c.dateAdded : max),
        '',
      );

      const previews: string[] = [];
      const seenPreview = new Set<string>();
      const byHit = [...sortedCards].sort((a, b) => hitRank(b.rarity) - hitRank(a.rarity));
      for (const c of byHit) {
        const img = c.number ? imageMap[`${c.set}::${c.number}`] : undefined;
        if (img && !seenPreview.has(img)) {
          seenPreview.add(img);
          previews.push(packImg(img));
          if (previews.length >= 3) break;
        }
      }

      return {
        name: setName,
        totalQty,
        uniqueCount: uniqueNumbers,
        latestDate,
        previews,
        badge:
          setName === 'Chaos Rising'
            ? 'active'
            : setName === 'Destined Rivals'
              ? 'complete'
              : null,
        cards: sortedCards.map((c) => {
          const out: Record<string, string | number> = {
            n: c.name,
            num: c.number,
            r: c.rarity,
          };
          if (c.variant && c.variant !== 'Normal') out.v = c.variant;
          if (c.grade && c.grade !== 'Ungraded') out.g = c.grade;
          if (c.condition && c.condition !== 'Near Mint') out.c = c.condition;
          if (c.qty && c.qty !== 1) out.q = c.qty;
          if (c.dateAdded) out.d = c.dateAdded;
          const img = c.number ? imageMap[`${c.set}::${c.number}`] ?? '' : '';
          if (img) out.img = packImg(img);
          return out;
        }),
      };
    })
    .sort((a, b) => {
      const pa = PINNED_SETS.indexOf(a.name);
      const pb = PINNED_SETS.indexOf(b.name);
      if (pa !== -1 || pb !== -1) {
        if (pa === -1) return 1;
        if (pb === -1) return -1;
        return pa - pb;
      }
      return b.totalQty - a.totalQty || a.name.localeCompare(b.name);
    });

  return new Response(JSON.stringify({ imgBases: IMG_BASES, sets }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
