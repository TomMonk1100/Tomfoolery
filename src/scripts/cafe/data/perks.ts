import type { PerkDef } from '../types';

export const PERKS: PerkDef[] = [
  // Common (6)
  {
    id: 'extra_cream',
    name: 'Extra Cream Canister',
    rarity: 'common',
    upside: '+15% Global Coffee Production speed.',
    flavor: 'Always pressurized, always flowing.',
    effects: { globalCpsMult: 1.15 }
  },
  {
    id: 'ergonomic_portafilter',
    name: 'Ergonomic Portafilter',
    rarity: 'common',
    upside: '+25% Click Value power.',
    flavor: 'Your wrist thanks you; the coffee begs for mercy.',
    effects: { clickMult: 1.25 }
  },
  {
    id: 'cozy_bean_bag',
    name: 'Cozy Bean Bag Seat',
    rarity: 'common',
    upside: '+2 Patron capacity limit.',
    flavor: 'Patrons sink in and forget they need to leave.',
    effects: { patronCapBonus: 2 }
  },
  {
    id: 'steady_dial',
    name: 'Steady Grind Dial',
    rarity: 'common',
    upside: '-20% Heat decay rate for smoother pulling.',
    flavor: 'No more jammed burrs or scorched grounds.',
    effects: { heatDecayMult: 0.80 }
  },
  {
    id: 'warm_mug_display',
    name: 'Warm Mug Display',
    rarity: 'common',
    upside: '+30% Tip value from spotted tells.',
    flavor: 'Customers leave extra when they admire your ceramic collection.',
    effects: { tellTipMult: 1.30 }
  },
  {
    id: 'bulk_beans',
    name: 'Bulk Arabica Contract',
    rarity: 'common',
    upside: '-10% Shift rent obligations.',
    flavor: 'Buying in bulk keeps the landlord slightly at bay.',
    effects: { rentMult: 0.90 }
  },

  // Uncommon (6)
  {
    id: 'copper_boiler',
    name: 'Heavy Copper Boiler',
    rarity: 'uncommon',
    upside: '+35% Drip Carafe & Espresso Bar production.',
    flavor: 'Ancient thermal mass that hums with subterranean warmth.',
    effects: { stationMult: { drip_carafe: 1.35, espresso_bar: 1.35 } }
  },
  {
    id: 'double_shot_valve',
    name: 'Double-Walled Valve',
    rarity: 'uncommon',
    upside: '+50% Click Value and +10% Global CPS.',
    flavor: 'Push the handle just a little harder.',
    effects: { clickMult: 1.50, globalCpsMult: 1.10 }
  },
  {
    id: 'basking_light_timer',
    name: 'Automated Basking Timer',
    rarity: 'uncommon',
    upside: '+25% Golden event frequency.',
    flavor: 'Clicking or waiting, the rays find you right on schedule.',
    effects: { goldenFreqMult: 1.25 }
  },
  {
    id: 'thick_carapace_apron',
    name: 'Thick Carapace Apron',
    rarity: 'uncommon',
    upside: '-30% Suspicion growth rate.',
    flavor: 'Harder to pierce when inspectors start poking around.',
    effects: { suspicionRateMult: 0.70 }
  },
  {
    id: 'ceramic_shards',
    name: 'Shattered Ceramic Shards',
    rarity: 'uncommon',
    upside: 'Every 50 clicks spawns a Golden Croissant event.',
    flavor: 'Oops. That was an antique saucer.',
    effects: { clickSpawnsShardEvery: 50 }
  },
  {
    id: 'sunlit_window',
    name: 'South-Facing Bay Window',
    rarity: 'uncommon',
    upside: '+40% Golden event duration and +15% CPS.',
    flavor: 'The perfect spot to bask while brewing.',
    effects: { goldenDurationMult: 1.40, globalCpsMult: 1.15 }
  },

  // Rare (6)
  {
    id: 'molten_core_grinder',
    name: 'Molten Core Grinder',
    rarity: 'rare',
    upside: '+2.5x Global CPS.',
    downside: '+50% Suspicion rate from extreme heat fumes.',
    flavor: 'The beans are literally glowing inside the hopper.',
    effects: { globalCpsMult: 2.50, suspicionRateMult: 1.50 }
  },
  {
    id: 'shedding_station',
    name: 'Rear Alcove Shedding Rack',
    rarity: 'rare',
    upside: '-50% Shift rent and +4 Patron capacity.',
    downside: '-20% Global CPS.',
    flavor: 'Leaves a bit of mess behind the espresso machine, but saves on rent.',
    effects: { rentMult: 0.50, patronCapBonus: 4, globalCpsMult: 0.80 }
  },
  {
    id: 'gecko_grip_tamper',
    name: 'Gecko-Grip Precision Tamper',
    rarity: 'rare',
    upside: '+4x Click Value.',
    downside: '+25% Heat decay rate (cools down too fast).',
    flavor: 'Microscopic setae on the handle give superhuman tamping grip.',
    effects: { clickMult: 4.0, heatDecayMult: 1.25 }
  },
  {
    id: 'perpetual_motion_carafe',
    name: 'Perpetual Siphon Carafe',
    rarity: 'rare',
    upside: '+2x Drip Carafe & Sunlamp Booth production, plus -20% Rent.',
    flavor: 'It defies thermodynamics and local health ordinances.',
    effects: { stationMult: { drip_carafe: 2.0, sunlamp_booth: 2.0 }, rentMult: 0.80 }
  },
  {
    id: 'infrared_spectacles',
    name: 'Infrared Spotter Lenses',
    rarity: 'rare',
    upside: '+3x Tip value from tells and +50% Golden frequency.',
    downside: 'Headaches from constant heat vision.',
    flavor: 'You can see every blink, tail twitch, and warm-blooded heartbeat.',
    effects: { tellTipMult: 3.0, goldenFreqMult: 1.50 }
  },
  {
    id: 'secret_formula_jar',
    name: 'Grand Cayman Bean Jar',
    rarity: 'rare',
    upside: '+1.8x Global CPS and +50% Golden duration.',
    downside: '+30% Suspicion accumulation.',
    flavor: 'Smuggled through customs inside a hollowed-out log.',
    effects: { globalCpsMult: 1.80, goldenDurationMult: 1.50, suspicionRateMult: 1.30 }
  },

  // Reptilian (6)
  {
    id: 'cold_blooded_efficiency',
    name: 'Cold-Blooded Efficiency',
    rarity: 'reptilian',
    upside: '+5x Global CPS.',
    downside: 'Heat decay reduced to 0 (cannot cool down naturally).',
    flavor: 'Absolute metabolic stasis meets maximum throughput.',
    effects: { globalCpsMult: 5.0, heatDecayMult: 0.0 }
  },
  {
    id: 'shed_skin_apron',
    name: 'Molted Velvet Apron',
    rarity: 'reptilian',
    upside: '-80% Suspicion rate and +6 Patron capacity.',
    downside: 'Requires frequent sweeping of discarded epidermis.',
    flavor: 'Fresh skin every shift keeps the inspectors completely guessing.',
    effects: { suspicionRateMult: 0.20, patronCapBonus: 6 }
  },
  {
    id: 'basking_solarium_nexus',
    name: 'Grand Solarium Nexus',
    rarity: 'reptilian',
    upside: '+4x Grand Solarium & Cold Brew Vault production, +50% Click value.',
    downside: '+50% Shift rent.',
    flavor: 'The pinnacle of warm stone luxury.',
    effects: { stationMult: { grand_solarium: 4.0, cold_brew_vault: 4.0 }, clickMult: 1.50, rentMult: 1.50 }
  },
  {
    id: 'tail_sweep_barista',
    name: 'Prehensile Tail Steamer',
    rarity: 'reptilian',
    upside: 'Every 15 clicks spawns a Golden Croissant, +3x Click value.',
    downside: '+40% Suspicion rate from tail clearance incidents.',
    flavor: 'Multitasking with a 4-foot muscular tail is a barista superpower.',
    effects: { clickSpawnsShardEvery: 15, clickMult: 3.0, suspicionRateMult: 1.40 }
  },
  {
    id: 'sun_worshipper_pact',
    name: 'Ancient Sun Worshipper Pact',
    rarity: 'reptilian',
    upside: '+3x Golden event frequency & duration, +2x Global CPS.',
    downside: 'Rent doubles (+100%).',
    flavor: 'Praise be the great incandescent lamp in the sky.',
    effects: { goldenFreqMult: 3.0, goldenDurationMult: 3.0, globalCpsMult: 2.0, rentMult: 2.0 }
  },
  {
    id: 'apex_reptilian_dominion',
    name: 'Apex Reptilian Dominion',
    rarity: 'reptilian',
    upside: '+10x Global CPS and +5x Tip value from tells.',
    downside: 'Suspicion rate triples (+200%) and rent triples (+200%).',
    flavor: 'The disguise is completely off. The café is now a warm stone sanctuary.',
    effects: { globalCpsMult: 10.0, tellTipMult: 5.0, suspicionRateMult: 3.0, rentMult: 3.0 }
  }
];

export const PERK_MAP: Record<string, PerkDef> = Object.fromEntries(
  PERKS.map((perk) => [perk.id, perk])
);
