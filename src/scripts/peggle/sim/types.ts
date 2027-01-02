/**
 * Core simulation types and constants for Roast & Bounce (Peggle roguelike +
 * simultaneous 1-to-4-player multiplayer). Zero DOM imports.
 */

export const BOARD_W = 800;
export const BOARD_H = 620;
export const DT = 1 / 120;
export const GRAVITY = 540;
export const LAUNCH_SPEED = 540;
export const BALL_R = 8.5;
export const PEG_R = 11.5;
export const LAUNCH_Y = 44;
export const MAX_PLAYERS = 4;
export const SINGLE_CANNON_X = BOARD_W / 2;
export const DUO_CANNON_X: readonly [number, number] = [256, 544];
export const PLAYER_COLORS: readonly [string, string, string, string] = [
  '#F59E0B', // P1 Amber
  '#14B8A6', // P2 Teal
  '#FB7185', // P3 Coral
  '#A78BFA', // P4 Violet
];
export const PLAYER_LIGHT_COLORS: readonly [string, string, string, string] = [
  '#FEF3C7',
  '#CCFBF1',
  '#FFE4E6',
  '#EDE9FE',
];
export const ALL_CANNON_X: readonly number[] = [152, 184, 256, 317, 400, 483, 544, 616, 648];

export function getCannonPositions(count: number): number[] {
  if (count <= 1) return [400];
  if (count === 2) return [256, 544];
  if (count === 3) return [184, 400, 616];
  return [152, 317, 483, 648];
}

export const CATCHER_Y = BOARD_H - 28;
export const CATCHER_BASE_HALF_W = 58;
export const CATCHER_RIM_R = 7;

export const MIN_AIM_ANGLE = 0.16; // radians from horizontal right (downward)
export const MAX_AIM_ANGLE = Math.PI - 0.16;
export const HURRY_DURATION = 3.0; // seconds after any player locks in sync mode

export const FEVER_TIERS: readonly { minCleared: number; mult: number; label: string }[] = [
  { minCleared: 0, mult: 1, label: '1×' },
  { minCleared: 0.25, mult: 2, label: '2×' },
  { minCleared: 0.45, mult: 3, label: '3×' },
  { minCleared: 0.65, mult: 5, label: '5×' },
  { minCleared: 0.85, mult: 10, label: '10×' },
];

export const FEVER_CUPS: readonly number[] = [10000, 50000, 100000, 50000, 10000];
export const ULTRA_FEVER_CUPS: readonly number[] = [100000, 100000, 100000, 100000, 100000];

export const FREE_BALL_THRESHOLDS: readonly number[] = [25000, 75000, 125000];

export type MasterId = 'snoopy' | 'scout' | 'theo' | 'barista';
export type FanfareId = 'ode' | 'william-tell' | 'mountain-king' | 'waltz';
export type PlayerIndex = 0 | 1 | 2 | 3;
export type PlayerCount = 1 | 2 | 3 | 4;
export type SeatKind = 'human' | 'ai';

export type GameMode =
  | 'roguelike'
  | 'local-duel'
  | 'local-coop'
  | 'ai-duel'
  | 'online-duel'
  | 'online-coop';

export type ShotRhythm = 'sync' | 'free';

export type PegKind = 'blue' | 'orange' | 'green' | 'purple' | 'star';
export type PegShape = 'circle' | 'brick';
export type PegModifier = 'none' | 'armor' | 'bomb' | 'caramel';

export type PegMotion =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'orbit';
      readonly cx: number;
      readonly cy: number;
      readonly radius: number;
      readonly speed: number;
      readonly phase: number;
    }
  | {
      readonly kind: 'rail';
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly speed: number;
      readonly phase: number;
    }
  | {
      readonly kind: 'pendulum';
      readonly cx: number;
      readonly cy: number;
      readonly length: number;
      readonly swing: number;
      readonly speed: number;
      readonly phase: number;
    };

