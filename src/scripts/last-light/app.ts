/** The loop and the screen switcher. The run's phase says which screen; sim/ does the thinking. */
import { createEffects } from './audio/effects';
import { HOURS } from './data/hours';
import { PERSON } from './data/people';
import { canLight, STARS, unlockedCards, unlockedFrames } from './data/sky';
import { load, store, type Save, type Settings } from './save';
import { botInput } from './sim/bot';
import { CARD } from './sim/cards';
import { choose, createFlight, DT, resultOf, step } from './sim/flight';
import { answer, enter, finish, flightFor, leave, newRun, pick, shuffle } from './sim/run';
import type { Run } from './sim/run-types';
import type { Flight, FlightGear, FlightSpec, Input } from './sim/types';
import { forgeScreen } from './ui/forge';
import { createHud } from './ui/hud';
import { createInput } from './ui/input';
import { createMap } from './ui/map';
import { overScreen } from './ui/over';
import { pauseScreen } from './ui/pause';
import { giftScreen, pickScreen, tookIt } from './ui/pick';
import { signalScreen } from './ui/signal';
import { skyScreen } from './ui/sky';
import { startScreen } from './ui/start';
import { createJuice, type Juice } from './view/juice';
import { drawPlain } from './view/plain';

/** Seconds the last moment of a flight stays on screen before the next one. */
const LINGER = { usual: 1.4, boss: 3.2, engine: 6 };
const IDLE: Input = { left: false, right: false, thrust: false, ability: false, skill: false };

