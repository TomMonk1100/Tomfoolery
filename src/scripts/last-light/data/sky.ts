// What starlight buys between runs. Each star lit stays lit. Costs are in starlight; a good run brings home about 50.
import { CARDS, type Family } from '../sim/cards';
import { FRAMES } from '../sim/ship';

export interface Star { id: string; name: string; text: string; cost: number; cards?: readonly string[]; frame?: string }
export interface Constellation { id: string; name: string; family?: Family; stars: readonly Star[] }
const card = (id: string, cost: number): Star => { const c = CARDS.find((q) => q.id === id)!; return { id: `card-${id}`, name: c.name, cost, cards: [id], text: `New card. ${c.text}` }; };
export const SKY: readonly Constellation[] = [
  { id: 'porch', name: 'The Porch', stars: [
    { id: 'light1', name: 'Thicker Hull', cost: 10, text: 'Start every run with one more hull.' },
    { id: 'again1', name: 'Shuffle', cost: 15, text: 'Once a run, deal the cards again.' },
    { id: 'head', name: 'Packed Lunch', cost: 25, text: 'Start every run by choosing a card.' },
    { id: 'again2', name: 'Shuffle Twice', cost: 35, text: 'Two more deals a run.' },
    { id: 'light2', name: 'Thicker Still', cost: 50, text: 'One more hull again.' },
    { id: 'fourth', name: 'Fourth Card', cost: 75, text: 'Every Gate offers one more card.' }] },
  { id: 'hangar', name: 'The Hangar', stars: [
    { id: 'ship-matchstick', name: 'Matchstick', cost: 20, frame: 'matchstick', text: 'A new ship. Very quick, two dashes, and its guns set fires. One hull fewer.' },
    { id: 'ship-bus', name: 'The Night Ferry', cost: 40, frame: 'ferry', text: 'A new ship. Everyone aboard shoots, and two of the crew are always aboard.' },
    { id: 'ship-grandpa', name: 'The Old Guard', cost: 60, frame: 'guard', text: 'A new ship. Slow, two more hull, and a clock hand that cuts.' }] },
  { id: 'ember', name: 'The Match', family: 'ember', stars: [card('comet', 12), card('kindling', 18), card('furnace', 24)] },
  { id: 'volt', name: 'The Plug', family: 'volt', stars: [card('livewire', 12), card('static', 18), card('sign', 24)] },
  { id: 'clock', name: 'The Pendulum', family: 'clock', stars: [card('skip', 12), card('train', 20), card('deja', 24)] },
  { id: 'hollow', name: 'The Keyhole', family: 'hollow', stars: [card('blink', 12), card('collapse', 18), card('feast', 24)] },
  { id: 'home', name: 'The Harbor', family: 'home', stars: [card('umbrella', 12), card('lamps', 18), card('soup', 24)] },
  { id: 'flight', name: 'The Kite', family: 'flight', stars: [card('slipstream', 12), card('meteor', 18), card('afterburner', 24), card('spare', 30)] },
  { id: 'wires', name: 'Crossed Wires', stars: [
    { id: 'fuse1', name: 'Fusions', cost: 20, cards: ['plasma', 'round', 'hearth', 'storm', 'weekend'], text: 'Five new cards that need two families at once.' },
    { id: 'fuse2', name: 'More Fusions', cost: 45, cards: ['summer', 'blacksun', 'switchboard', 'overtime', 'chair'], text: 'Five more, and stranger.' }] },
];
export const STARS: readonly Star[] = SKY.flatMap((c) => c.stars);
const LOCKED = new Set(STARS.flatMap((s) => s.cards ?? []));
/** Cards that can be offered from the first run. */
export const FIRST_CARDS: readonly string[] = CARDS.map((c) => c.id).filter((id) => !LOCKED.has(id));
export const unlockedCards = (lit: readonly string[]) => [...FIRST_CARDS, ...STARS.filter((s) => lit.includes(s.id)).flatMap((s) => s.cards ?? [])];
export const unlockedFrames = (lit: readonly string[]) => [FRAMES[0].id, ...STARS.filter((s) => s.frame && lit.includes(s.id)).map((s) => s.frame!)];
/** A star can be lit once the one before it in its constellation is. */
export const canLight = (lit: readonly string[], id: string) => SKY.some((c) => { const i = c.stars.findIndex((s) => s.id === id); return i >= 0 && !lit.includes(id) && (i === 0 || lit.includes(c.stars[i - 1].id)); });
