// Every upgrade there is. Take one and it is on the ship. Take it again and it gets better, up to level 3.
// What a card does is in powers.ts, dash.ts, skills.ts, fight.ts and damage.ts: search for its id.
import { stream } from './rng';
import type { Cards } from './types';

export type Family = 'ember' | 'volt' | 'clock' | 'hollow' | 'home' | 'flight';
export type Slot = 'gun' | 'dash' | 'skill' | 'charm' | 'fusion';
export interface Card { id: string; name: string; slot: Slot; family: Family; with?: Family /* a fusion's other half */; text: string; more: string /* what the next level adds */ }

export const MAX_LEVEL = 3, MAX_GUNS = 4;
export const FAMILIES: Readonly<Record<Family, { name: string; says: string }>> = {
  ember: { name: 'Ember', says: 'Fire that spreads' },
  volt: { name: 'Volt', says: 'Lightning that jumps' },
  clock: { name: 'Clock', says: 'Time, on your side' },
  hollow: { name: 'Hollow', says: 'The Dark’s own tricks' },
  home: { name: 'Home', says: 'People and shelter' },
  flight: { name: 'Flight', says: 'How the ship flies' },
};

type Row = [id: string, name: string, slot: Slot, family: Family, text: string, more: string, other?: Family];
const ROWS: Row[] = [
  ['pilot', 'Spark Gun', 'gun', 'ember', 'Shoots quick sparks at the nearest Hush.', 'Sparks hit half again as hard.'],
  // Ember
  ['sunspitter', 'Sunspitter', 'gun', 'ember', 'Every 2 seconds, lobs a lump of sun. It bursts and sets fire to everything near.', 'A bigger burst that hits half again as hard.'],
  ['comet', 'Comet', 'dash', 'ember', 'Your dash leaves a trail of fire. Hush that touch it burn.', 'The trail burns twice as hot as at level 1.'],
  ['sunrise', 'Sunrise', 'skill', 'ember', 'A wide ring of daylight burns everything around you. Takes 24 seconds to come back.', 'Hits half again as hard, back 2 seconds sooner.'],
  ['tinder', 'Tinder', 'charm', 'ember', 'Everything your guns hit catches fire and keeps losing health.', 'The fire burns about half again as hot.'],
  ['kindling', 'Kindling', 'charm', 'ember', 'A burning Hush explodes when it dies, and sets its neighbours on fire.', 'A bigger explosion.'],
  ['streak', 'Hot Streak', 'charm', 'ember', 'Every kill in a chain makes all your guns 2% faster, up to 25 kills.', 'Another 2% for every kill.'],
  ['furnace', 'Second Helping', 'charm', 'ember', 'Overdrive lasts 8 seconds, not 6.', '2 more seconds of overdrive.'],
  // Volt
  ['lash', 'Neon Lash', 'gun', 'volt', 'A live cable grabs the nearest Hush and burns it until it dies.', 'Grabs one more Hush at once.'],
  ['livewire', 'Live Wire', 'dash', 'volt', 'When your dash ends, lightning strikes the 3 nearest Hush.', 'One more bolt, and every bolt is stronger.'],
  ['blackout', 'Blackout', 'skill', 'volt', 'Lightning hits the 8 nearest Hush and freezes them for 2 seconds. Takes 20 seconds to come back.', 'Hits half again as hard, back 2 seconds sooner.'],
  ['static', 'Static', 'charm', 'volt', 'Every 8th hit from your guns jumps to two more Hush.', 'Every 6th hit at level 2, every 4th at level 3.'],
  ['overclock', 'Overclock', 'charm', 'volt', 'All your guns fire 15% faster.', 'Another 15% faster.'],
  ['sign', 'Open Late', 'charm', 'volt', 'When a shot just misses you, lightning strikes the nearest Hush.', 'The lightning is half again as strong.'],
  ['capacitor', 'Spare Battery', 'charm', 'volt', 'Your skill comes back 20% faster.', 'Another 20% faster.'],
  // Clock
  ['secondhand', 'Second Hand', 'gun', 'clock', 'A clock hand spins around your ship. It cuts what it meets and halves its speed.', 'A longer hand that cuts half again as deep.'],
  ['train', 'The Last Train', 'gun', 'clock', 'Every 6 seconds, a train made of light runs straight through a line of Hush.', 'Hits half again as hard, and comes a second sooner.'],
  ['skip', 'Skip', 'dash', 'clock', 'After every dash, everything but you is slow for 1 second.', 'Half a second more.'],
  ['stop', 'Stop the Clock', 'skill', 'clock', 'Everything but you stands still for 3 seconds. Takes 24 seconds to come back.', 'One second more, and back 2 seconds sooner.'],
  ['molasses', 'Molasses', 'charm', 'clock', 'Hush close to you move 15% slower.', 'Another 15% slower.'],
  ['borrowed', 'Borrowed Minutes', 'charm', 'clock', 'The Dark sets out 6 seconds later on every flight.', '6 more seconds.'],
  ['deja', 'Déjà Vu', 'charm', 'clock', 'One gun hit in eight counts twice.', 'One in five at level 2, one in four at level 3.'],
  ['mulligan', 'Do Over', 'charm', 'clock', 'Once a flight, a hit that would cost hull costs nothing, and time stops for a moment.', 'Once more on every flight.'],
  // Hollow
  ['swallow', 'Small Hole', 'gun', 'hollow', 'Every 3 seconds, a slow black marble. It drags Hush together, then crushes them.', 'Drags from farther away, crushes half again as hard.'],
  ['blink', 'Leave a Hole', 'dash', 'hollow', 'Your dash leaves a hole behind. It drags Hush in and crushes them.', 'A wider hole that hits harder.'],
  ['horizon', 'Event Horizon', 'skill', 'hollow', 'Opens a huge hole in the biggest crowd. It drags them in and crushes them. Takes 24 seconds to come back.', 'Crushes half again as hard, back 2 seconds sooner.'],
  ['edgewalker', 'Edgewalker', 'charm', 'hollow', 'You do 40% more damage while the Dark is close behind you.', 'Another 40%.'],
  ['nothing', 'Nothing to Lose', 'charm', 'hollow', 'You do 12% more damage for every hull you have lost.', 'Another 12% for each.'],
  ['collapse', 'Falling In', 'charm', 'hollow', 'When a Hush dies, it pulls its neighbours in and hurts them.', 'Hurts them half again as much.'],
  ['feast', 'Feast', 'charm', 'hollow', 'Every 30 kills in one flight give you a shield. A shield takes one hit for you.', 'Every 24 kills at level 2, every 18 at level 3.'],
  // Home
  ['windows', 'Crew Guns', 'gun', 'home', 'Everyone aboard gets a gun of their own. One gun for each, and one for Theo.', 'Every one of them hits half again as hard.'],
  ['umbrella', 'Shield Dash', 'dash', 'home', 'Your dash wipes out shots around you, and nothing can hurt you for 1 second after it.', 'A third of a second longer.'],
  ['cavalry', 'Everyone You Saved', 'skill', 'home', 'The crew you brought home fly past and ram the Hush. Two come even if nobody is home yet. Takes 22 seconds to come back.', 'They hit half again as hard, back 2 seconds sooner.'],
  ['porchlight', 'Night Light', 'charm', 'home', 'Start every flight with a shield. A shield takes one hit for you.', 'One more shield.'],
  ['fullhouse', 'Full House', 'charm', 'home', 'You do 10% more damage for every passenger aboard.', 'Another 10% for each.'],
  ['soup', 'Repair Crew', 'charm', 'home', 'Every third passenger you pick up mends 1 hull.', 'Every second at level 2, every one at level 3.'],
  ['lamps', 'Leave the Light On', 'charm', 'home', 'Every pad you have landed on starts shooting at the Hush.', 'The pads hit half again as hard.'],
  // Flight: how the ship itself handles
  ['sidejets', 'Side Jets', 'charm', 'flight', 'Two jets on the sides. The ship changes direction about half again as fast.', 'The same again.'],
  ['bigengine', 'Big Engine', 'charm', 'flight', 'Climbs and flies 14% faster.', 'Another 14%.'],
  ['airbrakes', 'Air Brakes', 'charm', 'flight', 'Let go of left or right, and the ship stops in about half the distance.', 'Stops shorter still.'],
  ['glider', 'Glider Wings', 'charm', 'flight', 'Long wings. Let go of thrust, and the ship falls 20% slower.', 'Slower still. At level 3 any fall is safe to land.'],
  ['legs', 'Landing Legs', 'charm', 'flight', 'Springs in the legs. You can land 25% faster before it costs hull.', 'Another 25%. At level 3 no landing hurts.'],
  ['computer', 'Landing Computer', 'charm', 'flight', 'Over a pad, the ship slows its own fall just enough to land.', 'Slows down more, for a softer landing.'],
  ['slipstream', 'Slipstream', 'charm', 'flight', 'While you fly fast, your guns fire 20% faster.', 'Another 20%.'],
  ['meteor', 'Meteor Legs', 'charm', 'flight', 'Every landing blasts the Hush around it. The faster you come down, the harder it hits.', 'A wider blast that hits half again as hard.'],
  ['afterburner', 'Afterburner', 'charm', 'flight', 'The flame under your ship is long, and burns every Hush it touches.', 'Longer, and half again as hot.'],
  ['spare', 'Spare Charge', 'charm', 'flight', 'The ship holds one more dash.', 'One more again.'],
  // Two families at once
  ['plasma', 'Plasma', 'fusion', 'ember', 'Your lightning sets fires, and burning Hush take 50% more damage.', '', 'volt'],
  ['summer', 'Endless Summer', 'fusion', 'ember', 'The fires you start never go out.', '', 'clock'],
  ['blacksun', 'Black Sun', 'fusion', 'ember', 'Your holes set fires, and crush twice as hard.', '', 'hollow'],
  ['hearth', 'Hearth', 'fusion', 'ember', 'Every overdrive gives you a shield.', '', 'home'],
  ['round', 'Lightning Round', 'fusion', 'volt', 'While time is slow or stopped, your guns fire twice as fast.', '', 'clock'],
  ['storm', 'Storm Front', 'fusion', 'volt', 'While the Dark is close behind you, lightning strikes a Hush twice a second.', '', 'hollow'],
  ['switchboard', 'Switchboard', 'fusion', 'volt', 'Every passenger you pick up calls down 8 bolts of lightning.', '', 'home'],
  ['overtime', 'Overtime', 'fusion', 'clock', 'While the Dark is close behind you, your skill comes back three times as fast.', '', 'hollow'],
  ['weekend', 'Long Weekend', 'fusion', 'clock', 'The Dark stands still while you are landed.', '', 'home'],
  ['chair', 'The Empty Chair', 'fusion', 'hollow', 'Once a run, when your last hull breaks, two come back.', '', 'home'],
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
 * little likelier, so a ship becomes something; a fusion is likelier still. The first stop always shows
 * a gun, and until the ship has a Flight card, every full deal shows one.
 */
export function offer(rng: () => number, count: number, cards: Cards, unlocked: readonly string[], family?: Family): string[] {
  let left = open(cards, unlocked);
  const got: Card[] = [], firstGun = gunsIn(cards).length < 2;
  const weight = (c: Card) => (c.slot === 'fusion' ? 4 : c.id === 'pilot' ? 0.5 : cards[c.id] ? 1.6 : (c.slot === 'dash' || c.slot === 'skill') && heldIn(cards, c.slot) ? 0.35 : c.slot === 'gun' ? 1.5 : 1);
  while (got.length < count && left.length) {
    let from = family && got.length < count - 1 ? left.filter((c) => c.family === family || c.with === family) : left;
    if (!from.length) from = left;
    if (firstGun && !got.some((c) => c.slot === 'gun')) { const guns = (family ? from : left).filter((c) => c.slot === 'gun' && !cards[c.id]); if (guns.length) from = guns; }
    if (count > 2 && got.length === count - 1 && family !== 'flight' && !Object.keys(cards).some((id) => CARD[id]?.family === 'flight') && !got.some((c) => c.family === 'flight')) { const wings = left.filter((c) => c.family === 'flight'); if (wings.length) from = wings; }
    let r = rng() * from.reduce((s, c) => s + weight(c), 0);
    const card = from.find((c) => (r -= weight(c)) < 0) ?? from[from.length - 1];
    got.push(card);
    left = left.filter((c) => c !== card);
  }
  return got.map((c) => c.id);
}
export const offerFor = (seed: number, name: string, ...rest: [count: number, cards: Cards, unlocked: readonly string[], family?: Family]) => offer(stream(seed, name), ...rest);
