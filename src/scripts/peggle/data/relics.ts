/**
 * Twenty-four Jungle Temple roguelike relics inspired by signature powers and
 * mechanics across Peggle Deluxe, Nights, Extreme, Dual Shot, Peggle 2, and Blast.
 */
import type { RelicDef, RelicId } from '../sim/types';

export const RELICS: Readonly<Record<RelicId, RelicDef>> = {
  'zen-compass': {
    id: 'zen-compass',
    name: 'Sun Dial Compass',
    origin: 'Temple Relic',
    short: 'Gently nudges your launch toward the densest orange gem cluster.',
    tag: 'power',
    cost: 45,
  },
  'heavy-tamper': {
    id: 'heavy-tamper',
    name: 'Jade Wrecking Stone',
    origin: 'Peggle 2 Twist',
    short: 'Every 3rd shot fires a heavy stone that plows through gems and armor.',
    tag: 'ball',
    cost: 55,
  },
  'space-press': {
    id: 'space-press',
    name: 'Volcano Pulse',
    origin: 'Deluxe Twist',
    short: 'Green gems trigger a radial shockwave lighting every nearby gem.',
    tag: 'power',
    cost: 50,
  },
  'crema-bolt': {
    id: 'crema-bolt',
    name: 'River Lightning',
    origin: 'Nights Twist',
    short: 'Purple gems arc a bolt down to the canoe, lighting gems in its path.',
    tag: 'score',
    cost: 48,
  },
  'iced-pour': {
    id: 'iced-pour',
    name: 'Moss Slide',
    origin: 'Peggle 2 Twist',
    short: 'Struck circle gems glide softly on wet moss and bump neighbors.',
    tag: 'physics',
    cost: 42,
  },
  'decaf-ghost': {
    id: 'decaf-ghost',
    name: 'Spirit Veil',
    origin: 'Peggle 2 Twist',
    short: 'Hold Space or Shift mid-flight to phase right through blue gems.',
    tag: 'physics',
    cost: 52,
  },
  'lucky-grinder': {
    id: 'lucky-grinder',
    name: 'Idol Wheel',
    origin: 'Deluxe Twist',
    short: 'Green gems spin a blessing: Triple Score, Free Ball, Hat, or Star Burst.',
    tag: 'power',
    cost: 50,
  },
  'double-portafilter': {
    id: 'double-portafilter',
    name: 'Twin Blowgun',
    origin: 'Dual Shot Twist',
    short: 'Every 4th shot launches two orbs side by side.',
    tag: 'ball',
    cost: 60,
  },
  'oat-cushion': {
    id: 'oat-cushion',
    name: 'Rubber Vine Sap',
    origin: 'Bounce Relic',
    short: '+12% livelier bounces off every gem and stone block.',
    tag: 'physics',
    cost: 35,
  },
  'wide-saucer': {
    id: 'wide-saucer',
    name: 'Wide Outrigger',
    origin: 'Catcher Relic',
    short: 'The jungle canoe catcher is 30% wider.',
    tag: 'ball',
    cost: 40,
  },
  'flying-goggles': {
    id: 'flying-goggles',
    name: 'Hawk Lens',
    origin: 'Deluxe Twist',
    short: 'Permanent 1-bounce aim preview on every single shot.',
    tag: 'power',
    cost: 44,
  },
  'treat-tax': {
    id: 'treat-tax',
    name: 'Sun Offering',
    origin: 'Canoe Relic',
    short: 'Every canoe catch automatically lights 1 random orange gem.',
    tag: 'power',
    cost: 46,
  },
  'theo-claws': {
    id: 'theo-claws',
    name: 'Spark Feather',
    origin: 'Volt Arc',
    short: 'Every 5th gem hit zaps the nearest unhit gem.',
    tag: 'power',
    cost: 48,
  },
  'cinnamon-dust': {
    id: 'cinnamon-dust',
    name: 'Gold Pollen',
    origin: 'Score Relic',
    short: 'Orange gems pay double base points and crack nearby armor.',
    tag: 'score',
    cost: 45,
  },
  'caramel-bombs': {
    id: 'caramel-bombs',
    name: 'Magma Seeds',
    origin: 'Blast Twist',
    short: 'Every new board spawns 3 extra magma bomb gems.',
    tag: 'power',
    cost: 40,
  },
  'starlight-syrup': {
    id: 'starlight-syrup',
    name: 'Sun God Nectar',
    origin: 'Style Relic',
    short: 'All style shot bonuses pay double points.',
    tag: 'score',
    cost: 44,
  },
  'hot-refill': {
    id: 'hot-refill',
    name: 'Extra Coconuts',
    origin: 'Ammo Relic',
    short: 'Start each new board with +2 extra orbs.',
    tag: 'ball',
    cost: 50,
  },
  'second-wind': {
    id: 'second-wind',
    name: 'Lucky Talisman',
    origin: 'Coin Relic',
    short: 'Zero-gem misses always win the coin flip plus 5,000 points.',
    tag: 'ball',
    cost: 30,
  },
  'mirror-mug': {
    id: 'mirror-mug',
    name: 'Bamboo Kickers',
    origin: 'Pinball Relic',
    short: 'Adds bouncy rails along the lower banks to save side drains.',
    tag: 'physics',
    cost: 48,
  },
  'purple-rain': {
    id: 'purple-rain',
    name: 'Twin Orchids',
    origin: 'Score Relic',
    short: 'Two purple multiplier gems appear on every board instead of one.',
    tag: 'score',
    cost: 42,
  },
  'gravity-roast': {
    id: 'gravity-roast',
    name: 'Mist Breeze',
    origin: 'Float Relic',
    short: '15% lighter gravity for floaty, forgiving arcs.',
    tag: 'physics',
    cost: 38,
  },
  'chain-reaction': {
    id: 'chain-reaction',
    name: 'Echo Drum',
    origin: 'Blast Relic',
    short: 'Bomb blast radius grows 45% and chains across magma gems.',
    tag: 'power',
    cost: 46,
  },
  'biscotti-breaker': {
    id: 'biscotti-breaker',
    name: 'Obsidian Edge',
    origin: 'Armor Piercer',
    short: 'Bronze armor cracks in a single hit with a slight speed boost.',
    tag: 'physics',
    cost: 36,
  },
  'twin-synergy': {
    id: 'twin-synergy',
    name: 'Tribe Synergy',
    origin: 'Party Relic',
    short: 'In multiplayer, mid-air clinks spawn an extra golden orb.',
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
