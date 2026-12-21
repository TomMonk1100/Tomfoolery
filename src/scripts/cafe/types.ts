export type Drink = 'hot' | 'lukewarm';

/** Things only a lizard does. */
export const TELLS = ['side_blink', 'forked_tongue', 'cheek_scales', 'lizard_tail'] as const;
/** What each tell can be mistaken for, in the same order. Anyone might do these. */
export const DECOYS = ['hard_blink', 'licked_lips', 'earring_glint', 'dog_tail'] as const;

export type Tell = (typeof TELLS)[number];
export type Decoy = (typeof DECOYS)[number];
export type FidgetKind = Tell | Decoy;

export interface PatronProfile {
  id: string;
  name: string;
  coatColor: string;
  accentColor: string;
  skinTone: string;
  scaleColor: string;
  hatStyle: 'none' | 'beanie' | 'fedora' | 'beret' | 'cap';
  glasses: boolean;
  secretNote: string;
}

export interface HumanProfile {
  name: string;
  note: string;
}
