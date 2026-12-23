import { sampleInt } from './rng';

/** Little things the resident asks for. Doing one pays coins and turns up a new cat meme. */
export const WISHES = {
  toast: { ask: 'My tummy made a door-creak noise. Toast?', button: 'eat', coins: 5 },
  dance: { ask: 'This floor is not being danced on enough.', button: 'play', coins: 5 },
  look: { ask: 'New day, new outfit. Dress me up?', button: 'clothes', coins: 6 },
  decorate: { ask: 'That corner is asking for something. Can we go shopping?', button: 'decorate', coins: 10 },
  meme: { ask: 'Show me a cat being a weirdo.', button: 'memes', coins: 5 },
  work: { ask: 'We are low on funds and high on dreams. A quick job?', button: 'work', coins: 4 },
  pat: { ask: 'The cat is staring at you. That means pats.', button: 'play', coins: 4 },
  bake: { ask: 'It smells like nothing in here. Let’s bake!', button: 'eat', coins: 8 },
  stew: { ask: 'I could go for a real meal. With a bowl and everything.', button: 'eat', coins: 8 },
  nap: { ask: 'I am one blink away from being a rug.', button: 'nap', coins: 5 },
  water: { ask: 'The basil gave me a look. Can we check the window box?', button: 'play', coins: 6 },
} as const;
export type WishId = keyof typeof WISHES;
export interface WishState { id: WishId; done: number }

export const ALL_WISHES = Object.keys(WISHES) as WishId[];
/** The first few double as a tour, so everything gets found without a manual. */
export const FIRST_WISHES: readonly WishId[] = ['toast', 'dance', 'look', 'decorate', 'meme', 'work'];

export const createInitialWish = (): WishState => ({ id: FIRST_WISHES[0], done: 0 });

export function nextWish({ id, done }: WishState, seed: number): WishState {
  const count = done + 1;
  if (count < FIRST_WISHES.length) return { id: FIRST_WISHES[count], done: count };
  const others = ALL_WISHES.filter((w) => w !== id);
  return { id: others[sampleInt(seed, count, 0, others.length - 1).value], done: count };
}
