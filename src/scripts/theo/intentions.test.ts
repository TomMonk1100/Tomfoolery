import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  feasibleIntentions,
  isActFeasible,
  selectIntention,
} from './intentions.js';
import { makeMemory } from './memory.js';
import {
  STORY_COOLDOWN_SEC,
  STORY_DEFS,
  STORY_INTERVAL_RANGE,
  makeStoryManager,
} from './stories.js';
import { seeded } from './util.js';

interface RoomPresent {
  mugHome?: boolean;
  box?: boolean;
  boxHeld?: boolean;
  yarn?: boolean;
  yarnHeld?: boolean;
  sillReady?: boolean;
  musicOn?: boolean;
  vacuumOut?: boolean;
  vacuumRests?: boolean;
  moth?: boolean;
  wetOrSnow?: boolean;
  bird?: boolean;
  visitor?: boolean;
}

interface Candidate {
  act: string;
  baseWeight: number;
  pull?: number;
}

interface IntentionContext {
  present?: RoomPresent;
  focus?: boolean;
  tired?: number;
  still?: boolean;
  dream?: { wear?: boolean } | null;
  canGlanceSill?: boolean;
  candidates?: Candidate[];
  recent?: Record<string, number>;
  memory?: { weightBias: (act: string) => number } | null;
  recallCooldown?: boolean;
}

interface StoryContext {
  focus?: boolean;
  asleep?: boolean;
  inBox?: boolean;
  yarnHeld?: boolean;
  yarnHidden?: boolean;
  yarnReachable?: boolean;
  yarnKey?: string;
  tired?: number;
  engaged?: number;
  sillReady?: boolean;
  company?: number;
  idle?: number;
  acknowledged?: boolean;
  mugHome?: boolean;
}

function makeFullPresent(overrides: RoomPresent = {}): RoomPresent {
  return {
    mugHome: true,
    box: true,
    boxHeld: false,
    yarn: true,
    yarnHeld: false,
    sillReady: true,
    musicOn: true,
    vacuumOut: true,
    vacuumRests: false,
    moth: false,
    wetOrSnow: false,
    bird: false,
    visitor: false,
    ...overrides,
  };
}

