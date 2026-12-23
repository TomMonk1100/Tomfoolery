import { sampleInt } from './rng';

export type GoalSlot = 'care' | 'craft' | 'home';

export interface WishDef {
  ask: string;
  button: 'eat' | 'play' | 'clothes' | 'decorate' | 'memes' | 'work' | 'nap';
  coins: number;
  xp: number;
  slot: GoalSlot;
}

/** Calm, warm little goals. Completing the matching action grants coins and Cozy XP. */
export const WISHES = {
  toast: { ask: 'Warm slice of toast', button: 'eat', coins: 5, xp: 15, slot: 'care' },
  stew: { ask: 'Make a favorite meal', button: 'eat', coins: 8, xp: 20, slot: 'care' },
  nap: { ask: 'Rest for a quick nap', button: 'nap', coins: 5, xp: 15, slot: 'care' },
  dance: { ask: 'Share a quiet break', button: 'play', coins: 5, xp: 15, slot: 'craft' },
  pat: { ask: 'Give the companion a pat', button: 'play', coins: 4, xp: 15, slot: 'craft' },
  bake: { ask: 'Score and bake a loaf', button: 'eat', coins: 8, xp: 25, slot: 'craft' },
  water: { ask: 'Tend the windowsill box', button: 'play', coins: 6, xp: 20, slot: 'craft' },
  look: { ask: 'Try a fresh outfit', button: 'clothes', coins: 6, xp: 15, slot: 'home' },
  decorate: { ask: 'Pick a piece for the room', button: 'decorate', coins: 10, xp: 25, slot: 'home' },
  meme: { ask: 'Browse prints & stickers', button: 'memes', coins: 5, xp: 15, slot: 'home' },
  work: { ask: 'Finish a quick errand', button: 'work', coins: 6, xp: 20, slot: 'home' },
} as const satisfies Record<string, WishDef>;

export type WishId = keyof typeof WISHES;
export interface WishState { id: WishId; done: number }

export const ALL_WISHES = Object.keys(WISHES) as WishId[];
/** The first few double as a gentle tour without needing a manual. */
export const FIRST_WISHES: readonly WishId[] = ['toast', 'bake', 'decorate', 'water', 'look', 'work'];

const SLOT_POOLS: Record<GoalSlot, readonly WishId[]> = {
  care: ['toast', 'stew', 'nap'],
  craft: ['bake', 'water', 'dance', 'pat'],
  home: ['decorate', 'look', 'meme', 'work'],
};

export const createInitialWish = (): WishState => ({ id: FIRST_WISHES[0], done: 0 });

export function createInitialGoals(): [WishId, WishId, WishId] {
  return ['toast', 'bake', 'decorate'];
}

export function nextWish({ id, done }: WishState, seed: number): WishState {
  const count = done + 1;
  if (count < FIRST_WISHES.length) return { id: FIRST_WISHES[count], done: count };
  const others = ALL_WISHES.filter((w) => w !== id);
  return { id: others[sampleInt(seed, count, 0, others.length - 1).value], done: count };
}

/** Replaces one completed goal inside the 3-slot list without duplicating another active goal. */
export function rotateGoal(
  current: readonly WishId[],
  completed: WishId,
  seed: number,
  counter: number,
): WishId[] {
  const slot = WISHES[completed].slot;
  const active = new Set(current.filter((id) => id !== completed));
  const pool = SLOT_POOLS[slot].filter((id) => id !== completed && !active.has(id));
  const fallback = ALL_WISHES.filter((id) => id !== completed && !active.has(id));
  const choices = pool.length > 0 ? pool : fallback;
  const replacement = choices[sampleInt(seed, counter + 41, 0, choices.length - 1).value] ?? 'toast';
  const next = current.map((id) => (id === completed ? replacement : id));
  while (next.length < 3) {
    const extra = ALL_WISHES.find((id) => !next.includes(id)) ?? 'toast';
    next.push(extra);
  }
  return next.slice(0, 3);
}

/** Maps a real player command type to the goal(s) it naturally satisfies. */
export function matchGoalForCommand(commandType: string): WishId | null {
  switch (commandType) {
    case 'eat_free_toast':
      return 'toast';
    case 'eat_favorite_meal':
      return 'stew';
    case 'start_nap':
      return 'nap';
    case 'play_together':
      return 'dance';
    case 'pet_companion':
      return 'pat';
    case 'bake_loaf':
      return 'bake';
    case 'update_garden':
      return 'water';
    case 'update_appearance':
    case 'update_look':
      return 'look';
    case 'buy_item':
    case 'commit_room_layout':
      return 'decorate';
    case 'place_design':
    case 'open_drawer':
      return 'meme';
    case 'start_errand':
    case 'start_work_order':
      return 'work';
    default:
      return null;
  }
}
