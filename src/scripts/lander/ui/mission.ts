/** Small, pure screen fragments for the flight flow. Kept outside the game
 * controller so the copy and failure guidance are testable. */

export type LandingFailure = 'off-pad' | 'too-fast' | 'tilted' | 'hazard';

export function crashAdvice(reason: LandingFailure) {
  switch (reason) {
    case 'off-pad': return { title: 'Missed the pad', next: 'Aim between the flags before you slow down.' };
    case 'too-fast': return { title: 'Hard landing', next: 'Tap thrust until your speed turns green.' };
    case 'tilted': return { title: 'Landed askew', next: 'Level the ship before the feet touch down.' };
    case 'hazard': return { title: 'Collision', next: 'Steer clear of the amber warning markers.' };
  }
}

export function flightLessonHtml(touch: boolean): string {
  const controls = touch ? 'Tap the arrows to rotate. Hold the orange button to slow down.' : 'Rotate with ← and →. Hold Space or ↑ to slow down.';
  return `<div class="mission-lesson"><h2>How to play</h2><ol><li>${controls}</li><li>Aim between the flags. Use short bursts to keep your speed in the green.</li><li>Touch down upright with both feet on the pad.</li></ol><button data-action="back-to-menu" class="mission-primary">Back</button></div>`;
}
