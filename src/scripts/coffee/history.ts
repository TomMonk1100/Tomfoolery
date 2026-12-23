/** The pile Undo takes from: whole cups, and the toothpick's much smaller ones. */

/** A whole cup is several megabytes; a drawing on its own is a few kilobytes. */
export const WHOLE_CUPS = 10;
export const STEPS_BACK = 60;

/** Put one on top, letting the oldest go. `snap` marks a whole cup. */
export function pileOn<T extends { snap?: unknown }>(pile: T[], top: T): void {
  pile.push(top);
  // Always from the bottom, so what is left is still in order.
  while (pile.filter((each) => each.snap).length > WHOLE_CUPS || pile.length > STEPS_BACK) pile.shift();
}
