import { describe, expect, it } from 'vitest';
import { showsInPicture } from '../art/furniture/place';
import { findSpot } from '../panels/decorate';
import { ITEM_CATALOG, SHELL_ORDER, SHOP_CATALOG } from '../room/catalog';
import { rotatedSize, validateLayout } from '../room/grid';
import { validateState } from '../save/validate';
import { ALL_MOTIFS, FIRST_MOTIFS, MOTIF_CATALOG } from '../sim/drawer';
import { apply, createInitialState } from '../sim/engine';
import { ALL_WISHES, FIRST_WISHES, WISHES } from '../sim/wishes';
import type { PorchlightState } from '../sim/types';
import { gridPoint, floorPoint } from '../art/furniture/place';

const home = () => ({ ...createInitialState({ now: 0, seed: 3, movedIn: true }), coins: 5000 });

describe('shopping', () => {
  it('gives every purchase a valid place you can see, in every home', () => {
    for (const shellId of SHELL_ORDER) for (const ware of SHOP_CATALOG) {
      const def = ITEM_CATALOG[ware.catalogId];
      if (def.category === 'wearable' || def.incompatibleShells.includes(shellId)) continue;
      const start = home(), state: PorchlightState = { ...start, home: { ...start.home, shellId } };
      const res = apply(state, { type: 'buy_item', catalogId: ware.catalogId, actionId: `b-${ware.catalogId}`, expectedRevision: state.header.revision, now: 1 });
      expect(res.ok, ware.label).toBe(true);
      const item = res.state.home.inventory.at(-1)!;
      const layout = findSpot(res.state.home.layouts[shellId], res.state.home.inventory, item);
      expect(layout, `${ware.label} in ${shellId}`).not.toBeNull();
      expect(validateLayout(layout!, res.state.home.inventory).ok).toBe(true);
      const p = layout!.placements.find((q) => q.itemId === item.id)!;
      if (def.category === 'floor') {
        const { w, h } = rotatedSize(def.w, def.h, p.rotation);
        expect(showsInPicture(p.x + w / 2, p.y + h / 2), `${ware.label} hidden in ${shellId}`).toBe(true);
      }
    }
  });

  it('turns a touch on the floor back into the same square', () => {
    for (const [x, y] of [[1, 1], [6, 4], [11.5, 7.5], [0, 0]]) {
      const at = floorPoint(x, y), back = gridPoint(at.x, at.y);
      expect(back.x).toBeCloseTo(x, 1);
      expect(back.y).toBeCloseTo(y, 1);
    }
  });
});

describe('wishes', () => {
  const grant = (state: PorchlightState, n: number) => apply(state, { type: 'grant_wish', wish: state.home.life.wish.id, actionId: `w${n}`, expectedRevision: state.header.revision, now: n });

  it('tours the game first, then never repeats itself, and turns up every meme', () => {
    let state: PorchlightState = createInitialState({ now: 0, movedIn: true });
    const order: string[] = [];
    for (let n = 0; n < 40; n++) {
      const { id } = state.home.life.wish, before = state.coins;
      order.push(id);
      const res = grant(state, n);
      expect(res.ok).toBe(true);
      state = res.state;
      expect(state.coins).toBe(before + WISHES[id].coins);
      expect(state.home.life.wish.id).not.toBe(id);
    }
    expect(order.slice(0, FIRST_WISHES.length)).toEqual(FIRST_WISHES);
    expect(new Set(order).size).toBe(ALL_WISHES.length);
    expect(state.home.drawer.unlockedMotifs).toHaveLength(ALL_MOTIFS.length);
    expect(validateState(state).status).toBe('ok');
  });

  it('welcomes a home saved before there were wishes', () => {
    const old = structuredClone(createInitialState({ now: 0, movedIn: true })) as unknown as { home: { life: { wish?: unknown } } };
    delete old.home.life.wish;
    const check = validateState(old);
    expect(check.status).toBe('ok');
    if (check.status === 'ok') expect(check.state.home.life.wish.id).toBe(FIRST_WISHES[0]);
  });

  it('only pays for the wish that was made', () => {
    const state = createInitialState({ now: 0, movedIn: true });
    const res = apply(state, { type: 'grant_wish', wish: 'nap', actionId: 'x', expectedRevision: state.header.revision, now: 1 });
    expect(res.ok).toBe(false);
  });

  it('moves someone in with their own look and the first few memes', () => {
    const state = createInitialState({ now: 0 });
    const res = apply(state, { type: 'move_in', name: 'Wren', cardiganColor: 'mesquite', appearance: state.resident.appearance, actionId: 'm', expectedRevision: 0, now: 1 });
    expect(res.ok).toBe(true);
    expect(res.state.home.drawer.unlockedMotifs).toEqual(expect.arrayContaining([...FIRST_MOTIFS]));
    expect(new Set(ALL_MOTIFS.map((id) => MOTIF_CATALOG[id].title)).size).toBe(ALL_MOTIFS.length);
  });
});
