/**
 * Simultaneous AI opponent: evaluates candidate firing angles with the exact
 * same trajectory preview used for player aiming, then slews smoothly to its
 * target before locking in.
 */
import { simulateTrajectory } from './physics';
import type { Rng } from './rng';
import { MAX_AIM_ANGLE, MIN_AIM_ANGLE, type BoardState, type PlayerIndex } from './types';

export function chooseAiAngle(board: BoardState, owner: PlayerIndex, rng: Rng): number {
  const cannon = board.cannons[owner];
  if (!cannon) return Math.PI / 2;

  const samples = 28;
  let bestAngle = Math.PI / 2;
  let bestScore = -Infinity;

  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const angle = MIN_AIM_ANGLE + 0.14 + t * (MAX_AIM_ANGLE - MIN_AIM_ANGLE - 0.28);
    const sim = simulateTrajectory(board, owner, angle, 120, false);

    let score = 0;
    if (sim.firstHitKind === 'orange') score += 10;
    else if (sim.firstHitKind === 'purple') score += 12;
    else if (sim.firstHitKind === 'green') score += 9;
    else if (sim.firstHitKind === 'star') score += 7;
    else if (sim.firstHitKind === 'blue') score += 2;
    else score -= 4;

    if (sim.firstHitPos) {
      // Bonus for bombing clusters or aiming near unhit orange pegs
      const hitPeg = board.pegs.find(
        (p) => !p.removed && Math.hypot(p.x - sim.firstHitPos!.x, p.y - sim.firstHitPos!.y) < 12,
      );
      if (hitPeg?.modifier === 'bomb') score += 8;
      // Favor upper pegs that fall through more orange targets
      score += Math.max(0, (420 - sim.firstHitPos.y) / 160);
    }

    // Small human-like noise that shrinks subtly at higher stages
    const jitter = Math.max(0.8, 2.6 - board.stage * 0.25);
    score += rng.float(-jitter, jitter);

    if (score > bestScore) {
      bestScore = score;
      bestAngle = angle;
    }
  }

  return bestAngle;
}
