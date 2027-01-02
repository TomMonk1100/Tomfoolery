import { describe, expect, it } from 'vitest';
import {
  boardChecksum,
  createBoardState,
  fireVolley,
  getFeverMultiplier,
  simulateTrajectory,
  stepBoard,
} from '../sim/physics';
import {
  BOARD_H,
  BOARD_W,
  DT,
  HURRY_DURATION,
  getCannonPositions,
  type BoardSpec,
  type Peg,
  type RelicId,
} from '../sim/types';

function makePeg(id: number, x: number, y: number, extra: Partial<Peg> = {}): Peg {
  return {
    id,
    kind: 'blue',
    shape: 'circle',
    modifier: 'none',
    x,
    y,
    baseX: x,
    baseY: y,
    r: 11.5,
    halfLen: 0,
    angle: 0,
    motion: { kind: 'none' },
    armor: 0,
    lit: false,
    removed: false,
    detonated: false,
    hitBy: null,
    hitTick: -1,
    pulse: 0,
    slideVx: 0,
    slideVy: 0,
    slideOffsetX: 0,
    slideOffsetY: 0,
    ...extra,
  };
}

function makeTestSpec(pegs: Peg[], extra: Partial<BoardSpec> = {}): BoardSpec {
  return {
    archetype: 'rosetta',
    biome: 'canopy',
    name: 'Test Clearing',
    subtitle: 'Unit test layout',
    seed: 1234,
    seedCode: 'TEST1',
    stage: 1,
    isBoss: false,
    artDisc: '/images/jungle/bg-canopy.webp',
    pegs,
    bumpers: [],
    portals: [],
    twists: [],
    initialOrange: pegs.filter((p) => p.kind === 'orange').length,
    aceScore: 100000,
    reserveGreenCount: 0,
    beanReward: 25,
    ...extra,
  };
}

