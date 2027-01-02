/** The star chart: tap a stop to read it, tap again to go. */
import { cells, COLS, ROWS } from '../sim/build';
import { PART } from '../sim/parts';
import { reachable } from '../sim/run';
import type { Reward, Run } from '../sim/run-types';
import type { Build, StopKind } from '../sim/types';
import { button, h, s, type Child } from './dom';
import { rewardBadge } from './icons';
import { ACT_CARDS, BOSSES, REWARD_WORDS } from './words';

const KINDS: Record<StopKind, [name: string, asks: string, pays: string, mark: string]> = {
  rescue: ['Rescue', 'Fly to the camps, pick people up, reach the Gate. The Hush will not leave you alone.', 'Pays 1 of 3 parts and 25 scrap.', 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM8 12h8M12 8v8'],
  salvage: ['Salvage', 'One camp. Five frozen crates crack open when you fly close.', 'Pays 1 of 3 parts, plus the crates.', 'M4 4h16v16H4zM4 4l16 16M20 4L4 20'],
  hunt: ['Hunt', 'The Gate stays shut until the marked Hush are dead.', 'Pays 1 of 3 parts, one at least uncommon, and 40 scrap.', 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'],
  beacon: ['Beacon', 'Fly through the rings of three dead lanterns to light them. Then the Gate opens. The Dark comes early.', 'Pays 1 of 3 parts, one at least rare, and 30 scrap.', 'M7 8h10v12H7zM9 8a3 3 0 0 1 6 0M12 12v4'],
  signal: ['Signal', 'A voice on the radio, and a choice. No flying.', 'Pays what you choose.', 'M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M12 11v2'],
  forge: ['Forge', 'Buy from five parts, mend for free, swap your co-pilot. No flying.', 'Costs what you spend.', 'M3 8h14a5 5 0 0 1-5 5v3h3v4H6v-4h3v-3C5 13 3 11 3 8zM17 8h4'],
  boss: ['Boss', 'A big hunt: five marked Hush and everything they can send.', 'Pays 1 of 3 parts, one at least epic, a light back and 80 scrap.', 'M3 20V7l5 5 4-8 4 8 5-5v13z'],
};
/** The pay line, naming the door's class after the part count. */
const pays = (kind: StopKind, reward?: Reward) => (reward ? KINDS[kind][2].replace(/1 of 3 parts(,| and)/, (_, then: string) => `1 of 3 parts, ${REWARD_WORDS[reward][1]},${then === ',' ? '' : ' and'}`) : KINDS[kind][2]);
const mark = (d: string) => s('svg', { viewBox: '0 0 24 24', class: 'll-mark', 'aria-hidden': 'true' }, s('path', { d }));

/** The ship, small. */
export function miniShip(b: Build) {
  return s('svg', { class: 'll-mini', viewBox: `0 0 ${COLS} ${ROWS}`, role: 'img', 'aria-label': 'Your ship' },
    b.parts.flatMap((p) => cells(p).map(([x, y]) => s('rect', { x: x + 0.05, y: ROWS - 1 - y + 0.05, width: 0.9, height: 0.9, class: p.broken ? 'll-broken' : `ll-c-${PART[p.part].class}` }))));
}

export function createMap(o: { run(): Run; path(): string[]; go(lane: number): void; redraw(): void; focus(key: string): void; menu(): void }) {
  let chosen: string | null = null;
  return {
    reset() { chosen = null; },
    screen(): HTMLElement {
      const run = o.run(), open = reachable(run), layers = run.map.length;
      const flown = new Set(o.path());
      // One open stop is ready chosen, so Go works at once.
      if (open.length && !open.some((r) => chosen === `stop-${r.layer}-${r.lane}`)) {
        // On a new run that is the rescue with guns behind it, the best first stop; later the middle one.
        const first = (lane: number) => { const q = run.map[0].find((t) => t.lane === lane); return run.layer < 0 && q?.kind === 'rescue' && q.reward === 'guns' ? -1 : Math.abs(lane - 1); };
        const middle = [...open].sort((a, b) => first(a.lane) - first(b.lane))[0];
        chosen = `stop-${middle.layer}-${middle.lane}`;
      }
      const id = (layer: number, lane: number) => `stop-${layer}-${lane}`;
      const x = (layer: number, lane: number) => (run.map[layer]?.length === 1 ? 1.5 : lane + 0.5), y = (layer: number) => layers - layer - 0.5;
      const lines: Child[] = [], nodes: Child[] = [];
      run.map.forEach((row, layer) => row.forEach((stop) => {
        const [name] = KINDS[stop.kind], isOpen = open.some((r) => r.layer === layer && r.lane === stop.lane);
        const here = run.layer === layer && run.lane === stop.lane, key = id(layer, stop.lane);
        const done = flown.has(`${layer}:${stop.lane}`), passed = !done && layer <= run.layer;
        for (const lane of stop.next) if (layer + 1 < layers) {
          const walked = done && flown.has(`${layer + 1}:${lane}`), next = here && open.some((r) => r.lane === lane);
          lines[walked ? 'push' : 'unshift'](s('path', { d: `M${x(layer, stop.lane)} ${y(layer)}L${x(layer + 1, lane)} ${y(layer + 1)}`, class: walked ? 'll-flown' : next ? 'll-live' : '' }));
        }
        const title = stop.kind === 'boss' ? BOSSES[run.act] : name;
        const b = button(key, `ll-stop ll-k-${stop.kind}${isOpen ? ' ll-open' : ''}${here ? ' ll-here' : ''}${done ? ' ll-done' : ''}${passed ? ' ll-passed' : ''}${chosen === key ? ' ll-sel' : ''}`, () => {
          if (chosen === key && isOpen) { chosen = null; o.go(stop.lane); return; }
          chosen = key;
          o.redraw();
        }, h('span', { class: 'll-what' }, mark(done ? 'M4 13l5 5L20 6' : KINDS[stop.kind][3]), h('span', {}, title), here ? h('small', {}, 'You') : null),
          stop.reward && !done ? rewardBadge(stop.reward) : null);
        b.style.gridArea = `${layers - layer} / ${row.length === 1 ? '1 / auto / -1' : `${stop.lane + 1}`}`;
        b.setAttribute('aria-label', `Layer ${layer + 1}, ${title}${stop.reward ? `, gives ${REWARD_WORDS[stop.reward][0]}` : ''}${isOpen ? ', open' : ''}${done ? ', done' : ''}${here ? ', you are here' : ''}`);
        b.setAttribute('aria-pressed', String(chosen === key));
        nodes.push(b);
      }));
      const pickLayer = chosen ? Number(chosen.split('-')[1]) : -1, pickLane = chosen ? Number(chosen.split('-')[2]) : -1;
      const stop = run.map[pickLayer]?.find((q) => q.lane === pickLane);
      const canGo = !!stop && open.some((r) => r.layer === pickLayer && r.lane === pickLane);
      const go = button('go', 'll-btn ll-main', () => { if (!canGo) return; chosen = null; o.go(stop.lane); }, 'Go');
      go.disabled = !canGo;
      return h('section', { class: 'll-menu ll-map', 'aria-label': 'Star chart' },
        h('header', {}, h('h2', {}, `Act ${run.act + 1}`), h('p', {}, h('span', {}, `Lights ${run.lights}`), h('span', {}, `Scrap ${run.scrap}`)), button('map-menu', 'll-btn', o.menu, 'Menu')),
        h('div', { class: 'll-chart', style: `--layers:${layers}` }, s('svg', { viewBox: `0 0 3 ${layers}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, lines), nodes),
        h('aside', {}, miniShip(run.build),
          h('div', { 'aria-live': 'polite' }, stop
            ? [h('h3', {}, stop.kind === 'boss' ? BOSSES[run.act] : KINDS[stop.kind][0]), h('p', {}, KINDS[stop.kind][1]), h('p', { class: 'll-pays' }, pays(stop.kind, stop.reward)), canGo ? null : h('p', { class: 'll-why' }, flown.has(`${pickLayer}:${pickLane}`) ? 'Done.' : 'Not from here.')]
            : h('p', {}, 'Tap a stop to read it.'),
            run.layer < 0 ? h('p', { class: 'll-act' }, ACT_CARDS[run.act]) : null),
          go));
    },
  };
}
