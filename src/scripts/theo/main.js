/** Theo's room: puts the light, the furniture, the cat and your hand together. */
import * as T from './three.js';
import { lightAt, moonPhase, townHour, townTime } from './light.js';
import { skyDate, skyNow } from '../sky/visitor-clock';
import { visitorClock } from './garden.js';
import { FLOOR, buildRoom, softRamp } from './room.js';
import { collectObstacles, resolvePoint } from './nav.js';
import { makeTheo } from './theo-rig.js';
import { makeMind } from './theo-mind.js';
import { makeBox, makeMug, makeString, makeTreats, makeYarn } from './toys.js';
import { makeBowl } from './bowl.js';
import { makeDish } from './dish.js';
import { makeDreams, DREAMS } from './dreams.js';
import { makeHats } from './hats.js';
import { NEEDS, makeNeeds } from './needs.js';
import { makeNook } from './nook.js';
import { makeVinyl } from './vinyl.js';
import { makeTrinkets } from './trinkets.js';
import { makeMusic } from './music.js';
import { makeSound } from './sound.js';
import { makePost } from './post.js';
import { makeWeather } from './weather.js';
import { makeVacuum } from './vacuum.js';
import { makePhotos, photoFrame } from './photo.js';
import { think } from './words.js';
import { makeBrain } from './brain.js';
import { BRAIN, SIZE } from './brain-file.js';
import { makePanels, makeShelf, makeVolumes } from './controls.js';
import { SERIES } from './figures.js';
import { makeInside } from './inside.js';
import { makeTaste } from './taste.js';
import { makeMemory } from './memory.js';
import { makeFocus, formatFocus } from './focus.js';
import { around, parse } from './theo-plan.js';
import { clamp, ease, lerp, rnd, pick } from './util.js';
import { CAMERA_PRESETS, computeSafeRegion, createCameraState, orbitCamera, panFreeCamera, resetFollowOrbit, stepCameraFraming, syncFreeFromCurrent, zoomCamera } from './camera-frame.js';