describe('jungle physics, 8 animal balls, and 4P scoring', () => {
  it('escalates Fever multiplier cleanly as orange gems clear', () => {
    const pegs = Array.from({ length: 10 }, (_, i) => makePeg(i + 1, 200 + i * 40, 300, { kind: 'orange' }));
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['monkey'], [[]]);
    expect(getFeverMultiplier(board).mult).toBe(1);

    board.orangeLeft = 7;
    expect(getFeverMultiplier(board).mult).toBe(2);
    board.orangeLeft = 5;
    expect(getFeverMultiplier(board).mult).toBe(3);
    board.orangeLeft = 3;
    expect(getFeverMultiplier(board).mult).toBe(5);
    board.orangeLeft = 1;
    expect(getFeverMultiplier(board).mult).toBe(10);
  });

  it('requires 2 hits for bronze armor unless smashed by Koa tortoise or pierced by biscotti-breaker', () => {
    const pegs = [
      makePeg(1, 400, 180, { kind: 'blue', modifier: 'armor', armor: 1 }),
      makePeg(2, 520, 180, { kind: 'orange' }),
    ];
    const normal = createBoardState(makeTestSpec(pegs), 'roguelike', ['monkey'], [[]]);
    fireVolley(normal, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(normal, DT);
    expect(normal.events.some((e) => e.type === 'armor-crack')).toBe(true);
    expect(normal.pegs[0].armor).toBe(0);
    expect(normal.pegs[0].lit).toBe(false);

    const koa = createBoardState(makeTestSpec(pegs), 'roguelike', ['tortoise'], [[]]);
    fireVolley(koa, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(koa, DT);
    expect(koa.balls[0].style).toBe('boulder');
    expect(koa.balls[0].heavy).toBe(true);
    expect(koa.pegs[0].lit).toBe(true);
  });

  it('applies distinct animal ball physics & powers (Kiko split, Zuzu nova, Volt chain, Moku phase)', () => {
    const monkeyBoard = createBoardState(
      makeTestSpec([
        makePeg(1, 400, 190, { kind: 'green' }),
        makePeg(2, 600, 420, { kind: 'orange' }),
      ]),
      'roguelike',
      ['monkey'],
      [[]],
    );
    fireVolley(monkeyBoard, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(monkeyBoard, DT);
    expect(monkeyBoard.balls.length).toBeGreaterThanOrEqual(3); // Triple Coconut Split

    const frogBoard = createBoardState(
      makeTestSpec([
        makePeg(1, 400, 190, { kind: 'green' }),
        makePeg(2, 465, 190, { kind: 'orange' }),
      ]),
      'roguelike',
      ['frog'],
      [[]],
    );
    fireVolley(frogBoard, [Math.PI / 2]);
    for (let i = 0; i < 200; i++) stepBoard(frogBoard, DT);
    expect(frogBoard.pegs[1].lit).toBe(true); // Spore Nova 115px blast!
    expect(frogBoard.feverActive).toBe(true);

    const eelBoard = createBoardState(
      makeTestSpec([
        makePeg(1, 400, 190, { kind: 'green' }),
        makePeg(2, 450, 220, { kind: 'orange' }),
        makePeg(3, 500, 250, { kind: 'orange' }),
      ]),
      'roguelike',
      ['eel'],
      [[]],
    );
    fireVolley(eelBoard, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(eelBoard, DT);
    expect(eelBoard.pegs[1].lit).toBe(true);
    expect(eelBoard.pegs[2].lit).toBe(true); // Tempest Chain!

    const chamBoard = createBoardState(
      makeTestSpec([
        makePeg(1, 400, 190, { kind: 'blue' }),
        makePeg(2, 400, 270, { kind: 'orange' }),
      ]),
      'roguelike',
      ['chameleon'],
      [[]],
    );
    fireVolley(chamBoard, [Math.PI / 2]);
    for (let i = 0; i < 220; i++) stepBoard(chamBoard, DT, { flip: [false], phase: [true] });
    expect(chamBoard.pegs[0].lit).toBe(false); // Phased right through blue gem
    expect(chamBoard.pegs[1].lit).toBe(true); // Hit orange gem underneath!
  });

  it('detonates magma bombs radially and triggers chain detonations', () => {
    const pegs = [
      makePeg(1, 400, 190, { kind: 'blue', modifier: 'bomb' }),
      makePeg(2, 455, 190, { kind: 'blue', modifier: 'bomb' }),
      makePeg(3, 515, 190, { kind: 'orange' }),
    ];
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['monkey'], [[]]);
    fireVolley(board, [Math.PI / 2]);
    for (let i = 0; i < 80; i++) stepBoard(board, DT);
    expect(board.pegs[0].detonated).toBe(true);
    expect(board.pegs[1].detonated).toBe(true);
    expect(board.pegs[2].lit).toBe(true);
    expect(board.feverActive).toBe(true);
    expect(board.feverUltra).toBe(true);
  });

  it('warps balls through linked river portals with anti-loop cooldown', () => {
    const spec = makeTestSpec(
      [makePeg(1, 200, 420, { kind: 'orange' })],
      {
        portals: [
          { id: 1, pairId: 1, x: 400, y: 180, r: 22, color: '#38BDF8', pulse: 0 },
          { id: 2, pairId: 1, x: 650, y: 300, r: 22, color: '#38BDF8', pulse: 0 },
        ],
      },
    );
    const board = createBoardState(spec, 'roguelike', ['monkey'], [[]]);
    fireVolley(board, [Math.PI / 2]);
    for (let i = 0; i < 80; i++) stepBoard(board, DT);
    expect(board.events.some((e) => e.type === 'portal')).toBe(true);
  });

  it('fires twin cannons on the exact same tick and awards Mid-Air Clink with chain & owners', () => {
    const pegs = [makePeg(1, 400, 480, { kind: 'orange' })];
    const relics: RelicId[][] = [['twin-synergy'], []];
    const board = createBoardState(makeTestSpec(pegs), 'local-duel', ['monkey', 'toucan'], relics, 'sync', 1, 10, 2);

    const ang0 = Math.atan2(190 - board.cannons[0].y, BOARD_W / 2 - board.cannons[0].x);
    const ang1 = Math.atan2(190 - board.cannons[1].y, BOARD_W / 2 - board.cannons[1].x);
    expect(fireVolley(board, [ang0, ang1])).toBe(true);
    expect(board.balls.length).toBe(2);

    for (let i = 0; i < 120; i++) stepBoard(board, DT);

    expect(board.clinksThisBoard).toBeGreaterThanOrEqual(1);
    expect(
      board.events.some((e) => e.type === 'ball-clink' && e.bonusSpawned && e.owners.includes(0) && e.owners.includes(1)),
    ).toBe(true);
    expect(board.balls.some((b) => b.isBonusGold)).toBe(true);
  });

  it('fires all 4 cannons simultaneously with owners 0..3 and triggers Crossfire on orange hits', () => {
    const pos = getCannonPositions(4);
    expect(pos).toEqual([152, 317, 483, 648]);
    const pegs = [
      makePeg(1, 152, 185, { kind: 'orange' }),
      makePeg(2, 317, 195, { kind: 'orange' }),
      makePeg(3, 483, 205, { kind: 'orange' }),
      makePeg(4, 648, 215, { kind: 'orange' }),
      makePeg(5, 400, 460, { kind: 'orange' }),
    ];
    const board = createBoardState(
      makeTestSpec(pegs),
      'local-duel',
      ['monkey', 'toucan', 'tortoise', 'frog'],
      [[], [], [], []],
      'sync',
      1,
      10,
      4,
      ['human', 'human', 'ai', 'ai'],
    );
    expect(fireVolley(board, [Math.PI / 2, Math.PI / 2, Math.PI / 2, Math.PI / 2])).toBe(true);
    expect(board.balls.map((b) => b.owner)).toEqual([0, 1, 2, 3]);
    expect(board.steamPuffs.length).toBe(4);

    for (let i = 0; i < 90; i++) stepBoard(board, DT);

    expect(board.pegs.slice(0, 4).every((p) => p.lit)).toBe(true);
    expect(board.events.some((e) => e.type === 'style-shot' && e.label === 'Crossfire!')).toBe(true);
    expect(boardChecksum(board).split(':')[4].split(',').length).toBe(4);
  });

  it('counts down hurry timer on all unlocked cannons and auto-locks in 4P sync mode', () => {
    const pegs = [makePeg(1, 400, 320, { kind: 'orange' })];
    const board = createBoardState(
      makeTestSpec(pegs),
      'local-duel',
      ['monkey', 'toucan', 'tortoise', 'frog'],
      [[], [], [], []],
      'sync',
      1,
      10,
      4,
    );
    board.cannons[0].locked = true;
    board.cannons[0].lockedAngle = Math.PI / 2;

    const ticks = Math.ceil((HURRY_DURATION + 0.1) / DT);
    for (let i = 0; i < ticks; i++) stepBoard(board, DT);

    expect(board.volleyCount).toBe(1);
    expect(board.balls.length).toBe(4);
  });

  it('dampens ball speed on tree sap pegs and matches trajectory preview', () => {
    const pegs = [
      makePeg(1, 400, 210, { kind: 'blue', modifier: 'caramel' }),
      makePeg(2, 600, 350, { kind: 'orange' }),
    ];
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['monkey'], [[]]);
    const sim = simulateTrajectory(board, 0, Math.PI / 2, 100, true);
    expect(sim.firstHitKind).toBe('blue');

    fireVolley(board, [Math.PI / 2]);
    let speedAfter = 999;
    let sawHit = false;
    for (let i = 0; i < 80; i++) {
      stepBoard(board, DT);
      if (!sawHit && board.pegs[0].lit) {
        sawHit = true;
        speedAfter = Math.hypot(board.balls[0].vx, board.balls[0].vy);
        break;
      }
    }
    expect(sawHit).toBe(true);
    expect(speedAfter).toBeLessThan(430);
    expect(BOARD_H).toBe(620);
  });
});