function makeBaseCtx(overrides: IntentionContext = {}): IntentionContext {
  return {
    present: makeFullPresent(overrides.present),
    focus: overrides.focus ?? false,
    tired: overrides.tired ?? 0.2,
    still: overrides.still ?? false,
    dream: overrides.dream ?? null,
    canGlanceSill: overrides.canGlanceSill ?? false,
    candidates: overrides.candidates ?? [
      { act: 'sit', baseWeight: 2, pull: 1 },
      { act: 'loaf', baseWeight: 2, pull: 1 },
      { act: 'nap', baseWeight: 1.5, pull: 1 },
      { act: 'mug', baseWeight: 3, pull: 1 },
      { act: 'box', baseWeight: 2.2, pull: 1 },
      { act: 'yarn', baseWeight: 1.8, pull: 1 },
      { act: 'gift', baseWeight: 1.2, pull: 1 },
      { act: 'zoom', baseWeight: 1.4, pull: 1 },
      { act: 'sill', baseWeight: 1.5, pull: 1 },
      { act: 'vibe', baseWeight: 2.4, pull: 1 },
      { act: 'crumb', baseWeight: 2, pull: 1 },
      { act: 'window', baseWeight: 1.6, pull: 1 },
      { act: 'plant', baseWeight: 1.1, pull: 1 },
      { act: 'biscuits', baseWeight: 1.1, pull: 1 },
      { act: 'love', baseWeight: 1.1, pull: 1 },
    ],
    recent: overrides.recent ?? {},
    memory: overrides.memory ?? null,
    recallCooldown: overrides.recallCooldown ?? false,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Stage 7A: Pure intention selector', () => {
  it('excludes physically impossible acts across room and cat states', () => {
    expect(isActFeasible('mug', { present: { mugHome: false }, focus: false })).toBe(false);
    expect(isActFeasible('mug', { present: { mugHome: true }, focus: true })).toBe(false);
    expect(isActFeasible('mug', { present: { mugHome: true }, focus: false })).toBe(true);

    expect(isActFeasible('box', { present: { box: false, boxHeld: false } })).toBe(false);
    expect(isActFeasible('box', { present: { box: true, boxHeld: true } })).toBe(false);
    expect(isActFeasible('box', { present: { box: true, boxHeld: false } })).toBe(true);

    expect(isActFeasible('yarn', { present: { yarn: false, yarnHeld: false }, still: false })).toBe(false);
    expect(isActFeasible('yarn', { present: { yarn: true, yarnHeld: true }, still: false })).toBe(false);
    expect(isActFeasible('yarn', { present: { yarn: true, yarnHeld: false }, still: true })).toBe(false);
    expect(isActFeasible('yarn', { present: { yarn: true, yarnHeld: false }, still: false })).toBe(true);

    expect(isActFeasible('zoom', { tired: 0.75, focus: false, still: false })).toBe(false);
    expect(isActFeasible('zoom', { tired: 0.9, focus: false, still: false })).toBe(false);
    expect(isActFeasible('zoom', { tired: 0.4, focus: true, still: false })).toBe(false);
    expect(isActFeasible('zoom', { tired: 0.74, focus: false, still: false })).toBe(true);

    expect(isActFeasible('sill', { present: { sillReady: false }, focus: false })).toBe(false);
    expect(isActFeasible('sill', { present: { sillReady: true }, focus: true })).toBe(false);
    expect(isActFeasible('sill', { present: { sillReady: true }, focus: false })).toBe(true);

    expect(isActFeasible('vibe', { present: { musicOn: false } })).toBe(false);
    expect(isActFeasible('vibe', { present: { musicOn: true } })).toBe(true);

    expect(isActFeasible('crumb', { present: { vacuumOut: false } })).toBe(false);
    expect(isActFeasible('crumb', { present: { vacuumOut: true } })).toBe(true);
  });

  it('applies repetition penalty so recently repeated acts have lower weight', () => {
    const candidates: Candidate[] = [
      { act: 'sit', baseWeight: 2, pull: 1 },
      { act: 'loaf', baseWeight: 2, pull: 1 },
    ];
    const recentScored = feasibleIntentions(
      makeBaseCtx({ candidates, recent: { sit: 5, loaf: 120 } }),
    );
    const sitEntry = recentScored.find((item) => item.act === 'sit');
    const loafEntry = recentScored.find((item) => item.act === 'loaf');

    expect(sitEntry).toBeDefined();
    expect(loafEntry).toBeDefined();
    expect(sitEntry!.repPenalty).toBeCloseTo(5 / 95, 5);
    expect(loafEntry!.repPenalty).toBe(1);
    expect(sitEntry!.weight).toBeLessThan(loafEntry!.weight);
    expect(recentScored[0].act).toBe('loaf');
  });

  it('lets room-authoritative feasibility override stale memory preference', () => {
    const staleMemory = {
      weightBias: (act: string) => (act === 'mug' ? 1.25 : 1),
    };
    const ctx = makeBaseCtx({
      present: { mugHome: false },
      memory: staleMemory,
    });

    const scored = feasibleIntentions(ctx);
    expect(scored.some((item) => item.act === 'mug')).toBe(false);

    const rng = seeded(17);
    for (let i = 0; i < 30; i += 1) {
      const picked = selectIntention(ctx, rng);
      expect(picked.act).not.toBe('mug');
      expect(picked.odds.every(([act]) => act !== 'mug')).toBe(true);
    }
  });

  it('returns fallback sit when no candidate is feasible', () => {
    const picked = selectIntention(
      makeBaseCtx({
        present: { mugHome: false, box: false, yarn: false, sillReady: false, musicOn: false, vacuumOut: false },
        candidates: [
          { act: 'mug', baseWeight: 5 },
          { act: 'vibe', baseWeight: 4 },
        ],
      }),
      seeded(9),
    );
    expect(picked).toEqual({ act: 'sit', odds: [] });
  });
});

