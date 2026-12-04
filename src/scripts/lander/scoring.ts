import { mulberry32 } from './rng';
import type { LevelConfig, Terrain, UpgradeId } from './types';

export type LandingGrade = 'S' | 'A' | 'B';

export interface LandingStyleInput {
  shipX: number;
  padX1: number;
  padX2: number;
  impactSpeed: number;
  speedTolerance: number;
  fuelRatio: number;
  streakBefore: number;
}

export interface LandingStyleResult {
  grade: LandingGrade;
  gradeLabel: 'PERFECT' | 'CLEAN' | 'ROUGH';
  centerAccuracy: number; // 0..1 (1 = dead center)
  softness: number;       // 0..1 (1 = feather soft)
  tags: string[];         // e.g. ['BULLSEYE', 'FEATHER TOUCH', 'FUEL SAVER']
  styleMult: number;      // multiplier from style tags (1.0 .. 1.65)
  nextStreak: number;     // updated clean streak count
  streakMult: number;     // 1.0 .. 2.0
  totalMult: number;      // combined multiplier
}

export interface SignalRelay {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  phase: number;
  collected: boolean;
  pulseAge: number;
}

export interface ThermalVent {
  x: number;
  groundY: number;
  width: number;
  height: number;
  liftAccel: number;
  phase: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
}

export interface TrajectoryPreview {
  points: TrajectoryPoint[];
  impactX: number;
  impactY: number;
  hitsGround: boolean;
  onPad: boolean;
}

export interface UpgradeSynergy {
  id: string;
  name: string;
  requires: readonly [UpgradeId, UpgradeId];
  bonusDust: number;
  tagline: string;
}

export const UPGRADE_SYNERGIES: readonly UpgradeSynergy[] = [
  {
    id: 'carb_overload',
    name: 'Carb Overload',
    requires: ['spaghetti_engine', 'boost_thrusters'],
    bonusDust: 25,
    tagline: 'High-velocity al dente propulsion',
  },
  {
    id: 'bullet_harvester',
    name: 'Bullet Harvester',
    requires: ['vampire_coils', 'star_core'],
    bonusDust: 30,
    tagline: 'Turning enemy fire into pure thrust',
  },
  {
    id: 'zero_g_ballet',
    name: 'Zero-G Ballet',
    requires: ['chrono_crystal', 'feather_gear'],
    bonusDust: 25,
    tagline: 'Weightless slow-motion precision',
  },
  {
    id: 'royal_treasury',
    name: 'Royal Treasury',
    requires: ['golden_goose', 'midas_hull'],
    bonusDust: 35,
    tagline: 'Every landing prints stardust',
  },
  {
    id: 'soft_earth',
    name: 'Soft Earth',
    requires: ['terraformer', 'boomerang_hull'],
    bonusDust: 25,
    tagline: 'No canyon too rough to bounce off',
  },
  {
    id: 'orbital_swarm',
    name: 'Orbital Swarm',
    requires: ['swarm_drones', 'mothership_favor'],
    bonusDust: 30,
    tagline: 'Full perimeter air-defense escort',
  },
  {
    id: 'tex_mex_afterburner',
    name: 'Tex-Mex Afterburner',
    requires: ['jalapeno_injectors', 'overdrive_core'],
    bonusDust: 35,
    tagline: 'Spicy West Texas rocket fuel at maximum thrust',
  },
  {
    id: 'midnight_espresso',
    name: 'Midnight Espresso',
    requires: ['fuel_scoop', 'chrono_crystal'],
    bonusDust: 30,
    tagline: 'Slow-motion focus with endless tank regen',
  },
  {
    id: 'ranch_rodeo',
    name: 'Ranch Hand Rodeo',
    requires: ['grappling_hook', 'rocket_skates'],
    bonusDust: 30,
    tagline: 'Lasso the pad and slide in like a pro',
  },
  {
    id: 'pasta_nebula',
    name: 'Pasta Nebula',
    requires: ['spaghetti_engine', 'gravity_flip'],
    bonusDust: 35,
    tagline: 'Zero-gravity al dente chaos across the moon',
  },
];

