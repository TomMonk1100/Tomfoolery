import { describe, expect, it } from 'vitest';
import { parseSaveExport, serializeSave } from '../save/export';
import { solveSkeleton } from '../art/rig/skeleton';
import { solveKitchenPose } from '../art/rig/render';
import { STILL_POSES } from '../motion';
import { CHARACTER_PRESETS, shuffleAppearance, type CharacterPresetDef } from '../sim/appearance';
import { apply, createInitialState } from '../sim/engine';
import type { CardiganColor, PorchlightState, PresetId } from '../sim/types';

function moveIn(presetId: PresetId, cardiganColor: CardiganColor) {
  const state = createInitialState({ presetId: presetId === 'robin' ? 'tall_baker' : 'robin' });
  return apply(state, {
    type: 'move_in',
    actionId: 'choose-portrait',
    expectedRevision: state.header.revision,
    now: 1,
    name: 'Sam',
    presetId,
    cardiganColor,
  });
}

function expectPortrait(state: PorchlightState, preset: CharacterPresetDef, color: CardiganColor) {
  const { appearance } = state.resident;
  const recipe = preset.appearance;
  const outerwearColor = preset.id === 'robin'
    ? (color === 'brick' ? '#975347' : '#38615a')
    : recipe.wardrobe.outerwearColor;
  expect(state.resident.presetId).toBe(preset.id);
  expect(appearance).toEqual({ ...recipe, wardrobe: { ...recipe.wardrobe, outerwearColor } });
  expect(appearance.face.marks).not.toBe(recipe.face.marks);
  recipe.face.marks.forEach((mark, index) => {
    expect(appearance.face.marks[index]).not.toBe(mark);
  });
}

describe('Porchlight quick picks', () => {
  it('offers twelve distinct portraits with matching preset IDs', () => {
    expect(CHARACTER_PRESETS).toHaveLength(12);
    expect(new Set(CHARACTER_PRESETS.map(({ id }) => id)).size).toBe(12);
    const portraits = CHARACTER_PRESETS.map(({ id, appearance }) => {
      expect(appearance.presetId).toBe(id);
      const { face, hair } = appearance;
      return [face.shape, hair.frontStyle, hair.crownStyle, hair.sideStyle, hair.backStyle,
        hair.facialHair, hair.covering, hair.eyewear].join('/');
    });
    expect(new Set(portraits).size).toBe(12);
  });

  describe.each(CHARACTER_PRESETS)('$id', (preset) => {
    it.each(['mesquite', 'brick'] as const)('initializes a fresh recipe with %s', (cardiganColor) => {
      const state = createInitialState({ presetId: preset.id, cardiganColor });
      expectPortrait(state, preset, cardiganColor);
    });

    it.each(['mesquite', 'brick'] as const)('applies and preserves the pick on move-in with %s', (color) => {
      const moved = moveIn(preset.id, color);
      expect(moved.ok).toBe(true);
      if (!moved.ok) return;
      expectPortrait(moved.state, preset, color);

      const loaded = parseSaveExport(serializeSave(moved.state, 2));
      expect(loaded.ok).toBe(true);
      if (loaded.ok) expectPortrait(loaded.state, preset, color);
    });
  });

  it.each(['unknown', 'constructor', 'toString', '__proto__'])('rejects invalid preset %s', (id) => {
    const presetId = id as PresetId;
    const state = createInitialState({ presetId });
    expect(state.resident.presetId).toBe('robin');
    expect(state.resident.appearance.presetId).toBe('robin');
    expect(moveIn(presetId, 'brick')).toMatchObject({ ok: false, reason: 'invalid_command' });

    const { resident } = state;
    for (const invalid of [
      { ...resident, presetId },
      { ...resident, appearance: { ...resident.appearance, presetId } },
    ]) {
      const loaded = parseSaveExport(serializeSave({ ...state, resident: invalid }, 2));
      expect(loaded).toMatchObject({ ok: false, status: 'corrupt' });
    }
  });
});

it('keeps hands, shirt transfers and kitchen anchors in place over 1,000 shuffled builds', () => {
  const failures: string[] = [];
  for (let seed = 1; seed <= 1000; seed++) {
    const base = CHARACTER_PRESETS[(seed - 1) % CHARACTER_PRESETS.length];
    const { appearance } = shuffleAppearance(base.appearance, [], seed);
    const { build, wardrobe, mannerism } = appearance;
    const rest = solveKitchenPose(appearance);
    for (const motion of [STILL_POSES.rest.pose, STILL_POSES.release.pose]) {
      const { skel, tx, ty, scale, ground, footX } = solveKitchenPose(appearance, motion);
      if (!skel.reachedLeft || !skel.reachedRight ||
          Math.abs(footX - rest.footX) + Math.abs(ground - rest.ground) > 1e-6) {
        failures.push(`${seed} kitchen reach or drift`);
      }
      for (const [hand, x, y] of [[skel.handR, 548, 483], [skel.handL, 657, 511]] as const) {
        const error = Math.hypot(tx + hand.x * scale - x + 1.2 * motion.towelRelease,
          ty + hand.y * scale - y + 2.8 * motion.towelRelease);
        if (!(error < 0.001)) failures.push(`${seed} missed linen`);
      }
    }
    for (const facing of ['front', 'three_quarter_left', 'three_quarter_right', 'back'] as const) {
      for (const pose of ['seated', 'walking', 'reaching'] as const) {
        const rig = solveSkeleton(build, { facing, pose, posture: mannerism.posture, wardrobe, walkPhase: 0.7 });
        const print = rig.chestPrintRect;
        const covered = (wardrobe.outerwear === 'layered_coat' || wardrobe.outerwear === 'raincoat') && !wardrobe.outerwearOpen;
        if (print.flipped || print.visible !== (facing !== 'back' && !covered)) {
          failures.push(`${seed} ${facing} ${pose} print`);
        }
        for (const { x, y } of [rig.handL, rig.handR]) {
          if (!(x > 8 && x < 232 && y > 8 && y < 312)) failures.push(`${seed} ${facing} ${pose} hand`);
        }
        if (Math.abs(rig.handL.x - rig.handR.x) < 16) failures.push(`${seed} ${facing} ${pose} overlap`);
      }
    }
  }
  expect(failures.slice(0, 12)).toEqual([]);
});
