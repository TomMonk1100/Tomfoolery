import { describe, expect, it } from 'vitest';
import { getUnlockProgress, STARTER_ANIMALS } from '../data/masters';
import { defaultSave, syncAnimalUnlocks } from '../save';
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

describe('jungle run, unlocks, 4P party duel/coop, and AI', () => {
  it('starts with 3 unlocked animals and unlocks the other 5 via real milestones', () => {
    const save = defaultSave();
    expect(save.unlockedAnimals).toEqual([...STARTER_ANIMALS]);
    expect(getUnlockProgress('frog', save).unlocked).toBe(false);

    save.stagesCleared = 1;
    expect(syncAnimalUnlocks(save)).toEqual(['frog']);
    expect(getUnlockProgress('frog', save).unlocked).toBe(true);

    save.maxCombo = 12;
    save.highestStage = 3;
    save.runsWon = 1;
    save.totalClinks = 2;
    const more = syncAnimalUnlocks(save);
    expect(more).toEqual(['jaguar', 'eel', 'macaw', 'chameleon']);
    expect(save.unlockedAnimals.length).toBe(8);
    expect(save.trophies).toContain('pack-leader');
  });

  it('progresses through map -> clear -> draft -> shop -> endless cleanly', () => {
    let run = createRoguelikeRun(seedFromCode('JUNG1'), 'roguelike', ['monkey']);
    expect(run.playerCount).toBe(1);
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
    expect(run.lastStageClear?.scores).toEqual([180000]);
    expect(run.aceClears).toBe(1);

    run = advanceAfterStageResult(run);
    expect(run.phase).toBe('draft');
    const picked = run.draftOffers[0][0];
    run = pickDraftRelic(run, 0, picked);
    expect(run.relics[0]).toContain(picked);
    expect(run.phase).toBe('shop');

    const extraBalls = run.shopItems.find((s) => s.kind === 'balls')!;
    run = buyShopItem(run, extraBalls.id);
    expect(run.carryBalls[0]).toBe(12);

    run = leaveShopToMap(run);
    expect(run.phase).toBe('map');

    run = continueEndless({ ...run, stage: 5 });
    expect(run.endless).toBe(true);
    expect(run.stage).toBe(6);
  });

  it('runs a 4-player Best-of-3 Party Duel with automatic AI drafting', () => {
    let run = createRoguelikeRun(
      5555,
      'local-duel',
      ['monkey', 'toucan', 'tortoise', 'frog'],
      'sync',
      4,
      ['human', 'human', 'ai', 'ai'],
    );
    expect(run.playerCount).toBe(4);
    const board = createBoardState(
      generateBoard({ seed: 5555, stage: 1, isDuel: true, isTwoPlayer: true, playerCount: 4 }),
      'local-duel',
      run.masters,
      run.relics,
      'sync',
      1,
      10,
      4,
      run.seats,
    );
    board.cannons[0].score = 40000;
    board.cannons[1].score = 55000;
    board.cannons[2].score = 120000;
    board.cannons[3].score = 30000;
    board.clearStats = { ace: false, fullClear: false, winner: 2, totalScore: 245000, ballsBonus: 0 };

    run = recordStageClear(run, board);
    expect(run.wins).toEqual([0, 0, 1, 0]);
    run = advanceAfterStageResult(run);
    expect(run.draftPicked).toEqual([false, false, true, true]);
    run = pickDraftRelic(run, 0, run.draftOffers[0][0]);
    run = pickDraftRelic(run, 1, run.draftOffers[1][0]);
    expect(run.phase).toBe('playing');

    run = recordStageClear(run, board);
    expect(run.wins).toEqual([0, 0, 2, 0]);
    expect(run.phase).toBe('match-result');
  });

  it('picks valid aiming angles for all simultaneous AI animals in 4P', () => {
    const spec = generateBoard({ seed: 303, stage: 1, isDuel: true, isTwoPlayer: true, playerCount: 4 });
    const board = createBoardState(
      spec,
      'ai-duel',
      ['monkey', 'toucan', 'tortoise', 'frog'],
      [[], [], [], []],
      'sync',
      1,
      10,
      4,
    );
    for (const owner of [1, 2, 3] as const) {
      const angle = chooseAiAngle(board, owner, createRng(9 + owner));
      expect(angle).toBeGreaterThan(0.16);
      expect(angle).toBeLessThan(Math.PI - 0.16);
    }
  });
});
