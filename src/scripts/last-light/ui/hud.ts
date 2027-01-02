/** The instruments over the flight: the hull, one bar, two buttons. Everything that can be pressed says which key presses it. */
import { CARD, heldIn } from '../sim/cards';
import { dashBack } from '../sim/dash';
import { tooFast } from '../sim/flight';
import { skillId, skillName, waitOf } from '../sim/skills';
import type { Flight, SimEvent } from '../sim/types';
import { button, h, s } from './dom';
import { icon, scrapIcon, starIcon } from './icons';
import { ALONE, BOSS_HOW, BOSSES } from './words';

const CHAIN_TIME = 4;
const foeWithin = (f: Flight, reach: number) => f.foes.some((q) => q.mode !== 'dead' && Math.hypot(q.x - f.ship.x, q.y - f.ship.y) < reach);
/** The first flights' lines, one at a time and only until done. `show` lights up what the line is about. */
const TEACH: { id: string; keys: string; touch: string; when(f: Flight): boolean; done(f: Flight): boolean; show?: 'dash' | 'skill' | 'bar' }[] = [
  { id: 'lift', keys: 'Hold [Space] to lift off.', touch: 'Hold the big button to lift off.', when: () => true, done: (f) => f.ship.landed === null && f.ship.thrusting },
  { id: 'steer', keys: 'Steer with [◀] [▶] or [A] [D].', touch: 'Steer left and right.', when: () => true, done: (f) => f.ship.landed === null && Math.abs(f.ship.vx) > 45 },
  { id: 'gun', keys: 'Your guns aim themselves. You fly.', touch: 'Your guns aim themselves. You fly.', when: (f) => foeWithin(f, 300), done: (f) => f.kills >= 3 },
  { id: 'bar', keys: 'Fly through the sparks they drop. A full bar is overdrive.', touch: 'Fly through the sparks they drop. A full bar is overdrive.', when: (f) => f.kills >= 3, done: (f) => f.heat > 0.35 || f.boil > 0, show: 'bar' },
  { id: 'dash', keys: '[Shift] to dash. It cuts straight through them.', touch: 'Dash. It cuts straight through them.', when: (f) => foeWithin(f, 200), done: () => false, show: 'dash' },
  { id: 'skill', keys: 'Crowded? Press [E].', touch: 'Crowded? Use your skill.', when: (f) => f.kills >= 6 && foeWithin(f, 170), done: () => false, show: 'skill' },
  { id: 'brake', keys: 'Falling fast? Tap [Space] to slow down before you touch.', touch: 'Falling fast? Tap the big button to slow down before you touch.', when: (f) => tooFast(f) || f.ship.vy > 70 && f.pads.some((p) => Math.abs(p.x - f.ship.x) < p.half && p.y - f.ship.y < 260), done: (f) => f.ship.landed !== null && f.ship.landed > 0 },
  { id: 'land', keys: 'Someone is waving. Come down on their pad.', touch: 'Someone is waving. Come down on their pad.', when: (f) => f.pads.some((p) => p.kind === 'camp' && !p.done), done: (f) => f.pads.some((p) => p.kind === 'camp' && p.done) },
  { id: 'gate', keys: 'Now land at the gold Gate. A soft landing mends 1 hull.', touch: 'Now land at the gold Gate. A soft landing mends 1 hull.', when: (f) => f.gateOpen, done: (f) => f.state === 'won' },
];

