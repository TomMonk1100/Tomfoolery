import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveLiveLight } from '../lighting';
import { validateState } from '../save/validate';
import { MINUTE_MS } from '../sim/actions';
import { advance, apply, createInitialState } from '../sim/engine';
import {
  PRESET_TUNE_BEATS,
  evaluateGardenBox,
  generateResidentAnswer,
  scoreRoutines,
} from '../sim/life';
import type { LoafRecipe } from '../sim/types';

const SAMPLE_LOAF: LoafRecipe = {
  id: 'loaf-1',
  shape: 'round',
  doughColor: 'honey',
  bakeColor: 'golden',
  strokes: [],
  bakedAt: 1_000,
};

describe('Layer F — life between visits (F01–F06)', () => {
  it('1. two residents with different habits score different top routines', () => {
    const baker = createInitialState({ seed: 17 });
    baker.resident.appearance.mannerism.habit = 'baker';
    baker.home.latestLoaf = SAMPLE_LOAF;

    const musician = createInitialState({ seed: 17 });
    musician.resident.appearance.mannerism.habit = 'musician';
    musician.home.latestLoaf = SAMPLE_LOAF;

    const bakerTop = scoreRoutines(baker, 'noon', 17)[0];
    const musicianTop = scoreRoutines(musician, 'noon', 17)[0];

    expect(bakerTop.kind).toBe('check_loaf');
    expect(musicianTop.kind).toBe('hum_tune');
  });

  it('2. player commands interrupt idle routines and step_routine spends nothing', () => {
    let state = createInitialState({ seed: 17, now: 1_000 });
    const step = apply(state, {
      type: 'step_routine',
      actionId: 'rt-1',
      expectedRevision: state.header.revision,
      now: 1_000,
      lightKey: 'dusk',
    });
    expect(step.ok).toBe(true);
    if (!step.ok) return;
    state = step.state;
    expect(state.home.life.currentRoutine).not.toBeNull();
    expect(state.coins).toBe(30);
    expect(state.resident.meters.stamina).toBe(100);

    const toast = apply(state, {
      type: 'eat_free_toast',
      actionId: 'toast-1',
      expectedRevision: state.header.revision,
      now: 2_000,
    });
    expect(toast.ok).toBe(true);
    if (!toast.ok) return;
    expect(toast.state.home.life.currentRoutine).toBeNull();
  });

  it('3. three familiar routines suggest "usual" and accept/clear cleanly', () => {
    let state = createInitialState({ seed: 17, now: 1_000 });
    for (let i = 0; i < 3; i++) {
      const r = apply(state, {
        type: 'step_routine',
        actionId: `r-${i}`,
        expectedRevision: state.header.revision,
        now: 1_000 + i * 1_000,
        forcedKind: 'read_chair',
      });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      state = r.state;
    }
    expect(state.home.life.preferences.pendingSuggestion).toBe('read_chair');

    const acc = apply(state, {
      type: 'respond_preference_suggestion',
      actionId: 'acc-1',
      expectedRevision: state.header.revision,
      now: 5_000,
      accept: true,
    });
    expect(acc.ok).toBe(true);
    if (!acc.ok) return;
    state = acc.state;
    expect(state.home.life.preferences.usualPreferences).toContain('read_chair');
    expect(state.home.life.preferences.pendingSuggestion).toBeNull();

    const clr = apply(state, {
      type: 'clear_usual_preference',
      actionId: 'clr-1',
      expectedRevision: state.header.revision,
      now: 6_000,
      kind: 'read_chair',
    });
    expect(clr.ok).toBe(true);
    if (!clr.ok) return;
    expect(clr.state.home.life.preferences.usualPreferences).not.toContain('read_chair');
  });

  it('4. Tin Roof Orchestra saves 8-beat tune with deterministic resident reply and watering can', () => {
    const answerA = generateResidentAnswer(PRESET_TUNE_BEATS, 99);
    const answerB = generateResidentAnswer(PRESET_TUNE_BEATS, 99);
    expect(answerA).toEqual(answerB);
    expect(answerA).toHaveLength(4);

    const state = createInitialState({ seed: 99, now: 1_000 });
    const tune = {
      id: 'tune-morning',
      label: 'Morning Drip',
      beats: [...PRESET_TUNE_BEATS, ...answerA] as [
        'mug',
        null,
        'bucket',
        'saucer',
        'mug',
        null,
        'bucket',
        'saucer',
      ],
      dryDayWateringCan: true,
      savedAt: 1_000,
    };
    const res = apply(state, {
      type: 'save_tune',
      actionId: 'save-tune-1',
      expectedRevision: state.header.revision,
      now: 1_000,
      tune,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const validated = validateState(res.state);
    expect(validated.status).toBe('ok');
    if (validated.status !== 'ok') return;
    expect(validated.state.home.life.tunes).toHaveLength(1);
    expect(validated.state.home.life.tunes[0].dryDayWateringCan).toBe(true);
  });

  it('5. Windowsill Garden always yields useful produce and 30 days away kills nothing', () => {
    const suboptimal = evaluateGardenBox(
      ['mint', 'cosmos', 'basil', 'marigold', 'lavender', 'thyme'],
      [],
    );
    expect(suboptimal.herbs.length).toBeGreaterThan(0);
    expect(suboptimal.flowers.length).toBeGreaterThan(0);
    expect(suboptimal.bloomColors.length).toBeGreaterThan(0);

    const optimal = evaluateGardenBox(
      ['basil', 'marigold', 'lavender', 'mint', 'cosmos', 'thyme'],
      [0, 3, 4],
    );
    expect(optimal.matchedCount).toBe(5);

    const state = createInitialState({ seed: 17, now: 0 });
    const afterMonth = advance(state, 30 * 24 * 60 * MINUTE_MS, 0);
    expect(afterMonth.state.home.life.garden.pots).toHaveLength(6);
  });

  it('6. Pet companion supports just_us refusal, slipper dog adoption, joy boost, and 3-shell persistence', () => {
    let state = createInitialState({ seed: 17, now: 1_000 });
    expect(state.home.life.pet.status).toBe('visitor');
    expect(state.home.life.pet.species).toBe('cat');

    const off = apply(state, {
      type: 'configure_pet',
      actionId: 'pet-off',
      expectedRevision: state.header.revision,
      now: 1_000,
      status: 'just_us',
    });
    expect(off.ok).toBe(true);
    if (!off.ok) return;
    state = off.state;

    const refused = apply(state, {
      type: 'pet_companion',
      actionId: 'pet-refused',
      expectedRevision: state.header.revision,
      now: 2_000,
    });
    expect(refused.ok).toBe(false);

    const adopt = apply(state, {
      type: 'configure_pet',
      actionId: 'pet-dog',
      expectedRevision: state.header.revision,
      now: 3_000,
      status: 'stay',
      species: 'dog',
      name: 'Biscuit',
      coat: 'spotted',
      temperament: 'slipper_carrier',
    });
    expect(adopt.ok).toBe(true);
    if (!adopt.ok) return;
    state = adopt.state;

    const coinsBefore = state.coins;
    const joyBefore = state.resident.meters.joy;
    const patted = apply(state, {
      type: 'pet_companion',
      actionId: 'pet-pat',
      expectedRevision: state.header.revision,
      now: 4_000,
    });
    expect(patted.ok).toBe(true);
    if (!patted.ok) return;
    state = patted.state;
    expect(state.home.life.pet.bond).toBe(1);
    expect(state.resident.meters.joy).toBe(joyBefore + 6);
    expect(state.coins).toBe(coinsBefore);

    for (const shellId of ['brick_street_loft', 'creekside_cabin', 'mesquite_cottage'] as const) {
      const sw = apply(state, {
        type: 'switch_shell',
        actionId: `sw-${shellId}`,
        expectedRevision: state.header.revision,
        now: 5_000,
        shellId,
      });
      expect(sw.ok).toBe(true);
      if (!sw.ok) return;
      state = sw.state;
      expect(state.home.life.pet.species).toBe('dog');
      expect(state.home.life.pet.name).toBe('Biscuit');
    }
  });

  it('7. extended invitations resolve into notebook and deleting a note preserves owned designs', () => {
    let state = createInitialState({ seed: 17, now: 0 });
    const kinds = ['fabric_swatch', 'music_chime', 'chair_spot'] as const;
    let t = 1_000;
    for (const kind of kinds) {
      const left = apply(state, {
        type: 'leave_invitation',
        actionId: `inv-${kind}`,
        expectedRevision: state.header.revision,
        now: t,
        kind,
        payloadLabel: `Test ${kind}`,
        fabricColors: ['#975347', '#38615a'],
      });
      expect(left.ok).toBe(true);
      if (!left.ok) return;
      state = left.state;
      const due = state.history.pendingInvitation!.dueAt;
      const resolved = advance(state, due + 1_000, 0);
      state = resolved.state;
      t = due + 2_000;
    }

    expect(state.history.notebook).toHaveLength(3);
    expect(state.home.life.fabrics).toHaveLength(1);
    const firstNoteId = state.history.notebook[0].id;
    const del = apply(state, {
      type: 'delete_notebook_entry',
      actionId: 'del-note-1',
      expectedRevision: state.header.revision,
      now: t,
      entryId: firstNoteId,
    });
    expect(del.ok).toBe(true);
    if (!del.ok) return;
    expect(del.state.home.life.fabrics).toHaveLength(1);
  });

  it('8. glass pear porch light unlocks automatically when 3 creations are displayed', () => {
    let state = createInitialState({ seed: 17, now: 1_000 });
    expect(state.home.life.porchLight.unlocked).toBe(false);

    // 1: baked loaf
    const r1 = apply(state, {
      type: 'bake_loaf',
      actionId: 'b-1',
      expectedRevision: state.header.revision,
      now: 1_000,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [],
      eatNow: false,
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    // 2: saved tune
    const r2 = apply(state, {
      type: 'save_tune',
      actionId: 't-1',
      expectedRevision: state.header.revision,
      now: 2_000,
      tune: {
        id: 't-1',
        label: 'Dusk drip',
        beats: ['mug', null, 'saucer', null, 'mug', null, 'saucer', null],
        dryDayWateringCan: false,
        savedAt: 2_000,
      },
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;
    expect(state.home.life.porchLight.unlocked).toBe(false);

    // 3: harvested vase bloom
    const r3 = apply(state, {
      type: 'update_garden',
      actionId: 'g-1',
      expectedRevision: state.header.revision,
      now: 3_000,
      pots: ['basil', 'marigold', 'lavender', 'mint', 'cosmos', 'thyme'],
      waterSlots: [0, 3, 4],
      harvest: true,
      bloomLabel: 'Sun bouquet',
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.state.home.life.porchLight.unlocked).toBe(true);
    expect(r3.events.some((e) => e.type === 'porch_light_unlocked')).toBe(true);
  });

  it('9. Breckenridge resolveLiveLight uses solar time in auto mode and honors held night override', () => {
    const noonUtc = new Date('2026-09-09T18:15:00Z'); // ~1:15pm CDT in Breckenridge
    const live = resolveLiveLight(noonUtc, 'auto');
    expect(live.sun.altitude).toBeGreaterThan(40);
    expect(live.key).toBe('noon');

    const heldNight = resolveLiveLight(noonUtc, 'night');
    expect(heldNight.key).toBe('night');
  });

  it('10. layer-b-demo-v1.json remains valid and receives default home.life', () => {
    const raw = JSON.parse(
      readFileSync(resolve(__dirname, 'fixtures/layer-b-demo-v1.json'), 'utf-8'),
    );
    const result = validateState(raw.state ?? raw);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.state.home.life.pet.status).toBe('visitor');
    expect(result.state.home.life.garden.pots).toHaveLength(6);
    expect(result.state.home.life.porchLight.unlocked).toBe(false);
  });
});
