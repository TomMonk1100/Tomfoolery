import type {
  ChaosStage,
  StationId,
  UpgradeDef,
  RunState,
  MetaState,
  ComputedStats,
  GoldenEvent,
  GoldenEventType,
  AchievementDef,
  BaskerEntity,
  PatronOrder,
  SpellId
} from '../types';
import { STATIONS, STATION_MAP } from '../data/stations';
import { UPGRADES, UPGRADE_MAP } from '../data/upgrades';
import { PERKS, PERK_MAP } from '../data/perks';
import { BOSSES, BOSS_MAP } from '../data/bosses';
import { META_NODES, META_NODE_MAP } from '../data/meta';
import { ACHIEVEMENTS } from '../data/achievements';
import { SPELL_MAP, createInitialMarket } from '../data/spells';
import { PATRONS } from '../data/patrons';

const GOLDEN_EVENT_LABELS: Record<GoldenEventType, string> = {
  golden_croissant: 'Golden Croissant!',
  rush_order: 'Rush Order!',
  lucky_tip: 'Lucky Tip!',
  veil_slip: 'Veil Slip!'
};


export function getMetaRank(meta: MetaState, nodeId: string): number {
  return meta.metaRanks[nodeId] || 0;
}

export function getMetaEffect(meta: MetaState, effectKey: string): number {
  let total = 0;
  for (const node of META_NODES) {
    if (node.effectKey === effectKey) {
      const rank = getMetaRank(meta, node.id);
      total += rank * node.valuePerRank;
    }
  }
  return total;
}

export function createInitialMeta(): MetaState {
  const metaRanks: Record<string, number> = {};
  for (const node of META_NODES) {
    metaRanks[node.id] = 0;
  }
  return {
    version: 1,
    shedScales: 0,
    lifetimeScales: 0,
    lifetimeEarned: 0,
    totalRuns: 0,
    bestShift: 0,
    totalClicks: 0,
    totalTellsCaught: 0,
    metaRanks,
    achievements: [],
    discoveredPatrons: {},
    thermalLensUnlocked: false,
    thermalLensActive: false,
    muted: false,
    buyMode: 1,
    lastSavedAt: Date.now()
  };
}

export function computeShiftRent(
  shift: number,
  meta: MetaState,
  perks: string[],
  bossId: string | null
): number {
  let baseRent = 45 * Math.pow(1.85, Math.max(0, shift - 1));
  if (shift === 1) baseRent = 45;
  const rentDiscount = getMetaEffect(meta, 'rent_discount'); // e.g. percentage or flat reduction
  baseRent *= Math.max(0.1, 1 - rentDiscount);

  let rentMult = 1;
  for (const pId of perks) {
    const perk = PERK_MAP[pId];
    if (perk && perk.effects.rentMult) {
      rentMult *= perk.effects.rentMult;
    }
  }
  baseRent *= rentMult;

  if (bossId) {
    const boss = BOSS_MAP[bossId];
    if (boss) {
      baseRent *= boss.quotaMult;
    }
  }

  return Math.max(10, Math.floor(baseRent));
}

export function createNewRun(meta: MetaState, runId?: number): RunState {
  const stations = {} as Record<StationId, number>;
  for (const s of STATIONS) {
    stations[s.id] = 0;
  }
  const freeStartCarafe = getMetaEffect(meta, 'free_start_carafe') > 0;
  if (freeStartCarafe) {
    stations['drip_carafe'] = 1;
    stations['panini_press'] = 1;
  }

  const startCash = getMetaEffect(meta, 'start_cash');
  const draftRerolls = getMetaEffect(meta, 'draft_rerolls');

  return {
    runId: runId || Date.now(),
    cash: startCash,
    totalEarnedRun: 0,
    clicksRun: 0,
    shift: 1,
    shiftElapsed: 0,
    shiftDuration: 55,
    shiftEarned: 0,
    shiftRent: computeShiftRent(1, meta, [], null),
    activeBossId: null,
    comboHeat: 0,
    comboStreak: 0,
    veilSuspicion: 0,
    stations,
    purchasedUpgrades: [],
    activePerks: [],
    pendingDraft: null,
    rerollsLeft: 1 + Math.floor(draftRerolls),
    banishedPerks: [],
    buffs: [],
    goldenEvents: [],
    goldenCooldown: 25,
    tellsCaughtRun: 0,
    status: 'playing',
    endReason: null,
    lastScalePreview: 0,
    brewCharge: 0,
    steamMana: 35,
    maxSteamMana: 100,
    baskers: [],
    baskerCooldown: 24,
    activeOrders: [],
    orderCooldown: 6,
    ordersServedRun: 0,
    baskersPoppedRun: 0,
    market: createInitialMarket(),
    marketTickAccum: 0,
    horseActive: false,
    horseEnteredAt: null,
    horseTapsRun: 0
  };
}