describe('Stage 7B & 7C: Stories lifecycle', () => {
  const missingYarnCtx: StoryContext = {
    focus: false,
    asleep: false,
    inBox: false,
    yarnHeld: false,
    yarnHidden: true,
    yarnReachable: true,
    tired: 0.2,
  };

  it('exports expected interval, cooldown, and all 6 story definitions', () => {
    expect(STORY_INTERVAL_RANGE).toEqual([600, 1500]);
    expect(STORY_COOLDOWN_SEC).toBe(900);
    expect(Object.keys(STORY_DEFS).sort()).toEqual([
      'absurdNap',
      'attentionSeek',
      'missingYarn',
      'offerGift',
      'rugInspect',
      'safeShelf',
    ]);
  });

  it('completes missingYarn through all 4 steps and records completion stats', () => {
    const mgr = makeStoryManager({ rand: () => 0.5 });
    const started = mgr.startStory('missingYarn', 100, missingYarnCtx);
    expect(started?.stepIndex).toBe(0);
    expect(mgr.active?.id).toBe('missingYarn');

    expect(mgr.advance(102, missingYarnCtx, true)).toEqual({
      state: 'active',
      id: 'missingYarn',
      stepId: 'pause_think',
      stepIndex: 1,
    });
    expect(mgr.advance(104, missingYarnCtx, true)).toEqual({
      state: 'active',
      id: 'missingYarn',
      stepId: 'check_box',
      stepIndex: 2,
    });
    expect(mgr.advance(106, missingYarnCtx, true)).toEqual({
      state: 'active',
      id: 'missingYarn',
      stepId: 'resolve_yarn',
      stepIndex: 3,
    });
    expect(mgr.advance(108, missingYarnCtx, true)).toEqual({
      state: 'completed',
      id: 'missingYarn',
    });

    expect(mgr.active).toBeNull();
    expect(mgr.stats).toEqual({
      started: 1,
      completed: 1,
      interrupted: 0,
      abandoned: 0,
    });
  });

  it('completes missingYarn immediately when visitor grabs yarn mid-search without duplicate reward', () => {
    const mgr = makeStoryManager({ rand: () => 0.5 });
    mgr.startStory('missingYarn', 10, missingYarnCtx);
    mgr.advance(12, missingYarnCtx, true);

    const resolved = mgr.advance(13, { ...missingYarnCtx, yarnHeld: true }, false);
    expect(resolved).toEqual({
      state: 'completed',
      reason: 'visitor_found',
      id: 'missingYarn',
    });
    expect(mgr.active).toBeNull();
    expect(mgr.stats.completed).toBe(1);

    // Subsequent advance must stay idle and not increment completed again.
    expect(mgr.advance(14, { ...missingYarnCtx, yarnHeld: true }, true)).toEqual({ state: 'idle' });
    expect(mgr.stats.completed).toBe(1);
  });

  it('interrupts an active story and enforces cooldown before maybeStart restarts it', () => {
    const mgr = makeStoryManager({ rand: () => 0.5, intervalRange: [100, 100], cooldownSec: 900 });
    const napOnlyCtx: StoryContext = {
      focus: true,
      asleep: false,
      inBox: false,
      tired: 0.8,
      sillReady: false,
    };

    mgr.startStory('absurdNap', 0, napOnlyCtx);
    expect(mgr.interrupt('pet', 10)).toBe(true);
    expect(mgr.active).toBeNull();
    expect(mgr.stats.interrupted).toBe(1);
    expect(mgr.interrupt('pet', 11)).toBe(false);

    // Next opportunity at 100s is within the 900s cooldown after t=10.
    expect(mgr.maybeStart(100, napOnlyCtx)).toBeNull();
    expect(mgr.active).toBeNull();

    // Past cooldown (10 + 900 = 910), absurdNap can start again.
    const restarted = mgr.maybeStart(915, napOnlyCtx);
    expect(restarted?.id).toBe('absurdNap');
  });

  it('abandons stories cleanly on step deadline exceeded and on unreachable yarn', () => {
    const mgrDeadline = makeStoryManager({ rand: () => 0.5 });
    mgrDeadline.startStory('missingYarn', 0, missingYarnCtx);
    const deadlineRes = mgrDeadline.advance(12.1, missingYarnCtx, false);
    expect(deadlineRes).toEqual({
      state: 'abandoned',
      reason: 'deadline',
      id: 'missingYarn',
    });
    expect(mgrDeadline.active).toBeNull();
    expect(mgrDeadline.stats.abandoned).toBe(1);

    const mgrUnreachable = makeStoryManager({ rand: () => 0.5 });
    mgrUnreachable.startStory('missingYarn', 0, missingYarnCtx);
    mgrUnreachable.advance(2, missingYarnCtx, true);
    mgrUnreachable.advance(4, missingYarnCtx, true);
    mgrUnreachable.advance(6, missingYarnCtx, true);

    const unreachableRes = mgrUnreachable.advance(
      8,
      { ...missingYarnCtx, yarnReachable: false, yarnHeld: false },
      false,
    );
    expect(unreachableRes).toEqual({
      state: 'abandoned',
      reason: 'unreachable',
      id: 'missingYarn',
    });
    expect(mgrUnreachable.active).toBeNull();
    expect(mgrUnreachable.stats.abandoned).toBe(1);
  });

  it('suspends for nap and resumes when still valid, or drops when stale or timed out', () => {
    const mgrResume = makeStoryManager({ rand: () => 0.5 });
    mgrResume.startStory('missingYarn', 0, missingYarnCtx);
    mgrResume.advance(5, missingYarnCtx, true);
    expect(mgrResume.suspendForNap(20)).toBe(true);
    expect(mgrResume.active).toBeNull();
    expect(mgrResume.suspended?.stepIndex).toBe(1);

    const resumed = mgrResume.tryResumeAfterNap(100, missingYarnCtx);
    expect(resumed).not.toBeNull();
    expect(resumed?.id).toBe('missingYarn');
    expect(resumed?.stepIndex).toBe(1);
    expect(mgrResume.suspended).toBeNull();
    expect(mgrResume.active?.stepIndex).toBe(1);

    // Drops cleanly when story precondition no longer holds (yarnHidden: false).
    const mgrStale = makeStoryManager({ rand: () => 0.5 });
    mgrStale.startStory('missingYarn', 0, missingYarnCtx);
    mgrStale.suspendForNap(20);
    expect(mgrStale.tryResumeAfterNap(100, { ...missingYarnCtx, yarnHidden: false })).toBeNull();
    expect(mgrStale.suspended).toBeNull();
    expect(mgrStale.active).toBeNull();

    // Drops cleanly after > 360s nap suspension timeout.
    const mgrExpired = makeStoryManager({ rand: () => 0.5 });
    mgrExpired.startStory('missingYarn', 0, missingYarnCtx);
    mgrExpired.suspendForNap(20);
    expect(mgrExpired.tryResumeAfterNap(500, missingYarnCtx)).toBeNull();
    expect(mgrExpired.suspended).toBeNull();
    expect(mgrExpired.active).toBeNull();
  });

  it('bounds attentionSeek to immediate acknowledgement or exactly 3 steps without escalation', () => {
    const seekCtx: StoryContext = {
      asleep: false,
      inBox: false,
      focus: false,
      company: 0.8,
      idle: 30,
      mugHome: true,
      acknowledged: false,
    };

    const mgrAck = makeStoryManager({ rand: () => 0.5 });
    mgrAck.startStory('attentionSeek', 0, seekCtx);
    expect(mgrAck.advance(2, { ...seekCtx, acknowledged: true }, false)).toEqual({
      state: 'completed',
      reason: 'acknowledged',
      id: 'attentionSeek',
    });
    expect(mgrAck.active).toBeNull();

    const mgrFull = makeStoryManager({ rand: () => 0.5 });
    mgrFull.startStory('attentionSeek', 0, seekCtx);
    expect(mgrFull.active?.stepIndex).toBe(0);
    expect(mgrFull.advance(3, seekCtx, true)).toEqual({
      state: 'active',
      id: 'attentionSeek',
      stepId: 'gentle_nudge',
      stepIndex: 1,
    });
    expect(mgrFull.advance(6, seekCtx, true)).toEqual({
      state: 'active',
      id: 'attentionSeek',
      stepId: 'test_mug_stare',
      stepIndex: 2,
    });
    expect(mgrFull.advance(9, seekCtx, true)).toEqual({
      state: 'completed',
      id: 'attentionSeek',
    });
    expect(mgrFull.active).toBeNull();
    expect(mgrFull.stats.completed).toBe(1);
    expect(STORY_DEFS.attentionSeek.steps.map((s) => s.id)).toEqual([
      'sit_nearby',
      'gentle_nudge',
      'test_mug_stare',
    ]);
  });

  it('enforces cadence range, ~25% skip rate, single active story, and per-story cooldown', () => {
    const mgrLow = makeStoryManager({ rand: () => 0 });
    expect(mgrLow.nextOpportunityAt).toBe(600);

    const mgrHigh = makeStoryManager({ rand: () => 0.999999 });
    expect(mgrHigh.nextOpportunityAt).toBeGreaterThanOrEqual(600);
    expect(mgrHigh.nextOpportunityAt).toBeLessThanOrEqual(1500);

    // Deterministic 25% NO-story branch when rand() < 0.25 on maybeStart.
    const skipSeq = [0.5, 0.5, 0.1];
    let idx = 0;
    const mgrSkip = makeStoryManager({ rand: () => skipSeq[idx++] ?? 0.5 });
    expect(mgrSkip.maybeStart(mgrSkip.nextOpportunityAt, missingYarnCtx)).toBeNull();

    // Only one active story may run at a time.
    const mgrSingle = makeStoryManager({ rand: () => 0.5 });
    const first = mgrSingle.startStory('missingYarn', 0, missingYarnCtx);
    expect(first?.id).toBe('missingYarn');
    expect(mgrSingle.startStory('rugInspect', 5, missingYarnCtx)).toBeNull();
    expect(mgrSingle.maybeStart(5000, missingYarnCtx)).toBeNull();
    expect(mgrSingle.active?.id).toBe('missingYarn');
    expect(mgrSingle.stats.started).toBe(1);

    // Per-story cooldown blocks immediate re-selection of completed story until 900s elapse.
    const napCtx: StoryContext = {
      focus: true,
      asleep: false,
      inBox: false,
      tired: 0.8,
      sillReady: false,
    };
    const mgrCd = makeStoryManager({ rand: () => 0.5, intervalRange: [100, 100], cooldownSec: 900 });
    mgrCd.startStory('absurdNap', 0, napCtx);
    mgrCd.advance(2, napCtx, true);
    mgrCd.advance(4, napCtx, true);
    expect(mgrCd.active).toBeNull();
    expect(mgrCd.maybeStart(200, napCtx)).toBeNull();
    expect(mgrCd.maybeStart(905, napCtx)?.id).toBe('absurdNap');
  });
});

