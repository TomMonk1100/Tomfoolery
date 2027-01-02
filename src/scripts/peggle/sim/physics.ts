/**
 * Pure, deterministic 120Hz physics and Peggle scoring engine.
 * Zero DOM dependencies: shared identically by the browser loop, AI preview,
 * online WebRTC lockstep, and Vitest unit tests.
 */
import { MASTERS } from '../data/masters';
import { hasRelic } from '../data/relics';
import { hashSeed } from './rng';
import {
  BALL_R,
  BOARD_H,
  DT,
  BOARD_W,
  CATCHER_BASE_HALF_W,
  CATCHER_RIM_R,
  CATCHER_Y,
  FEVER_CUPS,
  FEVER_TIERS,
  FREE_BALL_THRESHOLDS,
  getCannonPositions,
  GRAVITY,
  HURRY_DURATION,
  LAUNCH_SPEED,
  LAUNCH_Y,
  MAX_AIM_ANGLE,
  MIN_AIM_ANGLE,
  ULTRA_FEVER_CUPS,
  type Ball,
  type BoardSpec,
  type BoardState,
  type Cannon,
  type Flipper,
  type GameMode,
  type MasterId,
  type Peg,
  type PegKind,
  type PlayerCount,
  type PlayerIndex,
  type RelicId,
  type SeatKind,
  type ShotRhythm,
  type SimEvent,
  type StepInput,
} from './types';

