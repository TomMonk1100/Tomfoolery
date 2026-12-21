/**
 * Geographic Reference Manifest, Illustrated Scene Anchors & Camera Presets
 * for the Breckenridge Sky Window.
 *
 * Strictly separates:
 *  1. Verified geographic reference points (public records, bearings derived via formula)
 *  2. Illustrated scene anchors (art placement, provenance, precision class)
 *  3. Camera framing presets (subject bounds, desired horizon & zoom policy)
 *
 * Owner privacy: uses only the public simulation origin (`BRECKENRIDGE_TOWN_OBSERVER`).
 */

import {
  BRECKENRIDGE_TOWN_OBSERVER,
  HUBBARD_BRIDGE_OBSERVER,
  bearingAndDistance,
  wrap360,
} from '../../sky/observer';

export type SceneViewId = 'ranch' | 'homestead' | 'town' | 'bridge-study';

/** Each independent panorama spans 180 degrees about its center. */
export const SCENE_VIEW_CENTERS: Readonly<Record<SceneViewId, number>> = {
  ranch: 0,
  homestead: 90,
  town: 160, // Illustrative view across Walker toward the southeast.
  'bridge-study': 270,
};
export type PrecisionClass = 'derived-neighborhood' | 'derived-landmark' | 'provisional' | 'illustrative';
export type VisibilityClass = 'direction-only' | 'hero' | 'foreground' | 'distant-water';

export interface GeographicReference {
  readonly observerId: string;
  readonly featureId: string;
  readonly kind: 'geographic-reference';
  readonly lat: number;
  readonly lon: number;
  readonly sourceId: string;
  readonly sourceUrl: string;
  readonly pointMeaning: string;
  readonly bearingPolicy: 'derived';
  readonly precisionClass: PrecisionClass;
  readonly visibility: VisibilityClass;
  readonly label: string;
  readonly note: string;
  readonly relatedView?: SceneViewId;
}

export interface IllustratedAnchor {
  readonly id: string;
  readonly viewId: SceneViewId;
  readonly label: string;
  readonly caption: string;
  readonly centerAzDeg: number;
  readonly spanAzDeg: number;
  readonly baseAltDeg: number;
  readonly topAltDeg: number;
  readonly precisionClass: PrecisionClass;
  readonly geographicRefId?: string;
  readonly relatedView?: SceneViewId;
  readonly accessibleAction?: string;
  readonly isInteractive?: boolean;
  readonly occlusionOpaque?: boolean;
}

export interface CameraPreset {
  readonly id: string;
  readonly viewId: SceneViewId;
  readonly label: string;
  readonly shortLabel: string;
  readonly title: string;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly subjectId?: string;
  /** Angular width of subject to fit cleanly inside safe viewport rect. */
  readonly fitWidthDeg?: number;
  /** Angular height of subject to fit cleanly inside safe viewport rect. */
  readonly fitHeightDeg?: number;
  readonly centerAltDeg?: number;
  readonly isPrimaryNav?: boolean;
}

/**
 * Published public reference points from docs/plans/site/Breckenridge-Sky-Window.md §4.
 * Bearings are computed from the town observer rather than hardcoded so formulas and
 * docs remain provably consistent.
 */
