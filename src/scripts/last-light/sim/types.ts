/** `cadet` is the gentle setting, `pilot` the usual one. */
export type Difficulty = 'cadet' | 'pilot';
export interface ShipStats {
  power: number;     // acceleration under full thrust, u/s²
  turn: number;      // rad/s at full tilt, in the classic style
  quick: number;     // how fast the easy styles answer, 1 for the first ship
  speedTol: number; angleTol: number; windX: number;
  feet: number;      // from the ship's middle down to its feet
  halfWidth: number;
}
export interface Input { left: boolean; right: boolean; thrust: boolean; ability: boolean /* the dash */; skill?: boolean }
/** How the ship answers the buttons. Smooth and hover are the easy ones, classic is the old lander. */
export type FlyStyle = 'smooth' | 'hover' | 'classic';
export interface Point { x: number; y: number }
export interface Pad extends Point { half: number; kind: 'start' | 'camp' | 'gate' | 'engine'; crew?: string; scrap: number; done: boolean; range?: number; vx?: number; baseX?: number; heatAt?: number /* last landing that could pay sparks */; paid?: boolean /* its landing grade has been paid */; lamp?: number /* Leave the Light On: seconds until it shoots */ }
export type StopKind = 'rescue' | 'hunt' | 'beacon' | 'starfall' | 'vigil' | 'signal' | 'forge' | 'boss' | 'engine';
/** `hour` is how many of the twelve have been turned back: one more rule against you for each (data/hours.ts). */
export interface FlightSpec { seed: number; act: 0 | 1 | 2; layer: number; kind: StopKind; difficulty: Difficulty; hour: number }
/** `t` is seconds in `mode`. A hunt's Gate waits for the `marked`. `a`, `b` and the rest mean what the foe's own file says (sim/foes/). */
export interface Foe extends Point {
  id: number; kind: string; vx: number; vy: number; hp: number; t: number; mode: string; marked?: boolean; max?: number; hitAt?: number;
  a?: number; b?: number; c?: number; n?: number; pad?: number; home?: Point; path?: Point[]; ink?: Ink[]; of?: number /* the boss it belongs to */;
  crown?: boolean;                                       // worth stars, and four times as tough
  burn?: number; burnBy?: number; slowed?: number; stun?: number; // seconds left; `burnBy` is damage a second
  reaped?: boolean;                                      // what its death sets off has been done
}
/** A drop of a Ray's ink, harmful while `life` lasts. */
export interface Ink extends Point { life: number }
export interface Shot extends Point { vx: number; vy: number; mine: boolean; life: number }
export interface Ship extends Point { vx: number; vy: number; angle: number; omega: number; pips: number; armor: number; thrusting: boolean; landed: number | null; flicker: number; flickerX: number; flickerY: number; charge: number; recharge: number; safe: number; aboard: string[]; boarding: number }
/** What a dead Hush leaves. It falls slowly, then flies to a ship that comes near. Fills the overdrive bar. */
export interface Spark extends Point { vx: number; vy: number; life: number; scrap: number; pulled: boolean }
/** Something to fly close to. `heat` goes 0..1 and never falls, but for a boss's lamps. */
export interface Thing extends Point { id: number; kind: 'lantern' | 'star' | 'vigil'; heat: number; done: boolean; vy?: number; life?: number; worth?: number }
/** What the run hands to a flight, and gets back. */
export interface FlightGear {
  frame: string; cards: Cards; lights: number; maxLights: number; coPilot: string | null; perks: readonly string[]; unlocked: readonly string[];
  friends: readonly string[];        // who is home already this run
  darkDelay?: number; extraCamp?: boolean; foeHealthX?: number; echo?: Point[]; style?: FlyStyle; chairUsed?: boolean;
}
/** Every card held, by id, with its level from 1 to 3. */
export type Cards = Record<string, number>;
export interface FlightResult { won: boolean; cards: Cards; lights: number; scrap: number; stars: number; home: string[]; time: number; kills: number; track: Point[]; why: string; chairUsed: boolean }
/** A shot of the ship's own. */
export interface Bolt extends Point { kind: 'pilot' | 'sun' | 'friend' | 'swallow'; vx: number; vy: number; life: number; damage: number; hit: number[] }
/** A place that burns, or a hole that pulls and then shuts. */
export interface Zone extends Point { kind: 'fire' | 'hole'; r: number; life: number; damage: number }
export interface Train { x: number; y: number; way: number; left: number; damage: number; hit: number[] }
/** Something to draw for a moment. A ring's `x2` is its radius. */
export interface Fx { kind: 'ring' | 'pop' | 'zap' | 'sun'; x: number; y: number; x2: number; y2: number; born: number; life: number }