export interface Peg {
  id: number;
  kind: PegKind;
  shape: PegShape;
  modifier: PegModifier;
  /** Current world coordinates (updated from motion + ice slide). */
  x: number;
  y: number;
  /** Rest coordinates when motion is none. */
  baseX: number;
  baseY: number;
  r: number;
  /** Half-length of capsule segment for brick pegs (0 for circles). */
  halfLen: number;
  angle: number;
  motion: PegMotion;
  /** Remaining armor durability (1 = one crack left, 0 = cracked). */
  armor: number;
  /** Whether the peg has been lit on the current shot. */
  lit: boolean;
  /** Removed from board after shot cleanup. */
  removed: boolean;
  /** Exploded bomb pegs won't detonate twice. */
  detonated: boolean;
  /** Who lit this peg (for simultaneous multiplayer attribution & Photo Finish). */
  hitBy: PlayerIndex | 'multi' | null;
  hitTick: number;
  /** Brief flash/pop animation clock (seconds remaining). */
  pulse: number;
  /** Berg Deep Freeze slide offset and velocity. */
  slideVx: number;
  slideVy: number;
  slideOffsetX: number;
  slideOffsetY: number;
}

export interface Bumper {
  id: number;
  x: number;
  y: number;
  r: number;
  kick: number;
  pulse: number;
}

export interface Portal {
  id: number;
  pairId: number;
  x: number;
  y: number;
  r: number;
  color: string;
  pulse: number;
}

export interface Ball {
  id: number;
  owner: PlayerIndex;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  heavy: boolean;
  fireball: boolean;
  ghostly: boolean;
  spookyLeft: number;
  uberVolt: boolean;
  isBonusGold: boolean;
  portalCooldown: number;
  clinkCooldown: number;
  stuckX: number;
  stuckY: number;
  stuckTime: number;
  age: number;
  hitsThisShot: number;
  orangeHitsThisShot: number;
  nonBlueCount: number;
  lastNonBlueX: number;
  lastNonBlueY: number;
  lastNonBlueKind: PegKind | null;
  hitWallBeforePeg: boolean;
  hitRimBeforePeg: boolean;
  hitPegYet: boolean;
  active: boolean;
  caughtInMug: boolean;
  feverCupIndex: number;
  trail: { x: number; y: number }[];
}

export interface Cannon {
  owner: PlayerIndex;
  seat: SeatKind;
  masterId: MasterId;
  x: number;
  y: number;
  angle: number;
  recoil: number;
  locked: boolean;
  lockedAngle: number;
  hurryTimer: number;
  /** Turns remaining on active buffs. */
  guideTurns: number;
  flipperTurns: number;
  fireballTurns: number;
  ghostTurns: number;
  tripleScoreTurns: number;
  magicHatTurns: number;
  shotsFired: number;
  ballsLeft: number;
  score: number;
  shotScore: number;
  shotPegSum: number;
  shotPegsHit: number;
  styleBonusThisShot: number;
  streakCatch: number;
  freeBallsAwardedThisShot: number;
  powerActivations: number;
  mood: 'idle' | 'happy' | 'zoom' | 'dizzy' | 'sleep';
  moodTimer: number;
  /** Local reload timer for optional Free Fire rhythm. */
  reloadTimer: number;
  /** Tracks which power triggered on last green hit for UI banners. */
  lastPowerLabel: string;
}

export interface Catcher {
  x: number;
  y: number;
  halfW: number;
  speed: number;
  dir: 1 | -1;
  pyramidTurns: number;
  flash: number;
}

export interface Flipper {
  side: 'left' | 'right';
  pivotX: number;
  pivotY: number;
  length: number;
  angle: number;
  restAngle: number;
  activeAngle: number;
  angularVel: number;
  pressed: boolean;
}

export type RelicId =
  | 'zen-compass'
  | 'heavy-tamper'
  | 'space-press'
  | 'crema-bolt'
  | 'iced-pour'
  | 'decaf-ghost'
  | 'lucky-grinder'
  | 'double-portafilter'
  | 'oat-cushion'
  | 'wide-saucer'
  | 'flying-goggles'
  | 'treat-tax'
  | 'theo-claws'
  | 'cinnamon-dust'
  | 'caramel-bombs'
  | 'starlight-syrup'
  | 'hot-refill'
  | 'second-wind'
  | 'mirror-mug'
  | 'purple-rain'
  | 'gravity-roast'
  | 'chain-reaction'
  | 'biscotti-breaker'
  | 'twin-synergy';