export const GEOGRAPHIC_REFERENCES: readonly GeographicReference[] = [
  {
    observerId: BRECKENRIDGE_TOWN_OBSERVER.id,
    featureId: 'stephens-courthouse',
    kind: 'geographic-reference',
    lat: 32.755849,
    lon: -98.904559,
    sourceId: 'unt-metapth940721',
    sourceUrl: 'https://texashistory.unt.edu/ark:/67531/metapth940721/',
    pointMeaning: 'historical-photo-record',
    bearingPolicy: 'derived',
    precisionClass: 'derived-neighborhood',
    visibility: 'hero',
    label: 'Stephens County Courthouse',
    note: 'West (~212 m). Verify roof center before using a tight reticle.',
  },
  {
    observerId: BRECKENRIDGE_TOWN_OBSERVER.id,
    featureId: 'burch-hotel',
    kind: 'geographic-reference',
    lat: 32.7552223,
    lon: -98.9022827,
    sourceId: 'thc-se-1122',
    sourceUrl:
      'https://www.thc.texas.gov/public/upload/preserve/survey/highway/Appendix%20C%20Inventory%20All%20Resources.pdf#page=151',
    pointMeaning: 'inventory-point-provisional',
    bearingPolicy: 'derived',
    precisionClass: 'provisional',
    visibility: 'hero',
    label: 'Former Burch Hotel',
    note: 'Provisional south (~53 m). Extremely sensitive to geocoding & origin offset; kept in illustrative town framing.',
  },
  {
    observerId: BRECKENRIDGE_TOWN_OBSERVER.id,
    featureId: 'us180-west-access',
    kind: 'geographic-reference',
    lat: 32.767802,
    lon: -99.014456,
    sourceId: 'tpwd-2015-table-2',
    sourceUrl:
      'https://tpwd.texas.gov/publications/pwdpubs/media/lake_survey/pwd_rp_t3200_1311_2015.pdf#page=14',
    pointMeaning: 'boat-ramp',
    bearingPolicy: 'derived',
    precisionClass: 'derived-landmark',
    visibility: 'direction-only',
    label: 'Toward the Mile-Long Bridge (US-180)',
    note: 'West (~10.57 km). Proxy for the bridge approach at Bob Clark Landing, not a surveyed bridge midpoint.',
    relatedView: 'bridge-study',
  },
  {
    observerId: BRECKENRIDGE_TOWN_OBSERVER.id,
    featureId: 'paul-prater-landing',
    kind: 'geographic-reference',
    lat: 32.817885,
    lon: -98.954127,
    sourceId: 'tpwd-2015-table-2',
    sourceUrl:
      'https://tpwd.texas.gov/publications/pwdpubs/media/lake_survey/pwd_rp_t3200_1311_2015.pdf#page=14',
    pointMeaning: 'boat-ramp',
    bearingPolicy: 'derived',
    precisionClass: 'derived-landmark',
    visibility: 'distant-water',
    label: 'Hubbard Creek Reservoir (Northwest)',
    note: 'Northwest (~8.44 km). Shows why the reservoir spans W to NW rather than due East.',
    relatedView: 'bridge-study',
  },
  {
    observerId: BRECKENRIDGE_TOWN_OBSERVER.id,
    featureId: 'lake-daniel',
    kind: 'geographic-reference',
    lat: 32.6483,
    lon: -98.8683,
    sourceId: 'twdb-r126-daniel',
    sourceUrl:
      'https://www.twdb.texas.gov/publications/reports/contracted_reports/doc/0704830752_R126update_damsandreservoirsinTexas.pdf#page=454',
    pointMeaning: 'reservoir-record',
    bearingPolicy: 'derived',
    precisionClass: 'derived-landmark',
    visibility: 'direction-only',
    label: 'Toward Lake Daniel',
    note: 'South-southeast (~12.36 km). Distinct body of water south of town.',
  },
];

/** Derived bearing and distance from the town observer for a geographic reference ID. */
export function resolveReferenceBearing(featureId: string) {
  const ref = GEOGRAPHIC_REFERENCES.find((r) => r.featureId === featureId);
  if (!ref) return null;
  const origin =
    ref.observerId === HUBBARD_BRIDGE_OBSERVER.id
      ? HUBBARD_BRIDGE_OBSERVER
      : BRECKENRIDGE_TOWN_OBSERVER;
  return {
    ref,
    ...bearingAndDistance(origin.lat, origin.lon, ref.lat, ref.lon),
  };
}

/**
 * Scene anchors belong to independent illustrations. Bearings are
 * illustrative framing coordinates, with public geographic references retained
 * where appropriate.
 */
