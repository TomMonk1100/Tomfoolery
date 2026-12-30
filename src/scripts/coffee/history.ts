/** The pile Undo takes from. A cup is mostly bare, so only the parts with something in them are kept. */

import type { CupSnapshot, CupSnapshotView } from './milk';

export const STEPS_BACK = 40;
const RUN = 32;

/** A field with its empty runs left out. */
interface Packed {
  readonly length: number;
  readonly runs: Uint16Array;
  readonly values: Float32Array;
}

export interface PackedCup {
  readonly fields: readonly Packed[];
  readonly rest: Omit<CupSnapshot, 'fields'>;
}

function packField(field: Float32Array | Uint8Array): Packed {
  const runs: number[] = [];
  for (let at = 0; at < field.length; at += RUN) {
    const end = Math.min(field.length, at + RUN);
    for (let i = at; i < end; i++) {
      if (field[i] === 0) continue;
      runs.push(at / RUN);
      break;
    }
  }
  const values = new Float32Array(runs.length * RUN);
  runs.forEach((run, n) => values.set(field.subarray(run * RUN, (run + 1) * RUN), n * RUN));
  return { length: field.length, runs: Uint16Array.from(runs), values };
}

function openField({ length, runs, values }: Packed): Float32Array {
  const field = new Float32Array(length);
  runs.forEach((run, n) => {
    const at = run * RUN;
    field.set(values.subarray(n * RUN, n * RUN + Math.min(RUN, length - at)), at);
  });
  return field;
}

export function packCup({ fields, ...rest }: CupSnapshot | CupSnapshotView): PackedCup {
  return { fields: fields.map(packField), rest };
}

export function openCup({ fields, rest }: PackedCup): CupSnapshot {
  return { ...rest, fields: fields.map(openField) };
}

/** Put one on top, letting the oldest go. */
export function pileOn<T>(pile: T[], top: T): void {
  pile.push(top);
  if (pile.length > STEPS_BACK) pile.shift();
}
