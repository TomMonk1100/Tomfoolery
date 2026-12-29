/** A recording of the solver inputs. A history entry needs just one pointer
 * into the recording, so undo and alternate endings share their common past.
 * Replay runs on a second cup. Stopping it cannot disturb the original. */
import type { Cup } from './milk';
import type { Point } from './guides';

export interface Trace {
  prev: Trace | null;
  count: number;
  time: number;
  at: Point | null;
  run: (cup: Cup) => void;
}

export function record(raw: Cup) {
  let tip: Trace | null = null;
  const append = (time: number, at: Point | null, run: Trace['run']) => {
    // Cap long sessions without limiting how long a person can draw.
    if ((tip?.count ?? 0) >= 24000) return;
    tip = { prev: tip, count: (tip?.count ?? 0) + 1, time: (tip?.time ?? 0) + time, at, run };
  };
  const cup: Cup = {
    ...raw,
    reset() { tip = null; raw.reset(); },
    setPitcher(...v) {
      raw.setPitcher(...v);
      append(0, null, c => c.setPitcher(...v));
    },
    press(...v) {
      raw.press(...v);
      append(0, v, c => c.press(...v));
    },
    pourTo(...v) {
      raw.pourTo(...v);
      append(v[2], [v[0], v[1]], c => c.pourTo(...v));
    },
    cutTo(...v) {
      raw.cutTo(...v);
      append(v[4], [v[2], v[3]], c => c.cutTo(...v));
    },
    etchTo(...v) {
      raw.etchTo(...v);
      append(0, [v[2], v[3]], c => c.etchTo(...v));
    },
    nudgeTo(...v) {
      raw.nudgeTo(...v);
      append(0, [v[2], v[3]], c => c.nudgeTo(...v));
    },
    inkTo(...v) {
      raw.inkTo(...v);
      append(0, [v[2], v[3]], c => c.inkTo(...v));
    },
    swirl(direction = 1) {
      raw.swirl(direction);
      append(0, null, c => c.swirl(direction));
    },
    settle(dt) {
      const moving = raw.settle(dt);
      if (tip) append(dt, null, c => c.settle(dt));
      return moving;
    },
  };
  return { cup, head: () => tip, branch: (node: Trace | null) => { tip = node; } };
}

export function playback(head: Trace, target: Cup) {
  const future: Trace[] = [];
  for (let node: Trace | null = head; node; node = node.prev) future.push(node);
  const steps = future.slice().reverse();
  let t = 0;
  let current: Trace | null = null;
  return {
    target,
    current: (): Trace | null => current,
    // Only rewind once per backwards jump. Bound work per frame for long pours.
    seek(fraction: number) {
      const next = Math.round(Math.min(1, Math.max(0, fraction)) * steps.length);
      if (next < (current?.count ?? 0)) {
        target.reset();
        target.setPitcher(0.6, 0);
        current = null;
        future.length = 0;
        for (let i = steps.length - 1; i >= 0; i--) future.push(steps[i]);
      }
      const deadline = performance.now() + 10;
      while ((current?.count ?? 0) < next) {
        current = future.pop()!;
        current.run(target);
        if (performance.now() >= deadline) break;
      }
      t = current?.time ?? 0;
      return (current?.count ?? 0) === next;
    },
    advance(dt: number) {
      t += dt;
      let count = 0;
      while (future.length && future[future.length - 1].time <= t + 1e-7 && count++ < 128) {
        current = future.pop()!;
        current.run(target);
      }
      return future.length > 0;
    },
  };
}
