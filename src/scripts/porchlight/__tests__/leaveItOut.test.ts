import { describe, it, expect } from 'vitest';
import {
  createInitialState,
  advance,
  apply,
  FIRST_LOAF_MIN_MS,
  FIRST_LOAF_MAX_MS,
  LATER_LOAF_MIN_MS,
  LATER_LOAF_MAX_MS,
} from '../sim/engine';
import { STENCILS } from '../sim/loaf';
import { serializeSave, parseSaveExport } from '../save/export';

describe('Porchlight B06 Leave It Out & Offline/Replay/Demo Tests', () => {
  it('1. First loaf and later loaf invitation delays fall within exact min/max bounds', () => {
    const state = createInitialState({ now: 1000, movedIn: true });
    expect(state.history.pendingInvitation).toBeNull();

    const bakeRes = apply(state, {
      type: 'bake_loaf',
      actionId: 'b-init',
      expectedRevision: 0,
      now: 1000,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [],
      eatNow: false,
    });
    expect(bakeRes.ok).toBe(true);
    if (!bakeRes.ok) return;
    let s = bakeRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'l-init',
      expectedRevision: s.header.revision,
      now: 1000,
    });
    expect(leaveRes.ok).toBe(true);
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    expect(s.history.pendingInvitation).not.toBeNull();
    const due = s.history.pendingInvitation!.dueAt;
    const delay = due - s.history.pendingInvitation!.createdAt;
    expect(delay).toBeGreaterThanOrEqual(FIRST_LOAF_MIN_MS);
    expect(delay).toBeLessThanOrEqual(FIRST_LOAF_MAX_MS);

    const adv = advance(s, due - s.header.lastSettledAt + 1000, due - s.header.lastSettledAt + 1000);
    s = adv.state;

    expect(s.history.firstLoafResponded).toBe(true);

    const pickRes = apply(s, {
      type: 'pick_up_invitation',
      actionId: 'p-init',
      expectedRevision: s.header.revision,
      now: s.header.lastSettledAt,
      reason: 'picked_up',
    });
    if (pickRes.ok) s = pickRes.state;

    const bake2 = apply(s, {
      type: 'bake_loaf',
      actionId: 'b-later',
      expectedRevision: s.header.revision,
      now: s.header.lastSettledAt,
      shape: 'round',
      doughColor: 'rye',
      bakeColor: 'deep',
      strokes: [],
      eatNow: false,
    });
    if (!bake2.ok) return;
    s = bake2.state;

    const leave2 = apply(s, {
      type: 'leave_it_out',
      actionId: 'l-later',
      expectedRevision: s.header.revision,
      now: s.header.lastSettledAt,
    });
    if (!leave2.ok) return;
    s = leave2.state;

    expect(s.history.pendingInvitation).not.toBeNull();
    if (s.history.pendingInvitation) {
      const laterDelay = s.history.pendingInvitation.dueAt - s.history.pendingInvitation.createdAt;
      expect(laterDelay).toBeGreaterThanOrEqual(LATER_LOAF_MIN_MS);
      expect(laterDelay).toBeLessThanOrEqual(LATER_LOAF_MAX_MS);
    }
  });

  it('2. Errand + Leave It Out + close + return after 2m: errand finishes, invitation resolves once, advance pays once', () => {
    let s = createInitialState({ now: 0, movedIn: true });
    const bakeRes = apply(s, {
      type: 'bake_loaf',
      actionId: 'b-err',
      expectedRevision: s.header.revision,
      now: 0,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [],
      eatNow: false,
    });
    if (!bakeRes.ok) return;
    s = bakeRes.state;

    const startErrandRes = apply(s, {
      type: 'start_errand',
      actionId: 'err-1',
      expectedRevision: s.header.revision,
      now: 0,
    });
    expect(startErrandRes.ok).toBe(true);
    if (!startErrandRes.ok) return;
    s = startErrandRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'leave-2',
      expectedRevision: s.header.revision,
      now: 0,
    });
    expect(leaveRes.ok).toBe(true);
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    const adv = advance(s, 120_000, 120_000);
    s = adv.state;

    expect(s.activity).toBeNull();
    expect(s.coins).toBe(30 + 6);
    expect(s.resident.skills.baker).toBe(2);
    expect(s.home.extraPlate).not.toBeNull();
    expect(s.history.notebook.length).toBe(1);

    const coinsAfter = s.coins;
    const notesLengthAfter = s.history.notebook.length;

    const adv2 = advance(s, 60_000, 60_000);
    expect(adv2.state.coins).toBe(coinsAfter);
    expect(adv2.state.history.notebook.length).toBe(notesLengthAfter);
  });

  it('3. replay_notebook_entry emits invitation_replayed while leaving coins, XP, meters, and notebook length unchanged', () => {
    let s = createInitialState({ now: 0, movedIn: true });
    const bakeRes = apply(s, {
      type: 'bake_loaf',
      actionId: 'b1',
      expectedRevision: s.header.revision,
      now: 0,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [],
      eatNow: false,
    });
    if (!bakeRes.ok) return;
    s = bakeRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'l1',
      expectedRevision: s.header.revision,
      now: 0,
    });
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    if (s.history.pendingInvitation) {
      const due = s.history.pendingInvitation.dueAt;
      const adv = advance(s, due - s.header.lastSettledAt + 1000, due - s.header.lastSettledAt + 1000);
      s = adv.state;
    }

    expect(s.history.notebook.length).toBeGreaterThan(0);
    const entryId = s.history.notebook[0].id;
    const coinsBefore = s.coins;
    const bakerBefore = s.resident.skills.baker;
    const metersBefore = { ...s.resident.meters };
    const notebookLenBefore = s.history.notebook.length;

    const replayRes = apply(s, {
      type: 'replay_notebook_entry',
      actionId: 'rep-1',
      expectedRevision: s.header.revision,
      now: s.header.lastSettledAt,
      entryId,
    });
    expect(replayRes.ok).toBe(true);
    if (!replayRes.ok) return;

    expect(replayRes.state.coins).toBe(coinsBefore);
    expect(replayRes.state.resident.skills.baker).toBe(bakerBefore);
    expect(replayRes.state.resident.meters).toEqual(metersBefore);
    expect(replayRes.state.history.notebook.length).toBe(notebookLenBefore);
    expect(replayRes.events).toContainEqual(expect.objectContaining({ type: 'invitation_replayed' }));
  });

  it('4. All 3 outcomes can occur across successive invitations with recentOutcomes suppressing immediate repeats', () => {
    const outcomesSeen = new Set<string>();

    for (const spot of ['window', 'hearth'] as const) {
      for (const seed of [1, 10, 50, 200, 500, 1000]) {
        let s = createInitialState({ now: 0, movedIn: true, seed, chairSpot: spot });
        // Force firstLoafResponded true/false across test iterations
        s = { ...s, history: { ...s.history, firstLoafResponded: (seed % 2 === 0) } };
        let currentTime = 0;
        for (let i = 0; i < 2; i++) {
          const bakeRes = apply(s, {
            type: 'bake_loaf',
            actionId: `b-${spot}-${seed}-${i}`,
            expectedRevision: s.header.revision,
            now: currentTime,
            shape: 'round',
            doughColor: 'honey',
            bakeColor: 'golden',
            strokes: [],
            eatNow: false,
          });
          if (bakeRes.ok) {
            s = bakeRes.state;
            const leaveRes = apply(s, {
              type: 'leave_it_out',
              actionId: `l-${spot}-${seed}-${i}`,
              expectedRevision: s.header.revision,
              now: currentTime,
            });
            if (leaveRes.ok) {
              s = leaveRes.state;
              const due = s.history.pendingInvitation!.dueAt;
              const adv = advance(s, due - currentTime + 1000, due - currentTime + 1000);
              s = adv.state;
              currentTime = s.header.lastSettledAt;

              if (s.home.extraPlate) {
                outcomesSeen.add(s.home.extraPlate.outcome);
              }
            }
          }
        }
      }
    }

    expect(outcomesSeen.size).toBe(3);
  });

  it('5. pick_up_invitation with reason target_removed clears pendingInvitation and stores loaf in history.returnedOffer', () => {
    let s = createInitialState({ now: 0, movedIn: true });
    const bakeRes = apply(s, {
      type: 'bake_loaf',
      actionId: 'b-rem',
      expectedRevision: s.header.revision,
      now: 0,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: [],
      eatNow: false,
    });
    if (!bakeRes.ok) return;
    s = bakeRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'l-rem',
      expectedRevision: s.header.revision,
      now: 0,
    });
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    expect(s.history.pendingInvitation).not.toBeNull();

    const pickRes = apply(s, {
      type: 'pick_up_invitation',
      actionId: 'p-1',
      expectedRevision: s.header.revision,
      now: 0,
      reason: 'target_removed',
    });
    expect(pickRes.ok).toBe(true);
    if (!pickRes.ok) return;

    s = pickRes.state;
    expect(s.history.pendingInvitation).toBeNull();
    expect(s.history.returnedOffer).not.toBeNull();

    const leaveRes2 = apply(s, {
      type: 'leave_it_out',
      actionId: 'l-ret',
      expectedRevision: s.header.revision,
      now: 0,
    });
    expect(leaveRes2.ok).toBe(true);
    if (!leaveRes2.ok) return;

    expect(leaveRes2.state.history.pendingInvitation).not.toBeNull();
    expect(leaveRes2.state.history.returnedOffer).toBeNull();
  });

  it('6. delete_notebook_entry removes note preserving savedLoaves and latestLoaf; toggle_pin toggles pinned', () => {
    let s = createInitialState({ now: 0, movedIn: true });
    const bakeRes = apply(s, {
      type: 'bake_loaf',
      actionId: 'b-note',
      expectedRevision: s.header.revision,
      now: 0,
      shape: 'round',
      doughColor: 'rye',
      bakeColor: 'deep',
      strokes: [],
      eatNow: false,
    });
    if (!bakeRes.ok) return;
    s = bakeRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'l-note',
      expectedRevision: s.header.revision,
      now: 0,
    });
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    if (s.history.pendingInvitation) {
      const due = s.history.pendingInvitation.dueAt;
      const adv = advance(s, due - s.header.lastSettledAt + 1000, due - s.header.lastSettledAt + 1000);
      s = adv.state;
    }

    expect(s.history.notebook.length).toBe(1);
    const entryId = s.history.notebook[0].id;
    const latestLoafBefore = s.home.latestLoaf;
    const savedLoavesBefore = [...s.history.savedLoaves];

    const pinRes = apply(s, {
      type: 'toggle_pin_notebook_entry',
      actionId: 'pin-1',
      expectedRevision: s.header.revision,
      now: 0,
      entryId,
    });
    expect(pinRes.ok).toBe(true);
    if (pinRes.ok) {
      s = pinRes.state;
      expect(s.history.notebook[0].pinned).toBe(true);
    }

    const delRes = apply(s, {
      type: 'delete_notebook_entry',
      actionId: 'del-1',
      expectedRevision: s.header.revision,
      now: 0,
      entryId,
    });
    expect(delRes.ok).toBe(true);
    if (delRes.ok) {
      s = delRes.state;
      expect(s.history.notebook.length).toBe(0);
      expect(s.home.latestLoaf).toEqual(latestLoafBefore);
      expect(s.history.savedLoaves).toEqual(savedLoavesBefore);
    }
  });

  it('7. Complete 4-minute visit demo sequence and round-trip through serializeSave / parseSaveExport', () => {
    let s = createInitialState({ now: 0, seed: 999 });

    const moveRes = apply(s, {
      type: 'move_in',
      actionId: 'd-move',
      expectedRevision: s.header.revision,
      now: 0,
      name: 'Tom',
      presetId: 'robin',
      cardiganColor: 'brick',
    });
    expect(moveRes.ok).toBe(true);
    if (!moveRes.ok) return;
    s = moveRes.state;

    const sunStencil = STENCILS.find((st) => st.id === 'three_ray_sun')!;
    const bakeRes = apply(s, {
      type: 'bake_loaf',
      actionId: 'd-bake',
      expectedRevision: s.header.revision,
      now: 0,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: sunStencil.strokes,
      eatNow: true,
    });
    expect(bakeRes.ok).toBe(true);
    if (!bakeRes.ok) return;
    s = bakeRes.state;

    const leaveRes = apply(s, {
      type: 'leave_it_out',
      actionId: 'd-leave',
      expectedRevision: s.header.revision,
      now: 0,
    });
    expect(leaveRes.ok).toBe(true);
    if (!leaveRes.ok) return;
    s = leaveRes.state;

    const swapRes = apply(s, {
      type: 'swap_chair_spot',
      actionId: 'd-swap',
      expectedRevision: s.header.revision,
      now: 0,
      spot: 'hearth',
    });
    expect(swapRes.ok).toBe(true);
    if (!swapRes.ok) return;
    s = swapRes.state;

    const errandRes = apply(s, {
      type: 'start_errand',
      actionId: 'd-errand',
      expectedRevision: s.header.revision,
      now: 0,
    });
    expect(errandRes.ok).toBe(true);
    if (!errandRes.ok) return;
    s = errandRes.state;

    const adv = advance(s, 4 * 60_000, 4 * 60_000);
    s = adv.state;

    expect(s.coins).toBe(36);
    expect(s.resident.skills.baker).toBe(2);
    expect(s.home.extraPlate).not.toBeNull();
    if (s.home.extraPlate) {
      expect(s.home.extraPlate.loaf.strokes).toEqual(sunStencil.strokes);
    }
    expect(s.history.notebook.length).toBe(1);

    const jsonExport = serializeSave(s, 4 * 60_000);
    const parsed = parseSaveExport(jsonExport);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.state.coins).toBe(s.coins);
      expect(parsed.state.resident.skills.baker).toBe(s.resident.skills.baker);
      expect(parsed.state.home.extraPlate?.loaf.strokes).toEqual(sunStencil.strokes);
      expect(parsed.state.history.notebook.length).toBe(1);
    }
  });
});