function nextRand(board: BoardState): number {
  let a = (board.rngSeed + 0x6d2b79f5) >>> 0;
  board.rngSeed = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function basePegValue(kind: PegKind, ownerRelics: readonly RelicId[], starSurge: boolean): number {
  let pts = 10;
  if (kind === 'orange') {
    pts = hasRelic(ownerRelics, 'cinnamon-dust') ? 200 : 100;
  } else if (kind === 'purple') {
    pts = 500;
  } else if (kind === 'star') {
    pts = 150;
  } else if (kind === 'green') {
    pts = 10;
  }
  if (starSurge) pts *= 2;
  return pts;
}

export function getFeverMultiplier(board: BoardState): { mult: number; label: string; ratio: number } {
  const cleared = board.initialOrange - board.orangeLeft;
  const ratio = board.initialOrange > 0 ? clamp(cleared / board.initialOrange, 0, 1) : 1;
  if (board.feverActive) return { mult: 100, label: 'FEVER', ratio: 1 };
  let active = FEVER_TIERS[0];
  for (const tier of FEVER_TIERS) {
    if (ratio >= tier.minCleared) active = tier;
  }
  return { mult: active.mult, label: active.label, ratio };
}

function getMugHalfWidth(board: BoardState): number {
  let mult = 1;
  for (const c of board.cannons) {
    mult = Math.max(mult, MASTERS[c.masterId].baseMugBonus);
    if (hasRelic(board.relics[c.owner] ?? [], 'wide-saucer')) mult *= 1.3;
  }
  if (board.starSurgeActive) mult *= 1.25;
  return Math.min(130, Math.round(CATCHER_BASE_HALF_W * mult));
}

function makeCannon(
  owner: PlayerIndex,
  seat: SeatKind,
  masterId: MasterId,
  x: number,
  ballsLeft: number,
  relics: readonly RelicId[],
): Cannon {
  return {
    owner,
    seat,
    masterId,
    x,
    y: LAUNCH_Y,
    angle: Math.PI / 2,
    recoil: 0,
    locked: false,
    lockedAngle: Math.PI / 2,
    hurryTimer: 0,
    guideTurns: hasRelic(relics, 'flying-goggles') ? 999 : 0,
    flipperTurns: 0,
    fireballTurns: 0,
    ghostTurns: 0,
    tripleScoreTurns: 0,
    magicHatTurns: 0,
    shotsFired: 0,
    ballsLeft,
    score: 0,
    shotScore: 0,
    shotPegSum: 0,
    shotPegsHit: 0,
    styleBonusThisShot: 0,
    streakCatch: 0,
    freeBallsAwardedThisShot: 0,
    powerActivations: 0,
    mood: 'idle',
    moodTimer: 0,
    reloadTimer: 0,
    lastPowerLabel: '',
  };
}

function makeFlippers(): [Flipper, Flipper] {
  const y = BOARD_H - 96;
  return [
    {
      side: 'left',
      pivotX: 190,
      pivotY: y,
      length: 76,
      angle: 0.36,
      restAngle: 0.36,
      activeAngle: -0.58,
      angularVel: 0,
      pressed: false,
    },
    {
      side: 'right',
      pivotX: BOARD_W - 190,
      pivotY: y,
      length: 76,
      angle: Math.PI - 0.36,
      restAngle: Math.PI - 0.36,
      activeAngle: Math.PI + 0.58,
      angularVel: 0,
      pressed: false,
    },
  ];
}

export function clonePegs(pegs: readonly Peg[]): Peg[] {
  return pegs.map((p) => ({
    ...p,
    motion: p.motion.kind === 'none' ? { kind: 'none' } : { ...p.motion },
  }));
}

const DEFAULT_MASTERS: readonly MasterId[] = ['monkey', 'toucan', 'tortoise', 'frog'];

export function createBoardState(
  spec: BoardSpec,
  mode: GameMode,
  masters: readonly MasterId[],
  relics: readonly (readonly RelicId[])[],
  shotRhythm: ShotRhythm = 'sync',
  stage = spec.stage,
  ballsPerPlayer = 10,
  playerCount?: number,
  seats?: readonly SeatKind[],
): BoardState {
  const inferred = mode === 'roguelike' ? 1 : Math.min(4, Math.max(2, playerCount ?? Math.max(2, masters.length)));
  const count = inferred as PlayerCount;
  const isMultiplayer = count >= 2;
  const isCoop = mode === 'local-coop' || mode === 'online-coop';
  const cannonXs = getCannonPositions(count);

  const normalizedRelics: RelicId[][] = Array.from({ length: count }, (_, i) => [...(relics[i] ?? [])]);
  const cannons: Cannon[] = Array.from({ length: count }, (_, i) => {
    const owner = i as PlayerIndex;
    const seat: SeatKind = seats?.[i] ?? (mode === 'ai-duel' && i >= 1 ? 'ai' : 'human');
    const masterId = masters[i] ?? DEFAULT_MASTERS[i % 4];
    const r = normalizedRelics[i];
    const balls = (isMultiplayer && !isCoop ? 7 : ballsPerPlayer) + (hasRelic(r, 'hot-refill') ? 2 : 0);
    return makeCannon(owner, seat, masterId, cannonXs[i], balls, r);
  });

  const pegs = clonePegs(spec.pegs);
  const orangeLeft = pegs.filter((p) => p.kind === 'orange' && !p.removed).length;

  const state: BoardState = {
    spec,
    mode,
    shotRhythm: isMultiplayer ? shotRhythm : 'sync',
    phase: 'aiming',
    playerCount: count,
    isMultiplayer,
    isTwoPlayer: isMultiplayer,
    isCoop,
    stage,
    relics: normalizedRelics,
    cannons,
    pegs,
    bumpers: spec.bumpers.map((b) => ({ ...b })),
    portals: spec.portals.map((p) => ({ ...p })),
    balls: [],
    catcher: {
      x: BOARD_W / 2,
      y: CATCHER_Y,
      halfW: CATCHER_BASE_HALF_W,
      speed: 145,
      dir: 1,
      pyramidTurns: 0,
      flash: 0,
    },
    flippers: makeFlippers(),
    reserveGreens: spec.reserveGreenCount,
    initialOrange: orangeLeft,
    orangeLeft,
    totalPegsInitial: pegs.length,
    pegsRemoved: 0,
    simTime: 0,
    simTick: 0,
    shotTick: 0,
    volleyCount: 0,
    nextBallId: 1,
    slowMo: 1,
    zoomTarget: null,
    camZoom: 1,
    camX: BOARD_W / 2,
    camY: BOARD_H / 2,
    lastOrangeTick: -999,
    lastOrangeHit: null,
    clinkChainThisShot: 0,
    feverActive: false,
    feverUltra: false,
    feverTimer: 0,
    feverWinner: null,
    feverCupHits: [0, 0, 0, 0, 0],
    starsLit: 0,
    starSurgeActive: false,
    clinksThisBoard: 0,
    styleShots: [],
    rngSeed: hashSeed(spec.seed, stage * 37 + 9),
    lightningArcs: [],
    steamPuffs: [],
    events: [],
    clearStats: null,
  };

  state.catcher.halfW = getMugHalfWidth(state);
  return state;
}

function updatePegPositions(board: BoardState, dt: number): void {
  const t = board.simTime;
  for (const peg of board.pegs) {
    if (peg.removed) continue;
    if (peg.pulse > 0) peg.pulse = Math.max(0, peg.pulse - dt);

    const m = peg.motion;
    if (m.kind === 'orbit') {
      const a = m.phase + t * m.speed;
      peg.x = m.cx + Math.cos(a) * m.radius;
      peg.y = m.cy + Math.sin(a) * m.radius;
    } else if (m.kind === 'rail') {
      const u = 0.5 + 0.5 * Math.sin(m.phase + t * m.speed);
      peg.x = m.x1 + (m.x2 - m.x1) * u;
      peg.y = m.y1 + (m.y2 - m.y1) * u;
    } else if (m.kind === 'pendulum') {
      const a = Math.sin(m.phase + t * m.speed) * m.swing;
      peg.x = m.cx + Math.sin(a) * m.length;
      peg.y = m.cy + Math.cos(a) * m.length;
    } else {
      peg.x = peg.baseX;
      peg.y = peg.baseY;
    }

    // Apply Berg Deep Freeze slide offset
    if (Math.abs(peg.slideVx) > 0.2 || Math.abs(peg.slideVy) > 0.2) {
      peg.slideOffsetX = clamp(peg.slideOffsetX + peg.slideVx * dt, -38, 38);
      peg.slideOffsetY = clamp(peg.slideOffsetY + peg.slideVy * dt, -26, 26);
      const damp = Math.pow(0.08, dt);
      peg.slideVx *= damp;
      peg.slideVy *= damp;
    }
    peg.x = clamp(peg.x + peg.slideOffsetX, 28, BOARD_W - 28);
    peg.y = clamp(peg.y + peg.slideOffsetY, 92, BOARD_H - 86);
  }
}

/** Optional Master Hu Zen Compass gentle nudge toward densest orange cluster. */
function applyZenCompass(board: BoardState, owner: PlayerIndex, angle: number): number {
  if (!hasRelic(board.relics[owner] ?? [], 'zen-compass')) return angle;
  const cannon = board.cannons[owner];
  if (!cannon) return angle;
  let bestAngle = angle;
  let bestScore = -1;
  for (let delta = -0.1; delta <= 0.101; delta += 0.025) {
    const cand = clamp(angle + delta, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
    const preview = simulateTrajectory(board, owner, cand, 130, false, true);
    if (preview.firstHitKind === 'orange' || preview.firstHitKind === 'green') {
      const bonus = preview.firstHitKind === 'orange' ? 2 : 1.5;
      const closeness = 1 - Math.abs(delta) * 4;
      if (bonus + closeness > bestScore) {
        bestScore = bonus + closeness;
        bestAngle = cand;
      }
    }
  }
  return bestAngle;
}

function spawnBall(
  board: BoardState,
  owner: PlayerIndex,
  x: number,
  y: number,
  angle: number,
  opts: Partial<
    Pick<
      Ball,
      'heavy' | 'fireball' | 'ghostly' | 'spookyLeft' | 'uberVolt' | 'isBonusGold' | 'style' | 'venomSplash' | 'stormArcs' | 'canPhaseAnytime'
    >
  > = {},
  speed?: number,
): Ball {
  const cannon = board.cannons[owner];
  const master = MASTERS[cannon?.masterId ?? 'monkey'];
  const actualSpeed = speed ?? LAUNCH_SPEED * master.launchSpeedMult;
  const isHeavy = Boolean(opts.heavy) || cannon?.masterId === 'tortoise';
  const baseRadius = BALL_R * master.ballRadiusMult;
  const b: Ball = {
    id: board.nextBallId++,
    owner,
    style: opts.style ?? master.ballStyle,
    x,
    y,
    vx: Math.cos(angle) * actualSpeed,
    vy: Math.sin(angle) * actualSpeed,
    r: opts.heavy && cannon?.masterId !== 'tortoise' ? baseRadius + 2.8 : baseRadius,
    heavy: isHeavy,
    fireball: Boolean(opts.fireball),
    ghostly: Boolean(opts.ghostly),
    spookyLeft: opts.spookyLeft ?? 0,
    uberVolt: Boolean(opts.uberVolt),
    venomSplash: opts.venomSplash ?? cannon?.masterId === 'frog',
    stormArcs: opts.stormArcs ?? cannon?.masterId === 'eel',
    canPhaseAnytime: opts.canPhaseAnytime ?? cannon?.masterId === 'chameleon',
    isBonusGold: Boolean(opts.isBonusGold),
    portalCooldown: 0,
    clinkCooldown: 0,
    stuckX: x,
    stuckY: y,
    stuckTime: 0,
    age: 0,
    hitsThisShot: 0,
    orangeHitsThisShot: 0,
    nonBlueCount: 0,
    lastNonBlueX: x,
    lastNonBlueY: y,
    lastNonBlueKind: null,
    hitWallBeforePeg: false,
    hitRimBeforePeg: false,
    hitPegYet: false,
    active: true,
    caughtInMug: false,
    feverCupIndex: -1,
    trail: [],
  };
  board.balls.push(b);
  return b;
}

function resetShotCounters(board: BoardState, cannon: Cannon): void {
  cannon.shotScore = 0;
  cannon.shotPegSum = 0;
  cannon.shotPegsHit = 0;
  cannon.styleBonusThisShot = 0;
  cannon.freeBallsAwardedThisShot = 0;
  cannon.locked = false;
  cannon.hurryTimer = 0;
  board.starSurgeActive = false;
}

function launchFromCannon(board: BoardState, cannon: Cannon, rawAngle: number): void {
  if (cannon.ballsLeft <= 0) return;
  const angle = applyZenCompass(board, cannon.owner, clamp(rawAngle, MIN_AIM_ANGLE, MAX_AIM_ANGLE));
  cannon.angle = angle;
  cannon.lockedAngle = angle;
  cannon.recoil = 1;
  cannon.ballsLeft -= 1;
  cannon.shotsFired += 1;
  cannon.reloadTimer = 0.55;

  const relics = board.relics[cannon.owner] ?? [];
  const isHeavy =
    (hasRelic(relics, 'heavy-tamper') && cannon.shotsFired % 3 === 0) ||
    cannon.masterId === 'tortoise';
  const isTwin = hasRelic(relics, 'double-portafilter') && cannon.shotsFired % 4 === 0;
  const isFireball = cannon.fireballTurns > 0;
  const isUber = isFireball && cannon.masterId === 'macaw';
  const muzzleX = cannon.x + Math.cos(angle) * 28;
  const muzzleY = cannon.y + Math.sin(angle) * 28;

  board.steamPuffs.push({ x: muzzleX, y: muzzleY, angle, ttl: 0.36, maxTtl: 0.36 });

  if (isTwin) {
    spawnBall(board, cannon.owner, muzzleX, muzzleY, clamp(angle - 0.06, MIN_AIM_ANGLE, MAX_AIM_ANGLE), {
      heavy: isHeavy,
      fireball: isFireball,
      uberVolt: isUber,
    });
    spawnBall(board, cannon.owner, muzzleX, muzzleY, clamp(angle + 0.06, MIN_AIM_ANGLE, MAX_AIM_ANGLE), {
      heavy: isHeavy,
      fireball: isFireball,
      uberVolt: isUber,
    });
  } else {
    spawnBall(board, cannon.owner, muzzleX, muzzleY, angle, {
      heavy: isHeavy,
      fireball: isFireball,
      uberVolt: isUber,
    });
  }

  board.events.push({
    type: 'fire',
    owner: cannon.owner,
    angle,
    ballCount: isTwin ? 2 : 1,
    heavy: isHeavy,
    fireball: isFireball,
  });
}

/**
 * Fires all loaded cannons simultaneously at the exact same simulation tick.
 * Used for Solo mode and 2–4P Sync Fire mode.
 */
export function fireVolley(board: BoardState, angles: readonly number[]): boolean {
  if (board.phase !== 'aiming') return false;
  const canAnyFire = board.cannons.some((c) => c.ballsLeft > 0);
  if (!canAnyFire) return false;

  board.volleyCount += 1;
  board.shotTick = 0;
  board.slowMo = 1;
  board.zoomTarget = null;
  board.clinkChainThisShot = 0;
  board.lastOrangeHit = null;
  board.balls = [];

  for (const cannon of board.cannons) {
    resetShotCounters(board, cannon);
    const desired = angles[cannon.owner] ?? cannon.lockedAngle;
    if (cannon.ballsLeft > 0) {
      launchFromCannon(board, cannon, desired);
    }
  }

  board.phase = 'flying';
  return true;
}

/** Fires one player's cannon immediately (used in optional Free-Fire multiplayer rhythm). */
export function fireSingleBall(board: BoardState, owner: PlayerIndex, angle: number): boolean {
  if (board.phase === 'stage-clear' || board.phase === 'stage-fail') return false;
  const cannon = board.cannons[owner];
  if (!cannon || cannon.ballsLeft <= 0 || cannon.reloadTimer > 0) return false;
  if (board.phase === 'aiming') {
    board.volleyCount += 1;
    board.shotTick = 0;
    board.clinkChainThisShot = 0;
    board.lastOrangeHit = null;
    for (const c of board.cannons) resetShotCounters(board, c);
  }
  launchFromCannon(board, cannon, angle);
  board.phase = 'flying';
  return true;
}

function awardStyleShot(
  board: BoardState,
  owner: PlayerIndex | 'all',
  label: string,
  basePoints: number,
  x: number,
  y: number,
): void {
  const applyTo = (c: Cannon, pts: number) => {
    let finalPts = pts * MASTERS[c.masterId].styleMult;
    if (hasRelic(board.relics[c.owner] ?? [], 'starlight-syrup')) finalPts *= 2;
    const rounded = Math.round(finalPts);
    c.styleBonusThisShot += rounded;
    return rounded;
  };
  let shown = basePoints;
  if (owner === 'all') {
    for (const c of board.cannons) shown = applyTo(c, basePoints);
  } else {
    const c = board.cannons[owner];
    if (c) shown = applyTo(c, basePoints);
  }
  board.styleShots.push({ label, points: shown, owner });
  board.events.push({ type: 'style-shot', owner, label, points: shown, x, y });
}

function countOrangeLeft(board: BoardState): number {
  let left = 0;
  for (const p of board.pegs) {
    if (!p.removed && !p.lit && p.kind === 'orange') left++;
  }
  return left;
}

function countAllUnhitLeft(board: BoardState): number {
  let left = 0;
  for (const p of board.pegs) {
    if (!p.removed && !p.lit) left++;
  }
  return left;
}

function triggerExtremeFever(board: BoardState, winner: PlayerIndex): void {
  if (board.feverActive) return;
  const ultra = countAllUnhitLeft(board) === 0;
  board.feverActive = true;
  board.feverUltra = ultra;
  board.feverTimer = 0;
  board.slowMo = 1;
  board.zoomTarget = null;
  board.feverWinner = board.isCoop ? 'coop' : winner;
  board.phase = 'fever';
  const fanfare = MASTERS[board.cannons[winner]?.masterId ?? board.cannons[0].masterId].fanfare;
  board.events.push({
    type: 'fever',
    winner: board.feverWinner,
    ultra,
    fanfare,
  });
}

function lightPeg(
  board: BoardState,
  peg: Peg,
  owner: PlayerIndex,
  fromBall?: Ball,
  isSplash = false,
): boolean {
  if (peg.removed) return false;
  const cannon = board.cannons[owner];
  const relics = board.relics[owner] ?? [];

  // Photo Finish check when another player lit this exact peg within 2 ticks!
  if (peg.lit) {
    if (
      board.isMultiplayer &&
      peg.hitBy !== null &&
      peg.hitBy !== owner &&
      peg.hitBy !== 'multi' &&
      Math.abs(board.shotTick - peg.hitTick) <= 2
    ) {
      const otherOwner = peg.hitBy;
      peg.hitBy = 'multi';
      awardStyleShot(board, owner, 'Photo Finish!', 20000, peg.x, peg.y);
      const otherCannon = board.cannons[otherOwner];
      if (otherCannon) otherCannon.styleBonusThisShot += 20000;
    }
    return false;
  }

  // Armor check: 2 hits unless fireball / heavy tamper / biscotti breaker / splash bomb
  const pierce =
    isSplash ||
    Boolean(fromBall?.fireball) ||
    Boolean(fromBall?.heavy) ||
    hasRelic(relics, 'biscotti-breaker');
  if (peg.armor > 0 && !pierce) {
    peg.armor -= 1;
    peg.pulse = 0.25;
    if (cannon) {
      cannon.shotPegSum += 25;
      cannon.shotPegsHit += 1;
    }
    board.events.push({ type: 'armor-crack', pegId: peg.id, x: peg.x, y: peg.y });
    return false;
  }

  peg.lit = true;
  peg.hitBy = owner;
  peg.hitTick = board.shotTick;
  peg.pulse = 0.35;

  if (peg.kind === 'orange') {
    board.orangeLeft = Math.max(0, countOrangeLeft(board));
    // Crossfire bonus when two different players hit orange pegs within 0.35s (42 ticks)
    if (
      board.isMultiplayer &&
      !isSplash &&
      board.lastOrangeHit &&
      board.lastOrangeHit.owner !== owner &&
      board.shotTick - board.lastOrangeHit.tick <= 42
    ) {
      awardStyleShot(board, owner, 'Crossfire!', 30000, peg.x, peg.y);
      const other = board.cannons[board.lastOrangeHit.owner];
      if (other) other.styleBonusThisShot += 30000;
      board.lastOrangeHit = null;
    } else if (!isSplash) {
      board.lastOrangeHit = { owner, tick: board.shotTick };
    }
  }

  const feverInfo = getFeverMultiplier(board);
  let pts = basePegValue(peg.kind, relics, board.starSurgeActive) * feverInfo.mult;
  if (cannon) {
    const master = MASTERS[cannon.masterId];
    if (peg.kind === 'orange') pts *= master.orangePointsMult;
    if (cannon.tripleScoreTurns > 0) pts *= 3;
    pts = Math.round(pts * master.comboMult);
    cannon.shotPegSum += pts;
    cannon.shotPegsHit += 1;
    cannon.mood = peg.kind === 'orange' || peg.kind === 'purple' ? 'happy' : cannon.mood;
    if (peg.kind === 'orange' || peg.kind === 'purple') cannon.moodTimer = 1.2;
  }

  board.events.push({
    type: 'peg-hit',
    pegId: peg.id,
    kind: peg.kind,
    owner,
    x: peg.x,
    y: peg.y,
    comboIndex: cannon?.shotPegsHit ?? 1,
    points: pts,
  });

  if (fromBall) {
    fromBall.hitsThisShot += 1;
    fromBall.hitPegYet = true;
    if (peg.kind === 'orange') fromBall.orangeHitsThisShot += 1;

    // Style shot checks for Long Shot / Super Long Shot / Off the Wall / Kick the Bucket
    if (peg.kind !== 'blue') {
      if (fromBall.nonBlueCount > 0) {
        const dist = Math.hypot(peg.x - fromBall.lastNonBlueX, peg.y - fromBall.lastNonBlueY);
        if (dist >= BOARD_W * 0.64) {
          awardStyleShot(board, owner, 'Super Long Shot!', 50000, peg.x, peg.y);
        } else if (dist >= BOARD_W * 0.36) {
          awardStyleShot(board, owner, 'Long Shot!', 25000, peg.x, peg.y);
        }
      }
      fromBall.nonBlueCount += 1;
      fromBall.lastNonBlueX = peg.x;
      fromBall.lastNonBlueY = peg.y;
      fromBall.lastNonBlueKind = peg.kind;
    }

    if (fromBall.hitWallBeforePeg && peg.kind === 'orange') {
      fromBall.hitWallBeforePeg = false;
      awardStyleShot(board, owner, 'Off the Wall!', 25000, peg.x, peg.y);
    }

    if (fromBall.hitRimBeforePeg && peg.kind === 'orange' && board.orangeLeft === 0) {
      fromBall.hitRimBeforePeg = false;
      awardStyleShot(board, owner, 'Kick the Bucket!', 25000, peg.x, peg.y);
    }

    // Orange multi-hit bonuses
    if (peg.kind === 'orange' && fromBall.orangeHitsThisShot === 2) {
      awardStyleShot(board, owner, 'Twin suns', 10000, peg.x, peg.y);
    } else if (peg.kind === 'orange' && fromBall.orangeHitsThisShot === 3) {
      awardStyleShot(board, owner, 'Sun trio', 25000, peg.x, peg.y);
    } else if (peg.kind === 'orange' && fromBall.orangeHitsThisShot === 5) {
      awardStyleShot(board, owner, 'Solar storm!', 50000, peg.x, peg.y);
    }
  }

  // Zuzu (Poison Dart Frog) passive: orange hits splash venom onto 1 adjacent unlit gem
  if (fromBall?.venomSplash && peg.kind === 'orange' && !isSplash) {
    zapNearestPegs(board, peg, owner, 1, '#22D3EE');
  }

  // Gold Pollen (Cinnamon Dust): orange pegs crack adjacent armor
  if (peg.kind === 'orange' && hasRelic(relics, 'cinnamon-dust')) {
    for (const other of board.pegs) {
      if (!other.removed && other.armor > 0 && Math.hypot(other.x - peg.x, other.y - peg.y) < 76) {
        other.armor = 0;
        other.pulse = 0.25;
        board.events.push({ type: 'armor-crack', pegId: other.id, x: other.x, y: other.y });
      }
    }
  }

  // Lightning chains: Macaw fireball uberVolt, Volt passive every 4th bounce, or Spark Feather relic every 5th hit
  if (fromBall?.uberVolt && !isSplash) {
    zapNearestPegs(board, peg, owner, 2, '#FBBF24');
  } else if (fromBall?.stormArcs && !isSplash && fromBall.hitsThisShot % 4 === 0) {
    zapNearestPegs(board, peg, owner, 1, '#60A5FA');
  } else if (hasRelic(relics, 'theo-claws') && !isSplash && cannon && cannon.shotPegsHit % 5 === 0) {
    zapNearestPegs(board, peg, owner, 1, '#38BDF8');
  }

  // Star Peg bonus (Peggle Dual Shot): 3 stars trigger Starlight Surge!
  if (peg.kind === 'star') {
    board.starsLit += 1;
    if (board.starsLit >= 3 && !board.starSurgeActive) {
      board.starSurgeActive = true;
      board.catcher.halfW = getMugHalfWidth(board);
      board.events.push({ type: 'star-bonus', owner, x: peg.x, y: peg.y });
      awardStyleShot(board, owner, 'Starlight Surge!', 35000, peg.x, peg.y);
    }
  }

  // Purple Peg + Marina's Crema Bolt relic
  if (peg.kind === 'purple' && hasRelic(relics, 'crema-bolt') && !isSplash) {
    const startY = peg.y;
    const endY = board.catcher.y;
    board.lightningArcs.push({ x1: peg.x, y1: startY, x2: board.catcher.x, y2: endY, color: '#C084FC', ttl: 0.45 });
    board.events.push({ type: 'lightning', x1: peg.x, y1: startY, x2: board.catcher.x, y2: endY, color: '#C084FC' });
    for (const target of board.pegs) {
      if (target.removed || target.lit || target.y < startY) continue;
      const t = (target.y - startY) / Math.max(1, endY - startY);
      const lineX = peg.x + (board.catcher.x - peg.x) * t;
      if (Math.abs(target.x - lineX) < 34) {
        lightPeg(board, target, owner, undefined, true);
      }
    }
  }

  // Bomb Peg detonation (Peggle Blast)
  if (peg.modifier === 'bomb' && !peg.detonated) {
    peg.detonated = true;
    const radius = hasRelic(relics, 'chain-reaction') ? 88 * 1.45 : 88;
    board.events.push({ type: 'bomb', pegId: peg.id, owner, x: peg.x, y: peg.y, radius });
    if (cannon) {
      cannon.mood = 'dizzy';
      cannon.moodTimer = 1.1;
    }
    for (const target of board.pegs) {
      if (target.removed || target.id === peg.id) continue;
      if (Math.hypot(target.x - peg.x, target.y - peg.y) <= radius) {
        lightPeg(board, target, owner, undefined, true);
      }
    }
  }

  // Green Peg Master Power activation
  if (peg.kind === 'green' && !isSplash) {
    activateMasterPower(board, owner, peg, fromBall);
  }

  // Check Extreme Fever immediately after every single peg/explosion/lightning!
  if (!board.feverActive && countOrangeLeft(board) === 0) {
    triggerExtremeFever(board, owner);
  }

  return true;
}

function zapNearestPegs(board: BoardState, source: Peg, owner: PlayerIndex, count: number, color: string): void {
  const candidates = board.pegs
    .filter((p) => !p.removed && !p.lit && p.id !== source.id)
    .map((p) => ({ p, d: Math.hypot(p.x - source.x, p.y - source.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count);
  for (const { p, d } of candidates) {
    if (d > 170) continue;
    board.lightningArcs.push({ x1: source.x, y1: source.y, x2: p.x, y2: p.y, color, ttl: 0.36 });
    board.events.push({ type: 'lightning', x1: source.x, y1: source.y, x2: p.x, y2: p.y, color });
    lightPeg(board, p, owner, undefined, true);
  }
}

function lightRandomOranges(board: BoardState, owner: PlayerIndex, fractionOrCount: number, sourcePeg?: Peg): number {
  const oranges = board.pegs.filter((p) => !p.removed && !p.lit && p.kind === 'orange');
  if (oranges.length === 0) return 0;
  const count = fractionOrCount < 1 ? Math.max(1, Math.ceil(oranges.length * fractionOrCount)) : Math.round(fractionOrCount);
  let lit = 0;
  for (let i = 0; i < count && oranges.length > 0; i++) {
    const idx = Math.floor(nextRand(board) * oranges.length);
    const [chosen] = oranges.splice(idx, 1);
    if (sourcePeg) {
      board.lightningArcs.push({ x1: sourcePeg.x, y1: sourcePeg.y, x2: chosen.x, y2: chosen.y, color: '#F59E0B', ttl: 0.45 });
      board.events.push({ type: 'lightning', x1: sourcePeg.x, y1: sourcePeg.y, x2: chosen.x, y2: chosen.y, color: '#F59E0B' });
    }
    lightPeg(board, chosen, owner, undefined, true);
    lit++;
  }
  return lit;
}

function activateMasterPower(board: BoardState, owner: PlayerIndex, sourcePeg: Peg, fromBall?: Ball): void {
  const cannon = board.cannons[owner];
  if (!cannon) return;
  const relics = board.relics[owner] ?? [];
  const master = MASTERS[cannon.masterId];
  cannon.powerActivations += 1;
  cannon.mood = 'zoom';
  cannon.moodTimer = 1.6;
  cannon.lastPowerLabel = master.powerName;

  if (cannon.masterId === 'monkey') {
    if (fromBall && board.balls.length < 8) {
      const speed = Math.max(290, Math.hypot(fromBall.vx, fromBall.vy));
      const baseAngle = Math.atan2(fromBall.vy, fromBall.vx);
      for (const offset of [-0.46, 0.46]) {
        if (board.balls.length >= 10) break;
        const clone = spawnBall(
          board,
          owner,
          fromBall.x,
          fromBall.y,
          baseAngle + offset,
          { heavy: fromBall.heavy, fireball: fromBall.fireball, style: 'coconut' },
          speed,
        );
        clone.hitPegYet = true;
      }
    }
    board.events.push({ type: 'power', owner, label: 'Triple Coconut!', detail: 'Splits into 3 bouncing orbs' });
  } else if (cannon.masterId === 'toucan') {
    cannon.guideTurns = Math.max(cannon.guideTurns, 2);
    const lit = lightRandomOranges(board, owner, 0.2, sourcePeg);
    board.events.push({ type: 'power', owner, label: 'Canopy Sight!', detail: `Guide + ${lit} orange lit` });
  } else if (cannon.masterId === 'tortoise') {
    cannon.flipperTurns = Math.max(cannon.flipperTurns, 3);
    board.catcher.pyramidTurns = Math.max(board.catcher.pyramidTurns, 3);
    board.events.push({ type: 'power', owner, label: 'Temple Flippers!', detail: 'Bamboo flippers + guards (3 turns)' });
  } else if (cannon.masterId === 'frog') {
    const radius = 115;
    board.events.push({ type: 'bomb', pegId: sourcePeg.id, owner, x: sourcePeg.x, y: sourcePeg.y, radius });
    for (const target of board.pegs) {
      if (!target.removed && target.id !== sourcePeg.id && Math.hypot(target.x - sourcePeg.x, target.y - sourcePeg.y) <= radius) {
        lightPeg(board, target, owner, undefined, true);
      }
    }
    board.events.push({ type: 'power', owner, label: 'Spore Nova!', detail: '115px toxic gem blast' });
  } else if (cannon.masterId === 'jaguar') {
    if (fromBall) {
      fromBall.spookyLeft = Math.max(fromBall.spookyLeft, 2);
    }
    board.events.push({ type: 'power', owner, label: 'Phantom Pounce!', detail: 'Warps back from bottom twice' });
  } else if (cannon.masterId === 'eel') {
    const candidates = board.pegs
      .filter((p) => !p.removed && !p.lit && p.id !== sourcePeg.id)
      .sort((a, b) => {
        const ao = a.kind === 'orange' ? 0 : 1;
        const bo = b.kind === 'orange' ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return Math.hypot(a.x - sourcePeg.x, a.y - sourcePeg.y) - Math.hypot(b.x - sourcePeg.x, b.y - sourcePeg.y);
      })
      .slice(0, 5);
    let prev = sourcePeg;
    for (const target of candidates) {
      board.lightningArcs.push({ x1: prev.x, y1: prev.y, x2: target.x, y2: target.y, color: '#60A5FA', ttl: 0.45 });
      board.events.push({ type: 'lightning', x1: prev.x, y1: prev.y, x2: target.x, y2: target.y, color: '#60A5FA' });
      lightPeg(board, target, owner, undefined, true);
      prev = target;
    }
    board.events.push({ type: 'power', owner, label: 'Tempest Chain!', detail: `Zapped ${candidates.length} nearby gems` });
  } else if (cannon.masterId === 'macaw') {
    cannon.fireballTurns = Math.max(cannon.fireballTurns, 2);
    if (fromBall) {
      fromBall.fireball = true;
      fromBall.uberVolt = true;
    }
    board.events.push({ type: 'power', owner, label: 'Solar Flare!', detail: 'Scorching piercing fireball' });
  } else if (cannon.masterId === 'chameleon') {
    if (fromBall && board.balls.length < 10) {
      const speed = Math.max(290, Math.hypot(fromBall.vx, fromBall.vy));
      const baseAngle = Math.atan2(fromBall.vy, fromBall.vx);
      const mirage = spawnBall(
        board,
        owner,
        fromBall.x,
        fromBall.y,
        baseAngle + 0.5,
        { style: 'prism', canPhaseAnytime: true, heavy: fromBall.heavy, fireball: fromBall.fireball },
        speed,
      );
      mirage.hitPegYet = true;
    }
    const blues = board.pegs.filter((p) => !p.removed && !p.lit && p.kind === 'blue');
    for (let i = 0; i < Math.min(2, blues.length); i++) {
      const idx = Math.floor(nextRand(board) * blues.length);
      const pick = blues.splice(idx, 1)[0];
      if (pick) pick.kind = 'purple';
    }
    board.events.push({ type: 'power', owner, label: 'Chameleon Mirage!', detail: 'Twin orb + 2 purple gems' });
  }

  // Splork Space Press relic adds a radial blast on every green peg
  if (hasRelic(relics, 'space-press')) {
    const radius = 92;
    board.events.push({ type: 'bomb', pegId: sourcePeg.id, owner, x: sourcePeg.x, y: sourcePeg.y, radius });
    for (const target of board.pegs) {
      if (!target.removed && target.id !== sourcePeg.id && Math.hypot(target.x - sourcePeg.x, target.y - sourcePeg.y) <= radius) {
        lightPeg(board, target, owner, undefined, true);
      }
    }
  }

  // Warren Lucky Grinder relic spins an extra bonus on every green peg
  if (hasRelic(relics, 'lucky-grinder')) {
    const roll = Math.floor(nextRand(board) * 4);
    if (roll === 0) {
      cannon.tripleScoreTurns += 2;
      board.events.push({ type: 'power', owner, label: 'Lucky Spin', detail: '3x Score (2 turns)' });
    } else if (roll === 1) {
      cannon.ballsLeft += 1;
      board.events.push({ type: 'power', owner, label: 'Lucky Spin', detail: '+1 Free Ball' });
    } else if (roll === 2) {
      cannon.magicHatTurns += 2;
      board.events.push({ type: 'power', owner, label: 'Lucky Spin', detail: 'Magic Hat (2 turns)' });
    } else {
      lightRandomOranges(board, owner, 2, sourcePeg);
      board.events.push({ type: 'power', owner, label: 'Lucky Spin', detail: '2 oranges lit!' });
    }
  }
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { x: number; y: number; t: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq < 1e-6) return { x: ax, y: ay, t: 0 };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / abLenSq, 0, 1);
  return { x: ax + abx * t, y: ay + aby * t, t };
}

function resolveCircleBounce(
  ball: Ball,
  cx: number,
  cy: number,
  cr: number,
  restitution: number,
  caramel = false,
): boolean {
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const distSq = dx * dx + dy * dy;
  const minDist = ball.r + cr;
  if (distSq >= minDist * minDist || distSq < 1e-8) return false;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;
  ball.x += nx * overlap;
  ball.y += ny * overlap;

  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
    // Slight minimum bounce away to prevent flat rolling stalls
    const speed = Math.hypot(ball.vx, ball.vy);
    if (caramel) {
      ball.vx *= 0.52;
      ball.vy *= 0.52;
    } else if (speed > 760) {
      const s = 760 / speed;
      ball.vx *= s;
      ball.vy *= s;
    }
  }
  return true;
}

function stepFlippers(board: BoardState, dt: number, inputs: StepInput): void {
  const active = board.cannons.some((c) => c.flipperTurns > 0);
  if (!active) return;
  const anyPressed = inputs.flip.some(Boolean);

  board.flippers[0].pressed = anyPressed;
  board.flippers[1].pressed = anyPressed;

  for (const f of board.flippers) {
    const target = f.pressed ? f.activeAngle : f.restAngle;
    const prev = f.angle;
    const speed = f.pressed ? 16 : 8.5;
    const diff = target - f.angle;
    f.angle += clamp(diff, -speed * dt, speed * dt);
    f.angularVel = (f.angle - prev) / Math.max(dt, 1e-4);
  }
}

function collideFlippers(board: BoardState, ball: Ball): void {
  const active = board.cannons.some((c) => c.flipperTurns > 0);
  if (!active) return;
  for (const f of board.flippers) {
    const tipX = f.pivotX + Math.cos(f.angle) * f.length;
    const tipY = f.pivotY + Math.sin(f.angle) * f.length;
    const cp = closestPointOnSegment(ball.x, ball.y, f.pivotX, f.pivotY, tipX, tipY);
    const fr = 8;
    const dx = ball.x - cp.x;
    const dy = ball.y - cp.y;
    const dist = Math.hypot(dx, dy);
    if (dist < ball.r + fr && dist > 1e-5) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x += nx * (ball.r + fr - dist);
      ball.y += ny * (ball.r + fr - dist);
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        ball.vx -= 1.85 * vn * nx;
        ball.vy -= 1.85 * vn * ny;
      }
      if (f.pressed && Math.abs(f.angularVel) > 1.5) {
        const kick = 310 + cp.t * 210;
        ball.vy = Math.min(ball.vy, -kick);
        ball.vx += (f.side === 'left' ? 1 : -1) * 90 * (0.4 + cp.t);
      }
    }
  }
}

function handleBallCollisions(board: BoardState): void {
  const n = board.balls.length;
  const maxBalls = Math.max(8, board.playerCount * 3);
  for (let i = 0; i < n; i++) {
    const a = board.balls[i];
    if (!a.active) continue;
    for (let j = i + 1; j < n; j++) {
      const b = board.balls[j];
      if (!b.active) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.r + b.r;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq < 1e-6) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.5;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const impulse = -(1 + 0.94) * vn * 0.5;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;

        // Cross-player MID-AIR CLINK bonus with party chain escalation!
        if (a.owner !== b.owner && a.clinkCooldown <= 0 && b.clinkCooldown <= 0) {
          a.clinkCooldown = 0.4;
          b.clinkCooldown = 0.4;
          board.clinksThisBoard += 1;
          board.clinkChainThisShot += 1;
          const chain = board.clinkChainThisShot;
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const label = chain === 1 ? 'Mid-Air Clink!' : chain === 2 ? 'Triple Clink!' : 'Quad Chaos!';
          const pts = chain === 1 ? 15000 : chain === 2 ? 30000 : 50000;
          let bonusSpawned = false;

          if (board.isCoop) {
            awardStyleShot(board, 'all', label, pts, mx, my);
          } else {
            awardStyleShot(board, a.owner, label, pts, mx, my);
            const other = board.cannons[b.owner];
            if (other) {
              other.styleBonusThisShot += Math.round(pts * MASTERS[other.masterId].styleMult * (hasRelic(board.relics[b.owner] ?? [], 'starlight-syrup') ? 2 : 1));
            }
          }

          const hasSynergy =
            hasRelic(board.relics[a.owner] ?? [], 'twin-synergy') ||
            hasRelic(board.relics[b.owner] ?? [], 'twin-synergy') ||
            (board.isCoop && board.relics.some((r) => hasRelic(r, 'twin-synergy')));
          if (hasSynergy && board.balls.length < maxBalls) {
            const ang = Math.atan2(a.vy + b.vy, a.vx + b.vx) || Math.PI / 2;
            const bonusBall = spawnBall(board, a.owner, mx, my, ang + 0.3, { isBonusGold: true }, 440);
            bonusBall.clinkCooldown = 0.6;
            bonusBall.hitPegYet = true;
            bonusSpawned = true;
          }
          board.events.push({
            type: 'ball-clink',
            x: mx,
            y: my,
            bonusSpawned,
            chain,
            owners: [a.owner, b.owner],
          });
        }
      }
    }
  }
}

