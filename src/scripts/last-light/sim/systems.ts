// What runs in a flight after moving and landing (section 4, item 8), in this order.
import * as dark from './dark';
import * as dash from './dash';
import * as fight from './fight';
import * as foes from './foes';
import * as powers from './powers';
import * as skills from './skills';
import * as things from './things';
import type { Flight, Input } from './types';

const ALL = [things, dash, skills, powers, foes, dark, fight];
/** `dt` is slowed by slow time. */
export const systems: ((f: Flight, input: Input, dt: number) => void)[] = ALL.map((s) => s.system);
export const setups: ((f: Flight) => void)[] = ALL.map((s) => s.setup);
