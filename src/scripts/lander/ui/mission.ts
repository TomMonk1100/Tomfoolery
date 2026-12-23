import type { assessApproach } from '../landing';

/** Small, pure screen fragments for the flight flow. Kept outside the game
 * controller so the copy and failure guidance are testable. */

export const collisionAdvice = { title: 'Collision', next: 'Steer clear of the amber warning markers.' };

/** Capture the actual miss before the crash animation or a new attempt changes the ship. */
export function touchdownAdvice(contact: ReturnType<typeof assessApproach>, x: number, angleLimit: number) {
  const { landing, target, relativeX, limit } = contact;
  if (landing.reason === 'off-pad') {
    const side = x < target.xStart ? 'left' : 'right';
    const speed = Math.round(landing.totalSpeed);
    const fast = speed >= limit ? ` You were also too fast: ${speed}, and safe is under ${Math.ceil(limit)}.` : '';
    return { title: 'Missed the pad', next: `You landed ${side} of the flags. Aim between them.${fast}` };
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
  const controls = touch
    ? 'Hold the orange button for thrust. The arrows tilt the ship.'
    : 'Hold Space or ↑ for thrust. Tilt with ← and →.';
  return `<div class="deck"><h2>How to play</h2><ol>
    <li>${controls} Tilt and thrust to travel, then tilt back to stop.</li>
    <li>Land at each camp to pick up its crew and refuel. Come down upright, between the flags, with your speed in the green.</li>
    <li>Land at base to finish the level. Each rescue adds an upgrade choice. You can leave someone behind if fuel is tight.</li>
    <li>If you crash, a spare ship starts from your last pad.</li>
  </ol><button data-action="back-to-menu" class="deck__go">Back</button></div>`;
}
