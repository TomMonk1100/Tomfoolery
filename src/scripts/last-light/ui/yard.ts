/** The shipyard, and the Forge, which is the shipyard with a shelf. Everything it knows comes from problem() and computeStats(). */
import { cells, COLS, computeStats, problem, ROWS } from '../sim/build';
import { PART } from '../sim/parts';
import { buy, leave, mend, move, place, restock, restockPrice, sell, stow } from '../sim/run';
import { HOLD, type Run } from '../sim/run-types';
import type { Build, Placed } from '../sim/types';
import { button, h, s, type Child } from './dom';
import { icon, shortName } from './icons';
import { bestWith, placedAt, statList } from './stats';

export interface YardHost {
  signal: AbortSignal;
  run(): Run;
  set(next: Run): void;          // keeps it, saves it and redraws
  redraw(): void;
  unlocked(): string[];
  focus(key: string): void;      // where focus goes after the next redraw
  knows(id: string): boolean;    // has the player done this before
  learn(id: string): void;
  extra(run: Run): Child;        // the co-pilot picker at a Forge
}
type Sel = { from: 'hold' | 'build' | 'shelf'; index: number };

const partAt = (b: Build, col: number, row: number) => b.parts.findIndex((p) => cells(p).some(([x, y]) => x === col && y === row));
const sellPrice = (id: string) => Math.floor(PART[id].cost * 0.4);
const where = (col: number, row: number) => `column ${col + 1}, row ${row + 1}`;

