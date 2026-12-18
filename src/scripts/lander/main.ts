// ---------------------------------------------------------------------------
// Moon Lander Roguelite — vanilla Canvas2D + Web Audio, no dependencies.
// Earth-tone ("Hearthwood") visual style to match the rest of the site.
//
// v8 overhaul:
//  - Endless procedural levels (each harder) + Cadet/Pilot/Ace difficulty
//  - Responsive sizing: fills available width, taller canvas on portrait
//    phones, ship rendered ~1.5–1.8x bigger and scaled to the canvas
//  - Reactive pilot face: eyes/mouth located via the FaceDetector API when
//    available (proportional fallback otherwise) and re-rendered live —
//    surprised under thrust, happy on touchdown
//  - Graphics pass: starfield, seeded planet, background ridge, platform
//    pad with beacon lights, layered flame + glow, ground dust, screen
//    shake, confetti, level intro banner
//  - Audio pass: real rocket rumble (filtered noise), melodic SFX, and a
//    musical ambient score (chord swells + pentatonic plucks over the
//    drone) with SEPARATE sfx / music toggles
//
// v10: mechanical split into src/scripts/lander/* modules (commit 1).
//
// commit 2: fixed 120Hz-timestep physics engine (physics.ts) — accumulator
// RAF loop, mass/drag model, swept terrain + projectile collision (no more
// tunneling on fast falls), asteroid logic moved out of the render path
// into entities.ts, and hard gameplay caps in computeStats replaced with
// numerical-stability floors. See docs/plans/lander/lander-v10-refactor-plan.md §4.
// ---------------------------------------------------------------------------

import { mulberry32 } from './rng';
import { RARITY, DIFF_MODS, computeStats, clampGravityProduct, chronoTimeScale, rollCosmicDice as rollCosmicDiceStat, starForgeRarityWeight } from './stats';
import { UPGRADES, PAINTS, TRAILS, SKIES, ACHIEVEMENTS } from './upgrades';
import { levelConfigFor, terrainYAt, generateTerrain, generateSky, generateCritters, generateUfos, generateCanisters } from './levels';
import { ParticlePool, PARTICLE_DOT, PARTICLE_SMOKE, PARTICLE_SPARK, PARTICLE_CHUNK } from './particles';
import {
  generateAsteroids, updateAsteroids, findAsteroidHit, type Asteroid,
  buildDronePool, updateDrones, terraform,
} from './entities';
import {
  DT, MAX_FRAME_TIME, effectiveMass, effectiveArea, gravityAccel, thrustAccel, windAccel,
  sweptGroundContact, sweptSegmentCircleHit, clampRotationDelta,
} from './physics';
import { AudioEngine } from './audio/sfx';
import { MusicEngine } from './audio/music';
import { DEFAULT_FACE, analyzeFace, drawShip, checkGhostSave } from './render/ship';
import { drawCritters, drawUfos, drawPad, drawAsteroids, drawDrones, drawNoodle, drawNoodlePiles, drawCanisters, drawBonusPad, drawProjectileTracers, drawSignalRelays, drawBiomeAtmosphere, drawThermalVents } from './render/world';
import { updateHud as updateHudEl, drawAbilityPips, drawDiegeticFlightHud } from './render/hud';
import { evaluateLanding } from './landing';
import { evaluateLandingStyle, generateSignalRelays, findNewSynergies, findPendingSynergies, UPGRADE_SYNERGIES, generateThermalVents, predictBallisticTrajectory, dailySeedForDate, type SignalRelay, type ThermalVent } from './scoring';
import {
  CHASSIS_LIST, CHARM_LIST, getChassis, getCharm, rankForXp,
  defaultMetaState, sanitizeMetaState, advanceContracts, pickRadioChatter, recordDiscovery,
  type MetaState, type ChassisId, type CharmId, type ContractEvent,
} from './meta';
import { upgradeListHtml, shopItemHtml, trailSwatch, diffButtonsHtml } from './ui/overlays';
import { crashAdvice, flightLessonHtml, type LandingFailure } from './ui/mission';
import { loadJSON, bestFor as bestForStored, saveBest, fetchLeaderboard as fetchLeaderboardRemote, submitScore as submitScoreRemote, writeSchemaTag } from './persistence';
import { resolveReadyAbility, tickAbilityCooldowns, consumeAbilityCharge } from './abilities';
import {
  createNoodlePile, checkNoodleSquish, applyNoodleSquish, NOODLE_SQUISH_VY, NoodlePool, decayNoodlePile,
} from './noodles';
import { LayerCache, blitSky, blitStars, blitRidge, blitTerrain } from './render/layers';
import { addGlow, drawShockwaves, drawCallouts, drawTrajectoryArc, drawSpeedLines, type ShockwaveRing, type FloatingCallout } from './render/fx';
import { DegradationGuard, parallaxTransform } from './perf';
import type {
  UpgradeId, LevelConfig, Terrain, Star, Planet, Critter, Ufo, Projectile, Particle,
  ShipStats, FaceMap, Mood, GameState, Difficulty, ScoreRow, Toast, UpgradeDef, Rarity, RunStats,
  Drone, Noodle, AbilityDef, AbilityId, Canister,
} from './types';

// --- Main game -----------------------------------------------------------------

