import type { Point } from './guides';

/** Keep the impact point under the hand. The airborne stream bends and the
 * metal pitcher banks slightly as the wrist changes direction. */
export function streamMotion() {
  let last: Point | undefined;
  let time = 0;
  let vx = 0;
  let vy = 0;
  return (point: Point, now: number, lift: number, still = false) => {
    const gap = (now - time) / 1000;
    if (!last || gap <= 0 || gap > .12 || still || Math.hypot(point[0]-last[0],point[1]-last[1]) > .24) {
      vx = vy = 0;
    } else {
      const response = 1 - Math.exp(-gap / .065);
      vx += ((point[0]-last[0])/gap - vx) * response;
      vy += ((point[1]-last[1])/gap - vy) * response;
    }
    time = now;
    last = point;
    const flight = .018 + .038 * lift;
    return { x: Math.tanh(vx) * flight, y: Math.tanh(vy) * flight, roll: Math.tanh(vx - vy * .25) * .13 };
  };
}

export function liftSetting(value: number) {
  return Math.min(100, Math.max(0, 5*Math.round(value/5)));
}
