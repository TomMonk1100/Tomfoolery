/** The star chart: tap a stop to read it, tap again to go. */
import { HOURS } from '../data/hours';
import { FAMILIES, type Family } from '../sim/cards';
import { PAY, reachable } from '../sim/run';
import type { Run, Stop } from '../sim/run-types';
import type { StopKind } from '../sim/types';
import { heldRow } from './cards';
import { button, h, s, type Child } from './dom';
import { familyIcon, starIcon } from './icons';
import { ACT_CARDS, ACTS, BOSS_HOW, BOSSES } from './words';

const KINDS: Record<Exclude<StopKind, 'engine'>, [name: string, asks: string, mark: string]> = {
  rescue: ['Rescue', 'Two or three camps. Everyone you pick up hands you a card on the spot.', 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM8 12h8M12 8v8'],
  hunt: ['Hunt', 'The Gate stays shut until the marked Hush are down.', 'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'],
  beacon: ['Beacon', 'Fly through three rings to light three lanterns. The Dark comes early.', 'M7 8h10v12H7zM9 8a3 3 0 0 1 6 0M12 12v4'],
  starfall: ['Starfall', 'Stars are falling. Catch six. You keep the starlight.', 'M15 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM2 2l6 6M8 2l3 3M2 8l3 3'],
  vigil: ['Vigil', 'A star is dying. Stay in its ring until it catches. Everything will come.', 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7l1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5z'],
  signal: ['Signal', 'A voice on the radio, and a choice. No flying.', 'M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M12 11v2'],
  forge: ['Night Market', 'Spend scrap on cards, levels and lights. No flying.', 'M3 10l2-6h14l2 6M4 10v10h16V10M3 10a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0'],
  boss: ['Boss', '', 'M3 20V7l5 5 4-8 4 8 5-5v13z'],
};
const mark = (d: string) => s('svg', { viewBox: '0 0 24 24', class: 'll-mark', 'aria-hidden': 'true' }, s('path', { d }));
const badge = (id: Family) => h('span', { class: `ll-give ll-f-${id}` }, familyIcon(id, ''), FAMILIES[id].name);
const gives = (stop: Stop, act: number) => (stop.kind === 'boss' ? `Take 2 of 4 cards${act < 2 ? ', and two lights back' : '. Then the First Engine'}.` : stop.gives ? `Mostly ${FAMILIES[stop.gives].name} cards: ${FAMILIES[stop.gives].says.charAt(0).toLowerCase()}${FAMILIES[stop.gives].says.slice(1)}. And ${PAY[stop.kind]} scrap.` : '');

export function createMap(o: { run(): Run; go(lane: number): void; redraw(): void; focus(key: string): void; menu(): void }) {
  let chosen: string | null = null;
  return {
    reset() { chosen = null; },
    screen(): HTMLElement {
      const run = o.run(), open = reachable(run), layers = run.map.length;
      const flown = new Set(run.path);
      // One open stop is ready chosen, so Go works at once.
      if (open.length && !open.some((r) => chosen === `stop-${r.layer}-${r.lane}`)) {
        const middle = [...open].sort((a, b) => Math.abs(a.lane - 1) - Math.abs(b.lane - 1))[0];
        chosen = `stop-${middle.layer}-${middle.lane}`;
      }
      const id = (layer: number, lane: number) => `stop-${layer}-${lane}`;
      const x = (layer: number, lane: number) => (run.map[layer]?.length === 1 ? 1.5 : lane + 0.5), y = (layer: number) => layers - layer - 0.5;
      const lines: Child[] = [], nodes: Child[] = [];
      run.map.forEach((row, layer) => row.forEach((stop) => {
        const [name] = KINDS[stop.kind as 'boss'], isOpen = open.some((r) => r.layer === layer && r.lane === stop.lane);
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
        }, h('span', { class: 'll-what' }, mark(done ? 'M4 13l5 5L20 6' : KINDS[stop.kind as 'boss'][2]), h('span', {}, title), here ? h('small', {}, 'You') : null),
          stop.gives && !done ? badge(stop.gives) : null);
        b.style.gridArea = `${layers - layer} / ${row.length === 1 ? '1 / auto / -1' : `${stop.lane + 1}`}`;
        b.setAttribute('aria-label', `Layer ${layer + 1}, ${title}${stop.gives ? `, gives ${FAMILIES[stop.gives].name}` : ''}${isOpen ? ', open' : ''}${done ? ', done' : ''}${here ? ', you are here' : ''}`);
        b.setAttribute('aria-pressed', String(chosen === key));
        nodes.push(b);
      }));
      const pickLayer = chosen ? Number(chosen.split('-')[1]) : -1, pickLane = chosen ? Number(chosen.split('-')[2]) : -1;
      const stop = run.map[pickLayer]?.find((q) => q.lane === pickLane);
      const canGo = !!stop && open.some((r) => r.layer === pickLayer && r.lane === pickLane);
      const go = button('go', 'll-btn ll-main', () => { if (!canGo) return; chosen = null; o.go(stop.lane); }, 'Go');
      go.disabled = !canGo;
      return h('section', { class: 'll-menu ll-map', 'aria-label': 'Star chart' },
        h('header', {}, h('h2', {}, ACTS[run.act]), h('p', {}, h('span', {}, `Lights ${run.lights} of ${run.maxLights}`), h('span', {}, `Scrap ${run.scrap}`), h('span', { class: 'll-purse' }, starIcon(), run.stars), run.hour ? h('span', {}, HOURS[run.hour].time) : null), button('map-menu', 'll-btn', o.menu, 'Menu')),
        h('div', { class: 'll-chart', style: `--layers:${layers}` }, s('svg', { viewBox: `0 0 3 ${layers}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, lines), nodes),
        h('aside', {},
          h('div', { 'aria-live': 'polite' }, stop
            ? [h('h3', {}, stop.kind === 'boss' ? BOSSES[run.act] : KINDS[stop.kind as 'boss'][0]), h('p', {}, stop.kind === 'boss' ? BOSS_HOW[run.act] : KINDS[stop.kind as 'boss'][1]), h('p', { class: 'll-pays' }, gives(stop, run.act)), canGo ? null : h('p', { class: 'll-why' }, flown.has(`${pickLayer}:${pickLane}`) ? 'Done.' : 'Not from here.')]
            : h('p', {}, 'Tap a stop to read it.'),
            run.layer < 0 ? h('p', { class: 'll-act' }, ACT_CARDS[run.act]) : null),
          go, heldRow(run.cards, false)));
    },
  };
}
