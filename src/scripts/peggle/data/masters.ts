/**
 * The 8 illustrated jungle animal guardians for Jungle Bounce.
 * Three start unlocked (Kiko, Tiki, Koa) and five unlock through play.
 * Every animal changes your ball appearance, physics feel, and active green-peg power.
 */
import type { BiomeId, MasterDef, MasterId, SaveData } from '../sim/types';

export const BOARD_BIOMES: Readonly<Record<BiomeId, string>> = {
  canopy: '/images/jungle/bg-canopy.webp',
  ruins: '/images/jungle/bg-ruins.webp',
  falls: '/images/jungle/bg-falls.webp',
  sanctuary: '/images/jungle/bg-sanctuary.webp',
};

export const MASTERS: Readonly<Record<MasterId, MasterDef>> = {
  monkey: {
    id: 'monkey',
    name: 'Kiko',
    species: 'Capuchin monkey',
    title: 'Canopy trickster',
    ballName: 'Coconut orb',
    ballDesc: '14% bouncier rebounds that ping-pong deep into gem clusters.',
    ballStyle: 'coconut',
    ballRadiusMult: 1.0,
    gravityMult: 1.0,
    restitutionMult: 1.14,
    launchSpeedMult: 1.0,
    orangePointsMult: 1.0,
    powerName: 'Triple Coconut Split',
    powerDesc: 'Splits your active ball into 3 bouncing coconuts right on impact.',
    passiveDesc: '+14% livelier bounce off every gem and stone block.',
    starter: true,
    unlockHint: 'Starter animal',
    fanfare: 'ode',
    color: '#D97706',
    accent: '#F59E0B',
    portrait: '/images/jungle/animal-monkey.webp',
    icon: '/images/jungle/animal-monkey.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.05,
    comboMult: 1,
  },
  toucan: {
    id: 'toucan',
    name: 'Tiki',
    species: 'Emerald toucan',
    title: 'Sky scout',
    ballName: 'Feather orb',
    ballDesc: '16% lighter gravity for floaty, surgical bank shots.',
    ballStyle: 'feather',
    ballRadiusMult: 0.96,
    gravityMult: 0.84,
    restitutionMult: 1.02,
    launchSpeedMult: 1.0,
    orangePointsMult: 1.0,
    powerName: 'Canopy Sight',
    powerDesc: 'Reveals your bounce path for 2 turns and lights 20% of remaining orange gems.',
    passiveDesc: 'Floaty low-gravity arc and +15% style shot bonuses.',
    starter: true,
    unlockHint: 'Starter animal',
    fanfare: 'waltz',
    color: '#0D9488',
    accent: '#2DD4BF',
    portrait: '/images/jungle/animal-toucan.webp',
    icon: '/images/jungle/animal-toucan.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.15,
    comboMult: 1,
  },
  tortoise: {
    id: 'tortoise',
    name: 'Koa',
    species: 'Ancient tortoise',
    title: 'Temple keeper',
    ballName: 'Moss boulder',
    ballDesc: '18% larger boulder that cracks bronze armor in one heavy smash.',
    ballStyle: 'boulder',
    ballRadiusMult: 1.18,
    gravityMult: 1.06,
    restitutionMult: 0.96,
    launchSpeedMult: 0.96,
    orangePointsMult: 1.0,
    powerName: 'Temple Flippers',
    powerDesc: 'Raises bamboo flippers and pyramid guards on the canoe for 3 turns.',
    passiveDesc: 'One-hit armor smash, 18% wider canoe, and +2,500 catch bonus.',
    starter: true,
    unlockHint: 'Starter animal',
    fanfare: 'william-tell',
    color: '#15803D',
    accent: '#4ADE80',
    portrait: '/images/jungle/animal-tortoise.webp',
    icon: '/images/jungle/animal-tortoise.webp',
    baseMugBonus: 1.18,
    catchBonus: 2500,
    styleMult: 1,
    comboMult: 1,
  },
  frog: {
    id: 'frog',
    name: 'Zuzu',
    species: 'Poison dart frog',
    title: 'Lotus sprinter',
    ballName: 'Venom droplet',
    ballDesc: 'Splashes 1 nearby unlit gem on every orange hit.',
    ballStyle: 'venom',
    ballRadiusMult: 0.95,
    gravityMult: 0.98,
    restitutionMult: 1.06,
    launchSpeedMult: 1.02,
    orangePointsMult: 1.0,
    powerName: 'Spore Nova',
    powerDesc: 'Unleashes a glowing 115px toxin blast that lights every nearby gem.',
    passiveDesc: 'Every orange gem hit splashes venom onto 1 adjacent unlit gem.',
    starter: false,
    unlockHint: 'Clear 1 stage',
    fanfare: 'mountain-king',
    color: '#06B6D4',
    accent: '#67E8F9',
    portrait: '/images/jungle/animal-frog.webp',
    icon: '/images/jungle/animal-frog.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.05,
    comboMult: 1.05,
  },
  jaguar: {
    id: 'jaguar',
    name: 'Raya',
    species: 'Clouded jaguar',
    title: 'Twilight hunter',
    ballName: 'Comet claw',
    ballDesc: '20% faster launch speed and crisp, aggressive combos.',
    ballStyle: 'comet',
    ballRadiusMult: 0.98,
    gravityMult: 1.02,
    restitutionMult: 1.05,
    launchSpeedMult: 1.2,
    orangePointsMult: 1.0,
    powerName: 'Phantom Pounce',
    powerDesc: 'Marks your ball to warp straight back to the top twice from the bottom.',
    passiveDesc: '25% stronger combo multiplier growth across every bounce.',
    starter: false,
    unlockHint: '12-gem combo or 1 win',
    fanfare: 'mountain-king',
    color: '#B45309',
    accent: '#FBBF24',
    portrait: '/images/jungle/animal-jaguar.webp',
    icon: '/images/jungle/animal-jaguar.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1,
    comboMult: 1.25,
  },
  eel: {
    id: 'eel',
    name: 'Volt',
    species: 'Storm river eel',
    title: 'Grotto spark',
    ballName: 'Storm sphere',
    ballDesc: 'Arcs river lightning to the nearest unhit gem every 4th bounce.',
    ballStyle: 'storm',
    ballRadiusMult: 1.0,
    gravityMult: 0.96,
    restitutionMult: 1.04,
    launchSpeedMult: 1.04,
    orangePointsMult: 1.0,
    powerName: 'Tempest Chain',
    powerDesc: 'Zaps up to 5 nearby unhit gems immediately, prioritizing oranges.',
    passiveDesc: 'Every 4th peg bounce discharges a lightning arc.',
    starter: false,
    unlockHint: 'Reach Stage 3',
    fanfare: 'ode',
    color: '#2563EB',
    accent: '#60A5FA',
    portrait: '/images/jungle/animal-eel.webp',
    icon: '/images/jungle/animal-eel.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1,
    comboMult: 1.1,
  },
  macaw: {
    id: 'macaw',
    name: 'Sol',
    species: 'Sunfire macaw',
    title: 'Solar sovereign',
    ballName: 'Solar ember',
    ballDesc: 'Scores +25% on every orange gem with a fiery trail.',
    ballStyle: 'ember',
    ballRadiusMult: 1.02,
    gravityMult: 0.94,
    restitutionMult: 1.04,
    launchSpeedMult: 1.08,
    orangePointsMult: 1.25,
    powerName: 'Solar Flare',
    powerDesc: 'Turns your next shot into a scorching fireball that pierces and zaps.',
    passiveDesc: 'Orange sun-gems pay +25% base points on every hit.',
    starter: false,
    unlockHint: 'Beat a 5-stage run',
    fanfare: 'william-tell',
    color: '#DC2626',
    accent: '#FB7185',
    portrait: '/images/jungle/animal-macaw.webp',
    icon: '/images/jungle/animal-macaw.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.1,
    comboMult: 1.05,
  },
  chameleon: {
    id: 'chameleon',
    name: 'Moku',
    species: 'Prism chameleon',
    title: 'Veil mystic',
    ballName: 'Prism pearl',
    ballDesc: 'Hold Phase (Shift/Space) anytime to ghost right through blue gems.',
    ballStyle: 'prism',
    ballRadiusMult: 0.98,
    gravityMult: 0.95,
    restitutionMult: 1.03,
    launchSpeedMult: 1.02,
    orangePointsMult: 1.05,
    powerName: 'Chameleon Mirage',
    powerDesc: 'Spawns a mirage twin ball and transforms 2 blue gems into purple multipliers.',
    passiveDesc: 'Always-on ghost phase through blue gems while holding Shift or Space.',
    starter: false,
    unlockHint: '2 Mid-Air Clinks or 150k score',
    fanfare: 'waltz',
    color: '#9333EA',
    accent: '#C084FC',
    portrait: '/images/jungle/animal-chameleon.webp',
    icon: '/images/jungle/animal-chameleon.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.15,
    comboMult: 1.1,
  },
};