export interface RelicDef {
  readonly id: RelicId;
  readonly name: string;
  readonly origin: string;
  readonly short: string;
  readonly tag: 'power' | 'score' | 'physics' | 'ball' | 'coop';
  readonly cost: number;
}

export interface MasterDef {
  readonly id: MasterId;
  readonly name: string;
  readonly title: string;
  readonly powerName: string;
  readonly powerDesc: string;
  readonly passiveDesc: string;
  readonly fanfare: FanfareId;
  readonly accent: string;
  readonly portrait: string;
  readonly moodSprites?: {
    readonly idle: string;
    readonly happy: string;
    readonly zoom: string;
    readonly dizzy: string;
    readonly sleep: string;
  };
  readonly icon: string;
  readonly baseMugBonus: number;
  readonly catchBonus: number;
  readonly styleMult: number;
  readonly comboMult: number;
}

export type BoardArchetypeId =
  | 'rosetta'
  | 'doghouse'
  | 'yarn-spiral'
  | 'porch-fence'
  | 'twin-cups'
  | 'sunset-rays'
  | 'pinball-counter'
  | 'pour-over'
  | 'double-vortex'
  | 'cat-tree'
  | 'constellation'
  | 'morning-rush';

export interface BoardTwistTag {
  readonly id: 'armor' | 'bombs' | 'caramel' | 'portals' | 'moving' | 'bumpers' | 'stars';
  readonly label: string;
}

export interface BoardSpec {
  readonly archetype: BoardArchetypeId;
  readonly name: string;
  readonly subtitle: string;
  readonly seed: number;
  readonly seedCode: string;
  readonly stage: number;
  readonly isBoss: boolean;
  readonly artDisc: string;
  readonly pegs: Peg[];
  readonly bumpers: Bumper[];
  readonly portals: Portal[];
  readonly twists: readonly BoardTwistTag[];
  readonly initialOrange: number;
  readonly aceScore: number;
  readonly reserveGreenCount: number;
  readonly beanReward: number;
}

export interface BoardOption {
  readonly archetype: BoardArchetypeId;
  readonly name: string;
  readonly subtitle: string;
  readonly seed: number;
  readonly seedCode: string;
  readonly stage: number;
  readonly isBoss: boolean;
  readonly artDisc: string;
  readonly twists: readonly BoardTwistTag[];
  readonly beanReward: number;
  readonly aceScore: number;
}

export type BoardPhase = 'aiming' | 'flying' | 'fever' | 'stage-clear' | 'stage-fail';

export type SimEvent =
  | { type: 'fire'; owner: PlayerIndex; angle: number; ballCount: number; heavy: boolean; fireball: boolean }
  | {
      type: 'peg-hit';
      pegId: number;
      kind: PegKind;
      owner: PlayerIndex;
      x: number;
      y: number;
      comboIndex: number;
      points: number;
    }
  | { type: 'armor-crack'; pegId: number; x: number; y: number }
  | { type: 'bomb'; pegId: number; owner: PlayerIndex; x: number; y: number; radius: number }
  | { type: 'portal'; x1: number; y1: number; x2: number; y2: number; color: string }
  | { type: 'bumper'; x: number; y: number; r: number }
  | {
      type: 'ball-clink';
      x: number;
      y: number;
      bonusSpawned: boolean;
      chain: number;
      owners: [PlayerIndex, PlayerIndex];
    }
  | { type: 'lightning'; x1: number; y1: number; x2: number; y2: number; color: string }
  | { type: 'power'; owner: PlayerIndex; label: string; detail: string }
  | { type: 'mug-catch'; owner: PlayerIndex; x: number; y: number; bonus: number }
  | { type: 'style-shot'; owner: PlayerIndex | 'all'; label: string; points: number; x: number; y: number }
  | { type: 'coin-flip'; owner: PlayerIndex; won: boolean }
  | { type: 'slowmo'; x: number; y: number; active: boolean }
  | { type: 'star-bonus'; owner: PlayerIndex; x: number; y: number }
  | { type: 'fever'; winner: PlayerIndex | 'coop'; ultra: boolean; fanfare: FanfareId }
  | { type: 'fever-cup'; owner: PlayerIndex; cupIndex: number; points: number; x: number; y: number }
  | { type: 'shot-end'; summary: string };

