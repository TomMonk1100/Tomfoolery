import type { assessApproach } from '../landing';

/** Small, pure screen fragments for the flight flow. Kept outside the game
 * controller so the copy and failure guidance are testable. */

export const collisionAdvice = { title: 'Collision', next: 'Steer clear of the amber warning markers.' };

/** Capture the actual miss before the crash animation or a new attempt changes the ship. */
export function touchdownAdvice(contact: ReturnType<typeof assessApproach>, x: number, angleLimit: number) {
  const { landing, target, relativeX, limit } = contact;
  if (landing.reason === 'off-pad') {
    const side = x < target.xStart ? 'left' : 'right';
    return { title: 'Missed the pad', next: `You landed ${side} of the flags. Aim for the center before your final burn.` };
  }
  if (landing.reason === 'tilt') {
    const degrees = (radians: number) => Math.round(radians * 180 / Math.PI);
    return { title: 'Landed askew', next: `Tilt at contact was ${degrees(landing.angle)}°. Level out below ${degrees(angleLimit)}°.` };
  }
  const speed = Math.round(landing.totalSpeed);
  const tip = landing.horizontalSpeed > landing.verticalSpeed
    ? `Tilt ${relativeX > 0 ? 'left' : 'right'} and thrust to cancel drift, then level out.`
    : 'Start braking higher and use short bursts near the pad.';
  return { title: 'Hard landing', next: `${speed} u/s at contact. Aim below ${Math.ceil(limit)} u/s. ${tip}` };
}

export function flightLessonHtml(touch: boolean): string {
  const controls = touch ? 'Tap the arrows to rotate. Hold the orange button to slow down.' : 'Rotate with ← and →. Hold Space or ↑ to slow down.';
  return `<div class="mission-lesson"><h2>How to play</h2><ol><li>${controls}</li><li>Aim between the flags. Use short bursts to keep your speed in the green.</li><li>Touch down upright with both feet on the pad.</li></ol><button data-action="back-to-menu" class="mission-primary">Back</button></div>`;
}
