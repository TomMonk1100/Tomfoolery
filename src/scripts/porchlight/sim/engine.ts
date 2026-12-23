import {
  ERRAND_DEF,
  FAVORITE_MEAL_DEF,
  FREE_TOAST_DEF,
  FULLNESS_DECAY_MS,
  FULLNESS_PASSIVE_FLOOR,
  JOY_DECAY_MS,
  JOY_PASSIVE_FLOOR,
  MAX_RECENT_EVENT_IDS,
  METER_MAX,
  METER_MIN,
  MIN_WORK_FULLNESS,
  MINUTE_MS,
  NAP_DEF,
  PLAY_TOGETHER_DEF,
  PRACTICE_DEF,
  STAMINA_REFILL_MS,
  STARTING_COINS,
  STARTING_METERS,
  TRADE_MILESTONE_XP,
  UNDO_WINDOW_MS,
  WORK_ORDER_DEF,
} from './actions';
import { WISHES, matchGoalForCommand, nextWish, rotateGoal } from './wishes';
import { COZY_XP_REWARDS, addCozyXp } from './progression';
import {
  ITEM_CATALOG,
  SHOP_ITEM_BY_ID,
  STARTER_IDS,
  TRADE_MILESTONE_LABELS,
  cloneAllLayouts,
  cloneInventory,
  createStarterInventory,
  createStarterLayouts,
  isValidShellId,
  type OwnedItem,
  type PlacedItem,
} from '../room/catalog';
import { switchShellLayout, validateLayout } from '../room/grid';
import {
  PRESET_BY_ID,
  clampAppearance,
  cloneAppearance,
  createDefaultAppearance,
} from './appearance';
import {
  ALL_MOTIFS,
  FIRST_MOTIFS,
  revealMotif,
  MAX_DRAWER_DESIGNS,
  MAX_PLACEMENTS,
  clampDesign,
  clampPlacement,
  cloneDrawerState,
  createInitialDrawerState,
  createMotifDesign,
  type MotifId,
} from './drawer';
import {
  ALL_POT_SPECIES,
  ALL_ROUTINES,
  PET_COATS,
  PET_TEMPERAMENTS,
  cloneLifeState,
  countDisplayedCreations,
  createInitialLifeState,
  evaluateGardenBox,
  recordPreferenceChoice,
  scoreRoutines,
  type InvitationKind,
  type PotSpecies,
  type RoutineKind,
  type SavedBloomDesign,
  type SavedFabricDesign,
  type TinRoofTune,
} from './life';
import { cloneLoafRecipe, sanitizeLoafStrokes } from './loaf';
import { sampleInt, sampleUnit } from './rng';
import {
  SCHEMA_VERSION,
  type ActivitySlot,
  type AdvanceResult,
  type ApplyResult,
  type CardiganColor,
  type ChairSpot,
  type ClockRemainders,
  type Command,
  type CostReceipt,
  type ExtraPlateState,
  type HomeShellId,
  type LoafBakeColor,
  type LoafDoughColor,
  type LoafRecipe,
  type LoafResponseOutcome,
  type LoafShape,
  type Meters,
  type NotebookEntry,
  type PendingInvitation,
  type PorchlightState,
  type PresentationEvent,
  type PresetId,
  type RejectionReason,
  type TradeId,
} from './types';

export const FIRST_LOAF_MIN_MS = 60_000;
export const FIRST_LOAF_MAX_MS = 90_000;
export const LATER_LOAF_MIN_MS = 6 * MINUTE_MS;
export const LATER_LOAF_MAX_MS = 18 * MINUTE_MS;
export const MAX_SAVED_LOAVES = 24;
export const MAX_UNPINNED_NOTEBOOK = 24;

const OUTCOME_LINES: Record<LoafResponseOutcome, string> = {
  saved_slice_plate: 'I saved you the piece with the little sun on it.',
  wrapped_heel: 'I wrapped the heel in clean linen while it was still warm.',
  cat_claims_sun: 'The tabby claimed the sunny patch beside your slice.',
};
const INVITATION_LINES: Record<Exclude<InvitationKind, 'marked_loaf'>, string> = {
  fabric_swatch: 'I stitched the swatches into a reversible patch for the cushion.',
  music_chime: 'I hummed a softer ending to your tune while folding towels.',
  chair_spot: 'I brought a book to that window spot and saved your place.',
};
const NEUTRAL_LOAF_STUB: LoafRecipe = {
  id: 'stub-note',
  shape: 'round',
  doughColor: 'honey',
  bakeColor: 'golden',
  strokes: [],
  bakedAt: 0,
};
const ALL_OUTCOMES: readonly LoafResponseOutcome[] = [
  'saved_slice_plate',
  'wrapped_heel',
  'cat_claims_sun',
];

function clampMeter(value: number): number {
  return Math.max(METER_MIN, Math.min(METER_MAX, value));
}

function appendBounded(list: readonly string[], item: string, cap = MAX_RECENT_EVENT_IDS): string[] {
  if (list.includes(item)) return [...list];
  const next = [...list, item];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

function isValidTrade(value: unknown): value is TradeId {
  return value === 'baker' || value === 'stitcher' || value === 'gardener';
}

function isValidPreset(value: unknown): value is PresetId {
  return typeof value === 'string' && Object.hasOwn(PRESET_BY_ID, value);
}

export const MAX_SAVED_LOOKS = 6;

function isValidCardigan(value: unknown): value is CardiganColor {
  return value === 'mesquite' || value === 'brick';
}

function isValidChairSpot(value: unknown): value is ChairSpot {
  return value === 'window' || value === 'hearth';
}

function isValidLoafShape(value: unknown): value is LoafShape {
  return value === 'round' || value === 'long';
}

function isValidDoughColor(value: unknown): value is LoafDoughColor {
  return value === 'honey' || value === 'rye' || value === 'oat';
}

function isValidBakeColor(value: unknown): value is LoafBakeColor {
  return value === 'golden' || value === 'deep' || value === 'pale';
}

function trimUnpinnedNotebook(entries: readonly NotebookEntry[]): NotebookEntry[] {
  let unpinnedCount = 0;
  for (const e of entries) {
    if (!e.pinned) unpinnedCount += 1;
  }
  if (unpinnedCount <= MAX_UNPINNED_NOTEBOOK) return [...entries];
  let toDrop = unpinnedCount - MAX_UNPINNED_NOTEBOOK;
  const kept: NotebookEntry[] = [];
  for (const e of entries) {
    if (!e.pinned && toDrop > 0) {
      toDrop -= 1;
      continue;
    }
    kept.push(e);
  }
  return kept;
}

function pickLoafOutcome(state: PorchlightState, inv: PendingInvitation): LoafResponseOutcome {
  const recent = state.history.recentOutcomes;
  const unused = ALL_OUTCOMES.filter((o) => !recent.includes(o));
  const pool = unused.length > 0 ? unused : ALL_OUTCOMES;

  // Context score: chair by window favors cat_claims_sun; hearth favors wrapped_heel;
  // default warm welcome favors saved_slice_plate. Tie-break deterministically with inv.seed.
  const scores: Record<LoafResponseOutcome, number> = {
    saved_slice_plate: state.history.firstLoafResponded ? 1 : 3,
    wrapped_heel: state.home.chairSpot === 'hearth' ? 2 : 1,
    cat_claims_sun: state.home.chairSpot === 'window' ? 2 : 1,
  };
  let bestScore = -Infinity;
  let tied: LoafResponseOutcome[] = [];
  for (const outcome of pool) {
    const s = scores[outcome];
    if (s > bestScore) {
      bestScore = s;
      tied = [outcome];
    } else if (s === bestScore) {
      tied.push(outcome);
    }
  }
  const pick = Math.floor(sampleUnit(inv.seed, 0).value * tied.length);
  return tied[Math.min(pick, tied.length - 1)];
}

function normalizeResidentName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 32) return null;
  return trimmed;
}

export interface InitialStateOptions {
  saveId?: string;
  seed?: number;
  now?: number;
  name?: string;
  presetId?: PresetId;
  cardiganColor?: CardiganColor;
  movedIn?: boolean;
  chairSpot?: ChairSpot;
  shellId?: HomeShellId;
}