const $ = (id) => document.getElementById(id), V = (...a) => new T.Vector3(...a);
const phone = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('room'), stage = $('stage');
let gl;
try { gl = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' }); } catch { $('sorry').hidden = false; throw new Error('no WebGL'); }
const soft = (() => {
  try {
    const ctx = gl.getContext(), ext = ctx.getExtension('WEBGL_debug_renderer_info');
    return !!(ext && /SwiftShader|llvmpipe|Software|Basic Render/i.test(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
  } catch { return false; }
})();
gl.shadowMap.enabled = !soft; gl.toneMapping = T.NoToneMapping;

const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 120), ramp = softRamp(), sound = makeSound();
scene.background = new T.Color(0x0b1230);
const room = buildRoom(ramp, skyDate()); scene.add(room.group, cam);
const vinyl = makeVinyl(gl), cat = makeTheo({ ramp, env: vinyl.env, detail: soft ? 0.75 : phone ? 0.8 : 1.15, shells: soft ? 12 : phone ? 14 : 24 }); room.group.add(cat.root);
const mug = makeMug(room, sound), box = makeBox(room, sound), string = makeString(room, sound), yarn = makeYarn(room, sound), treats = makeTreats(room, sound), nook = makeNook(room), shelf = makeTrinkets(room, sound, vinyl), bowl = makeBowl(room, sound, vinyl), dish = makeDish(room, sound, vinyl), weather = makeWeather(room, sound, { still }), vacuum = makeVacuum(room, sound, vinyl), music = makeMusic(sound), post = makePost(gl, { samples: soft ? 0 : 4 }), photos = makePhotos(room, { shoot });
const shade = room.contact(0, 0, 1.1, 1.5, 0.5, 0.052);
const PAW_BONES = ['pawFL', 'pawFR', 'pawHL', 'pawHR'];
const pawShades = PAW_BONES.map(() => room.contact(0, 0, 0.24, 0.24, 0, 0.054));
let smudgeCooldown = 0;
// Somebody small who glows in the dark, somewhere different every day.
let dishReminded = false;
vinyl.load('hop', 'lo').then((m) => { m.scale.setScalar(0.34); room.glow.add(m); setBound('glow', room.glow); }).catch(() => { /* gone out */ });
const fill = new T.PointLight(0xfff0dc, 0, 3.4, 1.2); fill.position.set(0.7, 0.8, -0.6); cam.add(fill);
const env = { music, weather, beam: null, night: 0, bird: null, visitor: null, lastCatFamiliar: false, onWitnessCat: () => bird.recordCatWitness(), onPreferRecord: (side) => { while (music.side !== side) music.flip(); nook.show(music.side); showMusic(); }, smudge: (p) => room.addSmudge?.(p), pointer: null, close: 0, focus: 0, focusing: false, still, purr: 0, grabbed: 0, idle: 0, rustle: room.rustle, glow: V().copy(room.glow.position).add(V(0, 0.15, 0)), lamp: () => pullLamp(), hop: () => { hop = 1; sound.play('squeak'); }, emptyDish: () => { if (!dishReminded) { dishReminded = true; note('His food bowl is empty. Tap the red dish to fill it.'); } } };

// ---- his thoughts, on a slip of paper by his head
const slip = $('say'); let slipT = 0, slipW = 0, slipH = 0;
function measureSlip() { slipW = slip.offsetWidth / 2 + 10; slipH = slip.offsetHeight; }
/** Over his head, clear of the buttons. Uses the open center gap between corner controls on short screens. */
function placeSlip() {
  if (!slipW) measureSlip();
  const w = slipW, tall = slipH, py = (dy) => { head.copy(cat.head); head.y += dy; head.project(cam); return (0.5 - head.y * 0.5) * H; };
  const sTop = safeRegion.top, sBot = safeRegion.bottom;
  const chin = py(-0.7), top = py(0.62), x = clamp((head.x * 0.5 + 0.5) * W, w, Math.max(w, W - w));
  const stageR = stage.getBoundingClientRect();
  const homeEl = $('home'), grpEl = document.querySelector('#top .group'), pillEl = $('focus-pill'), camPillEl = $('cam-pill');
  const homeRight = homeEl ? homeEl.getBoundingClientRect().right - stageR.left + 8 : 0;
  const grpLeft = grpEl ? grpEl.getBoundingClientRect().left - stageR.left - 8 : W;
  const pillActive = (pillEl && !pillEl.hidden) || (camPillEl && !camPillEl.hidden);
  const inCenterGap = !pillActive && (x - w >= homeRight) && (x + w <= grpLeft);
  const minTop = inCenterGap ? tall + 14 : sTop + tall;
  const under = top < (inCenterGap ? tall * 0.65 : minTop + 4) && chin + tall < sBot - 4;
  const maxY = shelf.held || shelf.opening ? Math.max(H * 0.25, minTop) : sBot;
  const y = under ? clamp(chin + tall + 12, minTop, maxY) : clamp(top, minTop, Math.max(minTop, maxY));
  slip.classList.toggle('under', under); slip.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(-1.5deg)`;
}
const say = (line, dream) => { slip.textContent = line; slip.classList.toggle('dream', !!dream); measureSlip(); placeSlip(); slip.classList.add('on'); slipT = 2.4 + line.length * 0.05; };
const taste = makeTaste(Number(BRAIN.split('-')[1]) || 2), inside = makeInside({ taste, opened: () => { $('brain-pop').hidden = true; $('brain-open').setAttribute('aria-expanded', 'false'); }, wake: () => { if (brain.state === 'off') wakeBrain(); }, onNextDream: () => { hear(); nextDream(); }, onWearHat: (id) => { hear(); dream.put(id); hats.wear(id); syncHatUi(); inside.refreshDream?.(); note(id ? `The day he wanted to ${DREAMS[id].goal}` : 'Just Theo'); }, onTrick: () => { hear(); mind.trick(); } }), brain = makeBrain({ dull: taste.dull, tell: inside.tell, observing: () => !$('inside').hidden }), hours = () => { const h = townTime(shown()).hour; return h < 5 || h > 20 ? 'night' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : 'evening'; };
const can = () => ({ ...around({ box: box.here && box.landed, bird: !!env.bird, glowLow: room.glow.position.y < 1.2, yarn: !yarn.held && !yarn.carried, crumb: true }), feels: needs.v.rest > 0.7 ? 'tired' : needs.v.play > 0.75 ? 'wild' : null });
// What he is short of, and what he secretly wants to be today (needs.js, dreams.js). Kept in this browser between visits.
const recall = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* he forgets */ } };
const today = () => { const d = townTime(skyDate()); return Math.floor(Date.UTC(d.year, d.month - 1, d.day) / 864e5); };
const wasLike = recall('theo-needs'), needs = makeNeeds(wasLike);
function syncHatUi(s = dream) {
  const has = s.won.length > 0, wearing = !!s.wear;
  $('hat').hidden = !has;
  const tBtn = document.querySelector('#reach [data-tap="trick"]');
  if (tBtn) tBtn.hidden = !wearing;
}
const dream = makeDreams(recall('theo-dreams'), today(), (s) => {
  store('theo-dreams', s);
  syncHatUi(s);
  const goal = DREAMS[s.id]?.goal ?? '', done = !s.replay && s.won.includes(s.id), foundCount = done ? (DREAMS[s.id]?.clues.length ?? 4) : (s.found[s.id]?.length ?? 0);
  room.writeDreamNote(goal, foundCount, done);
});
const syncDreamNote = () => room.writeDreamNote(dream.it.goal, dream.found.length, dream.done);
const hats = makeHats(cat, room, sound, vinyl); if (dream.wear) hats.wear(dream.wear, false); brain.dream = dream.it.goal; syncHatUi(); syncDreamNote();
document.fonts?.ready?.then(() => { room.writeDreamNote(' ', 0, false); syncDreamNote(); });
function nextDream() { dream.another(); brain.dream = dream.it.goal; syncDreamNote(); syncHatUi(); inside.refreshDream?.(); note(`Next dream: ${dream.it.goal}`); }
// Somebody tops his bowls up after a few hours. Until then they are how you left them.
if (wasLike?.bowls && Date.now() - wasLike.at < 3 * 3600000) [dish.level, bowl.level] = wasLike.bowls;
const saveNeeds = () => store('theo-needs', { ...needs.save, bowls: [+dish.level.toFixed(2), +bowl.level.toFixed(2)] });
/** What his brain could have done about it, among the things it was taught to want. */
const FIT = { rest: ['nap', 'loaf'], food: ['eat'], water: ['drink'], play: ['yarn', 'zoom', 'tail', 'mug', 'box'], company: ['glass', 'gift', 'love'], comfort: ['wash', 'biscuits', 'scratch', 'loaf'], wonder: ['window', 'plant', 'sill', 'vibe', 'press', 'ghost'], safe: ['box', 'high', 'loaf'] };
const now_ = () => ({ time: hours(), mood: mind.mood, body: needs.body, fit: needs.v[needs.most] > 0.6 ? FIT[needs.most] : null, lesson: dream.done || needs.tired > 0.5 ? null : dream.lesson }), met = {}, THING = { mugAgain: 'mug', box: 'box', bird: 'bird', glow: 'glow' };
/** What he thinks, in his own words if he has a brain and it is quick enough, or else in mine. */
async function speak(kind, line, mine = true) {
  if (line) { say(line); inside.tell('said', { text: line, own: mine }); return; }
  const thing = THING[kind]; if (thing && !brain.names[thing] && (met[thing] = (met[thing] ?? 0) + 1) > (thing === 'mug' ? 0 : 1)) { const named = await brain.name(thing); if (named) { say(named); inside.tell('said', { text: named, own: true, about: `that’s what he has decided to call ${{ mug: 'the mug', box: 'the box', bird: 'the bird', glow: 'the glowing man' }[thing]}` }); return; } }
  const own = await brain.think(kind, now_()), words = own ?? (kind === 'try' ? pick(dream.it.flop) : think(kind)); if (words && (kind !== 'dream' || mind.asleep)) { say(words, kind === 'dream'); inside.tell('said', { text: words, own: !!own, about: brain.happened(kind)?.replace(/^theo\b/, 'he').replace(/\btheo\b/g, 'Theo').replace(/\bthe human\b/g, 'you').replace('you is', 'you are').replace('you has', 'you have') }); }
}
const memory = makeMemory();
const mind = makeMind({ cat, mug, box, string, yarn, treats, shelf, bowl, dish, needs, dream, hats, vacuum, sound, cam, env, speak, memory, brain: { get on() { return brain.state === 'on'; }, full: BRAIN !== 'brain-2', state: () => brain.state, invalidate: () => brain.invalidate(), remember: brain.remember, prepare: (k) => brain.prepare(k, now_()), ponder: () => { brain.ponder(now_(), can()); }, takeWish: () => (brain.state === 'on' && Math.random() < 0.1 && taste.encore(can())) || brain.takeWish(), holdWish: brain.holdWish }, show: (plan) => write(plan, true), tell: inside.tell, onNextDream: nextDream });

// ---- time of day
let shift = 0, shiftTo = 0, L = null, lit = -1, lampSet = null, lamp = 0, auto = 0;
const real = skyDate, shown = () => new Date(skyNow() + shift);
function beamSpot() {
  if (L.day < 0.35 || L.moon || L.grey > 0.55) return null;
  const tries = []; const [dx, dy, dz] = L.dir, b = room.windows.back, l = room.windows.left;
  for (let y = 1.4; y < 3.6; y += 0.2) { const s = y / dy; if (dz < -0.08) tries.push([(b.x0 + b.x1) / 2 - dx * s, -2.7 - dz * s]); if (dx < -0.08) tries.push([-3.9 - dx * s, (l.z0 + l.z1) / 2 - dz * s]); }
  const ok = tries.filter(([x, z]) => x > FLOOR.x[0] + 0.3 && x < 1.7 && z > -0.5 && z < 2.4); if (!ok.length) return null;
  ok.sort((p, q) => Math.hypot(p[0], p[1] - 1.1) - Math.hypot(q[0], q[1] - 1.1)); return { x: ok[0][0], z: ok[0][1] };
}
function relight() {
  const d = shown(); L = weather.dress(lightAt(d)); L.phase = moonPhase(d);
  auto = L.lamp; L.lamp = lamp; if (lampSet !== null && lampSet > auto) L.lamp = lamp;
  env.beam = beamSpot(); env.night = L.night; room.relight(L, env.beam);
  cat.light = clamp(Math.max(L.day, lamp * 0.62), 0.22); cat.dark = clamp(1 - Math.max(L.day, lamp * 0.9)); cat.skin.uRim.value.setRGB(...L.rim).lerp(new T.Color(1, 0.62, 0.32), lamp * 0.45); cat.skin.uRimAmt.value = lerp(0.65, 0.84, L.night); cat.skin.uSun.value.set(...L.dir); if (lamp > 0.5) cat.skin.uSun.value.lerp(V(0.75, 0.5, -0.45), 0.6).normalize();
  post.last.uniforms.night.value = L.night;
}
const clockText = (d) => d.toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
const HOURS = [7.9, 10, 13, 17.1, 18.1, 21.5]; let peek = -1;
const focusTimer = makeFocus();
let selectedFocusMode = '25', focusEnd = 0, lastClockSec = -1, focusBell = 0;
const focusLabel = (mode = selectedFocusMode) => (mode === 'untimed' ? 'Start quiet company' : `Work for ${mode} minutes`);
function syncFocusChips() {
  for (const b of document.querySelectorAll('#focus-modes [data-focus]')) b.setAttribute('aria-pressed', b.dataset.focus === selectedFocusMode);
  if (!focusTimer.snapshot().active) $('focus-btn').textContent = focusLabel(selectedFocusMode);
}
for (const b of document.querySelectorAll('#focus-modes [data-focus]')) {
  b.addEventListener('click', () => { hear(); sound.play('click'); selectedFocusMode = b.dataset.focus; syncFocusChips(); });
}
function startFocus(mode = selectedFocusMode) {
  selectedFocusMode = mode;
  const snap = focusTimer.start(mode);
  focusEnd = snap.deadlineMs; lastClockSec = -1; env.focusing = true;
  // The room stands still in a hidden tab, so the end of the work has a clock of its own.
  clearTimeout(focusBell); if (focusEnd) focusBell = setTimeout(reconcileFocus, focusEnd - Date.now() + 50);
  room.setFocusTarget(snap.mode === 'untimed' ? null : Number(snap.mode), shown());
  $('focus-pill').hidden = false; $('focus-time').textContent = formatFocus(snap);
  $('focus-btn').textContent = 'Stop timer';
  $('clock-status').textContent = snap.mode === 'untimed' ? 'Theo is keeping quiet company with no timer.' : 'Theo is keeping quiet company until time is up.';
  syncFocusChips();
  syncCamUi();
  panels.shut(); speak('focus');
  note(snap.mode === 'untimed' ? 'Quiet company started.' : `Timer started: ${snap.mode} minutes.`);
}
function stopFocus(quiet = false) {
  focusTimer.stop(); clearTimeout(focusBell);
  focusEnd = 0; lastClockSec = -1; env.focusing = false;
  room.setFocusTarget(null); $('focus-pill').hidden = true;
  $('focus-btn').textContent = focusLabel(selectedFocusMode);
  $('clock-status').textContent = 'Start a quiet 25-minute timer while you work. Theo will keep you company and knock when it is done.';
  syncCamUi();
  if (!quiet) note('Timer stopped.');
}
function reconcileFocus() {
  const res = focusTimer.reconcile(Date.now());
  if (res.event === 'complete') {
    stopFocus(true);
    sound.ring();
    stage.classList.remove('quiet-done'); void stage.offsetWidth; stage.classList.add('quiet-done');
    note(`${res.durationMin} minutes done. Time to stretch.`);
    mind.breaktime();
    return res;
  }
  if (res.active) {
    focusEnd = res.deadlineMs;
    if (res.mode === 'untimed') {
      if (lastClockSec !== -2) { lastClockSec = -2; $('focus-time').textContent = 'Quiet'; }
    } else {
      const sec = Math.ceil(res.remainingMs / 1000);
      if (sec !== lastClockSec) { lastClockSec = sec; $('focus-time').textContent = formatFocus(res); }
    }
  }
  return res;
}
function turnClock() {
  sound.play('click'); const now = real(); const t = townTime(now), h = t.hour + t.minute / 60;
  if (peek < 0) peek = HOURS.findIndex((x) => x > h + 0.7), peek = peek < 0 ? 0 : peek, turnClock.first = peek;
  else { peek = (peek + 1) % HOURS.length; if (peek === turnClock.first) peek = -1; }
  if (peek < 0) { shiftTo = 0; note(`${clockText(now)}. That’s really now.`); } else { shiftTo = townHour(now, HOURS[peek]) - now; if (shiftTo < shift - 3600000) shift = shiftTo - 1; note(`Pretend it’s ${clockText(new Date(now.valueOf() + shiftTo))}`); }
  if (focusEnd > 0) room.setFocusTarget(Math.max(0.1, (focusEnd - Date.now()) / 60_000), new Date(skyNow() + shiftTo));
}
function changeSky() { sound.play('tok'); note(weather.turn()); }
const tip = $('note'); let tipT = 0; const note = (s) => { tip.textContent = s; tip.classList.add('on'); tipT = 3; };

// ---- the camera
let W = 1, H = 1, aspect = 1, scale = 1; const drift = { x: 0, y: 0 }, camState = createCameraState(), prevCatPos = V(), catVel = { x: 0, z: 0 }, pawTmp = V(), feetTmp = V();
const eye = camState.eye, look = camState.look;
let camPreset = 'default', safeRegion = computeSafeRegion({ width: 1280, height: 720 });
let quality = 1, bufW = 0, bufH = 0, needSize = false, hasPrevCat = false;
function measureSafeRegion() {
  const stageR = stage.getBoundingClientRect();
  const w = stageR.width || stage.clientWidth || 1, h = stageR.height || stage.clientHeight || 1;
  const rel = (id) => {
    const el = $(id);
    if (!el || el.hidden) return null;
    if (id === 'say' && !el.classList.contains('on')) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return null;
    if (!(id === 'dock' && el.classList.contains('idle')) && (cs.visibility === 'hidden' || cs.opacity === '0')) return null;
    const b = el.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return null;
    return { left: b.left - stageR.left, top: b.top - stageR.top, right: b.right - stageR.left, bottom: b.bottom - stageR.top, width: b.width, height: b.height };
  };
  safeRegion = computeSafeRegion({ width: w, height: h, topRect: rel('top'), dockRect: rel('dock'), sayRect: rel('say') });
  return safeRegion;
}
const CAM_LABELS = { default: 'Camera: Auto', follow: 'Camera: Follow Theo', free: 'Camera: Free look', room: 'Camera: Room', floor: 'Camera: Floor', chair: 'Camera: Chair' };
function syncCamUi() {
  for (const b of document.querySelectorAll('#cam-presets [data-cam]')) b.setAttribute('aria-pressed', b.dataset.cam === camPreset);
  const camOpen = $('cam-open'), camPill = $('cam-pill'), camPillText = $('cam-pill-text');
  if (camOpen) camOpen.classList.toggle('active-cam', camPreset === 'follow' || camPreset === 'free');
  if (camPill) {
    const focusShown = $('focus-pill') && !$('focus-pill').hidden;
    const showPill = (camPreset === 'follow' || camPreset === 'free') && !(W < 540 && focusShown);
    camPill.hidden = !showPill;
    if (showPill && camPillText) {
      camPillText.textContent = camPreset === 'follow' ? (W < 460 ? 'Locked' : 'Locked on Theo') : 'Back to Theo';
      camPill.setAttribute('aria-label', camPreset === 'follow' ? 'Unlock camera from Theo' : 'Return camera to Theo');
    }
  }
}
function setCamPreset(name, announce = true) {
  if (!CAMERA_PRESETS.includes(name)) return;
  if (name === 'free' && camPreset !== 'free') syncFreeFromCurrent(camState);
  camPreset = name;
  syncCamUi();
  if (announce) note(CAM_LABELS[name]);
}
for (const b of document.querySelectorAll('#cam-presets [data-cam]')) b.addEventListener('click', () => { hear(); sound.play('click'); setCamPreset(b.dataset.cam); });
$('cam-pill')?.addEventListener('click', () => { hear(); sound.play('click'); setCamPreset('default'); });
$('cam-reset')?.addEventListener('click', () => { hear(); sound.play('click'); resetFollowOrbit(camState); setCamPreset('default'); panels.close('cam-pop'); });
function size(force = false) {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1, pr = (soft ? 0.75 : Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.75)) * quality;
  const pw = Math.max(2, Math.round(w * pr)), ph = Math.max(2, Math.round(h * pr));
  if (!force && w === W && h === H && pw === bufW && ph === bufH) { measureSafeRegion(); return false; }
  W = w; H = h; bufW = pw; bufH = ph; aspect = W / H;
  gl.setPixelRatio(pr); gl.setSize(W, H, false); post.size(pw, ph); room.dustU.px.value = pr; slipW = 0;
  cam.aspect = aspect; cam.fov = aspect > 1.45 ? 30 : aspect > 1 ? lerp(35, 30, (aspect - 1) / 0.45) : lerp(41, 35, clamp((aspect - 0.45) / 0.55));
  cam.clearViewOffset(); cam.updateProjectionMatrix();
  measureSafeRegion();
  syncCamUi();
  return true;
}
function camera(dt, snap) {
  if (hasPrevCat && dt > 0.0005) {
    catVel.x = clamp((cat.pos.x - prevCatPos.x) / dt, -5, 5);
    catVel.z = clamp((cat.pos.z - prevCatPos.z) / dt, -5, 5);
  } else { catVel.x = 0; catVel.z = 0; }
  prevCatPos.copy(cat.pos); hasPrevCat = true;
  const pawBone = mind.name === 'mug' ? cat.bones?.pawFR : null;
  const paw = pawBone ? pawTmp.setFromMatrixPosition(pawBone.matrixWorld) : null;
  feetTmp.set(cat.pos.x, cat.pos.y + 0.06, cat.pos.z);
  const dragging = !!(P.down && (P.grab === 'box' || P.grab === 'yarn' || P.grab === 'held'));
  const speed = Math.max(cat.speed ?? 0, Math.hypot(catVel.x, catVel.z));
  stepCameraFraming(camState, {
    viewport: { width: W, height: H, aspect, fovDeg: cam.fov },
    safe: safeRegion,
    cat: { pos: cat.pos, head: cat.head, chest: cat.chest, feet: feetTmp, paw, vel: catVel, speed, pose: cat.pose, asleep: mind.asleep, inAir: cat.pose === 'air' },
    action: {
      kind: mind.name,
      close: !!env.close,
      engaged: mind.engaged,
      focus: env.focus,
      focusing: env.focusing,
      purr: env.purr,
      stringOn: string.on,
      pairPos: mind.name === 'mug' ? mug.group.position : null,
      jumpDest: mind.jumpTarget ?? null,
      visitorPos: mind.name === 'window' && env.bird ? env.bird : null,
    },
    interaction: { dragging, preset: camPreset, reducedMotion: still, drift },
  }, dt, snap);
  cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld();
}

// ---- the buttons along the bottom
const dock = $('dock'), DOCK_HIDE_SEC = 15; let dockIdle = 0, lastDockX = null, lastDockY = null;
function wakeDock() { dockIdle = 0; dock.classList.remove('idle'); }
function dockHeld() { return dock.matches(':hover') || dock.contains(document.activeElement) || !$('idea-pop').hidden; }
addEventListener('pointermove', (e) => { if (lastDockX !== e.clientX || lastDockY !== e.clientY) { lastDockX = e.clientX; lastDockY = e.clientY; wakeDock(); } }, { passive: true });
addEventListener('pointerdown', wakeDock, { passive: true });
addEventListener('keydown', wakeDock, { passive: true });
dock.addEventListener('focusin', wakeDock);
const wandB = $('string'), boxB = $('box'), treatB = $('treat'), waterB = $('water'), put = (b, s) => { b.lastElementChild.textContent = s; };
/** Where a button is, in the room, for anything that comes out of it. */
const from = (b) => { const q = b.getBoundingClientRect(); return cam.localToWorld(V((((q.left + q.width / 2) / W) * 2 - 1) * Math.tan((cam.fov * Math.PI) / 360) * 3 * aspect, (1 - ((q.top + q.height / 2) / H) * 2) * Math.tan((cam.fov * Math.PI) / 360) * 3, -3)); };
function toggleString() { hear(); if (string.on) { string.drop(); } else { string.target.set(cat.pos.x + 0.8, 0.5, clamp(cat.pos.z + 0.7, 0.8, 2.6)); string.pick(string.target); sound.play('jingle'); } used(); }
function giveBox() { hear(); sound.play('scuff'); if (box.here) { mind.noBox(); box.take(); } else { let x = cat.pos.y > 0.3 ? rnd(-0.6, 0.9) : cat.pos.x + (cat.pos.x > 0.3 ? -1.35 : 1.35); if (cat.pos.z > 4) x = 0; const q = resolvePoint(clamp(x, -1.4, 1.7), clamp(cat.pos.y > 0.3 ? 1.1 : cat.pos.z, 0.5, 1.8), 0.65, collectObstacles({ vacuum })); box.give(clamp(q.x, -1.8, 2.2), clamp(q.z, -0.4, 2.4)); mind.newBox(); } used(); }
function used() { wandB.setAttribute('aria-pressed', string.on); put(wandB, string.on ? 'Stop' : 'String'); boxB.setAttribute('aria-pressed', box.here); put(boxB, box.here ? 'Take it' : 'Box'); }
function pourWater() { hear(); if (bowl.level > 0.97) { note('It’s full to the top.'); mind.water(); return; } if (bowl.fill()) { sound.play('scuff'); mind.water(); } }
waterB.addEventListener('click', pourWater);
function pourFood() { hear(); if (dish.level > 0.95) { note('It’s heaped already.'); mind.dinner(); return; } if (dish.fill()) mind.dinner(); }
/** A tap on his bell tries on whatever he has earned. Nobody is told about this. */
function changeHat() { hear(); sound.play('jingle'); if (!dream.won.length) return; const id = dream.change(); hats.wear(id); syncHatUi(); inside.refreshDream?.(); note(id ? `The day he wanted to ${DREAMS[id].goal}` : 'Just Theo'); }
/** One biscuit, thrown more or less at him. */
function giveTreat() {
  hear(); const at = from(treatB), a = rnd(-1.2, 1.2) + Math.atan2(cam.position.x - cat.pos.x, 3), high = cat.pos.y > 0.3, d = rnd(0.7, 1.4);
  const q = resolvePoint(clamp((high ? 0.3 : cat.pos.x) + Math.sin(a) * d, -1.9, 2.6), clamp((high ? 0.6 : Math.min(cat.pos.z, 3)) + Math.cos(a) * d, 0.2, 2.9), 0.28, collectObstacles({ box, vacuum }));
  if (!treats.toss(at, q.x, q.z)) { note('That’s plenty for now.'); return; } mind.treat();
}
treatB.addEventListener('click', giveTreat);
wandB.addEventListener('click', toggleString); boxB.addEventListener('click', giveBox);
const soundB = $('sound'); let quiet = false; try { quiet = localStorage.getItem('theo-quiet') === '1'; } catch { /* private window */ }
// Records: on from the first touch, unless you have turned them off before.
const musicB = $('music'); let wantMusic = true; try { wantMusic = localStorage.getItem('theo-music') !== '0'; } catch { /* private window */ }
/** Browsers only allow sound after a touch, so every touch asks. */
function hear() { sound.start(); if (wantMusic && !music.on && sound.ac) music.start(); }
const showMusic = () => { musicB.setAttribute('aria-pressed', wantMusic); musicB.setAttribute('aria-label', wantMusic ? 'Stop the music' : 'Play music'); $('record').textContent = music.name; $('sound-pop').style.setProperty('--side', ['#d9573f', '#3f7f82', '#f0b04a'][music.side % 3]); document.body.classList.toggle('playing', wantMusic && !quiet); };
function setMusic(v) { wantMusic = v; sound.start(); if (v) { music.start(); sound.play('needle'); note(`Now playing: ${music.name}`); } else { music.stop(); sound.play('needle', 0.6); } sound.hush(document.hidden, music.on && !quiet); showMusic(); try { localStorage.setItem('theo-music', v ? '1' : '0'); } catch { /* fine */ } }
function touchPlayer() { if (!wantMusic) return setMusic(true); sound.play('needle'); const name = music.flip(); nook.show(music.side); showMusic(); memory.observe('record', `side-${music.side}`, { amount: 0.24 }); note(`Now playing: ${name}`); }
musicB.addEventListener('click', () => setMusic(!wantMusic)); $('flip').addEventListener('click', touchPlayer);
const showSound = () => { sound.muted = quiet; soundB.setAttribute('aria-pressed', quiet); put(soundB, quiet ? 'Everything is muted' : 'Mute everything'); document.body.classList.toggle('muted', quiet); showMusic(); }; showSound();
// Each slider answers with something from its own half of the room.
makeVolumes(sound, (k) => { hear(); if (k === 'theo') sound.play('mrrp'); else if (k === 'room') sound.play('clink', 0.7); });
soundB.addEventListener('click', () => { quiet = !quiet; hear(); showSound(); try { localStorage.setItem('theo-quiet', quiet ? '1' : '0'); } catch { /* fine */ } });

// ---- the camera you hold
/** Paint the picture straight into the print: a small square room, seen from nearer. */
function shoot(x, left, top, S, kind) {
  const { at, from: eye_ } = photoFrame(cam, cat, kind), was = cam.position.clone(), turn = cam.quaternion.clone(), [fov, asp] = [cam.fov, cam.aspect], yaw = cat.yaw, tilt = cat.tilt;
  gl.setPixelRatio(1); gl.setSize(S, S, false); post.size(S, S); room.dustU.px.value = 1; cam.fov = 28; cam.aspect = 1; cam.updateProjectionMatrix(); cam.position.copy(eye_); cam.lookAt(at); cam.updateMatrixWorld(); fill.intensity = 1.1;
  // He moved: several of him on one print.
  const n = kind === 'blur' ? 6 : 1; for (let i = 0; i < n; i++) { if (n > 1) { cat.yaw = yaw + (i - 2.5) * 0.09; cat.tilt = tilt + (i - 2.5) * 5; cat.update(0.02); } draw(); x.globalAlpha = 1 / (i + 1); x.drawImage(canvas, left, top, S, S); } x.globalAlpha = 1;
  cat.yaw = yaw; cat.tilt = tilt; cam.fov = fov; cam.aspect = asp; cam.position.copy(was); cam.quaternion.copy(turn); fill.intensity = 0; size(true); cam.updateMatrixWorld(); draw();
}
const snapB = $('snap'); let snapping = false;
function snap() { if (snapping || shelf.held || shelf.opening) return; hear(); snapping = true; note('Say fish…'); mind.photo(async (kind) => { sound.play('shutter'); stage.classList.remove('flash'); void stage.offsetWidth; stage.classList.add('flash'); await photos.take(kind, weather.label ?? ''); tipT = 0; snapping = false; }); setTimeout(() => { snapping = false; }, 4000); }
snapB.addEventListener('click', snap); $('retake').addEventListener('click', () => { $('photo').close(); snap(); });

// ---- your hand
const ray = new T.Raycaster(), ndc = new T.Vector2(), P = { x: 0, y: 0, down: false, seen: false, grab: null, world: V(), throw: V(), moved: 0 }, hitP = V(), a1 = V(), a2 = V();
const things = [['bowl', bowl.group], ['dish', dish.group], ['crumb', vacuum.group], ['player', nook.crate], ['lava', nook.lava], ['mug', mug.group], ['plant', room.plant], ['clock', room.clock], ['glow', room.glow], ['lamp', room.group.children.find((o) => o.type === 'Group' && Math.abs(o.position.x - 3.72) < 0.01)], ['dreamnote', room.notePad], ['album', room.albumBook]];
const propBounds = new Map();
function setBound(n, o) {
  if (!o) return;
  o.updateWorldMatrix(true, true);
  const bx = new T.Box3().setFromObject(o), sp = new T.Sphere();
  if (bx.isEmpty()) { sp.center.copy(o.position); sp.center.y += 0.18; sp.radius = 0.4; }
  else bx.getBoundingSphere(sp);
  if (n === 'crumb' || n === 'mug') {
    const off = sp.center.clone().sub(o.position);
    propBounds.set(n, { rSq: (sp.radius * 1.15 + off.length() + 0.05) ** 2, center: (out) => out.copy(o.position).add(off) });
  } else {
    const c = sp.center.clone();
    propBounds.set(n, { rSq: (sp.radius * 1.15 + 0.05) ** 2, center: () => c });
  }
}
for (const [n, o] of things) setBound(n, o);
const aim = (e) => { ndc.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2); ray.setFromCamera(ndc, cam); };
/** Where the hand meets the fur, and which part of him that is. */
function onCat() {
  let best = null; for (const [c, r, zone] of [[cat.head, 0.37, 'head'], [cat.chest, 0.31, 'back'], [cat.hips, 0.33, 'hips']]) { const o = a1.copy(ray.ray.origin).sub(c), b = o.dot(ray.ray.direction), q = o.lengthSq() - r * r, d = b * b - q; if (d < 0) continue; const s = -b - Math.sqrt(d); if (s > 0 && (!best || s < best.s)) best = { s, zone }; }
  if (best) best.p = ray.ray.at(best.s, hitP).clone(); return best;
}
const near = (obj) => obj ? ray.intersectObject(obj, true).find((h) => h.object.visible) : null;
function onFloor(y = 0) { const s = (y - ray.ray.origin.y) / ray.ray.direction.y; return s > 0 ? ray.ray.at(s, V()) : null; }
function under() {
  if (shelf.onHeld(ray.ray, cam)) return { n: 'held' };
  const c = onCat(), b = box.here ? near(box.group) : null; if (b && (!c || b.distance < c.s)) return { n: 'box', p: b.point };
  const y = a1.copy(yarn.pos).distanceTo(ray.ray.origin); if (!yarn.carried && ray.ray.distanceSqToPoint(yarn.pos) < 0.032 && (!c || y < c.s)) return { n: 'yarn' };
  const f = shelf.hit(ray.ray); if (f && (!c || f.d < c.s)) return f; if (c) return { n: 'cat', c };
  { const i = photos.pegs.findIndex((p) => p.g.visible && near(p.g)); if (i >= 0) return { n: 'print', i }; }
  for (const [n, o] of things) {
    const bd = propBounds.get(n);
    if (bd && ray.ray.distanceSqToPoint(bd.center(a1)) > bd.rSq) continue;
    if (near(o)) return { n };
  }
  return weather.windows.some((w) => ray.intersectObject(w).length) ? { n: 'window' } : null;
}
/** The feathers hang on a sheet of air in front of him, and slide along the floor below it. */
function aimString() { const z = clamp(cat.pos.z + 0.35, 0.6, 2.4), s = (z - ray.ray.origin.z) / ray.ray.direction.z, p = ray.ray.at(s, V()); if (p.y < 0.1) { const f = onFloor(0.08); if (f) p.copy(f); } string.target.set(clamp(p.x, -3, 3.4), clamp(p.y, 0.08, 2.6), clamp(p.z, -0.6, 3.6)); }
let lastPt = null, lastMove = 0;
const activeTouches = new Map(); let pinchDist = 0, pinchMid = null;
function startCamDrag(e, forceOrbit = false) {
  P.grab = 'cam';
  P.camMode = forceOrbit || e.button === 2 || e.shiftKey || camPreset === 'follow' ? 'orbit' : 'pan';
  if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
  canvas.style.cursor = 'grabbing';
}
function move(e) {
  P.seen = true; env.idle = 0;
  if (activeTouches.has(e.pointerId)) activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activeTouches.size === 2 && !string.on && !shelf.held && !shelf.opening) {
    const [p1, p2] = [...activeTouches.values()];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const mid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
    if (pinchDist > 10 && pinchMid) {
      if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
      const ratio = clamp(pinchDist / Math.max(10, dist), 0.75, 1.35);
      zoomCamera(camState, camPreset, ratio);
      const mdx = mid.x - pinchMid.x, mdy = mid.y - pinchMid.y;
      if (camPreset === 'follow') orbitCamera(camState, 'follow', (-mdx / Math.max(240, W)) * 2.6, (mdy / Math.max(240, H)) * 2.0);
      else panFreeCamera(camState, mdx / Math.max(240, W), mdy / Math.max(240, H), { fovDeg: cam.fov, aspect });
    }
    pinchDist = dist; pinchMid = mid; P.grab = 'pinch'; P.moved = 999; return;
  }
  const dx = e.clientX - P.x, dy = e.clientY - P.y; P.x = e.clientX; P.y = e.clientY; P.moved += Math.hypot(dx, dy); aim(e); drift.tx = ndc.x; drift.ty = ndc.y;
  env.pointer = ray.ray.at(6, P.world); if (string.on) { aimString(); canvas.style.cursor = 'none'; return; }
  if (P.down && P.grab === 'window' && P.moved > 8 && !shelf.held && !shelf.opening) startCamDrag(e);
  if (P.grab === 'cam') {
    const orbit = P.camMode === 'orbit' || e.shiftKey || camPreset === 'follow';
    if (orbit) orbitCamera(camState, camPreset, (-dx / Math.max(240, W)) * 2.8, (dy / Math.max(240, H)) * 2.1);
    else panFreeCamera(camState, dx / Math.max(240, W), dy / Math.max(240, H), { fovDeg: cam.fov, aspect });
    canvas.style.cursor = 'grabbing'; return;
  }
  if (P.grab === 'box') { const f = onFloor(0.2); if (f && box.here) { const gap = Math.max(8, performance.now() - lastMove) / 1000, nx = clamp(f.x - P.off.x, -1.95, 2.35), nz = clamp(f.z - P.off.z, -0.85, 2.7); box.vel.lerp(a1.set((nx - box.pos.x) / gap, 0, (nz - box.pos.z) / gap).clampLength(0, 6), 0.4); box.pos.x = nx; box.pos.z = nz; box.held = true; if (Math.hypot(dx, dy) > 5) sound.play('scuff', 1, 0.16); } lastMove = performance.now(); return; }
  if (P.grab === 'held') { shelf.turn(dx * 0.011, dy * 0.006); return; }
  if (P.grab === 'yarn') { const f = onFloor(0.2); if (f) { const gap = Math.max(8, performance.now() - lastMove) / 1000, nx = clamp(f.x, -2.1, 3), nz = clamp(f.z, -1.3, 3.6); P.throw.lerp(a1.set((nx - yarn.pos.x) / gap, 0, (nz - yarn.pos.z) / gap).clampLength(0, 7), 0.45); yarn.pos.x = nx; yarn.pos.z = nz; yarn.held = true; } lastMove = performance.now(); return; }
  const u = P.grab === 'cat' ? { n: 'cat', c: onCat() } : under(); canvas.style.cursor = u?.n === 'cat' ? HAND : ['box', 'yarn', 'held'].includes(u?.n) ? 'grab' : u ? 'pointer' : 'grab';
  if (u?.n === 'cat' && u.c && (P.down || e.pointerType === 'mouse')) { const p = u.c.p; if (lastPt) { a2.copy(p).sub(lastPt); const len = a2.length(); if (len > 0.004 && len < 0.8) mind.pet(p, a2.normalize(), u.c.zone, clamp((Math.hypot(dx, dy) / H) * (P.down ? 3.4 : 2.2), 0, 0.2)); } lastPt = p; } else lastPt = null;
}
const HAND = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><path d="M13 39c-3-4-6-9-8-14-1-3 3-5 5-2l3 5V9c0-4 5-4 5.500 0l.8 11L20 5.500c.2-4 5.500-4 5.700 0L26 20l2-12c.7-3.500 5.500-3 5.200.8L32 22l2.600-7c1.300-3 5.400-1.600 4.700 1.600C37.500 25 37 33 32 39z" fill="#ffe9cf" stroke="#4a3040" stroke-width="2.400" stroke-linejoin="round"/></svg>')}") 20 18, grab`;
canvas.addEventListener('pointermove', move);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  hear(); try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activeTouches.size === 2) {
    const [p1, p2] = [...activeTouches.values()];
    pinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    pinchMid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
    // Whatever the first finger was carrying is put down.
    box.held = yarn.held = false; P.grab = 'pinch'; P.moved = 999; return;
  }
  P.down = true; P.moved = 0; P.x = e.clientX; P.y = e.clientY; aim(e); lastPt = null; if (string.on) { aimString(); return; }
  if (e.button === 2 && !shelf.held && !shelf.opening) { startCamDrag(e, true); return; }
  const u = under(); P.grab = u?.n ?? null; P.fig = u?.f; P.box = u?.b; P.print = u?.i;
  if (!u && !shelf.held && !shelf.opening) { startCamDrag(e); return; }
  if (u?.n === 'cat') { lastPt = u.c.p; mind.pet(u.c.p, V(0, -1, 0), u.c.zone, 0.12); mind.poke(); }
  if (u?.n === 'yarn') { P.throw.set(0, 0, 0); canvas.style.cursor = 'grabbing'; lastMove = performance.now(); }
  if (u?.n === 'box') { const f = onFloor(0.2); P.off = f ? V(f.x - box.pos.x, 0, f.z - box.pos.z) : V(); canvas.style.cursor = 'grabbing'; lastMove = performance.now(); }
});
canvas.addEventListener('wheel', (e) => {
  if (shelf.held || shelf.opening || found.open || photos.open || photos.albumOpen) return;
  e.preventDefault(); wakeDock();
  if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
  const delta = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 160 : e.deltaY;
  zoomCamera(camState, camPreset, Math.exp(clamp(delta, -180, 180) * 0.0014));
}, { passive: false });
function pullLamp() { sound.play('click'); const on = lamp > 0.4; lampSet = on ? 0 : 1; return on; }
/** What a tap does to the things around the room. The buttons for keyboards use the same list. */
const TAPS = {
  bowl: pourWater, dish: pourFood, hat: changeHat, trick: () => mind.trick(), player: touchPlayer, window: changeSky,
  clock() { panels.open('clock-pop'); },
  dreamnote() { note(dream.done ? `He wanted to ${dream.it.goal}, and did! Tap his hat for a trick.` : `Today he wants to ${dream.it.goal} (${dream.found.length} of 4 worked out).`); },
  lava() { nook.toggleLava(); sound.play('click'); },
  lamp() { if (pullLamp()) mind.lampOff(); },
  crumb() { if (vacuum.out) vacuum.home(); else { vacuum.start(); mind.vacuum(); } },
  mug() { if (mug.state !== 'floor') { sound.play('clink', 0.6); return; } mug.home(); mind.mugBack(); if (brain.names.mug) note(`This is ${brain.names.mug}.`); },
  plant() { room.rustle(); sound.play('swish', 0.7); mind.heard(-2.8, 1.6, -1.6); },
  glow() { hop = 1; sound.play('squeak'); if (Math.random() < 0.6) speak('glow'); },
  album() { sound.play('pick'); photos.openAlbum(document.activeElement); },
  view() { sound.play('click'); const i = CAMERA_PRESETS.indexOf(camPreset); setCamPreset(CAMERA_PRESETS[(i + 1) % CAMERA_PRESETS.length]); },
};
for (const b of document.querySelectorAll('#reach button')) b.addEventListener('click', () => { hear(); const n = b.dataset.tap; dream.saw(`tap:${n}`); if (n === 'boop') mind.boop(); else if (n === 'five') mind.five('R'); else TAPS[n](); });
function up(e) {
  if (e?.pointerId !== undefined) activeTouches.delete(e.pointerId);
  if (activeTouches.size < 2) { pinchDist = 0; pinchMid = null; }
  if (P.grab === 'pinch') { if (!activeTouches.size) { P.down = false; P.grab = null; } return; }
  if (P.grab === 'cam') { if (P.moved < 10 && shelf.held) putBack(); P.down = false; P.grab = null; canvas.style.cursor = 'grab'; return; }
  if (P.grab === 'box') { box.held = false; if (P.moved < 8) { box.bump(1); sound.play('card', 0.6); } }
  if (P.grab === 'yarn') { const tap = P.moved < 8, a = rnd(Math.PI * 2); yarn.held = false; if (performance.now() - lastMove > 120) P.throw.multiplyScalar(0.2); if (tap) yarn.push(Math.sin(a) * 2.4, Math.cos(a) * 1.8, 1.4); else yarn.push(P.throw.x * 0.7, P.throw.z * 0.7, clamp(P.throw.length() * 0.25, 0.2, 1.8)); mind.yarn(); }
  // Tap a figure to pick it up, and anywhere else to put it back.
  if (P.moved < 10) {
    if (P.grab === 'figure') lookAt(P.fig); else if (P.grab === 'blind') unbox(P.box); else if (P.grab === 'held') shelf.turn(0.9, 0); else if (shelf.held) putBack();
    if (P.grab === 'print') photos.look(P.print);
    if (P.grab === 'cat') {
      const d = (b) => ray.ray.distanceToPoint(a1.setFromMatrixPosition(cat.bones[b].matrixWorld));
      if (ray.ray.distanceToPoint(cat.nose) < 0.062) mind.boop();
      else if (ray.ray.distanceToPoint(cat.bell) < 0.085) changeHat();
      else if (dream.wear && ray.ray.closestPointToPoint(cat.head, a1) && a1.y > cat.head.y + 0.13 && a1.distanceTo(cat.head) < 0.48) mind.trick();
      else if (cat.pose === 'sit' && Math.min(d('pawFL'), d('pawFR')) < 0.12) mind.five(d('pawFL') < d('pawFR') ? 'L' : 'R');
    }
    if (TAPS[P.grab]) { dream.saw(`tap:${P.grab}`); TAPS[P.grab](); }
  }
  P.down = false; P.grab = null; if (string.on && phone) string.target.y = Math.min(string.target.y, 0.1);
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { lastPt = null; drift.tx = drift.ty = 0; env.pointer = null; });
// ---- something from the shelf, in your hand
const tag = $('tag'), nextB = $('next-one'), lastB = $('last-one'), backB = $('put-back'), moreB = $('open-more');
function label(f, left) { $('tag-series').textContent = SERIES[f.series]?.name ?? 'Snoopys'; $('tag-name').textContent = f.name; $('tag-note').textContent = f.note; tag.classList.add('on'); const opened = left !== undefined; nextB.hidden = lastB.hidden = opened; moreB.hidden = !left; moreB.textContent = `Open another (${left} left)`; }
function lookAt(f) { hear(); shelf.take(f); label(f); measureSafeRegion(); mind.peek(); }
function putBack() { shelf.back(); tag.classList.remove('on'); measureSafeRegion(); }
function unbox(b) { hear(); if (!shelf.open(b)) return; tag.classList.remove('on'); mind.peek(); }
shelf.onOpen = (f, left) => { label(f, left); if (Math.random() < 0.75 || f.secret) speak(f.secret ? 'gold' : 'unbox'); };
shelf.onPutBack = () => { speak('tidy'); };
backB.addEventListener('click', putBack); nextB.addEventListener('click', () => lookAt(shelf.next())); lastB.addEventListener('click', () => lookAt(shelf.next(-1))); moreB.addEventListener('click', () => unbox());
function refreshIdeaPop() {
  $('idea-dream').hidden = dream.done;
  $('idea-liked').hidden = taste.likedCount === 0;
  const boxChip = document.querySelector('#idea-topics [data-topic="box"]');
  if (boxChip) boxChip.hidden = !box.here;
  const yarnChip = document.querySelector('#idea-topics [data-topic="yarn"]');
  if (yarnChip) yarnChip.hidden = !!(yarn.held || yarn.carried);
}
const panels = makePanels([['cam-open', 'cam-pop'], ['idea', 'idea-pop'], ['focus-pill', 'clock-pop']], { 'idea-pop': refreshIdeaPop }), found = makeShelf(shelf, { pick: (f) => { lookAt(f); backB.focus({ focusVisible: false }); }, open: unbox });
$('focus-btn').addEventListener('click', () => { hear(); if (focusTimer.snapshot().active) { stopFocus(); panels.close('clock-pop'); } else startFocus(); });
$('light-btn').addEventListener('click', () => { hear(); turnClock(); });
let hop = 0, petKey = 0, near_ = 0;
$('pet').addEventListener('click', () => { hear(); petKey = 3; });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (found.open || photos.open || photos.albumOpen || panels.shut(true) || inside.shut()) return;
    if (shelf.held) putBack(); else if (string.on) toggleString(); else if (camPreset === 'free') setCamPreset('default');
    return;
  }
  const tagName = document.activeElement?.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || found.open || photos.open || photos.albumOpen || !$('inside').hidden || shelf.held || shelf.opening) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (document.activeElement?.closest('#top, #dock, .pop')) return;
    e.preventDefault();
    if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
    const sx = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    const sy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (camPreset === 'follow' || e.shiftKey) orbitCamera(camState, camPreset, sx * 0.14, sy * 0.1);
    else panFreeCamera(camState, sx * 0.08, sy * 0.08, { fovDeg: cam.fov, aspect });
  } else if (e.key === '+' || e.key === '=') {
    e.preventDefault();
    if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
    zoomCamera(camState, camPreset, 0.86);
  } else if (e.key === '-' || e.key === '_') {
    e.preventDefault();
    if (camPreset !== 'free' && camPreset !== 'follow') setCamPreset('free', false);
    zoomCamera(camState, camPreset, 1.16);
  } else if (e.key === '0' && camPreset !== 'default') {
    e.preventDefault();
    resetFollowOrbit(camState); setCamPreset('default');
  }
});
const ro = new ResizeObserver(() => { if (size() && L && !lost) draw(); else measureSafeRegion(); });
ro.observe(stage); ro.observe($('top')); ro.observe($('dock'));
addEventListener('orientationchange', () => { if (size(true) && L && !lost) draw(); });
// ---- his brain: wakes automatically unless turned off, on Data Saver, low RAM, or after a crash
const brainB = $('brain'), brainS = brainB.querySelector('span');
const minds = (v) => { try { localStorage.setItem('theo-brain', v); } catch { /* fine */ } };
let wise = (() => {
  let v = null; try { v = localStorage.getItem('theo-brain'); } catch { /* private window */ }
  if (v === '0' || v === 'waking') return false;
  if (v === BRAIN || (v === '1' && BRAIN === 'brain-2')) return true;
  if (navigator.connection?.saveData) return false;
  if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2) return false;
  return true;
})();
addEventListener('pagehide', () => { if (wise && brain.state === 'waking') minds(BRAIN); });
const showBrain = (s, waking = brain.state === 'waking') => {
  inside.brain(brain.state === 'on', s);
  brainS.textContent = s ?? (brain.state === 'on' ? 'Turn it off' : `Turn it on (${SIZE} download)`);
  brainB.setAttribute('aria-pressed', brain.state === 'on');
  const openB = $('brain-open');
  openB.classList.toggle('awake', brain.state === 'on');
  openB.classList.toggle('waking', waking);
  openB.setAttribute('aria-label', brain.state === 'on' ? 'Theo’s brain (on)' : waking ? 'Theo’s brain (waking up)' : 'Theo’s brain');
};
async function wakeBrain() {
  showBrain('Looking for it…', true); minds('waking'); const ok = await brain.wake((k) => { brainB.style.setProperty('--p', `${Math.round(k * 100)}%`); showBrain(k < 1 ? `Growing a brain… ${Math.round(k * 100)}%` : 'Waking up…', true); }); brainB.style.removeProperty('--p'); showBrain(ok ? null : 'No brain today. Try again?', false);
  ideaB.hidden = !ok; if (ok) { say('oh. I have thoughts now.'); for (const k of ['pet', 'mugAfter']) brain.prepare(k, now_()); }
  wise = ok; minds(ok ? BRAIN : '0');
}
brainB.addEventListener('click', () => { if (brain.state === 'waking') return; if (brain.state === 'on') { brain.sleep(); ideaB.hidden = true; panels.close('idea-pop'); showBrain(); wise = false; minds('0'); } else wakeBrain(); });
$('forget-memory').addEventListener('click', () => { hear(); memory.forget(); note('Learned preferences cleared. Photos and discoveries kept.'); panels.close('brain-pop'); });
// Ask him for an idea, and his plan turns up on a scrap of paper, crossed off as he goes.
const ideaB = $('idea'), scrap = $('scrap'), planL = $('plan'); let planT = 0, shownPlan = null;
function write(plan, quiet) {
  if (quiet) {
    plan.on = (i) => { inside.tell('step', { i, beats: plan.beats }); };
    return;
  }
  shownPlan = plan;
  planL.replaceChildren(...plan.beats.map((b) => { const li = document.createElement('li'); li.textContent = b.text.replaceAll(' + ', ', '); return li; })); scrap.classList.add('on'); planT = 60;
  plan.on = (i) => { inside.tell('step', { i, beats: plan.beats }); [...planL.children].forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'now' : ''; }); };
}
async function haveIdea({ mode, focus } = {}) {
  hear(); panels.close('idea-pop');
  if (ideaB.disabled) return;
  let plan;
  if (mode === 'liked') {
    plan = taste.encore(can(), true);
    if (!plan) { say('nothing fits the room right now.'); return; }
  } else {
    ideaB.disabled = true; put(ideaB, 'Hmm…');
    const opts = mode === 'dream' ? { ...can(), title: dream.lesson } : focus ? { ...can(), focus } : can();
    plan = await brain.scheme(now_(), opts, true);
    ideaB.disabled = false; put(ideaB, 'Idea');
    if (!plan) { say('no. nothing. it’s empty in here.'); return; }
    if (mode === 'dream') { plan.lesson = true; plan.title = dream.lesson; note(`Practicing: ${dream.it.goal}`); }
  }
  write(plan);
  const res = mind.invent(plan);
  if (res === 'later') say('right after this.');
  else if (!res) scrap.classList.remove('on');
}
$('idea-any').addEventListener('click', () => haveIdea());
$('idea-dream').addEventListener('click', () => haveIdea({ mode: 'dream' }));
$('idea-liked').addEventListener('click', () => haveIdea({ mode: 'liked' }));
for (const b of document.querySelectorAll('#idea-topics [data-topic]')) b.addEventListener('click', () => haveIdea({ focus: b.dataset.topic }));
weather.onThunder = (near) => mind.thunder(near); if (!window.__byHand) weather.start();
showBrain(); if (wise && !window.__byHand) setTimeout(() => { if (brain.state === 'off') wakeBrain(); }, 400);
let gone = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { stopLoop(); gone = performance.now(); saveNeeds(); sound.hush(true, music.on && !quiet); } else { sound.hush(false, music.on && !quiet); last = performance.now(); reconcileFocus(); if (gone) needs.away((performance.now() - gone) / 60000); if (gone && performance.now() - gone > 40000 && !string.on && !mind.inBox && mind.name !== 'breaktime') mind.do('back'); scheduleFrame(); } });

