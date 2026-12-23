import { paintMeme } from '../art/kitty';
import { ALL_MOTIFS, MOTIF_CATALOG, type MotifId, type PlacementSlot } from '../sim/drawer';
import type { PorchlightState } from '../sim/types';
import type { CommandBody, SendResult } from '../ui';
import { button, el, picture, redraw, type Child } from './kit';

const PLACES: readonly { slot: PlacementSlot; label: string; done: string }[] = [
  { slot: 'wall_frame', label: 'Hang it up', done: 'On the wall' },
  { slot: 'wearable_shirt', label: 'Wear it', done: 'On the shirt' },
  { slot: 'fridge_magnet', label: 'Stick it up', done: 'On the cupboard' },
];

export interface MemeHooks {
  send(body: CommandBody): Promise<SendResult>;
  show(id: MotifId): void;
  makeYourOwn(): void;
}

/** Archival risograph prints and stickers. Tap one to frame or wear it. */
export function mountMemes(host: HTMLElement, start: PorchlightState, hooks: MemeHooks) {
  let state = start, chosen: MotifId | null = null, key = '';
  const small = new Map<MotifId, HTMLCanvasElement>();
  const thumb = (id: MotifId) => {
    let c = small.get(id);
    if (!c) small.set(id, c = picture(132, 144, (ctx) => paintMeme(ctx, id, 132, 144)));
    return c;
  };
  const designOf = (id: MotifId) => state.home.drawer.designs.find((d) => d.sourceKind === 'motif' && d.sourceId === id);

  async function place(id: MotifId, slot: PlacementSlot) {
    const design = designOf(id);
    if (!design) return;
    const { placements } = state.home.drawer;
    const mine = placements.find((p) => p.designId === design.id && p.slot === slot);
    if (mine) return void hooks.send({ type: 'remove_placement', placementId: mine.id });
    await hooks.send({
      type: 'place_design',
      placement: { id: `place-${slot}`, designId: design.id, slot, offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 0 },
    });
  }

  function render(force = false) {
    const { drawer } = state.home;
    const next = JSON.stringify([chosen, drawer.unlockedMotifs, drawer.placements, drawer.designs.length]);
    if (!force && next === key) return;
    key = next;
    const have = ALL_MOTIFS.filter((id) => drawer.unlockedMotifs.includes(id));
    const left = ALL_MOTIFS.length - have.length;
    const design = chosen && designOf(chosen);
    const rows: Child[] = [
      chosen && el('div', { className: 'pl-panel-top pl-meme-acts' }, el('strong', {}, `“${MOTIF_CATALOG[chosen].title}”`), el('div', { className: 'pl-row' }, ...PLACES.map(({ slot, label, done }) => {
        const on = drawer.placements.some((p) => p.designId === design?.id && p.slot === slot);
        const act = button(on ? `✓ ${done}` : label, 'pl-btn pl-btn-small', () => void place(chosen!, slot));
        act.setAttribute('aria-pressed', String(on));
        return act;
      }))),
      el('p', { className: 'pl-note' }, `${have.length} of ${ALL_MOTIFS.length} collected. ${left ? 'Completing goals turns up new prints.' : 'That’s the full print archive.'}`),
      el('div', { className: 'pl-memes' }, ...have.map((id) => {
        const b = button(thumb(id), 'pl-meme', () => { chosen = id; render(true); hooks.show(id); }, MOTIF_CATALOG[id].title);
        b.setAttribute('aria-pressed', String(chosen === id));
        return b;
      }), ...Array.from({ length: left }, () => el('div', { className: 'pl-meme pl-meme-secret', aria: { hidden: 'true' } }, '?'))),
      button('Make your own', 'pl-btn', hooks.makeYourOwn),
    ];
    redraw(host, rows);
  }
  render();
  return { update(next: PorchlightState) { state = next; render(); } };
}
