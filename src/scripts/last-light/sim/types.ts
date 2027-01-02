export type Difficulty = 'cadet' | 'pilot' | 'ace';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type PartClass = 'engine' | 'tank' | 'boiler' | 'leg' | 'cabin' | 'weapon' | 'armor' | 'utility' | 'active' | 'oddity';

/** Everything a part can change. Omitted means no change. `x` keys multiply, the rest add. */
export interface Mods {
  thrust?: number; burn?: number; fuel?: number; regen?: number; seats?: number; legs?: number;
  speedTol?: number; angleTol?: number; armor?: number;
  turnX?: number; windX?: number; plumeX?: number; scrapX?: number;
  gunX?: number; dmgX?: number;    // how fast the guns fire, and how hard they hit
}
export interface PartDef {
  id: string; name: string; class: PartClass; rarity: Rarity;
  w: 1 | 2; h: 1 | 2; mass: number; cost: number;
  mods: Mods; hot?: Mods;          // `hot` is added on top while a boiler touches the part
  behavior?: string;               // a handler in sim/behaviors.ts, for what numbers can't say
  text: string; hotText?: string;  // what the player reads
}
/** col 0..4 from the left, row 0..5 from the bottom; a 2-wide or 2-tall part names its lower left cell. */
export interface Placed { part: string; col: number; row: number; broken?: boolean }
export interface Build { parts: Placed[] }

export interface ShipStats {
  mass: number; thrust: number; burn: number; maxFuel: number; regen: number; seats: number;
  turn: number;      // rad/s at full tilt
  drift: number;     // rad/s the ship leans while thrusting, from an off-center engine
  speedTol: number; angleTol: number; windX: number; plumeX: number; scrapX: number; armor: number; gunX: number; dmgX: number;
  feet: number;      // units from the center of mass down to the lowest part
  halfWidth: number; hot: boolean[]; behaviors: string[];
}