// Only the cardinal is a target for Theo's existing bird reactions.
const bird = visitorClock(room.garden, sound, still, { witnessedCats: memory.count('visitor', 'orangeCat'), isBusy: () => ['hello', 'back', 'won', 'breaktime', 'photo'].includes(mind.name) || snapping || shelf.opening });

// ---- a moth, once the lamp is on
const moth = { o: new T.Group(), next: 20, stay: 0, p: V(), a: 0 }; moth.o.visible = false; room.group.add(moth.o);
{ const w = new T.Shape(); w.moveTo(0, 0); w.bezierCurveTo(0.03, 0.05, 0.075, 0.05, 0.07, 0.012); w.bezierCurveTo(0.066, -0.012, 0.04, -0.008, 0.045, -0.035); w.bezierCurveTo(0.03, -0.055, 0.008, -0.03, 0, 0); const geo = new T.ShapeGeometry(w).rotateX(-Math.PI / 2), m = room.mat(0xe9d6b4, null, { side: T.DoubleSide, emissive: 0xffb060, emissiveIntensity: 0.25 }); moth.wings = [1, -1].map((s) => { const k = new T.Mesh(geo, m); k.scale.x = s; moth.o.add(k); return k; }); room.add(new T.SphereGeometry(0.011, 8, 6), m, 0, 0, 0, { to: moth.o, s: [0.8, 0.8, 2.6], cast: false }); }
function moths(dt, t) {
  moth.next -= dt; const on = lamp > 0.6 && L.night > 0.5; if (!moth.stay && moth.next < 0 && on) { moth.stay = rnd(24, 40); moth.a = 0; } if (!moth.stay) { env.moth = null; return; }
  moth.stay = on ? Math.max(0, moth.stay - dt) : Math.min(moth.stay, 0.01); if (moth.stay <= 0.02) { moth.stay = 0; moth.next = rnd(50, 100); moth.o.visible = false; env.moth = null; return; }
  moth.a = Math.min(1, moth.a + dt * 0.4); const far = 2.2 * (1 - moth.a) + 2 * clamp(1 - moth.stay / 1.5), k = t * 2.3; moth.p.set(3.5 + Math.sin(k) * 0.5 + Math.sin(k * 2.7) * 0.14 - far, 2.28 + Math.sin(k * 1.7) * 0.28 + Math.sin(k * 4.1) * 0.06 + far * 0.6, -1.62 + Math.cos(k) * 0.3); moth.o.lookAt(moth.p); moth.o.position.copy(moth.p); moth.o.visible = true; moth.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.35 + Math.sin(t * 46) * 0.85); }); env.moth = moth.p;
}

