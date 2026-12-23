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
export function frame(width: number, height: number) {
  const scale = Math.max(width / ROOM.width, height / ROOM.height);
  const crop = ROOM.width - width / scale;
  return {
    scale,
    x: -crop * 0.56 * scale,
    y: (height - ROOM.height * scale) / 2,
    chairOffset: -Math.min(136, Math.max(0, crop - 500) * 0.5),
  };
}
