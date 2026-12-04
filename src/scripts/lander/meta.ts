// ---------------------------------------------------------------------------
// Moon Lander Meta Progression & Breckenridge Identity System:
// - 4 Unlockable Ship Chassis (meaningful starting loadouts)
// - 4 Tomfoolery Co-Pilot Cabin Charms (Scout, Theo, Espresso Thermos, Buckaroos)
// - 8 Breckenridge Space Program Pilot Ranks & Career XP
// - Rotating Persistent Flight Contracts (3 active bounties at all times)
// - Breckenridge Mission Control Radio Chatter
// - Upgrade & Synergy Discovery Codex
// ---------------------------------------------------------------------------

import type { LevelConfig, UpgradeId } from './types';

export type ChassisId = 'chassis_hearthwood' | 'chassis_longhorn' | 'chassis_jackrabbit' | 'chassis_espresso';
export type CharmId = 'charm_none' | 'charm_scout' | 'charm_theo' | 'charm_thermos' | 'charm_buckaroo';

export interface ChassisDef {
  id: ChassisId;
  name: string;
  tag: string;
  icon: string;
  price: number;
  blurb: string;
  perks: string;
  fuelBonus: number;
  speedTolMult: number;
  rotMult: number;
  thrustMult: number;
  massDelta: number;
  styleDustMult: number;
  passiveFuelRegen: number;
  startsWithRandomUncommon: boolean;
}

export interface CharmDef {
  id: CharmId;
  name: string;
  icon: string;
  price: number;
  blurb: string;
  perk: string;
  padBonusExtra: number;
  rareWeightBonus: number;
  rotBonus: number;
  streakDustBonus: number;
}

export interface PilotRankDef {
  level: number;
  title: string;
  badge: string;
  minXp: number;
}

export type ContractKind =
  | 'landings'
  | 's_ranks'
  | 'relays'
  | 'reach_level'
  | 'fuel_saver'
  | 'synergy';

export interface ContractTemplate {
  id: string;
  kind: ContractKind;
  title: string;
  target: number;
  rewardDust: number;
  rewardXp: number;
}

export interface ActiveContract {
  id: string;
  kind: ContractKind;
  title: string;
  target: number;
  progress: number;
  rewardDust: number;
  rewardXp: number;
}

export interface MetaState {
  xp: number;
  chassis: ChassisId;
  ownedChassis: ChassisId[];
  charm: CharmId;
  ownedCharms: CharmId[];
  discoveredUpgrades: string[];
  discoveredSynergies: string[];
  contracts: ActiveContract[];
  completedContracts: number;
  totalRuns: number;
  totalLandings: number;
  totalSRanks: number;
}

