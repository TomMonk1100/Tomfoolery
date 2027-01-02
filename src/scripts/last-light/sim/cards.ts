// Every upgrade there is. Take one and it is on the ship. Take it again and it gets better, up to level 3.
// What a card does is in powers.ts, dash.ts, skills.ts, fight.ts and damage.ts: search for its id.
import { stream } from './rng';
import type { Cards } from './types';

export type Family = 'ember' | 'volt' | 'clock' | 'hollow' | 'home';
export type Slot = 'gun' | 'dash' | 'skill' | 'charm' | 'fusion';
export interface Card { id: string; name: string; slot: Slot; family: Family; with?: Family /* a fusion's other half */; text: string; more: string /* what the next level adds */ }

export const MAX_LEVEL = 3, MAX_GUNS = 4;
export const FAMILIES: Readonly<Record<Family, { name: string; says: string }>> = {
  ember: { name: 'Ember', says: 'Fire that spreads' },
  volt: { name: 'Volt', says: 'Lightning that jumps' },
  clock: { name: 'Clock', says: 'Time, on your side' },
  hollow: { name: 'Hollow', says: 'The Dark’s own tricks' },
  home: { name: 'Home', says: 'People and shelter' },
};

type Row = [id: string, name: string, slot: Slot, family: Family, text: string, more: string, other?: Family];
const ROWS: Row[] = [
  ['pilot', 'Pilot Light', 'gun', 'ember', 'Quick little sparks at the nearest Hush.', 'Hits half again as hard.'],
  // Ember
  ['sunspitter', 'Sunspitter', 'gun', 'ember', 'Lobs a lump of sun that bursts and sets fire to everything near.', 'Bigger and hotter.'],
  ['comet', 'Comet', 'dash', 'ember', 'Your dash leaves a trail of fire in the air.', 'The fire burns hotter.'],
  ['sunrise', 'Sunrise', 'skill', 'ember', 'A ring of daylight burns everything on the screen.', 'Hits harder, back sooner.'],
  ['tinder', 'Tinder', 'charm', 'ember', 'Your guns set the Hush on fire.', 'Hotter fire.'],
  ['kindling', 'Kindling', 'charm', 'ember', 'A burning Hush bursts when it dies, and the fire spreads.', 'A bigger burst.'],
  ['streak', 'Hot Streak', 'charm', 'ember', 'Each kill in a chain makes your guns 2% faster.', 'Another 2% a kill.'],
  ['furnace', 'Second Helping', 'charm', 'ember', 'Overdrive lasts 2 seconds longer.', '2 more seconds.'],
  // Volt
  ['lash', 'Neon Lash', 'gun', 'volt', 'A live cable that grabs the nearest Hush and does not let go.', 'Grabs one more.'],
  ['livewire', 'Live Wire', 'dash', 'volt', 'Everything near the end of your dash is struck by lightning.', 'Stronger lightning.'],
  ['blackout', 'Blackout', 'skill', 'volt', 'Eight bolts hit the eight nearest Hush and stun them.', 'Stronger bolts, back sooner.'],
  ['static', 'Static', 'charm', 'volt', 'Every 8th hit jumps to two more Hush.', 'Jumps more often.'],
  ['overclock', 'Overclock', 'charm', 'volt', 'Every gun fires 15% faster.', 'Another 15%.'],
  ['sign', 'Open Late', 'charm', 'volt', 'Let a shot just miss you, and lightning answers it.', 'A bigger answer.'],
  ['capacitor', 'Spare Battery', 'charm', 'volt', 'Your skill comes back 20% faster.', 'Another 20%.'],
  // Clock
  ['secondhand', 'Second Hand', 'gun', 'clock', 'A clock hand sweeps around you, cutting and slowing what it meets.', 'Longer and sharper.'],
  ['train', 'The Last Train', 'gun', 'clock', 'Every 6 seconds a train made of light runs right through them.', 'Heavier, and a second sooner.'],
  ['skip', 'Skip', 'dash', 'clock', 'Time runs slow for a second after every dash.', 'Half a second more.'],
  ['stop', 'Stop the Clock', 'skill', 'clock', 'Everything but you stands still for 3 seconds.', 'One more second.'],
  ['molasses', 'Molasses', 'charm', 'clock', 'Hush near you move 15% slower.', 'Another 15%.'],
  ['borrowed', 'Borrowed Minutes', 'charm', 'clock', 'The Dark sets out 6 seconds later.', '6 more seconds.'],
  ['deja', 'Déjà Vu', 'charm', 'clock', 'One hit in eight happens twice.', 'Happens more often.'],
  ['mulligan', 'Do Over', 'charm', 'clock', 'Once a flight, a hit that would cost a light does not, and time stops for a breath.', 'Once more a flight.'],
  // Hollow
  ['swallow', 'Small Hole', 'gun', 'hollow', 'A slow black marble. It pulls the Hush together, then shuts on them.', 'Pulls from farther, shuts harder.'],
  ['blink', 'Leave a Hole', 'dash', 'hollow', 'Your dash leaves a hole where you were. Things fall in.', 'A deeper hole.'],
  ['horizon', 'Event Horizon', 'skill', 'hollow', 'Opens a great hole in the thickest crowd. It shuts hard.', 'Shuts harder, back sooner.'],
  ['edgewalker', 'Edgewalker', 'charm', 'hollow', 'Close to the Dark, you hit 40% harder.', 'Another 40%.'],
  ['nothing', 'Nothing to Lose', 'charm', 'hollow', 'You hit 12% harder for each light you have lost.', 'Another 12% each.'],
  ['collapse', 'Falling In', 'charm', 'hollow', 'A Hush that dies pulls its neighbours in and hurts them.', 'Hurts them more.'],
  ['feast', 'Feast', 'charm', 'hollow', 'Every 30 kills in a flight make you a shield.', 'Fewer kills.'],
  // Home
  ['windows', 'Open Windows', 'gun', 'home', 'Everyone aboard leans out and shoots. More people, more guns.', 'Better aim.'],
  ['umbrella', 'Umbrella', 'dash', 'home', 'Your dash clears shots, and nothing can touch you for a second after.', 'A little longer.'],
  ['cavalry', 'Everyone You Saved', 'skill', 'home', 'The people you brought home fly past, shooting. Two come anyway.', 'They hit harder, back sooner.'],
  ['porchlight', 'Porch Light', 'charm', 'home', 'Start every flight with a shield.', 'One more shield.'],
  ['fullhouse', 'Full House', 'charm', 'home', 'You hit 10% harder for each person aboard.', 'Another 10% each.'],
  ['soup', 'Hot Soup', 'charm', 'home', 'Every third person you pick up brings soup. Soup is a light back.', 'More soup.'],
  ['lamps', 'Leave the Light On', 'charm', 'home', 'Every pad you have landed on shoots at the Hush.', 'Shoots harder.'],
  // Two families at once
  ['plasma', 'Plasma', 'fusion', 'ember', 'Lightning sets fires, and burning Hush take half again as much damage.', '', 'volt'],
  ['summer', 'Endless Summer', 'fusion', 'ember', 'Nothing you set on fire ever goes out.', '', 'clock'],
  ['blacksun', 'Black Sun', 'fusion', 'ember', 'Your holes burn, and shut twice as hard.', '', 'hollow'],
  ['hearth', 'Hearth', 'fusion', 'ember', 'Every overdrive comes with a shield.', '', 'home'],
  ['round', 'Lightning Round', 'fusion', 'volt', 'While time is slow or stopped, your guns fire twice as fast.', '', 'clock'],
  ['storm', 'Storm Front', 'fusion', 'volt', 'Close to the Dark, lightning strikes a Hush twice a second.', '', 'hollow'],
  ['switchboard', 'Switchboard', 'fusion', 'volt', 'Everyone you pick up calls down eight bolts.', '', 'home'],
  ['overtime', 'Overtime', 'fusion', 'clock', 'Close to the Dark, your skill comes back three times as fast.', '', 'hollow'],
  ['weekend', 'Long Weekend', 'fusion', 'clock', 'The Dark stops while you are landed.', '', 'home'],
  ['chair', 'The Empty Chair', 'fusion', 'hollow', 'Once a run, when your last light goes out, two come back.', '', 'home'],
];
export const CARDS: readonly Card[] = ROWS.map(([id, name, slot, family, text, more, other]) => ({ id, name, slot, family, text, more, with: other }));
export const CARD: Readonly<Record<string, Card>> = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const maxLevel = (id: string) => (CARD[id].slot === 'fusion' ? 1 : MAX_LEVEL);