/**
 * Computes arcade landing style grade (S / A / B), style callout tags,
 * and Clean Streak multiplier from a safe touchdown.
 */
export function evaluateLandingStyle(input: LandingStyleInput): LandingStyleResult {
  const padCenter = (input.padX1 + input.padX2) * 0.5;
  const padHalf = Math.max(1, (input.padX2 - input.padX1) * 0.5);
  const distFrac = Math.min(1, Math.abs(input.shipX - padCenter) / padHalf);
  const centerAccuracy = Math.max(0, 1 - distFrac);

  const tol = Math.max(1, input.speedTolerance);
  const speedFrac = Math.min(1, Math.abs(input.impactSpeed) / tol);
  const softness = Math.max(0, 1 - speedFrac);

  const tags: string[] = [];
  let styleMult = 1.0;

  if (centerAccuracy >= 0.72) {
    tags.push('BULLSEYE');
    styleMult += 0.25;
  }
  if (softness >= 0.52) {
    tags.push('FEATHER TOUCH');
    styleMult += 0.20;
  }
  if (input.fuelRatio >= 0.55) {
    tags.push('FUEL SAVER');
    styleMult += 0.15;
  }

  const score = centerAccuracy * 0.5 + softness * 0.5;
  let grade: LandingGrade = 'B';
  let gradeLabel: 'PERFECT' | 'CLEAN' | 'ROUGH' = 'ROUGH';
  if (score >= 0.70 || (tags.includes('BULLSEYE') && tags.includes('FEATHER TOUCH'))) {
    grade = 'S';
    gradeLabel = 'PERFECT';
  } else if (score >= 0.45 || tags.length >= 1) {
    grade = 'A';
    gradeLabel = 'CLEAN';
  }

  const nextStreak = grade === 'B' ? 0 : Math.max(0, input.streakBefore) + 1;
  // Clean streak ramps +15% per consecutive S/A landing up to 2.0x
  const streakMult = Number(Math.min(2.0, 1.0 + Math.max(0, nextStreak - 1) * 0.15).toFixed(2));
  const totalMult = Number((styleMult * streakMult).toFixed(2));

  return {
    grade,
    gradeLabel,
    centerAccuracy: Number(centerAccuracy.toFixed(3)),
    softness: Number(softness.toFixed(3)),
    tags,
    styleMult: Number(styleMult.toFixed(2)),
    nextStreak,
    streakMult,
    totalMult,
  };
}

/**
 * Generates 1-2 optional floating Signal Relay Rings on levels >= 1 (level 2+).
 * Deterministic from cfg.seed so every run on a given level has fair placement.
 */
export function generateSignalRelays(
  cfg: LevelConfig,
  terrain: Terrain,
  width: number,
  height: number,
  levelIdx: number
): SignalRelay[] {
  if (levelIdx < 1) return [];
  const rand = mulberry32((cfg.seed * 131 + 17) >>> 0);
  const count = levelIdx >= 4 ? 2 : 1;
  const relays: SignalRelay[] = [];

  const padCenter = (terrain.pad.xStart + terrain.pad.xEnd) * 0.5;
  const marginX = Math.max(64, width * 0.12);

  for (let i = 0; i < count; i++) {
    // Place off-center in interesting approach corridors
    let x = marginX + rand() * (width - marginX * 2);
    if (Math.abs(x - padCenter) < 55) {
      x = x < width * 0.5 ? Math.max(marginX, padCenter - 95) : Math.min(width - marginX, padCenter + 95);
    }
    const minY = Math.max(84, height * 0.22);
    const maxY = Math.min(height * 0.58, terrain.pad.y - 105);
    const baseY = maxY > minY ? minY + rand() * (maxY - minY) : height * 0.34;
    relays.push({
      id: i + 1,
      x,
      y: baseY,
      baseY,
      radius: 22,
      phase: rand() * Math.PI * 2,
      collected: false,
      pulseAge: 0,
    });
  }

  return relays;
}

/**
 * Detects newly unlocked upgrade synergies given picked upgrade ids
 * and already-triggered synergy ids.
 */
