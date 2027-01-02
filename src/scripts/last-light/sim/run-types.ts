// What a run is between flights. Plain data, so it can be saved as JSON at any moment.
import type { Family } from './cards';
import type { Cards, Difficulty, Point, StopKind } from './types';

export interface Stop { layer: number; lane: number; kind: StopKind; next: number[]; gives?: Family } // `next` holds lanes in the layer above; layer 0..3, then the boss at 4
export type Phase =
  | { at: 'map' }
  | { at: 'flying'; layer: number; lane: number }     // layer 5 is the First Engine
  | { at: 'pick'; cards: string[]; takes: number }    // `takes`: how many more may be taken
  | { at: 'forge'; shelf: (string | null)[]; restocks: number; lights: number /* bought here */ }
  | { at: 'signal'; id: string }
  | { at: 'over'; won: boolean; why: string };

export interface Run {
  version: 2; seed: number; difficulty: Difficulty; hour: number; frame: string; perks: string[];
  act: 0 | 1 | 2; layer: number; lane: number;        // where you stand; layer -1 before the act's first stop
  map: Stop[][];                                      // this act only, [layer][lane]
  path: string[];                                     // the stops stood on in this act, as 'layer:lane'
  cards: Cards; shuffles: number; scrap: number; stars: number; lights: number; maxLights: number;
  coPilot: string | null; home: string[]; signalsUsed: string[];
  rolls: number;                                      // how many random draws so far, so a loaded run continues the same
  phase: Phase; flights: number; kills: number; time: number; chairUsed: boolean;
  next: { extraCamp?: boolean; dare?: boolean }; actDarkDelay: number; echo: Point[] | null;
}
