import type { MetaNodeDef } from '../types';

export const META_NODES: MetaNodeDef[] = [
  // Roast Branch (6)
  {
    id: 'roast_1',
    name: 'Basal Warmth Stash',
    branch: 'roast',
    tier: 1,
    cost: 1,
    maxRank: 5,
    description: 'Start each shift with extra seed cash.',
    effectKey: 'start_cash',
    valuePerRank: 25
  },
  {
    id: 'roast_2',
    name: 'Heated Portafilter',
    branch: 'roast',
    tier: 2,
    cost: 2,
    maxRank: 5,
    requires: ['roast_1'],
    description: 'Boost active click power.',
    effectKey: 'click_mult',
    valuePerRank: 0.25
  },
  {
    id: 'roast_3',
    name: 'Deep Roaster Chamber',
    branch: 'roast',
    tier: 3,
    cost: 3,
    maxRank: 5,
    requires: ['roast_2'],
    description: 'Increase global coffee production speed.',
    effectKey: 'global_cps_mult',
    valuePerRank: 0.15
  },
  {
    id: 'roast_4',
    name: 'Wholesale Bean Contracts',
    branch: 'roast',
    tier: 4,
    cost: 5,
    maxRank: 4,
    requires: ['roast_3'],
    description: 'Discount station construction and upgrade costs.',
    effectKey: 'station_discount',
    valuePerRank: 0.04
  },
  {
    id: 'roast_5',
    name: 'Thermal Core Insulation',
    branch: 'roast',
    tier: 5,
    cost: 7,
    maxRank: 3,
    requires: ['roast_4'],
    description: 'Retain more heat between actions.',
    effectKey: 'heat_retention',
    valuePerRank: 0.20
  },
  {
    id: 'roast_6',
    name: 'Roastmaster Supremacy',
    branch: 'roast',
    tier: 6,
    cost: 12,
    maxRank: 2,
    requires: ['roast_5'],
    description: 'Ultimate mastery over bean roasting temperatures.',
    effectKey: 'roast_mastery',
    valuePerRank: 0.50
  },

  // Basking Branch (6)
  {
    id: 'basking_1',
    name: 'Infrared Spotting',
    branch: 'basking',
    tier: 1,
    cost: 1,
    maxRank: 5,
    description: 'Increase tip payouts when spotting customer tells.',
    effectKey: 'tell_tip_mult',
    valuePerRank: 0.35
  },
  {
    id: 'basking_2',
    name: 'Velvet Disguise Veil',
    branch: 'basking',
    tier: 2,
    cost: 2,
    maxRank: 4,
    requires: ['basking_1'],
    description: 'Enhance veil gain and inspector evasion.',
    effectKey: 'veil_gain_mult',
    valuePerRank: 0.25
  },
  {
    id: 'basking_3',
    name: 'Optimal UV Frequency',
    branch: 'basking',
    tier: 3,
    cost: 3,
    maxRank: 4,
    requires: ['basking_2'],
    description: 'Increase golden event spawn frequency.',
    effectKey: 'golden_freq_mult',
    valuePerRank: 0.15
  },
  {
    id: 'basking_4',
    name: 'Draft Oracle',
    branch: 'basking',
    tier: 4,
    cost: 4,
    maxRank: 3,
    requires: ['basking_3'],
    description: 'Gain extra rerolls during perk drafts.',
    effectKey: 'draft_rerolls',
    valuePerRank: 1
  },
  {
    id: 'basking_5',
    name: 'Expanded Draft Horizon',
    branch: 'basking',
    tier: 5,
    cost: 8,
    maxRank: 1,
    requires: ['basking_4'],
    description: 'Present an additional perk choice during drafts.',
    effectKey: 'draft_choices',
    valuePerRank: 1
  },
  {
    id: 'basking_6',
    name: 'Thermal Vision Lens',
    branch: 'basking',
    tier: 6,
    cost: 10,
    maxRank: 1,
    requires: ['basking_5'],
    description: 'Unlock the permanent Thermal Lens feature.',
    effectKey: 'thermal_lens',
    valuePerRank: 1
  },

  // Midnight Branch (6)
  {
    id: 'midnight_1',
    name: 'Sub-Lease Negotiation',
    branch: 'midnight',
    tier: 1,
    cost: 2,
    maxRank: 4,
    description: 'Reduce shift rent obligations.',
    effectKey: 'rent_discount',
    valuePerRank: 0.05
  },
  {
    id: 'midnight_2',
    name: 'Nocturnal Siphon',
    branch: 'midnight',
    tier: 2,
    cost: 2,
    maxRank: 4,
    requires: ['midnight_1'],
    description: 'Increase offline earnings rate.',
    effectKey: 'offline_rate',
    valuePerRank: 0.15
  },
  {
    id: 'midnight_3',
    name: 'Shedding Catalyst',
    branch: 'midnight',
    tier: 3,
    cost: 4,
    maxRank: 5,
    requires: ['midnight_2'],
    description: 'Multiply scale rewards on ascension.',
    effectKey: 'scale_mult',
    valuePerRank: 0.20
  },
  {
    id: 'midnight_4',
    name: 'Rich Crema Infusion',
    branch: 'midnight',
    tier: 4,
    cost: 6,
    maxRank: 3,
    requires: ['midnight_3'],
    description: 'Enhance crema production multipliers.',
    effectKey: 'crema_boost',
    valuePerRank: 0.015
  },
  {
    id: 'midnight_5',
    name: 'Cozy Solarium Patio',
    branch: 'midnight',
    tier: 5,
    cost: 7,
    maxRank: 3,
    requires: ['midnight_4'],
    description: 'Increase maximum patron capacity.',
    effectKey: 'patron_cap',
    valuePerRank: 1
  },
  {
    id: 'midnight_6',
    name: 'Complimentary Carafe',
    branch: 'midnight',
    tier: 6,
    cost: 11,
    maxRank: 2,
    requires: ['midnight_5'],
    description: 'Start shifts with pre-installed drip carafes.',
    effectKey: 'free_start_carafe',
    valuePerRank: 1
  }
];

export const META_NODE_MAP: Record<string, MetaNodeDef> = Object.fromEntries(
  META_NODES.map((node) => [node.id, node])
);
