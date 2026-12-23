import type { PorchlightState } from '../sim/types';
import { ITEM_CATALOG, SHOP_CATALOG, STARTER_IDS } from './catalog';
import { rotatedSize } from './grid';

export type RoomAction = 'bench' | 'chair' | 'nap' | 'toast' | 'mirror' | 'desk' | 'pat' | 'plate' | 'drawer' | 'garden';

export interface RoomEntry {
  id: string;
  label: string;
  where: string;
  text: string;
  action?: RoomAction;
  actionLabel?: string;
}

const BY_FAMILY: Record<string, { action: RoomAction; actionLabel: string }> = {
  table: { action: 'bench', actionLabel: 'Bake a loaf' },
  bed: { action: 'nap', actionLabel: 'Take a nap' },
  pantry: { action: 'toast', actionLabel: 'Have some toast' },
  mirror: { action: 'mirror', actionLabel: 'Look in the mirror' },
  window: { action: 'desk', actionLabel: 'Settle into Desk view' },
};

function place(x: number, y: number): string {
  const side = x < 4 ? 'on the left' : x > 8 ? 'on the right' : 'in the middle';
  return `${y < 2.5 ? 'Back wall' : y > 5 ? 'Near the front' : 'Halfway in'}, ${side}`;
}

export function residentLine(state: PorchlightState): string {
  const name = state.resident.name;
  const job = state.activity;
  if (!job) return `${name} wraps a loaf at the kitchen table by the window.`;
  if (job.kind === 'nap') return `${name} is taking a nap.`;
  const trade = { baker: 'baking', stitcher: 'sewing', gardener: 'garden' }[job.trade];
  const kind = { errand: 'errand', practice: 'practice', work_order: 'order' }[job.kind];
  return job.mode === 'home' ? `${name} is home, busy with a ${trade} ${kind}.` : `${name} is out on a ${trade} ${kind}.`;
}

/** Everything in the room as plain words, including what the picture crops out. */
export function describeRoom(state: PorchlightState): RoomEntry[] {
  const { home } = state;
  const items = new Map(home.inventory.map((i) => [i.id, i]));
  const labelOf = (id: string) => items.get(id)?.label ?? 'something';
  const entries: RoomEntry[] = [{ id: 'resident', label: state.resident.name, where: 'Here', text: residentLine(state) }];

  if (home.extraPlate) {
    entries.push({ id: 'plate', label: 'Extra plate', where: 'On the worktable', text: 'Something changed here since you left a slice out.', action: 'plate', actionLabel: 'Check the plate' });
  }
  if (home.life.pet.status !== 'just_us') {
    const pet = home.life.pet;
    entries.push({ id: 'pet', label: pet.name, where: 'Wherever is warmest', text: `A ${pet.species} who is not in any hurry.`, action: 'pat', actionLabel: `Give ${pet.name} a pat` });
  }

  const placed = [...home.layouts[home.shellId].placements].sort((a, b) => a.y - b.y || a.x - b.x || a.itemId.localeCompare(b.itemId));
  for (const p of placed) {
    const item = items.get(p.itemId);
    if (!item) continue;
    const def = ITEM_CATALOG[item.catalogId];
    const { w, h } = rotatedSize(def.w, def.h, p.rotation);
    entries.push({
      id: item.id,
      label: item.label,
      where: p.parentId ? `On the ${labelOf(p.parentId).toLowerCase()}` : def.category === 'finish' ? 'Every wall' : place(p.x + w / 2, p.y + h / 2),
      text: def.moment ? `${def.moment}.` : SHOP_CATALOG.find((s) => s.catalogId === item.catalogId)?.description ?? 'Came with the house.',
      ...(def.dressing ? {} : item.id === STARTER_IDS.chair ? { action: 'chair' as const, actionLabel: 'Move the chair' } : BY_FAMILY[def.family] ?? {}),
    });
  }
  entries.push({ id: 'wall-frame', label: 'Picture frame', where: 'Left wall', text: 'Holds anything you make in the Junk Drawer.', action: 'drawer', actionLabel: 'Open the Junk Drawer' });
  entries.push({ id: 'windowsill', label: 'Windowsill box', where: 'At the window', text: 'Herbs and a few flowers. Nothing in it can die.', action: 'garden', actionLabel: 'Tend the windowsill' });
  return entries;
}

/** One line for someone coming back. It never lists chores. */
export function returnLine(state: PorchlightState): string {
  const name = state.resident.name;
  if (state.home.extraPlate) return `${name} left you something on the extra plate.`;
  if (state.activity) return residentLine(state);
  if (state.history.pendingInvitation) return `${name} hasn’t found what you left out yet.`;
  const note = state.history.notebook.at(-1);
  return note ? `${name} is home. Last note: ${note.line}` : `${name} is home.`;
}
