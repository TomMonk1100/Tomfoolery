/**
 * Twenty-four roguelike relics inspired by the signature powers and mechanics
 * across Peggle Deluxe, Nights, Extreme, Dual Shot, Peggle 2, and Peggle Blast.
 */
import type { RelicDef, RelicId } from '../sim/types';

export const RELICS: Readonly<Record<RelicId, RelicDef>> = {
  'zen-compass': {
    id: 'zen-compass',
    name: 'Zen Compass',
    origin: 'Master Hu (Deluxe)',
    short: 'Gently nudges your launch toward the densest orange pocket.',
    tag: 'power',
    cost: 45,
  },
  'heavy-tamper': {
    id: 'heavy-tamper',
    name: 'Heavy Tamper',
    origin: 'Jeffrey Bowlder (Peggle 2)',
    short: 'Every 3rd shot launches a heavy brass tamper that plows through pegs and armor.',
    tag: 'ball',
    cost: 55,
  },
  'space-press': {
    id: 'space-press',
    name: 'Space Press',
    origin: 'Splork Space Blast (Deluxe)',
    short: 'Green pegs trigger a radial blast that lights every nearby peg.',
    tag: 'power',
    cost: 50,
  },
  'crema-bolt': {
    id: 'crema-bolt',
    name: 'Crema Bolt',
    origin: 'Marina Electrobolt (Nights)',
    short: 'Purple pegs fire a bolt down to the mug, lighting pegs in the path.',
    tag: 'score',
    cost: 48,
  },
  'iced-pour': {
    id: 'iced-pour',
    name: 'Iced Pour',
    origin: 'Berg Deep Freeze (Peggle 2)',
    short: 'Struck circle pegs slide softly on espresso frost and knock neighbors.',
    tag: 'physics',
    cost: 42,
  },
  'decaf-ghost': {
    id: 'decaf-ghost',
    name: 'Decaf Ghost',
    origin: 'Luna Nightshade (Peggle 2)',
    short: 'Hold Space/Shift mid-flight to phase right through blue pegs toward oranges.',
    tag: 'physics',
    cost: 52,
  },
  'lucky-grinder': {
    id: 'lucky-grinder',
    name: 'Lucky Grinder',
    origin: 'Warren Lucky Spin (Deluxe)',
    short: 'Green pegs spin a bonus: Triple Score, Free Ball, Magic Hat, or Star Burst.',
    tag: 'power',
    cost: 50,
  },
  'double-portafilter': {
    id: 'double-portafilter',
    name: 'Double Portafilter',
    origin: 'Twin Shot Twist',
    short: 'Every 4th shot launches two balls side by side.',
    tag: 'ball',
    cost: 60,
  },
  'oat-cushion': {
    id: 'oat-cushion',
    name: 'Oat Cushion',
    origin: 'Bounce Physics',
    short: '+12% livelier bounces off every peg and brick.',
    tag: 'physics',
    cost: 35,
  },
  'wide-saucer': {
    id: 'wide-saucer',
    name: 'Wide Saucer',
    origin: 'Bucket Aid',
    short: 'Porcelain mug catcher is 30% wider.',
    tag: 'ball',
    cost: 40,
  },
  'flying-goggles': {
    id: 'flying-goggles',
    name: 'Flying Goggles',
    origin: 'Bjorn Super Guide',
    short: 'Permanent 1-bounce aim preview on every single shot.',
    tag: 'power',
    cost: 44,
  },
  'treat-tax': {
    id: 'treat-tax',
    name: 'Treat Tax',
    origin: 'Scout Rule',
    short: 'Every mug catch automatically lights 1 random orange peg.',
    tag: 'power',
    cost: 46,
  },
  'theo-claws': {
    id: 'theo-claws',
    name: 'Theo Claws',
    origin: 'Uber Volt Arc',
    short: 'Every 5th peg hit arcs to the nearest unhit peg.',
    tag: 'power',
    cost: 48,
  },
  'cinnamon-dust': {
    id: 'cinnamon-dust',
    name: 'Cinnamon Dust',
    origin: 'Roast Score',
    short: 'Orange pegs pay double base points and crack adjacent armor.',
    tag: 'score',
    cost: 45,
  },
  'caramel-bombs': {
    id: 'caramel-bombs',
    name: 'Caramel Bombs',
    origin: 'Peggle Blast',
    short: 'Every new board spawns 3 extra bomb pegs.',
    tag: 'power',
    cost: 40,
  },
  'starlight-syrup': {
    id: 'starlight-syrup',
    name: 'Starlight Syrup',
    origin: 'Style Bonus',
    short: 'All style shot bonuses pay double points.',
    tag: 'score',
    cost: 44,
  },
  'hot-refill': {
    id: 'hot-refill',
    name: 'Hot Refill',
    origin: 'Ball-O-Tron',
    short: 'Start each new board with +2 extra balls.',
    tag: 'ball',
    cost: 50,
  },
  'second-wind': {
    id: 'second-wind',
    name: 'Second Wind',
    origin: 'Lucky Coin',
    short: 'Zero-peg misses always win the Coin Flip plus 5,000 pts.',
    tag: 'ball',
    cost: 30,
  },
  'mirror-mug': {
    id: 'mirror-mug',
    name: 'Mirror Mug',
    origin: 'Pinball Kickers',
    short: 'Adds bouncy corner rails along the bottom walls to save side drains.',
    tag: 'physics',
    cost: 48,
  },
  'purple-rain': {
    id: 'purple-rain',
    name: 'Purple Rain',
    origin: 'Point Boost',
    short: 'Two purple score-boost pegs stay on every board instead of one.',
    tag: 'score',
    cost: 42,
  },
  'gravity-roast': {
    id: 'gravity-roast',
    name: 'Gravity Roast',
    origin: 'Moon Bounce',
    short: '15% lighter gravity for floaty, forgiving arcs.',
    tag: 'physics',
    cost: 38,
  },
  'chain-reaction': {
    id: 'chain-reaction',
    name: 'Chain Reaction',
    origin: 'Blast Boost',
    short: 'Bomb blast radius grows 45% and chains smoothly across bombs.',
    tag: 'power',
    cost: 46,
  },
  'biscotti-breaker': {
    id: 'biscotti-breaker',
    name: 'Biscotti Breaker',
    origin: 'Armor Piercer',
    short: 'Armor pegs crack in a single hit and boost ball speed slightly.',
    tag: 'physics',
    cost: 36,
  },
  'twin-synergy': {
    id: 'twin-synergy',
    name: 'Twin Synergy',
    origin: 'Simultaneous 2P',
    short: 'In 2P play, mid-air clinks spawn a 3rd gold bonus ball.',
    tag: 'coop',
    cost: 42,
  },
};

export const RELIC_LIST: readonly RelicDef[] = Object.values(RELICS);

export function hasRelic(relics: readonly RelicId[], id: RelicId): boolean {
  return relics.includes(id);
}

export function getRelicPool(owned: readonly RelicId[], isTwoPlayer: boolean): RelicDef[] {
  return RELIC_LIST.filter((r) => !owned.includes(r.id) && (isTwoPlayer || r.tag !== 'coop'));
}
