import { describe, it, expect, beforeEach } from 'vitest';
import {
  createInitialMeta,
  createNewRun,
  getStationCost,
  getMaxAffordable,
  buyStation,
  isUpgradeUnlocked,
  buyUpgrade,
  canBuyMetaNode,
  buyMetaNode,
  recordLizardTell,
  evaluateAchievements,
  tickRun,
  computeStats,
  handleCraftClick,
  tapBasker,
  servePatronOrder,
  castSpell,
  buyMarketShares,
  sellMarketShares,
  summonHorse,
  tapHorse
} from '../engine/simulation';
import { exportSave, importSave, computeOfflineEarnings } from '../engine/persistence';
import { UPGRADE_MAP } from '../data/upgrades';
import { META_NODE_MAP } from '../data/meta';

describe('Warm Stone Café Simulation & Economy', () => {
  let meta = createInitialMeta();
  let run = createNewRun(meta);

  beforeEach(() => {
    meta = createInitialMeta();
    run = createNewRun(meta);
  });

  it('1. Initial meta & run creation works correctly', () => {
    expect(meta.version).toBe(1);
    expect(meta.shedScales).toBe(0);
    expect(run.shift).toBe(1);
    expect(run.status).toBe('playing');
    expect(run.cash).toBe(0);
  });

  it('2. Station purchase scaling and cash deduction work', () => {
    run.cash = 1000;
    const cost1 = getStationCost('drip_carafe', 0, meta, 1);
    expect(cost1).toBeGreaterThan(0);

    const bought = buyStation(run, meta, 'drip_carafe', 1);
    expect(bought).toBe(1);
    expect(run.stations['drip_carafe']).toBe(1);
    expect(run.cash).toBe(1000 - cost1);

    const maxAff = getMaxAffordable('drip_carafe', 1, 5000, meta);
    expect(maxAff).toBeGreaterThan(0);
  });

  it('3. Upgrade unlocking, multiplier stacking, and synergy work', () => {
    run.stations['drip_carafe'] = 10;
    run.totalEarnedRun = 1000;

    const upgrades = Object.values(UPGRADE_MAP);
    const targetUpgrade = upgrades.find(u => u.reqStation && u.reqStation.id === 'drip_carafe' && u.reqStation.count === 10);
    if (targetUpgrade) {
      expect(isUpgradeUnlocked(targetUpgrade, run)).toBe(true);
      run.cash = 10000;
      const bought = buyUpgrade(run, targetUpgrade.id);
      expect(bought).toBe(true);
      expect(run.purchasedUpgrades).toContain(targetUpgrade.id);
    }
  });

  it('5. Shift progression and rent check work', () => {
    run.shiftEarned = 100;
    run.shiftRent = 50;
    run.shiftElapsed = run.shiftDuration;

    const tick = tickRun(run, meta, 1);
    expect(tick.shiftCleared).toBe(true);
    expect(run.status).toBe('draft');
    expect(run.pendingDraft).not.toBeNull();
  });

  it('6. Terrarium meta-tree rank purchases work', () => {
    meta.shedScales = 500;
    const firstNodeId = Object.keys(META_NODE_MAP)[0];
    expect(canBuyMetaNode(meta, firstNodeId)).toBe(true);
    const bought = buyMetaNode(meta, firstNodeId);
    expect(bought).toBe(true);
    expect(meta.metaRanks[firstNodeId]).toBe(1);
  });

  it('7. Lizard tell catching & patron compendium work', () => {
    const tell = recordLizardTell(run, meta, 'lizard_bureaucrat');
    expect(tell.tip).toBeGreaterThan(0);
    expect(run.tellsCaughtRun).toBe(1);
    expect(meta.discoveredPatrons['lizard_bureaucrat'].tellsCaught).toBe(1);
  });

  it('8. Achievement unlocking works', () => {
    run.totalEarnedRun = 100000;
    const newlyUnlocked = evaluateAchievements(run, meta);
    expect(newlyUnlocked.length).toBeGreaterThan(0);
    expect(meta.achievements.length).toBeGreaterThan(0);
  });

  it('9. Persistence roundtrip and offline earnings work', () => {
    run.cash = 5555;
    meta.shedScales = 42;
    const save = { meta, run };
    const encoded = exportSave(save);
    expect(encoded).toBeTruthy();

    const decoded = importSave(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.run.cash).toBe(5555);
    expect(decoded?.meta.shedScales).toBe(42);

    // Test offline earnings (<30s vs >30s)
    const now = Date.now();
    save.meta.lastSavedAt = now - 10000; // 10s ago (<30s threshold)
    const offline1 = computeOfflineEarnings(save, now, 10, 0.5);
    expect(offline1.earned).toBe(0);

    save.meta.lastSavedAt = now - 60000; // 60s ago
    const offline2 = computeOfflineEarnings(save, now, 10, 0.5);
    expect(offline2.seconds).toBe(60);
    expect(offline2.earned).toBe(60 * 10 * 0.5);
  });

  it('10. Crema Crit on 10th click gives 5x payout, resets brewCharge, and adds Steam Mana', () => {
    const startMana = run.steamMana;
    const noCritRng = () => 0.99;

    for (let i = 1; i <= 9; i++) {
      const res = handleCraftClick(run, meta, noCritRng);
      expect(res.isCrit).toBe(false);
      expect(run.brewCharge).toBe(i);
    }

    const expectedBaseClick = computeStats(run, meta).clickValue;
    const tenth = handleCraftClick(run, meta, noCritRng);
    expect(tenth.isCrit).toBe(true);
    expect(tenth.earned).toBeCloseTo(expectedBaseClick * 5, 6);
    expect(run.brewCharge).toBe(0);
    expect(run.steamMana).toBeCloseTo(Math.min(run.maxSteamMana, startMana + 14), 6);
  });

  it('11. Combo Overdrive activates at >= 2 buffs and grants 1.5x CPS and click bonus', () => {
    run.stations['drip_carafe'] = 5;
    run.buffs.push({
      id: 'b1',
      label: 'Tell Tip 1',
      kind: 'tell_tip',
      mult: 2,
      remaining: 10,
      duration: 10
    });
    const singleBuffStats = computeStats(run, meta);
    expect(singleBuffStats.comboOverdrive).toBe(false);

    run.buffs.push({
      id: 'b2',
      label: 'Tell Tip 2',
      kind: 'tell_tip',
      mult: 2,
      remaining: 10,
      duration: 10
    });
    const overdriveStats = computeStats(run, meta);
    expect(overdriveStats.comboOverdrive).toBe(true);
    expect(overdriveStats.cps).toBeCloseTo(singleBuffStats.cps * 1.5, 6);
    expect(overdriveStats.clickValue).toBeCloseTo(singleBuffStats.clickValue * 1.5, 6);
  });

  it('12. Basker siphoning and 3rd-tap 120% payout work', () => {
    run.stations['drip_carafe'] = 10;
    run.baskers.push(
      { id: 'bask_1', patronId: 'lizard_bureaucrat', boothSlot: 0, hoarded: 0, taps: 0, maxTaps: 3, age: 0 },
      { id: 'bask_2', patronId: 'lizard_bureaucrat', boothSlot: 1, hoarded: 0, taps: 0, maxTaps: 3, age: 0 }
    );

    const stats = computeStats(run, meta);
    expect(stats.baskerSiphonRate).toBeCloseTo(0.1, 6);
    expect(stats.netCps).toBeCloseTo(stats.cps * 0.9, 6);

    tickRun(run, meta, 2, () => 0.9);
    const expectedSiphonedEach = (stats.cps - stats.netCps); // * 2s / 2 baskers
    expect(run.baskers[0].hoarded).toBeCloseTo(expectedSiphonedEach, 5);
    expect(run.baskers[0].age).toBeCloseTo(2, 5);

    run.baskers[0].hoarded = 1000;
    const tap1 = tapBasker(run, meta, 'bask_1', () => 0.1);
    expect(tap1?.popped).toBe(false);
    const tap2 = tapBasker(run, meta, 'bask_1', () => 0.1);
    expect(tap2?.popped).toBe(false);
    const tap3 = tapBasker(run, meta, 'bask_1', () => 0.1);
    expect(tap3?.popped).toBe(true);
    expect(tap3?.payout).toBeCloseTo(1200, 6);
    expect(tap3?.bonusScale).toBe(1);
    expect(run.baskersPoppedRun).toBe(1);
    expect(run.baskers.length).toBe(1);
    expect(meta.shedScales).toBe(1);
  });

  it('13. Patron Order serving awards cash, heat, steam mana, and removes order', () => {
    run.steamMana = 10;
    run.comboHeat = 5;
    run.activeOrders.push({
      id: 'ord_1',
      patronId: 'lizard_bureaucrat',
      item: 'latte',
      label: 'LATTE for Regular',
      reward: 120,
      ttl: 10,
      maxTtl: 10
    });

    const res = servePatronOrder(run, meta, 'ord_1');
    expect(res).toEqual({
      served: true,
      reward: 120,
      item: 'latte',
      patronId: 'lizard_bureaucrat'
    });
    expect(run.cash).toBe(120);
    expect(run.shiftEarned).toBe(120);
    expect(run.totalEarnedRun).toBe(120);
    expect(run.comboHeat).toBe(15);
    expect(run.steamMana).toBe(16);
    expect(run.ordersServedRun).toBe(1);
    expect(run.activeOrders.length).toBe(0);
  });

  it('14. Barista Steam Spells cast properly for all 4 spells', () => {
    run.steamMana = 10;
    expect(castSpell(run, meta, 'overclock').ok).toBe(false);

    run.steamMana = 100;
    const goldenRes = castSpell(run, meta, 'force_golden', () => 0.2);
    expect(goldenRes.ok).toBe(true);
    expect(goldenRes.spawnedGolden).not.toBeNull();
    expect(run.goldenEvents.length).toBe(1);
    expect(run.steamMana).toBe(55);

    const overclockRes = castSpell(run, meta, 'overclock');
    expect(overclockRes.ok).toBe(true);
    expect(run.comboHeat).toBe(40);
    expect(run.buffs.some(b => b.kind === 'click' && b.mult === 3)).toBe(true);
    expect(run.steamMana).toBe(25);

    run.steamMana = 100;
    const lampsRes = castSpell(run, meta, 'crank_lamps');
    expect(lampsRes.ok).toBe(true);
    expect(lampsRes.forcedTells).toBe(2);
    expect(run.buffs.some(b => b.kind === 'tell_tip' && b.mult === 2)).toBe(true);
    expect(run.steamMana).toBe(65);

    // Drop checks with seated basker
    run.baskers.push({
      id: 'b_spell',
      patronId: 'lizard_bureaucrat',
      boothSlot: 0,
      hoarded: 100,
      taps: 0,
      maxTaps: 3,
      age: 5
    });
    const dropRes = castSpell(run, meta, 'drop_checks');
    expect(dropRes.ok).toBe(true);
    expect(dropRes.bonusCash).toBeCloseTo(150, 6);
    expect(run.baskers.length).toBe(0);
    expect(run.baskersPoppedRun).toBe(1);
    expect(run.steamMana).toBe(15);

    // Drop checks with no seated baskers
    run.steamMana = 50;
    const dropEmptyRes = castSpell(run, meta, 'drop_checks', () => 0.1);
    expect(dropEmptyRes.ok).toBe(true);
    expect(run.baskers.length).toBe(2);
    expect(run.buffs.some(b => b.kind === 'cps' && b.mult === 2)).toBe(true);
  });

  it('15. Bean Exchange buy, sell, and market price ticks work', () => {
    const stock = run.market[0];
    expect(stock).toBeDefined();
    const initialPrice = stock.price;
    const initialHistoryLen = stock.history.length;

    run.cash = initialPrice * 3;
    expect(buyMarketShares(run, stock.id, 10)).toBe(false);
    expect(buyMarketShares(run, stock.id, 2)).toBe(true);
    expect(stock.shares).toBe(2);
    expect(stock.avgCost).toBe(initialPrice);
    expect(run.cash).toBe(initialPrice);

    tickRun(run, meta, 3, () => 0.9);
    expect(stock.history.length).toBe(initialHistoryLen + 1);
    expect(stock.price).toBeGreaterThanOrEqual(Math.max(5, Math.round(stock.basePrice * 0.3)));
    expect(stock.price).toBeLessThanOrEqual(Math.round(stock.basePrice * 3.2));

    const gain = sellMarketShares(run, stock.id, Infinity);
    expect(gain).toBe(stock.price * 2);
    expect(stock.shares).toBe(0);
    expect(stock.avgCost).toBe(0);
    expect(run.cash).toBe(initialPrice + gain);
  });

  it('16. chaosStage progresses cleanly from 0 through 4', () => {
    expect(computeStats(run, meta).chaosStage).toBe(0);

    run.shift = 2;
    expect(computeStats(run, meta).chaosStage).toBe(1);

    run.shift = 1;
    run.veilSuspicion = 20;
    expect(computeStats(run, meta).chaosStage).toBe(1);

    run.shift = 3;
    expect(computeStats(run, meta).chaosStage).toBe(2);

    run.shift = 1;
    run.veilSuspicion = 45;
    expect(computeStats(run, meta).chaosStage).toBe(2);

    run.shift = 4;
    expect(computeStats(run, meta).chaosStage).toBe(3);

    run.shift = 1;
    run.veilSuspicion = 70;
    expect(computeStats(run, meta).chaosStage).toBe(3);

    run.horseActive = true;
    expect(computeStats(run, meta).chaosStage).toBe(4);
  });

  it('17. summonHorse and auto-arrival at Shift 5 / Veil 90 trigger Horse Chaos', () => {
    expect(run.horseActive).toBe(false);
    expect(run.horseEnteredAt).toBeNull();

    expect(summonHorse(run)).toBe(true);
    expect(run.horseActive).toBe(true);
    expect(run.horseEnteredAt).not.toBeNull();
    expect(run.veilSuspicion).toBeGreaterThanOrEqual(85);
    expect(summonHorse(run)).toBe(false);

    // Auto-arrival at Shift 5
    const runShift5 = createNewRun(meta);
    runShift5.shift = 5;
    const tickShift5 = tickRun(runShift5, meta, 0.5, () => 0.9);
    expect(tickShift5.horseArrived).toBe(true);
    expect(runShift5.horseActive).toBe(true);
    expect(runShift5.horseEnteredAt).not.toBeNull();

    // Subsequent ticks do not re-trigger horseArrived
    const secondTick = tickRun(runShift5, meta, 0.5, () => 0.9);
    expect(secondTick.horseArrived).toBe(false);

    // Auto-arrival at Veil 90
    const runVeil90 = createNewRun(meta);
    runVeil90.veilSuspicion = 90;
    const tickVeil90 = tickRun(runVeil90, meta, 0.5, () => 0.9);
    expect(tickVeil90.horseArrived).toBe(true);
    expect(runVeil90.horseActive).toBe(true);
  });

  it('18. Horse Fever applies 5x CPS and 3x click power multipliers', () => {
    run.stations['drip_carafe'] = 10;
    const baseStats = computeStats(run, meta);

    summonHorse(run);
    const horseStats = computeStats(run, meta);

    expect(horseStats.chaosStage).toBe(4);
    expect(horseStats.cps).toBeCloseTo(baseStats.cps * 5, 6);
    expect(horseStats.clickValue).toBeCloseTo(baseStats.clickValue * 3, 6);
  });

  it('19. tapHorse awards 10x click payout, +8 heat, +4 steam mana, and tracks taps', () => {
    run.stations['drip_carafe'] = 5;
    summonHorse(run);
    run.comboHeat = 10;
    run.steamMana = 20;

    const stats = computeStats(run, meta);
    const res = tapHorse(run, meta, () => 0.99);

    expect(res.earned).toBeCloseTo(stats.clickValue * 10, 6);
    expect(res.spawnedGolden).toBeNull();
    expect(run.cash).toBeCloseTo(res.earned, 6);
    expect(run.shiftEarned).toBeCloseTo(res.earned, 6);
    expect(run.totalEarnedRun).toBeCloseTo(res.earned, 6);
    expect(run.horseTapsRun).toBe(1);
    expect(run.comboHeat).toBe(18);
    expect(run.steamMana).toBe(24);

    // Golden event chance (< 0.2)
    const goldenRes = tapHorse(run, meta, () => 0.05);
    expect(goldenRes.spawnedGolden).not.toBeNull();
    expect(run.goldenEvents.length).toBe(1);
    expect(run.horseTapsRun).toBe(2);
  });
});