/** What holding one more of `id` makes of the cards. A new dash or skill takes the old one's place. */
export function withCard(cards: Cards, id: string): Cards {
  const next = { ...cards }, { slot } = CARD[id];
  if ((slot === 'dash' || slot === 'skill') && !next[id]) { const old = heldIn(next, slot); if (old) delete next[old]; }
  next[id] = Math.min(maxLevel(id), (next[id] ?? 0) + 1);
  return next;
}
/** The dash or skill card held, if any. */
export const heldIn = (cards: Cards, slot: Slot) => Object.keys(cards).find((id) => CARD[id]?.slot === slot);
export const gunsIn = (cards: Cards) => Object.keys(cards).filter((id) => CARD[id]?.slot === 'gun');
const counts = (cards: Cards) => {
  const n: Partial<Record<Family, number>> = {};
  for (const id of Object.keys(cards)) if (id !== 'pilot' && CARD[id] && CARD[id].slot !== 'fusion') n[CARD[id].family] = (n[CARD[id].family] ?? 0) + cards[id];
  return n;
};
export const FUSE_AT = 2; // levels needed in each of its two families

/** Everything that could be offered now. */
export function open(cards: Cards, unlocked: readonly string[]): Card[] {
  const guns = gunsIn(cards).length, n = counts(cards);
  return CARDS.filter((c) => {
    const have = cards[c.id] ?? 0;
    if (have >= maxLevel(c.id) || (!have && !unlocked.includes(c.id))) return false;
    if (c.slot === 'fusion') return (n[c.family] ?? 0) >= FUSE_AT && (n[c.with!] ?? 0) >= FUSE_AT;
    if (c.slot === 'gun' && !have && guns >= MAX_GUNS) return false;
    return true;
  });
}

