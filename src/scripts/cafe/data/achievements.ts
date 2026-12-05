import type { AchievementDef } from '../types';

export const ACHIEVEMENTS: AchievementDef[] = [
  // Clicks
  {
    id: 'click_1',
    name: 'First Espresso Pull',
    description: 'Perform 10 manual drink extractions.',
    icon: '☕',
    check: (run) => run.clicksRun >= 10
  },
  {
    id: 'click_2',
    name: 'Restless Barista',
    description: 'Perform 250 manual drink extractions in a single run.',
    icon: '⚡',
    check: (run) => run.clicksRun >= 250
  },
  {
    id: 'click_3',
    name: 'Caffeine Tremors',
    description: 'Perform 1,000 manual drink extractions.',
    icon: '🔥',
    check: (_run, meta) => meta.totalClicks >= 1000
  },

  // Run Earnings
  {
    id: 'earn_run_1',
    name: 'Bustling Morning Rush',
    description: 'Earn $1,000 in a single shift run.',
    icon: '💵',
    check: (run) => run.totalEarnedRun >= 1000
  },
  {
    id: 'earn_run_2',
    name: 'Neighborhood Hotspot',
    description: 'Earn $100,000 in a single shift run.',
    icon: '💰',
    check: (run) => run.totalEarnedRun >= 100000
  },
  {
    id: 'earn_run_3',
    name: 'Monopoly on Warmth',
    description: 'Earn $10,000,000 in a single shift run.',
    icon: '👑',
    check: (run) => run.totalEarnedRun >= 10000000
  },

  // Lifetime Earnings
  {
    id: 'earn_life_1',
    name: 'Established Franchise',
    description: 'Accumulate $500,000 lifetime earnings.',
    icon: '📈',
    check: (_run, meta) => meta.lifetimeEarned >= 500000
  },
  {
    id: 'earn_life_2',
    name: 'Industrial Coffee Empire',
    description: 'Accumulate $50,000,000 lifetime earnings.',
    icon: '🌍',
    check: (_run, meta) => meta.lifetimeEarned >= 50000000
  },

  // Shifts Cleared
  {
    id: 'shift_1',
    name: 'Closing Time',
    description: 'Clear shift 3 successfully.',
    icon: '🌙',
    check: (run) => run.shift > 3
  },
  {
    id: 'shift_2',
    name: 'Seasoned Operator',
    description: 'Clear shift 10 successfully.',
    icon: '⭐',
    check: (run) => run.shift > 10
  },
  {
    id: 'shift_3',
    name: 'Eternal Closing Shift',
    description: 'Reach shift 25.',
    icon: '🌌',
    check: (run) => run.shift >= 25
  },

  // Station Counts
  {
    id: 'station_carafe',
    name: 'Wall of Carafes',
    description: 'Own 25 Drip Carafes.',
    icon: '🫖',
    check: (run) => (run.stations.drip_carafe || 0) >= 25
  },
  {
    id: 'station_espresso',
    name: 'High Pressure Line',
    description: 'Own 20 Espresso Bars.',
    icon: '⚙️',
    check: (run) => (run.stations.espresso_bar || 0) >= 20
  },
  {
    id: 'station_solarium',
    name: 'Basking Palace',
    description: 'Own 10 Grand Solariums.',
    icon: '🏛️',
    check: (run) => (run.stations.grand_solarium || 0) >= 10
  },
  {
    id: 'station_total',
    name: 'Fully Equipped Terrarium',
    description: 'Own 100 total station units across all types.',
    icon: '🏗️',
    check: (run) => Object.values(run.stations).reduce((a, b) => a + b, 0) >= 100
  },

  // Tells Caught
  {
    id: 'tell_1',
    name: 'Keen Observer',
    description: 'Spot 5 customer lizard tells.',
    icon: '👁️',
    check: (run) => run.tellsCaughtRun >= 5
  },
  {
    id: 'tell_2',
    name: 'Infrared Vision',
    description: 'Spot 25 customer lizard tells in a single run.',
    icon: '🔍',
    check: (run) => run.tellsCaughtRun >= 25
  },
  {
    id: 'tell_3',
    name: 'Master Herpetologist',
    description: 'Accumulate 100 lifetime tells caught.',
    icon: '🦎',
    check: (_run, meta) => meta.totalTellsCaught >= 100
  },

  // Bosses Cleared
  {
    id: 'boss_1',
    name: 'Passed Inspection',
    description: 'Defeat your first Inspector Boss Shift.',
    icon: '📋',
    check: (run) => run.shift > 3 && run.activeBossId !== null
  },
  {
    id: 'boss_2',
    name: 'Bureaucracy Slayer',
    description: 'Defeat 5 Inspector Boss Shifts.',
    icon: '🛡️',
    check: (_run, meta) => meta.bestShift >= 15
  },

  // Prestige / Ascension (Scales)
  {
    id: 'scale_1',
    name: 'First Shed',
    description: 'Perform your first Ascension and shed scales.',
    icon: '🐍',
    check: (_run, meta) => meta.lifetimeScales > 0
  },
  {
    id: 'scale_2',
    name: 'Molting Season',
    description: 'Accumulate 50 lifetime scales.',
    icon: '✨',
    check: (_run, meta) => meta.lifetimeScales >= 50
  },
  {
    id: 'scale_3',
    name: 'Ancient Serpent',
    description: 'Accumulate 250 lifetime scales.',
    icon: '🐲',
    check: (_run, meta) => meta.lifetimeScales >= 250
  },

  // Secret Veil Discoveries
  {
    id: 'why_long_face',
    name: 'Why the Long Face?',
    description: 'Witness a horse enter Warm Stone Café.',
    icon: '🐴',
    check: (run) => Boolean(run.horseActive)
  },
  {
    id: 'neightro_barista',
    name: 'Neigh-tro Barista',
    description: 'Tap the café horse 10 times in a single run.',
    icon: '☕',
    check: (run) => (run.horseTapsRun || 0) >= 10
  },
  {
    id: 'secret_veil_1',
    name: 'Sunbeam Nap',
    description: 'Keep heat above 80% for 30 consecutive seconds.',
    icon: '☀️',
    check: (run) => run.comboHeat >= 0.8
  },
  {
    id: 'secret_veil_2',
    name: 'Slip the Mask',
    description: 'Trigger a Veil Slip golden event.',
    icon: '🎭',
    check: (run) => run.buffs.some((b) => b.kind === 'veil_slip')
  },
  {
    id: 'secret_veil_3',
    name: 'Reptilian Royalty',
    description: 'Draft 3 Reptilian perks in a single run.',
    icon: '👑',
    check: (run) => run.activePerks.length >= 3
  },
  {
    id: 'secret_veil_4',
    name: 'Too Close to the Lamp',
    description: 'Survive an Inspector Boss with max suspicion.',
    icon: '⚠️',
    check: (run) => run.veilSuspicion >= 90
  },
  {
    id: 'secret_veil_5',
    name: 'Cozy Camouflage',
    description: 'Unlock the Thermal Lens in the Meta-Tree.',
    icon: '🔮',
    check: (_run, meta) => meta.thermalLensUnlocked
  },
  {
    id: 'secret_veil_6',
    name: 'Warm Stone Connoisseur',
    description: 'Complete shift 30 without missing a rent payment.',
    icon: '☕',
    check: (run) => run.shift >= 30
  },
  {
    id: 'secret_veil_7',
    name: 'The True Face',
    description: 'Discover all 12 Patron Profiles.',
    icon: '🕵️',
    check: (_run, meta) => Object.keys(meta.discoveredPatrons).length >= 12
  }
];
