import { describe, expect, it } from 'vitest';
import { chooseAiAngle } from '../sim/ai';
import { generateBoard } from '../sim/generator';
import { createBoardState } from '../sim/physics';
import { createRng, seedFromCode } from '../sim/rng';
import {
  advanceAfterStageResult,
  buyShopItem,
  continueEndless,
  createRoguelikeRun,
  leaveShopToMap,
  pickDraftRelic,
  recordStageClear,
  selectBoardOption,
} from '../sim/run';

describe('roguelike run, shop, duel, and AI', () => {
  it('progresses through map -> clear -> draft -> shop -> endless cleanly', () => {
    let run = createRoguelikeRun(seedFromCode('BREW7'), 'roguelike', ['snoopy', 'theo']);
    expect(run.mapChoices.length).toBe(2);

    run = selectBoardOption(run, run.mapChoices[0]);
    const board = createBoardState(
      generateBoard({ seed: run.currentBoardOption!.seed, stage: run.stage }),
      'roguelike',
      run.masters,
      run.relics,
    );
    board.cannons[0].score = 180000;
    board.clearStats = { ace: true, fullClear: false, winner: 0, totalScore: 180000, ballsBonus: 20000 };

    run = recordStageClear(run, board);
    expect(run.phase).toBe('stage-result');
    expect(run.aceClears).toBe(1);
    expect(run.beans).toBeGreaterThan(50);

    run = advanceAfterStageResult(run);
    expect(run.phase).toBe('draft');
    expect(run.draftOffers[0].length).toBe(3);

    const picked = run.draftOffers[0][0];
    run = pickDraftRelic(run, 0, picked);
    expect(run.relics[0]).toContain(picked);
    expect(run.phase).toBe('shop');

    const extraBalls = run.shopItems.find((s) => s.kind === 'balls')!;
    const beforeBeans = run.beans;
    run = buyShopItem(run, extraBalls.id);
    expect(run.beans).toBe(beforeBeans - extraBalls.cost);
    expect(run.carryBalls[0]).toBe(12);

    run = leaveShopToMap(run);
    expect(run.phase).toBe('map');

    run = continueEndless({ ...run, stage: 5 });
    expect(run.endless).toBe(true);
    expect(run.stage).toBe(6);
  });

  it('runs a Best-of-3 Duel flow and crowns a match winner after 2 wins', () => {
    let run = createRoguelikeRun(5555, 'local-duel', ['snoopy', 'scout'], 'sync');
    const board = createBoardState(
      generateBoard({ seed: 5555, stage: 1, isDuel: true, isTwoPlayer: true }),
      'local-duel',
      run.masters,
      run.relics,
      'sync',
    );
    board.cannons[0].score = 90000;
    board.cannons[1]!.score = 40000;
    board.clearStats = { ace: false, fullClear: false, winner: 0, totalScore: 130000, ballsBonus: 0 };

    run = recordStageClear(run, board);
    expect(run.wins).toEqual([1, 0]);
    expect(run.phase).toBe('stage-result');

    run = advanceAfterStageResult(run);
    expect(run.phase).toBe('draft');
    run = pickDraftRelic(run, 0, run.draftOffers[0][0]);
    expect(run.phase).toBe('draft'); // Waits for P2 draft
    run = pickDraftRelic(run, 1, run.draftOffers[1][0]);
    expect(run.phase).toBe('playing');

    run = recordStageClear(run, board);
    expect(run.wins).toEqual([2, 0]);
    expect(run.phase).toBe('match-result');
  });

  it('picks a valid aiming angle for the simultaneous AI rival', () => {
    const spec = generateBoard({ seed: 303, stage: 1, isDuel: true, isTwoPlayer: true });
    const board = createBoardState(spec, 'ai-duel', ['snoopy', 'theo'], [[], []]);
    const angle = chooseAiAngle(board, 1, createRng(9));
    expect(angle).toBeGreaterThan(0.16);
    expect(angle).toBeLessThan(Math.PI - 0.16);
  });
});
