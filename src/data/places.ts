/**
 * The places behind each page. All but the Moon are paintings from the Sky
 * Window, lit three ways (day, dusk, night) and cut out from their sky, so a
 * title can stand behind the skyline. Fractions are measured on the painting.
 */
export type PlaceId = 'homestead' | 'ranch' | 'lake' | 'town' | 'moon';

export interface PlaceSpec {
  /** Height of the horizon or roofline the letters stand behind. */
  readonly horizon: number;
  /** Left edge of the narrow phone crop, and its width when it is not the usual one. */
  readonly crop: number;
  readonly cropWidth?: number;
  /** The place has a tree: titles pass behind its limbs and in front of its leaves. */
  readonly woven?: boolean;
  /** Where the water starts. The title and the sky are reflected in it. */
  readonly water?: number;
}

export const PLACES: Readonly<Record<PlaceId, PlaceSpec>> = {
  homestead: { horizon: 0.48, crop: 190 / 1672, woven: true },
  ranch: { horizon: 0.51, crop: 520 / 1672, woven: true },
  lake: { horizon: 0.47, crop: 90 / 1672, water: 0.532 },
  town: { horizon: 0.75, crop: 930 / 1672 },
  moon: { horizon: 0.62, crop: 0.2, cropWidth: 0.66 },
};

/** The phone crops are 740 of the painting's 1672 pixels. */
export const PHONE_CROP_WIDTH = 740 / 1672;
