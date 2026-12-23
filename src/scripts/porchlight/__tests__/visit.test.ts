import { describe, it, expect } from 'vitest';
import { createInitialState, apply } from '../sim/engine';
import { createMemoryBackend } from '../save/idb';
import { createTabCoordinator } from '../save/tabs';
import { validateState } from '../save/validate';

describe('Porchlight B04 Visit & Core Actions (Visit.test.ts)', () => {
  it('1. move_in validates trimmed name, preset, cardigan, sets movedIn and round-trips through tabs + memory backend', async () => {
    // Validates trimmed name, rejects blank / >32 chars, rejects invalid cardiganColor
    const initialState = createInitialState();

    // Reject blank name
    const blankRes = apply(initialState, {
      type: 'move_in',
      actionId: 'm1',
      expectedRevision: 0,
      now: 100,
      name: '   ',
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(blankRes.ok).toBe(false);
    if (!blankRes.ok) {
      expect(blankRes.reason).toBe('invalid_command');
    }

    // Reject >32 chars name
    const longRes = apply(initialState, {
      type: 'move_in',
      actionId: 'm2',
      expectedRevision: 0,
      now: 100,
      name: 'a'.repeat(33),
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(longRes.ok).toBe(false);
    if (!longRes.ok) {
      expect(longRes.reason).toBe('invalid_command');
    }

    // Reject invalid cardiganColor
    const invalidCardiganRes = apply(initialState, {
      type: 'move_in',
      actionId: 'm3',
      expectedRevision: 0,
      now: 100,
      name: '  Robin Hood  ',
      presetId: 'robin',
      cardiganColor: 'blue' as any,
    });
    expect(invalidCardiganRes.ok).toBe(false);
    if (!invalidCardiganRes.ok) {
      expect(invalidCardiganRes.reason).toBe('invalid_command');
    }

    // Successful move_in
    const successRes = apply(initialState, {
      type: 'move_in',
      actionId: 'm4',
      expectedRevision: 0,
      now: 100,
      name: '  Robin Hood  ',
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(successRes.ok).toBe(true);
    if (successRes.ok) {
      expect(successRes.state.home.movedIn).toBe(true);
      expect(successRes.state.resident.name).toBe('Robin Hood');
      expect(successRes.state.resident.presetId).toBe('robin');
      expect(successRes.state.resident.cardiganColor).toBe('brick');
      expect(successRes.events).toContainEqual(
        expect.objectContaining({ type: 'moved_in' })
      );
    }

    // Round-trip through createTabCoordinator and createMemoryBackend
    const backend = createMemoryBackend();
    const coordinator = createTabCoordinator({
      backend,
      clock: { now: () => 100, monotonic: () => 100 },
      viewId: 'test-view',
    });
    await coordinator.start();

    const commitRes = await coordinator.commit({
      type: 'move_in',
      actionId: 'm5',
      expectedRevision: 0,
      now: 100,
      name: 'Clementine',
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(commitRes.ok).toBe(true);

    // Verify raw backend peek
    const raw = backend.peekRaw();
    expect(raw.latest).toBeDefined();
    const savedState = raw.latest as any;
    expect(savedState.home.movedIn).toBe(true);
    expect(savedState.resident.name).toBe('Clementine');
    expect(savedState.resident.cardiganColor).toBe('brick');
  });

  it('2. update_look works at 0 coins and 0 stamina without spending anything, and rejects empty payload', () => {
    let state = createInitialState({ name: 'Test' });
    // Force coins = 0, stamina = 0
    state = {
      ...state,
      coins: 0,
      resident: {
        ...state.resident,
        meters: { ...state.resident.meters, stamina: 0 },
      },
    };

    // Reject empty payload (neither name nor cardiganColor provided / valid)
    const emptyRes = apply(state, {
      type: 'update_look',
      actionId: 'u1',
      expectedRevision: 0,
      now: 0,
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.reason).toBe('invalid_command');
    }

    // Successful update_look at 0 coins & 0 stamina
    const successRes = apply(state, {
      type: 'update_look',
      actionId: 'u2',
      expectedRevision: 0,
      now: 0,
      name: '  New Name  ',
      cardiganColor: 'mesquite',
    });
    expect(successRes.ok).toBe(true);
    if (successRes.ok) {
      expect(successRes.state.coins).toBe(0);
      expect(successRes.state.resident.meters.stamina).toBe(0);
      expect(successRes.state.resident.name).toBe('New Name');
      expect(successRes.state.resident.cardiganColor).toBe('mesquite');
      expect(successRes.events).toContainEqual(
        expect.objectContaining({ type: 'look_updated' })
      );
    }
  });

  it('3. swap_chair_spot toggles window <-> hearth, accepts explicit spot, rejects invalid spot, costs zero', () => {
    let state = createInitialState();
    expect(state.home.chairSpot).toBe('window');

    // Omit spot -> toggles window -> hearth
    const toggle1 = apply(state, {
      type: 'swap_chair_spot',
      actionId: 's1',
      expectedRevision: 0,
      now: 0,
    });
    expect(toggle1.ok).toBe(true);
    if (toggle1.ok) {
      expect(toggle1.state.home.chairSpot).toBe('hearth');
      state = toggle1.state;
    }

    // Omit spot -> toggles hearth -> window
    const toggle2 = apply(state, {
      type: 'swap_chair_spot',
      actionId: 's2',
      expectedRevision: 1,
      now: 0,
    });
    expect(toggle2.ok).toBe(true);
    if (toggle2.ok) {
      expect(toggle2.state.home.chairSpot).toBe('window');
      state = toggle2.state;
    }

    // Accept explicit spot 'hearth'
    const explicitHearth = apply(state, {
      type: 'swap_chair_spot',
      actionId: 's3',
      expectedRevision: 2,
      now: 0,
      spot: 'hearth',
    });
    expect(explicitHearth.ok).toBe(true);
    if (explicitHearth.ok) {
      expect(explicitHearth.state.home.chairSpot).toBe('hearth');
      state = explicitHearth.state;
    }

    // Reject invalid spot
    const invalidSpot = apply(state, {
      type: 'swap_chair_spot',
      actionId: 's4',
      expectedRevision: 3,
      now: 0,
      spot: 'roof' as any,
    });
    expect(invalidSpot.ok).toBe(false);
    if (!invalidSpot.ok) {
      expect(invalidSpot.reason).toBe('invalid_command');
    }
  });

  it('4. Guest isolation: running actions on a guest coordinator backed by its own memory backend never modifies owner backend peekRaw()', async () => {
    const ownerBackend = createMemoryBackend();
    const guestBackend = createMemoryBackend();

    const ownerCoordinator = createTabCoordinator({
      backend: ownerBackend,
      clock: { now: () => 0, monotonic: () => 0 },
      viewId: 'owner',
    });
    const guestCoordinator = createTabCoordinator({
      backend: guestBackend,
      clock: { now: () => 0, monotonic: () => 0 },
      viewId: 'guest',
    });

    await ownerCoordinator.start();
    await guestCoordinator.start();

    // Run action on guest
    const guestRes = await guestCoordinator.commit({
      type: 'move_in',
      actionId: 'g1',
      expectedRevision: 0,
      now: 0,
      name: 'Guest Resident',
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(guestRes.ok).toBe(true);

    // Verify owner backend raw state is completely untouched (undefined or initial)
    const ownerRaw = ownerBackend.peekRaw();
    expect(ownerRaw.latest).toBeUndefined();

    // Load owner state to be certain
    const ownerState = ownerCoordinator.getState();
    expect(ownerState.home.movedIn).toBe(false);
    expect(ownerState.resident.name).toBe('Robin');
  });

  it('5. Zero coins + zero stamina + zero fullness never trap: start_errand rejects, then eat_free_toast restores fullness to 30 and stamina to 8 (free), allowing start_errand to succeed', () => {
    let state = createInitialState();
    // Force zero stamina, fullness, and coins
    state = {
      ...state,
      coins: 0,
      resident: {
        ...state.resident,
        meters: { stamina: 0, fullness: 0, joy: 50 },
      },
    };

    // start_errand requires fullness >= 20 and stamina >= 6 -> should fail with insufficient_fullness (or insufficient_stamina)
    const errandFail = apply(state, {
      type: 'start_errand',
      actionId: 'e1',
      expectedRevision: 0,
      now: 0,
    });
    expect(errandFail.ok).toBe(false);
    if (!errandFail.ok) {
      expect(errandFail.reason).toBe('insufficient_fullness');
    }

    // eat_free_toast is free, adds +30 fullness, +8 stamina if starting fullness <= 70
    const toastRes = apply(state, {
      type: 'eat_free_toast',
      actionId: 't1',
      expectedRevision: 0,
      now: 0,
    });
    expect(toastRes.ok).toBe(true);
    if (toastRes.ok) {
      expect(toastRes.state.resident.meters.fullness).toBe(30);
      expect(toastRes.state.resident.meters.stamina).toBe(8);
      expect(toastRes.state.coins).toBe(0);
      state = toastRes.state;
    }

    // immediately allow start_errand to succeed (fullness=30 >= 20, stamina=8 >= 6)
    const errandSuccess = apply(state, {
      type: 'start_errand',
      actionId: 'e2',
      expectedRevision: 1,
      now: 0,
    });
    expect(errandSuccess.ok).toBe(true);
    if (errandSuccess.ok) {
      expect(errandSuccess.state.activity).not.toBeNull();
      expect(errandSuccess.state.activity?.id).toBe('e2');
    }
  });

  it('6. validateState accepts legacy v1 snapshot omitting optional fields with correct defaults, and rejects corrupt values', () => {
    // Legacy v1 snapshot omitting presetId, cardiganColor, movedIn, chairSpot
    const legacySnapshot = {
      header: {
        schemaVersion: 1,
        saveId: 'legacy-1',
        revision: 0,
        lastSettledAt: 0,
        remainders: { staminaRemainderMs: 0, fullnessRemainderMs: 0, joyRemainderMs: 0 },
        seed: 42,
        rngCalls: 0,
      },
      resident: {
        name: 'Legacy Robin',
        meters: { stamina: 100, fullness: 100, joy: 100 },
        skills: { baker: 0, stitcher: 0, gardener: 0 },
      },
      coins: 30,
      home: {
        shellId: 'mesquite_cottage',
      },
      activity: null,
      history: {
        settledActionIds: [],
        settledEventIds: [],
      },
      settings: {
        soundEnabled: false,
        reducedMotion: false,
        lightOverride: 'auto',
      },
    };

    const valRes = validateState(legacySnapshot);
    expect(valRes.status).toBe('ok');
    if (valRes.status === 'ok') {
      expect(valRes.state.resident.presetId).toBe('robin');
      expect(valRes.state.resident.cardiganColor).toBe('mesquite');
      expect(valRes.state.home.movedIn).toBe(false);
      expect(valRes.state.home.chairSpot).toBe('window');
    }

    // Rejects corrupt values
    // presetId: 'other'
    const badPreset = JSON.parse(JSON.stringify(legacySnapshot));
    badPreset.resident.presetId = 'other';
    expect(validateState(badPreset).status).toBe('corrupt');

    // cardiganColor: 'blue'
    const badCardigan = JSON.parse(JSON.stringify(legacySnapshot));
    badCardigan.resident.cardiganColor = 'blue';
    expect(validateState(badCardigan).status).toBe('corrupt');

    // movedIn: 'yes'
    const badMovedIn = JSON.parse(JSON.stringify(legacySnapshot));
    badMovedIn.home.movedIn = 'yes';
    expect(validateState(badMovedIn).status).toBe('corrupt');

    // chairSpot: 'roof'
    const badChairSpot = JSON.parse(JSON.stringify(legacySnapshot));
    badChairSpot.home.chairSpot = 'roof';
    expect(validateState(badChairSpot).status).toBe('corrupt');
  });
});