export function createInitialState(options: InitialStateOptions = {}): PorchlightState {
  const now = Number.isFinite(options.now) ? (options.now as number) : 0;
  const seed = Number.isFinite(options.seed) ? (options.seed as number) >>> 0 : 17;
  const presetId: PresetId = isValidPreset(options.presetId) ? options.presetId : 'robin';
  const cardiganColor: CardiganColor = isValidCardigan(options.cardiganColor)
    ? options.cardiganColor
    : 'mesquite';
  const chairSpot: ChairSpot = isValidChairSpot(options.chairSpot) ? options.chairSpot : 'window';
  const shellId: HomeShellId = isValidShellId(options.shellId)
    ? options.shellId
    : 'mesquite_cottage';
  return {
    header: {
      schemaVersion: SCHEMA_VERSION,
      saveId: options.saveId ?? 'porchlight-local',
      revision: 0,
      lastSettledAt: now,
      remainders: {
        staminaRemainderMs: 0,
        fullnessRemainderMs: 0,
        joyRemainderMs: 0,
      },
      seed,
      rngCalls: 0,
    },
    resident: {
      name: options.name ?? 'Robin',
      presetId,
      cardiganColor,
      meters: { ...STARTING_METERS },
      skills: {
        baker: 0,
        stitcher: 0,
        gardener: 0,
      },
      appearance: createDefaultAppearance(cardiganColor, presetId),
      savedLooks: [],
      mirrorDraft: null,
    },
    coins: STARTING_COINS,
    home: {
      shellId,
      movedIn: options.movedIn ?? false,
      chairSpot,
      latestLoaf: null,
      extraPlate: null,
      drawer: createInitialDrawerState(),
      inventory: createStarterInventory(),
      layouts: createStarterLayouts(),
      unlockedMilestones: [],
      activeTrade: 'baker',
      life: createInitialLifeState(),
    },
    activity: null,
    history: {
      settledActionIds: [],
      settledEventIds: [],
      pendingInvitation: null,
      returnedOffer: null,
      notebook: [],
      savedLoaves: [],
      recentOutcomes: [],
      firstLoafResponded: false,
    },
    settings: {
      soundEnabled: false,
      reducedMotion: false,
      lightOverride: 'auto',
    },
  };
}

function applyRefill(
  value: number,
  remainderMs: number,
  elapsedMs: number,
  intervalMs: number,
): { value: number; remainderMs: number } {
  if (value >= METER_MAX) {
    return { value: METER_MAX, remainderMs: 0 };
  }
  const total = remainderMs + elapsedMs;
  const ticks = Math.floor(total / intervalMs);
  const nextValue = Math.min(METER_MAX, value + ticks);
  const nextRemainder = nextValue >= METER_MAX ? 0 : total - ticks * intervalMs;
  return { value: nextValue, remainderMs: nextRemainder };
}

function applyPassiveDecay(
  value: number,
  remainderMs: number,
  visibleMs: number,
  intervalMs: number,
  floor: number,
): { value: number; remainderMs: number } {
  // Never raise a value already below its floor; stop decay once floor is reached.
  if (value <= floor) {
    return { value, remainderMs: 0 };
  }
  const total = remainderMs + visibleMs;
  const ticks = Math.floor(total / intervalMs);
  const nextValue = Math.max(floor, value - ticks);
  const nextRemainder = nextValue <= floor ? 0 : total - ticks * intervalMs;
  return { value: nextValue, remainderMs: nextRemainder };
}

function metersEqual(a: Meters, b: Meters): boolean {
  return a.stamina === b.stamina && a.fullness === b.fullness && a.joy === b.joy;
}

/**
 * Purely settles elapsed wall time (stamina refill), visible time (fullness/joy passive decay),
 * and any due active activity (exactly once, atomic with coins + XP + settledActionIds).
 */
export function advance(
  state: PorchlightState,
  now: number,
  visibleElapsed = 0,
): AdvanceResult {
  const safeNow = Number.isFinite(now) ? now : state.header.lastSettledAt;
  const prevWatermark = state.header.lastSettledAt;
  const wallElapsed = Math.max(0, safeNow - prevWatermark);
  const clampedVisible = Math.max(0, Math.min(Number.isFinite(visibleElapsed) ? visibleElapsed : 0, wallElapsed));
  const nextWatermark = Math.max(prevWatermark, safeNow);

  const prevMeters = state.resident.meters;
  const prevRem = state.header.remainders;

  const staminaRes = applyRefill(prevMeters.stamina, prevRem.staminaRemainderMs, wallElapsed, STAMINA_REFILL_MS);
  const fullnessRes = applyPassiveDecay(
    prevMeters.fullness,
    prevRem.fullnessRemainderMs,
    clampedVisible,
    FULLNESS_DECAY_MS,
    FULLNESS_PASSIVE_FLOOR,
  );
  const joyRes = applyPassiveDecay(
    prevMeters.joy,
    prevRem.joyRemainderMs,
    clampedVisible,
    JOY_DECAY_MS,
    JOY_PASSIVE_FLOOR,
  );

  const nextMeters: Meters = {
    stamina: staminaRes.value,
    fullness: fullnessRes.value,
    joy: joyRes.value,
  };
  const nextRemainders: ClockRemainders = {
    staminaRemainderMs: staminaRes.remainderMs,
    fullnessRemainderMs: fullnessRes.remainderMs,
    joyRemainderMs: joyRes.remainderMs,
  };

  const events: PresentationEvent[] = [];
  let nextCoins = state.coins;
  let nextSkills = state.resident.skills;
  let nextActivity: ActivitySlot | null = state.activity;
  let nextSettledActionIds = state.history.settledActionIds;
  let nextExtraPlate = state.home.extraPlate;
  let nextPendingInvitation = state.history.pendingInvitation;
  let nextNotebook = state.history.notebook;
  let nextRecentOutcomes = state.history.recentOutcomes;
  let nextFirstLoafResponded = state.history.firstLoafResponded;
  let nextDrawer = state.home.drawer;
  let nextUnlockedMilestones = state.home.unlockedMilestones;
  let activityChanged = false;
  let invitationChanged = false;

  if (state.activity && nextWatermark >= state.activity.finishesAt) {
    const slot = state.activity;
    activityChanged = true;
    nextActivity = null;
    if (!state.history.settledActionIds.includes(slot.id)) {
      nextSettledActionIds = [...state.history.settledActionIds, slot.id];
      if (slot.kind === 'nap') {
        const restore = slot.staminaRestore ?? NAP_DEF.staminaRestore;
        const prevStam = nextMeters.stamina;
        nextMeters.stamina = clampMeter(prevStam + restore);
        if (nextMeters.stamina >= METER_MAX) {
          nextRemainders.staminaRemainderMs = 0;
        }
        const gained = nextMeters.stamina - prevStam;
        events.push({
          type: 'nap_woken',
          activityId: slot.id,
          staminaGained: gained,
          early: false,
        });
        events.push({
          type: 'activity_completed',
          activityId: slot.id,
          kind: slot.kind,
          trade: slot.trade,
          reward: { ...slot.reward },
        });
      } else {
        nextCoins = state.coins + slot.reward.coins;
        const prevXp = state.resident.skills[slot.trade];
        const newXp = prevXp + slot.reward.xp;
        nextSkills = {
          ...state.resident.skills,
          [slot.trade]: newXp,
        };
        events.push({
          type: 'activity_completed',
          activityId: slot.id,
          kind: slot.kind,
          trade: slot.trade,
          reward: { ...slot.reward },
        });
        for (const threshold of TRADE_MILESTONE_XP) {
          const key = `${slot.trade}:${threshold}`;
          if (newXp >= threshold && !nextUnlockedMilestones.includes(key)) {
            nextUnlockedMilestones = [...nextUnlockedMilestones, key];
            events.push({
              type: 'milestone_unlocked',
              trade: slot.trade,
              xp: threshold,
              label: TRADE_MILESTONE_LABELS[slot.trade][threshold] ?? `${threshold} XP`,
            });
          }
        }
        // Reveal bonus drawer motif naturally after completing work once the drawer is open.
        if (nextDrawer.opened) {
          const nextMotif = ALL_MOTIFS.find((m) => !nextDrawer.unlockedMotifs.includes(m));
          if (nextMotif) {
            const cloned = cloneDrawerState(nextDrawer);
            cloned.unlockedMotifs.push(nextMotif);
            if (!cloned.designs.some((d) => d.sourceKind === 'motif' && d.sourceId === nextMotif)) {
              cloned.designs.push(createMotifDesign(nextMotif, `motif-${nextMotif}`, nextWatermark));
            }
            nextDrawer = cloned;
          }
        }
      }
    }
  }

  // Only resolve a due invitation when no paid activity is currently running.
  if (
    nextActivity === null &&
    state.history.pendingInvitation !== null &&
    nextWatermark >= state.history.pendingInvitation.dueAt
  ) {
    const inv = state.history.pendingInvitation;
    invitationChanged = true;
    nextPendingInvitation = null;
    if (!nextSettledActionIds.includes(inv.id)) {
      const outcome = pickLoafOutcome(state, inv);
      const line =
        inv.kind === 'marked_loaf' ? OUTCOME_LINES[outcome] : INVITATION_LINES[inv.kind];
      const loafCopy = cloneLoafRecipe(inv.loaf);
      const extraPlate: ExtraPlateState = {
        loafId: inv.loafId,
        outcome,
        line,
        loaf: loafCopy,
        resolvedAt: nextWatermark,
      };
      const entry: NotebookEntry = {
        id: `note-${inv.id}`,
        invitationId: inv.id,
        kind: inv.kind,
        outcome,
        line,
        loaf: cloneLoafRecipe(inv.loaf),
        resolvedAt: nextWatermark,
        pinned: false,
        ...(inv.payloadLabel ? { payloadLabel: inv.payloadLabel } : {}),
      };
      if (inv.kind === 'marked_loaf') {
        nextExtraPlate = extraPlate;
        nextFirstLoafResponded = true;
      }
      nextNotebook = trimUnpinnedNotebook([...nextNotebook, entry]);
      nextRecentOutcomes = [...nextRecentOutcomes, outcome].slice(-2);
      nextSettledActionIds = [...nextSettledActionIds, inv.id];
      events.push({
        type: 'invitation_resolved',
        entry,
        extraPlate: inv.kind === 'marked_loaf' ? extraPlate : (nextExtraPlate ?? extraPlate),
      });
    }
  }

  const mChanged = !metersEqual(prevMeters, nextMeters);
  if (mChanged) {
    events.push({ type: 'meters_updated', meters: { ...nextMeters } });
  }

  const rChanged =
    prevRem.staminaRemainderMs !== nextRemainders.staminaRemainderMs ||
    prevRem.fullnessRemainderMs !== nextRemainders.fullnessRemainderMs ||
    prevRem.joyRemainderMs !== nextRemainders.joyRemainderMs;
  const wChanged = nextWatermark !== prevWatermark;

  if (!activityChanged && !invitationChanged && !mChanged && !rChanged && !wChanged) {
    return { state, events: [], changed: false };
  }

  const nextState: PorchlightState = {
    ...state,
    header: {
      ...state.header,
      lastSettledAt: nextWatermark,
      remainders: nextRemainders,
    },
    resident: {
      ...state.resident,
      meters: nextMeters,
      skills: nextSkills,
    },
    coins: nextCoins,
    home:
      invitationChanged ||
      nextDrawer !== state.home.drawer ||
      nextUnlockedMilestones !== state.home.unlockedMilestones
        ? {
            ...state.home,
            extraPlate: nextExtraPlate,
            drawer: nextDrawer,
            unlockedMilestones: nextUnlockedMilestones,
          }
        : state.home,
    activity: nextActivity,
    history: {
      ...state.history,
      settledActionIds: nextSettledActionIds,
      pendingInvitation: nextPendingInvitation,
      notebook: nextNotebook,
      recentOutcomes: nextRecentOutcomes,
      firstLoafResponded: nextFirstLoafResponded,
    },
  };

  return { state: nextState, events, changed: true };
}