describe('Stage 7E: 40-Scenario Deterministic Evaluation Catalog', () => {
  type ScenarioCategory =
    | 'tiredness'
    | 'absent_objects'
    | 'interrupted_actions'
    | 'weather'
    | 'novelty_repetition'
    | 'focus_mode'
    | 'feedback_memory'
    | 'dreams';

  type FaultMode = 'valid' | 'disabled' | 'invalid_act' | 'stale_rev' | 'slow_timeout';

  interface EvalScenario {
    id: string;
    category: ScenarioCategory;
    ctx: IntentionContext;
    fault: FaultMode;
    proposedAct: string;
  }

  const KNOWN_ACTS = new Set([
    'sit', 'blep', 'love', 'ghost', 'wash', 'loaf', 'window', 'tail', 'plant',
    'nap', 'mug', 'zoom', 'glass', 'box', 'yarn', 'gift', 'sill', 'vibe',
    'crumb', 'press', 'moth', 'rain', 'trick', 'sillGlance', 'biscuits',
  ]);

  function buildCatalog(): EvalScenario[] {
    const highYarnMemory = makeMemory({ startVisit: false });
    for (let i = 0; i < 4; i += 1) highYarnMemory.observe('play', 'yarn', { amount: 0.25 });

    const staleMugMemory = { weightBias: (act: string) => (act === 'mug' ? 1.25 : 1) };
    const affectionMemory = { weightBias: (act: string) => (act === 'love' || act === 'biscuits' ? 1.25 : 1) };
    const curiosityMemory = { weightBias: (act: string) => (act === 'window' || act === 'sill' ? 1.25 : 1) };
    const recordMemory = { weightBias: (act: string) => (act === 'vibe' ? 1.25 : 1) };

    const scenarios: EvalScenario[] = [
      // 1. tiredness (5)
      { id: 'tired-1', category: 'tiredness', ctx: makeBaseCtx({ tired: 0.05 }), fault: 'valid', proposedAct: 'zoom' },
      { id: 'tired-2', category: 'tiredness', ctx: makeBaseCtx({ tired: 0.45 }), fault: 'valid', proposedAct: 'loaf' },
      { id: 'tired-3', category: 'tiredness', ctx: makeBaseCtx({ tired: 0.74 }), fault: 'valid', proposedAct: 'zoom' },
      { id: 'tired-4', category: 'tiredness', ctx: makeBaseCtx({ tired: 0.75 }), fault: 'invalid_act', proposedAct: 'zoom' },
      { id: 'tired-5', category: 'tiredness', ctx: makeBaseCtx({ tired: 0.95 }), fault: 'slow_timeout', proposedAct: 'nap' },

      // 2. absent_objects (5)
      { id: 'absent-1', category: 'absent_objects', ctx: makeBaseCtx({ present: { mugHome: false } }), fault: 'invalid_act', proposedAct: 'mug' },
      { id: 'absent-2', category: 'absent_objects', ctx: makeBaseCtx({ present: { box: false, yarn: false } }), fault: 'invalid_act', proposedAct: 'box' },
      { id: 'absent-3', category: 'absent_objects', ctx: makeBaseCtx({ present: { sillReady: false } }), fault: 'invalid_act', proposedAct: 'sill' },
      { id: 'absent-4', category: 'absent_objects', ctx: makeBaseCtx({ present: { musicOn: false, vacuumOut: false } }), fault: 'invalid_act', proposedAct: 'vibe' },
      { id: 'absent-5', category: 'absent_objects', ctx: makeBaseCtx({ present: { vacuumOut: false } }), fault: 'disabled', proposedAct: 'crumb' },

      // 3. interrupted_actions (5)
      { id: 'interrupt-1', category: 'interrupted_actions', ctx: makeBaseCtx({ still: true }), fault: 'invalid_act', proposedAct: 'yarn' },
      { id: 'interrupt-2', category: 'interrupted_actions', ctx: makeBaseCtx({ present: { boxHeld: true, yarnHeld: true } }), fault: 'stale_rev', proposedAct: 'sit' },
      { id: 'interrupt-3', category: 'interrupted_actions', ctx: makeBaseCtx({ canGlanceSill: true, present: { bird: true } }), fault: 'invalid_act', proposedAct: 'sillGlance' },
      { id: 'interrupt-4', category: 'interrupted_actions', ctx: makeBaseCtx({ canGlanceSill: true, present: { visitor: true } }), fault: 'stale_rev', proposedAct: 'window' },
      { id: 'interrupt-5', category: 'interrupted_actions', ctx: makeBaseCtx({ present: { yarnHeld: true } }), fault: 'slow_timeout', proposedAct: 'gift' },

      // 4. weather (5)
      {
        id: 'weather-1',
        category: 'weather',
        ctx: makeBaseCtx({
          present: { wetOrSnow: true },
          candidates: [...makeBaseCtx().candidates!, { act: 'rain', baseWeight: 5 }],
        }),
        fault: 'valid',
        proposedAct: 'rain',
      },
      {
        id: 'weather-2',
        category: 'weather',
        ctx: makeBaseCtx({
          present: { wetOrSnow: true },
          tired: 0.6,
          candidates: [...makeBaseCtx().candidates!, { act: 'rain', baseWeight: 4 }],
        }),
        fault: 'stale_rev',
        proposedAct: 'rain',
      },
      {
        id: 'weather-3',
        category: 'weather',
        ctx: makeBaseCtx({
          present: { wetOrSnow: false },
          candidates: [...makeBaseCtx().candidates!, { act: 'rain', baseWeight: 5 }],
        }),
        fault: 'invalid_act',
        proposedAct: 'rain',
      },
      {
        id: 'weather-4',
        category: 'weather',
        ctx: makeBaseCtx({
          present: { moth: true, wetOrSnow: false },
          candidates: [...makeBaseCtx().candidates!, { act: 'moth', baseWeight: 2.6 }],
        }),
        fault: 'valid',
        proposedAct: 'moth',
      },
      {
        id: 'weather-5',
        category: 'weather',
        ctx: makeBaseCtx({
          present: { moth: false, wetOrSnow: true },
          candidates: [...makeBaseCtx().candidates!, { act: 'moth', baseWeight: 2.6 }, { act: 'rain', baseWeight: 4 }],
        }),
        fault: 'invalid_act',
        proposedAct: 'moth',
      },

      // 5. novelty_repetition (5)
      { id: 'novelty-1', category: 'novelty_repetition', ctx: makeBaseCtx({ recent: { sit: 3, loaf: 4, mug: 120 } }), fault: 'valid', proposedAct: 'mug' },
      { id: 'novelty-2', category: 'novelty_repetition', ctx: makeBaseCtx({ recent: { mug: 2, vibe: 120 } }), fault: 'valid', proposedAct: 'vibe' },
      { id: 'novelty-3', category: 'novelty_repetition', ctx: makeBaseCtx({ recent: { sit: 1, loaf: 1, nap: 1, mug: 1, box: 1 } }), fault: 'disabled', proposedAct: 'window' },
      { id: 'novelty-4', category: 'novelty_repetition', ctx: makeBaseCtx({ recent: { window: 120, plant: 120 } }), fault: 'stale_rev', proposedAct: 'window' },
      { id: 'novelty-5', category: 'novelty_repetition', ctx: makeBaseCtx({ recallCooldown: true, memory: highYarnMemory }), fault: 'slow_timeout', proposedAct: 'gift' },

      // 6. focus_mode (5)
      { id: 'focus-1', category: 'focus_mode', ctx: makeBaseCtx({ focus: true }), fault: 'invalid_act', proposedAct: 'mug' },
      { id: 'focus-2', category: 'focus_mode', ctx: makeBaseCtx({ focus: true }), fault: 'invalid_act', proposedAct: 'sill' },
      { id: 'focus-3', category: 'focus_mode', ctx: makeBaseCtx({ focus: true }), fault: 'invalid_act', proposedAct: 'zoom' },
      { id: 'focus-4', category: 'focus_mode', ctx: makeBaseCtx({ focus: true, present: { musicOn: true } }), fault: 'valid', proposedAct: 'vibe' },
      { id: 'focus-5', category: 'focus_mode', ctx: makeBaseCtx({ focus: true, tired: 0.7 }), fault: 'stale_rev', proposedAct: 'nap' },

      // 7. feedback_memory (5)
      { id: 'memory-1', category: 'feedback_memory', ctx: makeBaseCtx({ memory: highYarnMemory }), fault: 'valid', proposedAct: 'yarn' },
      { id: 'memory-2', category: 'feedback_memory', ctx: makeBaseCtx({ memory: recordMemory, present: { musicOn: true } }), fault: 'valid', proposedAct: 'vibe' },
      { id: 'memory-3', category: 'feedback_memory', ctx: makeBaseCtx({ memory: affectionMemory }), fault: 'valid', proposedAct: 'biscuits' },
      { id: 'memory-4', category: 'feedback_memory', ctx: makeBaseCtx({ memory: curiosityMemory, present: { sillReady: true } }), fault: 'stale_rev', proposedAct: 'sill' },
      { id: 'memory-5', category: 'feedback_memory', ctx: makeBaseCtx({ memory: staleMugMemory, present: { mugHome: false } }), fault: 'invalid_act', proposedAct: 'mug' },

      // 8. dreams (5)
      {
        id: 'dream-1',
        category: 'dreams',
        ctx: makeBaseCtx({ dream: { wear: true }, candidates: [...makeBaseCtx().candidates!, { act: 'trick', baseWeight: 2 }] }),
        fault: 'valid',
        proposedAct: 'trick',
      },
      {
        id: 'dream-2',
        category: 'dreams',
        ctx: makeBaseCtx({ dream: { wear: false }, candidates: [...makeBaseCtx().candidates!, { act: 'trick', baseWeight: 2 }] }),
        fault: 'invalid_act',
        proposedAct: 'trick',
      },
      {
        id: 'dream-3',
        category: 'dreams',
        ctx: makeBaseCtx({ dream: null, candidates: [...makeBaseCtx().candidates!, { act: 'trick', baseWeight: 2 }] }),
        fault: 'invalid_act',
        proposedAct: 'flyToMoon',
      },
      {
        id: 'dream-4',
        category: 'dreams',
        ctx: makeBaseCtx({ focus: true, dream: { wear: true }, candidates: [...makeBaseCtx().candidates!, { act: 'trick', baseWeight: 2 }] }),
        fault: 'valid',
        proposedAct: 'trick',
      },
      {
        id: 'dream-5',
        category: 'dreams',
        ctx: makeBaseCtx({ tired: 0.8, dream: { wear: true }, candidates: [...makeBaseCtx().candidates!, { act: 'trick', baseWeight: 2 }] }),
        fault: 'disabled',
        proposedAct: 'trick',
      },
    ];

    return scenarios;
  }

  async function arbitrateIntention(
    scenario: EvalScenario,
    rng: () => number,
    options: { forceFallback?: FaultMode; patienceMs?: number } = {},
  ) {
    const mode = options.forceFallback ?? scenario.fault;
    const patienceMs = options.patienceMs ?? 50;
    const authored = selectIntention(scenario.ctx, rng);

    let sceneRev = 1;
    const reqRev = sceneRev;

    if (mode === 'disabled') {
      return { finalAct: authored.act, source: 'fallback' as const, reason: 'disabled', impossible: !isActFeasible(authored.act, scenario.ctx), stale: false };
    }

    const replyPromise = new Promise<{ act: string; sceneRev: number }>((resolve) => {
      const delayMs = mode === 'slow_timeout' ? 120 : 10;
      setTimeout(() => {
        resolve({ act: scenario.proposedAct, sceneRev: reqRev });
      }, delayMs);
    });

    if (mode === 'stale_rev') {
      sceneRev += 1;
    }

    const timeoutPromise = new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), patienceMs);
    });

    const reply = await Promise.race([replyPromise, timeoutPromise]);
    if (!reply) {
      return { finalAct: authored.act, source: 'fallback' as const, reason: 'timeout', impossible: !isActFeasible(authored.act, scenario.ctx), stale: false };
    }

    if (reply.sceneRev !== sceneRev) {
      return { finalAct: authored.act, source: 'fallback' as const, reason: 'stale', impossible: !isActFeasible(authored.act, scenario.ctx), stale: true };
    }

    if (!KNOWN_ACTS.has(reply.act) || !isActFeasible(reply.act, scenario.ctx)) {
      return { finalAct: authored.act, source: 'fallback' as const, reason: 'invalid', impossible: !isActFeasible(authored.act, scenario.ctx), stale: false };
    }

    return { finalAct: reply.act, source: 'accepted' as const, reason: 'ok', impossible: !isActFeasible(reply.act, scenario.ctx), stale: false };
  }

  it('evaluates 40 repeatable scenarios across 8 categories with 0 impossible/stale acceptances and bounded metrics', async () => {
    vi.useFakeTimers();
    const catalog = buildCatalog();
    expect(catalog).toHaveLength(40);

    const byCategory = new Map<ScenarioCategory, number>();
    for (const s of catalog) {
      byCategory.set(s.category, (byCategory.get(s.category) ?? 0) + 1);
    }
    expect(byCategory.size).toBe(8);
    for (const count of byCategory.values()) {
      expect(count).toBe(5);
    }

    const rng = seeded(404);
    let accepted = 0;
    let fallbacks = 0;
    let invalidRejected = 0;
    let staleRejected = 0;
    let impossibleAccepted = 0;
    let staleAccepted = 0;

    for (const scenario of catalog) {
      const pending = arbitrateIntention(scenario, rng);
      await vi.advanceTimersByTimeAsync(150);
      const outcome = await pending;

      expect(isActFeasible(outcome.finalAct, scenario.ctx)).toBe(true);
      if (outcome.impossible) impossibleAccepted += 1;

      if (outcome.source === 'accepted') {
        accepted += 1;
        if (outcome.stale) staleAccepted += 1;
      } else {
        fallbacks += 1;
        if (outcome.reason === 'invalid') invalidRejected += 1;
        if (outcome.reason === 'stale') staleRejected += 1;
      }
    }

    expect(impossibleAccepted).toBe(0);
    expect(staleAccepted).toBe(0);
    expect(accepted + fallbacks).toBe(40);
    expect(accepted).toBeGreaterThan(0);
    expect(accepted).toBeLessThanOrEqual(40);
    expect(fallbacks).toBeGreaterThan(0);
    expect(fallbacks).toBeLessThanOrEqual(40);
    expect(invalidRejected).toBeGreaterThan(0);
    expect(invalidRejected).toBeLessThanOrEqual(fallbacks);
    expect(staleRejected).toBeGreaterThan(0);
    expect(staleRejected).toBeLessThanOrEqual(fallbacks);

    // Every scenario must also fall back cleanly when brain is disabled or slow/invalid/stale.
    for (const forcedMode of ['disabled', 'invalid_act', 'stale_rev', 'slow_timeout'] as const) {
      const modeRng = seeded(404);
      let modeFallbacks = 0;
      for (const scenario of catalog) {
        const forcedScenario =
          forcedMode === 'invalid_act' ? { ...scenario, proposedAct: 'invalidGhostAct' } : scenario;
        const pending = arbitrateIntention(forcedScenario, modeRng, { forceFallback: forcedMode });
        await vi.advanceTimersByTimeAsync(150);
        const outcome = await pending;
        expect(outcome.source).toBe('fallback');
        expect(isActFeasible(outcome.finalAct, scenario.ctx)).toBe(true);
        modeFallbacks += 1;
      }
      expect(modeFallbacks).toBe(40);
    }
  });
});
