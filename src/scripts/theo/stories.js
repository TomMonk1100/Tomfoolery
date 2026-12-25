export const STORY_INTERVAL_RANGE = [600, 1500];
export const STORY_COOLDOWN_SEC = 900;

export const STORY_DEFS = {
  missingYarn: {
    id: 'missingYarn',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) =>
      !ctx.focus && !ctx.asleep && !ctx.yarnHeld && !!ctx.yarnHidden && (ctx.tired ?? 0) < 0.72,
    steps: [
      { id: 'search_chair', deadlineSec: 12, precondition: () => true, reachable: (ctx) => !ctx.inBox },
      { id: 'pause_think', deadlineSec: 6, precondition: () => true, reachable: () => true },
      { id: 'check_box', deadlineSec: 12, precondition: (ctx) => !ctx.yarnHeld, reachable: (ctx) => !ctx.inBox },
      {
        id: 'resolve_yarn',
        deadlineSec: 10,
        precondition: (ctx) => !ctx.asleep,
        reachable: (ctx) => !!ctx.yarnReachable || !!ctx.yarnHeld,
      },
    ],
  },
  absurdNap: {
    id: 'absurdNap',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) =>
      !ctx.asleep && !ctx.inBox && (ctx.tired ?? 0) > 0.35 && (ctx.tired ?? 0) < 0.9,
    steps: [
      { id: 'pick_odd_spot', deadlineSec: 10, precondition: (ctx) => !ctx.inBox, reachable: (ctx) => !ctx.inBox },
      { id: 'settle_odd_nap', deadlineSec: 16, precondition: () => true, reachable: (ctx) => !ctx.inBox },
    ],
  },
  rugInspect: {
    id: 'rugInspect',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) => !ctx.asleep && !ctx.inBox && !ctx.focus && (ctx.tired ?? 0) < 0.75,
    steps: [
      { id: 'stalk_weave', deadlineSec: 10, precondition: (ctx) => !ctx.focus, reachable: (ctx) => !ctx.inBox },
      { id: 'sniff_paw_rug', deadlineSec: 8, precondition: (ctx) => !ctx.focus, reachable: (ctx) => !ctx.inBox },
    ],
  },
  offerGift: {
    id: 'offerGift',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) =>
      !ctx.asleep && !ctx.inBox && !ctx.focus && !!ctx.yarnReachable && !ctx.yarnHeld && (ctx.engaged ?? 0) > 0.2,
    steps: [
      {
        id: 'fetch_yarn',
        deadlineSec: 10,
        precondition: (ctx) => !!ctx.yarnReachable && !ctx.yarnHeld,
        reachable: (ctx) => !ctx.inBox,
      },
      { id: 'deliver_gift', deadlineSec: 12, precondition: (ctx) => !ctx.asleep, reachable: (ctx) => !ctx.inBox },
    ],
  },
  safeShelf: {
    id: 'safeShelf',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) => !ctx.asleep && !ctx.inBox && !!ctx.sillReady && (ctx.tired ?? 0) < 0.7,
    steps: [
      { id: 'climb_bench', deadlineSec: 10, precondition: (ctx) => !!ctx.sillReady, reachable: (ctx) => !ctx.inBox },
      { id: 'inspect_figures_safely', deadlineSec: 10, precondition: (ctx) => !!ctx.sillReady, reachable: () => true },
    ],
  },
  attentionSeek: {
    id: 'attentionSeek',
    cooldownSec: STORY_COOLDOWN_SEC,
    canStart: (ctx) =>
      !ctx.asleep && !ctx.inBox && !ctx.focus && (ctx.company ?? 0) > 0.52 && (ctx.idle ?? 0) > 20,
    steps: [
      { id: 'sit_nearby', deadlineSec: 8, precondition: (ctx) => !ctx.focus, reachable: (ctx) => !ctx.inBox },
      {
        id: 'gentle_nudge',
        deadlineSec: 10,
        precondition: (ctx) => !ctx.focus && !ctx.acknowledged,
        reachable: (ctx) => !ctx.inBox,
      },
      {
        id: 'test_mug_stare',
        deadlineSec: 10,
        precondition: (ctx) => !!ctx.mugHome && !ctx.acknowledged && !ctx.focus,
        reachable: (ctx) => !ctx.inBox,
      },
    ],
  },
};

/**
 * Create a manager for occasional bounded multi-step micro-stories.
 * @param {object} [opts]
 */
