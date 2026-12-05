export type StationId =
  | 'drip_carafe'
  | 'panini_press'
  | 'espresso_bar'
  | 'sourdough_starter'
  | 'pastry_case'
  | 'roastery_drum'
  | 'sunlamp_booth'
  | 'terrarium_patio'
  | 'cold_brew_vault'
  | 'grand_solarium';

export interface StationDef {
  id: StationId;
  name: string;
  baseCost: number;
  costScale: number;
  baseCps: number;
  tagline: string;
  lizardHint: string;
  unlockAtTotalEarned: number;
  category: 'coffee' | 'sandwich' | 'ambiance';
}

export type UpgradeKind = 'click' | 'station' | 'synergy' | 'global' | 'heat' | 'secret';

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  flavor: string;
  cost: number;
  kind: UpgradeKind;
  targetStation?: StationId;
  synergySource?: StationId;
  multiplier?: number;
  flatBonus?: number;
  reqStation?: { id: StationId; count: number };
  reqTotalEarned?: number;
  reqVeil?: number;
  secret?: boolean;
}

export type PerkRarity = 'common' | 'uncommon' | 'rare' | 'reptilian';

export interface PerkDef {
  id: string;
  name: string;
  rarity: PerkRarity;
  upside: string;
  downside?: string;
  flavor: string;
  effects: {
    globalCpsMult?: number;
    clickMult?: number;
    stationMult?: Partial<Record<StationId, number>>;
    goldenFreqMult?: number;
    goldenDurationMult?: number;
    heatDecayMult?: number;
    tellTipMult?: number;
    suspicionRateMult?: number;
    rentMult?: number;
    patronCapBonus?: number;
    clickSpawnsShardEvery?: number;
  };
}

export interface BossModifier {
  id: string;
  name: string;
  inspectorName: string;
  description: string;
  quotaMult: number;
  cpsMult: number;
  clickMult: number;
  heatDecayMult: number;
  suspicionMult: number;
  scaleReward: number;
}

export type MetaBranch = 'roast' | 'basking' | 'midnight';

export interface MetaNodeDef {
  id: string;
  name: string;
  branch: MetaBranch;
  tier: number;
  cost: number;
  maxRank: number;
  requires?: string[];
  description: string;
  effectKey: string;
  valuePerRank: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  hidden?: boolean;
  check: (run: RunState, meta: MetaState) => boolean;
}

export type LizardTellType = 'slit_blink' | 'tongue_flick' | 'scale_shimmer' | 'tail_peek';

export interface PatronProfile {
  id: string;
  name: string;
  coverJob: string;
  favoriteOrder: string;
  coatColor: string;
  accentColor: string;
  skinTone: string;
  scaleColor: string;
  hatStyle: 'none' | 'beanie' | 'fedora' | 'beret' | 'cap';
  glasses: boolean;
  bio: string;
  secretNote: string;
}

export type GoldenEventType = 'golden_croissant' | 'rush_order' | 'lucky_tip' | 'veil_slip';

export interface GoldenEvent {
  id: string;
  type: GoldenEventType;
  x: number;
  y: number;
  ttl: number;
  maxTtl: number;
  label: string;
}

export interface ActiveBuff {
  id: string;
  label: string;
  kind: 'cps' | 'click' | 'veil_slip' | 'tell_tip';
  mult: number;
  remaining: number;
  duration: number;
}

export interface BaskerEntity {
  id: string;
  patronId: string;
  boothSlot: number;
  hoarded: number;
  taps: number;
  maxTaps: number;
  age: number;
}

export interface PatronOrder {
  id: string;
  patronId: string;
  item: 'latte' | 'panini' | 'brioche' | 'sunlatte';
  label: string;
  reward: number;
  ttl: number;
  maxTtl: number;
}

export type SpellId = 'force_golden' | 'overclock' | 'crank_lamps' | 'drop_checks';

export interface SpellDef {
  id: SpellId;
  name: string;
  hotkey: string;
  cost: number;
  description: string;
  icon: string;
}

export interface MarketStock {
  id: string;
  symbol: string;
  name: string;
  price: number;
  basePrice: number;
  shares: number;
  avgCost: number;
  history: number[];
  trend: number;
}

export type ChaosStage = 0 | 1 | 2 | 3 | 4;

export interface RunState {
  runId: number;
  cash: number;
  totalEarnedRun: number;
  clicksRun: number;
  shift: number;
  shiftElapsed: number;
  shiftDuration: number;
  shiftEarned: number;
  shiftRent: number;
  activeBossId: string | null;
  comboHeat: number;
  comboStreak: number;
  veilSuspicion: number;
  stations: Record<StationId, number>;
  purchasedUpgrades: string[];
  activePerks: string[];
  pendingDraft: string[] | null;
  rerollsLeft: number;
  banishedPerks: string[];
  buffs: ActiveBuff[];
  goldenEvents: GoldenEvent[];
  goldenCooldown: number;
  tellsCaughtRun: number;
  status: 'playing' | 'draft' | 'ended';
  endReason: 'missed_rent' | 'ascended' | null;
  lastScalePreview: number;
  brewCharge: number;
  steamMana: number;
  maxSteamMana: number;
  baskers: BaskerEntity[];
  baskerCooldown: number;
  activeOrders: PatronOrder[];
  orderCooldown: number;
  ordersServedRun: number;
  baskersPoppedRun: number;
  market: MarketStock[];
  marketTickAccum: number;
  horseActive: boolean;
  horseEnteredAt: number | null;
  horseTapsRun: number;
}

export interface MetaState {
  version: 1;
  shedScales: number;
  lifetimeScales: number;
  lifetimeEarned: number;
  totalRuns: number;
  bestShift: number;
  totalClicks: number;
  totalTellsCaught: number;
  metaRanks: Record<string, number>;
  achievements: string[];
  discoveredPatrons: Record<string, { visits: number; tellsCaught: number }>;
  thermalLensUnlocked: boolean;
  thermalLensActive: boolean;
  muted: boolean;
  buyMode: 1 | 10 | 'max';
  lastSavedAt: number;
}

export interface SaveData {
  meta: MetaState;
  run: RunState;
}

export interface ComputedStats {
  cps: number;
  clickValue: number;
  stationCps: Record<StationId, number>;
  cremaMult: number;
  heatMult: number;
  perkCpsMult: number;
  buffCpsMult: number;
  buffClickMult: number;
  veilSlipActive: boolean;
  patronCap: number;
  comboOverdrive: boolean;
  baskerSiphonRate: number;
  netCps: number;
  chaosStage: ChaosStage;
}