function handleFeverCup(board: BoardState, ball: Ball): void {
  const cupW = BOARD_W / 5;
  const idx = clamp(Math.floor(ball.x / cupW), 0, 4);
  const pts = (board.feverUltra ? ULTRA_FEVER_CUPS : FEVER_CUPS)[idx];
  board.feverCupHits[idx] += 1;
  const cannon = board.cannons[ball.owner];
  if (cannon) {
    cannon.score += pts;
  }
  ball.feverCupIndex = idx;
  ball.active = false;
  board.events.push({
    type: 'fever-cup',
    owner: ball.owner,
    cupIndex: idx,
    points: pts,
    x: (idx + 0.5) * cupW,
    y: BOARD_H - 34,
  });
}

function finishShot(board: BoardState): void {
  // Remove all lit pegs
  let removedThisShot = 0;
  for (const peg of board.pegs) {
    if (!peg.removed && peg.lit) {
      peg.removed = true;
      peg.lit = false;
      board.pegsRemoved += 1;
      removedThisShot += 1;
    }
  }
  board.orangeLeft = board.pegs.filter((p) => !p.removed && p.kind === 'orange').length;

  const summaryParts: string[] = [];

  for (const cannon of board.cannons) {
    // Score formula: (pegSum) * pegsHit + styleBonuses
    const multiplier = Math.max(1, cannon.shotPegsHit);
    const total = Math.round(cannon.shotPegSum * multiplier + cannon.styleBonusThisShot);
    cannon.shotScore = total;
    cannon.score += total;

    if (cannon.shotPegsHit > 0) {
      // Check Peggle Free Ball score thresholds (25k / 75k / 125k)
      for (const th of FREE_BALL_THRESHOLDS) {
        if ((!board.isMultiplayer || board.isCoop) && total >= th && cannon.freeBallsAwardedThisShot < 3) {
          cannon.freeBallsAwardedThisShot += 1;
          cannon.ballsLeft += 1;
        }
      }
      summaryParts.push(`P${cannon.owner + 1} +${total.toLocaleString('en-US')}`);
    } else if (removedThisShot === 0 && !board.isMultiplayer && board.volleyCount > 0 && !board.balls.some(b => b.caughtInMug)) {
      // Zero-peg Coin Flip comeback mechanic
      const autoWin = hasRelic(board.relics[cannon.owner] ?? [], 'second-wind');
      const won = autoWin || nextRand(board) < 0.5;
      if (won) {
        cannon.ballsLeft += 1;
        if (autoWin) cannon.score += 5000;
      }
      cannon.mood = won ? 'happy' : 'sleep';
      cannon.moodTimer = 1.6;
      board.events.push({ type: 'coin-flip', owner: cannon.owner, won });
    }

    // Decrement turn-based buffs
    if (cannon.guideTurns > 0 && !hasRelic(board.relics[cannon.owner] ?? [], 'flying-goggles')) {
      cannon.guideTurns -= 1;
    }
    if (cannon.flipperTurns > 0) cannon.flipperTurns -= 1;
    if (cannon.fireballTurns > 0) cannon.fireballTurns -= 1;
    if (cannon.ghostTurns > 0) cannon.ghostTurns -= 1;
    if (cannon.tripleScoreTurns > 0) cannon.tripleScoreTurns -= 1;
    if (cannon.magicHatTurns > 0) cannon.magicHatTurns -= 1;
    cannon.locked = false;
    cannon.hurryTimer = 0;
  }

  // Cool Clear bonus if all pegs removed during normal shot!
  if (board.pegs.every((p) => p.removed) && !board.feverActive) {
    awardStyleShot(board, board.isCoop ? 'all' : 0, 'Cool Clear!', 50000, BOARD_W / 2, BOARD_H / 2);
  }

  if (board.catcher.pyramidTurns > 0) board.catcher.pyramidTurns -= 1;
  board.starSurgeActive = false;
  board.catcher.halfW = getMugHalfWidth(board);

  // Teleport purple peg(s) to fresh unhit blue peg(s) every turn
  const purples = board.pegs.filter((p) => !p.removed && p.kind === 'purple');
  const purpleCountTarget = board.relics.some((r) => hasRelic(r, 'purple-rain')) ? 2 : 1;
  for (const old of purples) old.kind = 'blue';
  const blueCandidates = board.pegs.filter((p) => !p.removed && p.kind === 'blue' && p.modifier === 'none');
  for (let i = 0; i < purpleCountTarget && blueCandidates.length > 0; i++) {
    const idx = Math.floor(nextRand(board) * blueCandidates.length);
    const [picked] = blueCandidates.splice(idx, 1);
    picked.kind = 'purple';
  }

  // In Duel mode, keep active green peg(s) on the board using reserve slots
  if (board.reserveGreens > 0 && !board.pegs.some((p) => !p.removed && p.kind === 'green')) {
    const fresh = board.pegs.filter((p) => !p.removed && p.kind === 'blue' && p.shape === 'circle');
    if (fresh.length > 0) {
      const idx = Math.floor(nextRand(board) * fresh.length);
      fresh[idx].kind = 'green';
      board.reserveGreens -= 1;
    }
  }

  board.balls = [];
  board.slowMo = 1;
  board.zoomTarget = null;
  board.events.push({ type: 'shot-end', summary: summaryParts.join(' · ') });

  // Evaluate Stage Clear / Stage Fail
  if (board.orangeLeft === 0 || board.feverActive) {
    finishStageClear(board);
    return;
  }

  const anyBallsLeft = board.cannons.some((c) => c.ballsLeft > 0);
  if (!anyBallsLeft) {
    board.phase = 'stage-fail';
    const sum = board.cannons.reduce((s, c) => s + c.score, 0);
    board.clearStats = {
      ace: false,
      fullClear: false,
      winner: board.isMultiplayer ? determineWinner(board) : null,
      totalScore: sum,
      ballsBonus: 0,
    };
    return;
  }

  board.phase = 'aiming';
}