export function createHud(root: HTMLElement, o: { pause(): void; names(id: string): string; last(id: string): string; knows(id: string): boolean; learn(id: string): void; touch(): boolean }) {
  const cells = h('div', { class: 'll-cells' }), hullText = h('b'), hullSays = h('small'), hull = h('div', { class: 'll-hull', role: 'img' }, h('span', {}, 'Hull'), cells, hullText, hullSays), scrap = h('b'), stars = h('b');
  const chainText = h('span'), chainFill = h('i'), chain = h('div', { class: 'll-chain' }, chainText, h('div', {}, chainFill));
  chain.hidden = true;
  const map = h('canvas', { class: 'll-minimap', width: 880, height: 96, role: 'img', 'aria-label': 'How far to the Gate, and how close the Dark is' });
  const say = h('p', { class: 'll-say', role: 'status' }), teach = h('p', { class: 'll-teach', role: 'status' });
  const pauseBtn = button('pause', 'll-pause', o.pause, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M6 4h4v16H6zM14 4h4v16h-4z' })));
  pauseBtn.setAttribute('aria-label', 'Pause');
  // What the stop asks for, with how far along it is. For a boss, its name and health.
  const taskText = h('span'), taskFill = h('i'), task = h('div', { class: 'll-task' }, taskText, h('div', {}, taskFill));
  const fill = h('i'), barText = h('span'), bar = h('div', { class: 'll-over-bar' }, barText, h('div', {}, fill));
  /** A button as it looks on a keyboard: picture, key, name, and a shade that lifts as it comes back. */
  const tile = (key: string, kind: string) => { const pic = h('div', { class: 'll-act-pic' }), name = h('span'), left = h('em'); return { el: h('div', { class: `ll-action ll-a-${kind}` }, h('div', { class: 'll-act-box' }, pic, left, h('kbd', {}, key)), name), pic, name, left, id: '' }; };
  const dash = tile('Shift', 'dash'), skill = tile('E', 'skill');
  root.replaceChildren(
    h('div', { class: 'll-tl' }, hull),
    h('div', { class: 'll-tr' }, h('div', {}, h('div', { class: 'll-chips' }, h('span', { class: 'll-chip', title: 'Starlight: lights the sky between runs' }, starIcon(), stars), h('span', { class: 'll-chip', title: 'Scrap: spend it at the Night Market' }, scrapIcon(), scrap)), chain), pauseBtn),
    h('div', { class: 'll-top' }, map, task), h('div', { class: 'll-lines' }, say, teach),
    h('div', { class: 'll-bottom' }, dash.el, bar, skill.el));

  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  let sayFor = 0, struck = 0, teaching = false, voice = 0, spoke = 0;
  function message(text: string, seconds = 3) { put(say, text); sayFor = seconds; }
  /** Text with its keys drawn as keys. */
  const putKeys = (el: HTMLElement, text: string) => { if (el.dataset.says === text) return; el.dataset.says = text; el.replaceChildren(...text.split(/\[(.+?)\]/).map((t, i) => (i % 2 ? h('kbd', {}, t) : t))); };
  /** One line from the Dark on the left to the Gate on the right, with everything worth flying to on it. */
  function drawMap(f: Flight) {
    const pen = map.getContext('2d')!, W = map.width, H = map.height, y = H * 0.56, at = (x: number) => 24 + Math.max(0, Math.min(1, x / f.width)) * (W - 48), TAU = Math.PI * 2;
    pen.clearRect(0, 0, W, H); pen.lineCap = 'round'; pen.lineJoin = 'round';
    const line = (from: number, to: number, color: string | CanvasGradient, width: number) => { pen.strokeStyle = color; pen.lineWidth = width; pen.beginPath(); pen.moveTo(from, y); pen.lineTo(to, y); pen.stroke(); };
    const dot = (x: number, r: number, fill: string, edge = '') => { pen.beginPath(); pen.arc(x, y, r, 0, TAU); pen.fillStyle = fill; pen.fill(); if (edge) { pen.strokeStyle = edge; pen.lineWidth = 5; pen.stroke(); } };
    const ship = at(f.ship.x), dark = at(f.darkX);
    line(24, W - 24, 'rgba(200, 180, 255, 0.28)', 8);
    if (f.darkX > 0) { const g = pen.createLinearGradient(24, 0, dark, 0); g.addColorStop(0, '#5B2BA8'); g.addColorStop(1, '#FF2E88'); line(24, dark, g, 18); dot(dark, 13, '#FF2E88'); }
    for (const t of f.things) if (!t.done) { const x = at(t.x), r = t.kind === 'star' ? 8 : 12; pen.fillStyle = '#FFD23F'; pen.beginPath(); pen.moveTo(x, y - r); pen.lineTo(x + r, y); pen.lineTo(x, y + r); pen.lineTo(x - r, y); pen.fill(); }
    for (const p of f.pads) {
      const x = at(p.x);
      if (p.kind === 'camp') { // someone waiting: a head and shoulders
        const on = p.done ? '#8F82A8' : '#27F5E6'; dot(x, 19, '#120A24', on); pen.fillStyle = on;
        if (p.done) { pen.strokeStyle = on; pen.lineWidth = 5; pen.beginPath(); pen.moveTo(x - 8, y); pen.lineTo(x - 2, y + 7); pen.lineTo(x + 9, y - 7); pen.stroke(); } else { pen.beginPath(); pen.arc(x, y - 5, 5.5, 0, TAU); pen.fill(); pen.beginPath(); pen.arc(x, y + 11, 10, Math.PI, 0); pen.fill(); }
      } else if (p.kind === 'gate') { pen.strokeStyle = f.gateOpen ? '#FFB347' : '#8F82A8'; pen.lineWidth = 8; pen.beginPath(); pen.moveTo(x - 15, y + 20); pen.lineTo(x - 15, y - 4); pen.arc(x, y - 4, 15, Math.PI, 0); pen.lineTo(x + 15, y + 20); pen.stroke(); }
    }
    for (const e of f.foes) if (e.mode !== 'dead' && (e.marked || e.crown)) dot(at(e.x), 9, '#FF2E88', '#120A24');
    const way = f.ship.vx < -20 ? -1 : 1; pen.fillStyle = '#FFF6E2'; pen.strokeStyle = '#120A24'; pen.lineWidth = 6; pen.beginPath(); pen.moveTo(ship + 19 * way, y); pen.lineTo(ship - 13 * way, y - 15); pen.lineTo(ship - 6 * way, y); pen.lineTo(ship - 13 * way, y + 15); pen.closePath(); pen.stroke(); pen.fill();
  }
  function show(t: typeof dash, id: string, name: string, back: number, on: string, left = 0) {
    put(t.left, left > 0.05 ? String(Math.ceil(left)) : '');
    if (t.id !== id) { t.id = id; t.pic.replaceChildren(icon(id)); put(t.name, name); }
    t.el.style.setProperty('--back', String(back));
    t.el.classList.toggle('ll-ready', back >= 1);
    t.el.classList.toggle('ll-teachme', on === (t === dash ? 'dash' : 'skill'));
  }

  return {
    start(f: Flight) {
      teaching = TEACH.some((t) => !o.knows(`t:${t.id}`));
      sayFor = voice = spoke = struck = 0;
      put(say, ''); putKeys(teach, '');
      if (f.spec.kind === 'boss') message(BOSS_HOW[f.spec.act], 6);
      if (f.spec.kind === 'engine') message('There it is. Bring her down gently.', 5);
    },
    message,
    /** The names and pictures the touch buttons should wear. */
    buttons: (f: Flight) => { const d = heldIn(f.cards, 'dash') ?? 'dash', k = skillId(f); return { dash: { id: d, back: dashBack(f) }, skill: { id: k, back: 1 - f.skillWait / waitOf(f) } }; },
    on(e: SimEvent, f: Flight) {
      if (e.type === 'say') message(e.text);
      else if (e.type === 'crash' && f.rewind <= 0) message(e.why, 3); // during a rewind the picture says why
      else if (e.type === 'pip-lost') {
        struck = 0.5;
        const first = !o.knows('t:hull');
        o.learn('t:hull');
        message(first ? `${f.why}. That cost 1 hull. At zero the run is over.` : e.left === 1 ? `${f.why}. One more hit ends the run.` : `${f.why}. ${e.left} hull left.`, first || e.left === 1 ? 4.5 : 3);
      } else if (e.type === 'light') message('1 hull mended.', 2.5);
      else if (e.type === 'land' && e.grade !== 'B') message(e.grade === 'S' ? 'Perfect landing' : 'Good landing', 1.6);
      else if (e.type === 'gate-open') message('The Gate is open.');
      else if (e.type === 'dark-near') message('The Dark is close. Sparks count double here.', 3.5);
      else if (e.type === 'boil' && e.on) message('Overdrive', 2);
      else if (e.type === 'boss' && e.what === 'dead') message(`${BOSSES[f.spec.act]} is down.`, 5);
      else if (e.type === 'ability') o.learn(e.id === 'dash' ? 't:dash' : 't:skill');
    },
    update(f: Flight, dt: number) {
      const ship = f.ship, total = Math.max(f.gear.maxLights, ship.pips), v = `${ship.pips}/${total}/${ship.armor}`;
      if (hull.dataset.v !== v) {
        hull.dataset.v = v;
        hull.dataset.state = ship.pips <= 1 ? 'last' : ship.pips <= Math.max(2, total * 0.4) ? 'low' : 'fine';
        hull.setAttribute('aria-label', `Hull ${ship.pips} of ${total}${ship.armor ? `, and ${ship.armor} ${ship.armor === 1 ? 'shield' : 'shields'}` : ''}`);
        cells.replaceChildren(...Array.from({ length: total }, (_, i) => h('i', { class: i < ship.pips ? 'll-full' : '' })), ...Array.from({ length: ship.armor }, () => h('i', { class: 'll-guard' })));
        put(hullText, `${ship.pips} of ${total}`);
        put(hullSays, ship.armor ? `${ship.armor} ${ship.armor === 1 ? 'shield takes' : 'shields take'} the next ${ship.armor === 1 ? 'hit' : 'hits'}` : ship.pips <= 1 ? 'DANGER: one more hit ends the run' : ship.pips === 2 ? 'Careful' : '');
      }
      struck = Math.max(0, struck - dt);
      hull.classList.toggle('ll-struck', struck > 0);
      const quiet = f.spec.kind === 'engine';
      const boiling = f.boil > 0;
      fill.style.width = `${Math.max(0, Math.min(1, boiling ? f.boil / (6 + 2 * (f.cards.furnace ?? 0)) : f.heat)) * 100}%`;
      bar.classList.toggle('ll-boiling', boiling);
      bar.parentElement!.hidden = quiet;
      put(barText, boiling ? 'OVERDRIVE: double guns' : 'Overdrive');
      const d = heldIn(f.cards, 'dash'), k = skillId(f);
      chain.hidden = !(f.chain >= 3);
      if (!chain.hidden) { putKeys(chainText, `Chain ${f.chain}`); chainFill.style.width = `${Math.max(0, Math.min(1, f.chainT / CHAIN_TIME)) * 100}%`; }
      put(scrap, String(f.scrap)); scrap.parentElement!.setAttribute('aria-label', `Scrap ${f.scrap}`); stars.parentElement!.setAttribute('aria-label', `Starlight ${f.stars}`);
      put(stars, String(f.stars));
      const boss = f.spec.kind === 'boss' ? f.foes.find((e) => e.marked && e.mode !== 'dead') : undefined;
      const camps = f.pads.filter((p) => p.kind === 'camp'), got = camps.filter((p) => p.done).length, asks = !boss && !f.gateOpen && f.goal;
      task.hidden = quiet;
      task.classList.toggle('ll-plain', !boss && !asks);
      task.classList.toggle('ll-boss', !!boss);
      if (boss) {
        const guards = f.foes.filter((e) => e.of === boss.id && e.mode !== 'dead');
        put(taskText, `${BOSSES[f.spec.act]}${guards.length ? `, guarded: ${guards.length} left` : boss.mode === 'blind' ? ', blind!' : ''}`);
        taskFill.style.width = `${(Math.max(0, boss.hp) / boss.max!) * 100}%`;
      } else if (asks) { put(taskText, `${f.need}${f.spec.kind === 'vigil' ? '' : `: ${f.goal!.have} of ${f.goal!.of}`}`); taskFill.style.width = `${(f.goal!.have / f.goal!.of) * 100}%`; }
      else put(taskText, !f.gateOpen ? f.need : got < camps.length ? `Pick up survivors: ${got} of ${camps.length}` : 'Land at the Gate');

      if (sayFor > 0 && (sayFor -= dt) <= 0) put(say, '');
      let line = '', on = '';
      if (teaching && !quiet && f.spec.kind !== 'boss') {
        for (const t of TEACH) if (!o.knows(`t:${t.id}`) && t.done(f)) o.learn(`t:${t.id}`);
        const now = TEACH.find((t) => !o.knows(`t:${t.id}`) && t.when(f));
        if (now) { line = o.touch() ? now.touch : now.keys; on = now.show ?? ''; }
      }
      putKeys(teach, sayFor > 0 ? '' : line); // one thing to read at a time
      bar.classList.toggle('ll-teachme', on === 'bar');
      root.dataset.teach = on;
      show(dash, d ?? 'dash', d ? CARD[d].name : 'Dash', dashBack(f), on);
      show(skill, k, skillName(k), 1 - f.skillWait / waitOf(f), on, f.skillWait);
      map.hidden = f.spec.kind === 'boss';
      // The last flight: everyone who got home talks you down.
      if (quiet && f.state === 'flying' && (voice -= dt) <= 0) {
        voice = 4.2;
        const who = f.gear.friends;
        const text = who.length ? (spoke < who.length ? `${o.names(who[spoke])}: “${o.last(who[spoke])}”` : '') : ALONE[spoke] ?? '';
        spoke++;
        if (text) message(text, 4);
      }
      drawMap(f);
    },
  };
}
