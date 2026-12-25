/**
 * Tracks Theo's current focus target and staged reaction weights (ear -> eyes -> head -> shoulders).
 */
import { clamp } from './util.js';

export const ATT_PRIORITY = { IDLE: 0, CURIOSITY: 1, ACTIVITY: 2, DIRECT: 3 };

/**
 * Staged reaction weights from target acquisition (`elapsedSec` >= 0):
 * ear twitches first (~110ms), then eyes (~155ms), head (~370ms), shoulders (~470ms).
 */
export function stageWeights(elapsedSec) {
  return {
    ear: clamp(elapsedSec / 0.11, 0, 1),
    eyes: clamp((elapsedSec - 0.045) / 0.11, 0, 1),
    head: clamp((elapsedSec - 0.11) / 0.26, 0, 1),
    shoulders: clamp((elapsedSec - 0.19) / 0.28, 0, 1),
  };
}

/**
 * Creates a single-target attention arbitrer with hold hysteresis and priority preemption.
 */
export function makeAttention({ holdSec = 0.65 } = {}) {
  let current = null;

  return {
    get current() {
      return current;
    },

    set({ id, kind, pos, priority = 1, ttl = 4, reason = '' }, now) {
      if (!pos) return false;

      if (current && current.id === id) {
        current.pos = pos;
        current.expiresAt = now + ttl;
        current.reason = reason;
        if (priority > current.priority) current.priority = priority;
        return true;
      }

      if (current && priority < ATT_PRIORITY.DIRECT) {
        if (now < current.holdUntil && priority <= current.priority) return false;
        if (priority < current.priority && now < current.expiresAt) return false;
      }

      current = {
        id,
        kind,
        pos,
        priority,
        expiresAt: now + ttl,
        reason,
        setAt: now,
        holdUntil: now + holdSec,
      };
      return true;
    },

    release(idOrKind) {
      if (current && (current.id === idOrKind || current.kind === idOrKind)) {
        current = null;
      }
    },

    clear() {
      current = null;
    },

    update(now) {
      if (current && now >= current.expiresAt) {
        current = null;
      }
      return current;
    },

    weights(now) {
      return stageWeights(current ? Math.max(0, now - current.setAt) : 0);
    },
  };
}
