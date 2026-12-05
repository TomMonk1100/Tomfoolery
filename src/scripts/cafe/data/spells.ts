import type { SpellDef, SpellId, MarketStock } from '../types';

export const SPELLS: SpellDef[] = [
  {
    id: 'force_golden',
    name: 'Force Golden Order',
    hotkey: '1',
    cost: 45,
    icon: '✨',
    description: 'Immediately summons a Golden Event (Frenzy, Click Frenzy, Building Special, or Veil Slip) for combo stacking.'
  },
  {
    id: 'overclock',
    name: 'Double-Shot Overclock',
    hotkey: '2',
    cost: 30,
    icon: '⚡',
    description: '+40% Combo Heat and 3× Click Power for 12s.'
  },
  {
    id: 'crank_lamps',
    name: 'Crank Heat Lamps',
    hotkey: '3',
    cost: 35,
    icon: '🔥',
    description: 'Activates 2× Tell Tip buff (15s) and sparks immediate lizard tells across the café.'
  },
  {
    id: 'drop_checks',
    name: 'Drop All Checks',
    hotkey: '4',
    cost: 50,
    icon: '🧾',
    description: 'Pops all seated Baskers at 150% payout (or seats 2 Baskers + 2× CPS for 10s if none seated).'
  }
];

export const SPELL_MAP: Record<SpellId, SpellDef> = {
  force_golden: SPELLS[0],
  overclock: SPELLS[1],
  crank_lamps: SPELLS[2],
  drop_checks: SPELLS[3]
};

export function createInitialMarket(): MarketStock[] {
  const commodities = [
    { id: 'oaxaca', symbol: 'OAX', name: 'Oaxaca Roast', basePrice: 25 },
    { id: 'sourdough', symbol: 'SRD', name: 'Wild Sourdough', basePrice: 40 },
    { id: 'matcha', symbol: 'MTC', name: 'Cricket Matcha', basePrice: 75 },
    { id: 'uvb', symbol: 'UVB', name: 'UV Basking Bulbs', basePrice: 140 }
  ];

  return commodities.map((c) => {
    // Generate a deterministic 16-point history oscillating around basePrice and ending at basePrice
    const history: number[] = [];
    const points = 16;
    for (let i = 0; i < points; i++) {
      if (i === points - 1) {
        history.push(c.basePrice);
      } else {
        // Simple smooth oscillation
        const angle = (i / (points - 1)) * Math.PI * 2;
        const offset = Math.sin(angle) * (c.basePrice * 0.15);
        const val = Math.round((c.basePrice + offset) * 100) / 100;
        history.push(val);
      }
    }

    return {
      id: c.id,
      symbol: c.symbol,
      name: c.name,
      price: c.basePrice,
      basePrice: c.basePrice,
      shares: 0,
      avgCost: 0,
      history,
      trend: 0
    };
  });
}
