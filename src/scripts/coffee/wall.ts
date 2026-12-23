/**
 * Where each cup stands on the counter.
 *
 * The counter is `cols` cups wide, laid on a grid of half cups so a short row
 * can sit in the middle. A favourite takes two cups each way, with smaller ones
 * filling in beside it. Every ending is a full band or a centred row at least
 * half as wide as the counter.
 */
export interface Spot {
  /** 1-based half-cup column, and 1-based row. */
  readonly col: number;
  readonly row: number;
  readonly big: boolean;
}

/** `big` says which cups are favourites, in the order they are to be read. */
export function layoutCups(big: readonly boolean[], cols: number): Spot[] {
  // One cup on its own is always given the room.
  if (big.length === 1) return [{ col: cols - 1, row: 1, big: true }];
  const spots = new Array<Spot>(big.length);
  const smalls: number[] = [];
  const bigs: number[] = [];
  big.forEach((favourite, index) => (favourite && cols >= 3 ? bigs : smalls).push(index));

  let row = 1;
  let s = 0;
  let b = 0;
  let bands = 0;
  /** Favourites and small cups are each in order; take whichever comes next. */
  const bigIsNext = () => b < bigs.length && (s >= smalls.length || bigs[b] < smalls[s]);
  const lay = (index: number, col: number, at: number, favourite = false) => {
    spots[index] = { col, row: at, big: favourite };
  };
  const centred = (indexes: readonly number[]) => {
    indexes.forEach((index, i) => lay(index, cols - indexes.length + 1 + 2 * i, row));
    row += 1;
  };

  /** Favourites with no saucer to themselves stand with the others, in order. */
  const demote = (count: number) => {
    smalls.push(...bigs.splice(b, count));
    smalls.splice(s, smalls.length - s, ...smalls.slice(s).sort((x, y) => x - y));
  };

  while (s < smalls.length || b < bigs.length) {
    const left = smalls.length - s;
    const beside = 2 * (cols - 2);
    if (bigIsNext()) {
      // A band has to be filled, and must not leave a cup or two trailing under it.
      const under = left - beside + (bigs.length - b - 1);
      if (left >= beside && (under === 0 || under >= cols / 2)) {
        // The favourite steps left, right, then middle, so no two bands match.
        const at = [0, cols - 2, Math.floor((cols - 2) / 2)][bands++ % 3];
        lay(bigs[b++], at * 2 + 1, row, true);
        for (let r = 0; r < 2; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            if (c !== at && c !== at + 1) lay(smalls[s++], c * 2 + 1, row + r);
          }
        }
        row += 2;
      } else {
        demote(left < beside ? bigs.length - b : 1);
      }
      continue;
    }
    // Not enough for another row: the favourites still to come make it up.
    if (b < bigs.length && left < cols) {
      demote(bigs.length - b);
      continue;
    }
    // Share a short ending between the last two rows rather than strand a few cups.
    const rest = smalls.length - s + (bigs.length - b);
    if (rest > cols && rest < cols * 1.5) {
      const all = [...smalls.slice(s), ...bigs.slice(b)].sort((x, y) => x - y);
      const first = Math.ceil(all.length / 2);
      centred(all.slice(0, first));
      centred(all.slice(first));
      break;
    }
    const take = Math.min(cols, left);
    centred(smalls.slice(s, s + take));
    s += take;
  }
  return spots;
}
