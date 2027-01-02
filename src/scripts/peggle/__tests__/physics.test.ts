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
    name: 'Test Board',
    subtitle: 'Unit test layout',
    seed: 1234,
    seedCode: 'TEST1',
    stage: 1,
    isBoss: false,
    artDisc: '/images/coffee/discs/latte-snoopy-flower-240.webp',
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

describe('physics and Peggle scoring', () => {
  it('escalates Fever multiplier cleanly as orange pegs clear', () => {
    const pegs = Array.from({ length: 10 }, (_, i) => makePeg(i + 1, 200 + i * 40, 300, { kind: 'orange' }));
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [[]]);
    expect(getFeverMultiplier(board).mult).toBe(1);

    board.orangeLeft = 7; // 30% cleared -> 2x
    expect(getFeverMultiplier(board).mult).toBe(2);
    board.orangeLeft = 5; // 50% cleared -> 3x
    expect(getFeverMultiplier(board).mult).toBe(3);
    board.orangeLeft = 3; // 70% cleared -> 5x
    expect(getFeverMultiplier(board).mult).toBe(5);
    board.orangeLeft = 1; // 90% cleared -> 10x
    expect(getFeverMultiplier(board).mult).toBe(10);
  });

  it('requires 2 hits for armor pegs unless pierced by biscotti-breaker', () => {
    const pegs = [
      makePeg(1, 400, 180, { kind: 'blue', modifier: 'armor', armor: 1 }),
      makePeg(2, 520, 180, { kind: 'orange' }),
    ];
    const normal = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [[]]);
    fireVolley(normal, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(normal, DT);
    expect(normal.events.some((e) => e.type === 'armor-crack')).toBe(true);
    expect(normal.pegs[0].armor).toBe(0);
    expect(normal.pegs[0].lit).toBe(false);

    const pierced = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [['biscotti-breaker']]);
    fireVolley(pierced, [Math.PI / 2]);
    for (let i = 0; i < 60; i++) stepBoard(pierced, DT);
    expect(pierced.pegs[0].lit).toBe(true);
  });

  it('detonates bomb pegs radially and triggers chain detonations', () => {
    const pegs = [
      makePeg(1, 400, 190, { kind: 'blue', modifier: 'bomb' }),
      makePeg(2, 455, 190, { kind: 'blue', modifier: 'bomb' }),
      makePeg(3, 515, 190, { kind: 'orange' }),
    ];
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [[]]);
    fireVolley(board, [Math.PI / 2]);
    for (let i = 0; i < 80; i++) stepBoard(board, DT);
    expect(board.pegs[0].detonated).toBe(true);
    expect(board.pegs[1].detonated).toBe(true);
    expect(board.pegs[2].lit).toBe(true);
    expect(board.feverActive).toBe(true);
    expect(board.feverUltra).toBe(true);
  });

  it('warps balls through linked portals with anti-loop cooldown', () => {
    const spec = makeTestSpec(
      [makePeg(1, 200, 420, { kind: 'orange' })],
      {
        portals: [
          { id: 1, pairId: 1, x: 400, y: 180, r: 22, color: '#38BDF8', pulse: 0 },
          { id: 2, pairId: 1, x: 650, y: 300, r: 22, color: '#38BDF8', pulse: 0 },
        ],
      },
    );
    const board = createBoardState(spec, 'roguelike', ['snoopy'], [[]]);
    fireVolley(board, [Math.PI / 2]);
    for (let i = 0; i < 80; i++) stepBoard(board, DT);
    expect(board.events.some((e) => e.type === 'portal')).toBe(true);
  });

  it('fires twin cannons at the exact same tick and awards Mid-Air Clink with chain & owners', () => {
    const pegs = [makePeg(1, 400, 480, { kind: 'orange' })];
    const relics: RelicId[][] = [['twin-synergy'], []];
    const board = createBoardState(makeTestSpec(pegs), 'local-duel', ['snoopy', 'theo'], relics, 'sync', 1, 10, 2);

    const ang0 = Math.atan2(190 - board.cannons[0].y, BOARD_W / 2 - board.cannons[0].x);
    const ang1 = Math.atan2(190 - board.cannons[1].y, BOARD_W / 2 - board.cannons[1].x);
    expect(fireVolley(board, [ang0, ang1])).toBe(true);
    expect(board.balls.length).toBe(2);
    expect(board.balls[0].owner).toBe(0);
    expect(board.balls[1].owner).toBe(1);

    for (let i = 0; i < 120; i++) stepBoard(board, DT);

    expect(board.clinksThisBoard).toBeGreaterThanOrEqual(1);
    expect(
      board.events.some(
        (e) =>
          e.type === 'ball-clink' &&
          e.bonusSpawned &&
          e.chain >= 1 &&
          e.owners.includes(0) &&
          e.owners.includes(1),
      ),
    ).toBe(true);
    expect(board.balls.some((b) => b.isBonusGold)).toBe(true);
    expect(board.cannons[0].styleBonusThisShot).toBeGreaterThanOrEqual(15000);
    expect(board.cannons[1].styleBonusThisShot).toBeGreaterThanOrEqual(15000);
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
      ['snoopy', 'theo', 'scout', 'barista'],
      [[], [], [], []],
      'sync',
      1,
      10,
      4,
      ['human', 'human', 'ai', 'ai'],
    );
    expect(board.playerCount).toBe(4);
    expect(board.cannons.map((c) => c.x)).toEqual([152, 317, 483, 648]);
    expect(board.cannons.map((c) => c.seat)).toEqual(['human', 'human', 'ai', 'ai']);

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
      ['snoopy', 'theo', 'scout', 'barista'],
      [[], [], [], []],
      'sync',
      1,
      10,
      4,
    );
    board.cannons[0].locked = true;
    board.cannons[0].lockedAngle = Math.PI / 2;

    // Step just past HURRY_DURATION to verify all 3 remaining cannons auto-lock & fire together
    const ticks = Math.ceil((HURRY_DURATION + 0.1) / DT);
    for (let i = 0; i < ticks; i++) stepBoard(board, DT);

    expect(board.volleyCount).toBe(1);
    expect(board.balls.length).toBe(4);
  });

  it('dampens ball speed on caramel drip pegs', () => {
    const pegs = [
      makePeg(1, 400, 210, { kind: 'blue', modifier: 'caramel' }),
      makePeg(2, 600, 350, { kind: 'orange' }),
    ];
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [[]]);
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
  });

  it('computes accurate deterministic checksums and trajectory previews', () => {
    const pegs = [makePeg(1, 400, 220, { kind: 'orange' })];
    const board = createBoardState(makeTestSpec(pegs), 'roguelike', ['snoopy'], [[]]);
    const sim = simulateTrajectory(board, 0, Math.PI / 2, 100, true);
    expect(sim.firstHitKind).toBe('orange');
    expect(sim.bouncePoints.length).toBeGreaterThan(0);

    const a = boardChecksum(board);
    expect(a).toBe('1:0:1:0:0');

    fireVolley(board, [Math.PI / 2]);
    for (let i = 0; i < 900 && board.phase !== 'stage-clear' && board.phase !== 'aiming'; i++) {
      stepBoard(board, DT);
    }
    expect(['stage-clear', 'fever']).toContain(board.phase);
    expect(board.pegs[0].removed || board.pegs[0].lit).toBe(true);
    expect(BOARD_H).toBe(620);
  });
});