export const MASTER_LIST: readonly MasterDef[] = [
  MASTERS.monkey,
  MASTERS.toucan,
  MASTERS.tortoise,
  MASTERS.frog,
  MASTERS.jaguar,
  MASTERS.eel,
  MASTERS.macaw,
  MASTERS.chameleon,
];

export const STARTER_ANIMALS: readonly MasterId[] = ['monkey', 'toucan', 'tortoise'];

export const BOARD_ART_DISCS: readonly string[] = [
  BOARD_BIOMES.canopy,
  BOARD_BIOMES.ruins,
  BOARD_BIOMES.falls,
  BOARD_BIOMES.sanctuary,
];

export function isAnimalUnlockedByStats(id: MasterId, save: SaveData): boolean {
  if (STARTER_ANIMALS.includes(id)) return true;
  if (save.unlockedAnimals.includes(id)) return true;
  switch (id) {
    case 'frog':
      return save.stagesCleared >= 1;
    case 'jaguar':
      return save.maxCombo >= 12 || save.multiplayerWins >= 1;
    case 'eel':
      return save.highestStage >= 3;
    case 'macaw':
      return save.runsWon >= 1;
    case 'chameleon':
      return save.totalClinks >= 2 || save.bestSoloScore >= 150000;
    default:
      return false;
  }
}

