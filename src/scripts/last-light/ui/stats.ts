/** What a build changes, in the player's words, and the best place for a new part. */
import { accel, cells, COLS, computeStats, problem, ROWS } from '../sim/build';
import { firepower } from '../sim/behaviors/weapons';
import { PART } from '../sim/parts';
import type { Build, Placed, ShipStats } from '../sim/types';
import { h } from './dom';

/** The worst gravity in each act (section 4). */
const HEAVIEST = [80, 110, 130] as const;

export interface Line { key: string; name: string; value: string; score: number }
export function lines(b: Build, act: number): Line[] {
  const st = computeStats(b), g = HEAVIEST[act] ?? 80, ratio = st.thrust / st.mass / g;
  const deg = (r: number) => Math.round((r * 180) / Math.PI);
  const lean = Math.abs(st.drift) < 0.02 ? 'none' : `${st.drift > 0 ? '→ right' : '← left'} ${deg(Math.abs(st.drift))}°/s`;
  const guns = firepower(st);
  return [
    { key: 'guns', name: 'Guns', value: String(Math.round(guns)), score: guns },
    { key: 'push', name: 'Push', value: ratio >= 2 ? 'strong' : ratio >= 1.35 ? 'fine' : 'struggling', score: ratio },
    { key: 'tank', name: 'Tank', value: `${Math.round(st.maxFuel)}, ${Math.round(st.maxFuel / st.burn)} s`, score: st.maxFuel / st.burn + st.regen },
    { key: 'turn', name: 'Turn', value: st.turn.toFixed(1), score: st.turn },
    { key: 'lean', name: 'Lean', value: lean, score: -Math.abs(st.drift) },
    { key: 'land', name: 'Landing', value: `${Math.round(st.speedTol)}, ${deg(st.angleTol)}°`, score: st.speedTol + deg(st.angleTol) },
    { key: 'seats', name: 'Seats', value: String(st.seats), score: st.seats },
    { key: 'armor', name: 'Armor', value: String(st.armor), score: st.armor },
  ];
}
/** The stat list. With `after`, each changed line shows the new value with an arrow. */
export function statList(before: Build, after: Build | null, act: number) {
  const a = lines(before, act), b = after ? lines(after, act) : null;
  return h('dl', { class: 'll-stats' }, a.map((line, i) => {
    const next = b?.[i], changed = next && (next.value !== line.value || Math.abs(next.score - line.score) > 0.005);
    const up = changed && next.score > line.score + 0.005, down = changed && next.score < line.score - 0.005;
    return h('div', { class: `ll-stat${up ? ' ll-up' : ''}${down ? ' ll-down' : ''}${b && !changed ? ' ll-same' : ''}` },
      h('dt', {}, line.name),
      h('dd', {}, changed && next.value !== line.value ? [h('s', {}, line.value), ' '] : null, changed ? next.value : line.value, up ? ' ▲' : down ? ' ▼' : ''));
  }));
}

/** The build with `p` put at col,row, trying nearby anchors so a big part covers the cell asked for. */
export function placedAt(parts: Placed[], p: Placed, col: number, row: number): Placed | null {
  const d = PART[p.part], taken = new Set(parts.flatMap(cells).map(([x, y]) => `${x},${y}`));
  for (let dx = 0; dx < d.w; dx++) for (let dy = 0; dy < d.h; dy++) {
    const q = { ...p, col: col - dx, row: row - dy };
    if (cells(q).every(([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !taken.has(`${x},${y}`))) return q;
  }
  return null;
}
function worth(b: Build, act: number): number {
  const st: ShipStats = computeStats(b);
  return Math.min(3, st.thrust / st.mass / (HEAVIEST[act] ?? 80)) * 12 + st.maxFuel / 15 + st.regen * 3 + st.seats * 3 + st.speedTol / 6
    + st.angleTol * 12 + st.armor * 4 + st.turn * 2 - Math.abs(st.drift) * 8 + st.hot.filter(Boolean).length * 2 + firepower(st) / 2.5;
}
/** The best legal ship with this part added, or null if there's no room for it. */
export function bestWith(b: Build, id: string, act: number): Build | null {
  let best: Build | null = null, score = -Infinity;
  for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) {
    const q = placedAt(b.parts, { part: id, col, row }, col, row);
    if (!q || q.col !== col || q.row !== row) continue;
    const next = { parts: [...b.parts, q] };
    if (problem(next)) continue;
    const w = worth(next, act);
    if (w > score) { score = w; best = next; }
  }
  return best;
}

/** What an offer sets off, in a few words: heat it gets or gives. */
export function sparks(b: Build, id: string, act: number): string {
  const next = bestWith(b, id, act);
  if (!next) return '';
  const hot = computeStats(next).hot, before = computeStats(b).hot;
  if (PART[id].class === 'boiler') {
    const n = before.filter((was, i) => !was && hot[i]).length;
    return n ? `♨ Heats ${n} ${n === 1 ? 'part' : 'parts'}` : '';
  }
  return hot[hot.length - 1] ? '♨ Runs hot' : '';
}