export function findNewSynergies(
  pickedIds: ReadonlyArray<string>,
  unlockedIds: ReadonlySet<string>
): UpgradeSynergy[] {
  const owned = new Set(pickedIds);
  return UPGRADE_SYNERGIES.filter(
    (s) => !unlockedIds.has(s.id) && owned.has(s.requires[0]) && owned.has(s.requires[1])
  );
}

/**
 * Returns any synergies that picking `candidateId` right now would immediately
 * complete (used to badge upgrade cards with "⚡ SYNERGY").
 */
export function findPendingSynergies(
  pickedIds: ReadonlyArray<string>,
  candidateId: UpgradeId,
  unlockedIds: ReadonlySet<string>
): UpgradeSynergy[] {
  const owned = new Set(pickedIds);
  return UPGRADE_SYNERGIES.filter((s) => {
    if (unlockedIds.has(s.id)) return false;
    const [a, b] = s.requires;
    return (a === candidateId && owned.has(b)) || (b === candidateId && owned.has(a));
  });
}

/**
 * Generates 1-2 shimmering Lunar Thermal Updraft Vents on levels >= 2 (level 3+),
 * kept clear of the main landing pad corridor.
 */
export function generateThermalVents(
  cfg: LevelConfig,
  terrain: Terrain,
  width: number,
  height: number,
  levelIdx: number,
  sampleGroundY: (x: number) => number
): ThermalVent[] {
  if (levelIdx < 2) return [];
  const rand = mulberry32((cfg.seed * 197 + 43) >>> 0);
  const count = levelIdx >= 6 ? 2 : 1;
  const vents: ThermalVent[] = [];
  const marginX = Math.max(70, width * 0.12);

  for (let i = 0; i < count; i++) {
    let x = marginX + rand() * (width - marginX * 2);
    // Keep vents safely away from the landing pad itself
    if (x > terrain.pad.xStart - 52 && x < terrain.pad.xEnd + 52) {
      x = x < width * 0.5
        ? Math.max(marginX, terrain.pad.xStart - 72)
        : Math.min(width - marginX, terrain.pad.xEnd + 72);
    }
    const groundY = sampleGroundY(x);
    vents.push({
      x,
      groundY,
      width: 34 + rand() * 14,
      height: Math.min(height * 0.48, 170 + rand() * 60),
      liftAccel: 58 + rand() * 22,
      phase: rand() * Math.PI * 2,
    });
  }
  return vents;
}

/**
 * Projects the lander's short-term ballistic trajectory under gravity & wind
 * until terrain contact (or maxSteps), returning points + whether impact lands on pad.
 */
export function predictBallisticTrajectory(params: {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  terrain: Terrain;
  sampleGroundY: (x: number) => number;
  padBonus?: number;
  dt?: number;
  maxSteps?: number;
}): TrajectoryPreview {
  const dt = params.dt ?? 0.08;
  const maxSteps = params.maxSteps ?? 20;
  const padBonus = params.padBonus ?? 0;
  const points: TrajectoryPoint[] = [{ x: params.x, y: params.y }];

  let x = params.x;
  let y = params.y;
  let vx = params.vx;
  let vy = params.vy;
  let hitsGround = false;

  for (let i = 0; i < maxSteps; i++) {
    vx += params.ax * dt;
    vy += params.ay * dt;
    x += vx * dt;
    y += vy * dt;
    const gy = params.sampleGroundY(x);
    if (y >= gy - 6) {
      y = gy - 2;
      points.push({ x, y });
      hitsGround = true;
      break;
    }
    points.push({ x, y });
  }

  const pad = params.terrain.pad;
  const bp = params.terrain.bonusPad;
  const onMain = x >= pad.xStart - padBonus / 2 && x <= pad.xEnd + padBonus / 2;
  const onBonus = !!bp && x >= bp.xStart - padBonus / 2 && x <= bp.xEnd + padBonus / 2;

  return {
    points,
    impactX: x,
    impactY: y,
    hitsGround,
    onPad: hitsGround && (onMain || onBonus),
  };
}

/** Deterministic YYYYMMDD integer seed for Daily Challenge runs. */
export function dailySeedForDate(date: Date = new Date()): number {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  return y * 10000 + m * 100 + d;
}
