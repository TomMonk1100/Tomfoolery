/** The clock on the wall: one wedge of daylight for every hour turned back. */
import { HOURS } from '../data/hours';
import { s } from './dom';

export function clockFace(hour: number, at = hour) {
  const spot = (i: number, r: number) => { const a = (-i / 12) * Math.PI * 2; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r]; };
  const left = Math.max(0, HOURS.length - at), [hx, hy] = spot(at, 24), [mx, my] = spot(0, 35);
  return s('svg', { class: 'll-clock', viewBox: '0 0 100 100', role: 'img', 'aria-label': hour >= HOURS.length ? 'The clock. It is morning.' : `The clock. ${left} ${left === 1 ? 'hour' : 'hours'} of night left.` },
    s('circle', { cx: 50, cy: 50, r: 46, class: 'll-clock-rim' }),
    Array.from({ length: 12 }, (_, i) => { const [x1, y1] = spot(i, 44), [x2, y2] = spot(i + 1, 44); return i < hour ? s('path', { class: 'll-day', d: `M50 50L${x1} ${y1}A44 44 0 0 0 ${x2} ${y2}Z` }) : null; }),
    Array.from({ length: 12 }, (_, i) => { const [x1, y1] = spot(i, 39), [x2, y2] = spot(i, 44); return s('path', { class: 'll-tick', d: `M${x1} ${y1}L${x2} ${y2}` }); }),
    s('path', { class: 'll-hand', d: `M50 50L${hx} ${hy}` }), s('path', { class: 'll-hand ll-thin', d: `M50 50L${mx} ${my}` }), s('circle', { cx: 50, cy: 50, r: 3, class: 'll-pin' }));
}