function reject(state: PorchlightState, reason: RejectionReason, detail?: string): ApplyResult {
  return detail !== undefined
    ? { ok: false, reason, detail, state, events: [] }
    : { ok: false, reason, state, events: [] };
}

/**
 * Validated, pure command reducer. Rejects duplicate action IDs and stale revisions
 * before advancing due events and applying the command atomically.
 */
export function apply(state: PorchlightState, command: Command): ApplyResult {
  if (!command || typeof command.actionId !== 'string' || !command.actionId.trim()) {
    return reject(state, 'invalid_command');
  }
  if (state.history.settledEventIds.includes(command.actionId)) {
    return reject(state, 'duplicate_action');
  }
  if (command.expectedRevision !== state.header.revision) {
    return reject(state, 'stale_revision');
  }

  const settled = advance(state, command.now, command.visibleElapsed ?? 0);
  const base = settled.state;
  const events: PresentationEvent[] = [...settled.events];

  const clearIdleRoutine = (s: PorchlightState): PorchlightState => {
    if (!s.home.life.currentRoutine) return s;
    const life = cloneLifeState(s.home.life);
    life.currentRoutine = null;
    return { ...s, home: { ...s.home, life } };
  };

  const commit = (
    next: PorchlightState,
    extraEvents: PresentationEvent[] = [],
  ): ApplyResult => {
    const displayedCount = countDisplayedCreations(next);
    const shouldUnlock = displayedCount >= 3 && !next.home.life.porchLight.unlocked;
    const progressEvents: PresentationEvent[] = [];

    // Award Cozy XP for constructive player actions & mark matching active goals ready
    let xpGain = 0;
    switch (command.type) {
      case 'bake_loaf': xpGain = COZY_XP_REWARDS.bakeLoaf; break;
      case 'save_tune': xpGain = COZY_XP_REWARDS.saveTune; break;
      case 'update_garden': xpGain = command.harvest ? COZY_XP_REWARDS.harvestGarden : 0; break;
      case 'buy_item': xpGain = COZY_XP_REWARDS.buyDecor; break;
      case 'commit_room_layout': xpGain = COZY_XP_REWARDS.placeDecor; break;
      case 'pet_companion': xpGain = COZY_XP_REWARDS.petCompanion; break;
      case 'start_errand': xpGain = COZY_XP_REWARDS.errand; break;
      case 'start_practice': xpGain = COZY_XP_REWARDS.practice; break;
      case 'start_work_order': xpGain = COZY_XP_REWARDS.workOrder; break;
      case 'grant_wish': xpGain = COZY_XP_REWARDS.wishGrant; break;
      default: break;
    }

    const matchedGoal = matchGoalForCommand(command.type);
    const readyNow =
      matchedGoal !== null &&
      next.home.life.activeGoals.includes(matchedGoal) &&
      !next.home.life.readyGoals.includes(matchedGoal);

    const xpRes = addCozyXp(next.home.life.progression, xpGain);
    if (readyNow && matchedGoal) {
      progressEvents.push({ type: 'goal_ready', goalId: matchedGoal });
    }
    for (const rank of xpRes.leveledUp) {
      progressEvents.push({
        type: 'level_up',
        level: rank.level,
        rank: rank.title,
        unlocks: rank.unlocks,
      });
    }

    const lifeChanged =
      displayedCount !== next.home.life.porchLight.displayedCreationsCount ||
      shouldUnlock ||
      xpGain > 0 ||
      readyNow;

    const nextLife = lifeChanged
      ? {
          ...next.home.life,
          porchLight: {
            ...next.home.life.porchLight,
            displayedCreationsCount: displayedCount,
            unlocked: next.home.life.porchLight.unlocked || shouldUnlock,
          },
          progression: xpRes.next,
          readyGoals:
            readyNow && matchedGoal
              ? [...next.home.life.readyGoals, matchedGoal]
              : next.home.life.readyGoals,
        }
      : next.home.life;

    const unlockEvents: PresentationEvent[] = shouldUnlock
      ? [{ type: 'porch_light_unlocked', displayedCreationsCount: displayedCount }]
      : [];
    return {
      ok: true,
      state: {
        ...next,
        home: nextLife !== next.home.life ? { ...next.home, life: nextLife } : next.home,
        header: {
          ...next.header,
          revision: state.header.revision + 1,
        },
        history: {
          ...next.history,
          settledEventIds: appendBounded(next.history.settledEventIds, command.actionId),
        },
      },
      events: [...events, ...extraEvents, ...unlockEvents, ...progressEvents],
    };
  };

  switch (command.type) {
    case 'settle': {
      return commit(base);
    }

    case 'start_errand':
    case 'start_work_order':
    case 'start_practice': {
      const def =
        command.type === 'start_work_order'
          ? WORK_ORDER_DEF
          : command.type === 'start_practice'
            ? PRACTICE_DEF
            : ERRAND_DEF;
      const trade: TradeId = command.trade ?? base.home.activeTrade ?? 'baker';
      if (!isValidTrade(trade)) return reject(state, 'invalid_command');
      const activityId = command.activityId ?? command.actionId;
      if (base.history.settledActionIds.includes(activityId)) {
        return reject(state, 'duplicate_action');
      }
      if (base.activity !== null) {
        return reject(state, 'slot_busy');
      }
      if (base.resident.meters.fullness < MIN_WORK_FULLNESS) {
        return reject(state, 'insufficient_fullness');
      }
      if (base.resident.meters.stamina < def.staminaCost) {
        return reject(state, 'insufficient_stamina');
      }

      const startTime = base.header.lastSettledAt;
      const mode = command.mode === 'home' ? 'home' : 'away';
      const costReceipt: CostReceipt = {
        stamina: def.staminaCost,
        fullness: def.fullnessCost,
        coins: 0,
      };
      const slot: ActivitySlot = {
        id: activityId,
        kind: def.kind,
        trade,
        status: 'active',
        startedAt: startTime,
        finishesAt: startTime + def.durationMs,
        undoUntil: startTime + UNDO_WINDOW_MS,
        costReceipt,
        reward: {
          coins: def.coinReward,
          xp: def.xpReward,
          version: def.rewardVersion,
        },
        mode,
      };

      const nextMeters: Meters = {
        ...base.resident.meters,
        stamina: clampMeter(base.resident.meters.stamina - costReceipt.stamina),
        fullness: clampMeter(base.resident.meters.fullness - costReceipt.fullness),
      };

      return commit(
        clearIdleRoutine({
          ...base,
          resident: { ...base.resident, meters: nextMeters },
          home: { ...base.home, activeTrade: trade },
          activity: slot,
        }),
        [
          {
            type: 'activity_started',
            activityId: slot.id,
            kind: slot.kind,
            trade: slot.trade,
            finishesAt: slot.finishesAt,
            cost: { ...costReceipt },
          },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'start_nap': {
      const activityId = command.activityId ?? command.actionId;
      if (base.history.settledActionIds.includes(activityId)) {
        return reject(state, 'duplicate_action');
      }
      if (base.activity !== null) {
        return reject(state, 'slot_busy');
      }
      const startTime = base.header.lastSettledAt;
      const costReceipt: CostReceipt = { stamina: 0, fullness: 0, coins: 0 };
      const slot: ActivitySlot = {
        id: activityId,
        kind: NAP_DEF.kind,
        trade: base.home.activeTrade,
        status: 'active',
        startedAt: startTime,
        finishesAt: startTime + NAP_DEF.durationMs,
        undoUntil: startTime + UNDO_WINDOW_MS,
        costReceipt,
        reward: { coins: 0, xp: 0, version: NAP_DEF.rewardVersion },
        mode: 'home',
        staminaRestore: NAP_DEF.staminaRestore,
      };
      return commit(
        clearIdleRoutine({ ...base, activity: slot }),
        [
          {
            type: 'activity_started',
            activityId: slot.id,
            kind: slot.kind,
            trade: slot.trade,
            finishesAt: slot.finishesAt,
            cost: costReceipt,
          },
        ],
      );
    }

    case 'undo_activity': {
      const slot = base.activity;
      if (!slot) return reject(state, 'no_active_activity');
      if (base.header.lastSettledAt > slot.undoUntil) return reject(state, 'undo_expired');

      const refund: CostReceipt = { ...slot.costReceipt };
      const nextMeters: Meters = {
        ...base.resident.meters,
        stamina: clampMeter(base.resident.meters.stamina + refund.stamina),
        fullness: clampMeter(base.resident.meters.fullness + refund.fullness),
      };
      return commit(
        {
          ...base,
          coins: base.coins + refund.coins,
          resident: { ...base.resident, meters: nextMeters },
          activity: null,
        },
        [
          { type: 'activity_undone', activityId: slot.id, refund },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'recall_activity': {
      const slot = base.activity;
      if (!slot) return reject(state, 'no_active_activity');

      const totalDuration = Math.max(1, slot.finishesAt - slot.startedAt);
      if (slot.kind === 'nap') {
        const elapsed = Math.max(0, Math.min(totalDuration, base.header.lastSettledAt - slot.startedAt));
        const restoreTotal = slot.staminaRestore ?? NAP_DEF.staminaRestore;
        const gainedRaw = Math.floor(restoreTotal * (elapsed / totalDuration));
        const prevStam = base.resident.meters.stamina;
        const nextStam = clampMeter(prevStam + gainedRaw);
        const staminaGained = nextStam - prevStam;
        const nextMeters: Meters = { ...base.resident.meters, stamina: nextStam };
        const refund: CostReceipt = { stamina: 0, fullness: 0, coins: 0 };
        return commit(
          {
            ...base,
            header: {
              ...base.header,
              remainders: {
                ...base.header.remainders,
                staminaRemainderMs: nextStam >= METER_MAX ? 0 : base.header.remainders.staminaRemainderMs,
              },
            },
            resident: { ...base.resident, meters: nextMeters },
            activity: null,
          },
          [
            {
              type: 'nap_woken',
              activityId: slot.id,
              staminaGained,
              early: true,
            },
            { type: 'activity_recalled', activityId: slot.id, refund },
            { type: 'meters_updated', meters: { ...nextMeters } },
          ],
        );
      }

      const remaining = Math.max(0, Math.min(totalDuration, slot.finishesAt - base.header.lastSettledAt));
      const ratio = remaining / totalDuration;

      const refund: CostReceipt = {
        stamina: Math.min(slot.costReceipt.stamina, Math.floor(slot.costReceipt.stamina * ratio)),
        fullness: Math.min(slot.costReceipt.fullness, Math.floor(slot.costReceipt.fullness * ratio)),
        coins: Math.min(slot.costReceipt.coins, Math.floor(slot.costReceipt.coins * ratio)),
      };
      const nextMeters: Meters = {
        ...base.resident.meters,
        stamina: clampMeter(base.resident.meters.stamina + refund.stamina),
        fullness: clampMeter(base.resident.meters.fullness + refund.fullness),
      };
      return commit(
        {
          ...base,
          coins: base.coins + refund.coins,
          resident: { ...base.resident, meters: nextMeters },
          activity: null,
        },
        [
          { type: 'activity_recalled', activityId: slot.id, refund },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'eat_free_toast': {
      const prev = base.resident.meters;
      const staminaGainedRaw =
        prev.fullness <= FREE_TOAST_DEF.staminaBonusThreshold ? FREE_TOAST_DEF.staminaBonus : 0;
      const nextStamina = clampMeter(prev.stamina + staminaGainedRaw);
      const nextFullness = clampMeter(prev.fullness + FREE_TOAST_DEF.fullnessRestore);
      const nextMeters: Meters = { ...prev, stamina: nextStamina, fullness: nextFullness };
      return commit(
        clearIdleRoutine({
          ...base,
          header: {
            ...base.header,
            remainders: {
              ...base.header.remainders,
              staminaRemainderMs: nextStamina >= METER_MAX ? 0 : base.header.remainders.staminaRemainderMs,
            },
          },
          resident: { ...base.resident, meters: nextMeters },
        }),
        [
          {
            type: 'meal_eaten',
            kind: 'free_toast',
            staminaGained: nextStamina - prev.stamina,
            fullnessGained: nextFullness - prev.fullness,
          },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'play_together': {
      const prev = base.resident.meters;
      const nextJoy = clampMeter(prev.joy + PLAY_TOGETHER_DEF.joyRestore);
      const nextMeters: Meters = { ...prev, joy: nextJoy };
      return commit(
        clearIdleRoutine({
          ...base,
          resident: { ...base.resident, meters: nextMeters },
        }),
        [
          { type: 'played_together', joyGained: nextJoy - prev.joy },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'eat_favorite_meal': {
      if (base.coins < FAVORITE_MEAL_DEF.coinCost) {
        return reject(state, 'insufficient_coins');
      }
      const prev = base.resident.meters;
      const staminaGainedRaw =
        prev.fullness <= FAVORITE_MEAL_DEF.staminaBonusThreshold ? FAVORITE_MEAL_DEF.staminaBonus : 0;
      const nextStamina = clampMeter(prev.stamina + staminaGainedRaw);
      const nextFullness = clampMeter(prev.fullness + FAVORITE_MEAL_DEF.fullnessRestore);
      const nextJoy = clampMeter(prev.joy + FAVORITE_MEAL_DEF.joyRestore);
      const nextMeters: Meters = {
        stamina: nextStamina,
        fullness: nextFullness,
        joy: nextJoy,
      };
      return commit(
        clearIdleRoutine({
          ...base,
          header: {
            ...base.header,
            remainders: {
              ...base.header.remainders,
              staminaRemainderMs: nextStamina >= METER_MAX ? 0 : base.header.remainders.staminaRemainderMs,
            },
          },
          coins: base.coins - FAVORITE_MEAL_DEF.coinCost,
          resident: { ...base.resident, meters: nextMeters },
        }),
        [
          {
            type: 'meal_eaten',
            kind: 'favorite_meal',
            staminaGained: nextStamina - prev.stamina,
            fullnessGained: nextFullness - prev.fullness,
            joyGained: nextJoy - prev.joy,
            coinsSpent: FAVORITE_MEAL_DEF.coinCost,
          },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'switch_trade': {
      if (!isValidTrade(command.trade)) return reject(state, 'invalid_command');
      return commit({
        ...base,
        home: {
          ...base.home,
          activeTrade: command.trade,
        },
      });
    }

    case 'buy_item': {
      const shopDef = SHOP_ITEM_BY_ID[command.catalogId];
      if (!shopDef) return reject(state, 'invalid_command');
      if (base.coins < shopDef.price) {
        return reject(state, 'insufficient_coins', `Need ${shopDef.price} coins.`);
      }
      const catalogDef = ITEM_CATALOG[command.catalogId];
      const itemId =
        typeof command.itemId === 'string' && command.itemId.trim()
          ? command.itemId.trim().slice(0, 64)
          : `item-${command.catalogId}-${command.actionId}`;
      const chosenColor =
        typeof command.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(command.color)
          ? command.color
          : catalogDef.defaultColor;
      const newItem: OwnedItem = {
        id: itemId,
        catalogId: command.catalogId,
        color: chosenColor,
        label: shopDef.label,
        source: 'shop',
        purchasedAt: base.header.lastSettledAt,
      };
      return commit(
        {
          ...base,
          coins: base.coins - shopDef.price,
          home: {
            ...base.home,
            inventory: [...cloneInventory(base.home.inventory), newItem],
          },
        },
        [{ type: 'item_purchased', item: newItem, price: shopDef.price }],
      );
    }

    case 'recolor_item': {
      const owned = base.home.inventory.find((i) => i.id === command.itemId);
      if (!owned || !ITEM_CATALOG[owned.catalogId].colors.includes(command.color)) {
        return reject(state, 'invalid_command');
      }
      return commit({
        ...base,
        home: {
          ...base.home,
          inventory: base.home.inventory.map((i) =>
            i.id === owned.id ? { ...i, color: command.color } : { ...i },
          ),
        },
      });
    }

    case 'commit_room_layout': {
      const shellId: HomeShellId =
        command.shellId !== undefined ? command.shellId : base.home.shellId;
      if (!isValidShellId(shellId) || !Array.isArray(command.placements)) {
        return reject(state, 'invalid_command');
      }
      const cleanPlacements: PlacedItem[] = command.placements.map((p) => ({
        itemId: String(p.itemId),
        x: Math.round(p.x),
        y: Math.round(p.y),
        rotation: p.rotation === 90 || p.rotation === 180 || p.rotation === 270 ? p.rotation : 0,
        ...(p.parentId ? { parentId: String(p.parentId) } : {}),
      }));
      const nextLayout = { shellId, placements: cleanPlacements };
      const check = validateLayout(nextLayout, base.home.inventory);
      if (!check.ok) {
        return reject(state, 'invalid_layout', check.errors.map((e) => e.message).join(' '));
      }
      const nextLayouts = cloneAllLayouts(base.home.layouts);
      nextLayouts[shellId] = nextLayout;
      return commit(
        {
          ...base,
          home: {
            ...base.home,
            layouts: nextLayouts,
          },
        },
        [{ type: 'layout_updated', shellId, placedCount: cleanPlacements.length }],
      );
    }

    case 'switch_shell': {
      if (!isValidShellId(command.shellId)) return reject(state, 'invalid_command');
      const { layout, returnedItemIds } = switchShellLayout(
        base.home.layouts,
        command.shellId,
        base.home.inventory,
      );
      const nextLayouts = cloneAllLayouts(base.home.layouts);
      nextLayouts[command.shellId] = layout;
      return commit(
        {
          ...base,
          home: {
            ...base.home,
            shellId: command.shellId,
            layouts: nextLayouts,
          },
        },
        [{ type: 'shell_switched', shellId: command.shellId, returnedItemIds }],
      );
    }

    case 'move_in': {
      const name = normalizeResidentName(command.name);
      const presetId = command.presetId ?? 'robin';
      if (!name || !isValidPreset(presetId) || !isValidCardigan(command.cardiganColor)) {
        return reject(state, 'invalid_command');
      }
      const nextShell: HomeShellId =
        command.shellId !== undefined
          ? isValidShellId(command.shellId)
            ? command.shellId
            : base.home.shellId
          : base.home.shellId;
      if (command.shellId !== undefined && !isValidShellId(command.shellId)) {
        return reject(state, 'invalid_command');
      }
      const syncedAppearance = command.appearance
        ? clampAppearance({ ...command.appearance, customized: true })
        : createDefaultAppearance(command.cardiganColor, presetId);
      const drawer = cloneDrawerState(base.home.drawer);
      drawer.opened = true;
      for (const id of FIRST_MOTIFS) revealMotif(drawer, base.header.lastSettledAt, id);
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            name,
            presetId,
            cardiganColor: command.cardiganColor,
            appearance: syncedAppearance,
          },
          home: {
            ...base.home,
            movedIn: true,
            drawer,
            shellId: nextShell,
          },
        },
        [
          {
            type: 'moved_in',
            name,
            presetId,
            cardiganColor: command.cardiganColor,
            shellId: nextShell,
          },
        ],
      );
    }

    case 'update_look': {
      if (command.name === undefined && command.cardiganColor === undefined) {
        return reject(state, 'invalid_command');
      }
      const nextName =
        command.name === undefined ? base.resident.name : normalizeResidentName(command.name);
      if (!nextName) return reject(state, 'invalid_command');
      if (command.cardiganColor !== undefined && !isValidCardigan(command.cardiganColor)) {
        return reject(state, 'invalid_command');
      }
      const nextCardigan = command.cardiganColor ?? base.resident.cardiganColor;
      const syncedAppearance = cloneAppearance(base.resident.appearance);
      if (command.cardiganColor !== undefined) {
        syncedAppearance.wardrobe.outerwearColor =
          nextCardigan === 'brick' ? '#975347' : '#38615a';
      }
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            name: nextName,
            cardiganColor: nextCardigan,
            appearance: syncedAppearance,
          },
        },
        [
          {
            type: 'look_updated',
            name: nextName,
            cardiganColor: nextCardigan,
          },
        ],
      );
    }

    case 'swap_chair_spot': {
      let nextSpot: ChairSpot;
      if (command.spot !== undefined) {
        if (!isValidChairSpot(command.spot)) return reject(state, 'invalid_command');
        nextSpot = command.spot;
      } else {
        nextSpot = base.home.chairSpot === 'window' ? 'hearth' : 'window';
      }
      const nextLayouts = cloneAllLayouts(base.home.layouts);
      const curLayout = nextLayouts[base.home.shellId];
      const chair = curLayout.placements.find((p) => p.itemId === STARTER_IDS.chair);
      if (chair) {
        const target = nextSpot === 'hearth' ? { x: 5, y: 5 } : { x: 8, y: 2 };
        const candidate = {
          ...curLayout,
          placements: curLayout.placements.map((p) =>
            p.itemId === STARTER_IDS.chair ? { ...p, x: target.x, y: target.y } : p,
          ),
        };
        if (validateLayout(candidate, base.home.inventory).ok) {
          nextLayouts[base.home.shellId] = candidate;
        }
      }
      return commit(
        {
          ...base,
          home: {
            ...base.home,
            chairSpot: nextSpot,
            layouts: nextLayouts,
          },
        },
        [{ type: 'chair_moved', spot: nextSpot }],
      );
    }

    case 'bake_loaf': {
      if (
        !isValidLoafShape(command.shape) ||
        !isValidDoughColor(command.doughColor) ||
        !isValidBakeColor(command.bakeColor)
      ) {
        return reject(state, 'invalid_command');
      }
      const loafId =
        typeof command.loafId === 'string' && command.loafId.trim()
          ? command.loafId.trim().slice(0, 128)
          : `loaf-${command.actionId}`;
      const loaf: LoafRecipe = {
        id: loafId,
        shape: command.shape,
        doughColor: command.doughColor,
        bakeColor: command.bakeColor,
        strokes: sanitizeLoafStrokes(command.strokes),
        bakedAt: base.header.lastSettledAt,
      };
      const ateSlice = command.eatNow !== false;
      const prev = base.resident.meters;
      const nextJoy = clampMeter(prev.joy + PLAY_TOGETHER_DEF.joyRestore);
      let nextStamina = prev.stamina;
      let nextFullness = prev.fullness;
      if (ateSlice) {
        const staminaBonus =
          prev.fullness <= FREE_TOAST_DEF.staminaBonusThreshold ? FREE_TOAST_DEF.staminaBonus : 0;
        nextStamina = clampMeter(prev.stamina + staminaBonus);
        nextFullness = clampMeter(prev.fullness + FREE_TOAST_DEF.fullnessRestore);
      }
      const nextMeters: Meters = {
        stamina: nextStamina,
        fullness: nextFullness,
        joy: nextJoy,
      };
      const nextSavedLoaves = [
        ...base.history.savedLoaves.filter((l) => l.id !== loaf.id),
        cloneLoafRecipe(loaf),
      ].slice(-MAX_SAVED_LOAVES);

      return commit(
        {
          ...base,
          header: {
            ...base.header,
            remainders: {
              ...base.header.remainders,
              staminaRemainderMs:
                nextStamina >= METER_MAX ? 0 : base.header.remainders.staminaRemainderMs,
            },
          },
          resident: { ...base.resident, meters: nextMeters },
          home: {
            ...base.home,
            latestLoaf: cloneLoafRecipe(loaf),
          },
          history: {
            ...base.history,
            savedLoaves: nextSavedLoaves,
          },
        },
        [
          {
            type: 'loaf_baked',
            loaf,
            ateSlice,
            staminaGained: nextStamina - prev.stamina,
            fullnessGained: nextFullness - prev.fullness,
            joyGained: nextJoy - prev.joy,
          },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'leave_it_out': {
      if (base.history.pendingInvitation !== null) {
        return reject(state, 'slot_busy');
      }
      let targetLoaf: LoafRecipe | null = null;
      if (typeof command.loafId === 'string' && command.loafId.trim()) {
        const id = command.loafId.trim();
        targetLoaf =
          base.history.savedLoaves.find((l) => l.id === id) ??
          (base.home.latestLoaf?.id === id ? base.home.latestLoaf : null) ??
          (base.history.returnedOffer?.id === id ? base.history.returnedOffer : null);
      } else {
        targetLoaf = base.home.latestLoaf ?? base.history.returnedOffer;
      }
      if (!targetLoaf) {
        return reject(state, 'invalid_command');
      }
      const invId =
        typeof command.invitationId === 'string' && command.invitationId.trim()
          ? command.invitationId.trim().slice(0, 128)
          : `inv-${command.actionId}`;
      const minDelay = base.history.firstLoafResponded ? LATER_LOAF_MIN_MS : FIRST_LOAF_MIN_MS;
      const maxDelay = base.history.firstLoafResponded ? LATER_LOAF_MAX_MS : FIRST_LOAF_MAX_MS;
      const delayRes = sampleInt(base.header.seed, base.header.rngCalls, minDelay, maxDelay);
      const seedRes = sampleInt(base.header.seed, delayRes.nextCalls, 1, 0x7fff_fffe);
      const invitation: PendingInvitation = {
        id: invId,
        kind: 'marked_loaf',
        loafId: targetLoaf.id,
        loaf: cloneLoafRecipe(targetLoaf),
        anchor: 'table',
        createdAt: base.header.lastSettledAt,
        dueAt: base.header.lastSettledAt + delayRes.value,
        seed: seedRes.value,
      };
      return commit(
        {
          ...base,
          header: {
            ...base.header,
            rngCalls: seedRes.nextCalls,
          },
          history: {
            ...base.history,
            pendingInvitation: invitation,
            returnedOffer: null,
          },
        },
        [{ type: 'invitation_left', invitation }],
      );
    }

    case 'pick_up_invitation': {
      const inv = base.history.pendingInvitation;
      if (!inv) return reject(state, 'no_active_activity');
      const reason = command.reason === 'target_removed' ? 'target_removed' : 'picked_up';
      const returnedLoaf = cloneLoafRecipe(inv.loaf);
      return commit(
        {
          ...base,
          history: {
            ...base.history,
            pendingInvitation: null,
            returnedOffer: returnedLoaf,
          },
        },
        [
          {
            type: 'invitation_returned',
            invitationId: inv.id,
            loaf: returnedLoaf,
            reason,
          },
        ],
      );
    }

    case 'delete_notebook_entry': {
      if (typeof command.entryId !== 'string' || !command.entryId.trim()) {
        return reject(state, 'invalid_command');
      }
      const nextNotebook = base.history.notebook.filter((e) => e.id !== command.entryId);
      if (nextNotebook.length === base.history.notebook.length) {
        return reject(state, 'invalid_command');
      }
      return commit({
        ...base,
        history: {
          ...base.history,
          notebook: nextNotebook,
        },
      });
    }

    case 'toggle_pin_notebook_entry': {
      if (typeof command.entryId !== 'string' || !command.entryId.trim()) {
        return reject(state, 'invalid_command');
      }
      let found = false;
      const nextNotebook = base.history.notebook.map((e) => {
        if (e.id === command.entryId) {
          found = true;
          return { ...e, pinned: !e.pinned };
        }
        return e;
      });
      if (!found) return reject(state, 'invalid_command');
      return commit({
        ...base,
        history: {
          ...base.history,
          notebook: trimUnpinnedNotebook(nextNotebook),
        },
      });
    }

    case 'replay_notebook_entry': {
      if (typeof command.entryId !== 'string' || !command.entryId.trim()) {
        return reject(state, 'invalid_command');
      }
      const entry = base.history.notebook.find((e) => e.id === command.entryId);
      if (!entry) return reject(state, 'invalid_command');
      // Replay is presentation-only: zero coins, zero XP, zero meter changes.
      return commit(base, [{ type: 'invitation_replayed', entry }]);
    }

    case 'update_appearance': {
      if (!command.appearance || !isValidPreset(command.appearance.presetId)) {
        return reject(state, 'invalid_command');
      }
      const nextAppearance = clampAppearance({ ...command.appearance, customized: true });
      const derivedCardigan: CardiganColor =
        nextAppearance.wardrobe.outerwearColor.toLowerCase() === '#975347' ? 'brick' : 'mesquite';
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            presetId: nextAppearance.presetId,
            cardiganColor: derivedCardigan,
            appearance: nextAppearance,
            mirrorDraft: null,
          },
        },
        [{ type: 'appearance_updated', appearance: nextAppearance }],
      );
    }

    case 'save_mirror_draft': {
      if (!command.draft || !isValidPreset(command.draft.presetId)) {
        return reject(state, 'invalid_command');
      }
      const nextDraft = clampAppearance(command.draft);
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            mirrorDraft: nextDraft,
          },
        },
        [{ type: 'mirror_draft_saved', draft: nextDraft }],
      );
    }

    case 'discard_mirror_draft': {
      return commit({
        ...base,
        resident: {
          ...base.resident,
          mirrorDraft: null,
        },
      });
    }

    case 'save_look': {
      const label = normalizeResidentName(command.label);
      if (!label || !command.appearance || !isValidPreset(command.appearance.presetId)) {
        return reject(state, 'invalid_command');
      }
      const lookId =
        typeof command.lookId === 'string' && command.lookId.trim()
          ? command.lookId.trim().slice(0, 64)
          : `look-${command.actionId}`;
      const look = {
        id: lookId,
        label,
        appearance: clampAppearance({ ...command.appearance, customized: true }),
        savedAt: base.header.lastSettledAt,
      };
      const nextLooks = [
        ...base.resident.savedLooks.filter((l) => l.id !== look.id),
        look,
      ].slice(-MAX_SAVED_LOOKS);
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            savedLooks: nextLooks,
          },
        },
        [{ type: 'look_saved', look }],
      );
    }

    case 'delete_saved_look': {
      if (typeof command.lookId !== 'string' || !command.lookId.trim()) {
        return reject(state, 'invalid_command');
      }
      const nextLooks = base.resident.savedLooks.filter((l) => l.id !== command.lookId);
      if (nextLooks.length === base.resident.savedLooks.length) {
        return reject(state, 'invalid_command');
      }
      return commit(
        {
          ...base,
          resident: {
            ...base.resident,
            savedLooks: nextLooks,
          },
        },
        [{ type: 'look_deleted', lookId: command.lookId }],
      );
    }

    case 'open_drawer': {
      const drawer = cloneDrawerState(base.home.drawer);
      const newlyUnlocked: MotifId[] = [];
      drawer.opened = true;
      for (const motifId of FIRST_MOTIFS) {
        if (!drawer.unlockedMotifs.includes(motifId)) {
          drawer.unlockedMotifs.push(motifId);
          newlyUnlocked.push(motifId);
        }
        if (!drawer.designs.some((d) => d.sourceKind === 'motif' && d.sourceId === motifId)) {
          drawer.designs.push(createMotifDesign(motifId, `motif-${motifId}`, base.header.lastSettledAt));
        }
      }
      return commit(
        {
          ...base,
          home: { ...base.home, drawer },
        },
        [{ type: 'drawer_opened', unlockedMotifs: newlyUnlocked }],
      );
    }

    case 'unlock_all_motifs': {
      const drawer = cloneDrawerState(base.home.drawer);
      drawer.opened = true;
      const newlyUnlocked: MotifId[] = [];
      for (const motifId of ALL_MOTIFS) {
        if (!drawer.unlockedMotifs.includes(motifId)) {
          drawer.unlockedMotifs.push(motifId);
          newlyUnlocked.push(motifId);
        }
        if (!drawer.designs.some((d) => d.sourceKind === 'motif' && d.sourceId === motifId)) {
          drawer.designs.push(createMotifDesign(motifId, `motif-${motifId}`, base.header.lastSettledAt));
        }
      }
      return commit(
        {
          ...base,
          home: { ...base.home, drawer },
        },
        [{ type: 'drawer_opened', unlockedMotifs: newlyUnlocked }],
      );
    }

    case 'claim_goal': {
      const life = cloneLifeState(base.home.life);
      if (
        !life.activeGoals.includes(command.goalId) ||
        !life.readyGoals.includes(command.goalId)
      ) {
        return reject(state, 'invalid_command');
      }
      const def = WISHES[command.goalId];
      life.readyGoals = life.readyGoals.filter((g) => g !== command.goalId);
      life.progression.completedGoals += 1;
      life.activeGoals = rotateGoal(
        life.activeGoals,
        command.goalId,
        base.header.seed,
        life.progression.completedGoals,
      );
      if (life.wish.id === command.goalId) {
        life.wish = nextWish(life.wish, base.header.seed);
      }
      const xpRes = addCozyXp(life.progression, def.xp);
      life.progression = xpRes.next;
      const drawer = cloneDrawerState(base.home.drawer);
      if (life.progression.completedGoals === 1 || life.progression.completedGoals % 2 === 0) {
        revealMotif(drawer, base.header.lastSettledAt);
      }
      const extra: PresentationEvent[] = [
        { type: 'goal_completed', goalId: command.goalId, coins: def.coins, xp: def.xp },
      ];
      for (const rank of xpRes.leveledUp) {
        extra.push({
          type: 'level_up',
          level: rank.level,
          rank: rank.title,
          unlocks: rank.unlocks,
        });
      }
      return commit(
        {
          ...base,
          coins: base.coins + def.coins,
          resident: {
            ...base.resident,
            meters: { ...base.resident.meters, joy: clampMeter(base.resident.meters.joy + 5) },
          },
          home: { ...base.home, life, drawer },
        },
        extra,
      );
    }

    case 'grant_wish': {
      const wish = base.home.life.wish;
      if (command.wish !== wish.id) return reject(state, 'invalid_command');
      const life = cloneLifeState(base.home.life);
      life.wish = nextWish(wish, base.header.seed);
      const drawer = cloneDrawerState(base.home.drawer);
      // Every other wish finds a meme, so there is always one more to look forward to.
      const motifId = life.wish.done % 2 === 0 || life.wish.done === 1 ? revealMotif(drawer, base.header.lastSettledAt) : null;
      const { coins } = WISHES[wish.id];
      return commit(
        {
          ...base,
          coins: base.coins + coins,
          resident: { ...base.resident, meters: { ...base.resident.meters, joy: clampMeter(base.resident.meters.joy + 5) } },
          home: { ...base.home, life, drawer },
        },
        [{ type: 'wish_granted', wish: wish.id, coins, motifId }],
      );
    }

    case 'upsert_design': {
      if (!command.design || !command.design.id || !command.design.id.trim()) {
        return reject(state, 'invalid_command');
      }
      const drawer = cloneDrawerState(base.home.drawer);
      const existingIdx = drawer.designs.findIndex((d) => d.id === command.design.id);
      if (existingIdx === -1 && drawer.designs.length >= MAX_DRAWER_DESIGNS) {
        return reject(state, 'slot_busy');
      }
      const nextDesign = clampDesign({
        ...command.design,
        revision: existingIdx >= 0 ? drawer.designs[existingIdx].revision + 1 : 1,
      });
      if (existingIdx >= 0) {
        drawer.designs[existingIdx] = nextDesign;
      } else {
        drawer.designs.push(nextDesign);
      }
      return commit(
        { ...base, home: { ...base.home, drawer } },
        [{ type: 'design_saved', design: nextDesign }],
      );
    }

    case 'clone_design': {
      const drawer = cloneDrawerState(base.home.drawer);
      const src = drawer.designs.find((d) => d.id === command.designId);
      if (!src) return reject(state, 'invalid_command');
      if (drawer.designs.length >= MAX_DRAWER_DESIGNS) return reject(state, 'slot_busy');
      const newId =
        typeof command.newId === 'string' && command.newId.trim()
          ? command.newId.trim().slice(0, 128)
          : `copy-${command.actionId}`;
      const copy = clampDesign({
        ...src,
        id: newId,
        revision: 1,
        label: src.label.endsWith(' copy') ? src.label : `${src.label} copy`,
        createdAt: base.header.lastSettledAt,
      });
      drawer.designs.push(copy);
      return commit(
        { ...base, home: { ...base.home, drawer } },
        [{ type: 'design_saved', design: copy }],
      );
    }

    case 'place_design':
    case 'update_placement': {
      const p = command.placement;
      if (!p || !p.id || !p.designId) return reject(state, 'invalid_command');
      const drawer = cloneDrawerState(base.home.drawer);
      if (!drawer.designs.some((d) => d.id === p.designId)) {
        return reject(state, 'invalid_command');
      }
      const clamped = clampPlacement(p);
      const idx = drawer.placements.findIndex((x) => x.id === clamped.id);
      if (idx === -1) {
        if (drawer.placements.length >= MAX_PLACEMENTS) return reject(state, 'slot_busy');
        drawer.placements.push(clamped);
      } else {
        drawer.placements[idx] = clamped;
      }
      return commit(
        { ...base, home: { ...base.home, drawer } },
        [{ type: 'design_placed', placement: clamped }],
      );
    }

    case 'remove_placement': {
      const drawer = cloneDrawerState(base.home.drawer);
      const before = drawer.placements.length;
      drawer.placements = drawer.placements.filter((p) => p.id !== command.placementId);
      if (drawer.placements.length === before) return reject(state, 'invalid_command');
      return commit({ ...base, home: { ...base.home, drawer } });
    }

    case 'delete_design_everywhere': {
      const drawer = cloneDrawerState(base.home.drawer);
      const target = drawer.designs.find((d) => d.id === command.designId);
      if (!target) return reject(state, 'invalid_command');
      drawer.designs = drawer.designs.filter((d) => d.id !== command.designId);
      const beforePlacements = drawer.placements.length;
      drawer.placements = drawer.placements.filter((p) => p.designId !== command.designId);
      const removedSourceId =
        target.sourceKind === 'personal_image' &&
        !drawer.designs.some(
          (d) => d.sourceKind === 'personal_image' && d.sourceId === target.sourceId,
        )
          ? target.sourceId
          : null;
      return commit(
        { ...base, home: { ...base.home, drawer } },
        [
          {
            type: 'design_deleted',
            designId: target.id,
            removedSourceId,
            removedPlacements: beforePlacements - drawer.placements.length,
          },
        ],
      );
    }

    case 'step_routine': {
      if (base.activity !== null) return reject(state, 'slot_busy');
      const lightKey =
        command.lightKey && command.lightKey !== 'auto' ? command.lightKey : 'dusk';
      const scored = scoreRoutines(base, lightKey, base.header.seed + base.header.revision);
      const chosen =
        command.forcedKind && ALL_ROUTINES.includes(command.forcedKind)
          ? scored.find((s) => s.kind === command.forcedKind) ?? {
              kind: command.forcedKind,
              score: 1,
              label: command.forcedKind,
            }
          : scored[0];
      const life = cloneLifeState(base.home.life);
      life.currentRoutine = {
        kind: chosen.kind,
        startedAt: base.header.lastSettledAt,
        label: chosen.label,
        ...('catalogId' in chosen && chosen.catalogId ? { catalogId: chosen.catalogId } : {}),
      };
      life.preferences = recordPreferenceChoice(life.preferences, chosen.kind);
      return commit(
        { ...base, home: { ...base.home, life } },
        [{ type: 'routine_started', routine: life.currentRoutine }],
      );
    }

    case 'respond_preference_suggestion': {
      const life = cloneLifeState(base.home.life);
      const suggested = life.preferences.pendingSuggestion;
      if (!suggested) return reject(state, 'invalid_command');
      if (command.accept) {
        if (!life.preferences.usualPreferences.includes(suggested)) {
          life.preferences.usualPreferences.push(suggested);
        }
      } else {
        if (!life.preferences.dismissedSuggestions.includes(suggested)) {
          life.preferences.dismissedSuggestions.push(suggested);
        }
      }
      life.preferences.pendingSuggestion = null;
      return commit({ ...base, home: { ...base.home, life } });
    }

    case 'clear_usual_preference': {
      const life = cloneLifeState(base.home.life);
      if (command.kind) {
        life.preferences.usualPreferences = life.preferences.usualPreferences.filter(
          (k) => k !== command.kind,
        );
      } else {
        life.preferences.usualPreferences = [];
        life.preferences.rememberedChairSpot = null;
      }
      return commit({ ...base, home: { ...base.home, life } });
    }

    case 'save_tune': {
      const t = command.tune;
      if (!t || !t.id || !Array.isArray(t.beats) || t.beats.length !== 8) {
        return reject(state, 'invalid_command');
      }
      const validBeat = (b: unknown) =>
        b === null || b === 'mug' || b === 'bucket' || b === 'saucer';
      if (!t.beats.every(validBeat)) return reject(state, 'invalid_command');
      const cleanTune: TinRoofTune = {
        id: String(t.id).slice(0, 64),
        label: String(t.label || 'Roof tune').trim().slice(0, 48) || 'Roof tune',
        beats: [...t.beats] as TinRoofTune['beats'],
        dryDayWateringCan: Boolean(t.dryDayWateringCan),
        savedAt: base.header.lastSettledAt,
      };
      const life = cloneLifeState(base.home.life);
      life.tunes = [...life.tunes.filter((x) => x.id !== cleanTune.id), cleanTune].slice(-12);
      return commit(
        { ...base, home: { ...base.home, life } },
        [{ type: 'tune_saved', tune: cleanTune }],
      );
    }

    case 'update_garden': {
      if (!Array.isArray(command.pots) || command.pots.length !== 6) {
        return reject(state, 'invalid_command');
      }
      const validPot = (p: unknown): p is PotSpecies =>
        typeof p === 'string' && (ALL_POT_SPECIES as readonly string[]).includes(p);
      if (!command.pots.every(validPot)) return reject(state, 'invalid_command');
      const waterSlots = Array.isArray(command.waterSlots)
        ? Array.from(
            new Set(
              command.waterSlots
                .filter((i) => Number.isInteger(i) && i >= 0 && i <= 5)
                .slice(0, 3),
            ),
          )
        : [];
      const life = cloneLifeState(base.home.life);
      life.garden.pots = [...command.pots] as typeof life.garden.pots;
      life.garden.waterSlots = waterSlots;
      const extra: PresentationEvent[] = [];
      if (command.harvest) {
        const evalRes = evaluateGardenBox(life.garden.pots, waterSlots);
        for (const herb of evalRes.herbs) {
          if (!life.garden.harvestedHerbs.includes(herb)) {
            life.garden.harvestedHerbs.push(herb);
          }
        }
        const label =
          (command.bloomLabel ?? '').trim().slice(0, 40) ||
          (evalRes.flowers.length > 0 ? `${evalRes.flowers[0]} bouquet` : 'Kitchen herbs');
        const bloom: SavedBloomDesign = {
          id: `bloom-${command.actionId}`,
          label,
          colors: evalRes.bloomColors,
          species: evalRes.flowers,
          harvestedAt: base.header.lastSettledAt,
        };
        life.garden.blooms = [...life.garden.blooms, bloom].slice(-12);
        life.garden.vaseBloomId = bloom.id;
        extra.push({ type: 'garden_harvested', herbs: evalRes.herbs, bloomLabel: label });
      }
      return commit({ ...base, home: { ...base.home, life } }, extra);
    }

    case 'configure_pet': {
      const life = cloneLifeState(base.home.life);
      if (command.status !== undefined) {
        if (
          command.status !== 'visitor' &&
          command.status !== 'stay' &&
          command.status !== 'visit_sometimes' &&
          command.status !== 'just_us'
        ) {
          return reject(state, 'invalid_command');
        }
        life.pet.status = command.status;
      }
      if (command.species !== undefined) {
        if (command.species !== 'cat' && command.species !== 'dog') {
          return reject(state, 'invalid_command');
        }
        life.pet.species = command.species;
      }
      if (command.name !== undefined) {
        const nm = normalizeResidentName(command.name);
        if (!nm) return reject(state, 'invalid_command');
        life.pet.name = nm;
      }
      if (command.coat !== undefined) {
        if (!(PET_COATS as readonly string[]).includes(command.coat)) {
          return reject(state, 'invalid_command');
        }
        life.pet.coat = command.coat;
      }
      if (command.collarColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(command.collarColor)) {
        life.pet.collarColor = command.collarColor;
      }
      if (command.temperament !== undefined) {
        if (!(PET_TEMPERAMENTS as readonly string[]).includes(command.temperament)) {
          return reject(state, 'invalid_command');
        }
        life.pet.temperament = command.temperament;
      }
      if (
        command.favoriteSpot !== undefined &&
        (command.favoriteSpot === 'window_chair' ||
          command.favoriteSpot === 'rug' ||
          command.favoriteSpot === 'hearth')
      ) {
        life.pet.favoriteSpot = command.favoriteSpot;
      }
      return commit(
        { ...base, home: { ...base.home, life } },
        [
          {
            type: 'pet_updated',
            status: life.pet.status,
            species: life.pet.species,
            name: life.pet.name,
            bond: life.pet.bond,
          },
        ],
      );
    }

    case 'pet_companion': {
      if (base.home.life.pet.status === 'just_us') {
        return reject(state, 'invalid_command');
      }
      const life = cloneLifeState(base.home.life);
      life.pet.bond += 1;
      const nextJoy = clampMeter(base.resident.meters.joy + 6);
      const nextMeters: Meters = { ...base.resident.meters, joy: nextJoy };
      return commit(
        {
          ...base,
          resident: { ...base.resident, meters: nextMeters },
          home: { ...base.home, life },
        },
        [
          {
            type: 'pet_updated',
            status: life.pet.status,
            species: life.pet.species,
            name: life.pet.name,
            bond: life.pet.bond,
          },
          { type: 'meters_updated', meters: { ...nextMeters } },
        ],
      );
    }

    case 'leave_invitation': {
      if (base.history.pendingInvitation !== null) return reject(state, 'slot_busy');
      const kind: InvitationKind = command.kind;
      if (
        kind !== 'marked_loaf' &&
        kind !== 'fabric_swatch' &&
        kind !== 'music_chime' &&
        kind !== 'chair_spot'
      ) {
        return reject(state, 'invalid_command');
      }
      const invId =
        typeof command.invitationId === 'string' && command.invitationId.trim()
          ? command.invitationId.trim().slice(0, 128)
          : `inv-${command.actionId}`;
      const minDelay = base.history.firstLoafResponded ? LATER_LOAF_MIN_MS : FIRST_LOAF_MIN_MS;
      const maxDelay = base.history.firstLoafResponded ? LATER_LOAF_MAX_MS : FIRST_LOAF_MAX_MS;
      const delayRes = sampleInt(base.header.seed, base.header.rngCalls, minDelay, maxDelay);
      const seedRes = sampleInt(base.header.seed, delayRes.nextCalls, 1, 0x7fff_fffe);
      const life = cloneLifeState(base.home.life);
      let payloadLabel = (command.payloadLabel ?? '').trim().slice(0, 48);
      if (kind === 'fabric_swatch') {
        const colors = command.fabricColors ?? ['#975347', '#38615a'];
        const fabric: SavedFabricDesign = {
          id: `fabric-${command.actionId}`,
          label: payloadLabel || 'Patched swatch',
          colorA: colors[0],
          colorB: colors[1],
          createdAt: base.header.lastSettledAt,
        };
        life.fabrics = [...life.fabrics, fabric].slice(-12);
        payloadLabel = fabric.label;
      } else if (kind === 'chair_spot') {
        life.preferences.rememberedChairSpot = base.home.chairSpot;
        payloadLabel = payloadLabel || `Saved chair (${base.home.chairSpot})`;
      } else if (kind === 'music_chime') {
        payloadLabel = payloadLabel || 'Tin-roof chime';
      }
      const targetLoaf =
        base.home.latestLoaf ?? base.history.returnedOffer ?? NEUTRAL_LOAF_STUB;
      const anchor =
        kind === 'music_chime' ? 'chime' : kind === 'chair_spot' ? 'chair' : 'table';
      const invitation: PendingInvitation = {
        id: invId,
        kind,
        loafId: targetLoaf.id,
        loaf: cloneLoafRecipe(targetLoaf),
        anchor,
        createdAt: base.header.lastSettledAt,
        dueAt: base.header.lastSettledAt + delayRes.value,
        seed: seedRes.value,
        ...(payloadLabel ? { payloadLabel } : {}),
        ...(command.fabricColors ? { fabricColors: command.fabricColors } : {}),
        ...(command.tuneId ? { tuneId: command.tuneId } : {}),
      };
      return commit(
        {
          ...base,
          header: { ...base.header, rngCalls: seedRes.nextCalls },
          home: { ...base.home, life },
          history: { ...base.history, pendingInvitation: invitation, returnedOffer: null },
        },
        [{ type: 'invitation_left', invitation }],
      );
    }

    case 'set_porch_light_motif': {
      const life = cloneLifeState(base.home.life);
      life.porchLight.projectedMotifId =
        command.motifId && typeof command.motifId === 'string'
          ? command.motifId.slice(0, 64)
          : null;
      return commit({ ...base, home: { ...base.home, life } });
    }

    case 'update_settings': {
      const nextSettings = { ...base.settings };
      const life = cloneLifeState(base.home.life);
      if (command.soundEnabled !== undefined) nextSettings.soundEnabled = Boolean(command.soundEnabled);
      if (command.reducedMotion !== undefined) nextSettings.reducedMotion = Boolean(command.reducedMotion);
      if (command.lightOverride !== undefined) {
        const l = command.lightOverride;
        if (
          l !== 'auto' &&
          l !== 'dawn' &&
          l !== 'noon' &&
          l !== 'afternoon' &&
          l !== 'dusk' &&
          l !== 'night'
        ) {
          return reject(state, 'invalid_command');
        }
        nextSettings.lightOverride = l;
      }
      if (command.rainEnabled !== undefined) life.rainEnabled = Boolean(command.rainEnabled);
      return commit({
        ...base,
        home: { ...base.home, life },
        settings: nextSettings,
      });
    }

    default:
      return reject(state, 'invalid_command');
  }
}
