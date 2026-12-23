import type { Meters } from './types';

export const MINUTE_MS = 60_000;

export const STARTING_METERS: Readonly<Meters> = {
  stamina: 100,
  fullness: 80,
  joy: 75,
};

export const STARTING_COINS = 30;
export const METER_MIN = 0;
export const METER_MAX = 100;

/** Restore 1 stamina every 3 real minutes, including while away (capped at 100). */
export const STAMINA_REFILL_MS = 3 * MINUTE_MS;

/** Visible-only passive decay intervals and floors (never raises values already below floor). */
export const FULLNESS_DECAY_MS = 12 * MINUTE_MS;
export const FULLNESS_PASSIVE_FLOOR = 35;

export const JOY_DECAY_MS = 20 * MINUTE_MS;
export const JOY_PASSIVE_FLOOR = 40;

/** Departure requirement for paid work/practice. */
export const MIN_WORK_FULLNESS = 20;

/** Short grace window after start where full undo refund is allowed. */
export const UNDO_WINDOW_MS = 5_000;

export const ERRAND_DEF = {
  kind: 'errand' as const,
  durationMs: 2 * MINUTE_MS,
  staminaCost: 6,
  fullnessCost: 2,
  coinReward: 6,
  xpReward: 2,
  rewardVersion: 1,
} as const;

export const WORK_ORDER_DEF = {
  kind: 'work_order' as const,
  durationMs: 25 * MINUTE_MS,
  staminaCost: 20,
  fullnessCost: 8,
  coinReward: 18,
  xpReward: 8,
  rewardVersion: 1,
} as const;

export const PRACTICE_DEF = {
  kind: 'practice' as const,
  durationMs: 10 * MINUTE_MS,
  staminaCost: 12,
  fullnessCost: 4,
  coinReward: 0,
  xpReward: 12,
  rewardVersion: 1,
} as const;

export const NAP_DEF = {
  kind: 'nap' as const,
  durationMs: 10 * MINUTE_MS,
  staminaCost: 0,
  fullnessCost: 0,
  staminaRestore: 20,
  coinReward: 0,
  xpReward: 0,
  rewardVersion: 1,
} as const;

export const FREE_TOAST_DEF = {
  staminaBonus: 8,
  staminaBonusThreshold: 70,
  fullnessRestore: 30,
} as const;

export const FAVORITE_MEAL_DEF = {
  coinCost: 6,
  staminaBonus: 12,
  staminaBonusThreshold: 70,
  fullnessRestore: 45,
  joyRestore: 8,
} as const;

export const PLAY_TOGETHER_DEF = {
  joyRestore: 16,
} as const;

export { TRADE_MILESTONE_XP } from '../room/catalog';

export const MAX_RECENT_EVENT_IDS = 128;
