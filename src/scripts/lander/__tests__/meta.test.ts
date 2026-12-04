import { describe, it, expect } from 'vitest';
import {
  CHASSIS_LIST,
  CHARM_LIST,
  PILOT_RANKS,
  defaultMetaState,
  sanitizeMetaState,
  rankForXp,
  advanceContracts,
  pickRadioChatter,
  recordDiscovery,
  getChassis,
  getCharm,
} from '../meta';
import { findPendingSynergies, UPGRADE_SYNERGIES } from '../scoring';
import { levelConfigFor } from '../levels';

describe('lander meta progression & Breckenridge identity', () => {
  it('provides 4 distinct chassis and 5 charm options with valid defaults', () => {
    expect(CHASSIS_LIST.length).toBe(4);
    expect(CHARM_LIST.length).toBe(5);
    expect(getChassis('unknown').id).toBe('chassis_hearthwood');
    expect(getCharm('unknown').id).toBe('charm_none');
  });

  it('sanitizes corrupt or partial localStorage meta state safely', () => {
    const clean = sanitizeMetaState({
      xp: -50,
      chassis: 'nonexistent',
      ownedChassis: ['chassis_longhorn', 'fake'],
      charm: 'charm_scout',
      ownedCharms: [],
      contracts: [],
    });
    expect(clean.xp).toBe(0);
    expect(clean.chassis).toBe('chassis_hearthwood');
    expect(clean.ownedChassis).toContain('chassis_hearthwood');
    expect(clean.ownedChassis).toContain('chassis_longhorn');
    expect(clean.charm).toBe('charm_none'); // not owned
    expect(clean.contracts.length).toBe(3);
  });

  it('computes pilot ranks and XP progress monotonically up to max rank', () => {
    const r0 = rankForXp(0);
    expect(r0.current.level).toBe(1);
    expect(r0.next?.level).toBe(2);
    expect(r0.progress).toBe(0);

    const rMax = rankForXp(99999);
    expect(rMax.current.level).toBe(PILOT_RANKS.length);
    expect(rMax.next).toBeNull();
    expect(rMax.progress).toBe(1);
  });

  it('advances and auto-rotates contracts on completion', () => {
    const meta = defaultMetaState();
    const initialIds = meta.contracts.map((c) => c.id);
    // Initial contract 0 is c_land3 (target 3 landings)
    const done1 = advanceContracts(meta, { landings: 2 });
    expect(done1.length).toBe(0);
    expect(meta.contracts[0].progress).toBe(2);

    const done2 = advanceContracts(meta, { landings: 1 });
    expect(done2.length).toBe(1);
    expect(done2[0].id).toBe(initialIds[0]);
    expect(meta.completedContracts).toBe(1);
    expect(meta.contracts[0].id).not.toBe(initialIds[0]);
    expect(meta.contracts[0].progress).toBe(0);
  });

  it('records upgrade and synergy discoveries without duplicates', () => {
    const meta = defaultMetaState();
    expect(recordDiscovery(meta, 'spaghetti_engine', ['carb_overload'])).toBe(true);
    expect(recordDiscovery(meta, 'spaghetti_engine', ['carb_overload'])).toBe(false);
    expect(meta.discoveredUpgrades).toEqual(['spaghetti_engine']);
    expect(meta.discoveredSynergies).toEqual(['carb_overload']);
  });

  it('detects pending synergies for upgrade picker badges across all 10 synergies', () => {
    expect(UPGRADE_SYNERGIES.length).toBe(10);
    const pending = findPendingSynergies(['jalapeno_injectors'], 'overdrive_core', new Set());
    expect(pending.map((s) => s.id)).toContain('tex_mex_afterburner');
    // Already unlocked synergies are not re-badged
    const none = findPendingSynergies(['jalapeno_injectors'], 'overdrive_core', new Set(['tex_mex_afterburner']));
    expect(none.length).toBe(0);
  });

  it('returns charm-aware Breckenridge CAPCOM radio chatter', () => {
    const cfg = levelConfigFor(0, 'pilot');
    expect(pickRadioChatter('s_rank', 'charm_scout', cfg, 0)).toContain('SCOUT');
    expect(pickRadioChatter('crash', 'charm_theo', cfg, 0)).toContain('THEO');
    expect(pickRadioChatter('intro', 'charm_none', cfg, 0)).toContain('BRECKENRIDGE CAPCOM');
  });
});
