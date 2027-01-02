/** The instruments over the flight: the hull, one bar, two buttons. Everything that can be pressed says which key presses it. */
import { CARD, heldIn } from '../sim/cards';
import { dashBack } from '../sim/dash';
import { tooFast } from '../sim/flight';
import { skillId, skillName, waitOf } from '../sim/skills';
import type { Flight, SimEvent } from '../sim/types';
import { button, h, s } from './dom';
import { icon, starIcon } from './icons';
import { ALONE, BOSS_HOW, BOSSES } from './words';

const CHAIN_TIME = 4;
const foeWithin = (f: Flight, reach: number) => f.foes.some((q) => q.mode !== 'dead' && Math.hypot(q.x - f.ship.x, q.y - f.ship.y) < reach);
/** The first flights' lines, one at a time and only until done. `show` lights up what the line is about. */
const TEACH: { id: string; keys: string; touch: string; when(f: Flight): boolean; done(f: Flight): boolean; show?: 'dash' | 'skill' | 'bar' }[] = [
  { id: 'lift', keys: 'Hold Space to lift off.', touch: 'Hold the big button to lift off.', when: () => true, done: (f) => f.ship.landed === null && f.ship.thrusting },
  { id: 'steer', keys: 'Steer with the arrows, or A and D.', touch: 'Steer left and right.', when: () => true, done: (f) => f.ship.landed === null && Math.abs(f.ship.vx) > 45 },
  { id: 'gun', keys: 'Your guns aim themselves. You fly.', touch: 'Your guns aim themselves. You fly.', when: (f) => foeWithin(f, 300), done: (f) => f.kills >= 3 },
  { id: 'bar', keys: 'Fly through the sparks they drop. A full bar is overdrive.', touch: 'Fly through the sparks they drop. A full bar is overdrive.', when: (f) => f.kills >= 3, done: (f) => f.heat > 0.35 || f.boil > 0, show: 'bar' },
  { id: 'dash', keys: 'Shift to dash. It cuts straight through them.', touch: 'Dash. It cuts straight through them.', when: (f) => foeWithin(f, 200), done: () => false, show: 'dash' },
  { id: 'skill', keys: 'Crowded? Press E.', touch: 'Crowded? Use your skill.', when: (f) => f.kills >= 6 && foeWithin(f, 170), done: () => false, show: 'skill' },
  { id: 'brake', keys: 'Falling fast? Tap Space to slow down before you touch.', touch: 'Falling fast? Tap the big button to slow down before you touch.', when: (f) => tooFast(f) || f.ship.vy > 70 && f.pads.some((p) => Math.abs(p.x - f.ship.x) < p.half && p.y - f.ship.y < 260), done: (f) => f.ship.landed !== null && f.ship.landed > 0 },
  { id: 'land', keys: 'Someone is waving. Come down on their pad.', touch: 'Someone is waving. Come down on their pad.', when: (f) => f.pads.some((p) => p.kind === 'camp' && !p.done), done: (f) => f.pads.some((p) => p.kind === 'camp' && p.done) },
  { id: 'gate', keys: 'Now land at the gold Gate. A soft landing mends 1 hull.', touch: 'Now land at the gold Gate. A soft landing mends 1 hull.', when: (f) => f.gateOpen, done: (f) => f.state === 'won' },
];