export function makeStoryManager({
  rand = Math.random,
  intervalRange = STORY_INTERVAL_RANGE,
  cooldownSec = STORY_COOLDOWN_SEC,
} = {}) {
  const rollNext = (nowSec) => nowSec + intervalRange[0] + rand() * (intervalRange[1] - intervalRange[0]);

  let active = null;
  let suspended = null;
  let nextOpportunityAt = rollNext(0);
  const lastDoneAt = {};
  const stats = { started: 0, completed: 0, interrupted: 0, abandoned: 0 };

  const finishActive = (outcome, nowSec) => {
    const id = active.id;
    active = null;
    lastDoneAt[id] = nowSec;
    stats[outcome] += 1;
    return id;
  };

  function startStory(id, nowSec = 0, ctx = {}) {
    if (active || !STORY_DEFS[id]) return null;
    active = {
      id,
      stepIndex: 0,
      stepStartedAt: nowSec,
      startedAt: nowSec,
      objectKey: ctx.yarnKey ?? 'yarn',
      status: 'active',
    };
    stats.started += 1;
    return { ...active };
  }

  function maybeStart(nowSec = 0, ctx = {}) {
    if (active || nowSec < nextOpportunityAt) return null;
    nextOpportunityAt = rollNext(nowSec);
    if (rand() < 0.25) return null;

    const eligible = Object.values(STORY_DEFS).filter(
      (def) =>
        def.canStart(ctx) &&
        nowSec - (lastDoneAt[def.id] ?? -Infinity) >= (def.cooldownSec ?? cooldownSec),
    );
    if (!eligible.length) return null;

    const picked = eligible[Math.min(eligible.length - 1, Math.floor(rand() * eligible.length))];
    return startStory(picked.id, nowSec, ctx);
  }

  function advance(nowSec = 0, ctx = {}, stepDone = false) {
    if (!active) return { state: 'idle' };

    const cur = active;
    const def = STORY_DEFS[cur.id];

    if (cur.id === 'attentionSeek' && ctx.acknowledged) {
      const id = finishActive('completed', nowSec);
      return { state: 'completed', reason: 'acknowledged', id };
    }
    if (cur.id === 'missingYarn' && ctx.yarnHeld) {
      const id = finishActive('completed', nowSec);
      return { state: 'completed', reason: 'visitor_found', id };
    }

    const step = def.steps[cur.stepIndex];
    if (!step) {
      const id = finishActive('completed', nowSec);
      return { state: 'completed', id };
    }

    if (nowSec - cur.stepStartedAt > step.deadlineSec) {
      const id = finishActive('abandoned', nowSec);
      return { state: 'abandoned', reason: 'deadline', id };
    }

    if ((step.precondition && !step.precondition(ctx)) || (step.reachable && !step.reachable(ctx))) {
      const id = finishActive('abandoned', nowSec);
      return { state: 'abandoned', reason: 'unreachable', id };
    }

    if (stepDone) {
      cur.stepIndex += 1;
      cur.stepStartedAt = nowSec;
      if (cur.stepIndex >= def.steps.length) {
        const id = finishActive('completed', nowSec);
        return { state: 'completed', id };
      }
      const next = def.steps[cur.stepIndex];
      return { state: 'active', id: cur.id, stepId: next.id, stepIndex: cur.stepIndex };
    }

    return { state: 'active', id: cur.id, stepId: step.id, stepIndex: cur.stepIndex };
  }

  function interrupt(_reason = 'user', nowSec = 0) {
    if (!active) return false;
    finishActive('interrupted', nowSec);
    return true;
  }

  function suspendForNap(nowSec = 0) {
    if (!active) return false;
    suspended = { ...active, suspendedAt: nowSec };
    active = null;
    return true;
  }

  function tryResumeAfterNap(nowSec = 0, ctx = {}) {
    if (!suspended || active) return null;
    const s = suspended;
    const def = STORY_DEFS[s.id];
    const valid =
      nowSec - s.suspendedAt < 360 &&
      s.objectKey === (ctx.yarnKey ?? 'yarn') &&
      def.canStart(ctx);

    suspended = null;
    if (!valid) return null;

    active = {
      id: s.id,
      stepIndex: s.stepIndex,
      stepStartedAt: nowSec,
      startedAt: s.startedAt,
      objectKey: s.objectKey,
      status: 'active',
    };
    return { ...active };
  }

  return {
    startStory,
    maybeStart,
    advance,
    interrupt,
    suspendForNap,
    tryResumeAfterNap,
    get active() {
      return active ? { ...active } : null;
    },
    get suspended() {
      return suspended ? { ...suspended } : null;
    },
    get stats() {
      return { ...stats };
    },
    get nextOpportunityAt() {
      return nextOpportunityAt;
    },
  };
}