export function createYard(host: YardHost) {
  let carried: Sel | null = null, cursor = { col: 2, row: 2 }, said = '', undo: Run[] = [], ignoreClick = false;
  let drag: { sel: Sel; x: number; y: number; moved: boolean; ghost: HTMLElement | null } | null = null;
  let el: HTMLElement | null = null;

  const partOf = (run: Run, sel: Sel): Placed | null => {
    if (sel.from === 'shelf') { const o = run.phase.at === 'forge' ? run.phase.offers[sel.index] : null; return o ? { part: o.part, col: 0, row: 0 } : null; }
    return (sel.from === 'hold' ? run.hold : run.build.parts)[sel.index] ?? null;
  };
  /** The ship as it would be if the carried part were put at col,row, or null. */
  function hypothetical(run: Run, sel: Sel, col: number, row: number): Build | null {
    const p = partOf(run, sel);
    if (!p) return null;
    const rest = run.build.parts.filter((_, i) => sel.from !== 'build' || i !== sel.index);
    const q = placedAt(rest, p, col, row);
    return q && { parts: [...rest, q] };
  }
  const fits = (run: Run, sel: Sel, col: number, row: number) => { const b = hypothetical(run, sel, col, row); return !!b && !problem(b); };

  function edit(next: Run, message = '') {
    const run = host.run();
    if (next === run) return false;
    undo.push(run);
    carried = null;
    said = message;
    host.set(next);
    return true;
  }
  function drop(col: number, row: number) {
    const run = host.run(), sel = carried!;
    if (sel.from === 'shelf') return;
    if (sel.from === 'build' && partAt(run.build, col, row) === sel.index && placedAt(run.build.parts.filter((_, i) => i !== sel.index), run.build.parts[sel.index], col, row)?.col === run.build.parts[sel.index].col && run.build.parts[sel.index].row === row) { carried = null; said = ''; host.redraw(); return; }
    const hypo = hypothetical(run, sel, col, row);
    if (!hypo) { said = partAt(run.build, col, row) >= 0 ? 'Two parts are in the same place.' : 'That part is outside the frame.'; host.redraw(); return; }
    const q = hypo.parts[hypo.parts.length - 1];
    if (PART[q.part].class === 'boiler') host.learn('boiler');
    const next = sel.from === 'hold' ? place(run, sel.index, q.col, q.row) : move(run, sel.index, q.col, q.row);
    if (next === run) { carried = null; said = problem(hypo) ?? ''; host.redraw(); return; }
    host.focus(`cell-${col}-${row}`);
    edit(next);
  }
  function toHold() {
    const run = host.run(), sel = carried;
    if (!sel || sel.from !== 'build') return;
    if (!edit(stow(run, sel.index))) { said = run.hold.length >= HOLD ? 'The hold is full.' : ''; host.redraw(); }
  }
  function cellPressed(col: number, row: number) {
    const run = host.run(), at = partAt(run.build, col, row);
    cursor = { col, row };
    if (carried && carried.from !== 'shelf') { drop(col, row); return; }
    const bell = run.build.parts[at]?.part === 'core';
    said = bell ? `The Bell. ${PART.core.text}` : '';
    carried = at >= 0 && !bell ? { from: 'build', index: at } : null;
    host.focus(`cell-${col}-${row}`);
    host.redraw();
  }
  function holdPressed(i: number, byKey: boolean) {
    const run = host.run(), p = run.hold[i];
    if (carried?.from === 'build' && !p) { toHold(); return; }
    const same = carried?.from === 'hold' && carried.index === i;
    said = '';
    if (p && !same) {
      const key = pickUp(run, i);
      if (byKey) host.focus(key);
    } else carried = null;
    host.redraw();
  }
  /** Picks a part out of the hold and says which square should take the focus. */
  function pickUp(run: Run, index: number) {
    const p = run.hold[index], best = bestWith(run.build, p.part, run.act), q = best?.parts[best.parts.length - 1];
    carried = { from: 'hold', index };
    said = '';
    if (q) cursor = { col: q.col, row: q.row };
    return `cell-${cursor.col}-${cursor.row}`;
  }
  function goBack() {
    const back = undo.pop();
    if (!back) return;
    carried = null;
    said = 'Undone.';
    host.set(back);
  }

  /** Shows what would change if the carried part went here, without redrawing. */
  function preview(col: number | null, row = 0) {
    if (!el) return;
    const run = host.run();
    let after: Build | null = null;
    if (carried && carried.from !== 'shelf' && col !== null) after = hypothetical(run, carried, col, row);
    else if (carried && carried.from !== 'build') { const p = partOf(run, carried); after = p && bestWith(run.build, p.part, run.act); }
    el.querySelector('.ll-stats')?.replaceWith(statList(run.build, after, run.act));
    el.querySelector('.ll-ghost-cells')?.replaceChildren();
    if (after && col !== null) {
      const q = after.parts[after.parts.length - 1];
      for (const [x, y] of cells(q)) el.querySelector('.ll-ghost-cells')?.append(s('rect', { x: x + 0.08, y: ROWS - 1 - y + 0.08, width: 0.84, height: 0.84 }));
    }
  }
  function glow() {
    const run = host.run();
    el?.querySelectorAll<HTMLElement>('.ll-cell').forEach((c) => c.classList.toggle('ll-fits', !!carried && carried.from !== 'shelf' && fits(run, carried, Number(c.dataset.col), Number(c.dataset.row))));
  }

  const under = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.ll-cell, .ll-slot') ?? null;
  function endDrag(e: PointerEvent, cancelled: boolean) {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.ghost?.remove();
    if (!d.moved) return;
    ignoreClick = true;
    setTimeout(() => { ignoreClick = false; }, 60);
    const over = cancelled ? null : under(e);
    if (over?.classList.contains('ll-cell')) drop(Number(over.dataset.col), Number(over.dataset.row));
    else if (over && d.sel.from === 'build') toHold();
    else { carried = null; host.redraw(); }
  }
  const { signal } = host;
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
      const p = partOf(host.run(), drag.sel);
      if (!p || !el) { drag = null; return; }
      drag.moved = true;
      carried = drag.sel;
      drag.ghost = h('div', { class: 'll-drag', 'aria-hidden': true }, icon(p.part), h('span', {}, shortName(p.part)));
      el.append(drag.ghost);
      glow();
    }
    const box = el!.getBoundingClientRect();
    drag.ghost!.style.transform = `translate(${e.clientX - box.left}px, ${e.clientY - box.top}px)`;
    const over = under(e);
    preview(over?.classList.contains('ll-cell') ? Number(over.dataset.col) : null, Number(over?.dataset.row));
  }, { signal });
  window.addEventListener('pointerup', (e) => endDrag(e, false), { signal });
  window.addEventListener('pointercancel', (e) => endDrag(e, true), { signal });
  const startDrag = (e: Event, sel: Sel) => {
    const p = e as PointerEvent;
    if (p.button === 0) drag = { sel, x: p.clientX, y: p.clientY, moved: false, ghost: null };
  };

  function keys(e: KeyboardEvent) {
    const target = (e.target as HTMLElement).closest<HTMLElement>('.ll-cell');
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (target && step[e.key]) {
      e.preventDefault();
      const col = Math.max(0, Math.min(COLS - 1, Number(target.dataset.col) + step[e.key][0])), row = Math.max(0, Math.min(ROWS - 1, Number(target.dataset.row) + step[e.key][1]));
      el?.querySelector<HTMLElement>(`[data-key="cell-${col}-${row}"]`)?.focus();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (!carried && target) { const i = partAt(host.run().build, Number(target.dataset.col), Number(target.dataset.row)); if (i >= 0 && host.run().build.parts[i].part !== 'core') carried = { from: 'build', index: i }; else if (i >= 0) { said = 'It cannot be moved or sold.'; host.redraw(); } }
      toHold();
    } else if (e.key === 'Escape' && carried) {
      e.stopPropagation();
      carried = null;
      host.redraw();
    } else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); goBack(); }
  }

  function board(run: Run) {
    const stats = computeStats(run.build), sel = carried?.from === 'build' ? carried.index : -1;
    const gridCells: Child[] = [], blocks: Child[] = [], pipes: Child[] = [];
    for (let row = ROWS - 1; row >= 0; row--) for (let col = 0; col < COLS; col++) {
      const at = partAt(run.build, col, row), p = run.build.parts[at];
      const label = p ? `${PART[p.part].name}${stats.hot[at] ? ', running hot' : ''}${p.broken ? ', broken' : ''}` : 'empty';
      const b = button(`cell-${col}-${row}`, `ll-cell${carried && carried.from !== 'shelf' && fits(run, carried, col, row) ? ' ll-fits' : ''}`, () => { if (!ignoreClick) cellPressed(col, row); });
      b.style.gridArea = `${ROWS - row} / ${col + 1}`;
      Object.assign(b.dataset, { col: String(col), row: String(row) });
      b.setAttribute('aria-label', `${where(col, row)}: ${label}`);
      b.tabIndex = cursor.col === col && cursor.row === row ? 0 : -1;
      b.addEventListener('focus', () => { cursor = { col, row }; el?.querySelectorAll<HTMLElement>('.ll-cell').forEach((c) => { c.tabIndex = c === b ? 0 : -1; }); preview(col, row); });
      b.addEventListener('pointerenter', () => { if (!drag) preview(col, row); });
      if (p && p.part !== 'core') b.addEventListener('pointerdown', (e) => startDrag(e, { from: 'build', index: at }));
      gridCells.push(b);
    }
    run.build.parts.forEach((p, i) => {
      const d = PART[p.part];
      const block = h('div', { class: `ll-block ll-c-${d.class}${stats.hot[i] ? ' ll-hot' : ''}${p.broken ? ' ll-broken' : ''}${i === sel ? ' ll-sel' : ''}`, 'aria-hidden': true },
        icon(p.part), p.broken ? null : h('span', {}, shortName(p.part)), stats.hot[i] ? h('b', {}, '♨') : null, p.broken ? h('em', {}, 'broken') : null);
      block.style.gridArea = `${ROWS - p.row - d.h + 1} / ${p.col + 1} / span ${d.h} / span ${d.w}`;
      blocks.push(block);
      if (!stats.hot[i]) return;
      for (const boiler of run.build.parts) {
        if (PART[boiler.part].class !== 'boiler' || boiler.broken || boiler === p) continue;
        const pair = cells(boiler).flatMap((a) => cells(p).map((c) => [a, c] as const)).find(([a, c]) => {
          const dx = Math.abs(a[0] - c[0]), dy = Math.abs(a[1] - c[1]);
          return boiler.part === 'star-boiler' ? Math.max(dx, dy) === 1 : dx + dy === 1;
        });
        if (!pair) continue;
        const [a, c] = pair;
        pipes.push(s('path', { d: `M${a[0] + 0.5 + (c[0] - a[0]) * 0.34} ${ROWS - a[1] - 0.5 - (c[1] - a[1]) * 0.34}L${a[0] + 0.5 + (c[0] - a[0]) * 0.66} ${ROWS - a[1] - 0.5 - (c[1] - a[1]) * 0.66}` }));
      }
    });
    const grid = h('div', { class: 'll-board', role: 'group', 'aria-label': 'Ship frame, row 1 at the bottom', keydown: keys as (e: Event) => void, pointerleave: () => { if (!drag) preview(null); } },
      gridCells, blocks, s('svg', { class: 'll-pipes', viewBox: `0 0 ${COLS} ${ROWS}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, pipes, s('g', { class: 'll-ghost-cells' })));
    return grid;
  }

  function hold(run: Run) {
    return h('div', { class: 'll-hold', role: 'group', 'aria-label': 'Hold', keydown: keys as (e: Event) => void }, h('span', { class: 'll-label' }, 'Hold'), Array.from({ length: HOLD }, (_, i) => {
      const p = run.hold[i];
      const b = h('button', { type: 'button', class: `ll-slot${p ? '' : ' ll-empty'}${carried?.from === 'hold' && carried.index === i ? ' ll-sel' : ''}${p?.broken ? ' ll-broken' : ''}`, 'data-key': `hold-${i}`, 'aria-label': p ? `Hold: ${PART[p.part].name}` : 'Hold: empty place' },
        p ? [icon(p.part), h('span', {}, shortName(p.part))] : null);
      b.addEventListener('click', (e) => { if (!ignoreClick) holdPressed(i, e.detail === 0); });
      if (p) b.addEventListener('pointerdown', (e) => startDrag(e, { from: 'hold', index: i }));
      return b;
    }));
  }

  /** What the chosen part is, and what can be done with it. */
  function card(run: Run) {
    const p = carried && partOf(run, carried);
    if (!carried || !p) {
      return h('div', { class: 'll-card', 'aria-live': 'polite' }, h('p', {}, said || 'Drag a part, or tap it and then a square. Parts next to a boiler run hot.'));
    }
    const d = PART[p.part];
    return h('div', { class: 'll-card', 'aria-live': 'polite' },
      h('p', {}, carried.from === 'hold' && p.part === 'boiler' && !host.knows('boiler') ? h('strong', { class: 'll-teachline' }, 'Put it next to something. ') : null,
        h('b', {}, `${d.name}. `), d.text, d.hotText ? h('span', { class: 'll-hottext' }, ` ♨ ${d.hotText}`) : null),
      said ? h('p', { class: 'll-why' }, said) : null);
  }

  /** What can be done with the chosen part. It takes the place of Undo and Fly. */
  function choices(run: Run, p: Placed): Child[] {
    const index = carried!.index, from = carried!.from, forge = run.phase.at === 'forge';
    const actions: Child[] = [];
    if (from === 'shelf') {
      const offer = run.phase.at === 'forge' ? run.phase.offers[index]! : null;
      const can = !!offer && buy(run, index) !== run;
      const b = button('buy', 'll-btn', () => { const next = buy(run, index); if (next === run) return; undo = []; carried = null; said = `Bought. It is in the hold.`; host.set(next); }, `Buy for ${offer?.price}`);
      b.disabled = !can;
      actions.push(b, can ? null : h('span', { class: 'll-why' }, run.scrap < (offer?.price ?? 0) ? 'Not enough scrap.' : 'The hold is full.'));
    } else {
      if (p.broken) {
        const b = button('mend', 'll-btn', () => { if (from === 'build') edit(mend(run, index), 'Mended.'); }, forge ? 'Mend, free' : 'Mend for 10');
        b.disabled = from !== 'build' || mend(run, index) === run;
        actions.push(b);
      }
      if (from === 'build') actions.push(button('stow', 'll-btn', toHold, 'To hold'));
      actions.push(button('sell', 'll-btn', () => edit(sell(run, from, index), `Sold for ${sellPrice(p.part)} scrap.`), `Sell ${sellPrice(p.part)}`));
    }
    return [...actions, button('cancel', 'll-btn', () => { carried = null; said = ''; host.redraw(); }, from === 'hold' ? 'Keep in hold' : 'Done')];
  }

  function shelf(run: Run) {
    if (run.phase.at !== 'forge') return null;
    const price = restockPrice(run);
    const again = button('restock', 'll-btn ll-restock', () => { const next = restock(run, host.unlocked()); if (next === run) return; undo = []; carried = null; said = 'Fresh stock.'; host.set(next); }, `New stock ${price}`);
    again.disabled = restock(run, host.unlocked()) === run;
    return h('div', { class: 'll-shelf', role: 'group', 'aria-label': 'Shelf' }, run.phase.offers.map((o, i) => {
      if (!o) return h('span', { class: 'll-slot ll-empty' }, 'Sold');
      return button(`shelf-${i}`, `ll-slot ll-r-${PART[o.part].rarity}${carried?.from === 'shelf' && carried.index === i ? ' ll-sel' : ''}`, () => { carried = { from: 'shelf', index: i }; said = ''; host.redraw(); },
        icon(o.part), h('span', {}, shortName(o.part)), h('i', {}, String(o.price)));
    }), again, host.extra(run));
  }

  function screen(): HTMLElement {
    const run = host.run(), why = problem(run.build), forge = run.phase.at === 'forge';
    const go = button('fly', 'll-btn ll-main', () => { const next = leave(run); if (next === run) return; carried = null; undo = []; said = ''; host.set(next); }, forge ? 'Leave' : 'Fly');
    go.disabled = !!why;
    const back = button('undo', 'll-btn', goBack, 'Undo');
    back.disabled = !undo.length;
    const p = carried && partOf(run, carried);
    const after = p && carried!.from !== 'build' ? bestWith(run.build, p.part, run.act) : null;
    el = h('section', { class: `ll-menu ll-yard${forge ? ' ll-forge' : ''}${carried ? ' ll-carrying' : ''}`, 'aria-label': forge ? 'Forge' : 'Shipyard' },
      h('header', {}, h('h2', {}, forge ? 'Forge' : 'Shipyard'), h('p', {}, h('span', {}, `Scrap ${run.scrap}`), h('span', {}, `Lights ${run.lights}`))),
      shelf(run), board(run), statList(run.build, after, run.act), card(run), hold(run),
      h('footer', {}, p ? choices(run, p) : [h('p', { class: 'll-why', role: 'status' }, why ?? ''), back, go]));
    return el;
  }
  return { screen, pickUp, reset() { carried = null; undo = []; said = ''; cursor = { col: 2, row: 2 }; drag?.ghost?.remove(); drag = null; } };
}
