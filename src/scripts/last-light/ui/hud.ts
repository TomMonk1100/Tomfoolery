/** The instruments over the flight: as few as will do. */
import { PART } from '../sim/parts';
import { SKILLS, skillOf } from '../sim/skills';
import type { Flight, SimEvent } from '../sim/types';
import { button, h, s } from './dom';
import { LOST_LIGHT } from './words';

const LIGHTS = { cadet: 4, pilot: 3, ace: 2 } as const;
/** Seconds a kill chain lasts without another kill. */
const CHAIN_TIME = 4;
const foeWithin = (f: Flight, reach: number) => f.foes.some((q) => q.mode !== 'dead' && Math.hypot(q.x - f.ship.x, q.y - f.ship.y) < reach);
/** The first flight's lines, one at a time and only until done (section 11). */
const TEACH: [id: string, line: string, when: (f: Flight) => boolean, done: (f: Flight) => boolean][] = [
  ['lift', 'Hold to lift off.', () => true, (f) => f.ship.landed === null && f.ship.thrusting],
  ['lean', 'Steer left and right.', () => true, (f) => f.ship.landed === null && Math.abs(f.ship.vx) > 45],
  ['gun', 'Your gun aims itself. You just fly.', (f) => foeWithin(f, 300), (f) => f.kills >= 3],
  // Shift on a keyboard, the diamond button on a touch screen.
  ['dash', 'Dash through them (Shift or ◆). A kill gives the dash back.', (f) => f.kills >= 3 && foeWithin(f, 200), (f) => f.ship.flicker > 0],
  ['skill', 'Crowded? Steam Burst (E or ✦).', (f) => f.kills >= 6 && foeWithin(f, 150), (f) => (f.skillWait ?? 0) > 0],
  ['theo', 'Come down gently. Theo is watching.', (f) => f.pads.some((p) => p.kind === 'camp' && !p.done), (f) => !f.pads.some((p) => p.kind === 'camp' && !p.done)],
  ['gate', "He's in. Now the gold gate.", (f) => f.ship.aboard.length > 0, (f) => f.state === 'won'],
];