function determineWinner(board: BoardState): PlayerIndex | 'draw' | 'coop' {
  if (board.isCoop) return 'coop';
  if (!board.isMultiplayer) return 0;
  let bestScore = -1;
  let winner: PlayerIndex = 0;
  let tied = false;
  for (const c of board.cannons) {
    if (c.score > bestScore) {
      bestScore = c.score;
      winner = c.owner;
      tied = false;
    } else if (c.score === bestScore) {
      tied = true;
    }
  }
  return tied ? 'draw' : winner;
}

function finishStageClear(board: BoardState): void {
  let ballsBonus = 0;
  for (const c of board.cannons) {
    const b = Math.max(0, c.ballsLeft) * 10000;
    c.score += b;
    ballsBonus += b;
  }
  const fullClear = board.pegs.every((p) => p.removed);
  const totalScore = board.cannons.reduce((s, c) => s + c.score, 0);
  const ace = totalScore >= board.spec.aceScore;
  board.phase = 'stage-clear';
  board.clearStats = {
    ace,
    fullClear,
    winner: board.feverWinner ?? determineWinner(board),
    totalScore,
    ballsBonus,
  };
}

/**
 * Advances the board simulation by one fixed step `dt` (typically `1/120`s).
 */
export function stepBoard(board: BoardState, rawDt: number, inputs: StepInput = { flip: [false, false, false, false], phase: [false, false, false, false] }): void {
  const dt = rawDt * board.slowMo;
  board.simTime += dt;
  board.simTick += 1;

  for (let i = board.lightningArcs.length - 1; i >= 0; i--) {
    board.lightningArcs[i].ttl -= rawDt;
    if (board.lightningArcs[i].ttl <= 0) board.lightningArcs.splice(i, 1);
  }
  for (let i = board.steamPuffs.length - 1; i >= 0; i--) {
    board.steamPuffs[i].ttl -= rawDt;
    if (board.steamPuffs[i].ttl <= 0) board.steamPuffs.splice(i, 1);
  }
  for (const b of board.bumpers) {
    if (b.pulse > 0) b.pulse = Math.max(0, b.pulse - rawDt);
  }
  for (const p of board.portals) {
    if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - rawDt);
  }
  if (board.catcher.flash > 0) board.catcher.flash = Math.max(0, board.catcher.flash - rawDt);

  for (const c of board.cannons) {
    if (c.recoil > 0) c.recoil = Math.max(0, c.recoil - rawDt * 6);
    if (c.reloadTimer > 0) c.reloadTimer = Math.max(0, c.reloadTimer - rawDt);
    if (c.moodTimer > 0) {
      c.moodTimer = Math.max(0, c.moodTimer - rawDt);
      if (c.moodTimer <= 0) c.mood = 'idle';
    }
  }

  // Smooth camera zoom interpolation for dramatic last-orange peg slow-mo
  const targetZoom = board.slowMo < 0.5 && board.zoomTarget ? 1.18 : 1;
  const targetX = board.slowMo < 0.5 && board.zoomTarget ? clamp(board.zoomTarget.x, BOARD_W * 0.2, BOARD_W * 0.8) : BOARD_W / 2;
  const targetY = board.slowMo < 0.5 && board.zoomTarget ? clamp(board.zoomTarget.y, BOARD_H * 0.2, BOARD_H * 0.8) : BOARD_H / 2;
  const camLerp = Math.min(1, rawDt * 6.5);
  board.camZoom += (targetZoom - board.camZoom) * camLerp;
  board.camX += (targetX - board.camX) * camLerp;
  board.camY += (targetY - board.camY) * camLerp;

  updatePegPositions(board, dt);

  // Move porcelain mug catcher continuously along bottom track
  const minMugX = board.catcher.halfW + 18;
  const maxMugX = BOARD_W - board.catcher.halfW - 18;
  board.catcher.x += board.catcher.dir * board.catcher.speed * dt;
  if (board.catcher.x <= minMugX) {
    board.catcher.x = minMugX;
    board.catcher.dir = 1;
  } else if (board.catcher.x >= maxMugX) {
    board.catcher.x = maxMugX;
    board.catcher.dir = -1;
  }

  // Sync mode hurry-up countdown when ANY player locks in (works for 2, 3, or 4 players!)
  if (board.phase === 'aiming' && board.isMultiplayer && board.shotRhythm === 'sync' && !board.mode.startsWith('online')) {
    const lockedCount = board.cannons.filter((c) => c.locked).length;
    if (lockedCount >= 1) {
      for (const c of board.cannons) {
        if (!c.locked && c.ballsLeft > 0) {
          if (c.hurryTimer > 0) {
            c.hurryTimer = Math.max(0, c.hurryTimer - rawDt);
            if (c.hurryTimer <= 0) {
              c.locked = true;
              c.lockedAngle = c.angle;
            }
          } else {
            c.hurryTimer = HURRY_DURATION;
          }
        }
      }
    }
    if (board.cannons.every((c) => c.locked || c.ballsLeft <= 0)) {
      fireVolley(board, board.cannons.map((c) => c.lockedAngle));
    }
  }

  if (board.phase === 'fever') {
    board.feverTimer += rawDt;
    // Let remaining balls drop cleanly into the 5 Fever Cups
    stepBallsPhysics(board, dt, inputs, true);
    const activeCount = board.balls.filter((b) => b.active).length;
    if (activeCount === 0 && board.feverTimer > 1.9) {
      finishShot(board);
    }
    return;
  }

  if (board.phase !== 'flying') return;

  board.shotTick += 1;
  stepFlippers(board, dt, inputs);
  stepBallsPhysics(board, dt, inputs, false);
  handleBallCollisions(board);

  // Check Last-Orange dramatic slow-motion!
  const orangesRemaining = countOrangeLeft(board);
  let nearLastOrange = false;
  if (orangesRemaining === 1) {
    const lastOrange = board.pegs.find((p) => !p.removed && !p.lit && p.kind === 'orange');
    if (lastOrange) {
      for (const ball of board.balls) {
        if (!ball.active) continue;
        const dx = lastOrange.x - ball.x;
        const dy = lastOrange.y - ball.y;
        const dist = Math.hypot(dx, dy);
        const dot = dx * ball.vx + dy * ball.vy;
        if (dist < 105 && dot > 0) {
          nearLastOrange = true;
          board.zoomTarget = { x: lastOrange.x, y: lastOrange.y };
          break;
        }
      }
      if (nearLastOrange && board.slowMo > 0.3) {
        board.slowMo = 0.24;
        board.lastOrangeTick = board.simTick;
        board.events.push({ type: 'slowmo', x: lastOrange.x, y: lastOrange.y, active: true });
      }
    }
  }
  if (!nearLastOrange && board.slowMo < 1) {
    board.slowMo = 1;
    board.zoomTarget = null;
    board.events.push({ type: 'slowmo', x: BOARD_W / 2, y: BOARD_H / 2, active: false });
  }

  const activeBalls = board.balls.filter((b) => b.active).length;
  if (activeBalls === 0 && !board.feverActive) {
    finishShot(board);
  }
}