/** Starts the game in `root` and returns what stops it. */
export function startLastLight(root: HTMLElement): () => void {
  const find = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const stage = find('[data-stage]'), canvas = find<HTMLCanvasElement>('[data-canvas]'), pen = canvas.getContext('2d')!;
  const back = find<HTMLCanvasElement>('[data-back]');
  const hudBox = find('[data-hud]'), touchBox = find('[data-touch-controls]'), screenBox = find('[data-screen]');
  const abort = new AbortController(), { signal } = abort;

  const save: Save = load();
  let run: Run | null = save.run;
  let porch = true;                                  // the start screen, whatever the run is doing
  let panel: 'pause' | 'settings' | null = null;
  let sky = false, star = '';                         // the night sky, and the star being read
  let hour = Math.min(HOURS.length - 1, save.hour), turned = false; // the hour to fly next; whether the last run won a new one
  let flight: Flight | null = null, free = false;    // `free` is a test flight that belongs to no run
  let linger = 0, acc = 0, before = 0, frame = 0, bot = false, w = 0, hgt = 0, wantFocus: string | null = null;
  const prev = { x: 0, y: 0, angle: 0 };
  const sound = createEffects({ volume: () => save.settings.effects });
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let juice: Juice | undefined;              // one per flight

  // The 3D picture comes in its own file. Until it is here, or where it can't run, the plain one does.
  let stage3: ReturnType<typeof import('./view/three/stage.js').createStage> | null = null, gone = false, since = 0;
  const ask = new URLSearchParams(location.search), plain = ask.has('plain');
  const level = () => { const q = save.settings.quality; return ask.get('look') ?? (q !== 'auto' && q !== 'flat' ? q : window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 700 ? 'medium' : 'high'); };
  const flat = () => save.settings.quality === 'flat';
  /** Takes up the picture chosen in settings. */
  const look = () => { stage.classList.toggle('ll-deep', !!stage3 && !flat()); if (!flat()) stage3?.aim(level()); };
  if (!plain) import('./view/three/stage.js').then(({ createStage }) => {
    if (gone) return;
    stage3 = createStage(back, { level: level(), still: () => still.matches });
    look();
    resize();
  }).catch(() => { stage3 = null; });

  const unlocked = () => unlockedCards(save.lit);
  const learn = (id: string) => { if (!save.seen.includes(id)) { save.seen.push(id); store(save); } };
  const canBuy = () => STARS.some((q) => canLight(save.lit, q.id) && q.cost <= save.starlight);
  const flying = () => !!flight && !porch;
  const playing = () => flying() && !panel && !flight?.gift;

  /** Takes the new run, and saves it if this is somewhere you could come back to. */
  function keep(next: Run) {
    const before = run;
    run = next;
    if (next.phase.at === 'flying') return;
    if (next.phase.at === 'over' && before?.phase.at !== 'over') {
      save.starlight += next.stars;
      save.runs++;
      turned = next.phase.won && next.hour === save.hour && save.hour < HOURS.length;
      if (turned) { save.hour++; hour = Math.min(HOURS.length - 1, save.hour); }
    }
    for (const id of next.home) if (!save.people.includes(id)) save.people.push(id);
    save.run = next; // a finished run stays too: the next one takes its echo
    store(save);
  }
  function go(next: Run) {
    keep(next);
    porch = sky = false;
    panel = null;
    wantFocus = next.phase.at === 'pick' ? 'cards' : null;
    if (next.phase.at === 'flying') { const f = flightFor(next, unlocked()); begin(f.spec, f.gear); } else { flight = null; render(); }
  }
  function begin(spec: FlightSpec, gear: FlightGear, test = false) {
    flight = createFlight(spec, { ...gear, style: gear.style ?? save.settings.fly });
    juice = createJuice({ shake: () => save.settings.shake && !still.matches });
    free = test;
    if (test) { porch = false; panel = null; }
    linger = spec.kind === 'engine' ? LINGER.engine : spec.kind === 'boss' ? LINGER.boss : LINGER.usual;
    acc = 0;
    Object.assign(prev, { x: flight.ship.x, y: flight.ship.y, angle: flight.ship.angle });
    input.clear();
    hudBox.style.opacity = '';
    hud.start(flight);
    render();
    (document.activeElement as HTMLElement | null)?.blur?.();
    settle(true);
  }
  function land() {
    if (!flight || free || !run || run.phase.at !== 'flying') return;
    const next = finish(run, resultOf(flight), unlocked());
    flight = null;
    input.clear();
    go(next);
  }
  function startRun() {
    map.reset();
    // A run left behind still pays what it had caught.
    if (save.run && save.run.phase.at !== 'over') save.starlight += save.run.stars;
    const echo = save.run?.echo ?? null; // the last failed flight, for the Echo to fly again
    const ships = unlockedFrames(save.lit), frame = ships.includes(save.frame) ? save.frame : ships[0];
    const next = newRun({ seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, difficulty: save.settings.gentle ? 'cadet' : 'pilot', hour, frame, coPilot: save.coPilot, perks: save.lit, unlocked: unlocked() });
    go({ ...next, echo });
  }
  function toPorch() {
    porch = true;
    sky = false;
    panel = null;
    flight = null;
    run = save.run;
    render();
  }
  function toSky() { sky = true; star = ''; wantFocus = 'light'; render(); }
  function light(id: string) {
    const q = STARS.find((t) => t.id === id)!;
    if (!canLight(save.lit, id) || q.cost > save.starlight) return;
    save.starlight -= q.cost;
    save.lit.push(id);
    if (q.frame) save.frame = q.frame;
    sound.chime();
    star = '';
    store(save);
    render();
  }
  function setPanel(next: typeof panel) {
    panel = next;
    input.clear();
    acc = 0;
    wantFocus = next ? 'resume' : null;
    render();
  }
  const pause = () => { if (playing()) setPanel('pause'); };
  const toggle = () => { if (panel) setPanel(null); else pause(); };
  function change(settings: Settings) {
    save.settings = settings;
    look();
    store(save);
    if (flight) flight.style = settings.fly; // may be changed in the middle of a flight
    input.layout(settings.touch);
    render();
  }

  const input = createInput({ signal, root, touch: touchBox, playing, pause, toggle });
  input.layout(save.settings.touch);
  const hud = createHud(hudBox, { pause, names: (id) => PERSON[id]?.name ?? id, last: (id) => PERSON[id]?.last ?? '', knows: (id) => save.seen.includes(id), learn, touch: () => input.isTouch() });
  const map = createMap({
    run: () => run!,
    go: (lane) => { go(enter(run!, lane, unlocked())); },
    redraw: () => render(),
    focus: (key) => { wantFocus = key; },
    menu: () => setPanel('settings'),
  });
  function current(): HTMLElement | null {
    if (panel) {
      const quit = panel === 'pause' ? { label: 'Quit to the chart', run: () => { flight = null; if (free) { toPorch(); return; } panel = null; run = save.run; render(); } } : null;
      return pauseScreen({ title: panel === 'pause' ? 'Paused' : 'Settings', settings: save.settings, change, resume: () => setPanel(null), quit, home: porch ? null : toPorch, cards: porch ? null : flight?.cards ?? run?.cards ?? null });
    }
    if (sky) return skyScreen({ save, chosen: star, choose: (id) => { star = id; render(); }, light, back: () => { sky = false; render(); } });
    if (porch) return startScreen({
      save, hour, setHour: (n) => { hour = Math.max(0, Math.min(HOURS.length - 1, save.hour, n)); render(); }, board: (id) => { save.frame = id; store(save); render(); }, ride: (id) => { save.coPilot = id; store(save); render(); },
      play: startRun, carryOn: () => { if (save.run) { map.reset(); go(save.run); } }, sky: toSky, settings: () => setPanel('settings'),
    });
    if (flight?.gift) {
      const f = flight, gift = flight.gift, who = f.ship.aboard[f.ship.aboard.length - 1];
      return giftScreen({ who: PERSON[who]?.name ?? who, gift, cards: f.cards, take: (i) => { const line = tookIt(f.cards, gift[i]); choose(f, i); input.clear(); sound.chime(); render(); hud.message(line, 2.5); (document.activeElement as HTMLElement | null)?.blur?.(); } });
    }
    if (flight || !run) return null;
    switch (run.phase.at) {
      case 'map': return map.screen();
      case 'pick': return pickScreen({ run, take: (i) => { sound.chime(); go(pick(run!, i)); }, shuffle: () => go(shuffle(run!, unlocked())) });
      case 'forge': return forgeScreen({ run, unlocked: unlocked(), set: (next) => { if (next !== run) sound.chime(); keep(next); render(); }, leave: () => go(leave(run!)) });
      case 'signal': return signalScreen({ run, unlocked: unlocked(), answer: (c) => go(answer(run!, c, unlocked())) });
      case 'over': return overScreen({ run, hour: save.hour, turned, starlight: save.starlight, canBuy: canBuy(), again: startRun, sky: toSky, home: toPorch });
      default: return map.screen();
    }
  }

  let shown = '';
  function render() {
    const active = document.activeElement as HTMLElement | null, had = !!active && root.contains(active);
    const key = wantFocus ?? (had ? active.dataset.key : undefined), scroll = screenBox.scrollTop;
    const next = current(), name = next?.getAttribute('aria-label') ?? '';
    screenBox.replaceChildren(...(next ? [next] : []));
    screenBox.hidden = !next;
    screenBox.scrollTop = name === shown ? scroll : 0;
    const changed = name !== shown;
    shown = name;
    wantFocus = null;
    hudBox.hidden = !flight || porch;
    if (!playing()) sound.quiet(); // paused, in a menu, or on the porch
    stage.dataset.mode = porch ? 'porch' : flight ? 'flight' : 'menu';
    resize();
    if (changed) settle();
    if (next && (key || had)) {
      const usable = (el: HTMLElement | null) => (el && !(el as HTMLButtonElement).disabled ? el : null);
      const target = usable(key ? next.querySelector<HTMLElement>(`[data-key="${key}"]`) : null)
        ?? (changed || had ? usable(next.querySelector<HTMLElement>('.ll-main')) ?? next.querySelector<HTMLElement>('button:not(:disabled)') : null);
      target?.focus({ preventScroll: true });
    }
  }

  /** Brings the screen up under the signs, or to the very top when they are put away. */
  function settle(flight = false) {
    if (document.documentElement.classList.contains('ll-full')) window.scrollTo({ top: stage.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
    else if (flight || stage.dataset.mode !== 'porch') root.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  /** Fills what it may of the window, like the old game: tall on an upright phone. */
  function resize() {
    const vw = window.innerWidth, vh = window.visualViewport?.height ?? window.innerHeight, width = stage.clientWidth;
    const portrait = vh > vw * 1.1, short = !portrait && vh <= 500, away = stage.dataset.mode !== 'porch';
    const height = Math.round(portrait ? Math.min(width * 1.45, vh * 0.78) : short ? vh * (away ? 1 : 0.74) : Math.min(width * 0.62, vh * (away ? 0.86 : 0.74)));
    // A phone on its side has no room for the site's signs while you play.
    document.documentElement.classList.toggle('ll-full', short && away);
    if (stage.style.height !== `${height}px`) stage.style.height = `${height}px`;
    touchBox.hidden = !flight || porch || !!panel || !!flight.gift || !input.isTouch();
    stage.classList.toggle('ll-touching', input.isTouch());
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width !== w || height !== hgt || canvas.width !== Math.round(width * dpr)) {
      w = width;
      hgt = height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    stage3?.resize(w, hgt);
    draw(1);
  }

  function draw(alpha: number) {
    if (stage3 && !stage3.lost && !flat()) {
      if (flight && !porch) { stage3.flight(flight, prev, alpha, juice, pen); return; }
      pen.clearRect(0, 0, w, hgt);
      const act = porch || !run ? 0 : run.act;
      stage3.menu({ act, hour: porch ? hour : run?.hour ?? hour, frame: porch ? save.frame : run?.frame ?? save.frame, cards: porch || !run ? {} : run.cards, mode: porch ? 'porch' : 'menu' }, since);
      return;
    }
    if (flight && !porch) { drawPlain(pen, flight, prev, alpha, w, hgt, juice); return; }
    pen.fillStyle = '#07040F';
    pen.fillRect(0, 0, w, hgt);
    pen.fillStyle = '#5B2BA8';
    for (let i = 1; i < 90; i++) pen.fillRect((i * 137.5) % w, (i * i * 53.7) % hgt, 2, 2);
  }

  /** One step of the sim, and everything it had to say. */
  function advance(keys: Input) {
    if (!flight) return;
    prev.x = flight.ship.x;
    prev.y = flight.ship.y;
    prev.angle = flight.ship.angle;
    step(flight, bot ? botInput(flight, true) : keys);
    for (const e of flight.events.splice(0)) {
      hud.on(e, flight);
      sound.on(e, flight);
      juice?.on(e, flight);
    }
  }
  const over = () => !!flight && (flight.state === 'won' || flight.state === 'lost');

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, before ? (now - before) / 1000 : 0);
    before = now;
    const keys = input.read();
    since += dt;
    if (!flying() && stage3 && !document.hidden) { draw(1); stage3.pace(dt); }
    if (!playing() || !flight) return;
    juice?.update(dt, flight);
    if (!over()) {
      acc += (juice?.hold(dt) ?? dt) * (save.settings.slow ? 0.8 : 1); // a hit holds the sim, not the picture
      while (acc >= DT && !over()) {
        advance(keys);
        acc -= DT;
        if (keys.ability || keys.skill) { input.used(); keys.ability = keys.skill = false; }
      }
    } else if ((linger -= dt) <= 0 && !free) { land(); return; }
    hud.update(flight, dt);
    if (input.isTouch()) { const b = hud.buttons(flight), t = hudBox.dataset.teach; input.dress('ability', b.dash.id, b.dash.back, t === 'dash'); input.dress('skill', b.skill.id, b.skill.back, t === 'skill'); }
    hudBox.style.opacity = flight.spec.kind === 'engine' && flight.state === 'won' ? '0' : '';
    if (flight.gift) { wantFocus = 'cards'; render(); return; }
    sound.update(flight, dt);
    draw(over() ? 1 : acc / DT);
    stage3?.pace(dt);
  }

  // Sound may only start from a gesture; some phones count the release, not the press.
  for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) root.addEventListener(type, () => sound.unlock(), { signal, capture: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.quiet(); } }, { signal });
  window.matchMedia('(orientation: portrait)').addEventListener('change', () => { if (input.isTouch()) pause(); resize(); }, { signal });
  window.addEventListener('resize', resize, { signal });
  window.visualViewport?.addEventListener('resize', resize, { signal });
  root.addEventListener('pointerdown', () => { if (flying() && touchBox.hidden && input.isTouch()) resize(); }, { signal });
  const width = new ResizeObserver(() => { if (stage.clientWidth !== w) resize(); });
  width.observe(stage);

  if (import.meta.env.DEV) {
    (window as unknown as { __light?: unknown }).__light = {
      start: (spec: FlightSpec, gear: FlightGear) => begin(spec, gear, true),
      tick(n: number, keys: Partial<Input> = {}) {
        for (let i = 0; i < n && flight && !over(); i++) { advance({ ...IDLE, ...keys }); juice?.update(DT, flight); } // no hit-stop here
        if (!flight) return;
        hud.update(flight, n * DT);
        if (over() && !free) land(); else if (flight.gift) { wantFocus = 'cards'; render(); } else draw(1);
      },
      bot: (on: boolean) => { bot = on; },
      draw: () => draw(1),
      get deep() { return stage3?.stats(); },
      choose: (i: number) => { if (flight) choose(flight, i); render(); },
      get save() { return save; },
      get flight() { return flight; },
      get run() { return run; },
      go,
    };
  }

  render();
  frame = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(frame);
    abort.abort();
    width.disconnect();
    sound.dispose();
    gone = true;
    stage3?.dispose();
    stage3 = null;
    document.documentElement.classList.remove('ll-full');
    hudBox.replaceChildren();
    touchBox.replaceChildren();
    screenBox.replaceChildren();
    if (import.meta.env.DEV) delete (window as unknown as { __light?: unknown }).__light;
  };
}