/**
 * `count` different cards. With a `family`, all but the last are of it while there are any. A card you hold is a
 * little likelier, so a ship becomes something; a fusion is likelier still. The first stop always shows a gun.
 */
export function offer(rng: () => number, count: number, cards: Cards, unlocked: readonly string[], family?: Family): string[] {
  let left = open(cards, unlocked);
  const got: Card[] = [], firstGun = gunsIn(cards).length < 2;
  const weight = (c: Card) => (c.slot === 'fusion' ? 4 : c.id === 'pilot' ? 0.5 : cards[c.id] ? 1.6 : (c.slot === 'dash' || c.slot === 'skill') && heldIn(cards, c.slot) ? 0.35 : c.slot === 'gun' ? 1.5 : 1);
  while (got.length < count && left.length) {
    let from = family && got.length < count - 1 ? left.filter((c) => c.family === family || c.with === family) : left;
    if (!from.length) from = left;
    if (firstGun && !got.some((c) => c.slot === 'gun')) { const guns = (family ? from : left).filter((c) => c.slot === 'gun' && !cards[c.id]); if (guns.length) from = guns; }
    let r = rng() * from.reduce((s, c) => s + weight(c), 0);
    const card = from.find((c) => (r -= weight(c)) < 0) ?? from[from.length - 1];
    got.push(card);
    left = left.filter((c) => c !== card);
  }
  return got.map((c) => c.id);
}
export const offerFor = (seed: number, name: string, ...rest: [count: number, cards: Cards, unlocked: readonly string[], family?: Family]) => offer(stream(seed, name), ...rest);