export const CHASSIS_LIST: readonly ChassisDef[] = [
  {
    id: 'chassis_hearthwood',
    name: 'MK-I Hearthwood',
    tag: 'Balanced Classic',
    icon: '🚀',
    price: 0,
    blurb: 'Tom’s original porch-built lander. Honest handling, zero surprises.',
    perks: 'Balanced baseline flight envelope',
    fuelBonus: 0,
    speedTolMult: 1.0,
    rotMult: 1.0,
    thrustMult: 1.0,
    massDelta: 0,
    styleDustMult: 1.0,
    passiveFuelRegen: 0,
    startsWithRandomUncommon: false,
  },
  {
    id: 'chassis_longhorn',
    name: 'MK-II Longhorn',
    tag: 'Heavy Workhorse',
    icon: '🐂',
    price: 250,
    blurb: 'Reinforced Stephens County landing struts & oversized main tank.',
    perks: '+25 fuel · +15% landing speed tolerance · slightly heavier',
    fuelBonus: 25,
    speedTolMult: 1.15,
    rotMult: 0.94,
    thrustMult: 1.04,
    massDelta: 0.08,
    styleDustMult: 1.0,
    passiveFuelRegen: 0,
    startsWithRandomUncommon: false,
  },
  {
    id: 'chassis_jackrabbit',
    name: 'MK-III Jackrabbit',
    tag: 'Acrobatic Scout',
    icon: '🐇',
    price: 400,
    blurb: 'Stripped-down West Texas desert racer built for S-rank style runs.',
    perks: '+26% rotation · +12% thrust · +20% style ✨ · −10 fuel',
    fuelBonus: -10,
    speedTolMult: 0.96,
    rotMult: 1.26,
    thrustMult: 1.12,
    massDelta: -0.06,
    styleDustMult: 1.2,
    passiveFuelRegen: 0,
    startsWithRandomUncommon: false,
  },
  {
    id: 'chassis_espresso',
    name: 'MK-IV Espresso Pod',
    tag: 'Specialty Prototype',
    icon: '☕',
    price: 600,
    blurb: 'Pressurized crema-core thruster with an experimental module bay.',
    perks: 'Starts with 1 random Uncommon+ upgrade · +1.2 fuel/s trickle (engines off)',
    fuelBonus: 0,
    speedTolMult: 1.04,
    rotMult: 1.06,
    thrustMult: 1.0,
    massDelta: 0.02,
    styleDustMult: 1.1,
    passiveFuelRegen: 1.2,
    startsWithRandomUncommon: true,
  },
];

export const CHARM_LIST: readonly CharmDef[] = [
  {
    id: 'charm_none',
    name: 'Solo Flight',
    icon: '🛰️',
    price: 0,
    blurb: 'Just you, the stick, and the quiet West Texas sky.',
    perk: 'No co-pilot modifier',
    padBonusExtra: 0,
    rareWeightBonus: 0,
    rotBonus: 0,
    streakDustBonus: 0,
  },
  {
    id: 'charm_scout',
    name: 'Scout the Co-Pilot',
    icon: '🐕',
    price: 180,
    blurb: 'Fourteen-year-old golden boy supervising approach from the dashboard.',
    perk: '+10px wider magnetic pad grace · encouraging tail thumps on comms',
    padBonusExtra: 10,
    rareWeightBonus: 0,
    rotBonus: 0,
    streakDustBonus: 0,
  },
  {
    id: 'charm_theo',
    name: 'Theo’s Lucky Paw',
    icon: '🐈‍⬛',
    price: 260,
    blurb: 'Black cat curled on the telemetry console. Judges your descent rate.',
    perk: '+18% higher rare/epic/legendary upgrade odds',
    padBonusExtra: 0,
    rareWeightBonus: 0.18,
    rotBonus: 0,
    streakDustBonus: 0,
  },
  {
    id: 'charm_thermos',
    name: 'Espresso Thermos',
    icon: '☕',
    price: 320,
    blurb: 'Fresh latte pour secured in the gimbaled cupholder.',
    perk: '+10% rotation crispness · caffeinated S-rank callouts',
    padBonusExtra: 0,
    rareWeightBonus: 0,
    rotBonus: 0.1,
    streakDustBonus: 0,
  },
  {
    id: 'charm_buckaroo',
    name: 'Buckaroos Pennant',
    icon: '💚',
    price: 420,
    blurb: 'Vintage Breckenridge green pennant fluttering off the antenna.',
    perk: '+20% bonus stardust on Clean Streaks (2×+)',
    padBonusExtra: 0,
    rareWeightBonus: 0,
    rotBonus: 0,
    streakDustBonus: 0.2,
  },
];

export const PILOT_RANKS: readonly PilotRankDef[] = [
  { level: 1, title: 'Backyard Stargazer', badge: '✦', minXp: 0 },
  { level: 2, title: 'Porch Spotter', badge: '🌙', minXp: 120 },
  { level: 3, title: 'Burch Rooftop Pilot', badge: '💚', minXp: 320 },
  { level: 4, title: 'Stephens County Ace', badge: '⭐', minXp: 650 },
  { level: 5, title: 'West Texas Pathfinder', badge: '🧭', minXp: 1150 },
  { level: 6, title: 'Orbital Wrangler', badge: '🤠', minXp: 1850 },
  { level: 7, title: 'Deep Signal Commander', badge: '📡', minXp: 2800 },
  { level: 8, title: 'Moonshot Legend', badge: '🌌', minXp: 4200 },
];