export interface StyleShotRecord {
  readonly label: string;
  readonly points: number;
  readonly owner: PlayerIndex | 'all';
}

export interface SteamPuff {
  x: number;
  y: number;
  angle: number;
  ttl: number;
  maxTtl: number;
}

export interface BoardState {
  spec: BoardSpec;
  mode: GameMode;
  shotRhythm: ShotRhythm;
  phase: BoardPhase;
  playerCount: PlayerCount;
  isMultiplayer: boolean;
  /** Kept as alias for multiplayer checks. */
  isTwoPlayer: boolean;
  isCoop: boolean;
  stage: number;
  relics: RelicId[][];
  cannons: Cannon[];
  pegs: Peg[];
  bumpers: Bumper[];
  portals: Portal[];
  balls: Ball[];
  catcher: Catcher;
  flippers: [Flipper, Flipper];
  reserveGreens: number;
  initialOrange: number;
  orangeLeft: number;
  totalPegsInitial: number;
  pegsRemoved: number;
  simTime: number;
  simTick: number;
  shotTick: number;
  volleyCount: number;
  nextBallId: number;
  /** Dynamic slow-motion factor during final orange peg drama. */
  slowMo: number;
  zoomTarget: { x: number; y: number } | null;
  camZoom: number;
  camX: number;
  camY: number;
  lastOrangeTick: number;
  lastOrangeHit: { owner: PlayerIndex; tick: number } | null;
  clinkChainThisShot: number;
  feverActive: boolean;
  feverUltra: boolean;
  feverTimer: number;
  feverWinner: PlayerIndex | 'coop' | null;
  feverCupHits: number[];
  starsLit: number;
  starSurgeActive: boolean;
  clinksThisBoard: number;
  styleShots: StyleShotRecord[];
  /** Shared RNG state inside board for deterministic effects (purple teleport, coin flip, lightning). */
  rngSeed: number;
  /** Visual beam arcs queued during this tick for renderer. */
  lightningArcs: { x1: number; y1: number; x2: number; y2: number; color: string; ttl: number }[];
  steamPuffs: SteamPuff[];
  events: SimEvent[];
  /** Outcome metadata once cleared or failed. */
  clearStats: {
    ace: boolean;
    fullClear: boolean;
    winner: PlayerIndex | 'draw' | 'coop' | null;
    totalScore: number;
    ballsBonus: number;
  } | null;
}

export interface StepInput {
  flip: boolean[];
  phase: boolean[];
}

export type RunPhase = 'title' | 'setup' | 'lobby' | 'map' | 'playing' | 'draft' | 'shop' | 'stage-result' | 'match-result' | 'run-over';

export interface ShopItem {
  readonly id: string;
  readonly kind: 'relic' | 'balls' | 'reroll';
  readonly label: string;
  readonly detail: string;
  readonly cost: number;
  readonly relicId?: RelicId;
  readonly purchased: boolean;
}

export interface RunState {
  seed: number;
  seedCode: string;
  mode: GameMode;
  shotRhythm: ShotRhythm;
  playerCount: PlayerCount;
  seats: SeatKind[];
  masters: MasterId[];
  stage: number;
  maxStages: number; // 5 main stages + boss; endless goes beyond
  endless: boolean;
  beans: number;
  relics: RelicId[][];
  carryBalls: number[];
  totalScore: number[];
  wins: number[]; // Best-of-3 Duel score per seat
  matchTargetWins: number;
  mapChoices: BoardOption[];
  currentBoardOption: BoardOption | null;
  draftOffers: RelicId[][];
  draftPicked: boolean[];
  shopItems: ShopItem[];
  aceClears: number;
  fullClears: number;
  totalClinks: number;
  phase: RunPhase;
  lastStageClear: {
    boardName: string;
    scores: number[];
    ace: boolean;
    fullClear: boolean;
    beansEarned: number;
    winner: PlayerIndex | 'draw' | 'coop' | null;
    styleCount: number;
  } | null;
}

export interface TrophyDef {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

export interface SaveData {
  bestSoloScore: number;
  highestStage: number;
  runsWon: number;
  aceClears: number;
  fullClears: number;
  totalClinks: number;
  totalShots: number;
  trophies: string[];
  settings: {
    muted: boolean;
    volume: number;
    reducedShake: boolean;
  };
}