export function createHud(root: HTMLElement, o: { pause(): void; names(id: string): string; last(id: string): string; knows(id: string): boolean; learn(id: string): void; touch(): boolean }) {
  const cells = h('div', { class: 'll-cells' }), hullText = h('b'), hullSays = h('small'), hull = h('div', { class: 'll-hull', role: 'img' }, h('span', {}, 'Hull'), cells, hullText, hullSays), scrap = h('span'), stars = h('b');
  const chainText = h('span'), chainFill = h('i'), chain = h('div', { class: 'll-chain' }, chainText, h('div', {}, chainFill));
  chain.hidden = true;
  const map = h('canvas', { class: 'll-minimap', width: 440, height: 88, 'aria-label': 'Map' });
  const say = h('p', { class: 'll-say', role: 'status' }), teach = h('p', { class: 'll-teach', role: 'status' });
  const pauseBtn = button('pause', 'll-pause', o.pause, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M6 4h4v16H6zM14 4h4v16h-4z' })));
  pauseBtn.setAttribute('aria-label', 'Pause');
  // What the stop asks for, with how far along it is. For a boss, its name and health.
  const taskText = h('span'), taskFill = h('i'), task = h('div', { class: 'll-task' }, taskText, h('div', {}, taskFill));
  const fill = h('i'), barText = h('span'), bar = h('div', { class: 'll-over-bar' }, barText, h('div', {}, fill));
  /** A button as it looks on a keyboard: picture, key, name, and a shade that lifts as it comes back. */
  const tile = (key: string, kind: string) => { const pic = h('div', { class: 'll-act-pic' }), name = h('span'); return { el: h('div', { class: `ll-action ll-a-${kind}` }, pic, h('kbd', {}, key), name), pic, name, id: '' }; };
  const dash = tile('Shift', 'dash'), skill = tile('E', 'skill');
  root.replaceChildren(
    h('div', { class: 'll-tl' }, hull),
    h('div', { class: 'll-tr' }, h('div', {}, h('span', { class: 'll-purse' }, starIcon(), stars), scrap, chain), pauseBtn),
    h('div', { class: 'll-top' }, map, task), h('div', { class: 'll-lines' }, say, teach),
    h('div', { class: 'll-bottom' }, dash.el, bar, skill.el));

  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  let sayFor = 0, struck = 0, teaching = false, voice = 0, spoke = 0;
  function message(text: string, seconds = 3) { put(say, text); sayFor = seconds; }
  function drawMap(f: Flight) {
    const pen = map.getContext('2d')!, sx = map.width / f.width, sy = map.height / 800;
    pen.clearRect(0, 0, map.width, map.height);
    pen.fillStyle = '#5B2BA8';
    const dark = Math.max(0, f.darkX * sx);
    pen.fillRect(0, 0, dark, map.height);
    pen.fillStyle = '#FF2E88';
    if (dark > 0) for (let y = 0; y < map.height; y += 22) { pen.beginPath(); pen.moveTo(dark, y); pen.lineTo(dark + 12, y + 11); pen.lineTo(dark, y + 22); pen.fill(); }
    pen.strokeStyle = '#27F5E6';
    pen.lineWidth = 2;
    pen.beginPath();
    f.ground.forEach((p, i) => (i ? pen.lineTo(p.x * sx, p.y * sy) : pen.moveTo(p.x * sx, p.y * sy)));
    pen.stroke();
    const dot = (x: number, y: number, r: number, color: string) => { pen.fillStyle = color; pen.beginPath(); pen.arc(x * sx, y * sy, r, 0, 7); pen.fill(); };
    for (const p of f.pads) {
      if (p.kind === 'camp' || p.kind === 'start') { pen.fillStyle = p.done ? '#3A3550' : '#27F5E6'; pen.fillRect(p.x * sx - 7, p.y * sy - 10, 14, 10); } else dot(p.x, p.y - 50, 9, f.gateOpen ? '#FF9A1F' : '#6B6678');
    }
    for (const t of f.things) if (!t.done) dot(t.x, t.y, t.kind === 'star' ? 4 : 7, t.kind === 'star' ? '#F6FF3D' : '#FF9A1F');
    for (const e of f.foes) if (e.mode !== 'dead' && (e.marked || e.crown)) dot(e.x, e.y, 6, '#FF2E88');
    dot(f.ship.x, f.ship.y, 8, '#F2E3C6');
  }
  function show(t: typeof dash, id: string, name: string, back: number, on: string) {
    if (t.id !== id) { t.id = id; t.pic.replaceChildren(icon(id)); put(t.name, name); }
    t.el.style.setProperty('--back', String(back));
    t.el.classList.toggle('ll-ready', back >= 1);
    t.el.classList.toggle('ll-teachme', on === (t === dash ? 'dash' : 'skill'));
  }

  return {
    start(f: Flight) {
      teaching = TEACH.some((t) => !o.knows(`t:${t.id}`));
      sayFor = voice = spoke = struck = 0;
      put(say, ''); put(teach, '');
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
      if (!chain.hidden) { put(chainText, `Chain ${f.chain}`); chainFill.style.width = `${Math.max(0, Math.min(1, f.chainT / CHAIN_TIME)) * 100}%`; }
      put(scrap, `Scrap ${f.scrap}`);
      put(stars, String(f.stars));
      const boss = f.spec.kind === 'boss' ? f.foes.find((e) => e.marked && e.mode !== 'dead') : undefined;
      task.hidden = !boss && (f.gateOpen || !f.goal);
      task.classList.toggle('ll-boss', !!boss);
      if (boss) {
        const guards = f.foes.filter((e) => e.of === boss.id && e.mode !== 'dead');
        put(taskText, `${BOSSES[f.spec.act]}${guards.length ? `, guarded: ${guards.length} left` : boss.mode === 'blind' ? ', blind!' : ''}`);
        taskFill.style.width = `${(Math.max(0, boss.hp) / boss.max!) * 100}%`;
      } else if (!task.hidden) { put(taskText, `${f.need}${f.spec.kind === 'vigil' ? '' : `: ${f.goal!.have} of ${f.goal!.of}`}`); taskFill.style.width = `${(f.goal!.have / f.goal!.of) * 100}%`; }

      if (sayFor > 0 && (sayFor -= dt) <= 0) put(say, '');
      let line = '', on = '';
      if (teaching && !quiet && f.spec.kind !== 'boss') {
        for (const t of TEACH) if (!o.knows(`t:${t.id}`) && t.done(f)) o.learn(`t:${t.id}`);
        const now = TEACH.find((t) => !o.knows(`t:${t.id}`) && t.when(f));
        if (now) { line = o.touch() ? now.touch : now.keys; on = now.show ?? ''; }
      }
      put(teach, line);
      bar.classList.toggle('ll-teachme', on === 'bar');
      root.dataset.teach = on;
      show(dash, d ?? 'dash', d ? CARD[d].name : 'Dash', dashBack(f), on);
      show(skill, k, skillName(k), 1 - f.skillWait / waitOf(f), on);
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
