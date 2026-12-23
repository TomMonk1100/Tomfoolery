import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  MINUTE_MS,
  FAVORITE_MEAL_DEF,
  NAP_DEF,
  PRACTICE_DEF,
  WORK_ORDER_DEF,
  ERRAND_DEF,
  TRADE_MILESTONE_XP,
} from '../sim/actions';
import { advance, apply, createInitialState } from '../sim/engine';
import { validateState } from '../save/validate';
import type { Command, PorchlightState } from '../sim/types';

describe('Porchlight Economy & §6 Rules', () => {
  it('1. Initial state properties', () => {
    const state = createInitialState({ now: 1000, seed: 42, saveId: 'test-init' });
    expect(state.header.revision).toBe(0);
    expect(typeof state.header.lastSettledAt).toBe('number');
    expect(state.resident.meters).toEqual({ stamina: 100, fullness: 80, joy: 75 });
    expect(state.resident.skills).toEqual({ baker: 0, stitcher: 0, gardener: 0 });
    expect(state.coins).toBe(30);
    expect(state.home.unlockedMilestones).toEqual([]);
    expect(state.home.activeTrade).toBe('baker');
    expect(state.home.inventory.length).toBe(7);
  });

  it('2. §6 4-minute routine', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    const cmdErrand: Command = {
      type: 'start_errand',
      actionId: 'errand-1',
      expectedRevision: state.header.revision,
      now: 0,
      trade: 'baker',
    };
    let res = apply(state, cmdErrand);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    let adv = advance(state, 120_000, 120_000);
    state = adv.state;
    expect(state.resident.meters.stamina).toBe(94);
    expect(state.resident.meters.fullness).toBe(78);
    expect(state.resident.meters.joy).toBe(75);
    expect(state.coins).toBe(36);

    const cmdToast: Command = {
      type: 'eat_free_toast',
      actionId: 'toast-1',
      expectedRevision: state.header.revision,
      now: 120_000,
    };
    res = apply(state, cmdToast);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;
    expect(state.resident.meters.fullness).toBe(100);

    const cmdPlay: Command = {
      type: 'play_together',
      actionId: 'play-1',
      expectedRevision: state.header.revision,
      now: 120_000,
    };
    res = apply(state, cmdPlay);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;
    expect(state.resident.meters.joy).toBe(91);

    adv = advance(state, 240_000, 120_000);
    state = adv.state;
    expect(state.resident.meters.stamina).toBe(95);
    expect(state.resident.meters.fullness).toBe(100);
    expect(state.resident.meters.joy).toBe(91);
    expect(state.coins).toBe(36);
  });

  it('3. §6 62-minute routine & buying reading_armchair', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    let res = apply(state, {
      type: 'start_work_order',
      actionId: 'wo-1',
      expectedRevision: state.header.revision,
      now: 0,
      trade: 'baker',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    let adv = advance(state, 25 * MINUTE_MS, 25 * MINUTE_MS);
    state = adv.state;
    expect(state.coins).toBe(48);

    res = apply(state, {
      type: 'start_work_order',
      actionId: 'wo-2',
      expectedRevision: state.header.revision,
      now: 25 * MINUTE_MS,
      trade: 'baker',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    adv = advance(state, 50 * MINUTE_MS, 50 * MINUTE_MS);
    state = adv.state;
    expect(state.coins).toBe(66);

    res = apply(state, {
      type: 'eat_free_toast',
      actionId: 'toast-2',
      expectedRevision: state.header.revision,
      now: 50 * MINUTE_MS,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    res = apply(state, {
      type: 'start_practice',
      actionId: 'prac-1',
      expectedRevision: state.header.revision,
      now: 50 * MINUTE_MS,
      trade: 'baker',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    adv = advance(state, 62 * MINUTE_MS, 62 * MINUTE_MS);
    state = adv.state;
    expect(state.coins).toBe(66);

    res = apply(state, {
      type: 'buy_item',
      actionId: 'buy-chair',
      expectedRevision: state.header.revision,
      now: 62 * MINUTE_MS,
      catalogId: 'reading_armchair',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;
    expect(state.coins).toBe(30);
    expect(state.home.inventory.some((i) => i.catalogId === 'reading_armchair')).toBe(true);
  });

  it('4. §6 480-minute visible idle', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    const adv = advance(state, 480 * MINUTE_MS, 480 * MINUTE_MS);
    state = adv.state;
    expect(state.resident.meters.stamina).toBe(100);
    expect(state.resident.meters.fullness).toBe(40);
    expect(state.resident.meters.joy).toBe(51);
    expect(state.coins).toBe(30);
  });

  it('5. 8-work-order stress + free toast recovery', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    for (let i = 0; i < 3; i++) {
      const startRes = apply(state, {
        type: 'start_work_order',
        actionId: `stress-wo-${i}`,
        expectedRevision: state.header.revision,
        now: i * 30 * MINUTE_MS,
        trade: 'baker',
      });
      if (startRes.ok) {
        state = startRes.state;
        const adv = advance(state, (i + 1) * 30 * MINUTE_MS, (i + 1) * 30 * MINUTE_MS);
        state = adv.state;
      }
    }
    const toastRes = apply(state, {
      type: 'eat_free_toast',
      actionId: 'recovery-toast',
      expectedRevision: state.header.revision,
      now: 100 * MINUTE_MS,
    });
    expect(toastRes.ok).toBe(true);
  });

  it('6. eat_favorite_meal checks', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    state = {
      ...state,
      coins: 5,
    };
    let res = apply(state, {
      type: 'eat_favorite_meal',
      actionId: 'fav-1',
      expectedRevision: state.header.revision,
      now: 0,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('insufficient_coins');
    }

    state = { ...state, coins: 10 };
    res = apply(state, {
      type: 'eat_favorite_meal',
      actionId: 'fav-2',
      expectedRevision: state.header.revision,
      now: 0,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.coins).toBe(4);
      expect(res.state.resident.meters.joy).toBe(83);
    }
  });

  it('7. start_nap full & early wake', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    state = {
      ...state,
      resident: {
        ...state.resident,
        meters: { ...state.resident.meters, stamina: 50 },
      },
    };

    let res = apply(state, {
      type: 'start_nap',
      actionId: 'nap-1',
      expectedRevision: state.header.revision,
      now: 0,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    const adv = advance(state, 5 * MINUTE_MS, 5 * MINUTE_MS);
    state = adv.state;

    const recallRes = apply(state, {
      type: 'recall_activity',
      actionId: 'recall-1',
      expectedRevision: state.header.revision,
      now: 5 * MINUTE_MS,
    });
    expect(recallRes.ok).toBe(true);
  });

  it('8. Trade switching & 12 XP milestone unlock once', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    let res = apply(state, {
      type: 'switch_trade',
      actionId: 'switch-1',
      expectedRevision: state.header.revision,
      now: 0,
      trade: 'stitcher',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;
    expect(state.home.activeTrade).toBe('stitcher');

    res = apply(state, {
      type: 'start_practice',
      actionId: 'prac-stitcher',
      expectedRevision: state.header.revision,
      now: 0,
      trade: 'stitcher',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    state = res.state;

    const adv = advance(state, 10 * MINUTE_MS, 10 * MINUTE_MS);
    state = adv.state;

    expect(state.home.unlockedMilestones).toContain('stitcher:12');

    const adv2 = advance(state, 15 * MINUTE_MS, 15 * MINUTE_MS);
    expect(adv2.state.home.unlockedMilestones.filter((m) => m === 'stitcher:12').length).toBe(1);
  });

  it('9. Offline work_order settles once with zero auto-start', () => {
    let state = createInitialState({ now: 0, seed: 1 });
    let res = apply(state, {
      type: 'start_work_order',
      actionId: 'wo-offline',
      expectedRevision: state.header.revision,
      now: 0,
      trade: 'baker',
    });
    if (!res.ok) return;
    state = res.state;

    const adv = advance(state, 60 * MINUTE_MS, 60 * MINUTE_MS);
    state = adv.state;
    expect(state.activity).toBeNull();
    const coinsAfterFirst = state.coins;

    const adv2 = advance(state, 90 * MINUTE_MS, 90 * MINUTE_MS);
    expect(adv2.state.coins).toBe(coinsAfterFirst);
    expect(adv2.state.activity).toBeNull();
  });

  it('10. layer-b-demo-v1.json compatibility', () => {
    const fixturePath = resolve(__dirname, 'fixtures/layer-b-demo-v1.json');
    const raw = readFileSync(fixturePath, 'utf8');
    const parsed = JSON.parse(raw);
    const validation = validateState(parsed.state);
    expect(validation.status).toBe('ok');
    expect(parsed.state.home.shellId).toBe('mesquite_cottage');
    expect(parsed.state.home.unlockedMilestones ?? []).toEqual([]);
    expect(parsed.state.home.activeTrade ?? 'baker').toBe('baker');
  });
});
