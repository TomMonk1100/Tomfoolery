// What runs in a flight after moving and landing (section 4, item 8), in this order.
import * as abilities from './abilities';
import * as behaviors from './behaviors';
import * as dark from './dark';
import * as fight from './fight';
import * as flame from './flame';
import * as foes from './foes';
import * as skills from './skills';
import type { Flight, Input } from './types';

const ALL = [flame, abilities, skills, behaviors, foes, dark, fight];
/** `dt` is slowed by slow time. Exported as arrays so that tests can add to them. */
export const systems: ((f: Flight, input: Input, dt: number) => void)[] = ALL.map((s) => s.system);
export const setups: ((f: Flight) => void)[] = ALL.map((s) => s.setup);
