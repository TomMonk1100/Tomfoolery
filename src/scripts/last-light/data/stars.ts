import { PARTS } from '../sim/parts';

/** Every second star unlocks the next one, in this order. Three of them are hulls, the rest parts. */
export const UNLOCK_ORDER: readonly string[] = [
  'noodle', 'skate', 'longhorn', 'radio', 'tesla', 'bubble', 'gecko', 'jackrabbit', 'diner', 'goose', 'bell',
  'hourglass', 'espresso', 'clock', 'door', 'phoenix', 'star-boiler', 'hole',
];
/** There from the first run: 33 parts and the core. */
export const STARTING_PARTS: readonly string[] = PARTS.map((p) => p.id).filter((id) => !UNLOCK_ORDER.includes(id));
