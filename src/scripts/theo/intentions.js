import { clamp } from './util.js';

const FOCUS_BOOST_ACTS = new Set(['loaf', 'nap', 'vibe', 'window', 'biscuits']);

/**
 * Determine whether a candidate act is currently feasible given room/cat context.
 * @param {string} act
 * @param {object} [ctx]
 * @returns {boolean}
 */
export function isActFeasible(act, ctx = {}) {
  const {
    present = {},
    focus = false,
    tired = 0,
    still = false,
    dream = null,
    canGlanceSill = false,
  } = ctx;

  switch (act) {
    case 'mug':
      return !!present.mugHome && !focus;
    case 'box':
      return !!present.box && !present.boxHeld;
    case 'yarn':
      return !!present.yarn && !present.yarnHeld && !still;
    case 'gift':
      return !!present.yarn && !present.yarnHeld;
    case 'sill':
      return !focus && !!present.sillReady;
    case 'vibe':
      return !!present.musicOn;
    case 'zoom':
      return !still && !focus && tired < 0.75;
    case 'crumb':
      return !!present.vacuumOut;
    case 'press':
      return !present.vacuumOut && !present.vacuumRests && !still;
    case 'moth':
      return !!present.moth;
    case 'rain':
      return !!present.wetOrSnow;
    case 'trick':
      return !!dream?.wear;
    case 'sillGlance':
      return !present.bird && !present.visitor && !!canGlanceSill;
    default:
      return true;
  }
}

/**
 * Filter and score feasible intention candidates, sorted descending by weight.
 * @param {object} [ctx]
 * @returns {Array<{ act: string, weight: number, repPenalty: number, memBias: number }>}
 */
export function feasibleIntentions(ctx = {}) {
  const {
    candidates = [],
    focus = false,
    recent = {},
    memory = null,
    recallCooldown = false,
  } = ctx;

  const scored = [];
  for (const c of candidates) {
    if (!c || !(c.baseWeight > 0) || !isActFeasible(c.act, ctx)) continue;

    const ago = recent[c.act] ?? 120;
    const repPenalty = clamp(ago / 95, 0.02, 1);
    const focusBoost = focus && FOCUS_BOOST_ACTS.has(c.act) ? 2.2 : 1;
    const rawBias = memory?.weightBias ? memory.weightBias(c.act) : 1;
    const memBias = recallCooldown && c.act === 'gift' ? 1 : clamp(rawBias, 0.85, 1.25);
    const weight = c.baseWeight * (c.pull ?? 1) * repPenalty * focusBoost * memBias;

    scored.push({ act: c.act, weight, repPenalty, memBias });
  }

  scored.sort((a, b) => b.weight - a.weight);
  return scored;
}

/**
 * Select an intention via weighted random draw over feasible candidates.
 * @param {object} [ctx]
 * @param {() => number} [rand]
 * @returns {{ act: string, odds: Array<[string, number]> }}
 */
export function selectIntention(ctx = {}, rand = Math.random) {
  const list = feasibleIntentions(ctx);
  if (!list.length) return { act: 'sit', odds: [] };

  const total = list.reduce((s, x) => s + x.weight, 0);
  if (total <= 0) return { act: list[0].act, odds: [] };

  let r = rand() * total;
  let picked = list[list.length - 1].act;
  for (const item of list) {
    r -= item.weight;
    if (r <= 0) {
      picked = item.act;
      break;
    }
  }

  return {
    act: picked,
    odds: list.slice(0, 5).map((x) => [x.act, x.weight / total]),
  };
}
