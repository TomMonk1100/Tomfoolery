/**
 * Measuring for the giant letters.
 *
 * Titles are set to an exact width of the painting, so the build needs to know
 * how wide a word is in Gasoek One. Advances are in thousandths of an em, read
 * from the font file.
 */
const ADVANCE: Record<string, number> = {
  ' ': 261, '!': 351, '&': 810, "'": 279, '’': 279, ',': 288, '-': 396, '.': 297, ':': 288, '?': 666,
  '0': 720, '1': 720, '2': 720, '3': 720, '4': 720, '5': 720, '6': 720, '7': 720, '8': 720, '9': 720,
  A: 808, B: 753, C: 772, D: 756, E: 659, F: 653, G: 774, H: 778, I: 364, J: 530, K: 776, L: 663, M: 945,
  N: 765, O: 774, P: 740, Q: 808, R: 753, S: 729, T: 752, U: 742, V: 774, W: 1030, X: 799, Y: 756, Z: 707,
  a: 639, b: 706, c: 655, d: 697, e: 661, é: 661, f: 469, g: 694, h: 698, i: 333, j: 421, k: 690, l: 388,
  m: 990, n: 684, o: 668, p: 695, q: 695, r: 543, s: 610, t: 454, u: 680, v: 700, w: 949, x: 686, y: 706, z: 601,
};

/** Each O is a round thing in a rim, a touch wider than the letter it replaces. */
export const O_SIZE = 0.74;
export const O_ADVANCE = 0.75;

const TRACKING = -0.012;

export function emWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    width += char === 'o' || char === 'O' ? O_ADVANCE : (ADVANCE[char] ?? 660) / 1000;
    width += TRACKING;
  }
  return Math.round(width * 1000) / 1000;
}
