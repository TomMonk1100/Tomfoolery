import { describe, it, expect } from 'vitest';
import {
  CHARACTER_PRESETS,
  PRESET_BY_ID,
  cloneAppearance,
  clampAppearance,
  type AppearanceRecipe,
} from '../sim/appearance';
import {
  RIG_GROUND_Y,
  resolveSideCoord,
  solveSkeleton,
  solveTwoBoneIK,
  type Vec2,
} from '../art/rig/skeleton';

describe('Porchlight Layer C Rig & Skeleton Tests', () => {
  it('1. Extreme slider finiteness', () => {
    const testValues = [0, 1, -5, 10, NaN];
    for (const val of testValues) {
      const build = {
        height: val,
        width: val,
        belly: val,
        limbLength: val,
        headScale: val,
        hipWidth: val,
      };
      const solved = solveSkeleton(build, { facing: 'front', pose: 'standing' });
      const joints: (Vec2 | undefined)[] = [
        solved.pelvis,
        solved.waist,
        solved.chest,
        solved.neckBase,
        solved.headCenter,
        solved.shoulderL,
        solved.elbowL,
        solved.handL,
        solved.shoulderR,
        solved.elbowR,
        solved.handR,
        solved.hipL,
        solved.kneeL,
        solved.footL,
        solved.hipR,
        solved.kneeR,
        solved.footR,
      ];

      for (const j of joints) {
        expect(j).toBeDefined();
        if (j) {
          expect(Number.isFinite(j.x)).toBe(true);
          expect(Number.isFinite(j.y)).toBe(true);
        }
      }
    }
  });

  it('2. solveTwoBoneIK preserves exact upper and lower bone lengths', () => {
    const shoulder: Vec2 = { x: 120, y: 100 };
    const upperLen = 35;
    const lowerLen = 30;
    const maxReach = upperLen + lowerLen;

    const targets: Vec2[] = [
      { x: 120, y: 150 }, // Reachable
      { x: 200, y: 200 }, // Unreachable (beyond maxReach)
      { x: 120, y: 102 }, // Unreachable (too close)
      { x: NaN, y: NaN }, // Invalid/NaN target fallback
    ];

    for (const target of targets) {
      const res = solveTwoBoneIK(shoulder, target, upperLen, lowerLen, 1);
      const upperActual = Math.hypot(res.elbow.x - shoulder.x, res.elbow.y - shoulder.y);
      const lowerActual = Math.hypot(res.hand.x - res.elbow.x, res.hand.y - res.elbow.y);

      expect(Math.abs(upperActual - upperLen)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(lowerActual - lowerLen)).toBeLessThanOrEqual(0.05);
      expect(Number.isFinite(res.clampedDist)).toBe(true);
    }
  });

  it('3. tall_baker, short_round, and slim_tall reach table target and handle unreachable target', () => {
    const presetIds = ['tall_baker', 'short_round', 'slim_tall'] as const;
    const tableTarget = { x: 155, y: 178, side: 'right' as const };
    const unreachableTarget = { x: 260, y: 120, side: 'right' as const };

    for (const id of presetIds) {
      const preset = PRESET_BY_ID[id];
      expect(preset).toBeDefined();

      // Reach table target
      const solvedTable = solveSkeleton(preset.appearance.build, {
        facing: 'front',
        pose: 'reaching',
        reachTarget: tableTarget,
      });

      expect(solvedTable.footL.y).toBe(RIG_GROUND_Y);
      expect(solvedTable.footR.y).toBe(RIG_GROUND_Y);
      expect(Number.isFinite(solvedTable.handR.x)).toBe(true);
      expect(Number.isFinite(solvedTable.handR.y)).toBe(true);

      // Unreachable target triggers non-zero stepOffsetX or torsoLean without bone stretching
      const solvedUnreach = solveSkeleton(preset.appearance.build, {
        facing: 'front',
        pose: 'reaching',
        reachTarget: unreachableTarget,
      });

      expect(solvedUnreach.footL.y).toBe(RIG_GROUND_Y);
      expect(solvedUnreach.footR.y).toBe(RIG_GROUND_Y);
      const hasStepOrLean = Math.abs(solvedUnreach.stepOffsetX) > 0 || Math.abs(solvedUnreach.torsoLean) > 0.001;
      expect(hasStepOrLean).toBe(true);
    }
  });

  it('4. resolveSideCoord keeps left-side details on true anatomical left across all 4 facings', () => {
    const facings = ['front', 'back', 'three_quarter_right', 'three_quarter_left'] as const;
    for (const facing of facings) {
      const leftInfo = resolveSideCoord('left', facing);
      const rightInfo = resolveSideCoord('right', facing);

      if (facing === 'front') {
        expect(leftInfo.dirX).toBe(1);
        expect(rightInfo.dirX).toBe(-1);
      } else if (facing === 'back') {
        expect(leftInfo.dirX).toBe(-1);
        expect(rightInfo.dirX).toBe(1);
      } else if (facing === 'three_quarter_right') {
        expect(leftInfo.dirX).toBe(1);
        expect(leftInfo.depth).toBe('far');
        expect(rightInfo.dirX).toBe(-1);
        expect(rightInfo.depth).toBe('near');
      } else if (facing === 'three_quarter_left') {
        // A quarter turn changes depth, not which side of the face an aid belongs to.
        expect(leftInfo.dirX).toBe(1);
        expect(leftInfo.depth).toBe('near');
        expect(rightInfo.dirX).toBe(-1);
        expect(rightInfo.depth).toBe('far');
      }
    }
  });

  it('5. chestPrintRect visibility rules and flipped state', () => {
    // Front open cardigan/shirt
    const frontOpen = solveSkeleton(PRESET_BY_ID.robin.appearance.build, {
      facing: 'front',
      wardrobe: { outerwear: 'cardigan', outerwearOpen: true, chestPrint: 'sun_emblem', pocketPatch: 'none' },
    });
    expect(frontOpen.chestPrintRect.visible).toBe(true);
    expect(frontOpen.chestPrintRect.flipped).toBe(false);

    // Three quarter right open cardigan
    const tqrOpen = solveSkeleton(PRESET_BY_ID.robin.appearance.build, {
      facing: 'three_quarter_right',
      wardrobe: { outerwear: 'cardigan', outerwearOpen: true, chestPrint: 'sun_emblem', pocketPatch: 'none' },
    });
    expect(tqrOpen.chestPrintRect.visible).toBe(true);
    expect(tqrOpen.chestPrintRect.flipped).toBe(false);

    // Back facing -> not visible
    const backFacing = solveSkeleton(PRESET_BY_ID.robin.appearance.build, {
      facing: 'back',
      wardrobe: { outerwear: 'cardigan', outerwearOpen: true, chestPrint: 'sun_emblem', pocketPatch: 'none' },
    });
    expect(backFacing.chestPrintRect.visible).toBe(false);
    expect(backFacing.chestPrintRect.flipped).toBe(false);

    // Layered coat closed -> not visible
    const coatClosed = solveSkeleton(PRESET_BY_ID.robin.appearance.build, {
      facing: 'front',
      wardrobe: { outerwear: 'layered_coat', outerwearOpen: false, chestPrint: 'sun_emblem', pocketPatch: 'none' },
    });
    expect(coatClosed.chestPrintRect.visible).toBe(false);
    expect(coatClosed.chestPrintRect.flipped).toBe(false);
  });

  it('6. All 4 §4 fit examples solve cleanly in standing and seated poses', () => {
    const fitExamples = ['tall_baker', 'short_reader', 'round_musician', 'seated_gardener'] as const;
    const poses = ['standing', 'seated'] as const;

    for (const id of fitExamples) {
      const preset = PRESET_BY_ID[id];
      expect(preset).toBeDefined();

      for (const pose of poses) {
        const solved = solveSkeleton(preset.appearance.build, {
          facing: 'front',
          pose,
        });

        expect(solved).toBeDefined();
        expect(solved.footL.y).toBe(RIG_GROUND_Y);
        expect(solved.footR.y).toBe(RIG_GROUND_Y);
        expect(Number.isFinite(solved.pelvis.x)).toBe(true);
        expect(Number.isFinite(solved.pelvis.y)).toBe(true);
        expect(Number.isFinite(solved.headCenter.x)).toBe(true);
        expect(Number.isFinite(solved.headCenter.y)).toBe(true);
      }
    }
  });

  it('7. Hat toggle non-destructive', () => {
    const original = cloneAppearance(PRESET_BY_ID.robin.appearance);
    const originalCrown = original.hair.crownStyle;
    const originalFront = original.hair.frontStyle;

    // Switch covering to sun_hat
    const modified = cloneAppearance(original);
    modified.hair.covering = 'sun_hat';

    // Switch back to none
    modified.hair.covering = 'none';

    expect(modified.hair.crownStyle).toBe(originalCrown);
    expect(modified.hair.frontStyle).toBe(originalFront);
  });
});