export interface Input { left: boolean; right: boolean; thrust: boolean; ability: boolean /* the dash */; skill?: boolean }
/** How the ship answers the buttons. Smooth and hover are the easy ones, classic is the old lander. */
export type FlyStyle = 'smooth' | 'hover' | 'classic';
export interface Point { x: number; y: number }
export interface Pad extends Point { half: number; kind: 'start' | 'camp' | 'gate' | 'boss'; crew?: string; scrap: number; fuel: number; done: boolean; range?: number; vx?: number; baseX?: number; heatAt?: number /* last landing that could warm the boiler */; paid?: boolean /* its landing grade has been paid */ }
export type StopKind = 'rescue' | 'salvage' | 'hunt' | 'beacon' | 'signal' | 'forge' | 'boss';
export interface FlightSpec { seed: number; act: 0 | 1 | 2; layer: number; kind: StopKind; difficulty: Difficulty; deeper: number }
/** `t` is seconds in `mode`. A hunt's Gate waits for the `marked`. `a`, `b` and the rest mean what the foe's own file says (sim/foes/). */
export interface Foe extends Point { id: number; kind: string; vx: number; vy: number; hp: number; t: number; mode: string; marked?: boolean; max?: number; hitAt?: number; a?: number; b?: number; pad?: number; home?: Point; path?: Point[]; ink?: Ink[] }
/** A drop of a Ray's ink, harmful while `life` lasts. */
export interface Ink extends Point { life: number }
export interface Shot extends Point { vx: number; vy: number; mine: boolean; life: number }
export interface Ship extends Point { vx: number; vy: number; angle: number; omega: number; fuel: number; ember: number; pips: number; armor: number; thrusting: boolean; landed: number | null; flicker: number; flickerX: number; flickerY: number; charge: number; recharge: number; safe: number; aboard: string[]; boarding: number }
/** What a dead Hush leaves. It falls slowly, then flies to a ship that comes near. Gives fuel and scrap. */
export interface Spark extends Point { vx: number; vy: number; life: number; fuel: number; scrap: number; pulled: boolean }
/** Something the flame works on. `heat` goes 0..1 and never falls. */
export interface Thing extends Point { id: number; kind: 'crate' | 'lantern'; heat: number; done: boolean; pays?: number /* a crate's scrap, before scrapX */ }
/** What the run hands to a flight, and gets back. */
export interface FlightGear { build: Build; lights: number; coPilot: string | null; darkDelay?: number; extraCamp?: boolean; foeHealthX?: number; echo?: Point[]; style?: FlyStyle }
export interface FlightResult { won: boolean; build: Build; lights: number; scrap: number; home: string[]; time: number; track: Point[]; why: string }
export interface Flight {
  spec: FlightSpec; time: number; width: number; ground: Point[]; pads: Pad[]; gravity: number; wind: number; gust: number;
  build: Build; stats: ShipStats; ship: Ship; foes: Foe[]; shots: Shot[]; things: Thing[]; darkX: number; scrap: number; slow: number;
  gear: FlightGear; par: number; darkStart: number; darkSpeed: number; darkTime: number; gateOpen: boolean; need: string; // why the Gate is shut, for the player
  lastPad: number; rewind: number;    // seconds of rewind scene left; nothing else runs meanwhile
  track: Point[];                     // a position every 1/30 s, for the rewind and for Echo
  why: string;                        // the last crash, in one short line
  state: 'flying' | 'landed' | 'lost' | 'won'; events: SimEvent[];
  thawX?: number; lanternX?: number; flameX?: number; // speed of thawing and lighting, and flame damage; 1 unless a part or co-pilot says so
  // The fight (sim/fight.ts).
  sparks: Spark[];
  kills: number; chain: number; chainT: number; bestChain: number; // `chainT`: seconds until the chain ends
  heat: number;                                     // 0..1; full means the boiler blows
  boil: number;                                     // seconds of overdrive left: guns twice as fast, free thrust
  dashing?: boolean;                                // a dash is doing the damage right now
  quiet: number; sent: number;                      // seconds with no Hush near, and packs sent so far
  style: FlyStyle;
  skillWait?: number; skillHeld?: boolean; skillKills?: number; shell?: number; // seconds until the skill is back; seconds of Hard Shell left
  abilityHeld?: boolean; dash?: { x: number; y: number; vx: number; vy: number }; // where a Flicker began, and the speed it came with
  reel?: number; reelTime?: number;                 // the pad a hook is pulling to
  inDark?: number; darkWarned?: boolean; gateLeft?: number;
  landedFuel?: number; burning?: boolean; leftAt?: number; // fuel at touchdown; on the Ember now; track length at the last lift-off
}
/** The sim never calls the view. It leaves notes here; the app reads and empties them once a frame. */
export type SimEvent =
  | { type: 'land'; pad: number; speed: number; grade: 'S' | 'A' | 'B' } | { type: 'hard-landing'; part: number }
  | { type: 'crash'; why: string } | { type: 'rewind' } | { type: 'part-broken'; part: number } | { type: 'board'; crew: string }
  | { type: 'scrap'; amount: number; x: number; y: number } | { type: 'foe-hit'; foe: number; x: number; y: number; damage: number }
  | { type: 'foe-dead'; foe: number; kind: string; x: number; y: number; chain: number; dash: boolean } // `chain` counts this kill
  | { type: 'gun'; id: string; x: number; y: number; angle: number } // a shot leaves the ship
  | { type: 'spark'; x: number; y: number } | { type: 'near-miss'; x: number; y: number } | { type: 'boil'; on: boolean } | { type: 'pack'; x: number; y: number }
  | { type: 'hurt' | 'bite' | 'bump'; x: number; y: number } | { type: 'foe-fire'; foe: number }
  | { type: 'ability'; id: string } | { type: 'pip-lost'; left: number } | { type: 'dark-near' } | { type: 'thaw' | 'lantern'; thing: number } | { type: 'gate-open' } | { type: 'say'; text: string } | { type: 'won' } | { type: 'lost' }
  | { type: 'zap'; from: Point; to: Point; id: string };