// ---- every frame
let t = 0, saveT = 10, last = performance.now(), slow = 0, frames = 0, goodFrames = 0, recoverFrames = 480, skip = false, skipped = false;
const head = V();
function tick(dt) {
  t += dt; env.idle += dt;
  shift += (shiftTo - shift) * ease(1.6, dt); if (Math.abs(shift - shiftTo) < 20000) shift = shiftTo;
  const want = lampSet ?? auto, was = lamp; lamp += (want - lamp) * ease(9, dt); lit -= dt; if (lit < 0 || shift !== shiftTo || weather.moving || Math.abs(lamp - was) > 0.002) { lit = 1; relight(); }
  if (petKey > 0) { petKey -= dt; const s = Math.sin(t * 5), p = V(cat.head.x + s * 0.15, cat.head.y + 0.3, cat.head.z + 0.1); mind.pet(p, V(Math.cos(t * 5), 0, 0), 'head', dt * 0.9, { keyboard: true }); }
  env.bird = bird.update(dt, L.day, weather);
  env.visitor = bird.active;
  if (env.visitor?.kind === 'cat') env.lastCatFamiliar = !!env.visitor.familiar;
  moths(dt, t); mug.update(dt, t, cam.position); if (mug.state === 'floor' && mug.away > 75) mug.home();
  string.update(dt, cam); { const x = yarn.pos.x - cat.pos.x, z = yarn.pos.z - cat.pos.z, e = Math.hypot(x, z) || 1; if (e < 0.42 && cat.pos.y < 0.3 && !yarn.held && !yarn.carried && mind.name !== 'yarn' && mind.name !== 'gift') yarn.push((x / e) * 0.5, (z / e) * 0.5, 0); } yarn.update(dt, box); treats.update(dt); bowl.update(dt, t, L, lamp); dish.update(dt); if (!dish.low) dishReminded = false; waterB.classList.toggle('thirsty', bowl.low); vacuum.update(dt, { box, yarn, cat: cat.pos, rider: mind.riding, night: L.night }); mind.update(dt, t); box.update(dt, t); cat.update(dt); hats.update(dt, cam); room.update(dt, t, shown(), weather.now.wind); weather.update(dt, L); photos.update(dt, t, weather.now.wind);
  const seat = (!mind.inBox && !mind.flying && cat.pos.y > 0.65) ? (cat.pos.x > 1.5 ? 'chair' : cat.pos.x > -2.1 ? 'bench' : 'table') : null;
  room.setSeatLoad?.(seat === 'chair' || seat === 'bench' ? seat : null, dt);
  const surfY = seat === 'chair' ? 0.84 - (room.seatSink?.('chair') ?? 0) : seat === 'bench' ? 0.845 - (room.seatSink?.('bench') ?? 0) : seat === 'table' ? 0.984 : 0.052;
  const seatSoft = seat === 'chair' || seat === 'bench';
  const bodyA = (seatSoft ? 0.34 : 0.48) * Math.exp(-Math.max(0, cat.pos.y - (seat ? 0.84 : 0)) * 2.5);
  shade.position.set(cat.pos.x + Math.sin(cat.yaw) * -0.05, surfY, cat.pos.z); shade.rotation.y = cat.yaw; shade.visible = !mind.inBox; shade.material.opacity = bodyA;
  PAW_BONES.forEach((n, i) => {
    const ps = pawShades[i], b = cat.bones[n];
    if (!b || mind.inBox) { ps.visible = false; return; }
    pawTmp.setFromMatrixPosition(b.matrixWorld);
    const h = Math.max(0, pawTmp.y - 0.07 - surfY);
    const op = clamp(1 - h / 0.14) * (seatSoft ? 0.24 : 0.36);
    ps.visible = op > 0.02;
    ps.position.set(pawTmp.x, surfY + 0.002, pawTmp.z);
    ps.material.opacity = op;
  });
  smudgeCooldown = Math.max(0, smudgeCooldown - dt);
  if (seat === 'bench' && Math.abs(cat.yaw) > 2.1 && cat.nose.z < -1.85 && smudgeCooldown <= 0) {
    room.addSmudge?.(cat.nose);
    smudgeCooldown = 45;
  }
  hop = Math.max(0, hop - dt * 1.6); room.glow.children.forEach((o) => { o.position.y = Math.sin(hop * Math.PI) * 0.14; });
  if (!still) { drift.x += ((drift.tx ?? 0) - drift.x) * ease(2, dt); drift.y += ((drift.ty ?? 0) - drift.y) * ease(2, dt); }
  camera(dt); const camDist = cam.position.distanceTo(cat.head); cat.lod(camDist);
  shelf.update(dt, t, cam, L.night, camDist); { const h = shelf.held || shelf.opening ? 1 : 0; near_ += (h - near_) * ease(5, dt); vinyl.light(L, lerp(lerp(0.4, 1, Math.max(L.day, lamp * 0.45)), 0.95, near_)); } nook.update(dt, t, music.on && !sound.muted, L.night); fill.intensity += ((shelf.held || shelf.opening ? 2.6 : env.show ? 1.7 : 0) - fill.intensity) * ease(5, dt); if (env.show) fill.color.setHSL((t * 0.13) % 1, 0.75, 0.62); else fill.color.setHex(0xfff0dc);
  slipT -= dt; if (slipT < 0) slip.classList.remove('on'); if (slipT > 0) placeSlip();
  if (dockHeld()) dockIdle = 0; else dockIdle += dt;
  dock.classList.toggle('idle', dockIdle >= DOCK_HIDE_SEC);
  // Once he is done, the paper goes away shortly after.
  planT -= dt; if (mind.name !== 'plan' && mind.name !== 'try' && !mind.queuedPlan) planT = Math.min(planT, 1.6); if (planT < 0) scrap.classList.remove('on');
  tipT -= dt; if (tipT < 0) tip.classList.remove('on');
  if (focusTimer.snapshot().active) reconcileFocus();
  inside.now({ mood: mind.mood, time: hours(), doing: mind.name, needs, dream }); if ((saveT -= dt) < 0) { saveT = 10; saveNeeds(); if (dream.wake(today())) { brain.dream = dream.it.goal; hats.wear(dream.wear); syncDreamNote(); syncHatUi(); inside.refreshDream?.(); } }
  head.copy(cat.head).project(cam); sound.place(head.x, camDist); sound.ambient(env.purr, L.night); if (!mind.inBox || !box.held) env.rode = env.rode && mind.inBox;
}
const draw = () => post.render(scene, cam);
// A phone short of memory takes the graphics away. Better to say so than to leave a frozen cat.
let lost = false, bad = 0, rafId = 0;
function stopLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }
function scheduleFrame() { if (rafId || lost || window.__byHand || document.hidden) return; rafId = requestAnimationFrame(frame); }
const faint = () => { lost = true; stopLoop(); $('lost').hidden = false; $('again').focus(); };
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); faint(); });
canvas.addEventListener('webglcontextrestored', () => {
  lost = false; bad = 0; $('lost').hidden = true;
  gl.resetState?.();
  if (post.reset) post.reset(bufW, bufH);
  size(true); relight();
  try { draw(); } catch (e) { console.error(e); faint(); return; }
  last = performance.now();
  scheduleFrame();
});
$('again').addEventListener('click', () => location.reload());
function frame(now) {
  rafId = 0;
  if (lost || document.hidden) return;
  const raw = (now - last) / 1000;
  // Sixty frames a second is plenty for a cat. A faster screen would only cost battery.
  if (raw < (soft ? 0.065 : 0.0105)) { scheduleFrame(); return; }
  // Asleep or idle and nobody near: half the frames, half the battery.
  const paced = ((mind.asleep && mind.engaged < 0.05) || env.idle > 75) && !P.down && !string.on && !vacuum.out && !shelf.held && !shelf.opening;
  if (paced && (skip = !skip)) { skipped = true; scheduleFrame(); return; }
  const wasSkipped = skipped; skipped = false;
  last = now; try { if (needSize) { needSize = false; size(); } tick(clamp(raw, 0.001, 0.05)); draw(); bad = 0; } catch (e) { if (!bad++) console.error(e); if (bad > 60) { faint(); return; } scheduleFrame(); return; }
  // If this machine is struggling, draw fewer pixels; recover slowly when headroom returns.
  if (!soft && !paced && !wasSkipped && raw < 0.2 && !mind.asleep) {
    slow = lerp(slow, raw, 0.04);
    if (slow > 0.028) goodFrames = 0;
    if (++frames > 120 && slow > 0.028 && quality > 0.55) { quality *= 0.84; cat.thin(); frames = 0; goodFrames = 0; slow = 0.016; recoverFrames = Math.min(1800, Math.round(recoverFrames * 1.5)); needSize = true; }
    else if (raw < 0.018 && slow < 0.018 && quality < 1) { if (++goodFrames > recoverFrames) { quality = Math.min(1, quality / 0.88); goodFrames = 0; frames = 0; cat.thicken(); needSize = true; } }
  }
  scheduleFrame();
}
let visits = 0; try { visits = +(localStorage.getItem('theo-visits') ?? 0); localStorage.setItem('theo-visits', visits + 1); } catch { /* private window */ } env.met = visits > 0; try { const was = +(localStorage.getItem('theo-seen') ?? 0); env.days = was ? (Date.now() - was) / 864e5 : 0; localStorage.setItem('theo-seen', Date.now()); } catch { /* private window */ }
if (visits > 0 && wantMusic) { const pref = memory.preferredRecord(); if (pref !== null && pref !== music.side) { for (let i = 0; i < 3 && music.side !== pref; i++) music.flip(); nook.show(music.side); showMusic(); } }
size(); mind.do(still ? 'love' : 'hello'); eye.set(0.35 * (aspect > 1 ? 1 : 0.2), 2.2, 8.6); cam.position.copy(eye); cam.lookAt(look); L = lightAt(shown()); weather.dress(L); lamp = auto = L.lamp; relight(); slow = 0.016;
tick(0.016); camera(0, true); tick(0.016); draw(); document.body.classList.add('ready');
if (window.__byHand) window.__room = { dish, needs, dream, hats, pourFood, changeHat, tick, draw, cat, mind, weather, snap, photos, openAlbum: () => photos.openAlbum(), albumStore: photos.albumStore, takeSurprise: () => photos.takeSurprise(weather.label ?? ''), vacuum, moth, changeSky, box, mug, string, env, cam, turnClock, under, P, canvas, gl, post, room, pawShades, memory, stories: mind.stories, stageStory: (id) => mind.stageStory(id), focusTimer, reconcileFocus, setCamPreset, getCamPreset: () => camPreset, safeRegion: () => safeRegion, measureSafeRegion, wakeDock, get dockIdle() { return dockIdle; }, stageCat: (opts) => { bird.stageCatForTest(opts); env.visitor = bird.active; if (env.visitor?.kind === 'cat') env.lastCatFamiliar = !!env.visitor.familiar; return bird.active; }, info: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, programs: gl.info.programs?.length ?? 0, lost, rafActive: !!rafId, quality }), get shiftTo() { return shiftTo; }, get lampSet() { return lampSet; }, setHour: (h) => { const n = real(); shift = shiftTo = townHour(n, h) - n; relight(); }, giveBox, giveTreat, toggleString, yarn, treats, shelf, bowl, pourWater, nook, music, lookAt, unbox, putBack, touchPlayer, sound, bird, things, brain, speak, wakeBrain, haveIdea, can, startFocus, stopFocus, nextDream, openIdea: () => panels.open('idea-pop'), trick: () => mind.trick(), focusEnd: () => focusEnd, act: (text, idea) => { const beats = parse(text, can()), plan = { idea, beats }; if (!beats) return false; write(plan); return mind.invent(plan); } };
else scheduleFrame();
