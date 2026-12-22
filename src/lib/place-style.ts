import { PHONE_CROP_WIDTH, type PlaceSpec } from '../data/places';
import { emWidth } from './giant';

/** How a title and its painting sit in the window. Everything is a fraction. */
export interface Framing {
  /** Title box on the painting: left edge, width and baseline. */
  readonly x?: number;
  readonly w?: number;
  readonly y?: number;
  /** Baseline on phones, when it needs to differ. */
  readonly yPhone?: number;
  /** Letter size as a fraction of the painting's width. The title then wraps inside `w`, for long ones. */
  readonly size?: number;
  /** Where the horizon sits in the window, 0 top to 1 bottom. */
  readonly rise?: number;
  readonly risePhone?: number;
  /** Slides the phone crop sideways, as a fraction of the window's width. */
  readonly shiftPhone?: number;
  /** Which part of the painting to keep when the window is narrower than it. */
  readonly focus?: number;
  readonly zoom?: number;
}

/** The numbers src/styles/place.css works from. */
export function placeStyle(spec: PlaceSpec, title: string, framing: Framing = {}): string {
  const { x = 0.04, w = 0.92, y = spec.horizon + 0.02, rise = spec.horizon + 0.08 } = framing;
  return Object.entries({
    hz: spec.horizon,
    rise,
    'rise-phone': framing.risePhone ?? rise,
    focus: framing.focus ?? 0.5,
    zoom: framing.zoom ?? 1,
    crop: spec.crop.toFixed(4),
    'crop-w': (spec.cropWidth ?? PHONE_CROP_WIDTH).toFixed(4),
    em: emWidth(title) || 1,
    tx: x,
    tw: w,
    ty: y,
    'ty-phone': framing.yPhone ?? y,
    'shift-phone': framing.shiftPhone ?? 0,
    shore: spec.water ?? 1,
    size: framing.size ?? 0,
  }).map(([key, value]) => `--${key}:${value}`).join(';');
}
