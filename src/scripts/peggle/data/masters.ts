/**
 * The four playable Masters for Roast & Bounce.
 * Every image path references Tom's real cutouts, stickers, or latte discs in public/images/.
 * Zero newly drawn Snoopy or character art.
 */
import type { MasterDef, MasterId } from '../sim/types';

export const MASTERS: Readonly<Record<MasterId, MasterDef>> = {
  snoopy: {
    id: 'snoopy',
    name: 'Snoopy',
    title: 'Ace of the porch',
    powerName: 'Flying Ace Guide + Star Burst',
    powerDesc: 'Super Guide bounce preview for 2 turns, plus lights up 20% of remaining orange pegs right away.',
    passiveDesc: '15% bigger style shot bonuses.',
    fanfare: 'ode',
    accent: '#C53227',
    portrait: '/images/stickers/snoopy-flying-ace-480.webp',
    icon: '/images/coffee/discs/latte-snoopy-flower-240.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1.15,
    comboMult: 1,
  },
  scout: {
    id: 'scout',
    name: 'Scout',
    title: 'Backyard security',
    powerName: 'Fetch & Flippers',
    powerDesc: 'Pinball flippers and mug pyramid wings for 3 turns to keep shots alive.',
    passiveDesc: '18% wider mug and +2,500 Good Boy catch bonus.',
    fanfare: 'william-tell',
    accent: '#6A4023',
    portrait: '/images/cutouts/pet-scout.webp',
    icon: '/images/coffee/discs/latte-with-scout-240.webp',
    baseMugBonus: 1.18,
    catchBonus: 2500,
    styleMult: 1,
    comboMult: 1,
  },
  theo: {
    id: 'theo',
    name: 'Theo',
    title: 'Studio apprentice',
    powerName: 'Zoomies Multiball + Spooky Pounce',
    powerDesc: 'Splits your ball in two right now and lets both warp back from the bottom once.',
    passiveDesc: '20% faster combo multiplier growth and lively mood swaps.',
    fanfare: 'mountain-king',
    accent: '#14508F',
    portrait: '/images/theo-mouse/sitting.webp',
    moodSprites: {
      idle: '/images/theo-mouse/sitting.webp',
      happy: '/images/theo-mouse/tongue-out.webp',
      zoom: '/images/theo-mouse/zoomies.webp',
      dizzy: '/images/theo-mouse/dizzy.webp',
      sleep: '/images/theo-mouse/asleep.webp',
    },
    icon: '/images/theo-mouse/o-theo.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1,
    comboMult: 1.2,
  },
  barista: {
    id: 'barista',
    name: 'Barista',
    title: 'Breckenridge pour',
    powerName: 'Double Shot Espresso Blast',
    powerDesc: 'Next ball is a scorching fireball that pierces pegs and zaps 2 neighbors on every hit.',
    passiveDesc: 'Every 8th peg hit adds a 3x crema spark bonus.',
    fanfare: 'waltz',
    accent: '#00684A',
    portrait: '/images/cutouts/latte-flower.webp',
    icon: '/images/coffee/discs/latte-rosetta-doorway-240.webp',
    baseMugBonus: 1,
    catchBonus: 0,
    styleMult: 1,
    comboMult: 1,
  },
};

export const MASTER_LIST: readonly MasterDef[] = [
  MASTERS.snoopy,
  MASTERS.scout,
  MASTERS.theo,
  MASTERS.barista,
];

/** Latte discs used as subtle board watermarks behind the pegs. */
export const BOARD_ART_DISCS: readonly string[] = [
  '/images/coffee/discs/latte-snoopy-flower-240.webp',
  '/images/coffee/discs/latte-snoopy-hi-240.webp',
  '/images/coffee/discs/latte-art-snoopy-240.webp',
  '/images/coffee/discs/latte-art-snoopy-tie-240.webp',
  '/images/coffee/discs/latte-art-snoopy-stars-closeup-240.webp',
  '/images/coffee/discs/latte-with-scout-240.webp',
  '/images/coffee/discs/latte-rosetta-doorway-240.webp',
  '/images/coffee/discs/latte-art-bear-tulip-240.webp',
  '/images/coffee/discs/latte-heart-brown-cup-240.webp',
];