// The bridge currents taper smoothly at each bank. The guide and live
// ball integrate the same field at the same rate, including on a bank shot.
export const STREAMS = [{ y: 215, dir: 1 }, { y: 375, dir: -1 }] as const;
function riverForce(b: BoardState, x: number, y: number) {
  if (b.spec.archetype !== 'porch-fence' || x < 60 || x > 740) return 0;
  for (const band of STREAMS) {
    const d = (y - band.y) / 30;
    if (Math.abs(d) < 1) return 720 * band.dir * (1 - d*d) * Math.min(1, (x-60)/90, (740-x)/90);
  }
  return 0;
}

function stepBallsPhysics(board: BoardState, dt: number, inputs: StepInput, feverMode: boolean): void {
  const mirrorMug = board.relics.some((r) => hasRelic(r, 'mirror-mug'));

  for (const ball of board.balls) {
    if (!ball.active) continue;
    const relics = board.relics[ball.owner] ?? [];
    const ownerMaster = MASTERS[board.cannons[ball.owner]?.masterId ?? 'monkey'];
    const baseGravity = hasRelic(relics, 'gravity-roast') ? GRAVITY * 0.85 : GRAVITY;
    const gravity = baseGravity * ownerMaster.gravityMult;
    const baseRestitution = hasRelic(relics, 'oat-cushion') ? 0.86 : 0.77;
    const restitution = Math.min(0.95, baseRestitution * ownerMaster.restitutionMult);
    const ghostHolding =
      (hasRelic(relics, 'decaf-ghost') || ball.canPhaseAnytime) && Boolean(inputs.phase[ball.owner]);
    ball.ghostly = ghostHolding;

    ball.age += dt;
    if (ball.portalCooldown > 0) ball.portalCooldown = Math.max(0, ball.portalCooldown - dt);
    if (ball.clinkCooldown > 0) ball.clinkCooldown = Math.max(0, ball.clinkCooldown - dt);

    // Record trail every 3 ticks
    if (board.simTick % 3 === 0) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 14) ball.trail.shift();
    }

    // Integrate motion
    if (!feverMode) ball.vx += riverForce(board,ball.x,ball.y) * dt;
    ball.vy += gravity * dt;
    const drag = Math.pow(0.993, dt * 60);
    ball.vx *= drag;
    ball.vy *= drag;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Wall bounces
    if (ball.x < ball.r + 8) {
      ball.x = ball.r + 8;
      ball.vx = Math.abs(ball.vx) * 0.86;
      if (!ball.hitPegYet) ball.hitWallBeforePeg = true;
    } else if (ball.x > BOARD_W - ball.r - 8) {
      ball.x = BOARD_W - ball.r - 8;
      ball.vx = -Math.abs(ball.vx) * 0.86;
      if (!ball.hitPegYet) ball.hitWallBeforePeg = true;
    }
    if (ball.y < ball.r + 8) {
      ball.y = ball.r + 8;
      ball.vy = Math.abs(ball.vy) * 0.82;
    }

    // Mirror Mug bottom angled corner kickers
    if (mirrorMug && !feverMode && ball.y > BOARD_H - 96) {
      if (ball.x < 106) {
        const slopeY = BOARD_H - 22 - (106 - ball.x) * 0.7;
        if (ball.y + ball.r > slopeY) {
          ball.y = slopeY - ball.r;
          ball.vx = Math.abs(ball.vx) * 0.9 + 110;
          ball.vy = -Math.abs(ball.vy) * 0.85;
        }
      } else if (ball.x > BOARD_W - 106) {
        const slopeY = BOARD_H - 22 - (ball.x - (BOARD_W - 106)) * 0.7;
        if (ball.y + ball.r > slopeY) {
          ball.y = slopeY - ball.r;
          ball.vx = -Math.abs(ball.vx) * 0.9 - 110;
          ball.vy = -Math.abs(ball.vy) * 0.85;
        }
      }
    }

    // Pinball bumpers
    for (const bumper of board.bumpers) {
      if (resolveCircleBounce(ball, bumper.x, bumper.y, bumper.r, bumper.kick)) {
        bumper.pulse = 0.25;
        board.events.push({ type: 'bumper', x: bumper.x, y: bumper.y, r: bumper.r });
        const spd = Math.hypot(ball.vx, ball.vy);
        if (spd < 380) {
          const s = 380 / Math.max(1, spd);
          ball.vx *= s;
          ball.vy *= s;
        }
      }
    }

    // Linked Portals (Peggle Extreme)
    if (ball.portalCooldown <= 0 && board.portals.length >= 2) {
      for (const p of board.portals) {
        if (Math.hypot(ball.x - p.x, ball.y - p.y) < p.r + ball.r * 0.4) {
          const exit = board.portals.find((other) => other.pairId === p.pairId && other.id !== p.id);
          if (exit) {
            ball.x = exit.x + ball.vx * 0.025;
            ball.y = exit.y + ball.vy * 0.025;
            ball.portalCooldown = 0.28;
            p.pulse = 0.45;
            exit.pulse = 0.45;
            board.events.push({ type: 'portal', x1: p.x, y1: p.y, x2: exit.x, y2: exit.y, color: p.color });
            break;
          }
        }
      }
    }

    // Peg collisions (circles and rotated capsule bricks)
    if (!feverMode) {
      for (const peg of board.pegs) {
        if (peg.removed) continue;
        // A struck target rings briefly, then releases the lane. Keep it lit
        // for scoring until finishShot, even when it is no longer solid.
        if (peg.lit && peg.pulse <= 0) continue;
        // Spirit Veil / Moku prism pearl lets ball ghost straight through blue pegs while held
        const phaseThrough = ball.ghostly && peg.kind === 'blue';
        if (phaseThrough) continue;
        let collided = false;

        if (peg.shape === 'circle') {
          if (ball.fireball) {
            if (Math.hypot(ball.x - peg.x, ball.y - peg.y) < ball.r + peg.r) {
              collided = true;
            }
          } else {
            collided = resolveCircleBounce(ball, peg.x, peg.y, peg.r, restitution, peg.modifier === 'caramel');
          }
        } else {
          // Rotated capsule brick
          const cos = Math.cos(peg.angle);
          const sin = Math.sin(peg.angle);
          const ax = peg.x - cos * peg.halfLen;
          const ay = peg.y - sin * peg.halfLen;
          const bx = peg.x + cos * peg.halfLen;
          const by = peg.y + sin * peg.halfLen;
          const cp = closestPointOnSegment(ball.x, ball.y, ax, ay, bx, by);
          if (ball.fireball) {
            if (Math.hypot(ball.x - cp.x, ball.y - cp.y) < ball.r + peg.r) {
              collided = true;
            }
          } else {
            collided = resolveCircleBounce(ball, cp.x, cp.y, peg.r, restitution, peg.modifier === 'caramel');
          }
        }

        if (collided) {
          // Berg Deep Freeze slide impulse
          if (hasRelic(relics, 'iced-pour') && peg.shape === 'circle' && peg.motion.kind === 'none') {
            peg.slideVx += (peg.x - ball.x) * 3.8;
            peg.slideVy += (peg.y - ball.y) * 2.4;
          }
          // Biscotti Breaker minor speed boost on armor crack
          if (peg.armor > 0 && hasRelic(relics, 'biscotti-breaker')) {
            ball.vx *= 1.08;
            ball.vy *= 1.08;
          }
          lightPeg(board, peg, ball.owner, ball);
        }
      }

      // Flippers
      collideFlippers(board, ball);

      // Mug catcher bevel rims and catch interior
      const c = board.catcher;
      const rimY = c.y - 6;
      const hitLeftRim = resolveCircleBounce(ball, c.x - c.halfW, rimY, CATCHER_RIM_R, 0.85);
      const hitRightRim = resolveCircleBounce(ball, c.x + c.halfW, rimY, CATCHER_RIM_R, 0.85);
      if (hitLeftRim || hitRightRim) {
        if (!ball.hitPegYet) ball.hitRimBeforePeg = true;
        c.flash = 0.25;
      }

      // Check Scout pyramid wings bounce guard
      if (c.pyramidTurns > 0 && ball.y > c.y - 12 && Math.abs(ball.x - c.x) > c.halfW && Math.abs(ball.x - c.x) < c.halfW + 44) {
        ball.vy = -Math.abs(ball.vy) * 0.92;
        ball.vx += ball.x < c.x ? 95 : -95;
        ball.y = c.y - 14;
      }

      // Check Free Ball catch inside the mug
      if (
        ball.vy > 0 &&
        ball.y >= c.y - 6 &&
        ball.y <= c.y + 26 &&
        Math.abs(ball.x - c.x) <= c.halfW - 4
      ) {
        ball.caughtInMug = true;
        ball.active = false;
        c.flash = 0.55;
        const cannon = board.cannons[ball.owner];
        if (cannon) {
          const duel = board.isMultiplayer && !board.isCoop;
          if (duel) awardStyleShot(board, ball.owner, 'Perfect catch', 10000, ball.x, c.y);
          else cannon.ballsLeft += 1;
          cannon.streakCatch += 1;
          const catchBonus = MASTERS[cannon.masterId].catchBonus;
          if (catchBonus > 0) cannon.score += catchBonus;
          if (ball.hitsThisShot === 1) {
            awardStyleShot(board, ball.owner, 'One bounce', 5000, ball.x, c.y);
          } else if (ball.hitRimBeforePeg) {
            awardStyleShot(board, ball.owner, 'Lucky Bounce!', 25000, ball.x, c.y);
          }
          if (cannon.streakCatch === 5) {
            awardStyleShot(board, ball.owner, 'Five in a row', 25000, ball.x, c.y);
          }
          if (hasRelic(relics, 'treat-tax')) {
            lightRandomOranges(board, ball.owner, 1);
          }
          board.events.push({ type: 'mug-catch', owner: ball.owner, x: c.x, y: c.y, bonus: catchBonus });
        }
        continue;
      }
    } else {
      // Fever Mode: land in one of the 5 bottom bonus cups
      if (ball.y >= BOARD_H - 36) {
        handleFeverCup(board, ball);
        continue;
      }
    }

    // Bottom drain (or Spooky Ball warp back to top)
    if (ball.y > BOARD_H + 22) {
      if (!feverMode && ball.spookyLeft > 0) {
        ball.spookyLeft -= 1;
        ball.y = 26;
        ball.vy = Math.max(220, Math.abs(ball.vy) * 0.65);
        ball.x = clamp(ball.x, 44, BOARD_W - 44);
        board.events.push({ type: 'portal', x1: ball.x, y1: BOARD_H - 12, x2: ball.x, y2: 26, color: '#A855F7' });
      } else {
        ball.active = false;
        const cannon = board.cannons[ball.owner];
        if (cannon && !feverMode) cannon.streakCatch = 0;
      }
      continue;
    }

    // Stuck-ball pop rescue & hard 22s safety cap
    if (!feverMode) {
      if (Math.hypot(ball.x - ball.stuckX, ball.y - ball.stuckY) > 16) {
        ball.stuckX = ball.x;
        ball.stuckY = ball.y;
        ball.stuckTime = 0;
      } else {
        ball.stuckTime += dt;
      }
      if (ball.stuckTime > 1.35 && ball.hitPegYet) {
        for (const peg of board.pegs) {
          if (!peg.removed && peg.lit && Math.hypot(peg.x - ball.x, peg.y - ball.y) < 34) {
            peg.removed = true;
            board.pegsRemoved += 1;
          }
        }
        ball.stuckTime = 0;
        ball.vy -= 120;
      }
      if (ball.age > 22) {
        ball.active = false;
      }
    }
  }
}

