import { describe, expect, it } from 'vitest';
import { ARCHETYPES, generateBoard, pickBoardChoices } from '../sim/generator';
import { createRng } from '../sim/rng';
import {
  ALL_CANNON_X,
  BOARD_H,
  BOARD_W,
  LAUNCH_Y,
} from '../sim/types';

describe('procedural board generator', () => {
  it('generates valid boards for every single archetype across multiple seeds', () => {
    for (const arch of ARCHETYPES) {
      for (const seed of [111, 2027, 99999]) {
        const board = generateBoard({
          seed,
          stage: arch.bossOnly ? 5 : 3,
          archetype: arch.id,
        });

        expect(board.pegs.length).toBeGreaterThanOrEqual(28);
        expect(board.initialOrange).toBeGreaterThanOrEqual(8);
        expect(board.pegs.filter((p) => p.kind === 'green').length).toBeGreaterThanOrEqual(1);
        expect(board.pegs.filter((p) => p.kind === 'purple').length).toBeGreaterThanOrEqual(1);

        // Enforce strict clearance invariants for walls, bottom mug lane, and all 1–4P cannons
        for (const p of board.pegs) {
          expect(p.x).toBeGreaterThanOrEqual(28);
          expect(p.x).toBeLessThanOrEqual(BOARD_W - 28);
          expect(p.y).toBeGreaterThanOrEqual(136);
          expect(p.y).toBeLessThanOrEqual(BOARD_H - 92);
          for (const cx of ALL_CANNON_X) {
            expect(Math.hypot(p.x - cx, p.y - LAUNCH_Y)).toBeGreaterThanOrEqual(96);
          }
        }

        // Circle-vs-circle non-overlap spacing invariant
        const circles = board.pegs.filter((p) => p.shape === 'circle');
        for (let i = 0; i < circles.length; i++) {
          for (let j = i + 1; j < circles.length; j++) {
            const a = circles[i];
            const b = circles[j];
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r + 11.5);
          }
        }
      }
    }
  });

  it('reproduces boards bit-for-bit from the same seed', () => {
    const a = generateBoard({ seed: 424242, stage: 2, archetype: 'rosetta' });
    const b = generateBoard({ seed: 424242, stage: 2, archetype: 'rosetta' });
    expect(a.seedCode).toBe(b.seedCode);
    expect(a.pegs.map((p) => [p.x, p.y, p.kind, p.modifier])).toEqual(
      b.pegs.map((p) => [p.x, p.y, p.kind, p.modifier]),
    );
  });

  it('scales orange pegs, greens, and bean rewards for 2P, 3P, and 4P Duel boards', () => {
    const b2 = generateBoard({
      seed: 777,
      stage: 1,
      isDuel: true,
      isTwoPlayer: true,
      playerCount: 2,
      relics: ['purple-rain', 'caramel-bombs'],
    });
    expect(b2.initialOrange).toBe(25);
    expect(b2.pegs.filter((p) => p.kind === 'green').length).toBe(1);
    expect(b2.reserveGreenCount).toBe(1);
    expect(b2.pegs.filter((p) => p.kind === 'purple').length).toBe(2);
    expect(b2.pegs.filter((p) => p.modifier === 'bomb').length).toBeGreaterThanOrEqual(4);

    const b3 = generateBoard({ seed: 777, stage: 1, isDuel: true, isTwoPlayer: true, playerCount: 3 });
    expect(b3.initialOrange).toBe(28);
    expect(b3.pegs.filter((p) => p.kind === 'green').length).toBe(2);
    expect(b3.reserveGreenCount).toBe(2);

    const b4 = generateBoard({ seed: 777, stage: 1, isDuel: true, isTwoPlayer: true, playerCount: 4 });
    expect(b4.initialOrange).toBe(32);
    expect(b4.pegs.filter((p) => p.kind === 'green').length).toBe(2);
    expect(b4.reserveGreenCount).toBe(2);
    expect(b4.beanReward).toBeGreaterThan(b2.beanReward);
  });

  it('picks 2 distinct choices on regular stages and 1 boss board on stage 5', () => {
    const rng = createRng(888);
    const s1 = pickBoardChoices(rng, 1, 888);
    expect(s1.length).toBe(2);
    expect(s1[0].archetype).not.toBe(s1[1].archetype);

    const boss = pickBoardChoices(rng, 5, 888);
    expect(boss.length).toBe(1);
    expect(boss[0].isBoss).toBe(true);
    expect(boss[0].archetype).toBe('morning-rush');
  });
});
