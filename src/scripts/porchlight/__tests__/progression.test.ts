import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateState } from '../save/validate';
import { apply, createInitialState } from '../sim/engine';
import {
  COZY_RANKS,
  addCozyXp,
  createInitialProgression,
  isShellUnlocked,
  isShopItemUnlocked,
  levelForXp,
  nextLevelInfo,
  requiredLevelForShell,
  requiredLevelForShopItem,
} from '../sim/progression';
import { WISHES, matchGoalForCommand, rotateGoal } from '../sim/wishes';

describe('porchlight progression', () => {
  it('1. COZY_RANKS has 8 ranks ascending from minXp: 0 (Lv 1) to minXp: 900 (Lv 8)', () => {
    expect(COZY_RANKS).toHaveLength(8);
    expect(COZY_RANKS[0].minXp).toBe(0);
    expect(COZY_RANKS[0].level).toBe(1);
    expect(COZY_RANKS[7].minXp).toBe(900);
    expect(COZY_RANKS[7].level).toBe(8);
    for (let i = 1; i < COZY_RANKS.length; i++) {
      expect(COZY_RANKS[i].minXp).toBeGreaterThan(COZY_RANKS[i - 1].minXp);
      expect(COZY_RANKS[i].level).toBe(COZY_RANKS[i - 1].level + 1);
    }
  });

  it('2. levelForXp and nextLevelInfo compute exact thresholds and progress in [0, 1]', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(39)).toBe(1);
    expect(levelForXp(40)).toBe(2);
    expect(levelForXp(99)).toBe(2);
    expect(levelForXp(100)).toBe(3);

    const info = nextLevelInfo(70); // between Lv 2 (40) and Lv 3 (100)
    expect(info.level).toBe(2);
    expect(info.rank.level).toBe(2);
    expect(info.nextRank?.level).toBe(3);
    expect(info.xpIntoLevel).toBe(30);
    expect(info.xpNeededForNext).toBe(60);
    expect(info.progress).toBe(0.5);

    const maxInfo = nextLevelInfo(1000);
    expect(maxInfo.progress).toBe(1);
    expect(maxInfo.nextRank).toBeNull();
  });

  it('3. addCozyXp emits every crossed rank when jumping from 0 to 120 XP (Lv 1 -> Lv 3: returns [Lv 2, Lv 3])', () => {
    const p = createInitialProgression();
    const result = addCozyXp(p, 120);
    expect(result.next.level).toBe(3);
    expect(result.next.xp).toBe(120);
    expect(result.leveledUp).toHaveLength(2);
    expect(result.leveledUp[0].level).toBe(2);
    expect(result.leveledUp[1].level).toBe(3);
  });

  it('4. isShopItemUnlocked and isShellUnlocked honor level gates while never locking already-owned items or the players current shell', () => {
    const state = createInitialState();
    state.home.life.progression.level = 1;

    // porch_set requires Lv 5
    expect(requiredLevelForShopItem('porch_set')).toBe(5);
    expect(isShopItemUnlocked(state, 'porch_set')).toBe(false);

    // If player owns it, unlocked even at Lv 1
    state.home.inventory.push({
      id: 'test-porch-set',
      catalogId: 'porch_set',
      color: '#8f625c',
      label: 'Porch Set',
      source: 'shop',
    });
    expect(isShopItemUnlocked(state, 'porch_set')).toBe(true);

    // creekside_cabin requires Lv 5
    expect(requiredLevelForShell('creekside_cabin')).toBe(5);
    expect(isShellUnlocked(state, 'creekside_cabin')).toBe(false);

    // If player's current shell is creekside_cabin, unlocked even at Lv 1
    state.home.shellId = 'creekside_cabin';
    expect(isShellUnlocked(state, 'creekside_cabin')).toBe(true);
  });

  it('5. eat_free_toast keeps pure §6 coin count unchanged (30 coins), marks toast inside home.life.readyGoals, and emits goal_ready', () => {
    const state = createInitialState();
    const initialCoins = state.coins;
    const res = apply(state, {
      type: 'eat_free_toast',
      actionId: 'toast-1',
      expectedRevision: state.header.revision,
      now: 1000,
    });
    expect(res.ok).toBe(true);
    expect(res.state.coins).toBe(initialCoins);
    expect(res.state.home.life.readyGoals).toContain('toast');
    expect(res.events.some((e) => e.type === 'goal_ready')).toBe(true);
  });

  it('6. claim_goal for ready toast awards +WISHES.toast.coins, +WISHES.toast.xp Cozy XP, increments completedGoals, rotates the slot cleanly with zero duplicates among the 3 activeGoals, and emits goal_completed', () => {
    const state = createInitialState();
    // First make toast ready
    let res = apply(state, {
      type: 'eat_free_toast',
      actionId: 'toast-1',
      expectedRevision: state.header.revision,
      now: 1000,
    });
    const coinsBefore = res.state.coins;
    const xpBefore = res.state.home.life.progression.xp;
    const completedBefore = res.state.home.life.progression.completedGoals;

    res = apply(res.state, {
      type: 'claim_goal',
      goalId: 'toast',
      actionId: 'claim-toast-1',
      expectedRevision: res.state.header.revision,
      now: 2000,
    });
    expect(res.ok).toBe(true);
    expect(res.state.coins).toBe(coinsBefore + WISHES.toast.coins);
    expect(res.state.home.life.progression.xp).toBe(xpBefore + WISHES.toast.xp);
    expect(res.state.home.life.progression.completedGoals).toBe(completedBefore + 1);
    expect(res.state.home.life.readyGoals).not.toContain('toast');
    expect(res.state.home.life.activeGoals).toHaveLength(3);
    const uniqueActive = new Set(res.state.home.life.activeGoals);
    expect(uniqueActive.size).toBe(3);
    expect(res.events.some((e) => e.type === 'goal_completed')).toBe(true);
  });

  it('7. Claiming a goal that is NOT ready rejects cleanly with ok: false', () => {
    const state = createInitialState();
    const res = apply(state, {
      type: 'claim_goal',
      goalId: 'toast',
      actionId: 'eat_free_toast',
      expectedRevision: state.header.revision,
      now: 1000,
    });
    expect(res.ok).toBe(false);
  });

  it('8. layer-b-demo-v1.json (raw.state ?? raw) validates with status ok and receives default progression (Lv 1, xp: 0) and 3 activeGoals', () => {
    const fixturePath = resolve(__dirname, './fixtures/layer-b-demo-v1.json');
    const rawContent = readFileSync(fixturePath, 'utf8');
    const raw = JSON.parse(rawContent);
    const candidate = raw.state ?? raw;
    const validation = validateState(candidate);
    expect(validation.status).toBe('ok');
    const targetState = validation.status === 'ok' ? validation.state : candidate;
    expect(targetState.home.life.progression.level).toBe(1);
    expect(targetState.home.life.progression.xp).toBe(0);
    expect(targetState.home.life.activeGoals).toHaveLength(3);
  });
});