export function createHud(root: HTMLElement, o: { pause(): void; names(id: string): string }) {
  const lights = h('div', { class: 'll-lights', role: 'img' }), fill = h('i'), fuelText = h('span', { class: 'll-fueltext' });
  const scrap = h('span'), seats = h('span');
  const heatFill = h('i'), heatText = h('span', {}, 'Boiler');
  const boiler = h('div', { class: 'll-boiler' }, h('div', { class: 'll-heat' }, heatFill), heatText);
  const chainText = h('span'), chainFill = h('i');
  const chain = h('div', { class: 'll-chain' }, chainText, h('div', {}, chainFill));
  chain.hidden = true;
  const map = h('canvas', { class: 'll-minimap', width: 440, height: 88, 'aria-label': 'Map' });
  const speed = h('div', { class: 'll-speed' }), ability = h('div', { class: 'll-ability' }), skill = h('div', { class: 'll-ability' });
  const say = h('p', { class: 'll-say', role: 'status' }), teach = h('p', { class: 'll-teach', role: 'status' });
  const pauseBtn = button('pause', 'll-pause', o.pause, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M6 4h4v16H6zM14 4h4v16h-4z' })));
  pauseBtn.setAttribute('aria-label', 'Pause');
  const tl = h('div', { class: 'll-tl' }, lights, h('div', { class: 'll-fuel' }, fill), fuelText, boiler), bottom = h('div', { class: 'll-bottom' }, speed, ability, skill);
  root.replaceChildren(
    tl,
    h('div', { class: 'll-tr' }, h('div', {}, scrap, seats, chain), pauseBtn),
    map, h('div', { class: 'll-lines' }, say, teach), bottom);

  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  let sayFor = 0, lost = 0, teaching = false;
  const taught = new Set<string>();
  const flame = (lit: boolean) => s('svg', { viewBox: '0 0 24 24', class: lit ? 'll-lit' : '', 'aria-hidden': 'true' }, s('path', { d: 'M12 2c2 5 7 8 7 13a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 2 2 3 1-3 1-6 2-9z' }));
  function message(text: string, seconds = 3) {
    put(say, text);
    sayFor = seconds;
  }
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
    for (const p of f.pads) {
      pen.fillStyle = p.kind === 'gate' || p.kind === 'boss' ? '#FF9A1F' : p.done ? '#3A3550' : '#27F5E6';
      pen.beginPath();
      if (p.kind === 'camp' || p.kind === 'start') pen.rect(p.x * sx - 7, p.y * sy - 10, 14, 10);
      else pen.arc(p.x * sx, p.y * sy - 8, 9, 0, 7);
      pen.fill();
    }
    pen.fillStyle = '#F2E3C6';
    pen.beginPath();
    pen.arc(f.ship.x * sx, f.ship.y * sy, 8, 0, 7);
    pen.fill();
  }

  return {
    start(first: boolean) { teaching = first; taught.clear(); sayFor = 0; put(say, ''); put(teach, ''); },
    message,
    /** On a big screen the speed state sits by the fuel, where the eyes are; on a phone, low down. */
    place(wide: boolean) {
      root.classList.toggle('ll-wide', wide);
      const home = wide ? tl : bottom;
      if (speed.parentElement !== home) home.append(speed, ability, skill);
    },
    on(e: SimEvent, f: Flight) {
      if (e.type === 'say') message(e.text);
      else if (e.type === 'crash' && f.rewind <= 0) message(e.why, 3.5); // during a rewind the picture says why
      else if (e.type === 'pip-lost') message(LOST_LIGHT[lost++ % LOST_LIGHT.length], 3.5);
      else if (e.type === 'land') message(`${e.grade} landing`, 1.6);
      else if (e.type === 'hard-landing') message(e.part < 0 ? 'Hard landing. The armor took it.' : `Hard landing. ${PART[f.build.parts[e.part]?.part]?.name ?? 'A part'} broke.`);
      else if (e.type === 'part-broken') message(`${PART[f.build.parts[e.part]?.part]?.name ?? 'A part'} broke.`);
      else if (e.type === 'board') message(`${o.names(e.crew)} is aboard.`, 2.2);
      else if (e.type === 'gate-open') message('The Gate is open.');
      else if (e.type === 'dark-near') message('The Dark is close.');
      else if (e.type === 'boil' && e.on) message('Overdrive. Free thrust, double guns.');
      else if ((e.type === 'ability' && e.id === 'flicker') || (e.type === 'foe-dead' && e.dash)) { if (teaching) taught.add('dash'); }
    },
    update(f: Flight, dt: number) {
      const ship = f.ship, total = Math.max(LIGHTS[f.spec.difficulty], ship.pips);
      if (lights.dataset.v !== `${ship.pips}/${total}`) {
        lights.dataset.v = `${ship.pips}/${total}`;
        lights.setAttribute('aria-label', `${ship.pips} lights left`);
        lights.replaceChildren(...Array.from({ length: total }, (_, i) => flame(i < ship.pips)));
      }
      const empty = ship.fuel <= 0;
      fill.style.width = `${Math.max(0, Math.min(1, ship.fuel / (f.stats.maxFuel || 1))) * 100}%`;
      fill.parentElement!.classList.toggle('ll-low', ship.fuel < f.stats.maxFuel * 0.2);
      put(fuelText, empty ? `Ember ${Math.ceil(ship.ember)}` : `Fuel ${Math.ceil(ship.fuel)}`);
      fuelText.classList.toggle('ll-bad', empty);
      const boil = f.boil ?? 0, boiling = boil > 0;
      heatFill.style.width = `${Math.max(0, Math.min(1, boiling ? 1 : f.heat || 0)) * 100}%`;
      boiler.classList.toggle('ll-boiling', boiling);
      put(heatText, boiling ? `OVERDRIVE ${Math.ceil(boil)}` : 'Boiler');
      chain.hidden = !(f.chain >= 2);
      if (!chain.hidden) {
        put(chainText, `Chain ${f.chain}`);
        chainFill.style.width = `${Math.max(0, Math.min(1, f.chainT / CHAIN_TIME)) * 100}%`;
      }
      put(scrap, `Scrap ${f.scrap}`);
      put(seats, `Seats ${ship.aboard.length}/${f.stats.seats}`);
      const fast = Math.hypot(ship.vx, ship.vy) >= f.stats.speedTol; // the numbers are beside the ship
      put(speed, ship.landed !== null ? '■ Landed' : fast ? '▲ Too fast to land' : '● Safe speed');
      speed.className = `ll-speed${ship.landed !== null ? '' : fast ? ' ll-bad' : ' ll-safe'}`;
      put(ability, `◆ Dash ${ship.charge > 1 ? `ready x${ship.charge}` : ship.charge > 0 ? 'ready' : 'spent'}`);
      const wait = Math.ceil(f.skillWait ?? 0);
      put(skill, `✦ ${SKILLS[skillOf(f).id].name} ${wait ? `in ${wait}` : 'ready'}`);
      skill.classList.toggle('ll-spent', wait > 0);
      ability.classList.toggle('ll-spent', ship.charge <= 0);
      if (sayFor > 0 && (sayFor -= dt) <= 0) put(say, '');
      let line = f.need && !f.gateOpen ? f.need : '';
      if (teaching) {
        for (const [id, , , done] of TEACH) if (done(f)) taught.add(id);
        line = TEACH.find(([id, , when]) => !taught.has(id) && when(f))?.[1] ?? line;
      }
      put(teach, line);
      drawMap(f);
    },
  };
}
