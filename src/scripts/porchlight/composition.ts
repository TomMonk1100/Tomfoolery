import { sunPosition } from '../sky/astro';
import { BRECKENRIDGE_LAT, BRECKENRIDGE_LON } from '../sky/observer';

export const ROOM = { width: 1600, height: 900 } as const;

// A single exposure. Never sample the user's clock for a comparison shot.
export const STUDY = {
  seed: 17,
  time: '2026-09-09T18:52:00-05:00',
} as const;
export const sun = sunPosition(new Date(STUDY.time), BRECKENRIDGE_LAT, BRECKENRIDGE_LON);

/** Keep the loaf and Robin still. Bring the chair inside the narrow framing. */
/** On a narrow screen only part of the room fits, so the picture looks where the person is. */
export function frame(width: number, height: number, lookAt?: number) {
  const scale = Math.max(width / ROOM.width, height / ROOM.height);
  const seen = width / scale, crop = ROOM.width - seen;
  const left = lookAt === undefined || seen > 1000 ? crop * 0.56 : Math.max(0, Math.min(crop, lookAt - seen / 2));
  return {
    scale,
    x: -left * scale,
    // People stand on the floor, so a wide window loses ceiling, not feet.
    y: height - ROOM.height * scale,
    chairOffset: lookAt === undefined ? -Math.min(136, Math.max(0, crop - 500) * 0.5) : 0,
  };
}