export const TOWN_ILLUSTRATED_ANCHORS: readonly IllustratedAnchor[] = [
  {
    id: 'ranch-north', viewId: 'ranch', label: 'North Ranch',
    caption: 'Stephens County · Windmill & cattle',
    centerAzDeg: 0, spanAzDeg: 64, baseAltDeg: -22, topAltDeg: 18,
    precisionClass: 'illustrative', occlusionOpaque: false,
  },
  {
    id: 'sunrise-road-east', viewId: 'homestead', label: 'Sunrise Hills',
    caption: 'East toward Caddo · Live Oaks & Rolling Hills',
    centerAzDeg: 125, spanAzDeg: 44, baseAltDeg: -24, topAltDeg: 7,
    precisionClass: 'illustrative',
  },
  {
    id: 'homestead-house', viewId: 'homestead', label: 'Homestead',
    caption: 'Homestead · The front porch',
    centerAzDeg: 49, spanAzDeg: 55, baseAltDeg: -26, topAltDeg: 16,
    precisionClass: 'illustrative', occlusionOpaque: true,
  },
  {
    id: 'meadow-pets', viewId: 'homestead', label: 'Scout & Theo',
    caption: 'Homestead · Scout, Theo & the Porch Lantern',
    centerAzDeg: 90, spanAzDeg: 38, baseAltDeg: -26, topAltDeg: 10,
    precisionClass: 'illustrative', isInteractive: true,
    accessibleAction: 'Visit Scout and Theo at the homestead',
  },
  {
    id: 'burch-hotel-illust', viewId: 'town', label: 'Burch Hotel',
    caption: 'First National Bank · Former Burch Hotel',
    centerAzDeg: 134, spanAzDeg: 20, baseAltDeg: -8, topAltDeg: 32,
    precisionClass: 'illustrative', geographicRefId: 'burch-hotel',
    isInteractive: true, occlusionOpaque: true,
    accessibleAction: 'Inspect the Burch Hotel and rooftop B sign',
  },
  {
    id: 'walker-oaks-sw', viewId: 'town', label: 'Walker Street',
    caption: 'Walker Street · Thurber brick paving',
    centerAzDeg: 160, spanAzDeg: 24, baseAltDeg: -10, topAltDeg: 12,
    precisionClass: 'illustrative', occlusionOpaque: true,
  },
  {
    id: 'walker-derrick', viewId: 'town', label: 'Walker Street derrick',
    caption: 'Downtown Breckenridge · Oil derrick on Walker Street',
    centerAzDeg: 174, spanAzDeg: 16, baseAltDeg: -10, topAltDeg: 22,
    precisionClass: 'illustrative',
    isInteractive: true, occlusionOpaque: true,
    accessibleAction: 'Inspect the Walker Street derrick',
  },
  {
    id: 'hubbard-creek-nw', viewId: 'town', label: 'Hubbard Creek (NW)',
    caption: 'West & Northwest · Toward Hubbard Creek Reservoir',
    centerAzDeg: 270, spanAzDeg: 30, baseAltDeg: -14, topAltDeg: 8,
    precisionClass: 'derived-landmark', geographicRefId: 'paul-prater-landing',
    relatedView: 'bridge-study', isInteractive: true,
    accessibleAction: 'Open the Hubbard Creek Mile-Long Bridge study view',
  },
];

export const BRIDGE_STUDY_ANCHORS: readonly IllustratedAnchor[] = [
  {
    id: 'mile-long-bridge', viewId: 'bridge-study',
    label: 'Mile-Long Bridge (US-180)',
    caption: 'Hubbard Creek Reservoir · Mile-Long Bridge',
    centerAzDeg: 270, spanAzDeg: 110, baseAltDeg: -18, topAltDeg: 8,
    precisionClass: 'illustrative', isInteractive: true,
    accessibleAction: 'Read field note about the Mile-Long Bridge',
  },
];

/** Return only anchors belonging to the selected panorama. */
export function anchorsForView(viewId: SceneViewId): readonly IllustratedAnchor[] {
  return viewId === 'bridge-study'
    ? BRIDGE_STUDY_ANCHORS
    : TOWN_ILLUSTRATED_ANCHORS.filter((anchor) => anchor.viewId === viewId);
}

export const CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    id: 'north', viewId: 'ranch', label: 'Ranch', shortLabel: 'Ranch',
    title: 'Look toward ranchland, windmill & Polaris',
    yawDeg: 0, pitchDeg: 4, subjectId: 'ranch-north',
    fitWidthDeg: 64, fitHeightDeg: 34, centerAltDeg: 2, isPrimaryNav: true,
  },
  {
    id: 'east', viewId: 'homestead', label: 'Homestead', shortLabel: 'Homestead',
    title: 'Look toward the homestead, porch, Scout & Theo',
    yawDeg: 90, pitchDeg: 2, subjectId: 'homestead-house',
    fitWidthDeg: 54, fitHeightDeg: 36, centerAltDeg: -4, isPrimaryNav: true,
  },
  {
    id: 'west', viewId: 'town', label: 'Town', shortLabel: 'Town',
    title: 'Look across Walker Street toward the bank and derrick',
    yawDeg: 160, pitchDeg: 4, subjectId: 'burch-hotel-illust',
    fitWidthDeg: 66, fitHeightDeg: 44, centerAltDeg: 8, isPrimaryNav: true,
  },
  {
    id: 'nw-lake', viewId: 'bridge-study', label: 'Bridge', shortLabel: 'Bridge',
    title: 'Look toward Hubbard Creek Reservoir and the Mile-Long Bridge',
    yawDeg: 270, pitchDeg: 4, subjectId: 'mile-long-bridge',
    fitWidthDeg: 82, fitHeightDeg: 32, centerAltDeg: 2, isPrimaryNav: true,
  },
  // Retain established preset IDs for saved preferences and deep links.
  {
    id: 'south', viewId: 'homestead', label: 'Scout & Theo', shortLabel: 'Pets',
    title: 'Frame Scout, Theo & the porch',
    yawDeg: 100, pitchDeg: -2, subjectId: 'meadow-pets',
    fitWidthDeg: 34, fitHeightDeg: 36, centerAltDeg: -4,
  },
  {
    id: 'burch', viewId: 'town', label: 'Burch Hotel', shortLabel: 'Burch',
    title: 'Frame the Burch Hotel crown and rooftop green B sign',
    yawDeg: 134, pitchDeg: 11, subjectId: 'burch-hotel-illust',
    fitWidthDeg: 28, fitHeightDeg: 42, centerAltDeg: 12,
  },
  {
    id: 'derrick', viewId: 'town', label: 'Walker Street derrick', shortLabel: 'Derrick',
    title: 'Frame the Walker Street derrick',
    yawDeg: 174, pitchDeg: 6, subjectId: 'walker-derrick',
    fitWidthDeg: 42, fitHeightDeg: 34, centerAltDeg: 6,
  },
  {
    id: 'lookup', viewId: 'town', label: 'Look Up', shortLabel: 'Look up',
    title: 'Tilt skyward to 65° overhead context', yawDeg: 160, pitchDeg: 65,
  },
  {
    id: 'zenith', viewId: 'town', label: 'Straight Up', shortLabel: 'Zenith',
    title: 'Look straight overhead (+90°)', yawDeg: 0, pitchDeg: 90,
  },
  {
    id: 'bridge-default', viewId: 'bridge-study', label: 'At the Bridge', shortLabel: 'Bridge',
    title: 'Study view across Hubbard Creek Reservoir Mile-Long Bridge (US-180)',
    yawDeg: 270, pitchDeg: 4, subjectId: 'mile-long-bridge',
    fitWidthDeg: 82, fitHeightDeg: 32, centerAltDeg: 2,
  },
];