export function getStationCost(
  id: StationId,
  owned: number,
  meta: MetaState,
  count: number = 1
): number {
  const def = STATION_MAP[id];
  if (!def) return 0;
  let totalCost = 0;
  let currentOwned = owned;
  const discount = getMetaEffect(meta, 'station_discount'); // e.g. 0.05 per rank

  for (let i = 0; i < count; i++) {
    let cost = def.baseCost * Math.pow(def.costScale, currentOwned);
    cost *= Math.max(0.1, 1 - discount);
    totalCost += cost;
    currentOwned++;
  }
  return Math.floor(totalCost);
}

export function getMaxAffordable(
  id: StationId,
  owned: number,
  cash: number,
  meta: MetaState
): number {
  let low = 0;
  let high = 500;
  let max = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const cost = getStationCost(id, owned, meta, mid);
    if (cost <= cash) {
      max = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return max;
}

export function computeStats(run: RunState, meta: MetaState): ComputedStats {
  const stationCps = {} as Record<StationId, number>;
  let totalCps = 0;

  const roastMastery = getMetaEffect(meta, 'roast_mastery');
  const globalCpsMult = getMetaEffect(meta, 'global_cps_mult');
  const cremaBoost = getMetaEffect(meta, 'crema_boost');

  let perkCpsMult = 1;
  let perkClickMult = 1;
  let perkPatronBonus = 0;
  let flatClickBonus = 0;

  for (const pId of run.activePerks) {
    const perk = PERK_MAP[pId];
    if (perk) {
      if (perk.effects.globalCpsMult) perkCpsMult *= perk.effects.globalCpsMult;
      if (perk.effects.clickMult) perkClickMult *= perk.effects.clickMult;
      if (perk.effects.patronCapBonus) perkPatronBonus += perk.effects.patronCapBonus;
    }
  }

  // Calculate base station multipliers from upgrades
  const stationMults: Record<StationId, number> = {} as Record<StationId, number>;
  for (const s of STATIONS) {
    stationMults[s.id] = 1;
  }

  for (const uId of run.purchasedUpgrades) {
    const up = UPGRADE_MAP[uId];
    if (up) {
      if (up.kind === 'station' && up.targetStation && up.multiplier) {
        stationMults[up.targetStation] *= up.multiplier;
      }
      if (up.kind === 'click') {
        if (up.multiplier) perkClickMult *= up.multiplier;
        if (up.flatBonus) flatClickBonus += up.flatBonus;
      }
    }
  }

  // Synergy upgrades
  for (const uId of run.purchasedUpgrades) {
    const up = UPGRADE_MAP[uId];
    if (up && up.kind === 'synergy' && up.targetStation && up.synergySource && up.multiplier) {
      const sourceOwned = run.stations[up.synergySource] || 0;
      stationMults[up.targetStation] += sourceOwned * up.multiplier;
    }
  }

  const cremaMult = 1 + meta.achievements.length * (0.025 + cremaBoost);
  const heatMult = 1 + run.comboHeat * (0.01 + 0.002 * getMetaEffect(meta, 'heat_retention'));

  let bossCpsMult = 1;
  let bossClickMult = 1;
  if (run.activeBossId) {
    const boss = BOSS_MAP[run.activeBossId];
    if (boss) {
      bossCpsMult = boss.cpsMult;
      bossClickMult = boss.clickMult;
    }
  }

  let buffCpsMult = 1;
  let buffClickMult = 1;
  let veilSlipActive = false;
  for (const buff of run.buffs) {
    if (buff.kind === 'cps') buffCpsMult *= buff.mult;
    if (buff.kind === 'click') buffClickMult *= buff.mult;
    if (buff.kind === 'veil_slip') {
      veilSlipActive = true;
      buffCpsMult *= buff.mult;
    }
  }

  for (const s of STATIONS) {
    const owned = run.stations[s.id] || 0;
    let base = s.baseCps * owned * stationMults[s.id];
    if (s.category === 'coffee' || s.category === 'sandwich') {
      base *= (1 + roastMastery);
    }
    const perkStationMult = run.activePerks.reduce((acc, pId) => {
      const p = PERK_MAP[pId];
      return acc * (p?.effects.stationMult?.[s.id] || 1);
    }, 1);

    base *= perkStationMult;
    stationCps[s.id] = base;
    totalCps += base;
  }

  totalCps *= cremaMult * heatMult * perkCpsMult * bossCpsMult * buffCpsMult * (1 + globalCpsMult);

  const clickMetaMult = getMetaEffect(meta, 'click_mult');
  let clickValue = (1 + flatClickBonus) * perkClickMult * bossClickMult * buffClickMult * (1 + clickMetaMult);
  const minClickFromCps = 0.03 * totalCps;
  clickValue = Math.max(clickValue, minClickFromCps) * heatMult;

  const patronCap = Math.min(
    12,
    4 +
      Math.floor((run.stations['sunlamp_booth'] || 0) / 2) +
      Math.floor((run.stations['terrarium_patio'] || 0) / 2) +
      perkPatronBonus +
      Math.floor(getMetaEffect(meta, 'patron_cap'))
  );

  const comboOverdrive = run.buffs.length >= 2;
  if (comboOverdrive) {
    totalCps *= 1.5;
  }

  let chaosStage: ChaosStage = 0;
  if (run.horseActive) {
    chaosStage = 4;
  } else if (run.shift >= 4 || run.veilSuspicion >= 70) {
    chaosStage = 3;
  } else if (run.shift >= 3 || run.veilSuspicion >= 45) {
    chaosStage = 2;
  } else if (run.shift >= 2 || run.veilSuspicion >= 20) {
    chaosStage = 1;
  }

  if (run.horseActive) {
    totalCps *= 5;
  }

  const baskerSiphonRate = Math.min(0.4, (run.baskers?.length || 0) * 0.05);
  const netCps = totalCps * (1 - baskerSiphonRate);

  let finalClickVal = (comboOverdrive ? clickValue * 1.5 : clickValue);
  if (run.horseActive) {
    finalClickVal *= 3;
  }

  return {
    cps: totalCps,
    clickValue: finalClickVal,
    stationCps,
    cremaMult,
    heatMult,
    perkCpsMult,
    buffCpsMult,
    buffClickMult,
    veilSlipActive,
    patronCap,
    comboOverdrive,
    baskerSiphonRate,
    netCps,
    chaosStage
  };
}

export function handleCraftClick(
  run: RunState,
  meta: MetaState,
  rng?: () => number
): { earned: number; spawnedShard: boolean; isCrit: boolean } {
  run.brewCharge = (run.brewCharge || 0) + 1;
  const randCrit = rng ? rng() : Math.random();
  let isCrit = false;
  if (run.brewCharge >= 10 || randCrit < 0.10) {
    run.brewCharge = 0;
    isCrit = true;
  }

  run.steamMana = Math.min(run.maxSteamMana, (run.steamMana || 0) + 1.4);

  const stats = computeStats(run, meta);
  let earned = stats.clickValue;
  if (isCrit) {
    earned *= 5;
  }

  run.cash += earned;
  run.totalEarnedRun += earned;
  run.shiftEarned += earned;
  meta.lifetimeEarned += earned;
  run.clicksRun++;
  meta.totalClicks++;

  run.comboHeat = Math.min(100, run.comboHeat + 3);
  run.comboStreak++;

  let spawnedShard = false;
  const rand = rng ? rng() : Math.random();
  if (rand < 0.05) {
    spawnedShard = true;
  }

  return { earned, spawnedShard, isCrit };
}

export function buyStation(
  run: RunState,
  meta: MetaState,
  id: StationId,
  mode: 1 | 10 | 'max'
): number {
  const owned = run.stations[id] || 0;
  let count = 1;
  if (mode === 10) count = 10;
  if (mode === 'max') {
    count = getMaxAffordable(id, owned, run.cash, meta);
  }
  if (count <= 0) return 0;

  const cost = getStationCost(id, owned, meta, count);
  if (run.cash < cost) return 0;

  run.cash -= cost;
  run.stations[id] = owned + count;
  return count;
}

export function isUpgradeUnlocked(upgrade: UpgradeDef, run: RunState): boolean {
  if (run.purchasedUpgrades.includes(upgrade.id)) return false;
  if (upgrade.reqTotalEarned && run.totalEarnedRun < upgrade.reqTotalEarned) return false;
  if (upgrade.reqStation) {
    const owned = run.stations[upgrade.reqStation.id] || 0;
    if (owned < upgrade.reqStation.count) return false;
  }
  if (upgrade.reqVeil && run.veilSuspicion < upgrade.reqVeil) return false;
  return true;
}

export function getAvailableUpgrades(run: RunState): UpgradeDef[] {
  return UPGRADES.filter(u => isUpgradeUnlocked(u, run));
}

export function buyUpgrade(run: RunState, id: string): boolean {
  const up = UPGRADE_MAP[id];
  if (!up || run.purchasedUpgrades.includes(id)) return false;
  if (run.cash < up.cost) return false;

  run.cash -= up.cost;
  run.purchasedUpgrades.push(id);
  return true;
}

export function previewScales(run: RunState, meta: MetaState): number {
  const base = Math.floor(Math.sqrt(run.totalEarnedRun / 500) + run.shift * 2 + run.tellsCaughtRun * 3);
  const scaleMult = 1 + getMetaEffect(meta, 'scale_mult');
  return Math.max(1, Math.floor(base * scaleMult));
}

export function tickRun(
  run: RunState,
  meta: MetaState,
  dt: number,
  rng?: () => number
): { shiftCleared: boolean; runEnded: boolean; spawnedGolden: GoldenEvent | null; horseArrived: boolean } {
  if (run.status !== 'playing') {
    return { shiftCleared: false, runEnded: false, spawnedGolden: null, horseArrived: false };
  }

  const stats = computeStats(run, meta);
  const netEarned = stats.netCps * dt;
  run.cash += netEarned;
  run.totalEarnedRun += netEarned;
  run.shiftEarned += netEarned;
  meta.lifetimeEarned += netEarned;

  const siphonedTotal = (stats.cps - stats.netCps) * dt;
  if (run.baskers && run.baskers.length > 0 && siphonedTotal > 0) {
    const perBasker = siphonedTotal / run.baskers.length;
    for (const b of run.baskers) {
      b.hoarded += perBasker;
      b.age += dt;
    }
  }

  run.steamMana = Math.min(run.maxSteamMana, (run.steamMana ?? 100) + (run.horseActive ? 5.6 : 2.8) * dt);

  // Basker spawning logic
  run.baskerCooldown = (run.baskerCooldown ?? 24) - dt;
  if (run.baskerCooldown <= 0 && run.baskers.length < 5 && stats.cps >= 0.4) {
    const randCooldown = 24 + (rng ? rng() * 14 : Math.random() * 14);
    run.baskerCooldown = randCooldown;
    const occupiedSlots = new Set(run.baskers.map(b => b.boothSlot));
    const freeSlots: number[] = [];
    for (let i = 0; i <= 4; i++) {
      if (!occupiedSlots.has(i)) freeSlots.push(i);
    }
    if (freeSlots.length > 0) {
      const slot = freeSlots[Math.floor((rng ? rng() : Math.random()) * freeSlots.length)];
      const patron = PATRONS[Math.floor((rng ? rng() : Math.random()) * PATRONS.length)];
      run.baskers.push({
        id: 'basker_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        patronId: patron.id,
        boothSlot: slot,
        hoarded: 0,
        taps: 0,
        maxTaps: 3,
        age: 0
      });
    }
  }

  // Patron Orders spawning logic
  run.orderCooldown = (run.orderCooldown ?? 6) - dt;
  if (run.orderCooldown <= 0 && (run.activeOrders?.length || 0) < 2) {
    run.orderCooldown = 8 + (rng ? rng() * 6 : Math.random() * 6);
    const items: Array<'latte' | 'panini' | 'brioche' | 'sunlatte'> = ['latte', 'panini', 'brioche', 'sunlatte'];
    const item = items[Math.floor((rng ? rng() : Math.random()) * items.length)];
    const patron = PATRONS[Math.floor((rng ? rng() : Math.random()) * PATRONS.length)];
    const reward = Math.max(18, stats.clickValue * 10 + stats.cps * 6);
    run.activeOrders.push({
      id: 'order_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      patronId: patron.id,
      item,
      label: `${item.toUpperCase()} for ${patron.name}`,
      reward,
      ttl: 12,
      maxTtl: 12
    });
  }

  // Decay order TTL
  if (run.activeOrders) {
    run.activeOrders = run.activeOrders
      .map(o => ({ ...o, ttl: o.ttl - dt }))
      .filter(o => o.ttl > 0);
  }

  // Market tick logic
  run.marketTickAccum = (run.marketTickAccum || 0) + dt * (run.horseActive ? 1.8 : 1);
  if (run.marketTickAccum >= 3 && run.market) {
    run.marketTickAccum -= 3;
    for (const stock of run.market) {
      const randWalk = (rng ? rng() - 0.5 : Math.random() - 0.5) * 2;
      stock.trend += randWalk * 0.1;
      stock.trend = Math.max(-0.5, Math.min(0.5, stock.trend));
      
      let delta = (stock.basePrice - stock.price) * 0.05 + stock.trend + (rng ? rng() - 0.5 : Math.random() - 0.5) * (stock.basePrice * 0.05);
      if ((rng ? rng() : Math.random()) < 0.08) {
        const sign = (rng ? rng() : Math.random()) > 0.5 ? 1 : -1;
        delta += sign * (stock.basePrice * 0.2);
      }
      stock.price = Math.round(stock.price + delta);
      const minP = Math.max(5, Math.round(stock.basePrice * 0.3));
      const maxP = Math.round(stock.basePrice * 3.2);
      stock.price = Math.max(minP, Math.min(maxP, stock.price));

      if (!stock.history) stock.history = [];
      stock.history.push(stock.price);
      if (stock.history.length > 20) {
        stock.history.shift();
      }
    }
  }

  run.shiftElapsed += dt;
  run.comboHeat = Math.max(0, run.comboHeat - dt * 2);
  run.goldenCooldown -= dt;

  // Update buffs
  run.buffs = run.buffs
    .map(b => ({ ...b, remaining: b.remaining - dt }))
    .filter(b => b.remaining > 0);

  // Update golden events TTL
  run.goldenEvents = run.goldenEvents
    .map(g => ({ ...g, ttl: g.ttl - dt }))
    .filter(g => g.ttl > 0);

  let spawnedGolden: GoldenEvent | null = null;
  const goldenFreqMult = getMetaEffect(meta, 'golden_freq_mult');
  let targetCooldown = Math.max(10, 30 / (1 + goldenFreqMult));
  if (run.horseActive) {
    targetCooldown /= 2.5;
  }

  if (run.goldenCooldown <= 0) {
    run.goldenCooldown = targetCooldown + (rng ? rng() * 10 : Math.random() * 10);
    const types: GoldenEventType[] = ['golden_croissant', 'rush_order', 'lucky_tip', 'veil_slip'];
    const type = types[Math.floor((rng ? rng() : Math.random()) * types.length)];
    const horseLabels = ['Galloping Croissant!', 'Hoof-Pressed Rush!', 'Equine Tip Jar!', 'Total Veil Collapse!'];
    const label = run.horseActive
      ? horseLabels[Math.floor((rng ? rng() : Math.random()) * horseLabels.length)]
      : GOLDEN_EVENT_LABELS[type];
    const event: GoldenEvent = {
      id: 'golden_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type,
      x: 10 + (rng ? rng() : Math.random()) * 80,
      y: 10 + (rng ? rng() : Math.random()) * 80,
      ttl: 12,
      maxTtl: 12,
      label
    };
    run.goldenEvents.push(event);
    spawnedGolden = event;
  }

  // Suspicion creep
  run.veilSuspicion = Math.min(100, run.veilSuspicion + dt * 0.05);

  let horseArrived = false;
  if (!run.horseActive) {
    const totalStations = Object.values(run.stations).reduce((a, b) => a + b, 0);
    if (run.shift >= 5 || run.veilSuspicion >= 90 || totalStations >= 50) {
      run.horseActive = true;
      run.horseEnteredAt = Date.now();
      horseArrived = true;
    }
  }

  let shiftCleared = false;
  let runEnded = false;

  if (run.shiftElapsed >= run.shiftDuration) {
    if (run.shiftEarned >= run.shiftRent) {
      run.status = 'draft';
      run.pendingDraft = generateDraftChoices(run, meta, rng);
      if (run.shift > meta.bestShift) {
        meta.bestShift = run.shift;
      }
      shiftCleared = true;
    } else {
      run.status = 'ended';
      run.endReason = 'missed_rent';
      runEnded = true;
    }
  }

  return { shiftCleared, runEnded, spawnedGolden, horseArrived };
}

export function generateDraftChoices(
  run: RunState,
  meta: MetaState,
  rng?: () => number
): string[] {
  const count = 3 + Math.floor(getMetaEffect(meta, 'draft_choices'));
  const available = PERKS.filter(
    p => !run.activePerks.includes(p.id) && !run.banishedPerks.includes(p.id)
  );
  const shuffled = [...available].sort(() => ((rng ? rng() : Math.random()) > 0.5 ? 1 : -1));
  return shuffled.slice(0, count).map(p => p.id);
}

export function claimGoldenEvent(
  run: RunState,
  meta: MetaState,
  eventId: string
): { kind: GoldenEventType; message: string; bonusCash: number } | null {
  const index = run.goldenEvents.findIndex(g => g.id === eventId);
  if (index === -1) return null;
  const event = run.goldenEvents[index];
  run.goldenEvents.splice(index, 1);

  let bonusCash = 0;
  let message = 'Claimed!';
  const stats = computeStats(run, meta);

  if (event.type === 'golden_croissant') {
    bonusCash = Math.max(25, stats.cps * 5 + run.shiftRent * 0.15);
    run.cash += bonusCash;
    run.shiftEarned += bonusCash;
    run.totalEarnedRun += bonusCash;
    meta.lifetimeEarned += bonusCash;
    run.buffs.push({
      id: 'frenzy_' + Date.now(),
      label: 'Frenzy (7x CPS)',
      kind: 'cps',
      mult: 7,
      remaining: 33,
      duration: 33
    });
    message = `Golden Croissant Frenzy! +${bonusCash.toFixed(0)}`;
  } else if (event.type === 'rush_order') {
    run.buffs.push({
      id: 'click_frenzy_' + Date.now(),
      label: 'Rush Order Click Frenzy (25x Click)',
      kind: 'click',
      mult: 25,
      remaining: 13,
      duration: 13
    });
    message = 'Rush Order Click Frenzy! 25x Click Power for 13s.';
  } else if (event.type === 'lucky_tip') {
    const totalStations = Object.values(run.stations).reduce((a, b) => a + b, 0);
    const buildingMult = Math.max(3, 1 + totalStations * 0.12);
    run.buffs.push({
      id: 'building_' + Date.now(),
      label: `Building Special (${buildingMult.toFixed(1)}x CPS)`,
      kind: 'cps',
      mult: buildingMult,
      remaining: 22,
      duration: 22
    });
    bonusCash = Math.max(30, run.cash * 0.12 + run.shiftRent * 0.25);
    run.cash += bonusCash;
    run.shiftEarned += bonusCash;
    run.totalEarnedRun += bonusCash;
    meta.lifetimeEarned += bonusCash;
    message = `Lucky Tip Building Special! +${bonusCash.toFixed(0)}`;
  } else if (event.type === 'veil_slip') {
    run.buffs.push({
      id: 'veil_' + Date.now(),
      label: 'Thermal Veil Slip (2.5x CPS)',
      kind: 'veil_slip',
      mult: 2.5,
      remaining: 18,
      duration: 18
    });
    run.veilSuspicion = Math.min(100, run.veilSuspicion + 8);
    message = 'Veil Slip! Thermal Veil Slip active for 18s.';
  }

  return { kind: event.type, message, bonusCash };
}

export function recordLizardTell(
  run: RunState,
  meta: MetaState,
  patronId: string
): { tip: number; firstDiscovery: boolean } {
  run.tellsCaughtRun++;
  meta.totalTellsCaught++;

  if (!meta.discoveredPatrons[patronId]) {
    meta.discoveredPatrons[patronId] = { visits: 1, tellsCaught: 1 };
  } else {
    meta.discoveredPatrons[patronId].tellsCaught++;
  }

  let tellTipBuffMult = 1;
  for (const buff of run.buffs) {
    if (buff.kind === 'tell_tip') {
      tellTipBuffMult *= buff.mult;
    }
  }

  const tellMetaMult = 1 + getMetaEffect(meta, 'tell_tip_mult');
  const tip = Math.max(15, run.shiftRent * 0.12) * tellMetaMult * tellTipBuffMult;
  run.cash += tip;
  run.shiftEarned += tip;
  run.totalEarnedRun += tip;
  meta.lifetimeEarned += tip;
  run.veilSuspicion = Math.min(100, run.veilSuspicion + 4 * (1 + getMetaEffect(meta, 'veil_gain_mult')));

  return { tip, firstDiscovery: meta.discoveredPatrons[patronId].tellsCaught === 1 };
}

export function draftPerk(run: RunState, meta: MetaState, perkId: string): void {
  if (!run.pendingDraft || !run.pendingDraft.includes(perkId)) return;
  run.activePerks.push(perkId);
  run.pendingDraft = null;
  run.shift += 1;
  run.shiftElapsed = 0;
  run.shiftEarned = 0;

  if (run.shift % 3 === 0) {
    const bossIndex = Math.floor((run.shift / 3 - 1)) % BOSSES.length;
    run.activeBossId = BOSSES[bossIndex].id;
  } else {
    run.activeBossId = null;
  }

  run.shiftRent = computeShiftRent(run.shift, meta, run.activePerks, run.activeBossId);
  run.status = 'playing';
}

export function rerollDraft(
  run: RunState,
  meta: MetaState,
  rng?: () => number
): boolean {
  if (run.rerollsLeft <= 0 || run.status !== 'draft') return false;
  run.rerollsLeft--;
  run.pendingDraft = generateDraftChoices(run, meta, rng);
  return true;
}

export function banishPerk(
  run: RunState,
  meta: MetaState,
  perkId: string,
  rng?: () => number
): boolean {
  if (!run.pendingDraft || !run.pendingDraft.includes(perkId)) return false;
  run.banishedPerks.push(perkId);
  run.pendingDraft = run.pendingDraft.filter(id => id !== perkId);
  // Fill in replacement
  const available = PERKS.filter(
    p =>
      !run.activePerks.includes(p.id) &&
      !run.banishedPerks.includes(p.id) &&
      (!run.pendingDraft || !run.pendingDraft.includes(p.id))
  );
  if (available.length > 0) {
    const replacement = available[Math.floor((rng ? rng() : Math.random()) * available.length)];
    run.pendingDraft.push(replacement.id);
  }
  return true;
}

export function endRunAndAwardScales(
  run: RunState,
  meta: MetaState,
  reason: 'missed_rent' | 'ascended'
): number {
  const scales = previewScales(run, meta);
  meta.shedScales += scales;
  meta.lifetimeScales += scales;
  meta.totalRuns += 1;

  run.status = 'ended';
  run.endReason = reason;
  return scales;
}

export function canBuyMetaNode(meta: MetaState, nodeId: string): boolean {
  const def = META_NODE_MAP[nodeId];
  if (!def) return false;
  const currentRank = getMetaRank(meta, nodeId);
  if (currentRank >= def.maxRank) return false;
  if (meta.shedScales < def.cost) return false;

  if (def.requires) {
    for (const reqId of def.requires) {
      if (getMetaRank(meta, reqId) <= 0) return false;
    }
  }
  return true;
}

export function buyMetaNode(meta: MetaState, nodeId: string): boolean {
  if (!canBuyMetaNode(meta, nodeId)) return false;
  const def = META_NODE_MAP[nodeId];
  meta.shedScales -= def.cost;
  meta.metaRanks[nodeId] = (meta.metaRanks[nodeId] || 0) + 1;
  if (def.effectKey === 'thermal_lens') {
    meta.thermalLensUnlocked = true;
  }
  return true;
}

export function summonHorse(run: RunState): boolean {
  if (run.horseActive) return false;
  run.horseActive = true;
  run.horseEnteredAt = Date.now();
  run.veilSuspicion = Math.max(run.veilSuspicion, 85);
  return true;
}

export function tapHorse(
  run: RunState,
  meta: MetaState,
  rng?: () => number
): { earned: number; spawnedGolden: GoldenEvent | null } {
  const stats = computeStats(run, meta);
  const earned = stats.clickValue * 10;
  run.cash += earned;
  run.shiftEarned += earned;
  run.totalEarnedRun += earned;
  meta.lifetimeEarned += earned;

  run.horseTapsRun = (run.horseTapsRun || 0) + 1;
  run.comboHeat = Math.min(100, run.comboHeat + 8);
  run.steamMana = Math.min(run.maxSteamMana, (run.steamMana || 0) + 4);

  let spawnedGolden: GoldenEvent | null = null;
  const rand = rng ? rng() : Math.random();
  if (rand < 0.2 && run.goldenEvents.length < 4) {
    const types: GoldenEventType[] = ['golden_croissant', 'rush_order', 'lucky_tip', 'veil_slip'];
    const type = types[Math.floor((rng ? rng() : Math.random()) * types.length)];
    const horseLabels = ['Galloping Croissant!', 'Hoof-Pressed Rush!', 'Equine Tip Jar!', 'Total Veil Collapse!'];
    const label = run.horseActive
      ? horseLabels[Math.floor((rng ? rng() : Math.random()) * horseLabels.length)]
      : GOLDEN_EVENT_LABELS[type];
    spawnedGolden = {
      id: 'golden_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      type,
      x: 10 + (rng ? rng() : Math.random()) * 80,
      y: 10 + (rng ? rng() : Math.random()) * 80,
      ttl: 12,
      maxTtl: 12,
      label
    };
    run.goldenEvents.push(spawnedGolden);
  }

  return { earned, spawnedGolden };
}

export function tapBasker(
  run: RunState,
  meta: MetaState,
  baskerId: string,
  rng?: () => number
): { popped: boolean; payout: number; bonusScale: number; patronId: string } | null {
  if (!run.baskers) return null;
  const index = run.baskers.findIndex(b => b.id === baskerId);
  if (index === -1) return null;
  const basker = run.baskers[index];
  basker.taps++;

  if (basker.taps >= basker.maxTaps) {
    run.baskers.splice(index, 1);
    const payout = Math.max(Math.max(25, run.shiftRent * 0.25), basker.hoarded * 1.2);
    run.cash += payout;
    run.shiftEarned += payout;
    run.totalEarnedRun += payout;
    meta.lifetimeEarned += payout;
    run.baskersPoppedRun = (run.baskersPoppedRun || 0) + 1;

    let bonusScale = 0;
    const rand = rng ? rng() : Math.random();
    if (rand < 0.25) {
      bonusScale = 1;
      meta.shedScales += 1;
      meta.lifetimeScales += 1;
    }

    return { popped: true, payout, bonusScale, patronId: basker.patronId };
  }

  return { popped: false, payout: 0, bonusScale: 0, patronId: basker.patronId };
}

export function servePatronOrder(
  run: RunState,
  meta: MetaState,
  orderId: string
): { served: boolean; reward: number; item: PatronOrder['item']; patronId: string } | null {
  if (!run.activeOrders) return null;
  const index = run.activeOrders.findIndex(o => o.id === orderId);
  if (index === -1) return null;
  const order = run.activeOrders[index];
  run.activeOrders.splice(index, 1);

  const reward = order.reward;
  run.cash += reward;
  run.shiftEarned += reward;
  run.totalEarnedRun += reward;
  meta.lifetimeEarned += reward;

  run.comboHeat = Math.min(100, run.comboHeat + 10);
  run.steamMana = Math.min(run.maxSteamMana, (run.steamMana || 0) + 6);
  run.ordersServedRun = (run.ordersServedRun || 0) + 1;

  return { served: true, reward, item: order.item, patronId: order.patronId };
}

export function castSpell(
  run: RunState,
  meta: MetaState,
  spellId: SpellId,
  rng?: () => number
): { ok: boolean; message: string; bonusCash: number; forcedTells: number; spawnedGolden: GoldenEvent | null } {
  const def = SPELL_MAP[spellId];
  if (!def || (run.steamMana || 0) < def.cost) {
    return { ok: false, message: 'Insufficient Steam Mana or unknown spell!', bonusCash: 0, forcedTells: 0, spawnedGolden: null };
  }

  run.steamMana -= def.cost;
  let message = `Cast ${def.name}!`;
  let bonusCash = 0;
  let forcedTells = 0;
  let spawnedGolden: GoldenEvent | null = null;

  if (spellId === 'force_golden') {
    const types: GoldenEventType[] = ['golden_croissant', 'rush_order', 'lucky_tip', 'veil_slip'];
    const type = types[Math.floor((rng ? rng() : Math.random()) * types.length)];
    spawnedGolden = {
      id: 'golden_spell_' + Date.now(),
      type,
      x: 15 + (rng ? rng() : Math.random()) * 70,
      y: 15 + (rng ? rng() : Math.random()) * 70,
      ttl: 15,
      maxTtl: 15,
      label: 'Conjured ' + type
    };
    run.goldenEvents.push(spawnedGolden);
    message = 'Conjured a golden event!';
  } else if (spellId === 'overclock') {
    run.comboHeat = Math.min(100, (run.comboHeat || 0) + 40);
    run.buffs.push({
      id: 'overclock_' + Date.now(),
      label: 'Double-Shot Overclock (3x Click)',
      kind: 'click',
      mult: 3,
      remaining: 12,
      duration: 12
    });
    message = 'Double-Shot Overclock active! 3x click power for 12s.';
  } else if (spellId === 'crank_lamps') {
    run.buffs.push({
      id: 'lamps_' + Date.now(),
      label: 'Heat Lamps Cranked (2x Tell Tip)',
      kind: 'tell_tip',
      mult: 2,
      remaining: 15,
      duration: 15
    });
    forcedTells = 2;
    message = 'Heat lamps cranked! 2x tell tips for 15s, 2 tells forced.';
  } else if (spellId === 'drop_checks') {
    if (run.baskers && run.baskers.length > 0) {
      let totalPayout = 0;
      for (const basker of [...run.baskers]) {
        const payout = Math.max(Math.max(30, run.shiftRent * 0.3), basker.hoarded * 1.5);
        totalPayout += payout;
      }
      bonusCash = totalPayout;
      run.cash += bonusCash;
      run.shiftEarned += bonusCash;
      run.totalEarnedRun += bonusCash;
      meta.lifetimeEarned += bonusCash;
      run.baskersPoppedRun = (run.baskersPoppedRun || 0) + run.baskers.length;
      run.baskers = [];
      message = `Dropped checks! Popped all baskers for +${bonusCash.toFixed(0)}`;
    } else {
      // Seat up to 2 starter baskers
      for (let i = 0; i < 2; i++) {
        const slot = i;
        const patron = PATRONS[Math.floor((rng ? rng() : Math.random()) * PATRONS.length)];
        run.baskers.push({
          id: 'basker_drop_' + Date.now() + '_' + i,
          patronId: patron.id,
          boothSlot: slot,
          hoarded: 10,
          taps: 0,
          maxTaps: 3,
          age: 0
        });
      }
      run.buffs.push({
        id: 'drop_cps_' + Date.now(),
        label: 'Checks Boost (2x CPS)',
        kind: 'cps',
        mult: 2,
        remaining: 10,
        duration: 10
      });
      message = 'Seated 2 starter baskers and granted 2x CPS for 10s!';
    }
  }

  return { ok: true, message, bonusCash, forcedTells, spawnedGolden };
}

export function buyMarketShares(run: RunState, stockId: string, qty: number): boolean {
  if (!run.market || qty <= 0) return false;
  const stock = run.market.find(s => s.id === stockId);
  if (!stock) return false;
  const cost = stock.price * qty;
  if (run.cash < cost) return false;

  run.cash -= cost;
  const oldShares = stock.shares;
  const newShares = oldShares + qty;
  stock.avgCost = newShares > 0 ? (stock.avgCost * oldShares + cost) / newShares : stock.price;
  stock.shares = newShares;
  return true;
}

export function sellMarketShares(run: RunState, stockId: string, qty: number): number {
  if (!run.market) return 0;
  const stock = run.market.find(s => s.id === stockId);
  if (!stock || stock.shares <= 0) return 0;

  const sellQty = (qty === Infinity || qty >= stock.shares) ? stock.shares : Math.floor(qty);
  if (sellQty <= 0) return 0;

  const gain = stock.price * sellQty;
  const costBasis = stock.avgCost * sellQty;
  const profit = Math.max(0, gain - costBasis);
  stock.shares -= sellQty;
  if (stock.shares === 0) {
    stock.avgCost = 0;
  }
  run.cash += gain;
  run.shiftEarned += profit;
  run.totalEarnedRun += profit;
  return gain;
}

export function evaluateAchievements(
  run: RunState,
  meta: MetaState
): AchievementDef[] {
  const newlyUnlocked: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (!meta.achievements.includes(ach.id)) {
      if (ach.check(run, meta)) {
        meta.achievements.push(ach.id);
        newlyUnlocked.push(ach);
      }
    }
  }
  return newlyUnlocked;
}
