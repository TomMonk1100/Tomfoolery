/** One small picture for each class of part, and a short name for each part. Square is useful, round is safe, points hurt. */
import { PART } from '../sim/parts';
import type { Reward } from '../sim/run-types';
import type { PartClass } from '../sim/types';
import { h, s } from './dom';
import { REWARD_WORDS } from './words';

const PATHS: Record<PartClass, string> = {
  engine: 'M7 3h10l-2 7 4 8H5l4-8zM9 20l3 3 3-3z',
  tank: 'M8 3h8l3 4v11l-3 3H8l-3-3V7zM8 11h8v2H8z',
  boiler: 'M5 8a7 5 0 0 1 14 0v11H5zM8 13h2v4H8zM11 13h2v4h-2zM14 13h2v4h-2z',
  leg: 'M10 3h4v8l5 7h2v3h-7v-3h2l-4-5-4 5h2v3H3v-3h2l5-7z',
  cabin: 'M3 11l9-8 9 8v10H3zM9 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0z',
  weapon: 'M13 2L4 14h6l-2 8 11-13h-6z',
  armor: 'M12 2l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z',
  utility: 'M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
  active: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM10 7l7 5-7 5z',
  oddity: 'M12 2c5 0 7 7 7 12a7 7 0 0 1-14 0C5 9 7 2 12 2zM11 9h2v6h-2zM11 17h2v2h-2z',
};
const SHORT: Record<string, string> = {
  core: 'Bell', stub: 'Stub', whisper: 'Whisper', twin: 'Twin', jalapeno: 'Chili', noodle: 'Noodle', hole: 'Hole',
  tank: 'Tank', 'tall-tank': 'Tall', scoop: 'Scoop', boiler: 'Boiler', 'tall-boiler': 'Stack', 'star-boiler': 'Star',
  leg: 'Leg', claw: 'Claw', skate: 'Skate', gecko: 'Gecko', cot: 'Cot', bunks: 'Bunks', diner: 'Diner',
  pepper: 'Pepper', rocket: 'Rockets', ram: 'Ram', belt: 'Belt', lens: 'Lens', spring: 'Wind', furnace: 'Furnace',
  arc: 'Arc', rivet: 'Rivet', bees: 'Bees', tesla: 'Coil', bell: 'Gong', plate: 'Plate', bubble: 'Bubble', deflector: 'Lode',
  gyro: 'Gyro', fins: 'Fins', sextant: 'Sextant', magnet: 'Magnet', winch: 'Winch', radio: 'Radio',
  coil: 'Long', shell: 'Shell', firework: 'Crate', overload: 'Button', hook: 'Hook', hourglass: 'Glass', door: 'Door', cheese: 'Drill', clock: 'Clock', goose: 'Goose', phoenix: 'Egg',
};
export const shortName = (id: string) => SHORT[id] ?? PART[id].name;
export function icon(id: string, cls = 'll-icon') {
  return s('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: PATHS[PART[id].class], 'fill-rule': 'evenodd' }));
}
const DOOR: Record<Reward, PartClass> = { guns: 'weapon', engine: 'engine', hull: 'armor', odd: 'active' };
/** What a reward door gives, at a glance: a picture and one word, a colour each. */
export function rewardBadge(reward: Reward) {
  return h('span', { class: `ll-give ll-give-${reward}` },
    s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: PATHS[DOOR[reward]], 'fill-rule': 'evenodd' })), REWARD_WORDS[reward][0]);
}