// Legacy full-circle town lookups for callers outside its 180-degree view.
const LEGACY_TOWN_ANCHORS: readonly IllustratedAnchor[] = [
  ...TOWN_ILLUSTRATED_ANCHORS.filter((anchor) => anchor.viewId === 'town' || anchor.viewId === 'ranch')
    .map((anchor) => anchor.id === 'hubbard-creek-nw' ? { ...anchor, centerAzDeg: 316, spanAzDeg: 46 } : anchor),
  {
    id: 'sunrise-road-east', viewId: 'town', label: 'Sunrise Hills',
    caption: 'East toward Caddo · Live Oaks & Rolling Hills',
    centerAzDeg: 90, spanAzDeg: 68, baseAltDeg: -24, topAltDeg: 7,
    precisionClass: 'illustrative',
  },
  {
    id: 'lake-daniel-sse', viewId: 'town', label: 'Toward Lake Daniel',
    caption: 'Southern Hills · Toward Lake Daniel (SSE)',
    centerAzDeg: 162, spanAzDeg: 28, baseAltDeg: -10, topAltDeg: 6,
    precisionClass: 'derived-landmark', geographicRefId: 'lake-daniel',
  },
];

export const COMPASS_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function compassLabelFromYaw(yawDeg: number): string {
  const idx = Math.round(wrap360(yawDeg) / 45) % 8;
  return COMPASS_8[idx];
}

function angularDistDeg(a: number, b: number): number {
  const diff = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(diff);
}

/**
 * Resolves the active scene caption from camera pose with angular hysteresis
 * so captions never flicker near boundaries. Reports `Overhead` when pitched high.
 */
export function resolveSceneCaption(
  viewId: SceneViewId,
  yawDeg: number,
  pitchDeg: number,
  prevAnchorId: string | null = null
): { anchorId: string; label: string; caption: string; isOverhead: boolean } {
  if (pitchDeg >= 58 || (prevAnchorId === 'overhead' && pitchDeg >= 50)) {
    return {
      anchorId: 'overhead',
      label: 'Overhead',
      caption: viewId === 'bridge-study' ? 'Overhead · Hubbard Creek Sky' : 'Overhead · Breckenridge Sky',
      isOverhead: true,
    };
  }

  // Older callers may still ask for captions outside the town panorama.
  // Preserve their geographic lookup while keeping visible views independent.
  const townOffset = angularDistDeg(yawDeg, SCENE_VIEW_CENTERS.town);
  const anchors = viewId === 'town' && (townOffset > 90 || angularDistDeg(yawDeg, 90) < 34)
    ? LEGACY_TOWN_ANCHORS
    : anchorsForView(viewId);
  const wYaw = wrap360(yawDeg);

  let best = anchors[0];
  let bestScore = Infinity;
  for (const anchor of anchors) {
    const dist = angularDistDeg(wYaw, anchor.centerAzDeg);
    const hysteresisBonus = prevAnchorId === anchor.id ? 6 : 0;
    const score = dist / Math.max(10, anchor.spanAzDeg * 0.5) - hysteresisBonus * 0.1;
    if (score < bestScore) {
      bestScore = score;
      best = anchor;
    }
  }

  return {
    anchorId: best.id,
    label: best.label,
    caption: best.caption,
    isOverhead: false,
  };
}
