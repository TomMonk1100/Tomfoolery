// What a run is between flights. Plain data, so it can be saved as JSON at any moment.
import type { Build, Difficulty, FlightGear, FlightResult, FlightSpec, Placed, Point, StopKind } from './types';

/** What a stop's three parts are drawn from: guns, engines and fuel, hull and dash, or the strange ones. */
export type Reward = 'guns' | 'engine' | 'hull' | 'odd';
export interface Stop { layer: number; lane: number; kind: StopKind; next: number[]; reward?: Reward /* missing in old saves and where there is nothing to pick */ } // `next` holds lanes in the layer above; layer 0..3, then the boss at 4
export interface Offer { part: string; price: number } // price 0 on the "pick one" screen
export type Phase =
  | { at: 'map' }
  | { at: 'flying'; layer: number; lane: number }
  | { at: 'pick'; offers: Offer[] }                   // one of three, or 20 scrap
  | { at: 'yard' }                                    // after every pick; leave() goes to the map
  | { at: 'forge'; offers: (Offer | null)[]; restocks: number }
  | { at: 'signal'; id: string }
  | { at: 'over'; won: boolean; why: string };

export interface Run {
  version: 1; seed: number; difficulty: Difficulty; deeper: number; daily: string | null; hull: string;
  act: 0 | 1 | 2; layer: number; lane: number;        // where you stand; layer -1 before the act's first stop
  map: Stop[][];                                      // this act only, [layer][lane]
  build: Build; hold: Placed[];                       // at most HOLD parts; col and row mean nothing there
  scrap: number; lights: number; coPilot: string | null; home: string[]; signalsUsed: string[];
  rolls: number;                                      // how many random draws so far, so a loaded run continues the same
  phase: Phase; flights: number; time: number;
  next: { extraCamp?: boolean; payX?: number; foeHealthX?: number }; actDarkDelay: number; echo: Point[] | null;
}

/**
 * sim/run.ts exports exactly these. All are pure: they return a new Run and never change the one given.
 * An action that isn't allowed returns the same object it was given.
 */
export interface RunApi {
  newRun(o: { seed: number; difficulty: Difficulty; hull?: string; coPilot?: string | null; deeper?: number; daily?: string | null; unlocked: readonly string[] }): Run;
  reachable(run: Run): { layer: number; lane: number }[];
  /** Goes to a stop: 'flying' for stops you fly, 'forge' or 'signal' otherwise. */
  enter(run: Run, lane: number, unlocked: readonly string[]): Run;
  flightFor(run: Run): { spec: FlightSpec; gear: FlightGear };
  finish(run: Run, result: FlightResult, unlocked: readonly string[]): Run;
  pick(run: Run, index: number | 'scrap'): Run;       // the part goes to the hold, or is sold if the hold is full
  buy(run: Run, index: number): Run;
  restock(run: Run, unlocked: readonly string[]): Run;
  restockPrice(run: Run): number;
  answer(run: Run, choice: 0 | 1, unlocked: readonly string[]): Run;
  // The yard. Editing never checks that the ship can fly: problem(build) does, and leave() refuses while it says something.
  place(run: Run, holdIndex: number, col: number, row: number): Run; // refused if it overlaps or is outside
  move(run: Run, partIndex: number, col: number, row: number): Run;
  stow(run: Run, partIndex: number): Run;             // never the core
  sell(run: Run, from: 'hold' | 'build', index: number): Run;
  mend(run: Run, partIndex: number): Run;             // 10 scrap, free while phase is 'forge'
  leave(run: Run): Run;                               // yard, forge -> map; after a boss, the next act's map
}
export const HOLD = 6;