export function initLanderGame(root: HTMLElement) {
  const canvas = root.querySelector('canvas') as HTMLCanvasElement;
  // §8.4: opaque backing store — the game canvas never composites over page
  // content (it always fully repaints via the sky/terrain layers below), so
  // alpha blending on the canvas itself is pure overhead the browser can skip.
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => {};

  // §3: mark this save as having loaded under the v10 schema at least once.
  writeSchemaTag();

  const hud = {
    fuel: root.querySelector('[data-hud="fuel"]') as HTMLElement,
    fuelBar: root.querySelector('[data-hud="fuel-bar"]') as HTMLElement,
    altitude: root.querySelector('[data-hud="altitude"]') as HTMLElement,
    speed: root.querySelector('[data-hud="speed"]') as HTMLElement,
    drift: root.querySelector('[data-hud="drift"]') as HTMLElement,
    level: root.querySelector('[data-hud="level"]') as HTMLElement,
    best: root.querySelector('[data-hud="best"]') as HTMLElement,
    stardust: root.querySelector('[data-hud="stardust"]') as HTMLElement,
    attitude: root.querySelector('[data-hud="attitude"]') as HTMLElement,
    landing: root.querySelector('[data-hud="landing"]') as HTMLElement,
    streak: root.querySelector('[data-hud="streak"]') as HTMLElement,
  };
  const overlay = root.querySelector('[data-overlay]') as HTMLElement;
  const overlayContent = root.querySelector('[data-overlay-content]') as HTMLElement;
  const touchLeft = root.querySelector('[data-touch="left"]') as HTMLElement;
  const touchRight = root.querySelector('[data-touch="right"]') as HTMLElement;
  const touchThrust = root.querySelector('[data-touch="thrust"]') as HTMLElement;
  // §6.2 active-ability slot: 4th touch button, hidden by default (CSS class
  // toggled on when the player owns >=1 active-ability upgrade — see
  // updateAbilityButtonVisibility()). No upgrade owns one yet in this
  // commit, so the button stays hidden through Commit 4a.
  const touchAbility = root.querySelector('[data-touch="ability"]') as HTMLElement | null;
  const tcWrap = root.querySelector('.touch-controls') as HTMLElement | null;
  const tcZoneLeft = root.querySelector('[data-tc-zone="left"]') as HTMLElement | null;
  const tcZoneMid = root.querySelector('[data-tc-zone="mid"]') as HTMLElement | null;
  const tcZoneRight = root.querySelector('[data-tc-zone="right"]') as HTMLElement | null;
  const controlsToggleBtn = root.querySelector('[data-controls-toggle]') as HTMLElement | null;
  const shareBtn = root.querySelector('[data-share]') as HTMLElement | null;

  // --- Touch control layout: 'corner' (two-thumb, default) or 'classic'
  // (⟲ far left, thrust center, ⟳ far right — full-width one-thumb-per-edge).
  // Persisted so the choice sticks between visits. The same button NODES are
  // re-seated between zones, so bindTouch listeners survive the move.
  type TouchLayout = 'corner' | 'classic';
  let touchLayout: TouchLayout = 'corner';
  try { if (localStorage.getItem('lander-touch-layout') === 'classic') touchLayout = 'classic'; } catch (e) {}

  function applyTouchLayout(layout: TouchLayout) {
    touchLayout = layout;
    try { localStorage.setItem('lander-touch-layout', layout); } catch (e) {}
    if (!tcWrap || !tcZoneLeft || !tcZoneMid || !tcZoneRight || !touchLeft || !touchRight || !touchThrust) return;
    if (layout === 'classic') {
      tcWrap.classList.add('layout-classic');
      tcZoneLeft.appendChild(touchLeft);
      if (touchAbility) tcZoneMid.appendChild(touchAbility);
      tcZoneMid.appendChild(touchThrust);
      tcZoneRight.appendChild(touchRight);
    } else {
      tcWrap.classList.remove('layout-classic');
      tcZoneLeft.appendChild(touchLeft);
      tcZoneLeft.appendChild(touchRight);
      if (touchAbility) tcZoneRight.appendChild(touchAbility);
      tcZoneRight.appendChild(touchThrust);
    }
    if (controlsToggleBtn) controlsToggleBtn.title = `Touch controls: ${layout} (tap to switch)`;
  }

  function toggleTouchLayout() {
    applyTouchLayout(touchLayout === 'corner' ? 'classic' : 'corner');
    if (state === 'playing') toasts.push({ text: `🎮 controls: ${touchLayout}`, t: 2.2 });
  }

  const audio = new AudioEngine();
  const music = new MusicEngine();

  // --- Separate SFX / music toggles + volume sliders ---
  const sfxBtn = root.querySelector('[data-mute-sfx]') as HTMLElement | null;
  const musicBtn = root.querySelector('[data-mute-music]') as HTMLElement | null;
  const pauseBtn = root.querySelector('[data-pause]') as HTMLElement | null;
  const sfxSlider = root.querySelector('[data-vol-sfx]') as HTMLInputElement | null;
  const musicSlider = root.querySelector('[data-vol-music]') as HTMLInputElement | null;
  let sfxOn = true;
  let musicOn = true;
  try {
    const legacy = localStorage.getItem('lander-muted');
    if (legacy === '1') { sfxOn = false; musicOn = false; }
    const s = localStorage.getItem('lander-sfx');
    const m = localStorage.getItem('lander-music');
    if (s !== null) sfxOn = s === '1';
    if (m !== null) musicOn = m === '1';
    const sv = parseInt(localStorage.getItem('lander-sfx-vol') ?? '90', 10);
    const mv = parseInt(localStorage.getItem('lander-music-vol') ?? '75', 10);
    audio.setVolume((isNaN(sv) ? 90 : sv) / 100);
    music.setVolume((isNaN(mv) ? 75 : mv) / 100);
    if (sfxSlider) sfxSlider.value = String(isNaN(sv) ? 90 : sv);
    if (musicSlider) musicSlider.value = String(isNaN(mv) ? 75 : mv);
  } catch (e) {}

  sfxSlider?.addEventListener('input', () => {
    audio.setVolume(parseInt(sfxSlider.value, 10) / 100);
    try { localStorage.setItem('lander-sfx-vol', sfxSlider.value); } catch (e) {}
  });
  musicSlider?.addEventListener('input', () => {
    music.setVolume(parseInt(musicSlider.value, 10) / 100);
    try { localStorage.setItem('lander-music-vol', musicSlider.value); } catch (e) {}
  });

  function applySound() {
    audio.enabled = sfxOn;
    if (!sfxOn) audio.stopThrust();
    music.setEnabled(musicOn && state !== 'start');
    if (sfxBtn) sfxBtn.textContent = sfxOn ? '🔊' : '🔇';
    if (musicBtn) musicBtn.textContent = musicOn ? '🎵' : '🔕';
    if (sfxBtn) sfxBtn.style.opacity = sfxOn ? '1' : '0.5';
    if (musicBtn) musicBtn.style.opacity = musicOn ? '1' : '0.5';
  }
  sfxBtn?.addEventListener('click', () => {
    sfxOn = !sfxOn;
    try { localStorage.setItem('lander-sfx', sfxOn ? '1' : '0'); } catch (e) {}
    applySound();
  });
  musicBtn?.addEventListener('click', () => {
    musicOn = !musicOn;
    try { localStorage.setItem('lander-music', musicOn ? '1' : '0'); } catch (e) {}
    applySound();
  });
  pauseBtn?.addEventListener('click', () => { if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame(); });

  // --- Run state ---
  let state: GameState = 'start';
  let levelIndex = 0;
  let cfg: LevelConfig = levelConfigFor(0, 'pilot');
  let difficulty: Difficulty = 'pilot';
  try {
    const d = localStorage.getItem('lander-diff');
    if (d === 'cadet' || d === 'pilot' || d === 'ace') difficulty = d;
  } catch (e) {}

  function bestFor(d: Difficulty): number {
    return bestForStored(d);
  }

  let pickedUpgrades: UpgradeId[] = [];
  let stats = computeStats([], difficulty);
  let terrain: Terrain;
  let sky: { stars: Star[]; planet: Planet };
  // §8.2: preallocated ring-buffer particle pool (1,200 slots) — replaces
  // the old plain-array `particles: Particle[]` that grew via .push() and
  // was reaped every tick via a fresh `.filter()` allocation.
  const particlePool = new ParticlePool();
  let critters: Critter[] = [];
  let ufos: Ufo[] = [];
  let projectiles: Projectile[] = [];
  let asteroids: Asteroid[] = [];
  // §Commit 6: fuel canister pickups for this level — refuel + small stardust.
  let canisters: Canister[] = [];
  let signalRelays: SignalRelay[] = [];
  let thermalVents: ThermalVent[] = [];
  let shockwaves: ShockwaveRing[] = [];
  let callouts: FloatingCallout[] = [];
  let cleanStreak = 0;
  const unlockedSynergies = new Set<string>();
  let nearMissCooldown = 0;
  let touchdownSlowMoT = 0;
  let landingSquishT = 0;
  let dailyMode = false;
  // §5.1 Alien Diplomacy stack 2+: ally shots fired by friendly UFOs at
  // asteroids (never at the ship). Kept separate from hostile `projectiles`
  // so the existing ship-hit collision loop never has to special-case them.
  let allyProjectiles: { x: number; y: number; vx: number; vy: number; alive: boolean; target: Asteroid }[] = [];

  // --- lander-v10 commit 4a: new-systems scaffolding state (§6) ---
  // §6.1 Noodle piles: a Float32Array parallel to terrain.points, rebuilt on
  // loadLevel. §8.2: noodle strands (pre-absorption) now live in the same
  // fixed-capacity ring-buffer pool pattern as particlePool, rather than an
  // unbounded array grown via .push()/reaped via .filter().
  let noodlePile: Float32Array = new Float32Array(0);
  const noodlePool = new NoodlePool();
  let thrusterParticleTick = 0; // counts thruster-particle emissions for the "every 3rd is a noodle" rule
  // §6.3 Drones — pooled per stats.droneCharges (0 today, no upgrade sets it).
  let drones: Drone[] = [];
  // §6.2 Active-ability slot: live cooldown/charge state per owned ability,
  // rebuilt from stats.abilityDefs whenever it changes (see syncAbilityDefStates).
  let abilityDefStates: AbilityDef[] = [];
  let simTime = 0; // accumulated sim seconds (fixed-step ticks only) — drives asteroid orbits, moved out of the render path per §4.4
  let windPhase = 0;
  let shieldFlash = 0;
  // Spawn-grace immunity: set at loadLevel and on Phoenix revive so a level
  // never kills you before you've had a chance to react — asteroids/UFO
  // shots are harmless while this counts down; terrain crashes still count
  // (piloting mistakes should still matter).
  let invulnT = 0;
  const SPAWN_INVULN_S = 3;
  const REVIVE_INVULN_S = 3;
  let shakeT = 0;
  // v12 Commit 5: hit-stop — freezes physics/frame-timer advancement for a
  // few frames at the moment of impact (set in destroyShip()/handleTouchdown,
  // consumed in loop()). The cheapest, highest-value juice in the plan.
  let hitStopT = 0;
  let introT = 0;
  let celebrateT = 0;
  let bouncesUsed = 0;      // boomerang hull, per level
  let phoenixUsed = 0;      // phoenix feather, per run
  let phoenixFlashT = 0;    // golden revive flash
  let slowmoActive = false; // chrono crystal state, read by draw()
  let runStats: RunStats = { crashes: 0, landings: 0, skips: 0, stardustEarned: 0, startedAt: 0 };

  // --- lander-v10 commit 4b (§7): new-mechanic per-level/per-run state -----
  let lrHoldT = 0;                 // seconds L+R have been held together (gravity flip charge gesture)
  let gravityFlipActiveT = 0;      // seconds remaining of an active gravity reversal
  let gravityFlipCooldownT = 0;    // seconds remaining until gravity flip can trigger again
  let lastLeftTapT = -10;          // performance.now()/1000 of last left tap-down (double-tap detection)
  let lastRightTapT = -10;
  let geckoUsed = 0;               // Gecko Struts charges used this level
  let cheeseUsed = 0;              // Cheese Drill charges used this level
  let bubbleWrapUsed = 0;          // Bubble Wrap Hull charges used this level
  let dropTankJettisoned = false;  // Drop Tanks — fires once per level at half fuel
  let nanoAirborneT = 0;           // Nano-Repair Swarm — seconds airborne accumulator
  let valkyrieUsed = 0;            // Valkyrie Autopilot — per-run charge usage (not reset per level)
  let valkyrieActive = false;      // true while the PD-controller autopilot is flying the ship
  let cosmicDiceRoll: { up: string; down: string } | null = null; // this level's Cosmic Dice pick
  let landedWithDice = false;      // set true at touchdown if cosmic dice was active this level
  let landedWithAutopilot = false; // set true at touchdown if valkyrie autopilot flew the landing
  let moonAngle = 0;               // Pocket Moon orbit angle
  let pendingNextLevel = 1;        // level index to load next — usually levelIndex+1, but Big Crunch advances by 1+doubleProgress
  // §6.2 active-ability effect state (Commit 4b wires the actual behavior):
  let timeBankT = 0;                // seconds of 0.5x slow-mo remaining (Time Bank)
  let singularityT = 0;             // seconds of hazard-freeze remaining (Singularity Anchor)
  let grapplingT = 0;                // seconds remaining winching toward the pad (Grappling Hook)
  let grapplingTargetX = 0, grapplingTargetY = 0;
  let kickPendingLeft = false;       // one-shot flags consumed by step() — set on a detected double-tap
  let kickPendingRight = false;
  let valkyrieThrustOn = false;      // set by runValkyrieAutopilot() each tick — whether the PD controller wants thrust
  let crashTimerId = 0;              // tracked so the crash-screen setTimeout can be cleared on restart/cleanup (Commit 1b)
  let lastCrashReason: LandingFailure = 'hazard';
  let restoreFocus: HTMLElement | null = null;
  // The ready deck teaches a first flight, then retries return straight to
  // the descent. It is deliberately session-local: saved games stay intact.
  let needsReadyDeck = true;

  // Pilot selfie — session-only, in memory (never persisted to disk).
  let pilotPhoto: HTMLCanvasElement | null = null;
  let faceMap: FaceMap = DEFAULT_FACE;
  let cameraStream: MediaStream | null = null;
  let disposed = false;
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let stardust = 0;
  try { stardust = parseInt(localStorage.getItem('lander-stardust') || '0', 10) || 0; } catch (e) {}
  function stardustAdd(n: number) {
    stardust = Math.max(0, stardust + n);
    try { localStorage.setItem('lander-stardust', String(stardust)); } catch (e) {}
    // §Commit 7: track total stardust earned this run for the crash-screen
    // summary — one simple rule (any positive add outside the start screen
    // counts) rather than per-call-site bookkeeping (§5 resolution 5).
    if (n > 0 && state !== 'start') runStats.stardustEarned += n;
  }

  let cosmetics = loadJSON('lander-cosmetics', {
    owned: ['paint_classic', 'trail_ember', 'sky_hearthwood'] as string[],
    paint: 'paint_classic',
    trail: 'trail_ember',
    sky: 'sky_hearthwood',
  });
  if (!Array.isArray(cosmetics.owned)) {
    cosmetics.owned = ['paint_classic', 'trail_ember', 'sky_hearthwood'];
  }
  function saveCosmetics() {
    try { localStorage.setItem('lander-cosmetics', JSON.stringify(cosmetics)); } catch (e) {}
  }
  const equippedPaint = () => PAINTS.find((p) => p.id === cosmetics.paint) ?? PAINTS[0];
  const equippedSky = () => SKIES.find((s) => s.id === cosmetics.sky) ?? SKIES[0];
  function trailColors(): string[] {
    const t = TRAILS.find((x) => x.id === cosmetics.trail) ?? TRAILS[0];
    if (t.colors === 'rainbow') {
      const h = (performance.now() / 18) % 360;
      return [`hsl(${h.toFixed(0)}, 72%, 62%)`, `hsl(${((h + 46) % 360).toFixed(0)}, 72%, 55%)`];
    }
    if (t.colors === 'stardust') return ['#F4EBDA', '#FFE9B0', '#FFC94A'];
    return t.colors;
  }

  let achievements = loadJSON<Record<string, boolean>>('lander-achievements', {});
  let toasts: Toast[] = [];
  function unlockAch(id: string) {
    if (achievements[id]) return;
    achievements[id] = true;
    try { localStorage.setItem('lander-achievements', JSON.stringify(achievements)); } catch (e) {}
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) toasts.push({ text: `🏆 ${def.icon} ${def.name}  ·  +25✨`, t: 4.2 });
    stardustAdd(25);
    audio.raritySting(2);
  }

  let pilotName = '';
  try { pilotName = localStorage.getItem('lander-pilot') || ''; } catch (e) {}

  // --- Meta Progression: Pilot Rank, Ship Chassis, Co-Pilot Charms, Contracts & Codex ---
  let meta: MetaState = sanitizeMetaState(loadJSON('lander-meta-v1', defaultMetaState()));
  function saveMeta() {
    try { localStorage.setItem('lander-meta-v1', JSON.stringify(meta)); } catch (e) {}
  }
  const activeChassis = () => getChassis(meta.chassis);
  const activeCharm = () => getCharm(meta.charm);
  function grantXp(amount: number) {
    if (amount <= 0) return;
    const before = rankForXp(meta.xp).current.level;
    meta.xp += Math.round(amount);
    const after = rankForXp(meta.xp).current;
    saveMeta();
    if (after.level > before) {
      const promoBonus = after.level * 50;
      stardustAdd(promoBonus);
      toasts.push({ text: `🎖 RANK UP: ${after.badge} ${after.title}! +${promoBonus}✨`, t: 4.8 });
      audio.raritySting(4);
    }
  }
  function processContracts(ev: ContractEvent) {
    const done = advanceContracts(meta, ev);
    if (done.length > 0) {
      for (const c of done) {
        stardustAdd(c.rewardDust);
        grantXp(c.rewardXp);
        toasts.push({ text: `📋 CONTRACT: ${c.title} (+${c.rewardDust}✨)`, t: 4.2 });
      }
      audio.raritySting(3);
    }
    saveMeta();
  }
  function applyChassisAndCharmStats() {
    const ch = activeChassis();
    const cm = activeCharm();
    stats.maxFuel = Math.max(40, stats.maxFuel + ch.fuelBonus);
    stats.landingSpeedTol = Math.max(25, stats.landingSpeedTol * ch.speedTolMult);
    stats.rotMult = Math.max(0.4, stats.rotMult * ch.rotMult * (1 + cm.rotBonus));
    stats.thrustPower = Math.max(80, stats.thrustPower * ch.thrustMult);
    stats.massSum += ch.massDelta;
    stats.padBonus += cm.padBonusExtra;
    stats.fuelRegen += ch.passiveFuelRegen;
  }

  let activeRadioLine = '';
  let lastLandingSummary: {
    grade: 'S' | 'A' | 'B';
    gradeLabel: string;
    tags: string[];
    streak: number;
    streakMult: number;
    payout: number;
    xpGained: number;
    radioLine: string;
  } | null = null;
  let rerollUsedThisOffer = false;
  let activeShopTab: 'chassis' | 'charms' | 'cosmetics' | 'codex' = 'chassis';

  // --- Global leaderboard client (Netlify Function + Blobs at /api/scores).
  // Fully optional: if the endpoint isn't there, everything degrades to
  // local bests and the leaderboard screen says so.
  let lbCache: ScoreRow[] | null = null;
  let lbOffline = false;

  async function fetchLeaderboard(): Promise<ScoreRow[] | null> {
    const data = await fetchLeaderboardRemote();
    if (data) {
      lbCache = data;
      lbOffline = false;
      return data;
    }
    lbOffline = true;
    return null;
  }

  async function submitScore(name: string, level: number): Promise<boolean> {
    return submitScoreRemote(name, level, difficulty);
  }

  let width = 0, height = 0, dpr = 1;
  let S = 1.6; // ship render/collision scale

  // Haptic feedback for touch play — no-ops silently on devices/browsers
  // without the Vibration API (desktop, iOS Safari). Kept to short pulses:
  // thrust-start is a tick, landing is a light double-tap, crash is a buzz.
  function haptic(pattern: number | number[]) {
    try { navigator.vibrate?.(pattern); } catch { /* ignore */ }
  }

  // --- Dynamic camera zoom -------------------------------------------------
  // Each level starts at zoom 1 (the full-terrain wide view — the world is
  // exactly one canvas, so 1.0 IS "zoomed out"). As the ship closes on the
  // landing pad the camera lerps smoothly toward CAM_MAX_ZOOM, keeping the
  // ship slightly above the viewport center and clamping the view to the
  // world bounds so the prerendered layers always fill the screen. Render-
  // only: physics, input, and the DOM HUD are untouched.
  const CAM_MAX_ZOOM = 1.12;
  let camZoom = 1, camX = 0, camY = 0, camLastT = 0;
  function updateCamera(t: number) {
    if (state === 'paused') { camLastT = t; return; }
    const dt = Math.min(0.05, Math.max(0, t - (camLastT || t)));
    camLastT = t;
    let target = 1;
    if ((state === 'playing' || state === 'levelComplete') && terrain) {
      const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
      const dist = Math.hypot(ship.x - padCx, ship.y - terrain.pad.y);
      // Begin tightening within ~40% of the level height from the pad,
      // reaching full zoom by ~16%.
      const far = height * 0.42, near = height * 0.16;
      const p = Math.max(0, Math.min(1, (far - dist) / (far - near)));
      const eased = p * p * (3 - 2 * p); // smoothstep — no snapping
      target = 1 + eased * (CAM_MAX_ZOOM - 1);
    }
    camZoom += (target - camZoom) * Math.min(1, dt * 2.5);
    if (Math.abs(camZoom - 1) < 0.002) camZoom = 1;
    const vw = width / camZoom, vh = height / camZoom;
    // Ship slightly above center (focus sits a touch below the ship);
    // clamped so we never show past the world edges — at zoom 1 this
    // collapses to the identity transform.
    let fx = ship.x, fy = ship.y + vh * 0.07;
    fx = Math.max(vw / 2, Math.min(width - vw / 2, fx));
    fy = Math.max(vh / 2, Math.min(height - vh / 2, fy));
    camX = fx; camY = fy;
  }

  // v12 Commit 2: parallax helper — applies a camera transform scaled by
  // `factor` (0 = screen-fixed/infinite distance, 1 = the normal full
  // camera transform) around the same center as the real camera. At
  // camZoom === 1 this collapses to the identity for ANY factor (see
  // parallaxTransform() in perf.ts / __tests__ for the pure math + proof).
  // §Commit 7: when the degradation guard trips, all callers pass 1.0 so
  // every plane renders in lockstep (one effective transform).
  function withParallax(factor: number, fn: () => void) {
    if (!ctx) return;
    // §Commit 7 gate 1: collapse every plane to the same 1.0 (full-camera)
    // transform under degradation — one effective transform, no per-plane
    // drift math, matching the "single transform" acceptance criterion.
    const effFactor = perfGuard.degraded ? 1 : factor;
    const m = parallaxTransform(effFactor, camX, camY, camZoom, width, height);
    ctx.save();
    ctx.translate(m.tx1, m.ty1);
    ctx.scale(m.z, m.z);
    ctx.translate(m.tx2, m.ty2);
    fn();
    ctx.restore();
  }

  // §8.1 static layer cache — rebuilt on loadLevel/resize; terrain layer
  // rebuilds are additionally throttled per-tick via layerCache.tryRebuildTerrain().
  const layerCache = new LayerCache();
  // v12 Commit 1: prerendered vignette — one radial gradient built in
  // resize(), blitted as a single drawImage() at the end of every draw().
  let vignetteCanvas: HTMLCanvasElement | null = null;
  // §8.5 degradation guard — EMA of frame time; halves particle emission and
  // disables star twinkle under sustained load, restores when it recovers.
  const perfGuard = new DegradationGuard();

  const ship = {
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, omega: 0, throttle: 0, fuel: 100, thrusting: false,
    reserveUsed: false,
  };
  let previousPose = { x: ship.x, y: ship.y, angle: ship.angle };
  function syncRenderPose() { previousPose = { x: ship.x, y: ship.y, angle: ship.angle }; }
  function renderedShipPose(alpha: number) {
    const angleDelta = normalizeAngle(ship.angle - previousPose.angle);
    return { ...ship, x: previousPose.x + (ship.x - previousPose.x) * alpha, y: previousPose.y + (ship.y - previousPose.y) * alpha, angle: normalizeAngle(previousPose.angle + angleDelta * alpha) };
  }

  const input = { left: false, right: false, thrust: false };

  // v12 Commit 4: how long thrust has been continuously held (seconds),
  // reset to 0 the instant it releases — drives the flame's 0.25s ramp-in
  // (drawShip's thrustT) instead of it popping to full size every tap.
  let thrustHeldT = 0;

  // v12 Commit 7: ambient life. Shooting stars are screen-space, scheduled
  // against simTime, advanced in updateFrameTimers (frame-time domain —
  // cosmetic, like shakeT). Wind streaks are a fixed pool of 5 reusable
  // slots (no ParticlePool needed at this size), world-space, lazily
  // initialized to random positions/phases on first use.
  let nextShootingStarT = 8 + Math.random() * 14;
  let shootingStar: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  const WIND_STREAK_COUNT = 5;
  let windStreaks: { x: number; y: number; len: number }[] | null = null;

  // Mobile performance mode: coarse-pointer devices on narrow viewports get
  // a lower DPR cap (biggest fill-rate win on phone GPUs) and reduced
  // particle emission from the first frame, instead of waiting for the
  // degradation guard to notice jank mid-run. The guard still layers on top
  // for dynamic conditions.
  let mobilePerf = false;

  // --- Responsive sizing: fill the container, go taller on portrait phones ---
  // Uses visualViewport height (falls back to innerHeight) so the canvas
  // doesn't jump/resize as the mobile browser address bar collapses or
  // reappears during scroll/play — innerHeight changes with the chrome,
  // visualViewport.height is the actually-visible area.
  function viewportHeight() {
    return window.visualViewport?.height ?? window.innerHeight;
  }
  function resize() {
    const rect = canvas.parentElement!.getBoundingClientRect();
    const vh = viewportHeight();
    mobilePerf = window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 820;
    const portrait = vh > window.innerWidth * 1.1;
    let w = Math.min(rect.width, 1200);
    // Portrait aspect raised 1.15 -> 1.45 (and maxH 0.66 -> 0.78 to match):
    // on most phone widths, w*1.15 landed well under 0.66*viewport height,
    // so the *aspect* ratio — not the maxH cap — was the actual limiter,
    // leaving a large unused strip of page below the game (nav hint text +
    // sound row + About collapsible don't come close to filling the other
    // 34% of viewport height). Taller aspect + higher cap means the canvas
    // now claims most of that space instead of leaving it blank.
    const aspect = portrait ? 1.45 : 0.62;
    let h = Math.round(w * aspect);
    const maxH = Math.round(vh * (portrait ? 0.78 : 0.72));
    if (h > maxH && maxH > 160) h = maxH;
    if (Math.abs(w - width) < 2 && Math.abs(h - height) < 2) return;
    const oldW = width, oldH = height;
    width = w;
    height = h;
    // Big ship — the pilot's face is a feature, so it gets real pixels.
    // Scaled to the canvas: ~1.6x on phones up to ~2.3x on desktop.
    S = Math.max(1.6, Math.min(2.3, width / 420));
    dpr = Math.min(window.devicePixelRatio || 1, mobilePerf ? 1.5 : 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (terrain) {
      terrain = generateTerrain(cfg, width, height);
      sky = generateSky(cfg, width, height);
      rebuildLayers();
      if (oldW > 0 && oldH > 0) {
        const sx = width / oldW;
        const sy = height / oldH;
        if (state === 'playing' || state === 'levelComplete' || state === 'paused') {
          ship.x *= sx;
          ship.y *= sy;
          const gy = terrainYAt(terrain.points, ship.x);
          if (ship.y > gy - 12 * S) ship.y = gy - 40;
        }
        for (const a of asteroids) { a.baseX *= sx; a.baseY *= sy; a.x *= sx; a.y *= sy; }
        for (const u of ufos) { u.x *= sx; u.y *= sy; u.baseY *= sy; }
        for (const p of projectiles) { p.x *= sx; p.y *= sy; }
        for (const ap of allyProjectiles) { ap.x *= sx; ap.y *= sy; }
        for (const c of canisters) { c.x *= sx; c.y *= sy; }
        for (const r of signalRelays) { r.x *= sx; r.y *= sy; r.baseY *= sy; }
        for (const cr of critters) { cr.x *= sx; cr.baseY = terrainYAt(terrain.points, cr.x); }
        for (const v of thermalVents) { v.x *= sx; v.groundY = terrainYAt(terrain.points, v.x); }
      }
      syncRenderPose();
    }
    // v12 Commit 1: rebuild the vignette whenever canvas dims change —
    // radial gradient, centered, transparent to rgba(15,10,4,0.22) from
    // 0.62*max(w,h) out to the corner. One-time cost; blitted every frame.
    if (width > 0 && height > 0) {
      const vc = document.createElement('canvas');
      vc.width = width; vc.height = height;
      const vctx = vc.getContext('2d')!;
      const cx = width / 2, cy = height / 2;
      const innerR = 0.62 * Math.max(width, height);
      const outerR = Math.hypot(cx, cy);
      const vgrad = vctx.createRadialGradient(cx, cy, innerR, cx, cy, Math.max(innerR + 1, outerR));
      vgrad.addColorStop(0, 'rgba(15,10,4,0)');
      vgrad.addColorStop(1, 'rgba(15,10,4,0.22)');
      vctx.fillStyle = vgrad;
      vctx.fillRect(0, 0, width, height);
      vignetteCanvas = vc;
    }
  }

  // §8.1: (re)prerenders all three static layers (sky/planet/ridge, star
  // field, terrain) from the current cfg/terrain/sky/width/height. Called on
  // resize() and loadLevel() — both already regenerate terrain/sky from
  // scratch, so the cache would be stale otherwise. Not called per-frame.
  function rebuildLayers() {
    if (!terrain || !sky || width <= 0 || height <= 0) return;
    layerCache.build({
      width, height, cfg, terrain,
      stars: sky.stars, planet: sky.planet, skyTheme: equippedSky(),
      levelIndex,
    });
  }

  function setOverlay(html: string | null) {
    if (!overlay || !overlayContent) return;
    if (html === null) {
      overlay.classList.add('hidden');
      overlayContent.innerHTML = '';
      const focus = restoreFocus;
      restoreFocus = null;
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    } else {
      if (!restoreFocus && document.activeElement instanceof HTMLElement) restoreFocus = document.activeElement;
      overlay.classList.remove('hidden');
      overlayContent.innerHTML = html;
      // Avoid forcing an autofocus outline on initial Start screen paint (Space/Enter
      // already launch via window keydown); preserve autofocus for modal transitions.
      if (state !== 'start') {
        const initialFocus =
          overlayContent.querySelector<HTMLElement>('[data-autofocus]') ??
          overlayContent.querySelector<HTMLElement>('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
        initialFocus?.focus({ preventScroll: true });
      }
      // Crash/level-complete/shop screens can be taller than the canvas and
      // scroll internally (overlay has overflow-y-auto), but if the player
      // had scrolled the *page* down mid-flight (chasing the ship lower on
      // a tall level, or just page bounce on mobile), the sticky site nav
      // can end up covering the top of the game entirely with no obvious
      // way back short of manually scrolling up. Snap the game back into
      // view under the nav every time an overlay opens — #lander-root's
      // scroll-margin-top (game.astro) keeps this clear of the sticky nav.
      if (state !== 'start' && state !== 'ready') {
        root.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  function clearInputs() {
    input.left = input.right = input.thrust = false;
    root.querySelectorAll('[data-touch].is-pressed').forEach((el) => el.classList.remove('is-pressed'));
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    clearInputs();
    ship.throttle = 0;
    syncRenderPose();
    audio.stopThrust();
    music.duck(false);
    setOverlay(`
      <div class="mission-ready text-center max-w-sm mx-auto">
        <p class="mission-kicker">flight paused</p>
        <h2>Take a breath.</h2>
        <button data-action="resume" data-autofocus class="mission-primary mt-5">resume descent</button>
        <div class="flex items-center justify-center gap-4 mt-4 text-xs font-mono">
          <button data-action="restart" class="text-muted hover:text-ink transition-colors cursor-pointer underline underline-offset-2">restart run</button>
          <button data-action="menu" class="text-muted hover:text-ink transition-colors cursor-pointer underline underline-offset-2">back to menu</button>
        </div>
      </div>`);
  }
  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    setOverlay(null);
    lastT = performance.now();
    accumulator = 0;
    canvas.focus({ preventScroll: true });
  }
  // Note: lastT/accumulator are declared below these functions in file order
  // (near the RAF loop) — hoisting via `let` at current position is fine
  // since calls only happen after init; do not reorder declarations.

  function startRun(isDaily: boolean = false) {
    dailyMode = isDaily;
    // Focus the canvas so keyboard input goes to the game, not the page.
    canvas.tabIndex = -1;
    canvas.style.outline = 'none';
    canvas.focus({ preventScroll: true });
    window.clearTimeout(crashTimerId);
    levelIndex = 0;
    pickedUpgrades = [];
    meta.totalRuns += 1;
    saveMeta();
    if (activeChassis().startsWithRandomUncommon) {
      const pool = UPGRADES.filter((u) => u.rarity === 'uncommon' || u.rarity === 'rare');
      const bonusUpg = pool[Math.floor(Math.random() * pool.length)];
      if (bonusUpg) {
        pickedUpgrades.push(bonusUpg.id);
        recordDiscovery(meta, bonusUpg.id);
        saveMeta();
        toasts.push({ text: `☕ ESPRESSO BAY: +${bonusUpg.icon} ${bonusUpg.name}`, t: 3.6 });
      }
    }
    stats = computeStats(pickedUpgrades, difficulty);
    applyChassisAndCharmStats();
    runStats = { crashes: 0, landings: 0, skips: 0, stardustEarned: 0, startedAt: performance.now() };
    phoenixUsed = 0;
    valkyrieUsed = 0; // §7: Valkyrie Autopilot charges are per-run, not per-level
    cleanStreak = 0;
    unlockedSynergies.clear();
    shockwaves = [];
    callouts = [];
    music.ensure();
    loadLevel(0);
    needsReadyDeck = false;
    state = 'playing';
    setOverlay(null);
    applySound();
    if (musicOn) music.start();
  }

  function beginDescent() {
    if (state !== 'ready') return;
    needsReadyDeck = false;
    state = 'playing';
    setOverlay(null);
    toasts.push({ text: 'FOLLOW THE LIT CHEVRONS · GREEN = SAFE', t: 4.8 });
    applySound();
    if (musicOn) music.start();
    canvas.focus({ preventScroll: true });
  }

  function loadLevel(idx: number) {
    levelIndex = idx;
    stats = computeStats(pickedUpgrades, difficulty);
    applyChassisAndCharmStats();
    cfg = levelConfigFor(idx, difficulty);
    activeRadioLine = pickRadioChatter('intro', meta.charm, cfg, idx);
    if (dailyMode) {
      cfg = {
        ...cfg,
        seed: ((cfg.seed ^ dailySeedForDate()) >>> 0) || 1,
        name: `DAILY · ${cfg.name}`,
      };
    }
    terrain = generateTerrain(cfg, width, height);
    sky = generateSky(cfg, width, height);
    ship.x = width * 0.5;
    // Spawn higher (was a flat height*0.1) so there's more altitude — and
    // more time — to read the terrain and pick a landing line before
    // committing to a descent. Player-requested after feeling rushed into
    // landings. Can't just shrink the fraction further on small phones: the
    // top HUD chip row sits ~32px tall, and going much higher than that on
    // a ~450-500px-tall mobile canvas would spawn the ship visually behind
    // the HUD. height*0.05 gives a meaningfully higher spawn (and scales up
    // nicely on taller/desktop canvases), clamped to a 40px floor so it
    // never tucks in under the HUD on short screens.
    ship.y = Math.max(122, height * 0.20);
    ship.vx = (Math.random() - 0.5) * 20;
    ship.vy = 10;
    ship.angle = 0;
    ship.omega = 0;
    ship.throttle = 0;
    syncRenderPose();
    ship.fuel = stats.maxFuel;
    ship.reserveUsed = false;
    particlePool.clear();
    invulnT = SPAWN_INVULN_S;
    critters = generateCritters(cfg, terrain, width);
    ufos = generateUfos(cfg, width, height);
    hackedUfos.clear();
    // §7 Mothership's Favor: +1 friendly escort UFO per stack that shoots
    // asteroids & hostile UFOs (con: "sky gets +1 (friendly) UFO of
    // crowding" — spawned in addition to the level's hazard UFOs, then
    // marked as hacked/friendly immediately below via hackedUfos so
    // updateUfos treats it as an ally from tick one).
    if (stats.escortUfos > 0) {
      const erand = mulberry32(cfg.seed * 919 + 5);
      for (let i = 0; i < stats.escortUfos; i++) {
        const baseY = height * (0.1 + erand() * 0.1);
        const escort: Ufo = {
          x: width * (0.15 + erand() * 0.7), y: baseY, baseY,
          vx: (erand() > 0.5 ? 1 : -1) * (16 + erand() * 10),
          phase: erand() * Math.PI * 2, fireCooldown: 1 + erand() * 1.5, telegraph: 0, alive: true,
        };
        ufos.push(escort);
        hackedUfos.add(escort);
      }
    }
    projectiles = [];
    allyProjectiles = [];
    asteroids = generateAsteroids(cfg, width, height, S);
    canisters = generateCanisters(cfg, terrain, width, idx);
    signalRelays = generateSignalRelays(cfg, terrain, width, height, idx);
    thermalVents = generateThermalVents(cfg, terrain, width, height, idx, (x) => terrainYAt(terrain.points, x));
    shockwaves = [];
    callouts = [];
    nearMissCooldown = 0;
    touchdownSlowMoT = 0;
    landingSquishT = 0;
    windPhase = Math.random() * 10;
    // Snap the camera back to the wide view so every level starts zoomed
    // out with the whole terrain (and the pad) visible.
    camZoom = 1; camX = width / 2; camY = height / 2;
    introT = 2.4;
    celebrateT = 0;
    bouncesUsed = 0;
    // §6.1 Noodle piles reset per level (a pile from a prior level's terrain
    // wouldn't map to this level's new terrain sample points anyway).
    noodlePile = createNoodlePile(terrain.points.length);
    noodlePool.clear();
    // §6.3 Drone pool rebuilt from the current droneCharges stat (0 today).
    drones = buildDronePool(stats.droneCharges);
    // §8.1: fresh terrain/sky this level — rebuild all three static layers.
    rebuildLayers();
    // --- lander-v10 commit 4b (§7): per-level mechanic state resets --------
    lrHoldT = 0;
    gravityFlipActiveT = 0;
    gravityFlipCooldownT = 0;
    lastLeftTapT = -10;
    lastRightTapT = -10;
    geckoUsed = 0;
    cheeseUsed = 0;
    bubbleWrapUsed = 0;
    dropTankJettisoned = false;
    nanoAirborneT = 0;
    valkyrieActive = false;
    valkyrieThrustOn = false;
    timeBankT = 0;
    singularityT = 0;
    grapplingT = 0;
    kickPendingLeft = false;
    kickPendingRight = false;
    thrustHeldT = 0;
    shieldFlash = 0;
    hitStopT = 0;
    phoenixFlashT = 0;
    ship.thrusting = false;
    landedWithDice = false;
    landedWithAutopilot = false;
    moonAngle = 0;
    cosmicDiceRoll = stats.cosmicDiceStacks > 0 ? rollCosmicDice() : null;
    if (cosmicDiceRoll) {
      toasts.push({ text: `🎲 ${cosmicDiceRoll.up} ×2 / ${cosmicDiceRoll.down} ×0.5`, t: 3.5 });
      applyCosmicDice();
    }
    syncAbilityDefStates();
    music.setTension(Math.min(1, idx / 14));
  }

  // §7 Implementation notes: Cosmic Dice pool = {thrustPower, maxFuel,
  // rotMult, landingSpeedTol, windMult, fuelBurnMult}. Each level roll picks
  // TWO DISTINCT stats from this pool: one is doubled, one is halved.
  // fuelBurnMult×0.5 is the "good" halved-side outcome (less fuel burn is a
  // buff), so no sign inversion is needed anywhere — a straight ×2/×0.5 on
  // the raw stat value is correct for every entry in the pool. Delegates to
  // stats.ts's rollCosmicDice (exported there for direct unit testing).
  function rollCosmicDice(): { up: string; down: string } {
    const { up, down } = rollCosmicDiceStat();
    return { up: up as string, down: down as string };
  }

  // Applies the rolled Cosmic Dice pair directly onto the already-computed
  // `stats` object for this level (computeStats itself has no notion of
  // per-level dice rolls — they're layered on top, re-applied every
  // loadLevel via cosmicDiceRoll so re-rolling next level doesn't compound).
  function applyCosmicDice() {
    if (!cosmicDiceRoll) return;
    const up = cosmicDiceRoll.up as keyof ShipStats;
    const down = cosmicDiceRoll.down as keyof ShipStats;
    (stats[up] as number) = (stats[up] as number) * 2;
    (stats[down] as number) = (stats[down] as number) * 0.5;
  }

  // §6.2: rebuilds abilityDefStates from stats.abilityDefs (owned ability
  // ids) each level load — resets charges/cooldowns per level, EXCEPT
  // Phoenix Feather (tracked separately via phoenixUsed, per-run) and
  // Valkyrie Autopilot, which per §7's implementation notes is also
  // per-run (not reset between levels) — its remaining charges carry over,
  // computed as stats.phoenixCharges-style: owned stacks minus valkyrieUsed.
  function syncAbilityDefStates() {
    const counts = new Map<AbilityId, number>();
    for (const id of stats.abilityDefs) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    abilityDefStates = Array.from(counts.entries()).map(([id, stacks]) => {
      if (id === 'valkyrie_autopilot') {
        const totalStacks = pickedUpgrades.filter((u) => u === 'valkyrie_autopilot').length;
        return { id, charges: Math.max(0, totalStacks - valkyrieUsed), maxCharges: totalStacks, cooldown: 0, maxCooldown: 0 };
      }
      if (id === 'time_bank' || id === 'singularity_anchor') {
        return { id, charges: 1, maxCharges: 1, cooldown: 0, maxCooldown: 8 };
      }
      return { id, charges: stacks, maxCharges: stacks, cooldown: 0, maxCooldown: 8 };
    });
    updateAbilityButtonVisibility();
  }

  function updateAbilityButtonVisibility() {
    if (!touchAbility) return;
    touchAbility.classList.toggle('hidden', stats.abilityDefs.length === 0);
  }

  // §6.2: fires the highest-priority ready ability (first match in
  // ABILITY_PRIORITY order). Priority: Valkyrie Autopilot -> Wormhole
  // Pocket -> Time Bank -> Singularity Anchor -> Grappling Hook (§6.2,
  // resolveReadyAbility already enforces this order). No-op if none are
  // owned/ready.
  function fireAbility() {
    if (state !== 'playing' || !terrain) return;
    const def = resolveReadyAbility(abilityDefStates);
    if (!def) return;
    const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;

    // Precondition checks before consuming a charge.
    if (def.id === 'grappling_hook' && Math.hypot(padCx - ship.x, terrain.pad.y - ship.y) > 240) {
      toasts.push({ text: '🪝 too far from pad (>240m)', t: 1.5 });
      return;
    }
    if (def.id === 'wormhole_pocket' && ship.fuel < 12) {
      toasts.push({ text: '🌀 need 12 fuel for wormhole', t: 1.5 });
      return;
    }

    consumeAbilityCharge(def);
    audio.select();
    switch (def.id) {
      case 'valkyrie_autopilot':
        // §7 implementation notes: PD controller, target pad center,
        // descent 30 px/s, angle 0, kp=2.2, kd=1.6 both axes. Disables
        // input and clamps touchdown velocity so it's a guaranteed
        // landing, not a simulation gamble.
        valkyrieActive = true;
        valkyrieUsed += 1;
        break;
      case 'wormhole_pocket': {
        // Teleport 80px toward the pad (+80 per stack) — jump distance
        // scales with how many Wormhole Pocket stacks are owned.
        const stacks = pickedUpgrades.filter((u) => u === 'wormhole_pocket').length;
        const dist = 80 * Math.max(1, stacks);
        const dx = padCx - ship.x;
        const dist2Pad = Math.hypot(dx, terrain.pad.y - ship.y) || 1;
        const jump = Math.min(dist, dist2Pad);
        const nextX = Math.max(6 * S, Math.min(width - 6 * S, ship.x + (dx / dist2Pad) * jump));
        const destGy = terrainYAt(terrain.points, nextX);
        ship.x = nextX;
        if (ship.y > destGy - 14 * S) {
          ship.y = Math.max(18 * S, destGy - 20 * S);
        }
        ship.fuel = Math.max(0, ship.fuel - 12);
        shakeT = Math.max(shakeT, 0.15);
        break;
      }
      case 'time_bank': {
        // 3s of 0.5x slow-mo on demand (+3s bank per stack). Fuel drains
        // at real time during (handled in step() via raw dt for burn).
        const stacks = Math.max(1, pickedUpgrades.filter((u) => u === 'time_bank').length);
        timeBankT += 3 * stacks;
        break;
      }
      case 'singularity_anchor': {
        // Freeze all hazards (UFOs/projectiles/asteroids) 4s/level (+2s
        // per stack).
        const stacks = Math.max(1, pickedUpgrades.filter((u) => u === 'singularity_anchor').length);
        singularityT += 4 + 2 * (stacks - 1);
        break;
      }
      case 'grappling_hook':
        // Fire hook at the pad (already verified within 240px above), winch at 90px/s.
        grapplingT = 3;
        grapplingTargetX = padCx;
        grapplingTargetY = terrain.pad.y - 12 * S;
        break;
    }
  }

  // §7 Valkyrie Autopilot: PD controller targeting the pad center at a
  // descent rate of 30px/s and angle 0. kp=2.2, kd=1.6 on both axes. Sets
  // ship.angle directly (rotation is "free" while the autopilot flies —
  // matching "disable input while active") and valkyrieThrustOn for step()
  // to apply thrust acceleration through the normal thrust path (so fuel
  // burn/particles/audio stay consistent). Deactivates once the ship is on
  // the ground (handled by the normal touchdown path, which clamps landing
  // velocity to tolerance so it always counts as a safe landing).
  function runValkyrieAutopilot(dt: number) {
    if (!terrain) { valkyrieActive = false; return; }
    const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
    const targetVy = 30;
    const kp = 2.2, kd = 1.6;
    const errX = padCx - ship.x;
    const errVx = -ship.vx;
    const desiredAx = kp * errX * 0.01 + kd * errVx * 0.01;
    const targetAngle = Math.max(-0.5, Math.min(0.5, -desiredAx));
    const errAngle = targetAngle - ship.angle;
    ship.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, errAngle * kp));

    const errVy = targetVy - ship.vy;
    valkyrieThrustOn = errVy < -kd * 4 || ship.vy > targetVy;
  }

  function currentWind(c: LevelConfig, t: number) {
    // §7 Cloud Seeder: gust amplitude ×gustMult (defaults 1). §7 Storm
    // Caller: wind always blows toward the pad instead of whatever
    // direction the level rolled — sign of the base wind is flipped to
    // point from ship.x toward the pad center when owned.
    const base = stats.stormTowardPad && terrain
      ? Math.abs(c.wind) * Math.sign((terrain.pad.xStart + terrain.pad.xEnd) / 2 - ship.x || 1)
      : c.wind;
    return base + Math.sin(t * 0.6) * c.windGust * stats.gustMult;
  }

  // §8.5: emission counts below are the "normal" rates; halved (rounded, min
  // 1) when the degradation guard has tripped. `emitCount(n)` centralizes
  // that so every emitter applies the same rule.
  function emitCount(n: number): number {
    // Degraded (guard tripped) halves emission; mobile perf mode trims to
    // 60% preemptively. Degraded wins when both apply.
    const scale = perfGuard.degraded ? 0.5 : mobilePerf ? 0.6 : 1;
    return scale === 1 ? n : Math.max(1, Math.round(n * scale));
  }

  function emitThrusterParticles() {
    const colors = stats.spicyFlame ? ['#9CE056', '#E4F8C8'] : ['#FFF4D6', ...trailColors()];
    const count = emitCount(8);
    const sinA = Math.sin(ship.angle);
    const cosA = Math.cos(ship.angle);
    const ex = -sinA;
    const ey = cosA;
    const rx = cosA;
    const ry = sinA;
    const nozzleX = ship.x + ex * 11 * S;
    const nozzleY = ship.y + ey * 11 * S;

    let groundY = terrain ? terrainYAt(terrain.points, nozzleX) : Infinity;
    if (terrain && groundY - nozzleY < 60 * S && ey > 0.15 && Math.abs(ex) > 0.05) {
      const proj = Math.min(Math.max(groundY - nozzleY, 0), 50 * S);
      const hitGroundY = terrainYAt(terrain.points, nozzleX + (ex / ey) * proj);
      if (hitGroundY < groundY) groundY = hitGroundY;
    }

    for (let i = 0; i < count; i++) {
      const sNorm = Math.random() - Math.random();
      const edge = Math.abs(sNorm);
      const spread = sNorm * 0.068;
      const speed = (210 + (1 - edge) * 55 + Math.random() * 45) * S;
      const a = ship.angle + Math.PI + spread;
      const ax = (10.5 + Math.random() * 2.2) * S;
      const lat = sNorm * 0.9 * S;
      const px = ship.x + ex * ax + rx * lat;
      const py = ship.y + ey * ax + ry * lat;
      const vx = Math.sin(a) * speed + ship.vx * 0.72;
      const vy = -Math.cos(a) * speed + ship.vy * 0.72;
      let life = 0.082 + (1 - edge) * 0.028 + Math.random() * 0.024;

      if (vy > 1 && groundY < Infinity) {
        const dist = groundY - py - 2;
        if (dist <= 0) continue;
        const ratio = (2.4 * dist) / vy;
        if (ratio < 1) {
          const tHit = -Math.log(1 - ratio) / 2.4243;
          if (tHit < life) life = tHit;
        }
      }

      particlePool.alloc(
        px,
        py,
        vx,
        vy,
        colors[Math.floor(Math.random() * colors.length)],
        life,
        (0.75 + (1 - edge) * 0.55) * S,
        0,
        { kind: PARTICLE_SPARK }
      );
    }

    // Continuous faint tail wash widening gently with distance to ~110-160 px in climb
    const tailCount = emitCount(4);
    for (let i = 0; i < tailCount; i++) {
      const isTip = i === 0 || (i === 1 && tailCount > 2 && thrusterParticleTick % 3 === 0);
      const sNorm = Math.random() - Math.random();
      const edge = Math.abs(sNorm);
      const axialSpeed = (isTip ? 395 + Math.random() * 60 : 380 + Math.random() * 65) * S;
      const latSpeed = sNorm * (isTip ? 0.145 : 0.115) * axialSpeed;
      const ax = (10.5 + Math.random() * 2.8) * S;
      const lat = sNorm * 0.95 * S;
      const px = ship.x + ex * ax + rx * lat;
      const py = ship.y + ey * ax + ry * lat;
      const vx = ex * axialSpeed + rx * latSpeed + ship.vx * 0.72;
      const vy = ey * axialSpeed + ry * latSpeed + ship.vy * 0.72;
      let life = isTip ? 0.17 + Math.random() * 0.02 : 0.128 + Math.random() * 0.024;

      if (vy > 1 && groundY < Infinity) {
        const dist = groundY - py - 2;
        if (dist <= 0) continue;
        const ratio = (2.4 * dist) / vy;
        if (ratio < 1) {
          const tHit = -Math.log(1 - ratio) / 2.4243;
          if (tHit < life) life = tHit;
        }
      }

      particlePool.alloc(
        px,
        py,
        vx,
        vy,
        colors[Math.floor(Math.random() * colors.length)],
        life,
        (0.4 + (1 - edge) * 0.25) * S,
        0,
        { kind: PARTICLE_SPARK }
      );
    }

    // Subtle, short-lived cryo-vapor wisp trailing sustained burns
    if (thrusterParticleTick % 8 === 7) {
      const smokeX = nozzleX + ex * 2 * S;
      const smokeY = nozzleY + ey * 2 * S;
      const smokeSize = (0.95 + Math.random() * 0.45) * S;
      const smokeSpeed = 52 * S;
      const svx = ex * smokeSpeed + ship.vx * 0.55 + (Math.random() - 0.5) * 10;
      const svy = ey * smokeSpeed + ship.vy * 0.55;
      let smokeLife = 0.19;

      if (svy > 1 && groundY < Infinity) {
        const smokeDist = groundY - smokeY - smokeSize * 1.5;
        if (smokeDist <= 0) return;
        const tSmoke = smokeDist / svy;
        if (tSmoke < smokeLife) smokeLife = tSmoke;
      }

      particlePool.alloc(
        smokeX,
        smokeY,
        svx,
        svy,
        'rgba(182, 200, 228, 0.11)',
        smokeLife,
        smokeSize,
        0,
        { kind: PARTICLE_SMOKE, grow: perfGuard.degraded ? 2 : 4 }
      );
    }
  }

  // §6.1: emits `stacks` noodle strands from the engine, mirroring
  // emitThrusterParticles' spawn geometry. Accepts a stack-count multiplier
  // per the plan (×n emission). §8.2: routed through the pooled NoodlePool
  // instead of `noodles.push(makeNoodle(...))`. §8.5: also halved under
  // sustained frame-time pressure, same as regular thruster particles.
  function emitNoodles(stacks: number) {
    const count = emitCount(Math.max(1, Math.round(stacks)));
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.6;
      const speed = (50 + Math.random() * 40) * S;
      const a = ship.angle + Math.PI + spread;
      noodlePool.alloc(
        ship.x - Math.sin(ship.angle) * 12 * S,
        ship.y + Math.cos(ship.angle) * 12 * S,
        Math.sin(a) * speed + ship.vx * 0.3,
        -Math.cos(a) * speed + ship.vy * 0.3
      );
    }
  }

  let dustAccum = 0;

  function emitDust(groundY: number, alt = 0) {
    const t = 1 - Math.max(0, alt) / (80 * S);
    if (t <= 0) {
      dustAccum = 0;
      return;
    }

    const intensity = t * Math.sqrt(t);
    const budgetScale = emitCount(10) / 10;
    const degraded = perfGuard.degraded;
    dustAccum += 4.0 * intensity * budgetScale * (degraded ? 0.9 : 1);
    const count = Math.floor(dustAccum);
    if (count <= 0) return;
    dustAccum -= count;

    const sampleDx = 12 * S;
    const slopeR = Math.max(-0.6, Math.min(0.6, (terrainYAt(terrain.points, ship.x + sampleDx) - groundY) / sampleDx));
    const slopeL = Math.max(-0.6, Math.min(0.6, (terrainYAt(terrain.points, ship.x - sampleDx) - groundY) / sampleDx));

    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const slope = side > 0 ? slopeR : slopeL;
      const px = ship.x + side * (1.5 + Math.random() * (5 + 10 * (1 - t))) * S;
      const py = terrainYAt(terrain.points, px);
      const isHaze = !degraded && Math.random() < 0.18;

      if (isHaze) {
        const speed = (18 + 30 * intensity) * S * (0.6 + Math.random() * 0.7);
        const vx = side * speed + ship.vx * 0.25;
        const vy = slope * speed * 0.5 + 3.5 * S;
        const alpha = (0.18 + 0.12 * intensity).toFixed(2);
        const color = Math.random() < 0.5
          ? `rgba(196,174,136,${alpha})`
          : `rgba(176,154,118,${alpha})`;
        particlePool.alloc(
          px,
          py - 1.5 * S,
          vx,
          vy,
          color,
          0.9 + Math.random() * 0.5,
          (1.4 + Math.random() * 1.0) * S,
          0,
          { kind: PARTICLE_SMOKE, grow: (2.2 + Math.random() * 1.8) * S }
        );
      } else {
        const speed = (45 + 65 * intensity) * S * (0.65 + Math.random() * 0.7);
        const vx = side * speed + ship.vx * 0.35;
        const lift = (2.8 + Math.random() * 3.8 + 1.8 * intensity) * S;
        const vy = slope * speed - lift;
        const alpha = Math.min(0.82, 0.30 + 0.36 * intensity + Math.random() * 0.16).toFixed(2);
        const r = Math.random();
        const color = r < 0.35
          ? `rgba(214,194,158,${alpha})`
          : r < 0.75
            ? `rgba(196,174,136,${alpha})`
            : `rgba(158,136,102,${alpha})`;
        particlePool.alloc(
          px,
          py - (0.5 + Math.random() * 1.5) * S,
          vx,
          vy,
          color,
          0.65 + Math.random() * 0.45,
          (0.65 + Math.random() * 1.15) * S,
          7.5 * S,
          { kind: PARTICLE_DOT }
        );
      }
    }
  }

  // v12 Commit 5: recomposed from one uniform 50-dot burst into a real
  // particle vocabulary — a white impact flash, rotating debris chunks,
  // additive sparks, buoyant smoke, plus the original dot spread. Total
  // emission (1+12+18+14+20=65) stays close to the v11 budget (50).
  // v12 Commit 5: a satisfying ground "poof" under the landing confetti —
  // 16 dust dots kicked outward both directions along the ground.
  // Swarm Round 3 pass 1: layered contact event — fast ground sheet,
  // additive contact sparks, and a growing smoke billow that settles.
  function emitLandingDustRing(groundY: number) {
    // Fast ground-hugging regolith sheet kicked outward in both directions
    const sheetCount = emitCount(12);
    for (let i = 0; i < sheetCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const speed = (65 + Math.random() * 85) * S;
      particlePool.alloc(
        ship.x + dir * (4 + Math.random() * 8) * S,
        groundY - (1 + Math.random() * 2) * S,
        dir * speed,
        -(8 + Math.random() * 18) * S,
        Math.random() > 0.45 ? 'rgba(220,200,164,0.88)' : 'rgba(196,174,136,0.82)',
        0.38 + Math.random() * 0.28,
        (1.8 + Math.random() * 1.8) * S,
        55
      );
    }

    // Immediate surface-skimming contact streaks legible across t=0 and the next frames
    const sparkCount = emitCount(8);
    for (let i = 0; i < sparkCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const speed = (90 + Math.random() * 100) * S;
      particlePool.alloc(
        ship.x + dir * (3 + Math.random() * 8) * S,
        groundY - (1 + Math.random() * 1.5) * S,
        dir * speed,
        -(6 + Math.random() * 18) * S,
        Math.random() > 0.4 ? '#FFF4DC' : '#FFC94A',
        0.28 + Math.random() * 0.18,
        (2.1 + Math.random() * 0.9) * S,
        85,
        { kind: PARTICLE_SPARK }
      );
    }

    // Irregular, low-hugging dust billow built from varied small-to-medium puffs
    const billowCount = emitCount(16);
    const billowTones = ['214,194,158', '196,174,136', '176,154,118'];
    for (let i = 0; i < billowCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const speed = (10 + Math.random() * 46) * S;
      const tone = billowTones[Math.floor(Math.random() * billowTones.length)];
      const alpha = (0.32 + Math.random() * 0.56).toFixed(2);
      particlePool.alloc(
        ship.x + dir * (2 + Math.random() * 14) * S,
        groundY - (1 + Math.random() * 3.5) * S,
        dir * speed,
        -(2 + Math.random() * 11) * S,
        `rgba(${tone},${alpha})`,
        0.45 + Math.random() * 0.50,
        (1.8 + Math.random() * 3.4) * S,
        0,
        { kind: PARTICLE_SMOKE, grow: (3.2 + Math.random() * 5.0) * S }
      );
    }
  }

  function explode() {
    const flashAngle = Math.random() * Math.PI * 2;
    const lobeAngle = flashAngle + 2.0 + Math.random() * 0.9;
    const flashLayers = [
      {
        color: 'rgba(232,116,66,0.09)',
        life: 0.125,
        size: 23.5 * S,
        dx: Math.cos(flashAngle + 1.1) * 2.4 * S,
        dy: Math.sin(flashAngle + 1.1) * 1.9 * S,
      },
      {
        color: 'rgba(244,146,64,0.12)',
        life: 0.11,
        size: 19 * S,
        dx: Math.cos(lobeAngle + 1.3) * 2.7 * S,
        dy: Math.sin(lobeAngle + 1.3) * 2.1 * S,
      },
      {
        color: 'rgba(255,174,72,0.16)',
        life: 0.098,
        size: 15.5 * S,
        dx: Math.cos(flashAngle - 0.6) * 2.8 * S,
        dy: Math.sin(flashAngle - 0.6) * 2.2 * S,
      },
      {
        color: 'rgba(255,194,86,0.26)',
        life: 0.088,
        size: 12.5 * S,
        dx: Math.cos(flashAngle) * 3.4 * S,
        dy: Math.sin(flashAngle) * 2.7 * S,
      },
      {
        color: 'rgba(255,212,108,0.32)',
        life: 0.08,
        size: 11 * S,
        dx: Math.cos(lobeAngle) * 3.0 * S,
        dy: Math.sin(lobeAngle) * 2.4 * S,
      },
      {
        color: 'rgba(255,230,152,0.48)',
        life: 0.072,
        size: 9 * S,
        dx: (Math.random() - 0.5) * 2.2 * S,
        dy: (Math.random() - 0.5) * 1.8 * S,
      },
      {
        color: 'rgba(255,244,206,0.74)',
        life: 0.062,
        size: 7.2 * S,
        dx: (Math.random() - 0.5) * 1.3 * S,
        dy: (Math.random() - 0.5) * 1.1 * S,
      },
      {
        color: '#FFF9EC',
        life: 0.055,
        size: 5.8 * S,
        dx: 0,
        dy: 0,
      },
    ];
    const flashCount = Math.min(flashLayers.length, emitCount(flashLayers.length));
    for (const layer of flashLayers.slice(flashLayers.length - flashCount)) {
      particlePool.alloc(
        ship.x + layer.dx,
        ship.y + layer.dy,
        0,
        0,
        layer.color,
        layer.life,
        layer.size
      );
    }

    const chunkColors = ['#E2B04A', '#EFE4CE', '#5A4326', '#3B2C16'];
    const chunkCount = emitCount(14);
    for (let i = 0; i < chunkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (40 + Math.random() * 90) * S;
      const color = chunkColors[Math.floor(Math.random() * chunkColors.length)] ?? '#5A4326';
      particlePool.alloc(
        ship.x, ship.y, Math.cos(a) * speed, Math.sin(a) * speed * 0.75 - 15 * S,
        color,
        0.75 + Math.random() * 0.45,
        (2.2 + Math.random() * 2.2) * S,
        320,
        { kind: PARTICLE_CHUNK, vrot: (Math.random() - 0.5) * 16 }
      );
    }

    const sparkColors = ['#FFF2B8', '#FFC94A', '#F08A3C'];
    const sparkCount = emitCount(20);
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (90 + Math.random() * 210) * S;
      const color = sparkColors[Math.floor(Math.random() * sparkColors.length)] ?? '#FFC94A';
      particlePool.alloc(
        ship.x, ship.y, Math.cos(a) * speed, Math.sin(a) * speed - 25 * S,
        color,
        0.32 + Math.random() * 0.55,
        (1.2 + Math.random() * 1.4) * S,
        85,
        { kind: PARTICLE_SPARK }
      );
    }

    const smokeCount = emitCount(12);
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (8 + Math.random() * 28) * S;
      const alpha = (0.26 + Math.random() * 0.18).toFixed(2);
      const color = Math.random() > 0.45
        ? `rgba(188,170,142,${alpha})`
        : `rgba(148,132,110,${alpha})`;
      particlePool.alloc(
        ship.x, ship.y, Math.cos(a) * speed, Math.sin(a) * speed * 0.4 - (4 + Math.random() * 10) * S,
        color,
        0.85 + Math.random() * 0.45,
        (2.2 + Math.random() * 2.4) * S,
        16,
        // §Commit 7 gate 4: smoke `grow` halves under degradation.
        { kind: PARTICLE_SMOKE, grow: perfGuard.degraded ? 4 : 8 }
      );
    }

    const emberColors = ['#E87442', '#F2A33C', '#FFC94A', '#F4EBDA'];
    const dotCount = emitCount(16);
    for (let i = 0; i < dotCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (65 + Math.random() * 175) * S;
      const color = emberColors[Math.floor(Math.random() * emberColors.length)] ?? '#E87442';
      particlePool.alloc(
        ship.x, ship.y, Math.cos(a) * speed, Math.sin(a) * speed - 30 * S,
        color,
        0.55 + Math.random() * 0.65,
        (0.9 + Math.random() * 1.4) * S,
        75
      );
    }

    const dustCount = emitCount(22);
    for (let i = 0; i < dustCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const vx = dir * (25 + Math.random() * 165) * S;
      const vy = -(6 + Math.random() * 28) * S;
      particlePool.alloc(
        ship.x + (Math.random() - 0.5) * 10 * S,
        ship.y + 4 * S,
        vx,
        vy,
        Math.random() > 0.45 ? 'rgba(196,174,136,0.48)' : 'rgba(148,124,88,0.42)',
        0.55 + Math.random() * 0.5,
        (1.3 + Math.random() * 2.0) * S,
        14
      );
    }

    shakeT = 0.55;
  }

  function confetti() {
    const chunkColors = ['#FFC94A', '#E2B04A', '#E87442', '#F4EBDA', '#C97B3D'];
    const chunkCount = emitCount(24);
    for (let i = 0; i < chunkCount; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = (85 + Math.random() * 105) * S;
      particlePool.alloc(
        ship.x, ship.y - 8 * S,
        Math.cos(a) * speed, Math.sin(a) * speed,
        chunkColors[Math.floor(Math.random() * chunkColors.length)],
        0.85 + Math.random() * 0.45,
        (2.2 + Math.random() * 2.0) * S,
        420,
        { kind: PARTICLE_CHUNK, vrot: (Math.random() - 0.5) * 14 }
      );
    }

    const sparkColors = ['#FFC94A', '#F4EBDA', '#E87442'];
    const sparkCount = emitCount(12);
    for (let i = 0; i < sparkCount; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const speed = (110 + Math.random() * 115) * S;
      particlePool.alloc(
        ship.x, ship.y - 8 * S,
        Math.cos(a) * speed, Math.sin(a) * speed,
        sparkColors[Math.floor(Math.random() * sparkColors.length)],
        0.35 + Math.random() * 0.3,
        (1.4 + Math.random() * 0.8) * S,
        320,
        { kind: PARTICLE_SPARK }
      );
    }
  }

  function normalizeAngle(a: number) {
    let x = a % (Math.PI * 2);
    if (x > Math.PI) x -= Math.PI * 2;
    if (x < -Math.PI) x += Math.PI * 2;
    return x;
  }

  // §8.2: advances the pool in place — zero allocations, zero Array.filter.
  function simulateParticles(dt: number) {
    particlePool.simulate(dt);
  }

  // --- Frame-rate-driven cosmetic timers -------------------------------------
  // Not physics: screen shake, toast fade, phoenix flash, and the level-intro
  // banner are pure visual timers and run once per rendered frame (frameDt),
  // outside the fixed-timestep physics accumulator. See §4.1.
  function updateFrameTimers(frameDt: number) {
    if (state === 'paused') return;
    if (shakeT > 0) shakeT -= frameDt;
    if (phoenixFlashT > 0) phoenixFlashT -= frameDt;
    if (toasts.length) {
      for (const toast of toasts) toast.t -= frameDt;
      toasts = toasts.filter((x) => x.t > 0);
    }
    if (state !== 'playing') {
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        shockwaves[i].age += frameDt;
        if (shockwaves[i].age >= shockwaves[i].duration) shockwaves.splice(i, 1);
      }
      if (state === 'levelComplete') {
        simulateParticles(frameDt);
        if (celebrateT > 0) {
          celebrateT -= frameDt;
          if (celebrateT <= 0) showLevelComplete();
        }
        return;
      }
      slowmoActive = false;
      simulateParticles(frameDt);
      return;
    }
    if (introT > 0) introT -= frameDt;

    // v12 Commit 7: shooting stars — own motion/life advance here (frame-
    // time domain, same as shakeT/phoenixFlashT above), spawn scheduled
    // against simTime (set by step()'s fixed-timestep tick). Never spawns
    // while the degradation guard is tripped.
    if (shootingStar) {
      shootingStar.life -= frameDt;
      shootingStar.x += shootingStar.vx * frameDt;
      shootingStar.y += shootingStar.vy * frameDt;
      if (shootingStar.life <= 0) shootingStar = null;
    }
    if (!perfGuard.degraded && simTime >= nextShootingStarT) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      shootingStar = {
        x: Math.random() * width,
        y: height * Math.random() * 0.33,
        vx: dir * 420,
        vy: 160,
        life: 0.7,
      };
      nextShootingStarT = simTime + 8 + Math.random() * 14;
    }

    // v12 Commit 7: wind streak advancement — a fixed 5-slot pool (lazily
    // seeded to random positions on first use), reused every frame rather
    // than pooled. Positions wrap at the canvas edges.
    if (terrain) {
      const windNow = currentWind(cfg, windPhase);
      if (Math.abs(windNow) > 12 && !perfGuard.degraded) {
        if (!windStreaks) {
          windStreaks = [];
          for (let i = 0; i < WIND_STREAK_COUNT; i++) {
            windStreaks.push({ x: Math.random() * width, y: height * Math.random() * 0.6, len: 30 + Math.random() * 30 });
          }
        }
        for (const s of windStreaks) {
          s.x += windNow * 6 * frameDt;
          if (s.x > width + s.len) s.x = -s.len;
          if (s.x < -s.len) s.x = width + s.len;
        }
      }
    }
  }

  // --- Fixed-timestep physics tick (§4.1–§4.4) --------------------------------
  // Called from the RAF loop's accumulator `while (acc >= DT) { step(DT); ... }`.
  // `dt` is always the fixed physics tick (DT), scaled by the Chrono Crystal
  // slow-mo world-time-scale (0.75) when active — see `pdt` below. Fuel drain
  // and cooldowns intentionally use the UNSCALED `dt` (raw tick time), exactly
  // as the legacy per-frame code used raw frame dt for those — that's the
  // Chrono Crystal tradeoff (world slows, fuel clock doesn't).
  function step(dt: number) {
    if (state !== 'playing') return;
    previousPose = { x: ship.x, y: ship.y, angle: ship.angle };

    // Chrono Crystal: the world runs at 0.75^n below 120m (§5.1 — stacks
    // compound the slow-mo depth, not just its presence) — but the fuel
    // clock doesn't care (that's the tradeoff), so drains use raw dt.
    const altNow = terrain ? terrainYAt(terrain.points, ship.x) - ship.y : 999;
    slowmoActive = stats.slowmo && altNow < 120;
    const pdt = slowmoActive ? dt * chronoTimeScale(stats.chronoStacks) : dt;

    simTime += pdt;
    windPhase += pdt;

    // §6.2/§7 ability duration timers tick on raw dt (not slowed further by
    // Chrono, matching how other cooldowns already use raw dt in this fn).
    if (timeBankT > 0) timeBankT = Math.max(0, timeBankT - dt);
    if (singularityT > 0) singularityT = Math.max(0, singularityT - dt);
    if (grapplingT > 0) grapplingT = Math.max(0, grapplingT - dt);
    // Time Bank: while banked seconds remain, the world runs at 0.5x — an
    // always-available slow-mo layered independently of Chrono Crystal.
    const timeBankActive = timeBankT > 0;
    const effPdt = timeBankActive ? pdt * 0.5 : pdt;

    // §7 Gravity Flip Coil: hold L+R for 1s to trigger a reversal (duration
    // stats.gravityFlipDuration, cooldown 8s). Active reversal flips the
    // sign of gravity for its duration.
    if (gravityFlipCooldownT > 0) gravityFlipCooldownT = Math.max(0, gravityFlipCooldownT - dt);
    if (gravityFlipActiveT > 0) gravityFlipActiveT = Math.max(0, gravityFlipActiveT - dt);
    const bothHeld = input.left && input.right;
    if (stats.gravityFlipCharges > 0 && bothHeld && gravityFlipActiveT <= 0 && gravityFlipCooldownT <= 0) {
      lrHoldT += dt;
      if (lrHoldT >= 1) {
        gravityFlipActiveT = stats.gravityFlipDuration;
        gravityFlipCooldownT = 8;
        lrHoldT = 0;
        audio.select();
      }
    } else if (!bothHeld) {
      lrHoldT = 0;
    }
    // §7 Air Brakes: hold L+R (independent of the gravity-flip gesture —
    // both can be owned at once) damps velocity 20%/stack per second while
    // held, burning 3 fuel/s.
    if (stats.airBrakes > 0 && bothHeld && ship.fuel > 0) {
      const damp = Math.min(0.95, 0.2 * stats.airBrakes * dt);
      ship.vx *= (1 - damp);
      ship.vy *= (1 - damp);
      ship.fuel = Math.max(0, ship.fuel - 3 * dt);
    }

    // §7 Kick Thrusters: double-tap L or R fires a sideways impulse. Tap
    // edges are detected in keydown/bindTouch (see input.left/.right
    // transition handlers below) via lastLeftTapT/lastRightTapT timestamps
    // that get stamped on press; here we just consume the resulting
    // one-shot `kickPending` flags set by those handlers.
    if (kickPendingLeft) {
      kickPendingLeft = false;
      if (stats.kickThrusters > 0 && ship.fuel >= 4) {
        ship.vx -= 60 * stats.kickThrusters;
        ship.fuel = Math.max(0, ship.fuel - 4);
        shakeT = Math.max(shakeT, 0.08);
      }
    }
    if (kickPendingRight) {
      kickPendingRight = false;
      if (stats.kickThrusters > 0 && ship.fuel >= 4) {
        ship.vx += 60 * stats.kickThrusters;
        ship.fuel = Math.max(0, ship.fuel - 4);
        shakeT = Math.max(shakeT, 0.08);
      }
    }

    // Crisp, snappy rotation with subtle upright settle near 0° when releasing keys
    const targetOmega = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 3.6 * stats.rotMult;
    if (valkyrieActive && terrain) {
      runValkyrieAutopilot(effPdt);
      ship.omega = 0;
    } else {
      const response = targetOmega === 0 ? 42 : 36;
      ship.omega += (targetOmega - ship.omega) * (1 - Math.exp(-response * effPdt));
      ship.angle = normalizeAngle(ship.angle + clampRotationDelta(ship.omega * effPdt));
      if (targetOmega === 0 && Math.abs(ship.angle) < 0.055 && Math.abs(ship.omega) < 0.25) {
        ship.angle *= Math.exp(-18 * effPdt);
      }
    }

    // --- §4.2 Mass & drag model -------------------------------------------
    const mass = effectiveMass({ massSum: stats.massSum, areaSum: stats.areaSum });
    const area = effectiveArea({ massSum: stats.massSum, areaSum: stats.areaSum });
    const gravMultFloored = clampGravityProduct(cfg.gravity, stats.gravityMult * (stats.antigravPaint > 0 ? 1 : 1));
    // §7 Gravity Flip Coil: while active, gravity's sign flips (still
    // respects the §4.5 "product >= 1 px/s^2" floor magnitude, just signed).
    const gravitySign = gravityFlipActiveT > 0 ? -1 : 1;

    // Gravity + wind
    ship.vy += gravitySign * gravityAccel(cfg.gravity, gravMultFloored, mass) * effPdt;
    ship.vx += windAccel(currentWind(cfg, windPhase), stats.windMult, area, mass) * effPdt;

    // §7 Pad Tractor Winch: below 100m, gentle pull toward pad center
    // (8 px/s² × stack count).
    if (stats.padPull > 0 && terrain) {
      const alt = terrainYAt(terrain.points, ship.x) - ship.y;
      if (alt < 100) {
        const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
        const dir = Math.sign(padCx - ship.x);
        ship.vx += dir * stats.padPull * effPdt;
      }
    }

    // §7 Storm Caller pull is folded into currentWind() above (wind always
    // toward the pad); nothing further needed here.

    // §7 Grappling Hook: while winching, pull the ship toward the hooked
    // pad point at 90px/s (overrides normal drift on that axis).
    if (grapplingT > 0) {
      const dx = grapplingTargetX - ship.x;
      const dy = grapplingTargetY - ship.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 90;
      ship.vx = (dx / d) * speed;
      ship.vy = (dy / d) * speed;
    }

    // Zero-lag thrust: immediate ignition on press, crisp cutoff on release
    if (input.thrust && ship.fuel > 0 && !valkyrieActive) {
      ship.throttle = 1;
    } else {
      ship.throttle = Math.max(0, ship.throttle - (1 / 0.025) * effPdt);
    }
    if (ship.fuel <= 0 || valkyrieActive) ship.throttle = 0;
    ship.thrusting = ship.throttle > 0 && ship.fuel > 0 && !valkyrieActive;
    const autopilotThrusting = valkyrieActive && valkyrieThrustOn;
    if (ship.thrusting || autopilotThrusting) {
      ship.thrusting = true;
      const a = thrustAccel(stats.thrustPower, mass);
      const effectiveThrottle = autopilotThrusting ? 1 : ship.throttle;
      ship.vx += Math.sin(ship.angle) * a * effectiveThrottle * effPdt;
      ship.vy -= Math.cos(ship.angle) * a * effectiveThrottle * effPdt;
      // §7 Black Hole Engine: thrust costs zero fuel below 25% of the tank.
      const freeThrust = stats.blackholeReserve > 0 && ship.fuel <= stats.maxFuel * 0.25;
      if (!freeThrust) {
        ship.fuel = Math.max(0, ship.fuel - 22 * stats.fuelBurnMult * effectiveThrottle * dt);
      }
      emitThrusterParticles();
      // §6.1 Spaghetti Engine: every 3rd thruster particle is a noodle
      // instead, when the upgrade is owned (noodleStacks > 0). Emission
      // rate scales ×n with stack count.
      if (stats.noodleStacks > 0 && thrusterParticleTick % 3 === 0) {
        emitNoodles(stats.noodleStacks);
      }
      thrusterParticleTick += 1;
      audio.startThrust();
      music.duck(true);
    } else {
      // §7 Dyson Sail: +4 fuel/s ALWAYS, even thrusting (added below as a
      // flat regen rate) — but here (engines off) all engines-off regen
      // sources (Fuel Scoop, Solar Wings) apply as before.
      if (stats.fuelRegen > 0) {
        ship.fuel = Math.min(stats.maxFuel, ship.fuel + stats.fuelRegen * dt);
      }
      audio.stopThrust();
      music.duck(false);
    }
    // v12 Commit 4: track continuous-thrust duration for the flame's
    // ramp-in (drawShip's thrustT = min(1, thrustHeldT / 0.25)).
    thrustHeldT = ship.thrusting ? thrustHeldT + dt : 0;

    // v12 Commit 9: critters brace and kick up dust when the ship thrusts
    // within 55px of them. Cheap at <=6 critters; particle emission is
    // owned by main.ts (world.ts's drawCritters is render-only, I1).
    if (ship.thrusting) {
      for (const critter of critters) {
        if (Math.hypot(critter.x - ship.x, critter.baseY - ship.y) < 55) {
          for (let i = 0; i < emitCount(2); i++) {
            particlePool.alloc(
              critter.x + (Math.random() - 0.5) * 4,
              critter.baseY - 1,
              (Math.random() - 0.5) * 50,
              -(10 + Math.random() * 20),
              Math.random() > 0.5 ? 'rgba(185,164,128,0.5)' : 'rgba(122,100,70,0.5)',
              0.4 + Math.random() * 0.3,
              (1.5 + Math.random() * 1.5) * S,
              14
            );
          }
        }
      }
    }
    // Dyson Sail — always-on regen regardless of thrust state (§7 table:
    // "+4 fuel/s regen ALWAYS (even thrusting)").
    if (stats.sailRegen > 0) {
      ship.fuel = Math.min(stats.maxFuel, ship.fuel + stats.sailRegen * dt);
    }
    // §7 Nano-Repair Swarm: every N seconds airborne, +1 shield charge
    // (banked up to `stacks`, i.e. Nano-Repair upgrade count).
    if (stats.nanoRegenSec > 0 && terrain) {
      const alt = terrainYAt(terrain.points, ship.x) - ship.y;
      if (alt > 20) {
        nanoAirborneT += dt;
        const nanoStacks = pickedUpgrades.filter((u) => u === 'nano_repair').length;
        if (nanoAirborneT >= stats.nanoRegenSec && stats.shieldCharges < nanoStacks) {
          nanoAirborneT = 0;
          stats.shieldCharges += 1;
          toasts.push({ text: '🔧 +1 shield charge', t: 1.6 });
        }
      } else {
        nanoAirborneT = 0;
      }
    }

    // §7 Hover Module: below 60m, auto-limit descent to 40px/s while fuel
    // lasts (6 fuel/s while hovering).
    if (stats.hoverModule > 0 && terrain) {
      const alt = terrainYAt(terrain.points, ship.x) - ship.y;
      if (alt < 60 && ship.vy > 40 && ship.fuel > 0) {
        ship.vy = 40;
        ship.fuel = Math.max(0, ship.fuel - 6 * dt);
      }
    }

    // --- §4.3 Swept integration + terrain collision -------------------------
    const x0 = ship.x, y0 = ship.y, vx0 = ship.vx, vy0 = ship.vy;
    let x1 = x0 + ship.vx * effPdt;
    let y1 = y0 + ship.vy * effPdt;
    // §7 Bounce Bumpers: screen-edge bounces become lossless (no 0.4 energy
    // loss) plus a small outward boost, instead of the default lossy bounce.
    const bumperOwned = pickedUpgrades.includes('bounce_bumpers');
    if (x1 < 6 * S) {
      x1 = 6 * S;
      ship.vx = bumperOwned ? Math.abs(ship.vx) * 1.15 : ship.vx * -0.4;
    }
    if (x1 > width - 6 * S) {
      x1 = width - 6 * S;
      ship.vx = bumperOwned ? -Math.abs(ship.vx) * 1.15 : ship.vx * -0.4;
    }
    if (y1 < 18 * S) { y1 = 18 * S; ship.vy = Math.max(0, ship.vy); }
    const vx1 = ship.vx, vy1 = ship.vy;

    const contact = sweptGroundContact(terrain, x0, y0, vx0, vy0, x1, y1, vx1, vy1, 9 * S);
    if (contact.hit) {
      ship.x = contact.x;
      ship.y = contact.y;
      ship.vx = contact.vx;
      ship.vy = contact.vy;
    } else {
      ship.x = x1;
      ship.y = y1;
    }

    // §Commit 6: fuel canister pickups — swept ship-motion segment vs. each
    // alive canister's position.
    for (const c of canisters) {
      if (!c.alive) continue;
      if (sweptSegmentCircleHit(x0, y0, ship.x, ship.y, c.x, c.y, 12 * S)) {
        c.alive = false;
        ship.fuel = Math.min(stats.maxFuel, ship.fuel + 20);
        stardustAdd(5);
        toasts.push({ text: '⛽ +20 fuel · +5✨', t: 1.6 });
        audio.select();
      }
    }

    // Moving pad — ping-pongs between baseX ± range along its pre-flattened
    // corridor (baseX is a fixed origin; see generateTerrain).
    if (cfg.movingPad) {
      const shift = terrain.pad.vx * effPdt;
      terrain.pad.xStart += shift;
      terrain.pad.xEnd += shift;
      const center = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
      if ((terrain.pad.vx > 0 && center >= terrain.pad.baseX + terrain.pad.range) ||
          (terrain.pad.vx < 0 && center <= terrain.pad.baseX - terrain.pad.range)) {
        terrain.pad.vx *= -1;
      }
    }

    simulateParticles(effPdt);
    if (shieldFlash > 0) shieldFlash -= dt;
    if (invulnT > 0) invulnT -= dt;

    // §7 Tailwind Turbine: +1 fuel/s per 10 wind speed, ×stack count.
    if (stats.tailwindTurbine > 0) {
      const windSpeed = Math.abs(currentWind(cfg, windPhase));
      ship.fuel = Math.min(stats.maxFuel, ship.fuel + (windSpeed / 10) * stats.tailwindTurbine * dt);
    }

    // §7 Drop Tanks jettison — purely cosmetic, fires once per level at
    // half fuel: spawns 2 tank-shaped particles with gravity that despawn
    // on terrain contact (they're just regular pooled particles with a
    // slightly larger size/darker color to read as "tanks", reusing the
    // same particle system splat/dust effects already use).
    if (stats.dropTankStacks > 0 && !dropTankJettisoned && ship.fuel <= stats.maxFuel * 0.5) {
      dropTankJettisoned = true;
      // "mass +0.04 (0 after jettison)" — the con is real, not just
      // cosmetic: dropping the tanks removes their mass contribution.
      stats.massSum = Math.max(-0.8, stats.massSum - 0.04 * stats.dropTankStacks);
      for (const side of [-1, 1]) {
        particlePool.alloc(
          ship.x + side * 9 * S, ship.y + 4 * S,
          side * 20 + ship.vx * 0.4, ship.vy * 0.2 - 10,
          '#8a6a3c', 1.6, 2.6 * S, 140
        );
      }
    }

    // §7 Terraformer: below 40m, smooths terrain beneath the ship (radius
    // +40% per stack). terraform() mutates terrain.points in place, which
    // invalidates layerCache's cached terrain canvas (§8.1) — mark it dirty;
    // the actual repaint is throttled to at most once per REBUILD_INTERVAL_S
    // (0.5s) below, so a ship hovering in place doesn't thrash the cache
    // even though terraform() itself runs every physics tick it's active.
    if (pickedUpgrades.includes('terraformer') && terrain) {
      const alt = terrainYAt(terrain.points, ship.x) - ship.y;
      if (alt < 40) {
        const tfStacks = pickedUpgrades.filter((u) => u === 'terraformer').length;
        const radius = 50 * Math.pow(1.4, tfStacks - 1);
        terraform(terrain.points, ship.x, radius, 0.35 * dt);
        layerCache.markTerrainDirty();
      }
    }

    // §6.1 Noodle piles: advance falling strands (deposit on terrain
    // contact), decay existing piles, and drop dead strands. Cheap no-ops
    // when noodlePile is empty / no noodles are airborne.
    //
    // Note on §8.1 caching: unlike terraform(), pile height changes do NOT
    // mark layerCache's terrain canvas dirty. Piles decay a little every
    // single tick they're non-empty, so baking them into the cached canvas
    // would force a rebuild almost every frame — exactly the per-frame churn
    // §8.1 exists to eliminate. Instead drawNoodlePiles() renders the height
    // map as a cheap live overlay directly over the blitted terrain each
    // frame (bounded by segment count, not a full canvas repaint), which is
    // both correct (always current) and fast.
    if (noodlePile.length > 0 || noodlePool.slots.some((s) => s.alive)) {
      noodlePool.simulate(noodlePile, terrain.points, terrainYAt, pdt, stats.noodleStacks);
      decayNoodlePile(noodlePile, pdt);
    }

    // §6.3 Drones: advance orbit angles. Pool is empty (droneCharges=0)
    // until an upgrade sets it — updateDrones on an empty array is a no-op.
    if (drones.length > 0) updateDrones(drones, pdt);

    // §6.2 Ability cooldowns tick on raw dt (cooldowns aren't slowed by
    // Chrono Crystal), matching the fuel-drain convention elsewhere in step().
    if (abilityDefStates.length > 0) tickAbilityCooldowns(abilityDefStates, dt);

    // §6.4/§8.1: terraform() (above) may have marked layerCache's terrain
    // canvas dirty this tick. Repaint it now if dirty AND the throttle
    // window (REBUILD_INTERVAL_S = 0.5s) has elapsed since the last
    // repaint — layerCache.tryRebuildTerrain owns both the dirty-flag check
    // and the throttle internally (built on the same shouldRebuild() guard
    // entities.ts exports).
    layerCache.tryRebuildTerrain(simTime);

    // Ground proximity dust while thrusting
    const groundY = terrainYAt(terrain.points, ship.x);
    const dustAlt = groundY - ship.y;
    if (ship.thrusting && dustAlt < 80 * S) emitDust(groundY, dustAlt);
    else dustAccum = 0;

    // Ground collision (swept contact above already resolved tunneling;
    // this still routes into the existing touchdown/crash logic).
    if (contact.hit) {
      handleTouchdown(groundY);
    }

    // §7 Pocket Moon: orbiting moonlet — permanently blocks projectiles and
    // shatters any asteroid it touches. Also applies a small sinusoidal tug
    // to the ship (con: "sinusoidal tug ±10 px/s²").
    if (stats.pocketMoon > 0) {
      moonAngle += dt * 0.9;
      ship.vx += Math.sin(moonAngle * 1.7) * 10 * dt;
      const moonR = 32 + 6 * (stats.pocketMoon - 1);
      const moonX = ship.x + Math.cos(moonAngle) * moonR;
      const moonY = ship.y + Math.sin(moonAngle) * moonR;
      for (const a of asteroids) {
        if (a.alive && Math.hypot(moonX - a.x, moonY - a.y) < a.r + 6 * S) {
          a.alive = false;
          stardustAdd(3);
        }
      }
    }

    // §7 Singularity Anchor: while active, freezes all hazards (asteroids,
    // UFOs, projectiles) — skip their update entirely this tick.
    const hazardsFrozen = singularityT > 0;

    // §4.4: asteroid motion + collision now live in entities.ts, driven by
    // simTime (accumulated physics-tick time), not performance.now() — and
    // are no longer computed/mutated inside draw().
    if (!hazardsFrozen) updateAsteroids(asteroids, simTime);
    if (state === 'playing') {
      const hit = findAsteroidHit(asteroids, ship.x, ship.y, 8 * S);
      if (hit && invulnT <= 0) {
        if (stats.asteroidMiner > 0) {
          // §7 Asteroid Miner: contact shatters the asteroid instead of
          // hurting the ship — +10 fuel, a small random kick, +10 stardust.
          hit.alive = false;
          ship.fuel = Math.min(stats.maxFuel, ship.fuel + 10);
          const kickAngle = Math.random() * Math.PI * 2;
          ship.vx += Math.cos(kickAngle) * 60;
          ship.vy += Math.sin(kickAngle) * 60;
          stardustAdd(10);
          toasts.push({ text: '⛏️ +10 fuel · +10✨', t: 1.4 });
        } else if (stats.pocketMoon > 0) {
          // A permanently-orbiting moonlet also protects on direct contact.
          hit.alive = false;
        } else if (stats.shieldCharges > 0) {
          stats.shieldCharges -= 1;
          shieldFlash = 0.5;
          ship.vx *= -0.5; ship.vy *= -0.5;
        } else if (stats.bubbleWrapCharges > bubbleWrapUsed) {
          bubbleWrapUsed += 1;
          ship.vy = Math.max(-80, ship.vy * -0.4);
          ship.vx *= 0.5;
          shakeT = Math.max(shakeT, 0.2);
        } else {
          destroyShip();
        }
      } else if (!hit && invulnT <= 0 && nearMissCooldown <= 0 && Math.hypot(ship.vx, ship.vy) > 35) {
        const graze = asteroids.find((a) => a.alive && Math.hypot(a.x - ship.x, a.y - ship.y) < a.r + 24 * S);
        if (graze) {
          nearMissCooldown = 1.8;
          stardustAdd(5);
          grantXp(5);
          const sub =
            meta.charm === 'charm_scout' ? 'SCOUT: WOOF! TOO CLOSE!' :
            meta.charm === 'charm_theo' ? 'THEO: *UNBOTHERED PURR*' :
            meta.charm === 'charm_thermos' ? "DIDN'T SPILL A DROP" :
            meta.charm === 'charm_buckaroo' ? 'YEEHAW! CLOSE SHAVE!' :
            'DARING NEAR MISS';
          callouts.push({
            x: ship.x,
            y: ship.y - 22,
            text: 'CLOSE CALL! +5✨',
            subtext: sub,
            color: '#FFC94A',
            age: 0,
            duration: 1.45,
            scale: 0.92,
          });
        }
      }
    }

    if (!hazardsFrozen) updateUfos(pdt);

    // v13 FX & arcade loops: shockwaves, floating callouts, signal relays, near-misses, re-entry sparks
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      shockwaves[i].age += dt;
      if (shockwaves[i].age >= shockwaves[i].duration) shockwaves.splice(i, 1);
    }
    for (let i = callouts.length - 1; i >= 0; i--) {
      callouts[i].age += dt;
      if (callouts[i].age >= callouts[i].duration) callouts.splice(i, 1);
    }
    if (nearMissCooldown > 0) nearMissCooldown = Math.max(0, nearMissCooldown - dt);
    if (touchdownSlowMoT > 0) touchdownSlowMoT = Math.max(0, touchdownSlowMoT - dt);
    if (landingSquishT > 0) landingSquishT = Math.max(0, landingSquishT - dt);

    // v13 Lunar Thermal Updraft Vents: lift ship gently when flying through a plume
    if (state === 'playing' && thermalVents.length > 0) {
      for (const v of thermalVents) {
        if (
          Math.abs(ship.x - v.x) < v.width * 0.56 &&
          ship.y > v.groundY - v.height &&
          ship.y < v.groundY
        ) {
          const heightFactor = 1 - Math.max(0, (v.groundY - ship.y) / v.height) * 0.45;
          ship.vy -= v.liftAccel * heightFactor * pdt;
          if (!perfGuard.degraded && Math.random() < 0.25) {
            particlePool.alloc(
              ship.x + (Math.random() - 0.5) * 18,
              ship.y + 8,
              (Math.random() - 0.5) * 14,
              -42 - Math.random() * 28,
              '#82F0DC',
              0.38,
              1.6
            );
          }
        }
      }
    }

    // v13 Apollo-style directional regolith dust wash when hovering near the lunar surface
    if (state === 'playing' && ship.thrusting && terrain && !perfGuard.degraded) {
      const gyNow = terrainYAt(terrain.points, ship.x);
      const altWash = gyNow - ship.y;
      if (altWash > 0 && altWash < 95 && Math.random() < 0.55) {
        const proximity = 1 - altWash / 95;
        for (const side of [-1, 1] as const) {
          const speedOut = (35 + proximity * 85) * (0.7 + Math.random() * 0.6);
          particlePool.alloc(
            ship.x + side * (6 + Math.random() * 10),
            gyNow - 2,
            side * speedOut,
            -8 - Math.random() * 18 * proximity,
            Math.random() < 0.5 ? '#C8BCA4' : '#9B8F78',
            0.42 + Math.random() * 0.28,
            2.2 + proximity * 2.4,
            12,
            { kind: PARTICLE_SMOKE, grow: perfGuard.degraded ? 3 : 6 }
          );
        }
      }
    }

    // Bob & collect optional mid-air Signal Relay Rings
    for (const r of signalRelays) {
      if (r.collected) continue;
      r.y = r.baseY + Math.sin(simTime * 1.8 + r.phase) * 7;
      if (state === 'playing' && Math.hypot(ship.x - r.x, ship.y - r.y) < r.radius + 11 * S) {
        r.collected = true;
        const fuelGain = Math.round(stats.maxFuel * 0.15);
        const dustGain = 8 + levelIndex * 2;
        ship.fuel = Math.min(stats.maxFuel, ship.fuel + fuelGain);
        stardustAdd(dustGain);
        grantXp(15);
        processContracts({ relays: 1 });
        audio.select();
        shockwaves.push({
          x: r.x,
          y: r.y,
          radius: r.radius * 0.6,
          maxRadius: r.radius * 2.8,
          color: '#74E0F5',
          age: 0,
          duration: 0.45,
          lineWidth: 2.6,
        });
        callouts.push({
          x: r.x,
          y: r.y - 12,
          text: 'RELAY SYNCED!',
          subtext: `+${fuelGain} fuel · +${dustGain}✨`,
          color: '#74E0F5',
          age: 0,
          duration: 1.5,
          scale: 1.05,
        });
        for (let k = 0; k < 12; k++) {
          const ang = (Math.PI * 2 * k) / 12;
          const spd = 45 + Math.random() * 55;
          particlePool.alloc(
            r.x, r.y, Math.cos(ang) * spd, Math.sin(ang) * spd,
            k % 2 ? '#74E0F5' : '#FFC94A', 0.42, 1.8, 30,
            { kind: PARTICLE_SPARK }
          );
        }
      }
    }

    // Close-call near-miss reward against asteroids & hostile UFO shots
    if (state === 'playing' && nearMissCooldown <= 0 && invulnT <= 0) {
      let grazed = false;
      for (const a of asteroids) {
        if (!a.alive) continue;
        const d = Math.hypot(ship.x - a.x, ship.y - a.y) - a.r - 8 * S;
        if (d > 0 && d < 22) { grazed = true; break; }
      }
      if (!grazed) {
        for (const p of projectiles) {
          if (!p.alive) continue;
          const d = Math.hypot(ship.x - p.x, ship.y - p.y) - 9 * S;
          if (d > 0 && d < 22) { grazed = true; break; }
        }
      }
      if (grazed) {
        nearMissCooldown = 1.6;
        stardustAdd(5);
        callouts.push({
          x: ship.x,
          y: ship.y - 22,
          text: 'CLOSE CALL!',
          subtext: '+5✨',
          color: '#FFC94A',
          age: 0,
          duration: 1.2,
          scale: 0.96,
        });
      }
    }

    // Re-entry friction sparks when plummeting fast
    if (state === 'playing' && ship.vy > 115 && !perfGuard.degraded && Math.random() < 0.35) {
      particlePool.alloc(
        ship.x + (Math.random() - 0.5) * 14 * S,
        ship.y + 9 * S,
        ship.vx * 0.25 + (Math.random() - 0.5) * 35,
        -Math.abs(ship.vy) * 0.25 - 20,
        Math.random() < 0.5 ? '#FFCA6B' : '#E86A38',
        0.24,
        1.4,
        20,
        { kind: PARTICLE_SPARK }
      );
    }

    // Fuel-out safety net — reserve chute fires once per level.
    if (ship.fuel <= 0 && stats.reserveCharges > 0 && !ship.reserveUsed && ship.vy > 80) {
      ship.reserveUsed = true;
      ship.vy *= 0.25;
      ship.vx *= 0.6;
      audio.chuteDeploy();
    }
  }

  // Central destruction path: Phoenix Feather intercepts any lethal hit,
  // once per run — golden flash, back to the top with 60% fuel.
  function destroyShip(reason: LandingFailure = 'hazard') {
    if (stats.phoenixCharges > phoenixUsed) {
      phoenixUsed += 1;
      explode();
      hitStopT = 0.095;
      phoenixFlashT = 0.9;
      ship.x = width * 0.5;
      ship.y = height * 0.12;
      ship.vx = 0;
      ship.vy = 10;
      ship.angle = 0;
      ship.omega = 0;
      ship.throttle = 0;
      ship.fuel = Math.round(stats.maxFuel * 0.6);
      invulnT = REVIVE_INVULN_S;
      audio.phoenix();
      unlockAch('ach_phoenix');
      return;
    }
    runStats.crashes += 1;
    cleanStreak = 0;
    lastCrashReason = reason;
    clearInputs();
    ship.thrusting = false;
    ship.throttle = 0;
    audio.stopThrust();
    music.duck(false);
    explode();
    hitStopT = 0.095;
    audio.crash();
    haptic([40, 30, 60]);
    state = 'crashed';
    crashTimerId = window.setTimeout(showCrashScreen, 1050);
  }

  function handleTouchdown(groundY: number) {
    let speed = Math.hypot(ship.vx, ship.vy);
    const angle = Math.abs(normalizeAngle(ship.angle));
    const onPad = ship.x > terrain.pad.xStart - stats.padBonus / 2 &&
                  ship.x < terrain.pad.xEnd + stats.padBonus / 2;
    // §Commit 6: the optional high-risk/high-reward bonus pad counts as a
    // valid landing surface everywhere onPad currently gates the safe-
    // landing logic; onBonus is also tracked separately so a safe landing
    // there can pay out its own 3x bonus below.
    const bp = terrain.bonusPad;
    const onBonus = !!bp && ship.x > bp.xStart - stats.padBonus / 2 && ship.x < bp.xEnd + stats.padBonus / 2;
    const onAnyPad = onPad || onBonus;

    // §7 Valkyrie Autopilot: guaranteed landing — clamp touchdown velocity
    // to tolerance so it's never a gamble (§7 implementation notes).
    if (valkyrieActive) {
      ship.vx = Math.min(Math.abs(ship.vx), stats.landingSpeedTol * 0.4) * Math.sign(ship.vx || 1);
      ship.vy = Math.min(ship.vy, stats.landingSpeedTol * 0.7);
      ship.angle = 0;
      speed = Math.hypot(ship.vx, ship.vy);
      valkyrieActive = false;
      landedWithAutopilot = true;
    }

    // §7 Sticky Landing Pads: horizontal speed forgiven ×1.2^stacks while on
    // the pad (applied to the effective speed check, not the real velocity).
    // §7 Rocket Skates: too-fast-but-level landings convert to a slide —
    // speed tol ×2 (via slideLandingMult) when angle < tol/2 (tighter angle
    // requirement than a normal safe landing).
    let effSpeedTol = stats.landingSpeedTol;
    if (onAnyPad && stats.stickyPadStacks > 0) effSpeedTol *= Math.pow(1.2, stats.stickyPadStacks);
    const padVelocity = onPad ? { vx: terrain.pad.vx, vy: 0 } : undefined;
    const relSpeed = padVelocity ? Math.hypot(ship.vx - padVelocity.vx, ship.vy - padVelocity.vy) : speed;
    let sliding = false;
    if (onAnyPad && stats.slideLanding > 0 && angle < stats.landingAngleTol / 2 && relSpeed < effSpeedTol * stats.slideLandingMult) {
      sliding = true;
      effSpeedTol = effSpeedTol * stats.slideLandingMult;
    }
    const landing = evaluateLanding({
      vx: ship.vx, vy: ship.vy, angle: ship.angle, onPad: onAnyPad,
      speedTolerance: effSpeedTol, angleTolerance: stats.landingAngleTol,
      padVelocity,
    });
    const safe = landing.safe;

    ship.y = groundY - 9 * S;

    if (safe) {
      clearInputs();
      ship.thrusting = false;
      audio.stopThrust();
      music.duck(false);
      runStats.landings += 1;
      landedWithDice = stats.cosmicDiceStacks > 0 && !!cosmicDiceRoll;
      if (sliding) { ship.vx *= 0.3; ship.vy = 0; shakeT = Math.max(shakeT, 0.1); }
      // §7 Big Crunch Drive: each landing advances (1 + stacks) levels,
      // crediting stardust/best-level for every level advanced (§7
      // implementation notes: "stardust and best-level credit for both
      // levels" — generalized here to N levels for N stacks).
      const levelsAdvanced = 1 + stats.doubleProgress;
      const completed = levelIndex + levelsAdvanced;
      if (completed > bestFor(difficulty)) saveBest(difficulty, completed);
      audio.landingSuccess();
      confetti();
      emitLandingDustRing(groundY);
      hitStopT = 0.04;
      haptic([15, 40, 15]);

      // Stardust payout — deeper levels and harder modes pay more. Credited
      // once per level advanced (Big Crunch: both/all levels get paid).
      const diffMult = difficulty === 'ace' ? 2 : difficulty === 'pilot' ? 1.5 : 1;
      let payout = 0;
      for (let lv = levelIndex + 1; lv <= completed; lv++) {
        payout += Math.round((5 + lv * 2) * diffMult);
      }
      // §7 Golden Goose: +50✨ per landing, ×n stacks (one payout per
      // landing event, not per level advanced).
      if (stats.eggLevels > 0) payout += 50 * stats.eggLevels;
      if (cfg.surge) payout = Math.round(payout * 1.5);
      if (onBonus && !onPad) payout = Math.round(payout * 3);
      // §7 Stardust Condenser / Midas Hull: multiply the whole payout.
      payout = Math.round(payout * stats.stardustMult * stats.midasMult);

      // v13 Landing style grading (S / A / B) + Clean Streak multiplier
      const activePad = onBonus && !onPad && bp ? bp : terrain.pad;
      const style = evaluateLandingStyle({
        shipX: ship.x,
        padX1: activePad.xStart,
        padX2: activePad.xEnd,
        impactSpeed: landing.totalSpeed,
        speedTolerance: stats.landingSpeedTol,
        fuelRatio: stats.maxFuel > 0 ? ship.fuel / stats.maxFuel : 0,
        streakBefore: cleanStreak,
      });
      cleanStreak = style.nextStreak;
      const chStyleMult = activeChassis().styleDustMult;
      const streakCharmMult = style.nextStreak >= 2 ? 1 + activeCharm().streakDustBonus : 1;
      payout = Math.round(payout * style.totalMult * chStyleMult * streakCharmMult);
      stardustAdd(payout);

      const xpGained = 20 + (levelIndex + 1) * 5 + (style.grade === 'S' ? 20 : style.grade === 'A' ? 8 : 0);
      meta.totalLandings += 1;
      if (style.grade === 'S') meta.totalSRanks += 1;
      grantXp(xpGained);
      processContracts({
        landings: 1,
        sRanks: style.grade === 'S' ? 1 : 0,
        reachedLevel: completed,
        fuelSaver: style.tags.includes('FUEL SAVER') ? 1 : 0,
      });

      const radioLine = pickRadioChatter(style.grade === 'S' ? 's_rank' : 'landing', meta.charm, cfg, levelIndex);
      lastLandingSummary = {
        grade: style.grade,
        gradeLabel: style.gradeLabel,
        tags: style.tags,
        streak: style.nextStreak,
        streakMult: style.streakMult,
        payout,
        xpGained,
        radioLine,
      };
      rerollUsedThisOffer = false;

      const gradeCol = style.grade === 'S' ? '#FFC94A' : style.grade === 'A' ? '#9CE056' : '#F4EBDA';
      const subParts = [...style.tags];
      if (style.nextStreak >= 2) subParts.push(`${style.nextStreak}× STREAK (${style.streakMult}×)`);
      callouts.push({
        x: ship.x,
        y: ship.y - 26,
        text: `${style.grade}-RANK · ${style.gradeLabel}! +${payout}✨`,
        subtext: subParts.length ? subParts.join(' · ') : undefined,
        color: gradeCol,
        age: 0,
        duration: 2.1,
        scale: style.grade === 'S' ? 1.15 : 1.0,
      });
      shockwaves.push({
        x: ship.x,
        y: groundY,
        radius: 4 * S,
        maxRadius: style.grade === 'S' ? 54 * S : 40 * S,
        color: gradeCol,
        age: 0,
        duration: 0.55,
        lineWidth: style.grade === 'S' ? 3.2 : 2.4,
      });
      if (style.grade === 'S') {
        touchdownSlowMoT = 0.42;
      }
      toasts.push({ text: `${style.grade}-RANK +${payout}✨`, t: 2.2 });

      // Achievement checks
      unlockAch('ach_first');
      if (completed >= 5) unlockAch('ach_l5');
      if (completed >= 10) unlockAch('ach_l10');
      if (completed >= 20) unlockAch('ach_l20');
      if (completed >= 5 && difficulty === 'ace') unlockAch('ach_ace5');
      if (speed < 15) unlockAch('ach_feather');
      if (Math.abs(ship.x - (terrain.pad.xStart + terrain.pad.xEnd) / 2) < 6) unlockAch('ach_bullseye');
      if (ship.fuel < 5) unlockAch('ach_fumes');
      if (pickedUpgrades.length >= 8) unlockAch('ach_hoarder');
      if (slowmoActive) unlockAch('ach_chrono');
      if (completed >= 5 && pickedUpgrades.length === 0) unlockAch('ach_minimalist');
      // §7 new achievements
      if (pickedUpgrades.length >= 20) unlockAch('ach_hoarder2');
      if (hasFiveStacksOfAnyUpgrade()) unlockAch('ach_stack5');
      if (landedWithDice) unlockAch('ach_dice');
      if (landedWithAutopilot) unlockAch('ach_autopilot');
      if (stats.doubleProgress > 0 && completed >= 15) unlockAch('ach_crunch');
      if (runStats.skips >= 3) unlockAch('ach_skip3');

      ship.vx = 0; ship.vy = 0; ship.angle = 0; ship.omega = 0; ship.throttle = 0;
      landingSquishT = 0.36;
      state = 'levelComplete';
      celebrateT = 1.15;
      // levelIndex is advanced by loadLevel(levelIndex + levelsAdvanced) —
      // stash the target so showLevelComplete's "pick an upgrade" flow (and
      // skipUpgrade) both advance by the right amount for Big Crunch.
      pendingNextLevel = levelIndex + levelsAdvanced;
    } else if (stats.slopeLandCharges > geckoUsed && angle <= 0.35 && !onPad) {
      // §7 Gecko Struts: safe landing on any <=0.35 rad slope, anywhere —
      // does NOT complete the level, awards half stardust, refuels +15.
      geckoUsed += 1;
      const diffMult = difficulty === 'ace' ? 2 : difficulty === 'pilot' ? 1.5 : 1;
      const payout = Math.round(((5 + (levelIndex + 1) * 2) * diffMult) * 0.5);
      stardustAdd(payout);
      toasts.push({ text: `🦎 +${payout}✨ · gecko landing`, t: 2 });
      ship.fuel = Math.min(stats.maxFuel, ship.fuel + 15);
      ship.vx = 0; ship.vy = 0; ship.angle = 0;
      shakeT = 0.1;
    } else if (stats.cheeseDrillCharges > cheeseUsed) {
      // §7 Cheese Drill: touchdown anywhere drills +15 fuel — does NOT
      // complete the level.
      cheeseUsed += 1;
      ship.fuel = Math.min(stats.maxFuel, ship.fuel + 15);
      ship.vx = 0; ship.vy = -30; ship.angle = 0;
      shakeT = 0.15;
      toasts.push({ text: '🧀 +15 fuel · drilled', t: 1.6 });
    } else if (stats.bounceCharges > bouncesUsed && speed < stats.landingSpeedTol * 2.2) {
      // Boomerang Hull: eat the impact, spring back up, lose some fuel.
      bouncesUsed += 1;
      ship.fuel = Math.max(0, ship.fuel - 15);
      ship.vy = -Math.abs(ship.vy) * 0.55;
      ship.vx *= 0.7;
      ship.y = groundY - 10 * S;
      shakeT = 0.2;
      emitDust(groundY);
      audio.boing();
      unlockAch('ach_boing');
    } else if (stats.shieldCharges > 0) {
      stats.shieldCharges -= 1;
      shieldFlash = 0.5;
      ship.vy = -Math.abs(ship.vy) * 0.35;
      ship.vx *= 0.4;
      shakeT = 0.25;
    } else if (stats.bubbleWrapCharges > bubbleWrapUsed) {
      // §7 Bubble Wrap Hull: fatal impact -> huge slow bounce.
      bubbleWrapUsed += 1;
      ship.vy = Math.max(-80, ship.vy * -0.4);
      ship.vx *= 0.5;
      shakeT = 0.25;
      emitDust(groundY);
    } else if (noodlePile.length > 0 && checkNoodleSquish(noodlePile, terrain.points, ship.x).squish) {
      // §6.1 Spaghetti Engine touchdown rule: a fatal terrain impact lands
      // on a tall-enough noodle pile instead of crashing. Works anywhere on
      // terrain (not just the pad) and does NOT complete the level — only a
      // safe pad landing (the `safe` branch above) does that.
      const result = checkNoodleSquish(noodlePile, terrain.points, ship.x);
      applyNoodleSquish(noodlePile, result);
      ship.vx = 0;
      ship.vy = NOODLE_SQUISH_VY;
      shakeT = 0.15;
      emitDust(groundY);
      audio.splat();
      unlockAch('ach_pasta');
    } else {
      // §6.5 Quantum Duplicate death-save: 50% chance per stack, each stack
      // an independent extra roll (so n stacks give a compounding chance to
      // survive, not just n flat attempts at the same 50%).
      if (stats.ghostSave > 0) {
        let saved = false;
        for (let i = 0; i < stats.ghostSave; i++) {
          if (Math.random() < 0.5) { saved = true; break; }
        }
        if (saved) {
          ship.vx = 0; ship.vy = -40;
          shakeT = 0.2;
          return;
        }
      }
      destroyShip(landing.reason === 'off-pad' ? 'off-pad' : landing.reason === 'tilt' ? 'tilted' : 'too-fast');
    }
  }

  // §7: helper for ach_stack5 — does the current picked-upgrade list
  // contain 5+ copies of any single upgrade id?
  function hasFiveStacksOfAnyUpgrade(): boolean {
    const counts = new Map<UpgradeId, number>();
    for (const id of pickedUpgrades) counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const n of counts.values()) if (n >= 5) return true;
    return false;
  }

  // §7 UFO Hacker: the first N UFOs each level (N = stack count) become
  // allies that shoot other (hostile) UFOs instead of the ship. Tracked via
  // ufoHackerAllyCount + a per-UFO marker set (WeakSet-like via index on
  // the ufo object itself, since Ufo has no free boolean field — we key off
  // array position through a Set of converted indices instead).
  const hackedUfos = new Set<Ufo>();
  function updateUfos(dt: number) {
    if (stats.ufoHackerStacks > 0 && hackedUfos.size < stats.ufoHackerStacks) {
      for (const u of ufos) {
        if (hackedUfos.size >= stats.ufoHackerStacks) break;
        if (u.alive && !hackedUfos.has(u)) hackedUfos.add(u);
      }
    }
    for (const u of ufos) {
      if (!u.alive) continue;
      u.phase += dt;
      u.x += u.vx * dt;
      if (u.x < 30) { u.x = 30; u.vx *= -1; }
      if (u.x > width - 30) { u.x = width - 30; u.vx *= -1; }
      u.y = u.baseY + Math.sin(u.phase * 0.8) * 10;

      if (hackedUfos.has(u)) {
        // Hacked ally UFO: fire at the nearest hostile (non-hacked, alive)
        // UFO instead of idling/threatening the ship.
        u.fireCooldown -= dt;
        if (u.fireCooldown <= 0) {
          const target = ufos.filter((o) => o.alive && o !== u && !hackedUfos.has(o))
            .sort((a, b) => Math.hypot(u.x - a.x, u.y - a.y) - Math.hypot(u.x - b.x, u.y - b.y))[0];
          if (target) {
            const dx = target.x - u.x;
            const dy = target.y - u.y;
            const dist = Math.hypot(dx, dy) || 1;
            const speed = cfg.projSpeed * stats.projSpeedMult;
            const proj = { x: u.x, y: u.y, vx: (dx / dist) * speed, vy: (dy / dist) * speed, alive: true };
            (proj as any).huntsUfo = target;
            projectiles.push(proj as Projectile);
            audio.ufoFire();
          }
          u.fireCooldown = 1.8 + Math.random() * 1.4;
        }
        continue;
      }

      // Alien Embassy Plates: they see the plates, they wave, they hold fire.
      if (!stats.ufosFriendly) {
        if (u.telegraph > 0) {
          u.telegraph -= dt;
          if (u.telegraph <= 0) {
            const dx = ship.x - u.x;
            const dy = ship.y - u.y;
            const dist = Math.hypot(dx, dy) || 1;
            const speed = cfg.projSpeed * stats.projSpeedMult;
            projectiles.push({ x: u.x, y: u.y, vx: (dx / dist) * speed, vy: (dy / dist) * speed, alive: true });
            audio.ufoFire();
            u.fireCooldown = 2.4 + Math.random() * 2.2;
          }
        } else {
          u.fireCooldown -= dt;
          if (u.fireCooldown <= 0) u.telegraph = 0.35;
        }
      } else if (stats.ufosFriendly >= 2) {
        // §5.1 stack 2+: Alien Embassy Plates escalate — friendly UFOs shoot
        // asteroids for you instead of idling. Fires at the nearest alive
        // asteroid; the projectile is visually identical but only ever
        // targets asteroids (findAsteroidHit's ship-hit path never sees it
        // once `alive` is cleared on asteroid contact below).
        u.fireCooldown -= dt;
        if (u.fireCooldown <= 0) {
          const target = asteroids.filter((a) => a.alive)
            .sort((a, b) => Math.hypot(u.x - a.x, u.y - a.y) - Math.hypot(u.x - b.x, u.y - b.y))[0];
          if (target) {
            const dx = target.x - u.x;
            const dy = target.y - u.y;
            const dist = Math.hypot(dx, dy) || 1;
            const speed = cfg.projSpeed * 0.85 * stats.projSpeedMult;
            allyProjectiles.push({ x: u.x, y: u.y, vx: (dx / dist) * speed, vy: (dy / dist) * speed, alive: true, target });
            audio.ufoFire();
          }
          u.fireCooldown = 1.6 + Math.random() * 1.4;
        }
      }
    }

    for (const p of projectiles) {
      if (!p.alive) continue;
      const px0 = p.x, py0 = p.y;
      // §7 Deflector Coils (magnet_storm): projectiles within 90px of the
      // ship curve away — 120px/s² repulsion, ×n stacks.
      if (stats.magnetDeflect > 0) {
        const dx = p.x - ship.x, dy = p.y - ship.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 90) {
          const push = (120 * stats.magnetDeflect * dt) / Math.max(1, dist / 20);
          p.vx += (dx / dist) * push;
          p.vy += (dy / dist) * push;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // §7 UFO Hacker ally shots: a projectile hunting a hostile UFO pops it
      // on contact instead of testing against the ship.
      const huntTarget = (p as any).huntsUfo as Ufo | undefined;
      if (huntTarget) {
        if (!huntTarget.alive || Math.hypot(p.x - huntTarget.x, p.y - huntTarget.y) < 10) {
          if (huntTarget.alive) huntTarget.alive = false;
          p.alive = false;
          continue;
        }
        if (p.x < -20 || p.x > width + 20 || p.y < -20 || p.y > height + 20) { p.alive = false; }
        continue;
      }
      if (p.x < -20 || p.x > width + 20 || p.y < -20 || p.y > height + 20) {
        p.alive = false;
        continue;
      }
      // §7 Vampire Coils: a hostile projectile passing within 30px grazes
      // the ship for +8 fuel per stack instead of always being a pure
      // threat — checked before the hit test so a near-miss still pays out
      // even on the frame it eventually connects.
      if (state === 'playing' && stats.grazeFuel > 0) {
        const graze = sweptSegmentCircleHit(px0, py0, p.x, p.y, ship.x, ship.y, 30 * S);
        if (graze && !(p as any).grazed) {
          (p as any).grazed = true;
          ship.fuel = Math.min(stats.maxFuel, ship.fuel + stats.grazeFuel);
        }
      }
      // §4.3: swept segment-vs-circle test — Star Core stacks can push
      // projectile speed high enough that a plain endpoint-distance check
      // would tunnel through the ship between two ticks.
      if (state === 'playing' && sweptSegmentCircleHit(px0, py0, p.x, p.y, ship.x, ship.y, 9 * S)) {
        p.alive = false;
        if (invulnT > 0) {
          // Spawn-grace immunity: shot harmlessly deflects, no charge spent.
        } else if (stats.pocketMoon > 0) {
          // Pocket Moon permanently blocks projectiles — no charge cost.
        } else if (stats.droneCharges > 0 && drones.some((d) => d.alive && d.charges > 0)) {
          const interceptor = drones.find((d) => d.alive && d.charges > 0)!;
          interceptor.charges -= 1;
        } else if (stats.shieldCharges > 0) {
          stats.shieldCharges -= 1;
          shieldFlash = 0.5;
        } else {
          destroyShip();
        }
      }
    }
    projectiles = projectiles.filter((p) => p.alive);

    // §5.1 stack 2+ Alien Diplomacy: advance ally shots and pop their
    // target asteroid on contact (small burst, +5 stardust — a lesser
    // version of the manual asteroid-clear reward, cosmetic-only otherwise).
    for (const ap of allyProjectiles) {
      if (!ap.alive) continue;
      ap.x += ap.vx * dt;
      ap.y += ap.vy * dt;
      if (ap.x < -20 || ap.x > width + 20 || ap.y < -20 || ap.y > height + 20) {
        ap.alive = false;
        continue;
      }
      if (ap.target.alive && Math.hypot(ap.x - ap.target.x, ap.y - ap.target.y) < ap.target.r) {
        ap.alive = false;
        ap.target.alive = false;
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = (30 + Math.random() * 80) * S;
          particlePool.alloc(
            ap.target.x, ap.target.y, Math.cos(a) * speed, Math.sin(a) * speed,
            '#7C8F5C', 0.4 + Math.random() * 0.4, (1.5 + Math.random() * 2) * S
          );
        }
      } else if (!ap.target.alive) {
        ap.alive = false;
      }
    }
    allyProjectiles = allyProjectiles.filter((ap) => ap.alive);
  }

  // --- Overlays ---

  // --- Upgrade picker ------------------------------------------------------
  // Redesigned card screen: large illustrated cards (inline SVG emblems, no
  // external images), bold names, one plain-English line per upgrade
  // (u.desc), hover lift + rarity glow, a "Pick one" heading and a visible
  // countdown. When the countdown runs out the run auto-skips ("travel
  // light") so the game never stalls.
  const UPGRADE_PICK_SECONDS = 20;
  let upgradeTimerId = 0;
  function clearUpgradeTimer() {
    if (upgradeTimerId) { window.clearInterval(upgradeTimerId); upgradeTimerId = 0; }
  }
  function ensureUpgradeCardStyles() {
    if (document.getElementById('upg-card-style')) return;
    const st = document.createElement('style');
    st.id = 'upg-card-style';
    st.textContent = `
      .upg-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;
        padding:20px 14px 16px;border:1.5px solid var(--uc);border-radius:16px;text-align:center;
        cursor:pointer;width:100%;
        background:linear-gradient(160deg,var(--uc-tint) 0%,rgba(255,255,255,0) 46%),linear-gradient(180deg,#FDF8ED,#F1E6CF);
        box-shadow:0 2px 10px -6px rgba(34,26,18,.25),0 0 var(--uc-glow) var(--uc-glowc);
        transition:transform .16s ease,box-shadow .16s ease;}
      .upg-card:hover,.upg-card:focus-visible{transform:translateY(-6px) scale(1.03);
        box-shadow:0 14px 32px -10px rgba(34,26,18,.35),0 0 calc(var(--uc-glow) + 12px) var(--uc-glowc);}
      .upg-card:active{transform:translateY(-2px) scale(1.01);}
      .upg-card .upg-emblem{filter:drop-shadow(0 3px 6px rgba(34,26,18,.18));transition:transform .16s ease;}
      .upg-card:hover .upg-emblem{transform:scale(1.07);}
      .upg-name{font-weight:700;font-size:1.02rem;line-height:1.2;color:var(--color-ink);}
      .upg-desc{font-size:.8rem;line-height:1.35;color:#5D5140;}
      .upg-rarity{margin-top:auto;font-family:var(--font-mono);font-size:.75rem;font-weight:650;
        letter-spacing:.12em;text-transform:uppercase;color:var(--color-muted);}
      .upg-body{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;flex:1;}
      .upg-timerbar{height:6px;border-radius:3px;background:var(--color-line);overflow:hidden;}
      .upg-timerbar>div{height:100%;border-radius:3px;transition:width .1s linear;
        background:linear-gradient(90deg,var(--color-accent-mid),var(--color-accent));}
      .upg-owned{position:absolute;top:8px;right:8px;font-family:var(--font-mono);font-size:.75rem;font-weight:650;letter-spacing:.04em;color:var(--color-ink);background:var(--color-surface-2);border:1px solid var(--uc);padding:2px 8px;border-radius:999px;}
      /* Mobile: horizontal compact cards — emblem left, text right — so a
         full offer (3-6 cards) fits the overlay with minimal scrolling and
         every card stays a big, easy tap target. */
      @media (max-width: 520px){
        .upg-card{flex-direction:row;text-align:left;padding:12px 14px;gap:12px;align-items:center;}
        .upg-card .upg-emblem{width:60px;height:60px;flex-shrink:0;}
        .upg-body{align-items:flex-start;gap:4px;}
        .upg-name{font-size:.95rem;}
        .upg-desc{font-size:.76rem;}
        .upg-rarity{margin-top:2px;}
        .upg-card:hover{transform:none;}
      }
    `;
    document.head.appendChild(st);
  }

  // Inline SVG emblem: hex badge on a tinted ring in the rarity color, the
  // upgrade glyph centered, radiating spokes for epic+ tiers.
  function upgradeEmblemSvg(u: UpgradeDef): string {
    const c = RARITY[u.rarity].color;
    const rank = RARITY_RANK.indexOf(u.rarity);
    const cx = 42, cy = 42;
    const hex = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(cx + Math.cos(a) * 29).toFixed(1)},${(cy + Math.sin(a) * 29).toFixed(1)}`;
    }).join(' ');
    const rays = rank >= 3
      ? Array.from({ length: 8 }, (_, i) => {
          const a = (Math.PI / 4) * i + Math.PI / 8;
          const x1 = cx + Math.cos(a) * 33, y1 = cy + Math.sin(a) * 33;
          const x2 = cx + Math.cos(a) * 40, y2 = cy + Math.sin(a) * 40;
          return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="${rank >= 4 ? 3 : 2.2}" stroke-linecap="round" opacity="0.85"/>`;
        }).join('')
      : '';
    return `<svg class="upg-emblem" width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="31" fill="${c}16" stroke="${c}55" stroke-width="1.5"/>
      <polygon points="${hex}" fill="#FFFDF6" stroke="${c}" stroke-width="2"/>
      ${rays}
      <text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="central" font-size="30">${u.icon}</text>
    </svg>`;
  }

  function showLevelComplete() {
    ensureUpgradeCardStyles();
    const sum = lastLandingSummary;
    const gradeColor = sum?.grade === 'S' ? '#FFC94A' : sum?.grade === 'A' ? '#9CE056' : '#E9DFC8';
    const debriefHtml = sum ? `
      <div class="mt-2 mx-auto max-w-lg px-3 py-2 rounded-lg text-left font-mono text-xs flex flex-wrap items-center justify-between gap-2"
        style="background:rgba(16,25,35,0.78);border:1px solid rgba(255,231,186,0.28);">
        <div class="flex items-center gap-2">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;border:1.5px solid ${gradeColor};color:${gradeColor};font-weight:800;font-size:0.95rem;">${sum.grade}</span>
          <div>
            <div style="color:${gradeColor};font-weight:700;letter-spacing:.06em">${sum.gradeLabel} LANDING${sum.streak >= 2 ? ` · ${sum.streak}× STREAK` : ''}</div>
            <div style="color:#c7b89f;font-size:0.7rem">${sum.tags.length ? sum.tags.join(' · ') : 'SAFE TOUCHDOWN'}</div>
          </div>
        </div>
        <div class="text-right">
          <div style="color:#FFC94A;font-weight:700">+${sum.payout}✨</div>
          <div style="color:#9CE056;font-size:0.68rem">+${sum.xpGained} XP</div>
        </div>
      </div>
      <p class="mt-2 font-mono text-xs italic" style="color:#d7e79d;opacity:0.9">${sum.radioLine}</p>
    ` : '';
    const rerollBtnHtml = !rerollUsedThisOffer && stardust >= 25
      ? `<button data-action="reroll-upgrades" class="text-xs font-mono hover:text-ink transition-colors cursor-pointer underline underline-offset-2" style="color:#FFC94A">🎲 reroll offer (25✨) <span class="hidden sm:inline opacity-75">[R]</span></button>`
      : '';
    setOverlay(`
      <div class="text-center">
        <p class="badge badge-signal">landed — level ${levelIndex + 1} clear</p>
        ${debriefHtml}
        <h2 class="font-display text-2xl sm:text-3xl font-semibold mt-3">Pick an upgrade</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4" data-upgrade-choices style="grid-auto-rows:1fr;"></div>
        <div class="mt-4 flex items-center justify-center gap-5 flex-wrap">
          ${rerollBtnHtml}
          <button data-action="skip-upgrade" class="text-xs font-mono text-muted hover:text-ink transition-colors cursor-pointer underline underline-offset-2">▶ skip — travel light · +15✨</button>
        </div>
      </div>
    `);
    renderUpgradeChoices();
  }

  function startUpgradeCountdown() {
    clearUpgradeTimer();
    const deadline = performance.now() + UPGRADE_PICK_SECONDS * 1000;
    const bar = overlayContent.querySelector('[data-upg-bar]') as HTMLElement | null;
    const secs = overlayContent.querySelector('[data-upg-secs]') as HTMLElement | null;
    upgradeTimerId = window.setInterval(() => {
      if (state !== 'levelComplete') { clearUpgradeTimer(); return; }
      const left = Math.max(0, deadline - performance.now());
      if (bar) bar.style.width = `${(left / (UPGRADE_PICK_SECONDS * 1000)) * 100}%`;
      if (secs) {
        secs.textContent = String(Math.ceil(left / 1000));
        secs.style.color = left < 5000 ? 'var(--color-accent)' : '';
      }
      if (left <= 0) {
        clearUpgradeTimer();
        skipUpgrade(); // time's up — travel light, keep the run moving
      }
    }, 100);
  }

  // §5.3 Skip option: no pick, +15 stardust, advance immediately. Reachable
  // by clicking the skip link or pressing Escape while the upgrade overlay
  // is open (handled in the `keydown` listener below).
  function skipUpgrade() {
    if (state !== 'levelComplete') return;
    clearUpgradeTimer();
    runStats.skips += 1;
    stardustAdd(15);
    toasts.push({ text: '+15✨ · travel light', t: 2.2 });
    audio.select();
    if (runStats.skips >= 3) unlockAch('ach_skip3');
    loadLevel(pendingNextLevel);
    state = 'playing';
    setOverlay(null);
  }

  // Weighted-by-rarity draw of 3 upgrades. §5.1: owned upgrades roll at 0.75
  // weight (was 0.5) so stacking is a genuinely viable strategy, not just a
  // rare accident — fresh options still surface more often than dupes, but
  // the gap is narrower. The same upgrade still can't appear twice in one
  // offer (`!picks.includes(u)` below) — the "distinct 3" restriction that's
  // removed is across LEVELS (a previously-owned upgrade is never excluded
  // from the pool the way it might be in a "new upgrades only" design), not
  // within a single offer.
  const DUPLICATE_WEIGHT = 0.75;
  // §7 Star Forge: multiplies rarity weights for uncommon+ rarities by
  // 2^stacks when rolling upgrade offers, then renormalizes (i.e. the
  // multiplied weight IS the renormalization basis — weighted-random draw
  // over the adjusted weights already "sums correctly" because we always
  // divide by the adjusted total, not the original one). Rebalanced from
  // 3^stacks in Commit 4 of the v11 plan.
  function rarityWeight(rarity: Rarity): number {
    let w = starForgeRarityWeight(rarity, RARITY[rarity].weight, stats.starForgeStacks);
    const rareBoost = activeCharm().rareWeightBonus;
    if (rareBoost > 0 && (rarity === 'rare' || rarity === 'epic' || rarity === 'legendary')) {
      w *= 1 + rareBoost;
    }
    return w;
  }
  // §7 Lucky Antenna: +1 upgrade choice per offer, ×n stacks, capped at 6
  // cards rendered (plan §7 table + §10 item 6 resolution).
  function rollUpgradeChoices(): UpgradeDef[] {
    const owned = new Set(pickedUpgrades);
    const count = Math.max(3, Math.min(6, 3 + stats.extraChoices));
    const picks: UpgradeDef[] = [];
    for (let k = 0; k < count; k++) {
      const pool = UPGRADES.filter((u) => !picks.includes(u));
      const total = pool.reduce((a, u) => a + rarityWeight(u.rarity) * (owned.has(u.id) ? DUPLICATE_WEIGHT : 1), 0);
      let roll = Math.random() * total;
      for (const u of pool) {
        roll -= rarityWeight(u.rarity) * (owned.has(u.id) ? DUPLICATE_WEIGHT : 1);
        if (roll <= 0) { picks.push(u); break; }
      }
      if (picks.length <= k) picks.push(pool[pool.length - 1]);
    }
    return picks;
  }

  const RARITY_RANK: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

  function renderUpgradeChoices() {
    const container = overlayContent.querySelector('[data-upgrade-choices]');
    if (!container) return;
    const choices = rollUpgradeChoices();
    container.innerHTML = choices.map((u, idx) => {
      const r = RARITY[u.rarity];
      const rank = RARITY_RANK.indexOf(u.rarity);
      const glowPx = rank >= 4 ? 30 : rank >= 3 ? 22 : rank >= 2 ? 14 : 0;
      const label = rank >= 4 ? `✦ ${r.label} ✦` : r.label;
      const n = pickedUpgrades.filter((x) => x === u.id).length;
      const pendingSyns = findPendingSynergies(pickedUpgrades, u.id, unlockedSynergies);
      const synBadge = pendingSyns.length > 0
        ? `<div class="mt-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold" style="background:#1c2b1e;color:#9CE056;border:1px solid #9CE056">⚡ SYNERGY: ${pendingSyns[0].name}</div>`
        : '';
      return `
      <button class="upg-card" data-pick="${u.id}" data-pick-index="${idx + 1}"
        style="--uc:${r.color};--uc-tint:${r.color}26;--uc-glow:${glowPx}px;--uc-glowc:${glowPx ? `${r.color}${rank >= 4 ? '66' : '44'}` : 'transparent'};">
        <span class="hidden sm:inline-block font-mono text-[10px] font-bold px-1.5 py-0.5 rounded" style="position:absolute;top:8px;left:8px;background:rgba(34,24,8,0.12);color:#5D5140;border:1px solid rgba(59,44,22,0.22)">${idx + 1}</span>
        ${upgradeEmblemSvg(u)}
        ${n > 0 ? `<div class="upg-owned">owned ×${n}</div>` : ''}
        <span class="upg-body">
          <span class="upg-name">${u.name}</span>
          <span class="upg-desc">${u.desc}</span>
          ${synBadge}
          <span class="upg-rarity">${label}</span>
        </span>
      </button>
    `;
    }).join('');

    // Rare+ offers announce themselves
    const topRank = Math.max(...choices.map((u) => RARITY_RANK.indexOf(u.rarity)));
    if (topRank >= 2) audio.raritySting(topRank);

    container.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearUpgradeTimer();
        const id = (btn as HTMLElement).dataset.pick as UpgradeId;
        pickedUpgrades.push(id);
        stats = computeStats(pickedUpgrades, difficulty);
        applyChassisAndCharmStats();
        const newSyns = findNewSynergies(pickedUpgrades, unlockedSynergies);
        recordDiscovery(meta, id, newSyns.map((s) => s.id));
        saveMeta();
        for (const syn of newSyns) {
          unlockedSynergies.add(syn.id);
          stardustAdd(syn.bonusDust);
          grantXp(40);
          toasts.push({ text: `⚡ SYNERGY: ${syn.name} (+${syn.bonusDust}✨)`, t: 3.4 });
        }
        if (newSyns.length > 0) {
          processContracts({ synergies: newSyns.length });
        }
        const def = UPGRADES.find((u) => u.id === id);
        if (def?.rarity === 'legendary') unlockAch('ach_gold');
        if (id === 'jalapeno_injectors') unlockAch('ach_spicy');
        audio.select();
        loadLevel(pendingNextLevel);
        state = 'playing';
        setOverlay(null);
      });
    });
  }

  function showCrashScreen() {
    const best = bestFor(difficulty);
    const reached = levelIndex + 1;
    const el = Math.max(0, performance.now() - runStats.startedAt);
    const mm = Math.floor(el / 60000);
    const ss = String(Math.floor(el / 1000) % 60).padStart(2, '0');
    const advice = crashAdvice(lastCrashReason);
    const rk = rankForXp(meta.xp);
    const crashRadio = pickRadioChatter('crash', meta.charm, cfg, levelIndex);
    setOverlay(`
      <div class="mission-ready text-center max-w-lg mx-auto">
        <p class="mission-kicker">flight ended · ${cfg.name}</p>
        <h2>${advice.title}</h2>
        <p>${advice.detail}</p>
        <p class="text-sm mt-2" style="color:#d7e79d">Next time: ${advice.next}</p>
        <p class="mt-2 font-mono text-xs italic" style="color:#c7b89f">${crashRadio}</p>
        <div class="mission-readout">
          <span>REACHED</span><b>LEVEL ${reached}</b>
          <span>FLIGHT</span><b>${mm}:${ss}</b>
          <span>LANDINGS</span><b>${runStats.landings}</b>
          <span>STARDUST</span><b>✨ ${runStats.stardustEarned}</b>
          <span>PILOT RANK</span><b>${rk.current.badge} ${rk.current.title}</b>
        </div>
        ${upgradeListHtml(pickedUpgrades)}
        <button data-action="restart" data-autofocus class="mission-primary mt-5">retry the descent</button>
        <details class="mt-4 text-left"><summary class="cursor-pointer text-xs font-mono" style="color:#ded0b9">post this run to the casual leaderboard · best level ${best}</summary>
        <div class="flex items-center justify-center gap-2 mt-3 flex-wrap">
          <input data-lb-name maxlength="12" placeholder="pilot name" value="${pilotName.replace(/"/g, '')}"
            class="bg-canvas border border-line px-3 py-2 font-mono text-sm w-36 text-center" />
          <button data-action="submit-score" class="tile px-4 py-2 cursor-pointer font-mono text-sm">🌍 post to leaderboard</button>
        </div>
        <p class="text-xs text-muted mt-1" data-lb-status></p></details>
        <div class="flex items-center justify-center gap-4 mt-3">
          <button data-action="shop" class="mission-link" style="margin:0">hangar · ✨${stardust}</button>
          <button data-action="menu" class="mission-link" style="margin:0">back to mission select</button>
        </div>
      </div>
    `);
  }

  async function handleScoreSubmit() {
    const input = overlayContent.querySelector('[data-lb-name]') as HTMLInputElement | null;
    const status = overlayContent.querySelector('[data-lb-status]') as HTMLElement | null;
    const btn = overlayContent.querySelector('[data-action="submit-score"]') as HTMLButtonElement | null;
    const name = (input?.value || '').replace(/[^a-zA-Z0-9 _\-\.]/g, '').trim().slice(0, 12);
    if (!name) {
      if (status) status.textContent = 'Give your pilot a name first.';
      return;
    }
    pilotName = name;
    try { localStorage.setItem('lander-pilot', name); } catch (e) {}
    if (btn) { btn.disabled = true; btn.textContent = 'posting…'; }
    const ok = await submitScore(name, levelIndex + 1);
    if (ok) {
      lbCache = null; // refetch next time the board opens
      if (btn) btn.textContent = 'on the board ✓';
      if (status) status.textContent = '';
      audio.select();
    } else {
      if (btn) { btn.disabled = false; btn.textContent = '🌍 post to leaderboard'; }
      if (status) status.textContent = 'Leaderboard unreachable right now — your local best is saved.';
    }
  }

  // §Commit 7: client-side-only leaderboard difficulty filter — payloads
  // to/from /api/scores are unchanged (I3), this only affects which rows
  // of the already-fetched result set are displayed.
  let lbFilter: 'all' | Difficulty = 'all';

  function renderLbRows(rows: ScoreRow[]) {
    const list = overlayContent.querySelector('[data-lb-list]') as HTMLElement | null;
    if (!list) return;
    const filtered = lbFilter === 'all' ? rows : rows.filter((r) => r.difficulty === lbFilter);
    if (filtered.length === 0) {
      list.innerHTML = `<p class="text-muted text-center text-xs">No ${lbFilter} scores yet.</p>`;
      return;
    }
    const medals = ['🥇', '🥈', '🥉'];
    const shown = filtered.slice(0, 25);
    list.innerHTML = shown.map((r, i) => `
      <div class="flex items-center justify-between gap-3 py-1.5 ${i < shown.length - 1 ? 'border-b border-line' : ''}">
        <span class="text-muted w-8">${medals[i] ?? `${i + 1}.`}</span>
        <span class="flex-1 text-ink truncate">${String(r.name).replace(/[<>&]/g, '')}</span>
        <span class="text-muted text-xs">${DIFF_MODS[r.difficulty as Difficulty]?.icon ?? ''}</span>
        <span class="badge-signal">lvl ${r.level}</span>
      </div>
    `).join('');
  }

  // --- Global leaderboard screen ---
  async function showLeaderboard() {
    // px/py padding keeps these comfortable thumb targets on phones.
    const filterBtnClass = (active: boolean) =>
      `cursor-pointer px-2 py-1.5 ${active ? 'text-ink underline underline-offset-2' : 'text-muted hover:text-ink transition-colors'}`;
    setOverlay(`
      <div class="mission-ready text-center max-w-[476px] mx-auto">
        <p class="badge badge-signal">🌍 global leaderboard</p>
        <h2 class="font-display text-2xl font-semibold mt-2">Deepest descents, worldwide</h2>
        <div class="flex items-center justify-center gap-3 mt-3 text-xs font-mono" data-lb-filters>
          ${(['all', 'cadet', 'pilot', 'ace'] as const).map((f) => `
            <button data-lb-filter="${f}" class="${filterBtnClass(f === lbFilter)}">${f === 'all' ? 'all' : DIFF_MODS[f].label.toLowerCase()}</button>
          `).join('')}
        </div>
        <div class="mt-4 text-left font-mono text-sm" data-lb-list>
          <p class="text-muted text-center text-xs">contacting mission control…</p>
        </div>
        <button data-action="menu" class="tile mt-5 px-6 py-2 inline-block cursor-pointer font-mono text-sm">back</button>
      </div>
    `);
    // Wired directly (not via the overlay's data-action delegate, which only
    // handles data-action|data-diff|data-shop — kept that way per plan).
    const filterRow = overlayContent.querySelector('[data-lb-filters]') as HTMLElement | null;
    filterRow?.querySelectorAll('[data-lb-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        lbFilter = (btn as HTMLElement).dataset.lbFilter as 'all' | Difficulty;
        filterRow.querySelectorAll('[data-lb-filter]').forEach((b) => {
          b.className = filterBtnClass((b as HTMLElement).dataset.lbFilter === lbFilter);
        });
        if (lbCache) renderLbRows(lbCache);
      });
    });
    const list = overlayContent.querySelector('[data-lb-list]') as HTMLElement | null;
    const rows = lbCache ?? await fetchLeaderboard();
    if (!list || !list.isConnected) return;
    if (!rows || rows.length === 0) {
      list.innerHTML = `<p class="text-muted text-center text-xs">${
        lbOffline
          ? 'Global leaderboard is unreachable right now — local bests still count.'
          : 'No scores posted yet. Crash gloriously and be the first.'
      }</p>`;
      return;
    }
    renderLbRows(rows);
  }

  // --- Achievements screen ---
  function showAchievements() {
    const unlocked = ACHIEVEMENTS.filter((a) => achievements[a.id]).length;
    setOverlay(`
      <div class="mission-ready text-center max-w-lg mx-auto">
        <p class="badge badge-signal">🎖 achievements</p>
        <h2 class="font-display text-2xl font-semibold mt-2">${unlocked} / ${ACHIEVEMENTS.length} unlocked</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 text-left">
          ${ACHIEVEMENTS.map((a) => {
            const got = !!achievements[a.id];
            return `<div class="border px-3 py-2 ${got ? '' : 'bg-surface-2'}" style="border-color: ${got ? 'var(--color-signal)' : 'var(--color-line)'}">
              <div class="font-mono text-sm">${a.icon} ${a.name}</div>
              <div class="text-xs text-muted mt-0.5">${got ? a.desc : '???'}</div>
            </div>`;
          }).join('')}
        </div>
        <button data-action="menu" class="tile mt-5 px-6 py-2 inline-block cursor-pointer font-mono text-sm">back</button>
      </div>
    `);
  }

  // Inline SVG spacecraft silhouettes for the Breckenridge Orbital Hangar
  function chassisThumbSvg(id: ChassisId): string {
    const extra =
      id === 'chassis_longhorn'
        ? `<path d="M13 18 Q6 16 4 10 M35 18 Q42 16 44 10" fill="none" stroke="#F5B64E" stroke-width="2.2" stroke-linecap="round"/>`
        : id === 'chassis_jackrabbit'
          ? `<polygon points="20,11 24,3 28,11" fill="#F5B64E" stroke="#162038" stroke-width="1"/>
             <polygon points="14,29 4,38 17,34" fill="#E5A93E" stroke="#162038" stroke-width="1"/>
             <polygon points="34,29 44,38 31,34" fill="#E5A93E" stroke="#162038" stroke-width="1"/>`
          : id === 'chassis_espresso'
            ? `<path d="M18 11 A6 6 0 0 1 30 11 Z" fill="#C87A45" stroke="#162038" stroke-width="1"/>
               <line x1="30" y1="10" x2="38" y2="8" stroke="#F5B64E" stroke-width="1.8" stroke-linecap="round"/>
               <path d="M23 5 Q21 2 24 0" fill="none" stroke="#FFF7E8" stroke-width="1.2" opacity="0.7"/>`
            : '';
    return `<svg width="40" height="40" viewBox="0 0 48 48" class="shrink-0 rounded-lg" style="background:radial-gradient(circle at 50% 42%,rgba(44,64,104,0.7),rgba(11,17,32,0.95));border:1px solid rgba(245,182,78,0.28)" aria-hidden="true">
      ${extra}
      <line x1="17" y1="31" x2="10" y2="41" stroke="#8FA2C2" stroke-width="2" stroke-linecap="round"/>
      <line x1="31" y1="31" x2="38" y2="41" stroke="#8FA2C2" stroke-width="2" stroke-linecap="round"/>
      <rect x="7" y="40" width="6" height="2.2" rx="1" fill="#F5B64E"/>
      <rect x="35" y="40" width="6" height="2.2" rx="1" fill="#F5B64E"/>
      <path d="M24 10 C32 10 35 19 34 28 L31 35 L24 32 L17 35 L14 28 C13 19 16 10 24 10 Z" fill="#FCF8EE" stroke="#E8A849" stroke-width="1.5"/>
      <rect x="15" y="27" width="18" height="5" rx="1" fill="#D49234"/>
      <circle cx="24" cy="20" r="5.5" fill="#6AA8C8" stroke="#162038" stroke-width="1.2"/>
      <path d="M21 17 A3.5 3.5 0 0 1 25 16" fill="none" stroke="#FFFFFF" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>
    </svg>`;
  }

  // --- Breckenridge Hangar (Chassis, Co-Pilots, Cosmetics & Discovery Codex) ---
  function showShop(statusMsg = '') {
    const tabBtn = (id: typeof activeShopTab, label: string) => {
      const active = activeShopTab === id;
      return `<button data-shop-tab="${id}" class="px-3 py-1.5 font-mono text-xs cursor-pointer rounded-full transition-colors" style="${
        active
          ? 'background:linear-gradient(100deg,#E28743,#F5B64E);color:#16100A;font-weight:700;'
          : 'background:rgba(16,25,44,0.8);color:#C4D1E6;border:1px solid rgba(166,184,212,0.25);'
      }">${label}</button>`;
    };

    let bodyHtml = '';
    if (activeShopTab === 'chassis') {
      bodyHtml = CHASSIS_LIST.map((ch) => {
        const owned = meta.ownedChassis.includes(ch.id);
        const equipped = meta.chassis === ch.id;
        const canAfford = stardust >= ch.price;
        const action = equipped
          ? `<span class="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full" style="color:#74EC98;background:rgba(116,236,152,0.12);border:1px solid rgba(116,236,152,0.35)">active</span>`
          : owned
            ? `<button data-shop="equip:chassis:${ch.id}" class="hangar-pill px-3 py-1.5 cursor-pointer">equip</button>`
            : `<button data-shop="buy:chassis:${ch.id}" class="hangar-pill ${canAfford ? 'hangar-pill--accent' : ''} px-3 py-1.5 cursor-pointer" style="${canAfford ? '' : 'color:#B5C5DF;border-color:rgba(166,184,212,0.3)'}">${canAfford ? '✨' : '🔒 ✨'} ${ch.price}</button>`;
        return `
          <div class="py-2 border-b last:border-b-0 flex items-center justify-between gap-3" style="border-color:rgba(166,184,212,0.16)">
            <div class="flex items-center gap-2.5 min-w-0 text-left">
              ${chassisThumbSvg(ch.id)}
              <div class="min-w-0">
                <div class="font-display font-semibold text-sm leading-tight" style="color:#FFF7E8">${ch.name} <span class="font-mono text-[10px]" style="color:#F5B64E">· ${ch.tag}</span></div>
                <div class="text-[11px] mt-0.5 leading-snug" style="color:#B5C5DF">${ch.blurb}</div>
                <div class="font-mono text-[10.5px] mt-0.5" style="color:#74EC98">${ch.perks}</div>
              </div>
            </div>
            <div class="shrink-0">${action}</div>
          </div>`;
      }).join('');
    } else if (activeShopTab === 'charms') {
      bodyHtml = CHARM_LIST.map((cm) => {
        const owned = meta.ownedCharms.includes(cm.id);
        const equipped = meta.charm === cm.id;
        const canAfford = stardust >= cm.price;
        const action = equipped
          ? `<span class="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full" style="color:#74EC98;background:rgba(116,236,152,0.12);border:1px solid rgba(116,236,152,0.35)">on board</span>`
          : owned
            ? `<button data-shop="equip:charm:${cm.id}" class="hangar-pill px-3 py-1.5 cursor-pointer">bring</button>`
            : `<button data-shop="buy:charm:${cm.id}" class="hangar-pill ${canAfford ? 'hangar-pill--accent' : ''} px-3 py-1.5 cursor-pointer" style="${canAfford ? '' : 'opacity:0.52'}">✨ ${cm.price}</button>`;
        return `
          <div class="py-2.5 border-b last:border-b-0 flex items-center justify-between gap-3" style="border-color:rgba(166,184,212,0.16)">
            <div class="text-left min-w-0">
              <div class="font-display font-semibold text-sm" style="color:#FFF7E8">${cm.icon} ${cm.name}</div>
              <div class="text-xs mt-0.5" style="color:#B5C5DF">${cm.blurb}</div>
              <div class="font-mono text-[11px] mt-1" style="color:#74EC98">${cm.perk}</div>
            </div>
            <div class="shrink-0">${action}</div>
          </div>`;
      }).join('');
    } else if (activeShopTab === 'cosmetics') {
      bodyHtml = `
        <p class="mission-kicker mb-1">ship paint</p>
        ${PAINTS.map((p) => shopItemHtml('paint', p.id, p.name, p.price, `linear-gradient(135deg,${p.hullTop},${p.hullBot})`, cosmetics)).join('')}
        <p class="mission-kicker mt-4 mb-1">thruster trail</p>
        ${TRAILS.map((td) => shopItemHtml('trail', td.id, td.name, td.price, trailSwatch(td), cosmetics)).join('')}
        <p class="mission-kicker mt-4 mb-1">sky theme</p>
        ${SKIES.map((sk) => shopItemHtml('sky', sk.id, sk.name, sk.price, `linear-gradient(180deg,${sk.top},${sk.bot})`, cosmetics)).join('')}
      `;
    } else {
      const discUpg = meta.discoveredUpgrades.length;
      const discSyn = meta.discoveredSynergies.length;
      const sRate = meta.totalLandings > 0 ? Math.round((meta.totalSRanks / meta.totalLandings) * 100) : 0;
      bodyHtml = `
        <div class="grid grid-cols-4 gap-1.5 mb-3 text-center font-mono text-[11px]">
          <div class="p-1.5 rounded-lg border" style="background:rgba(10,16,30,0.75);border-color:rgba(166,184,212,0.2)">
            <div style="color:#A6B8D4;font-size:9px">RUNS</div>
            <div style="color:#FFF7E8;font-weight:700">${meta.totalRuns}</div>
          </div>
          <div class="p-1.5 rounded-lg border" style="background:rgba(10,16,30,0.75);border-color:rgba(166,184,212,0.2)">
            <div style="color:#A6B8D4;font-size:9px">LANDINGS</div>
            <div style="color:#74EC98;font-weight:700">${meta.totalLandings}</div>
          </div>
          <div class="p-1.5 rounded-lg border" style="background:rgba(10,16,30,0.75);border-color:rgba(166,184,212,0.2)">
            <div style="color:#A6B8D4;font-size:9px">S-RANKS</div>
            <div style="color:#F5B64E;font-weight:700">${meta.totalSRanks} (${sRate}%)</div>
          </div>
          <div class="p-1.5 rounded-lg border" style="background:rgba(10,16,30,0.75);border-color:rgba(166,184,212,0.2)">
            <div style="color:#A6B8D4;font-size:9px">CONTRACTS</div>
            <div style="color:#74EC98;font-weight:700">${meta.completedContracts}</div>
          </div>
        </div>
        <div class="font-mono text-xs mb-2 flex flex-wrap justify-between gap-2" style="color:#74EC98">
          <span>MODULES DISCOVERED: ${discUpg} / ${UPGRADES.length}</span>
          <span>SYNERGIES: ${discSyn} / ${UPGRADE_SYNERGIES.length}</span>
        </div>
        <div class="grid grid-cols-9 gap-1 mb-4">
          ${UPGRADES.map((u) => {
            const seen = meta.discoveredUpgrades.includes(u.id);
            const rc = RARITY[u.rarity].color;
            return `<div title="${seen ? `${u.name} (${RARITY[u.rarity].label})` : 'Undiscovered module'}"
              class="flex items-center justify-center rounded text-sm"
              style="height:28px;background:${seen ? 'rgba(255,248,232,0.12)' : 'rgba(10,16,30,0.6)'};border:1px solid ${seen ? rc : 'rgba(166,184,212,0.14)'};opacity:${seen ? 1 : 0.35};">
              ${seen ? u.icon : '·'}
            </div>`;
          }).join('')}
        </div>
        <p class="mission-kicker mb-2">upgrade synergies</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
          ${UPGRADE_SYNERGIES.map((s) => {
            const seen = meta.discoveredSynergies.includes(s.id);
            const u1 = UPGRADES.find((u) => u.id === s.requires[0]);
            const u2 = UPGRADES.find((u) => u.id === s.requires[1]);
            return `<div class="p-2 rounded-lg border" style="background:rgba(10,16,30,0.7);border-color:rgba(166,184,212,0.2);opacity:${seen ? 1 : 0.62}">
              <div class="font-mono text-xs font-bold" style="color:${seen ? '#74EC98' : '#A6B8D4'}">${seen ? '⚡ ' : '🔒 '}${s.name}</div>
              <div class="text-[11px] mt-0.5" style="color:#C4D1E6">${u1?.icon ?? ''} ${u1?.name ?? s.requires[0]} + ${u2?.icon ?? ''} ${u2?.name ?? s.requires[1]}</div>
            </div>`;
          }).join('')}
        </div>
      `;
    }

    setOverlay(`
      <div class="mission-ready text-center max-w-xl mx-auto flex flex-col" style="max-height:min(88vh,575px);">
        <div class="shrink-0">
          <div class="flex items-center justify-between gap-2">
            <p class="mission-kicker">Breckenridge Orbital Hangar</p>
            <span class="font-mono text-xs font-bold px-2.5 py-1 rounded-full" style="background:rgba(245,182,78,0.16);color:#FFD470;border:1px solid rgba(245,182,78,0.42)">✨ ${stardust} stardust</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5 w-full">
            ${tabBtn('chassis', '🚀 Chassis')}
            ${tabBtn('charms', '⭐ Co-Pilots')}
            ${tabBtn('cosmetics', '🎨 Cosmetics')}
            ${tabBtn('codex', '📖 Codex')}
          </div>
          ${statusMsg ? `<p class="text-xs mt-2 font-mono" style="color:#F5B64E">${statusMsg}</p>` : ''}
        </div>
        <div class="mt-2.5 text-left flex-1 min-h-0 overflow-y-auto lander-scroll pr-1">${bodyHtml}</div>
        <div class="shrink-0 pt-2.5 mt-2 border-t flex justify-center" style="border-color:rgba(166,184,212,0.18)">
          <button data-action="menu" data-autofocus class="hangar-pill px-6 py-2 text-xs">← back to launchpad</button>
        </div>
      </div>
    `);
  }

  function handleShopAction(spec: string) {
    const [verb, kind, id] = spec.split(':') as [string, 'paint' | 'trail' | 'sky' | 'chassis' | 'charm', string];
    if (kind === 'chassis') {
      const ch = CHASSIS_LIST.find((x) => x.id === id);
      if (!ch) return;
      if (verb === 'buy') {
        if (meta.ownedChassis.includes(ch.id)) return;
        if (stardust < ch.price) { showShop(`Not enough stardust — ${ch.name} costs ✨${ch.price}.`); return; }
        stardustAdd(-ch.price);
        meta.ownedChassis.push(ch.id);
        meta.chassis = ch.id;
        saveMeta();
        audio.raritySting(3);
        showShop(`Commissioned ${ch.name}!`);
      } else if (verb === 'equip' && meta.ownedChassis.includes(ch.id)) {
        meta.chassis = ch.id;
        saveMeta();
        audio.select();
        showShop();
      }
      return;
    }
    if (kind === 'charm') {
      const cm = CHARM_LIST.find((x) => x.id === id);
      if (!cm) return;
      if (verb === 'buy') {
        if (meta.ownedCharms.includes(cm.id)) return;
        if (stardust < cm.price) { showShop(`Not enough stardust — ${cm.name} costs ✨${cm.price}.`); return; }
        stardustAdd(-cm.price);
        meta.ownedCharms.push(cm.id);
        meta.charm = cm.id;
        saveMeta();
        audio.raritySting(3);
        showShop(`${cm.icon} ${cm.name} is now aboard!`);
      } else if (verb === 'equip' && meta.ownedCharms.includes(cm.id)) {
        meta.charm = cm.id;
        saveMeta();
        audio.select();
        showShop();
      }
      return;
    }
    const list = kind === 'paint' ? PAINTS : kind === 'trail' ? TRAILS : SKIES;
    const item = (list as { id: string; price: number }[]).find((x) => x.id === id);
    if (!item) return;
    if (verb === 'buy') {
      if (cosmetics.owned.includes(id)) return;
      if (stardust < item.price) {
        showShop(`Not enough stardust — that's ✨${item.price}.`);
        return;
      }
      stardustAdd(-item.price);
      cosmetics.owned.push(id);
      (cosmetics as any)[kind] = id;
      saveCosmetics();
      audio.raritySting(3);
      showShop();
    } else if (verb === 'equip') {
      (cosmetics as any)[kind] = id;
      saveCosmetics();
      audio.select();
      showShop();
    }
  }

  function showStartScreen() {
    state = 'start';
    music.stop();
    const rk = rankForXp(meta.xp);
    const ch = activeChassis();
    const cm = activeCharm();
    const xpPct = Math.round(rk.progress * 100);
    const contractsHtml = meta.contracts.map((c) => {
      const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.target)) * 100));
      return `<div class="flex items-center justify-between gap-2 text-[11px] font-mono py-1">
        <span style="color:#ded0b9">${c.title}</span>
        <span style="color:#9CE056;white-space:nowrap">${c.progress}/${c.target} · +${c.rewardDust}✨</span>
      </div><div style="height:3px;background:rgba(255,255,255,0.12);border-radius:2px;overflow:hidden;margin-bottom:4px;"><div style="width:${pct}%;height:100%;background:#d9a441;"></div></div>`;
    }).join('');
    setOverlay(`
      <div class="mission-ready text-center max-w-[476px] mx-auto">
        <p class="mission-kicker">Breckenridge Space Program · Tomfoolery</p>
        <h2>Moon Lander</h2>
        <div class="mt-2 px-3 py-2 rounded text-left font-mono text-xs" style="background:rgba(16,25,35,0.72);border:1px solid rgba(255,231,186,0.22);">
          <div class="flex items-center justify-between gap-2">
            <span style="color:#fff3db;font-weight:700">${rk.current.badge} ${rk.current.title}</span>
            <span style="color:#d9a441">${rk.next ? `${rk.intoRank}/${rk.span} XP` : 'MAX RANK'}</span>
          </div>
          <div class="mt-1.5" style="height:4px;background:rgba(255,255,255,0.14);border-radius:2px;overflow:hidden;">
            <div style="width:${xpPct}%;height:100%;background:linear-gradient(90deg,#d58645,#FFC94A);"></div>
          </div>
          <div class="mt-1.5 flex items-center justify-between text-[11px]" style="color:#c7b89f">
            <span>${ch.icon} ${ch.name}</span>
            <span>${cm.icon} ${cm.name}</span>
          </div>
        </div>
        ${diffButtonsHtml(difficulty, bestFor)}
        <button data-action="restart" data-autofocus class="mission-primary mt-4">start a descent</button>
        <button data-action="daily" class="mission-link" style="color:#FFC94A">✦ daily challenge (${new Date().toISOString().slice(0, 10)})</button>
        <details class="mt-3 text-left px-3 py-2 rounded" style="background:rgba(16,25,35,0.55);border:1px solid rgba(255,231,186,0.16);">
          <summary class="cursor-pointer font-mono text-xs" style="color:#d7e79d">📋 Flight Contracts (${meta.contracts.length} active · ${meta.completedContracts} cleared)</summary>
          <div class="mt-2">${contractsHtml}</div>
        </details>
        <div class="mt-3 flex flex-col items-center gap-2">
          <button data-action="shop" class="hangar-pill hangar-pill--accent px-4 py-1.5">🚀 Breckenridge Hangar · ✨${stardust}</button>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
            <button data-action="leaderboard" class="hangar-pill justify-center whitespace-nowrap px-2">🏆 ranks</button>
            <button data-action="achievements" class="hangar-pill justify-center whitespace-nowrap px-2">🎖 badges ${ACHIEVEMENTS.filter((a) => achievements[a.id]).length}/${ACHIEVEMENTS.length}</button>
            <button data-action="open-selfie" class="hangar-pill justify-center whitespace-nowrap px-2">📷 ${pilotPhoto ? 'portrait' : 'selfie'}</button>
            <button data-action="lesson" class="hangar-pill justify-center whitespace-nowrap px-2">📖 manual</button>
          </div>
        </div>
      </div>
    `);
  }

  function showLessonScreen() {
    setOverlay(`<div class="max-w-md mx-auto">${flightLessonHtml(matchMedia('(pointer: coarse)').matches)}</div>`);
  }

  function showSettings() {
    let sfxStored = '90', musicStored = '75';
    try { sfxStored = localStorage.getItem('lander-sfx-vol') ?? '90'; musicStored = localStorage.getItem('lander-music-vol') ?? '75'; } catch {}
    const sfxParsed = parseInt(sfxStored, 10);
    const musicParsed = parseInt(musicStored, 10);
    const sfxVolume = Math.max(0, Math.min(100, Number.isNaN(sfxParsed) ? 90 : sfxParsed));
    const musicVolume = Math.max(0, Math.min(100, Number.isNaN(musicParsed) ? 75 : musicParsed));
    setOverlay(`<div class="mission-ready max-w-sm mx-auto"><p class="mission-kicker">flight settings</p><h2>Sound and controls</h2>
      <label class="block mt-5 text-sm">Effects <button data-action="toggle-sfx" class="mission-link" style="float:right;margin:0">${sfxOn ? 'on' : 'off'}</button><input data-setting="sfx" type="range" min="0" max="100" value="${sfxVolume}" class="w-full mt-2" /></label>
      <label class="block mt-5 text-sm">Music <button data-action="toggle-music" class="mission-link" style="float:right;margin:0">${musicOn ? 'on' : 'off'}</button><input data-setting="music" type="range" min="0" max="100" value="${musicVolume}" class="w-full mt-2" /></label>
      <p class="text-xs mt-5" style="color:#ded0b9">${matchMedia('(pointer: coarse)').matches ? `Touch layout: ${touchLayout}.` : 'Keyboard: ← → rotate · Space / ↑ thrust · P pauses.'}</p>
      <button data-action="close-settings" data-autofocus class="mission-primary mt-5">done</button></div>`);
    overlayContent.querySelectorAll<HTMLInputElement>('[data-setting]').forEach((input) => input.addEventListener('input', () => {
      const volume = parseInt(input.value, 10) / 100;
      if (input.dataset.setting === 'sfx') { audio.setVolume(volume); try { localStorage.setItem('lander-sfx-vol', input.value); } catch {} }
      else { music.setVolume(volume); try { localStorage.setItem('lander-music-vol', input.value); } catch {} }
    }));
  }

  async function openSelfieCapture() {
    setOverlay(`
      <div class="text-center max-w-sm mx-auto">
        <p class="badge badge-signal">pilot selfie</p>
        <h2 class="font-display text-xl font-semibold mt-2">Center your face</h2>
        <video
          data-selfie-video autoplay playsinline muted
          class="mx-auto mt-4 block rounded-full object-cover border-2"
          style="width:220px;height:220px;border-color:var(--color-accent);transform:scaleX(-1);"
        ></video>
        <p class="text-xs text-muted mt-3" data-selfie-status>Requesting camera access…</p>
        <div class="flex items-center justify-center gap-3 mt-4">
          <button data-action="snap-selfie" class="tile px-5 py-2 cursor-pointer font-mono badge-signal" disabled>Snap</button>
          <button data-action="cancel-selfie" class="tile px-5 py-2 cursor-pointer font-mono">Cancel</button>
        </div>
      </div>
    `);
    const video = overlayContent.querySelector('[data-selfie-video]') as HTMLVideoElement | null;
    const status = overlayContent.querySelector('[data-selfie-status]') as HTMLElement | null;
    const snapBtn = overlayContent.querySelector('[data-action="snap-selfie"]') as HTMLButtonElement | null;

    if (!navigator.mediaDevices?.getUserMedia) {
      if (status) status.textContent = "Camera not supported on this device — you'll fly with the default helmet icon.";
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (disposed || !video?.isConnected) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      cameraStream = stream;
      if (video) video.srcObject = cameraStream;
      if (status) status.textContent = 'Center your face in the circle, then snap.';
      if (snapBtn) snapBtn.disabled = false;
    } catch (e) {
      if (status) status.textContent = "Camera unavailable or denied — you'll fly with the default helmet icon.";
    }
  }

  function snapSelfie() {
    const video = overlayContent.querySelector('[data-selfie-video]') as HTMLVideoElement | null;
    if (!video || !video.videoWidth) return;
    const size = 200;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d');
    if (!octx) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const side = Math.min(vw, vh);
    const sx = (vw - side) / 2;
    const sy = (vh - side) / 2;

    octx.save();
    octx.beginPath();
    octx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    octx.clip();
    octx.translate(size, 0);
    octx.scale(-1, 1);
    octx.drawImage(video, sx, sy, side, side, 0, 0, size, size);
    octx.restore();

    pilotPhoto = off;
    faceMap = DEFAULT_FACE;
    // Locate eyes/mouth once at capture; expressions re-render every frame.
    analyzeFace(off).then((m) => { faceMap = m; });
    unlockAch('ach_selfie');
    stopCameraStream();
    showStartScreen();
  }

  function stopCameraStream() {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
  }

  overlay?.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('[data-action],[data-diff],[data-shop],[data-shop-tab]') as HTMLElement | null;
    if (!target) return;
    if (target.dataset.diff) {
      difficulty = target.dataset.diff as Difficulty;
      try { localStorage.setItem('lander-diff', difficulty); } catch (err) {}
      audio.select();
      showStartScreen();
      return;
    }
    if (target.dataset.shopTab) {
      activeShopTab = target.dataset.shopTab as typeof activeShopTab;
      audio.select();
      showShop();
      return;
    }
    if (target.dataset.shop) { handleShopAction(target.dataset.shop); return; }
    if (target.dataset.action === 'reroll-upgrades' && state === 'levelComplete' && !rerollUsedThisOffer && stardust >= 25) {
      rerollUsedThisOffer = true;
      stardustAdd(-25);
      audio.select();
      showLevelComplete();
      return;
    }
    if (target.dataset.action === 'resume') resumeGame();
    if (target.dataset.action === 'restart') startRun(false);
    if (target.dataset.action === 'daily') startRun(true);
    if (target.dataset.action === 'begin-descent') beginDescent();
    if (target.dataset.action === 'lesson') showLessonScreen();
    if (target.dataset.action === 'back-to-menu') showStartScreen();
    if (target.dataset.action === 'close-settings') {
      if (state === 'paused') resumeGame();
      else if (state === 'levelComplete') showLevelComplete();
      else if (state === 'crashed') showCrashScreen();
      else showStartScreen();
    }
    if (target.dataset.action === 'toggle-sfx') { sfxOn = !sfxOn; try { localStorage.setItem('lander-sfx', sfxOn ? '1' : '0'); } catch {} applySound(); showSettings(); }
    if (target.dataset.action === 'toggle-music') { musicOn = !musicOn; try { localStorage.setItem('lander-music', musicOn ? '1' : '0'); } catch {} applySound(); showSettings(); }
    if (target.dataset.action === 'menu') showStartScreen();
    if (target.dataset.action === 'open-selfie') openSelfieCapture();
    if (target.dataset.action === 'snap-selfie') snapSelfie();
    if (target.dataset.action === 'cancel-selfie') { stopCameraStream(); showStartScreen(); }
    if (target.dataset.action === 'leaderboard') showLeaderboard();
    if (target.dataset.action === 'achievements') showAchievements();
    if (target.dataset.action === 'shop') showShop();
    if (target.dataset.action === 'submit-score') handleScoreSubmit();
    if (target.dataset.action === 'skip-upgrade') skipUpgrade();
    if (target.dataset.action === 'toggle-controls') {
      toggleTouchLayout();
      if (state === 'start') showStartScreen(); // re-render so the label updates
    }
  });

  root.querySelectorAll<HTMLElement>('[data-settings]').forEach((button) => button.addEventListener('click', () => {
    if (state === 'playing') pauseGame();
    showSettings();
  }));

  // --- Input ---
  // §7 Kick Thrusters: double-tap detection window (ms). A second press-down
  // of the same direction within this window fires a kick impulse.
  const DOUBLE_TAP_WINDOW = 0.32;
  function registerTap(side: 'left' | 'right') {
    if (state !== 'playing' || !stats.kickThrusters) return;
    const now = performance.now() / 1000;
    if (side === 'left') {
      if (now - lastLeftTapT < DOUBLE_TAP_WINDOW) { kickPendingLeft = true; lastLeftTapT = -10; }
      else lastLeftTapT = now;
    } else {
      if (now - lastRightTapT < DOUBLE_TAP_WINDOW) { kickPendingRight = true; lastRightTapT = -10; }
      else lastRightTapT = now;
    }
  }

  function keydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    // While actually flying, game keys must never scroll the page. This
    // runs before the e.repeat gate below because held-key repeat events
    // scroll too. Deliberately scoped to state === 'playing' only — on the
    // title screen, crash screen, and upgrade picker the player may need
    // to scroll normally.
    if (state === 'playing' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
      e.preventDefault();
    }
    const onInteractive = !!target?.closest('button, a, summary');
    if (state === 'crashed' && !e.repeat && (e.key === 'r' || e.key === 'R' || (!onInteractive && (e.key === ' ' || e.key === 'Enter')))) {
      e.preventDefault();
      startRun(dailyMode);
      return;
    }
    if (state === 'start' && !e.repeat && !onInteractive && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      startRun(false);
      return;
    }
    if (e.key === 'Escape' && state === 'levelComplete') {
      // §5.3: Escape triggers skip while the upgrade-choice overlay is open.
      skipUpgrade();
      return;
    }
    if (state === 'levelComplete' && !e.repeat) {
      if (e.key >= '1' && e.key <= '6') {
        const card = overlayContent.querySelector(`[data-pick-index="${e.key}"]`) as HTMLButtonElement | null;
        if (card) { e.preventDefault(); card.click(); return; }
      }
      if ((e.key === 'r' || e.key === 'R') && !rerollUsedThisOffer && stardust >= 25) {
        e.preventDefault();
        rerollUsedThisOffer = true;
        stardustAdd(-25);
        audio.select();
        showLevelComplete();
        return;
      }
    }
    if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && (state === 'playing' || state === 'paused')) {
      if (state === 'playing') pauseGame(); else resumeGame();
      return;
    }
    if (state !== 'playing') return;
    if (e.repeat) return;
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) { input.left = true; registerTap('left'); }
    if (['ArrowRight', 'd', 'D'].includes(e.key)) { input.right = true; registerTap('right'); }
    if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) { input.thrust = true; e.preventDefault(); }
    // §6.2 active-ability slot: ArrowDown/S fires the highest-priority ready
    // ability.
    if (['ArrowDown', 's', 'S'].includes(e.key) && state === 'playing') { fireAbility(); e.preventDefault(); }
  }
  function keyup(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) input.left = false;
    if (['ArrowRight', 'd', 'D'].includes(e.key)) input.right = false;
    if (['ArrowUp', 'w', 'W', ' '].includes(e.key)) input.thrust = false;
  }
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clearInputs);

  // bindTouch also toggles a `.is-pressed` class for immediate visual
  // feedback on tap (mobile browsers don't reliably show :active once
  // touch-action:none + preventDefault are in play) — the CSS in game.astro
  // brightens/scales the button on that class.
  function bindTouch(el: HTMLElement | null, on: () => void, off: () => void) {
    if (!el) return;
    const press = (e: Event) => { e.preventDefault(); el.classList.add('is-pressed'); on(); };
    const release = (e: Event) => { e.preventDefault(); el.classList.remove('is-pressed'); off(); };
    el.addEventListener('touchstart', press, { passive: false });
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });
    el.addEventListener('mousedown', () => { el.classList.add('is-pressed'); on(); });
    el.addEventListener('mouseup', () => { el.classList.remove('is-pressed'); off(); });
    el.addEventListener('mouseleave', () => { el.classList.remove('is-pressed'); off(); });
  }
  bindTouch(touchLeft, () => { input.left = true; registerTap('left'); }, () => (input.left = false));
  bindTouch(touchRight, () => { input.right = true; registerTap('right'); }, () => (input.right = false));
  bindTouch(touchThrust, () => { input.thrust = true; haptic(10); }, () => (input.thrust = false));
  // §6.2: 4th touch button fires the ability on press (not hold — matches
  // "one press fires ... one ability per press"). Hidden by default via CSS
  // class, shown only when abilityDefStates is non-empty (updateAbilityButtonVisibility).
  if (touchAbility) {
    touchAbility.addEventListener('touchstart', (e) => {
      e.preventDefault();
      touchAbility.classList.add('is-pressed');
      if (state === 'playing') { fireAbility(); haptic(10); }
    }, { passive: false });
    touchAbility.addEventListener('touchend', (e) => { e.preventDefault(); touchAbility.classList.remove('is-pressed'); }, { passive: false });
    touchAbility.addEventListener('mousedown', () => { if (state === 'playing') fireAbility(); });
  }

  // Seat the touch buttons per the saved layout preference and wire the
  // 🎮 toggle in the settings row (mobile-only via CSS).
  applyTouchLayout(touchLayout);
  controlsToggleBtn?.addEventListener('click', () => {
    toggleTouchLayout();
    if (state === 'start') showStartScreen(); // refresh the "controls:" label
  });

  // --- Share: native share sheet on mobile, clipboard fallback elsewhere ---
  async function shareGame() {
    const url = `${location.origin}/game/`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Moon Lander — Tomfoolery',
          text: 'An endless roguelite Moon Lander — how deep can you go?',
          url,
        });
        return;
      } catch (e) {
        return; // user closed the share sheet — not an error
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      if (shareBtn) {
        const orig = shareBtn.textContent;
        shareBtn.textContent = '✓ link copied';
        window.setTimeout(() => { if (shareBtn) shareBtn.textContent = orig; }, 1600);
      }
    } catch (e) {}
  }
  shareBtn?.addEventListener('click', () => { shareGame(); });

  // --- Rendering ---
  function currentMood(): Mood {
    if (state === 'levelComplete') return 'happy';
    if (ship.thrusting && state === 'playing') return 'surprised';
    return 'neutral';
  }

  function draw() {
    if (!ctx) return;
    const t = performance.now() / 1000;
    const renderShip = renderedShipPose(Math.max(0, Math.min(1, accumulator / DT)));

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    const reducedMotion = prefersReducedMotion();
    if (shakeT > 0 && !reducedMotion) {
      const mag = Math.min(1, shakeT) * Math.min(1, shakeT);
      const sx = (Math.random() - 0.5) * 10 * mag;
      const sy = (Math.random() - 0.5) * 10 * mag;
      const rot = (Math.random() - 0.5) * 0.018 * mag;
      ctx.translate(width / 2 + sx, height / 2 + sy);
      ctx.rotate(rot);
      ctx.translate(-width / 2, -height / 2);
    }

    if (!terrain) { ctx.restore(); return; }

    // Dynamic camera: everything world-anchored (terrain, entities, ship,
    // fog, guidance overlays) renders inside this transform; screen-space
    // HUD elements (pips, vignettes, banners, toasts) render after it pops.
    updateCamera(t);

    blitSky(ctx, layerCache);
    drawBiomeAtmosphere(ctx, width, height, levelIndex, t, perfGuard.degraded);

    // v12 Commit 2: parallax depth planes, each feeling a fraction of the
    // camera's zoom/pan via withParallax's factor (0 = screen-fixed,
    // 1 = full camera motion). Stars barely drift (0.12), the far ridge a
    // bit more (0.3), the near ridge noticeably more (0.55) — terrain and
    // everything else below still gets the full 1.0 transform, unchanged.
    // Twinkle (and, per §Commit 7, the parallax itself) is disabled when
    // the degradation guard is tripped.
    withParallax(0.12, () => blitStars(ctx!, layerCache, t, !perfGuard.degraded && !reducedMotion));
    withParallax(0.3, () => blitRidge(ctx!, layerCache, 'far'));
    withParallax(0.55, () => blitRidge(ctx!, layerCache, 'near'));

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    blitTerrain(ctx, layerCache);

    // §6.1 Noodle piles — soft rounded blob layer directly over the terrain,
    // drawn before critters/pad so they visually sit "in" the ground.
    if (noodlePile.length > 0) drawNoodlePiles(ctx, noodlePile, terrain.points);

    drawCritters(ctx, critters, t, ship.x, ship.y, ship.thrusting, celebrateT);
    drawThermalVents(ctx, thermalVents, t, perfGuard.degraded);
    const padAltNow = Math.max(0, terrain.pad.y - ship.y);
    const padAlignNow =
      ship.x >= terrain.pad.xStart - stats.padBonus / 2 &&
      ship.x <= terrain.pad.xEnd + stats.padBonus / 2;
    const padSafeNow =
      padAlignNow &&
      Math.hypot(ship.vx, ship.vy) < stats.landingSpeedTol &&
      Math.abs(normalizeAngle(ship.angle)) < stats.landingAngleTol;
    const padLockIn = state === 'playing' && padAltNow < 220
      ? (padSafeNow ? 1 : padAlignNow ? 0.45 : 0.15) * Math.min(1, (220 - padAltNow) / 140)
      : state === 'levelComplete' ? 1 : 0;
    drawPad(ctx, terrain, cfg, stats, t, perfGuard.degraded, padLockIn);
    drawCanisters(ctx, canisters, t, perfGuard.degraded);
    drawSignalRelays(ctx, signalRelays, t, perfGuard.degraded);
    drawBonusPad(ctx, terrain, t, perfGuard.degraded);

    // Asteroids — pure blit; position/collision computed in the physics
    // step via entities.ts (§4.4, no gameplay mutation in the render path).
    drawAsteroids(ctx, asteroids, simTime);

    drawUfos(ctx, ufos, projectiles, stats, ship.x, ship.y, perfGuard.degraded);

    // §6.3 Drones — placeholder generic look; no-op while the pool is empty.
    if (drones.length > 0) drawDrones(ctx, drones, ship.x, ship.y);

    // §6.1 Airborne noodle strands (pre-absorption into the pile).
    for (const noo of noodlePool.slots) {
      if (!noo.alive) continue;
      drawNoodle(ctx, noo, S);
    }

    // Ally shots (Alien Diplomacy stack 2+, §5.1) — same capsule-tracer
    // geometry as hostile shots (v12 Commit 6), in green to read as friendly.
    drawProjectileTracers(ctx, allyProjectiles, '#94B03D', perfGuard.degraded);

    // §8.3 Particles. True draw-call batching (accumulating same-color
    // particles into one path + one fill()) doesn't apply cleanly here: each
    // particle fades independently via its own life/maxLife ratio driving
    // globalAlpha, so even two particles that share a base color essentially
    // never share the same alpha on a given frame — a single batched fill()
    // can't vary alpha per sub-path. What IS free to skip is the redundant
    // `fillStyle` write when this particle's color happens to match the
    // previous one in pool order (a common case: a whole emission burst,
    // e.g. one explode()/confetti() call, shares one palette and lands in
    // adjacent pool slots) — that's the one real, zero-risk piece of
    // "group by color" available under the current per-particle-alpha model.
    // v12 Commit 5: branch on `kind` — dot/smoke still batch through the
    // shared arc + color-cache path below (smoke just draws softer/fading
    // in at 0.45x alpha since it also grows); spark and chunk get their own
    // draw calls (a line segment under additive compositing, and a rotated
    // triangle) since neither can reuse the arc/fillStyle-cache shape.
    // Spark counts are always <25/frame (explode() emits 18 max), so a
    // per-spark save/restore composite toggle is cheap — no need to batch
    // them into a separate pass.
    let lastParticleColor = '';
    for (const p of particlePool.slots) {
      if (!p.alive) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === PARTICLE_SPARK) {
        // §Commit 7: routed through addGlow so the degradation guard can
        // fall back to a cheap source-over stroke instead of additive.
        // Round 17 pass 3: starting from pass 1 (ramp 0.20, width 8.5,
        // trail 0.8 untouched so alpha >= 0.34 off-2 strokes never widen),
        // narrow the cutoff taper to [0.10, 0.32] and raise wash coeff to
        // 0.36 so alpha <= 0.20 cutoff remnants drop further in lit AREA
        // while alpha 0.25-0.35 recovers dy 90-120 climb presence.
        // High-alpha sparks (alpha >= 0.45) stay byte-identical.
        // (globalAlpha is set BEFORE addGlow exactly as the original —
        // addGlow multiplies it by 0.6 in degraded mode — and the callback
        // reads that effective alpha back as a0, preserving the dimming.)
        const dx = p.vx * 0.02;
        const dy = p.vy * 0.02;
        ctx.globalAlpha = alpha;
        addGlow(ctx, perfGuard.degraded, () => {
          const a0 = ctx.globalAlpha;
          ctx.strokeStyle = p.color;
          if (alpha < 0.45) {
            const t = Math.min(1, (0.45 - alpha) / 0.2);
            const s = t * t * (3 - 2 * t);
            const prevCap = ctx.lineCap;
            ctx.lineCap = 'round';
            if (!perfGuard.degraded) {
              const segSq = dx * dx + dy * dy;
              const velGate = segSq >= 9 ? 1 : segSq / 9;
              const ws = s * velGate;
              const ct = alpha < 0.32 ? Math.max(0, (alpha - 0.1) / 0.22) : 1;
              const cutoff = ct * ct;
              if (ws * cutoff > 0.001) {
                const wShape = ws * ct;
                const trailScale = 1 + wShape * 0.8;
                ctx.globalAlpha = a0 * ws * 0.36 * cutoff;
                ctx.lineWidth = 1.5 + wShape * 8.5;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x - dx * trailScale, p.y - dy * trailScale);
                ctx.stroke();
              }
            }
            ctx.globalAlpha = a0 * (1 - s * 0.14);
            ctx.lineWidth = 1.5 + s * (perfGuard.degraded ? 1.5 : 1.0);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - dx, p.y - dy);
            ctx.stroke();
            ctx.lineCap = prevCap;
          } else {
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - dx, p.y - dy);
            ctx.stroke();
          }
        });
        lastParticleColor = '';
        continue;
      }
      if (p.kind === PARTICLE_CHUNK) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size, p.size);
        ctx.lineTo(-p.size, p.size);
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
        lastParticleColor = '';
        continue;
      }
      ctx.globalAlpha = p.kind === PARTICLE_SMOKE ? alpha * 0.45 : alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      if (p.color !== lastParticleColor) {
        ctx.fillStyle = p.color;
        lastParticleColor = p.color;
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // v12 Commit 4: ground light pool + contact shadow, world-space, drawn
    // after everything else on the ground but before the ship itself — the
    // engine visibly lights the ground on descent, and the shadow is the
    // single biggest depth cue in the game (also doubles as a landing aid).
    const shipThrustT = Math.min(1, thrustHeldT / 0.05);
    if (terrain && (state === 'playing' || state === 'levelComplete' || state === 'paused')) {
      const groundYNow = terrainYAt(terrain.points, ship.x);
      const altNow2 = groundYNow - ship.y;

      if (ship.thrusting && altNow2 < 120) {
        const spicy = stats.spicyFlame;
        const greenAmt = Math.min(255, 176 + stats.spicyStacks * 14);
        const flameColor = spicy ? `148, ${greenAmt}, 61` : '217, 164, 65';
        const poolAlpha = 0.3 * (1 - altNow2 / 120) * shipThrustT;
        if (poolAlpha > 0.003) {
          // §Commit 7: routed through addGlow for the degradation fallback.
          addGlow(ctx, perfGuard.degraded, () => {
            const rx = 46 + altNow2 * 0.15, ry = 12;
            ctx.translate(ship.x, groundYNow);
            ctx.scale(rx / ry, 1);
            const poolGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
            poolGrad.addColorStop(0, `rgba(${flameColor}, ${poolAlpha})`);
            poolGrad.addColorStop(1, `rgba(${flameColor}, 0)`);
            ctx.fillStyle = poolGrad;
            ctx.beginPath();
            ctx.arc(0, 0, ry, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }

      if (altNow2 < 280) {
        const shadowAlpha = 0.30 * (1 - altNow2 / 280);
        if (shadowAlpha > 0.003) {
          const hw = 26 * S * (0.35 + 0.65 * (1 - altNow2 / 280));
          ctx.beginPath();
          ctx.ellipse(ship.x, groundYNow - 1, hw, hw * 0.22, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(10, 6, 2, ${shadowAlpha})`;
          ctx.fill();
        }
      }
    }

    // v13 Live Ballistic Trajectory Arc & Predicted Touchdown Reticle
    if (state === 'playing' && terrain) {
      const effMass = effectiveMass({ massSum: stats.massSum, areaSum: stats.areaSum });
      const effArea = effectiveArea({ massSum: stats.massSum, areaSum: stats.areaSum });
      const gravitySign = gravityFlipActiveT > 0 ? -1 : 1;
      const gNow = gravitySign * gravityAccel(cfg.gravity, clampGravityProduct(cfg.gravity, stats.gravityMult), effMass);
      const wNow = windAccel(currentWind(cfg, windPhase), stats.windMult, effArea, effMass);
      const preview = predictBallisticTrajectory({
        x: renderShip.x,
        y: renderShip.y,
        vx: ship.vx,
        vy: ship.vy,
        ax: wNow,
        ay: gNow,
        terrain,
        sampleGroundY: (px) => terrainYAt(terrain.points, px),
        padBonus: stats.padBonus,
        dt: 0.12,
        maxSteps: 7,
      });
      drawTrajectoryArc(ctx, preview, t);
    }

    // Downward landing spotlight cone on final approach (< 140m)
    if (state === 'playing' && terrain) {
      const groundBelow = terrainYAt(terrain.points, renderShip.x);
      const alt = groundBelow - renderShip.y;
      if (alt > 8 && alt < 140) {
        const overPad = renderShip.x >= terrain.pad.xStart - stats.padBonus / 2 && renderShip.x <= terrain.pad.xEnd + stats.padBonus / 2;
        const speedOk = Math.hypot(ship.vx, ship.vy) < stats.landingSpeedTol;
        const angleOk = Math.abs(normalizeAngle(ship.angle)) < stats.landingAngleTol;
        const locked = overPad && speedOk && angleOk;
        const alpha = Math.min(1, (140 - alt) / 90) * (locked ? 0.24 : 0.16);
        const spread = 14 + alt * 0.24;
        const beamGrad = ctx.createLinearGradient(renderShip.x, renderShip.y + 8 * S, renderShip.x, groundBelow);
        beamGrad.addColorStop(0, locked ? `rgba(156, 224, 86, ${alpha.toFixed(3)})` : `rgba(255, 240, 200, ${alpha.toFixed(3)})`);
        beamGrad.addColorStop(1, locked ? 'rgba(156, 224, 86, 0.02)' : 'rgba(255, 240, 200, 0.01)');
        ctx.save();
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(renderShip.x - 4 * S, renderShip.y + 8 * S);
        ctx.lineTo(renderShip.x + 4 * S, renderShip.y + 8 * S);
        ctx.lineTo(renderShip.x + spread, groundBelow);
        ctx.lineTo(renderShip.x - spread, groundBelow);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Dynamic rocket engine ground-illumination bounce pool when thrusting near lunar surface
    if (state === 'playing' && terrain && renderShip.thrusting) {
      const gy = terrainYAt(terrain.points, renderShip.x);
      const alt = gy - renderShip.y;
      if (alt > 4 && alt < 190) {
        const proximity = 1 - alt / 190;
        const poolR = 28 + proximity * 56;
        const flicker = 0.85 + Math.random() * 0.25;
        ctx.save();
        ctx.globalCompositeOperation = perfGuard.degraded ? 'source-over' : 'lighter';
        const g = ctx.createRadialGradient(renderShip.x, gy, 2, renderShip.x, gy, poolR);
        g.addColorStop(0, `rgba(255, 204, 112, ${(0.34 * proximity * flicker).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(232, 126, 62, ${(0.12 * proximity * flicker).toFixed(3)})`);
        g.addColorStop(1, 'rgba(232, 126, 62, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(renderShip.x, gy + 2, poolR, poolR * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Ship (with tactile landing-gear spring compression on safe touchdown)
    if (state === 'start' || state === 'ready' || state === 'playing' || state === 'levelComplete' || state === 'paused') {
      ctx.save();
      if (landingSquishT > 0) {
        const u = landingSquishT / 0.36;
        const spring = Math.sin(u * Math.PI * 2.2) * u;
        const sx = 1 + spring * 0.14;
        const sy = 1 - spring * 0.20;
        const footY = renderShip.y + 11 * S;
        ctx.translate(renderShip.x, footY);
        ctx.scale(sx, sy);
        ctx.translate(-renderShip.x, -footY);
      }
      const rotDir: -1 | 0 | 1 = state === 'playing' ? (input.left ? -1 : input.right ? 1 : 0) : 0;
      drawShip({
        ctx, ship: renderShip, S, mood: currentMood(), shieldFlash, stats, pickedUpgrades,
        paint: equippedPaint(), pilotPhoto, faceMap, thrustT: shipThrustT,
        degraded: perfGuard.degraded, invulnT, moonAngle,
        chassisId: meta.chassis, charmId: meta.charm, rotDir,
      });
      ctx.restore();
      // v13 Diegetic flight ring around the lander (velocity vector, glide-slope ring, low-fuel arc, re-entry glow)
      if (state === 'playing') {
        drawDiegeticFlightHud(ctx, renderShip, stats, terrain, t);
      }
    }

    drawShockwaves(ctx, shockwaves, perfGuard.degraded);
    drawCallouts(ctx, callouts);

    // §Commit 3: baseline landing readability — a small readiness tick under
    // the ship near the ground, independent of any upgrade (Echo Altimeter
    // still adds the numeric px/s readout + touchdown forecast on top).
    if (state === 'playing' && terrain && terrainYAt(terrain.points, ship.x) - ship.y < 140) {
      const spd = Math.hypot(ship.vx, ship.vy);
      const speedOk = spd < stats.landingSpeedTol;
      const angleOk = Math.abs(normalizeAngle(ship.angle)) < stats.landingAngleTol;
      const col = speedOk && angleOk ? '#94B03D' : speedOk || angleOk ? '#D9A441' : '#C97B3D';
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = col;
      const barW = 14, barH = 3, barR = 1.5;
      const bx = ship.x - barW / 2, by = ship.y + 15 * S;
      ctx.beginPath();
      if (typeof (ctx as any).roundRect === 'function') {
        (ctx as any).roundRect(bx, by, barW, barH, barR);
      } else {
        (ctx as any).rect(bx, by, barW, barH);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // Fog overlay — v9 fairness rework. The old fog was a near-black wall
    // with a small hole ("unviewable"). Now: a lighter veil, a much bigger
    // visibility bubble, the terrain silhouette stays faintly readable
    // through it, and the pad's beacons pulse through the murk so you
    // always have SOMETHING to navigate by. Scanner still trivializes it.
    if (cfg.fog) {
      ctx.save();
      ctx.fillStyle = 'rgba(10,7,4,0.74)';
      ctx.fillRect(0, 0, width, height);
      const fogR = 240 + (S - 1) * 110;
      const grad = ctx.createRadialGradient(ship.x, ship.y, 50, ship.x, ship.y, fogR);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // Terrain outline ghosting through the fog
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#4a3620';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      terrain.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      // Pad beacons pulse through the fog
      const blinkOn = Math.floor(t * 2) % 2 === 0;
      if (blinkOn) {
        for (const bx of [terrain.pad.xStart + 3, terrain.pad.xEnd - 3]) {
          const bg = ctx.createRadialGradient(bx, terrain.pad.y - 6, 1, bx, terrain.pad.y - 6, 26);
          bg.addColorStop(0, 'rgba(148,176,61,0.5)');
          bg.addColorStop(1, 'rgba(148,176,61,0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(bx, terrain.pad.y - 6, 26, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // §7 Valkyrie Autopilot: cyan trajectory line to the pad while the PD
    // controller is flying the ship (world-space; the OSD text is drawn in
    // screen space after the camera pops).
    if (valkyrieActive && terrain) {
      ctx.save();
      const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(94, 214, 214, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(padCx, terrain.pad.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Phoenix revive flash — golden wash fading out
    if (phoenixFlashT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.55, phoenixFlashT * 0.7);
      ctx.fillStyle = '#FFC94A';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Scanner guidance — above the fog so it punches through it. §5.1
    // escalation: stack 1 = guidance line (as before); stack 2+ additionally
    // projects a touchdown-forecast marker (where current vx will carry the
    // ship by the time it reaches the pad's altitude); stack 3+ widens the
    // beam glow around the guidance line.
    if (stats.scanner && state === 'playing') {
      const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
      ctx.save();
      if (stats.scanner >= 3) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148,176,61,0.16)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(ship.x, ship.y);
        ctx.lineTo(padCx, terrain.pad.y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = 'rgba(148,176,61,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(padCx, terrain.pad.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(148,176,61,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padCx - 6, terrain.pad.y - 15);
      ctx.lineTo(padCx, terrain.pad.y - 8);
      ctx.lineTo(padCx + 6, terrain.pad.y - 15);
      ctx.stroke();
      ctx.restore();

      if (stats.scanner >= 2) {
        const dropDist = terrain.pad.y - ship.y;
        const fallTime = ship.vy > 5 ? dropDist / ship.vy : 1.2;
        const forecastX = Math.max(10, Math.min(width - 10, ship.x + ship.vx * Math.max(0, fallTime)));
        const forecastY = terrainYAt(terrain.points, forecastX);
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = '#7BA7C7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(forecastX, forecastY - 3, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(forecastX - 4, forecastY - 3);
        ctx.lineTo(forecastX + 4, forecastY - 3);
        ctx.moveTo(forecastX, forecastY - 7);
        ctx.lineTo(forecastX, forecastY + 1);
        ctx.stroke();
        ctx.restore();
      }
    }

    // §7 Echo Altimeter: independent of Scanner — touchdown-point forecast
    // marker (reused geometry) + a landing-speed readout near the ship.
    if (stats.echoAltimeterStacks > 0 && state === 'playing' && terrain) {
      const dropDist = terrainYAt(terrain.points, ship.x) - ship.y;
      const fallTime = ship.vy > 5 ? dropDist / ship.vy : 0.6;
      const forecastX = Math.max(10, Math.min(width - 10, ship.x + ship.vx * Math.max(0, fallTime)));
      const forecastY = terrainYAt(terrain.points, forecastX);
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#D8C4E8';
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.arc(forecastX, forecastY - 3, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      const spd = Math.hypot(ship.vx, ship.vy);
      ctx.font = `${Math.max(10, Math.round(width / 80))}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'left';
      ctx.fillStyle = spd < stats.landingSpeedTol ? '#94B03D' : '#C97B3D';
      ctx.fillText(`${Math.round(spd)} px/s`, ship.x + 14 * S, ship.y);
      ctx.restore();
    }

    // §7 Landing Lights: below 150m, a pad arrow + touchdown marker (a
    // lighter-weight cousin of the Scanner display, independent of it).
    if (stats.landingLightStacks > 0 && state === 'playing' && terrain) {
      const alt = terrainYAt(terrain.points, ship.x) - ship.y;
      if (alt < 150) {
        const padCx = (terrain.pad.xStart + terrain.pad.xEnd) / 2;
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#F4EBDA';
        ctx.beginPath();
        const dir = Math.sign(padCx - ship.x) || 1;
        ctx.moveTo(ship.x + dir * 16 * S, ship.y);
        ctx.lineTo(ship.x + dir * 10 * S, ship.y - 4 * S);
        ctx.lineTo(ship.x + dir * 10 * S, ship.y + 4 * S);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(padCx, terrain.pad.y - 4, 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#F4EBDA';
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- end of world-space rendering: pop the dynamic-camera transform ---
    ctx.restore();

    // High-speed dive peripheral lines (screen-space)
    if (state === 'playing') {
      drawSpeedLines(ctx, width, height, Math.hypot(ship.vx, ship.vy), t, reducedMotion);
    }

    // §6.2 Active-ability cooldown pips — screen-space, lifted above
    // .touch-controls on coarse-pointer / narrow screens so buttons never overlap.
    const hasTouchControls = window.matchMedia('(pointer: coarse)').matches || width <= 720;
    const bottomHudOffset = hasTouchControls ? 116 : 34;
    if (stats.abilityDefs.length > 0) {
      drawAbilityPips(ctx, abilityDefStates, 10, height - bottomHudOffset);
    }

    // Chrono Crystal bullet-time: cool-toned vignette + indicator (screen)
    if (slowmoActive) {
      ctx.save();
      const vg = ctx.createRadialGradient(width / 2, height / 2, height * 0.35, width / 2, height / 2, height * 0.85);
      vg.addColorStop(0, 'rgba(123, 167, 199, 0)');
      vg.addColorStop(1, 'rgba(123, 167, 199, 0.16)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${Math.max(11, Math.round(width / 68))}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(123, 167, 199, 0.9)';
      ctx.fillText('⌛ chrono', width - 12, height - (hasTouchControls ? 116 : 12));
      ctx.restore();
    }

    // §7 Valkyrie Autopilot OSD text (screen-space, clear of .flight-panel)
    if (valkyrieActive) {
      ctx.save();
      ctx.font = `${Math.max(11, Math.round(width / 68))}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(94, 214, 214, 0.9)';
      ctx.fillText('🤖 autopilot engaged', width / 2, 78);
      ctx.restore();
    }

    // Wind indicator (clear of .flight-panel)
    if ((cfg.wind > 0 || cfg.windGust > 0) && state === 'playing') {
      const w = currentWind(cfg, windPhase) * stats.windMult;
      const mag = Math.abs(w);
      if (mag > 1.5) {
        const arrows = (w > 0 ? '→' : '←').repeat(Math.min(3, Math.max(1, Math.round(mag / 12))));
        ctx.save();
        ctx.font = `${Math.max(11, Math.round(width / 68))}px "JetBrains Mono Variable", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(185,164,128,0.85)';
        ctx.fillText(`wind ${arrows}`, width / 2, 62);
        ctx.restore();
      }
    }

    // Level intro hazard tags + CAPCOM radio strip — strictly clear of the ship and HUD!
    if (introT > 0 && state === 'playing') {
      const a = introT > 1.9 ? (2.4 - introT) / 0.5 : introT < 0.7 ? introT / 0.7 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));

      // Only draw compact amber hazard pills below the LVL chip when hazards exist (zero duplicate title!)
      const tags: string[] = [];
      if (cfg.surge) tags.unshift('⚠ SURGE +50%✨');
      if (cfg.movingPad) tags.push('MOVING PAD');
      if (cfg.fog) tags.push('FOG');
      if (cfg.asteroids) tags.push('DEBRIS');
      if (cfg.ufos) tags.push('HOSTILES');
      if (cfg.wind > 8) tags.push('WIND');
      if (cosmicDiceRoll) tags.push(`🎲 ${cosmicDiceRoll.up}×2 / ${cosmicDiceRoll.down}×0.5`);

      if (tags.length) {
        ctx.textAlign = 'left';
        ctx.font = `600 10px "JetBrains Mono Variable", monospace`;
        const tagLine = tags.join(' · ');
        const tw = ctx.measureText(tagLine).width + 16;
        ctx.fillStyle = 'rgba(12, 18, 36, 0.78)';
        ctx.strokeStyle = 'rgba(245, 182, 78, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (typeof (ctx as any).roundRect === 'function') {
          (ctx as any).roundRect(14, 62, tw, 20, 6);
        } else {
          ctx.rect(14, 62, tw, 20);
        }
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFD470';
        ctx.fillText(tagLine, 22, 75);
      }

      // Sleek bottom-left CAPCOM radio pill (above touch controls, completely clear of flight path)
      if (activeRadioLine) {
        const radioY = height - (hasTouchControls ? 124 : 20);
        ctx.textAlign = 'left';
        ctx.font = `500 11px "JetBrains Mono Variable", monospace`;
        const textW = Math.min(width - 48, ctx.measureText(activeRadioLine).width + 28);
        ctx.fillStyle = 'rgba(8, 13, 28, 0.82)';
        ctx.strokeStyle = 'rgba(116, 236, 152, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (typeof (ctx as any).roundRect === 'function') {
          (ctx as any).roundRect(14, radioY - 14, textW, 22, 8);
        } else {
          ctx.rect(14, radioY - 14, textW, 22);
        }
        ctx.fill();
        ctx.stroke();

        // Live green telemetry dot
        ctx.fillStyle = '#74EC98';
        ctx.beginPath();
        ctx.arc(24, radioY - 3, 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#E6F4EA';
        ctx.fillText(activeRadioLine, 33, radioY + 1);
      }
      ctx.restore();
    }

    ctx.restore();

    // v12 Commit 7: shooting star — screen-space ambient life, above the
    // world/parallax layers but below the vignette (drawn last, below).
    // §Commit 7 gate list: disabled entirely (not just un-spawned) while
    // the degradation guard is tripped.
    if (shootingStar && !perfGuard.degraded) {
      const alpha = Math.max(0, Math.min(1, shootingStar.life / 0.7));
      const speed = Math.hypot(shootingStar.vx, shootingStar.vy);
      const len = speed * 0.06;
      const ux = shootingStar.vx / (speed || 1), uy = shootingStar.vy / (speed || 1);
      addGlow(ctx, false, () => {
        ctx.strokeStyle = `rgba(244, 235, 218, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shootingStar!.x, shootingStar!.y);
        ctx.lineTo(shootingStar!.x - ux * len, shootingStar!.y - uy * len);
        ctx.stroke();
      });
    }

    // v12 Commit 7: wind streaks — ambient wind-direction cue, screen-space,
    // faint drifting lines communicating wind direction (complements the
    // HUD arrows). Disabled while degraded.
    if (windStreaks && terrain && !perfGuard.degraded) {
      const windNow = currentWind(cfg, windPhase);
      if (Math.abs(windNow) > 12) {
        ctx.save();
        ctx.strokeStyle = '#B9A480';
        ctx.globalAlpha = 0.10;
        ctx.lineWidth = 1;
        for (const s of windStreaks) {
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + (windNow > 0 ? s.len : -s.len), s.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Toast queue (achievements, stardust payouts) — drawn unshaken, top center below .flight-panel
    toasts.slice(0, 4).forEach((toast, i) => {
      const alpha = Math.min(1, toast.t / 0.5) * Math.min(1, (4.4 - toast.t) * 2.4);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha)) * 0.95;
      ctx.font = `${Math.max(12, Math.round(width / 60))}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'center';
      const tw = ctx.measureText(toast.text).width;
      const ty = 76 + i * (Math.max(12, Math.round(width / 60)) + 16);
      ctx.fillStyle = 'rgba(23, 16, 9, 0.85)';
      ctx.fillRect(width / 2 - tw / 2 - 12, ty - 15, tw + 24, 24);
      ctx.strokeStyle = 'rgba(217, 164, 65, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(width / 2 - tw / 2 - 12, ty - 15, tw + 24, 24);
      ctx.fillStyle = '#F4EBDA';
      ctx.fillText(toast.text, width / 2, ty + 2);
      ctx.restore();
    });

    // v12 Commit 1: vignette — LAST draw call, screen-space, one drawImage.
    if (vignetteCanvas) ctx.drawImage(vignetteCanvas, 0, 0);
  }

  function updateHud() {
    updateHudEl({
      hud, ship, stats, terrain, levelIndex, cfg, bestFor: () => bestFor(difficulty), stardust,
      streak: cleanStreak,
      compact: width < 480,
    });
  }

  // --- Main loop: fixed 120Hz physics accumulator (§4.1) ---------------------
  // Frame time is clamped to MAX_FRAME_TIME (0.05s) so a tab-switch stall
  // doesn't fire off hundreds of catch-up physics ticks at once. The
  // accumulator itself is what the Chrono Crystal slow-mo scales (world time
  // scale 0.75 is applied inside step() via `pdt`, per tick) — see step().
  // After draining the accumulator, render the latest state once; there is
  // no interpolation between physics ticks (120Hz sim vs <=144Hz display is
  // imperceptible without it).
  let lastT = performance.now();
  let raf = 0;
  let accumulator = 0;
  let loopPaused = false;

  function loop(t: number) {
    if (loopPaused) { raf = requestAnimationFrame(loop); return; }
    const rawFrameMs = Math.max(0, t - lastT);
    // §8.5: the degradation guard needs the UN-clamped frame time — the
    // MAX_FRAME_TIME clamp below exists to stop the physics accumulator
    // from "catching up" in a huge burst after a tab-switch stall, but that
    // same stall is exactly the kind of jank the guard should notice and
    // react to, so it's sampled before clamping.
    perfGuard.sample(rawFrameMs);

    let frameDt = rawFrameMs / 1000;
    lastT = t;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > MAX_FRAME_TIME) frameDt = MAX_FRAME_TIME;

    // v12 Commit 5: hit-stop — freeze physics + frame timers for a few
    // frames at the moment of impact (set in destroyShip()/handleTouchdown).
    // lastT already advanced above, so resuming afterward doesn't produce
    // an accumulator catch-up burst; perfGuard already sampled the real
    // frame time above, so a frozen (cheap) frame can't false-trip it.
    if (hitStopT > 0) {
      hitStopT -= rawFrameMs / 1000;
      draw();
      updateHud();
      raf = requestAnimationFrame(loop);
      return;
    }

    updateFrameTimers(frameDt);

    accumulator += touchdownSlowMoT > 0 ? frameDt * 0.42 : frameDt;
    while (accumulator >= DT) {
      step(DT);
      accumulator -= DT;
    }

    draw();
    updateHud();
    raf = requestAnimationFrame(loop);
  }

  // Pause physics accumulation + stop thrust audio when the tab is hidden;
  // resume cleanly (no catch-up burst — lastT/accumulator reset on resume).
  function onVisibilityChange() {
    if (document.hidden) {
      loopPaused = true;
      audio.stopThrust();
      music.duck(false);
      pauseGame();
    } else {
      loopPaused = false;
      lastT = performance.now();
      accumulator = 0;
    }
  }
  document.addEventListener('visibilitychange', onVisibilityChange);

  resize();
  // The opening is a live, playable scene rather than a disconnected card.
  // It uses the same deterministic first-level world but never steps physics
  // until the pilot chooses "begin descent".
  loadLevel(0);
  window.addEventListener('resize', resize);
  // visualViewport fires its own resize event when the address bar
  // collapses/expands or the on-screen keyboard opens, independent of
  // window's resize event on some mobile browsers — listen to both.
  let vvResizeT = 0;
  function onVisualViewportResize() {
    window.clearTimeout(vvResizeT);
    vvResizeT = window.setTimeout(resize, 60);
  }
  window.visualViewport?.addEventListener('resize', onVisualViewportResize);
  function onOrientation() {
    setTimeout(resize, 150);
  }
  window.addEventListener('orientationchange', onOrientation);
  applySound();
  showStartScreen();
  raf = requestAnimationFrame(loop);

  return function cleanup() {
    disposed = true;
    clearUpgradeTimer();
    window.clearTimeout(crashTimerId);
    window.clearTimeout(vvResizeT);
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.visualViewport?.removeEventListener('resize', onVisualViewportResize);
    window.removeEventListener('orientationchange', onOrientation);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', clearInputs);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    audio.dispose();
    music.dispose();
    stopCameraStream();
  };
}