export function getUnlockProgress(
  id: MasterId,
  save: SaveData,
): { unlocked: boolean; label: string; pct: number } {
  if (isAnimalUnlockedByStats(id, save)) {
    return { unlocked: true, label: 'Unlocked', pct: 100 };
  }
  switch (id) {
    case 'frog':
      return { unlocked: false, label: `Clear 1 stage (${save.stagesCleared}/1)`, pct: Math.min(100, save.stagesCleared * 100) };
    case 'jaguar': {
      const pCombo = Math.min(100, Math.round((save.maxCombo / 12) * 100));
      return { unlocked: false, label: `12-gem combo (${save.maxCombo}/12) or win 1 board`, pct: pCombo };
    }
    case 'eel':
      return {
        unlocked: false,
        label: `Reach Stage 3 (${save.highestStage}/3)`,
        pct: Math.min(100, Math.round((save.highestStage / 3) * 100)),
      };
    case 'macaw':
      return { unlocked: false, label: `Beat a 5-stage run (${save.runsWon}/1)`, pct: save.runsWon >= 1 ? 100 : 0 };
    case 'chameleon': {
      const pScore = Math.min(100, Math.round((save.bestSoloScore / 150000) * 100));
      const pClink = Math.min(100, Math.round((save.totalClinks / 2) * 100));
      return {
        unlocked: false,
        label: `2 clinks (${save.totalClinks}/2) or 150k score`,
        pct: Math.max(pScore, pClink),
      };
    }
    default:
      return { unlocked: false, label: MASTERS[id].unlockHint, pct: 0 };
  }
}
