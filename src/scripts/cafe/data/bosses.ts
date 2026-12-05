import type { BossModifier } from '../types';

export const BOSSES: BossModifier[] = [
  {
    id: 'inspector_hugh_mann',
    name: 'Routine Temperature Check',
    inspectorName: 'Inspector Hugh Mann',
    description: 'Checking if ambient temperatures match standard mammalian comfort guidelines.',
    quotaMult: 1.15,
    cpsMult: 0.90,
    clickMult: 1.0,
    heatDecayMult: 1.20,
    suspicionMult: 1.25,
    scaleReward: 2
  },
  {
    id: 'auditor_s_caley',
    name: 'Health & Humidity Audit',
    inspectorName: 'Auditor S. Caley',
    description: 'Inspecting steam wand pressure and overall air moisture levels.',
    quotaMult: 1.20,
    cpsMult: 0.95,
    clickMult: 0.90,
    heatDecayMult: 1.10,
    suspicionMult: 1.35,
    scaleReward: 3
  },
  {
    id: 'chief_b_asker',
    name: 'Basking Lamp Compliance',
    inspectorName: 'Chief B. Asker',
    description: 'Verifying that ultraviolet fixtures conform strictly to municipal zoning codes.',
    quotaMult: 1.25,
    cpsMult: 1.0,
    clickMult: 0.85,
    heatDecayMult: 1.30,
    suspicionMult: 1.45,
    scaleReward: 4
  },
  {
    id: 'agent_r_eptile',
    name: 'All-Human Census',
    inspectorName: 'Agent R. Eptile',
    description: 'Cross-referencing customer blinking patterns and posture stability.',
    quotaMult: 1.30,
    cpsMult: 0.85,
    clickMult: 1.10,
    heatDecayMult: 1.40,
    suspicionMult: 1.60,
    scaleReward: 5
  },
  {
    id: 'commissioner_m_olt',
    name: 'Spring Shedding Inspection',
    inspectorName: 'Commissioner M. Olt',
    description: 'Strict search for stray epidermal flakes behind the pastry counter.',
    quotaMult: 1.35,
    cpsMult: 1.10,
    clickMult: 0.95,
    heatDecayMult: 1.50,
    suspicionMult: 1.80,
    scaleReward: 6
  },
  {
    id: 'grand_sommelier_v_iper',
    name: 'The Secret Menu Tasting',
    inspectorName: 'Grand Sommelier V. Iper',
    description: 'Demanding immediate verification of the clandestine warm stone brew collection.',
    quotaMult: 1.45,
    cpsMult: 1.20,
    clickMult: 1.20,
    heatDecayMult: 1.60,
    suspicionMult: 2.0,
    scaleReward: 7
  }
];

export const BOSS_MAP: Record<string, BossModifier> = Object.fromEntries(
  BOSSES.map((boss) => [boss.id, boss])
);