export interface TrajectoryResult {
  points: { x: number; y: number }[];
  bouncePoints: { x: number; y: number }[];
  firstHitKind: PegKind | null;
  firstHitPos: { x: number; y: number } | null;
}

/**
 * Lightweight pure trajectory preview matching wall + peg collision math.
 * Returns dots up to first hit, and `bouncePoints` when Super Guide is active.
 */
export function simulateTrajectory(
  board: BoardState,
  owner: PlayerIndex,
  rawAngle: number,
  steps = 110,
  allowBounce = false,
  evaluatingCompass = false,
): TrajectoryResult {
  const cannon = board.cannons[owner] ?? board.cannons[0];
  const relics = board.relics[owner] ?? [];
  const master = MASTERS[cannon.masterId];
  const aim = clamp(rawAngle, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
  const angle = evaluatingCompass ? aim : applyZenCompass(board, owner, aim);
  const heavy = hasRelic(relics, 'heavy-tamper') && (cannon.shotsFired + 1) % 3 === 0;
  const radius = BALL_R * master.ballRadiusMult + (heavy && cannon.masterId !== 'tortoise' ? 2.8 : 0);
  const baseGravity = hasRelic(relics, 'gravity-roast') ? GRAVITY * 0.85 : GRAVITY;
  const gravity = baseGravity * master.gravityMult;
  const baseRestitution = hasRelic(relics, 'oat-cushion') ? 0.86 : 0.77;
  const restitution = Math.min(0.95, baseRestitution * master.restitutionMult);
  const speed = LAUNCH_SPEED * master.launchSpeedMult;

  let x = cannon.x + Math.cos(angle) * 28;
  let y = cannon.y + Math.sin(angle) * 28;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;

  const dt = DT;
  const drag = Math.pow(0.993, dt * 60);
  const points: { x: number; y: number }[] = [];
  const bouncePoints: { x: number; y: number }[] = [];
  let portalDelay = 0;
  let bounced = false;
  let firstHitKind: PegKind | null = null;
  let firstHitPos: { x: number; y: number } | null = null;

  for (let i = 0; i < steps * 2; i++) {
    vx += riverForce(board,x,y) * dt;
    vy += gravity * dt;
    vx *= drag;
    vy *= drag;
    x += vx * dt;
    y += vy * dt;

    if (x < radius + 8) {
      x = radius + 8;
      vx = Math.abs(vx) * 0.86;
    } else if (x > BOARD_W - radius - 8) {
      x = BOARD_W - radius - 8;
      vx = -Math.abs(vx) * 0.86;
    }
    if (y < radius + 8) { y = radius + 8; vy = Math.abs(vy)*0.82; }
    if (y > BOARD_H - 30) break;
    for (const bumper of board.bumpers) {
      const dx = x - bumper.x, dy = y - bumper.y;
      const d = Math.hypot(dx,dy);
      if (d >= radius + bumper.r || d < 0.0001) continue;
      const nx = dx / d, ny = dy / d;
      x = bumper.x + nx * (radius + bumper.r);
      y = bumper.y + ny * (radius + bumper.r);
      const dot = vx*nx + vy*ny;
      if (dot < 0) {
        vx -= (1+bumper.kick)*dot*nx;
        vy -= (1+bumper.kick)*dot*ny;
      }
      const v = Math.max(1,Math.hypot(vx,vy));
      const scale = clamp(v,380,760)/v;
      vx *= scale; vy *= scale;
    }
    portalDelay -= dt;
    if (portalDelay <= 0) for (const gate of board.portals) {
      if (Math.hypot(x-gate.x,y-gate.y) >= gate.r+radius*0.4) continue;
      const exit = board.portals.find(p => p.id !== gate.id && p.pairId === gate.pairId);
      if (!exit) continue;
      x = exit.x + vx*0.025;
      y = exit.y + vy*0.025;
      portalDelay = 0.28;
      break;
    }

    if (i % 4 === 0) {
      if (!bounced) points.push({ x, y });
      else bouncePoints.push({ x, y });
    }

    // Check peg hits
    for (const peg of board.pegs) {
      if (peg.removed || (peg.lit && peg.pulse <= 0)) continue;
      let hit = false;
      let nx = 0;
      let ny = -1;
      if (peg.shape === 'circle') {
        const dx = x - peg.x;
        const dy = y - peg.y;
        const d = Math.hypot(dx, dy);
        if (d < radius + peg.r && d > 1e-4) {
          hit = true;
          nx = dx / d;
          ny = dy / d;
          x = peg.x + nx * (radius + peg.r);
          y = peg.y + ny * (radius + peg.r);
        }
      } else {
        const cos = Math.cos(peg.angle);
        const sin = Math.sin(peg.angle);
        const cp = closestPointOnSegment(
          x,
          y,
          peg.x - cos * peg.halfLen,
          peg.y - sin * peg.halfLen,
          peg.x + cos * peg.halfLen,
          peg.y + sin * peg.halfLen,
        );
        const dx = x - cp.x;
        const dy = y - cp.y;
        const d = Math.hypot(dx, dy);
        if (d < radius + peg.r && d > 1e-4) {
          hit = true;
          nx = dx / d;
          ny = dy / d;
          x = cp.x + nx * (radius + peg.r);
          y = cp.y + ny * (radius + peg.r);
        }
      }

      if (hit) {
        if (!bounced) {
          firstHitKind = peg.kind;
          firstHitPos = { x: peg.x, y: peg.y };
          if (!allowBounce) return { points, bouncePoints, firstHitKind, firstHitPos };
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= (1 + restitution) * vn * nx;
            vy -= (1 + restitution) * vn * ny;
          }
          if (peg.modifier === 'caramel') { vx *= 0.52; vy *= 0.52; }
          bounced = true;
          break;
        } else {
          return { points, bouncePoints, firstHitKind, firstHitPos };
        }
      }
    }
  }

  return { points, bouncePoints, firstHitKind, firstHitPos };
}

/** Lightweight checksum for online WebRTC post-shot reconciliation. */
export function boardChecksum(board: BoardState): string {
  const scores = board.cannons.map((c) => c.score).join(',');
  return `${board.stage}:${board.volleyCount}:${board.orangeLeft}:${board.pegsRemoved}:${scores}`;
}