export const CONTRACT_POOL: readonly ContractTemplate[] = [
  { id: 'c_land3', kind: 'landings', title: 'Complete 3 safe landings', target: 3, rewardDust: 70, rewardXp: 60 },
  { id: 'c_srank2', kind: 's_ranks', title: 'Stick 2 S-Rank PERFECT landings', target: 2, rewardDust: 110, rewardXp: 95 },
  { id: 'c_relay2', kind: 'relays', title: 'Thread 2 floating Signal Relays', target: 2, rewardDust: 95, rewardXp: 80 },
  { id: 'c_lvl4', kind: 'reach_level', title: 'Reach Level 4 in a single run', target: 4, rewardDust: 100, rewardXp: 90 },
  { id: 'c_fuel2', kind: 'fuel_saver', title: 'Earn 2 FUEL SAVER landings (≥55% tank)', target: 2, rewardDust: 90, rewardXp: 75 },
  { id: 'c_syn1', kind: 'synergy', title: 'Unlock an Upgrade Synergy', target: 1, rewardDust: 130, rewardXp: 115 },
  { id: 'c_land6', kind: 'landings', title: 'Complete 6 safe landings', target: 6, rewardDust: 125, rewardXp: 110 },
  { id: 'c_lvl7', kind: 'reach_level', title: 'Reach Level 7 in a single run', target: 7, rewardDust: 160, rewardXp: 140 },
];

export function getChassis(id: string): ChassisDef {
  return CHASSIS_LIST.find((c) => c.id === id) ?? CHASSIS_LIST[0];
}

export function getCharm(id: string): CharmDef {
  return CHARM_LIST.find((c) => c.id === id) ?? CHARM_LIST[0];
}

