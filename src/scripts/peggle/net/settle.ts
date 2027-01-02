import type { BoardState } from '../sim/types';

// The existing relay forwards the host's checksum string unchanged. Include
// the settled state so late frames, catches and flipper input cannot change
// the next volley. Omit static geometry, trails and cosmetic effects.
export function packTurn(b: BoardState): string {
  return JSON.stringify({
    v: 1, seed: b.spec.seed, stage: b.stage, phase: b.phase, volley: b.volleyCount,
    pegs: b.pegs.map(p => [p.kind, p.removed, p.armor, p.detonated, p.slideVx, p.slideVy, p.slideOffsetX, p.slideOffsetY]),
    cannons: b.cannons, catcher: b.catcher, stats: b.clearStats,
    orange: b.orangeLeft, removed: b.pegsRemoved, reserve: b.reserveGreens,
    stars: b.starsLit, surge: b.starSurgeActive, clinks: b.clinksThisBoard,
    time: b.simTime, tick: b.simTick, rng: b.rngSeed,
  });
}

export function settleTurn(b: BoardState, payload: string): boolean {
  if (!payload.startsWith('{') || payload.length > 48000) return false;
  try {
    const s = JSON.parse(payload);
    if (s.v !== 1 || s.seed !== b.spec.seed || s.stage !== b.stage ||
        s.volley < b.volleyCount || !['aiming', 'stage-clear', 'stage-fail'].includes(s.phase) ||
        !Array.isArray(s.pegs) || s.pegs.length !== b.pegs.length ||
        !Array.isArray(s.cannons) || s.cannons.length !== b.playerCount ||
        !s.cannons.every((c: BoardState['cannons'][number], i: number) =>
          c.owner === i && c.masterId === b.cannons[i].masterId && Number.isFinite(c.score)) ||
        !s.pegs.every((p: unknown) => Array.isArray(p) && p.length === 8 &&
          ['blue','orange','green','purple','star'].includes(p[0]))) return false;
    b.pegs.forEach((p,i) => {
      [p.kind,p.removed,p.armor,p.detonated,p.slideVx,p.slideVy,p.slideOffsetX,p.slideOffsetY] = s.pegs[i];
      p.lit = false;
      p.pulse = 0;
    });
    b.cannons = s.cannons;
    b.catcher = s.catcher;
    b.balls = [];
    b.phase = s.phase;
    b.volleyCount = s.volley;
    b.clearStats = s.stats;
    b.orangeLeft = s.orange;
    b.pegsRemoved = s.removed;
    b.reserveGreens = s.reserve;
    b.starsLit = s.stars;
    b.starSurgeActive = s.surge;
    b.clinksThisBoard = s.clinks;
    b.simTime = s.time;
    b.simTick = s.tick;
    b.rngSeed = s.rng;
    b.slowMo = 1;
    b.feverActive = s.phase === 'stage-clear';
    return true;
  } catch {
    return false;
  }
}
