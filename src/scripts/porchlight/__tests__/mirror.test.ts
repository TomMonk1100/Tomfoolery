import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PRESET_BY_ID,
  applyPresetWithLocks,
  cloneAppearance,
  shuffleAppearance,
} from '../sim/appearance';
import { apply, createInitialState } from '../sim/engine';
import { parseSaveExport, serializeSave } from '../save/export';

describe('Layer C Card C06 — Mirror & Appearance Persistence', () => {
  it('1. applyPresetWithLocks preserves locked face while switching preset build & wardrobe', () => {
    const robin = cloneAppearance(PRESET_BY_ID.robin.appearance);
    const switched = applyPresetWithLocks(robin, 'tall_baker', ['face']);

    expect(switched.presetId).toBe('tall_baker');
    expect(switched.customized).toBe(true);
    expect(switched.face).toEqual(robin.face);
    expect(switched.build).toEqual(PRESET_BY_ID.tall_baker.appearance.build);
    expect(switched.wardrobe).toEqual(PRESET_BY_ID.tall_baker.appearance.wardrobe);
  });

  it('2. shuffleAppearance is deterministic and preserves locked face & hair', () => {
    const robin = cloneAppearance(PRESET_BY_ID.robin.appearance);
    const run1 = shuffleAppearance(robin, ['face', 'hair'], 4242, 0);
    const run2 = shuffleAppearance(robin, ['face', 'hair'], 4242, 0);

    expect(run1.appearance).toEqual(run2.appearance);
    expect(run1.nextCalls).toBe(run2.nextCalls);
    expect(run1.appearance.face).toEqual(robin.face);
    expect(run1.appearance.hair.frontStyle).toBe(robin.hair.frontStyle);
    expect(run1.appearance.hair.crownStyle).toBe(robin.hair.crownStyle);
    expect(run1.appearance.hair.color).toBe(robin.hair.color);
    expect(run1.appearance.build).not.toEqual(robin.build);
  });

  it('3. Mirror commands all succeed at 0 coins and 0 stamina without spending resources', () => {
    let state = createInitialState({ name: 'ZeroCheck', now: 1000 });
    state = {
      ...state,
      coins: 0,
      resident: {
        ...state.resident,
        meters: { ...state.resident.meters, stamina: 0 },
      },
    };
    const draft = cloneAppearance(PRESET_BY_ID.tall_baker.appearance);

    const savedDraft = apply(state, {
      type: 'save_mirror_draft',
      actionId: 'd1',
      expectedRevision: state.header.revision,
      now: 1001,
      draft,
    });
    expect(savedDraft.ok).toBe(true);
    if (!savedDraft.ok) return;
    state = savedDraft.state;
    expect(state.coins).toBe(0);
    expect(state.resident.meters.stamina).toBe(0);

    const discarded = apply(state, {
      type: 'discard_mirror_draft',
      actionId: 'd2',
      expectedRevision: state.header.revision,
      now: 1002,
    });
    expect(discarded.ok).toBe(true);
    if (!discarded.ok) return;
    state = discarded.state;
    expect(state.resident.mirrorDraft).toBeNull();

    const updated = apply(state, {
      type: 'update_appearance',
      actionId: 'u1',
      expectedRevision: state.header.revision,
      now: 1003,
      appearance: draft,
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    state = updated.state;
    expect(state.resident.appearance.customized).toBe(true);
    expect(state.resident.presetId).toBe('tall_baker');
    expect(state.coins).toBe(0);
    expect(state.resident.meters.stamina).toBe(0);

    const savedLook = apply(state, {
      type: 'save_look',
      actionId: 'l1',
      expectedRevision: state.header.revision,
      now: 1004,
      label: 'Bake Day',
      appearance: draft,
    });
    expect(savedLook.ok).toBe(true);
    if (!savedLook.ok) return;
    state = savedLook.state;
    expect(state.resident.savedLooks).toHaveLength(1);

    const delLook = apply(state, {
      type: 'delete_saved_look',
      actionId: 'l2',
      expectedRevision: state.header.revision,
      now: 1005,
      lookId: state.resident.savedLooks[0].id,
    });
    expect(delLook.ok).toBe(true);
    if (!delLook.ok) return;
    expect(delLook.state.resident.savedLooks).toHaveLength(0);
    expect(delLook.state.coins).toBe(0);
    expect(delLook.state.resident.meters.stamina).toBe(0);
  });

  it('4. mirrorDraft survives export/import without overwriting committed appearance until applied', () => {
    let state = createInitialState({ now: 2000 });
    const draft = cloneAppearance(PRESET_BY_ID.short_reader.appearance);

    const r1 = apply(state, {
      type: 'save_mirror_draft',
      actionId: 'draft-1',
      expectedRevision: state.header.revision,
      now: 2001,
      draft,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    const json = serializeSave(state, 2002);
    const parsed = parseSaveExport(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.state.resident.mirrorDraft?.presetId).toBe('short_reader');
    expect(parsed.state.resident.appearance.presetId).toBe('robin');
    expect(parsed.state.resident.appearance.customized).toBe(false);

    const applied = apply(parsed.state, {
      type: 'update_appearance',
      actionId: 'apply-draft',
      expectedRevision: parsed.state.header.revision,
      now: 2003,
      appearance: parsed.state.resident.mirrorDraft!,
    });
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.state.resident.mirrorDraft).toBeNull();
    expect(applied.state.resident.appearance.presetId).toBe('short_reader');
    expect(applied.state.resident.appearance.customized).toBe(true);
  });

  it('5. save_look caps at 6 saved looks cleanly and deletes by ID', () => {
    let state = createInitialState({ now: 3000 });
    const lookApp = cloneAppearance(PRESET_BY_ID.round_musician.appearance);
    for (let i = 1; i <= 8; i++) {
      const res = apply(state, {
        type: 'save_look',
        actionId: `look-${i}`,
        expectedRevision: state.header.revision,
        now: 3000 + i,
        lookId: `id-${i}`,
        label: `Look ${i}`,
        appearance: lookApp,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.state;
    }
    expect(state.resident.savedLooks).toHaveLength(6);
    expect(state.resident.savedLooks[0].id).toBe('id-3');
    expect(state.resident.savedLooks[5].id).toBe('id-8');

    const del = apply(state, {
      type: 'delete_saved_look',
      actionId: 'del-5',
      expectedRevision: state.header.revision,
      now: 3100,
      lookId: 'id-5',
    });
    expect(del.ok).toBe(true);
    if (del.ok) {
      expect(del.state.resident.savedLooks).toHaveLength(5);
      expect(del.state.resident.savedLooks.some((l) => l.id === 'id-5')).toBe(false);
    }
  });

  it('6. Layer B demo fixture (layer-b-demo-v1.json) loads with default Layer C appearance fields', () => {
    const fixturePath = path.resolve(
      __dirname,
      'fixtures/layer-b-demo-v1.json',
    );
    const json = fs.readFileSync(fixturePath, 'utf8');
    const parsed = parseSaveExport(json);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.resident.name).toBe('Tom');
    expect(parsed.state.coins).toBe(36);
    expect(parsed.state.home.extraPlate).not.toBeNull();
    expect(parsed.state.home.extraPlate?.loaf.strokes).toHaveLength(3);
    expect(parsed.state.resident.appearance.customized).toBe(false);
    expect(parsed.state.resident.appearance.presetId).toBe('robin');
    expect(parsed.state.resident.savedLooks).toEqual([]);
    expect(parsed.state.resident.mirrorDraft).toBeNull();
  });
});