export interface Flight {
  spec: FlightSpec; time: number; width: number; ground: Point[]; pads: Pad[]; gravity: number; wind: number; gust: number;
  stats: ShipStats; ship: Ship; foes: Foe[]; shots: Shot[]; things: Thing[]; darkX: number; scrap: number; stars: number;
  slow: number; frozen: number;       // seconds of slow time, and of time standing still for everyone but the ship
  cards: Cards; gift: string[] | null; gifts: number; // a camp's two cards: the flight waits for choose(). `gifts` counts them
  gear: FlightGear; par: number; darkStart: number; darkSpeed: number; darkTime: number; edge: boolean; // `edge`: close enough to the Dark for double sparks
  gateOpen: boolean; need: string; goal: { have: number; of: number } | null; // why the Gate is shut, for the player
  lastPad: number; rewind: number;    // seconds of rewind scene left; nothing else runs meanwhile
  track: Point[];                     // a position every 1/30 s, for the rewind and for Echo
  why: string;                        // the last crash, in one short line
  state: 'flying' | 'landed' | 'lost' | 'won'; events: SimEvent[]; style: FlyStyle;
  // The fight (sim/fight.ts).
  sparks: Spark[]; kills: number; chain: number; chainT: number; bestChain: number; // `chainT`: seconds until the chain ends
  heat: number;                       // 0..1: the overdrive bar
  boil: number;                       // seconds of overdrive left: guns twice as fast, everything comes back twice as fast
  quiet: number; sent: number;        // seconds with no Hush near, and packs sent so far
  nextStar: number;                   // seconds until another star falls
  dashing?: boolean;                  // a dash is doing the damage right now
  skillWait: number; skillHeld?: boolean; skillKills: number;
  abilityHeld?: boolean; dash?: { x: number; y: number; vx: number; vy: number }; // where the dash began, and the speed it came with
  inDark?: number; darkWarned?: boolean; leftAt?: number; landedFor: number; braked?: boolean; /* thrust has been down since before the landing */ chairUsed: boolean;
  // What the cards remember (sim/powers.ts).
  timers: Record<string, number>; bolts: Bolt[]; zones: Zone[]; trains: Train[]; fx: Fx[]; lash: number[]; // who the Neon Lash holds
  hits: number; fed: number; luck: () => number;
}
/** The sim never calls the view. It leaves notes here; the app reads and empties them once a frame. */
export type SimEvent =
  | { type: 'land'; pad: number; speed: number; grade: 'S' | 'A' | 'B' } | { type: 'crash'; why: string } | { type: 'rewind' } | { type: 'board'; crew: string } | { type: 'gift' }
  | { type: 'scrap'; amount: number; x: number; y: number } | { type: 'star'; x: number; y: number; worth: number } | { type: 'foe-hit'; foe: number; x: number; y: number; damage: number }
  | { type: 'foe-dead'; foe: number; kind: string; x: number; y: number; chain: number; dash: boolean } // `chain` counts this kill
  | { type: 'gun'; id: string; x: number; y: number; angle: number } // a shot leaves the ship
  | { type: 'spark'; x: number; y: number } | { type: 'near-miss'; x: number; y: number } | { type: 'boil'; on: boolean } | { type: 'pack'; x: number; y: number }
  | { type: 'hurt' | 'bite' | 'bump' | 'shield' | 'burst'; x: number; y: number } | { type: 'foe-fire'; foe: number } | { type: 'boss'; what: 'start' | 'phase' | 'stagger' | 'dead' | 'strike' }
  | { type: 'ability'; id: string } | { type: 'pip-lost'; left: number } | { type: 'light'; left: number } | { type: 'dark-near' } | { type: 'lantern'; thing: number } | { type: 'gate-open' } | { type: 'say'; text: string } | { type: 'won' } | { type: 'lost' }
  | { type: 'zap'; from: Point; to: Point; id: string };