export function rankForXp(xp: number): {
  current: PilotRankDef;
  next: PilotRankDef | null;
  progress: number;
  intoRank: number;
  span: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < PILOT_RANKS.length; i++) {
    if (safeXp >= PILOT_RANKS[i].minXp) idx = i;
  }
  const current = PILOT_RANKS[idx];
  const next = PILOT_RANKS[idx + 1] ?? null;
  if (!next) {
    return { current, next: null, progress: 1, intoRank: 0, span: 1 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const intoRank = safeXp - current.minXp;
  return { current, next, progress: Math.max(0, Math.min(1, intoRank / span)), intoRank, span };
}

export function createInitialContracts(): ActiveContract[] {
  return CONTRACT_POOL.slice(0, 3).map((t) => ({ ...t, progress: 0 }));
}

export function defaultMetaState(): MetaState {
  return {
    xp: 0,
    chassis: 'chassis_hearthwood',
    ownedChassis: ['chassis_hearthwood'],
    charm: 'charm_none',
    ownedCharms: ['charm_none'],
    discoveredUpgrades: [],
    discoveredSynergies: [],
    contracts: createInitialContracts(),
    completedContracts: 0,
    totalRuns: 0,
    totalLandings: 0,
    totalSRanks: 0,
  };
}

export function sanitizeMetaState(raw: unknown): MetaState {
  const base = defaultMetaState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<MetaState>;
  const validChassisIds = new Set(CHASSIS_LIST.map((c) => c.id));
  const validCharmIds = new Set(CHARM_LIST.map((c) => c.id));

  const ownedChassis: ChassisId[] = Array.isArray(r.ownedChassis)
    ? Array.from(new Set(['chassis_hearthwood', ...r.ownedChassis.filter((id): id is ChassisId => validChassisIds.has(id))]))
    : base.ownedChassis;
  const chassis: ChassisId = typeof r.chassis === 'string' && ownedChassis.includes(r.chassis as ChassisId)
    ? (r.chassis as ChassisId)
    : 'chassis_hearthwood';

  const ownedCharms: CharmId[] = Array.isArray(r.ownedCharms)
    ? Array.from(new Set(['charm_none', ...r.ownedCharms.filter((id): id is CharmId => validCharmIds.has(id))]))
    : base.ownedCharms;
  const charm: CharmId = typeof r.charm === 'string' && ownedCharms.includes(r.charm as CharmId)
    ? (r.charm as CharmId)
    : 'charm_none';

  const contracts: ActiveContract[] = Array.isArray(r.contracts) && r.contracts.length > 0
    ? r.contracts
        .filter((c): c is ActiveContract => !!c && typeof c.id === 'string' && typeof c.target === 'number' && c.target > 0)
        .slice(0, 3)
        .map((c) => ({ ...c, progress: Math.max(0, Math.min(c.target, Number(c.progress) || 0)) }))
    : createInitialContracts();

  while (contracts.length < 3) {
    const used = new Set(contracts.map((c) => c.id));
    const nextTpl = CONTRACT_POOL.find((t) => !used.has(t.id)) ?? CONTRACT_POOL[contracts.length % CONTRACT_POOL.length];
    contracts.push({ ...nextTpl, progress: 0 });
  }

  return {
    xp: typeof r.xp === 'number' && Number.isFinite(r.xp) && r.xp >= 0 ? Math.floor(r.xp) : 0,
    chassis,
    ownedChassis,
    charm,
    ownedCharms,
    discoveredUpgrades: Array.isArray(r.discoveredUpgrades) ? r.discoveredUpgrades.filter((x): x is string => typeof x === 'string') : [],
    discoveredSynergies: Array.isArray(r.discoveredSynergies) ? r.discoveredSynergies.filter((x): x is string => typeof x === 'string') : [],
    contracts,
    completedContracts: typeof r.completedContracts === 'number' && r.completedContracts >= 0 ? Math.floor(r.completedContracts) : 0,
    totalRuns: typeof r.totalRuns === 'number' && r.totalRuns >= 0 ? Math.floor(r.totalRuns) : 0,
    totalLandings: typeof r.totalLandings === 'number' && r.totalLandings >= 0 ? Math.floor(r.totalLandings) : 0,
    totalSRanks: typeof r.totalSRanks === 'number' && r.totalSRanks >= 0 ? Math.floor(r.totalSRanks) : 0,
  };
}

export interface ContractEvent {
  landings?: number;
  sRanks?: number;
  relays?: number;
  reachedLevel?: number;
  fuelSaver?: number;
  synergies?: number;
}

/**
 * Advances active contracts based on a gameplay event, replaces completed
 * contracts with fresh ones from CONTRACT_POOL, and returns completed items.
 */
export function advanceContracts(meta: MetaState, ev: ContractEvent): ActiveContract[] {
  const completed: ActiveContract[] = [];
  for (let i = 0; i < meta.contracts.length; i++) {
    const c = meta.contracts[i];
    if (c.kind === 'landings' && ev.landings) c.progress += ev.landings;
    if (c.kind === 's_ranks' && ev.sRanks) c.progress += ev.sRanks;
    if (c.kind === 'relays' && ev.relays) c.progress += ev.relays;
    if (c.kind === 'reach_level' && ev.reachedLevel) c.progress = Math.max(c.progress, ev.reachedLevel);
    if (c.kind === 'fuel_saver' && ev.fuelSaver) c.progress += ev.fuelSaver;
    if (c.kind === 'synergy' && ev.synergies) c.progress += ev.synergies;

    if (c.progress >= c.target) {
      completed.push({ ...c, progress: c.target });
      meta.completedContracts += 1;
      // Rotate in a fresh contract not currently active
      const activeIds = new Set(meta.contracts.map((x) => x.id));
      const poolIdx = (meta.completedContracts + i) % CONTRACT_POOL.length;
      let nextTpl = CONTRACT_POOL[poolIdx];
      for (let step = 0; step < CONTRACT_POOL.length; step++) {
        const cand = CONTRACT_POOL[(poolIdx + step) % CONTRACT_POOL.length];
        if (!activeIds.has(cand.id)) {
          nextTpl = cand;
          break;
        }
      }
      meta.contracts[i] = { ...nextTpl, progress: 0 };
    }
  }
  return completed;
}

/**
 * Context-aware Breckenridge Mission Control radio chatter for intros,
 * landings, and crashes — gives Tomfoolery's Moon Lander unmistakable voice.
 */
export function pickRadioChatter(
  event: 'intro' | 's_rank' | 'landing' | 'crash',
  charm: CharmId,
  cfg: LevelConfig,
  levelIndex: number
): string {
  if (event === 's_rank') {
    if (charm === 'charm_scout') return 'SCOUT: 🐾 *two approving tail thumps over comms*';
    if (charm === 'charm_theo') return 'THEO: *slow blink of grudging feline respect*';
    if (charm === 'charm_thermos') return 'CAPCOM: Not a single drop of latte spilled. Textbook S-Rank.';
    if (charm === 'charm_buckaroo') return 'BRECKENRIDGE CAPCOM: Green B is flashing from orbit — clean touch!';
    const lines = [
      'BRECKENRIDGE CAPCOM: Butter-smooth touchdown. The moon cows are applauding.',
      'CAPCOM: Telemetry reads dead-center. Put that one in the flight log.',
      'CAPCOM: Zero rattle, zero scratch. West Texas precision.',
    ];
    return lines[levelIndex % lines.length];
  }
  if (event === 'crash') {
    if (charm === 'charm_theo') return 'THEO: *knocks flight checklist off the console*';
    if (charm === 'charm_scout') return 'SCOUT: *gentle nose boop — ready to try again*';
    return 'BRECKENRIDGE CAPCOM: Hull lost, pilot safe. Rolling a fresh lander onto the pad.';
  }
  if (event === 'intro') {
    if (cfg.surge) return 'CAPCOM: ⚠ Deep-signal Surge ahead — heavy debris, double stardust payoff.';
    if (cfg.movingPad) return 'CAPCOM: Pad is on rails down there. Match its drift before touchdown.';
    if (cfg.wind > 10) return 'CAPCOM: Crosswind off Hubbard Creek — lean into the gust.';
    if (cfg.ufos > 0) return 'CAPCOM: Unfriendly saucers on scope. Watch their amber aim cones.';
    if (levelIndex === 0) return 'BRECKENRIDGE CAPCOM: Signal locked. Bring her down easy on the lit pad.';
    if (charm === 'charm_scout') return 'SCOUT: Ears up — pad spotted straight ahead.';
    if (charm === 'charm_theo') return 'THEO: *stares intently at the altitude gauge*';
    return `CAPCOM: Entering ${cfg.name}. Keep your vertical speed in the green.`;
  }
  return 'CAPCOM: Pad contact confirmed. Ready for module install.';
}

/** Records newly discovered upgrade/synergy IDs in MetaState. Returns true if new. */
export function recordDiscovery(meta: MetaState, upgradeId?: UpgradeId, synergyIds?: string[]): boolean {
  let changed = false;
  if (upgradeId && !meta.discoveredUpgrades.includes(upgradeId)) {
    meta.discoveredUpgrades.push(upgradeId);
    changed = true;
  }
  if (synergyIds) {
    for (const sid of synergyIds) {
      if (!meta.discoveredSynergies.includes(sid)) {
        meta.discoveredSynergies.push(sid);
        changed = true;
      }
    }
  }
  return changed;
}
