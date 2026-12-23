import { paintModel } from '../art/furniture/kit';
import { MODELS, hasModel } from '../art/furniture/models';
import { floorPoint, showsInPicture } from '../art/furniture/place';
import { GRID_COLS, GRID_ROWS, ITEM_CATALOG, SHELL_DEFS, SHELL_ORDER, SHOP_CATALOG, STARTER_IDS, cloneShellLayout, type ItemCatalogId, type ItemDef, type OwnedItem, type PlacedItem, type RotationQuarter, type ShellLayout } from '../room/catalog';
import { moveItemWithChildren, rotatedSize, validateLayout } from '../room/grid';
import { isShellUnlocked, isShopItemUnlocked, requiredLevelForShell, requiredLevelForShopItem } from '../sim/progression';
import type { PorchlightState, SettingsState } from '../sim/types';
import type { CommandBody, SendResult } from '../ui';
import { button, el, picture, redraw, swatches, tabs, type Child } from './kit';

const TABS = { shop: 'Shop', mine: 'My things', homes: 'Homes', mood: 'Light & rain' } as const;
export type DecorTab = keyof typeof TABS;

const AISLES: readonly { label: string; has(d: ItemDef): boolean }[] = [
  { label: 'Small things', has: (d) => d.family === 'decor' && d.category === 'surface' },
  { label: 'Seats', has: (d) => d.family === 'seating' },
  { label: 'Tables', has: (d) => d.family === 'table' },
  { label: 'Rugs', has: (d) => d.category === 'rug' },
  { label: 'Walls', has: (d) => d.category === 'finish' },
  { label: 'Beds', has: (d) => d.family === 'bed' },
  { label: 'Pantry', has: (d) => d.family === 'pantry' },
  { label: 'Windows and mirrors', has: (d) => d.family === 'window' || d.family === 'mirror' },
];
const LIGHTS: readonly { value: SettingsState['lightOverride']; label: string; sky: string }[] = [
  { value: 'auto', label: 'Like outside', sky: 'linear-gradient(160deg, #ffd28a, #6f78b0)' },
  { value: 'dawn', label: 'Dawn', sky: 'linear-gradient(#f7b9a8, #ffe3b0)' },
  { value: 'noon', label: 'Noon', sky: 'linear-gradient(#7cc4e8, #e6f6ff)' },
  { value: 'afternoon', label: 'Afternoon', sky: 'linear-gradient(#ffd98f, #ffb866)' },
  { value: 'dusk', label: 'Dusk', sky: 'linear-gradient(#6b5b95, #ef8a62)' },
  { value: 'night', label: 'Night', sky: 'linear-gradient(#1e2348, #4a4a7c)' },
];
const HOMES = { mesquite_cottage: ['#8f625c', '#685973'], brick_street_loft: ['#a14f3c', '#57312c'], creekside_cabin: ['#a8743f', '#48543d'] } as const;

export function thumb(id: ItemCatalogId, color: string, w = 96, h = 72): HTMLCanvasElement {
  return picture(w, h, (ctx) => {
    if (!hasModel(id)) {
      const cat = ITEM_CATALOG[id].category;
      ctx.fillStyle = color;
      if (cat === 'rug') { ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w * 0.42, h * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff1d1aa'; ctx.lineWidth = 3; ctx.stroke(); return; }
      ctx.fillRect(w * 0.12, h * 0.08, w * 0.76, h * 0.84);
      ctx.fillStyle = '#ffffff38';
      for (let x = 0.12; x < 0.86; x += 0.15) ctx.fillRect(w * x, h * 0.08, w * 0.07, h * 0.84);
      return;
    }
    const model = MODELS[id](color), high = Math.max(...model.solids.map((s) => s.z + s.h));
    const scale = Math.min(w / (model.w + model.d * 0.42 + 14), h / (high + model.d * 0.4 + model.w * 0.1 + 14), 1.3);
    ctx.translate(w / 2, h / 2 + (high * scale) / 2);
    ctx.scale(scale, scale);
    paintModel(ctx, model);
  });
}

/** Finds a good free place: in the picture, valid, and not on anyone’s toes. */
export function findSpot(layout: ShellLayout, inventory: readonly OwnedItem[], item: OwnedItem): ShellLayout | null {
  const def = ITEM_CATALOG[item.catalogId], owned = new Map(inventory.map((i) => [i.id, i]));
  if (def.category === 'wearable') return null;
  const swap = def.category === 'finish' || def.category === 'rug';
  const base = cloneShellLayout(layout);
  base.placements = base.placements.filter((p) => p.itemId !== item.id && !(swap && ITEM_CATALOG[owned.get(p.itemId)!.catalogId].category === def.category));
  const attempt = (p: Omit<PlacedItem, 'itemId' | 'rotation'>): ShellLayout | null => {
    const next = { ...base, placements: [...base.placements, { itemId: item.id, rotation: 0 as RotationQuarter, ...p }] };
    return validateLayout(next, inventory).ok ? next : null;
  };
  if (def.category === 'finish') return attempt({ x: 0, y: 0 });
  const spots: { x: number; y: number; cost: number }[] = [];
  for (let y = 0; y < (def.category === 'wall' ? 1 : GRID_ROWS); y++) for (let x = 0; x < GRID_COLS; x++) {
    const cx = x + def.w / 2, cy = y + def.h / 2, at = floorPoint(cx, cy);
    const hidden = def.category !== 'wall' && !showsInPicture(cx, cy);
    const underfoot = Math.hypot(at.x - 880, (at.y - 780) * 1.4) < 170 || Math.hypot(at.x - 1064, (at.y - 782) * 1.4) < 90;
    const cost = def.category === 'rug' ? Math.hypot(cx - 7.4, cy - 4.8) : def.category === 'wall' ? Math.abs(x - (def.dressing ? 7 : 9)) : (hidden ? 100 : 0) + (underfoot ? 30 : 0) + Math.hypot(at.x - 1150, (at.y - 760) * 0.8) / 40;
    spots.push({ x, y, cost });
  }
  spots.sort((a, b) => a.cost - b.cost);
  if (def.category === 'surface') {
    // Prefer the main kitchen table front-and-center before shelves or the pantry.
    const surfaceParents = base.placements
      .filter((p) => !p.parentId && ITEM_CATALOG[owned.get(p.itemId)!.catalogId].surfaceCap)
      .sort((a, b) => {
        const rank = (p: PlacedItem) => (p.itemId === STARTER_IDS.table ? 0 : ITEM_CATALOG[owned.get(p.itemId)!.catalogId].family === 'table' ? 1 : p.itemId === STARTER_IDS.pantry ? 3 : 2);
        return rank(a) - rank(b);
      });
    for (const p of surfaceParents) {
      const found = attempt({ x: p.x, y: p.y, parentId: p.itemId });
      if (found) return found;
    }
  }
  for (const s of spots) {
    const found = attempt({ x: s.x, y: s.y });
    if (found) return found;
  }
  return null;
}

export interface DecorateHooks {
  send(body: CommandBody): Promise<SendResult>;
  mark(at: { x: number; y: number; width: number; bad?: boolean } | null): void;
  say(message: string): void;
}

export function mountDecorate(host: HTMLElement, start: PorchlightState, hooks: DecorateHooks, first: DecorTab = 'shop') {
  let state = start, tab: DecorTab = first, chosen: string | null = null, aisle = 0, key = '';
  let grab: { dx: number; dy: number } | null = null, moving = false, spotTimer = 0;
  const nav = tabs(TABS, 'Decorate', (id) => { tab = id; chosen = null; render(true); });
  const body = el('div', { className: 'pl-choices' });
  host.replaceChildren(el('div', { className: 'pl-panel-top' }, nav.row), body);

  const layout = () => state.home.layouts[state.home.shellId];
  const itemOf = (id: string | null) => state.home.inventory.find((i) => i.id === id) ?? null;
  const placed = (id: string | null) => layout().placements.find((p) => p.itemId === id) ?? null;
  const sizeOf = (p: PlacedItem) => { const d = ITEM_CATALOG[itemOf(p.itemId)!.catalogId]; return rotatedSize(d.w, d.h, p.rotation); };

  function markSpot(id: string | null, ms?: number) {
    clearTimeout(spotTimer);
    spotTimer = 0;
    const p = placed(id);
    const item = itemOf(id);
    if (!p || !item) return hooks.mark(null);
    const target = p.parentId ? placed(p.parentId) : p;
    const targetItem = target ? itemOf(target.itemId) : null;
    if (!target || !targetItem || !['floor', 'surface', 'rug'].includes(ITEM_CATALOG[targetItem.catalogId].category)) return hooks.mark(null);
    const { w, h } = sizeOf(target);
    hooks.mark({ x: target.x + w / 2, y: target.y + h / 2, width: w });
    if (ms) spotTimer = window.setTimeout(() => { if (!grab) mark(); }, ms);
  }

  function mark() {
    const p = placed(chosen);
    const item = itemOf(chosen);
    if (!p || !item || p.parentId || !['floor', 'surface', 'rug'].includes(ITEM_CATALOG[item.catalogId].category)) return hooks.mark(null);
    const { w, h } = sizeOf(p);
    hooks.mark({ x: p.x + w / 2, y: p.y + h / 2, width: w });
  }

  async function commit(next: ShellLayout, quiet = false): Promise<boolean> {
    const check = validateLayout(next, state.home.inventory);
    if (!check.ok) { if (!quiet) hooks.say(check.errors[0].message); return false; }
    return (await hooks.send({ type: 'commit_room_layout', shellId: next.shellId, placements: next.placements })).ok;
  }

  async function buy(id: ItemCatalogId) {
    const res = await hooks.send({ type: 'buy_item', catalogId: id });
    if (!res.ok) return;
    const bought = res.events?.find((e) => e.type === 'item_purchased');
    if (bought?.type !== 'item_purchased') return;
    await putOut(bought.item);
  }

  async function putOut(item: OwnedItem) {
    const next = findSpot(layout(), state.home.inventory, item);
    if (!next) {
      hooks.say('No free spot for that. It’s safe under My things.');
      return;
    }
    if (await commit(next)) {
      chosen = item.id;
      tab = 'mine';
      render(true);
      markSpot(item.id, 2500);
    }
  }

  /** Steps over whatever is in the way, up to four squares. */
  function nudge(dx: number, dy: number) {
    const p = placed(chosen);
    if (!p || !chosen) return;
    if (p.parentId) return void hooks.say('That sits on something. Move the thing under it.');
    for (let n = 1; n <= 4; n++) {
      const next = moveItemWithChildren(layout(), chosen, p.x + dx * n, p.y + dy * n);
      if (validateLayout(next, state.home.inventory).ok) return void commit(next);
    }
    hooks.say('It won’t go any further that way.');
  }

  function turn() {
    const p = placed(chosen);
    if (!p) return;
    for (let r = p.rotation + 90; r < p.rotation + 360; r += 90) {
      const next = cloneShellLayout(layout());
      next.placements.find((q) => q.itemId === chosen)!.rotation = (r % 360) as RotationQuarter;
      if (validateLayout(next, state.home.inventory).ok) return void commit(next);
    }
    hooks.say('No room to turn it here. Try moving it first.');
  }

  function putAway() {
    const next = cloneShellLayout(layout());
    next.placements = next.placements.filter((p) => p.itemId !== chosen && p.parentId !== chosen);
    void commit(next);
  }

  const card = (item: { catalogId: ItemCatalogId; label: string }, color: string, onclick: () => void, foot: Child, className = 'pl-card pl-ware') => {
    const b = button(thumb(item.catalogId, color), className, onclick);
    b.append(el('span', {}, item.label), foot || '');
    return b;
  };

  function shop(): Child[] {
    const wares = SHOP_CATALOG.filter((s) => {
      const d = ITEM_CATALOG[s.catalogId];
      return AISLES[aisle].has(d) && !d.incompatibleShells.includes(state.home.shellId);
    }).sort((a, b) => a.price - b.price);
    return [
      el('div', { className: 'pl-row pl-aisles', role: 'group', aria: { label: 'Kinds of things' } }, ...AISLES.map((a, i) => {
        const b = button(a.label, 'pl-btn', () => { aisle = i; render(true); });
        b.setAttribute('aria-pressed', String(i === aisle));
        return b;
      })),
      el('div', { className: 'pl-cards pl-cards-big' }, ...wares.map((s) => {
        const unlocked = isShopItemUnlocked(state, s.catalogId);
        const reqLv = requiredLevelForShopItem(s.catalogId);
        const poor = unlocked && state.coins < s.price;
        const foot = !unlocked
          ? el('b', { className: 'pl-price pl-lock-badge' }, `Lv ${reqLv}`)
          : el('b', { className: 'pl-price' }, poor ? `${s.price} · need ${s.price - Math.floor(state.coins)} more` : `${s.price} coins`);
        const b = card(
          s,
          ITEM_CATALOG[s.catalogId].defaultColor,
          () => {
            if (!unlocked) return void hooks.say(`Unlocks at Lv ${reqLv} — complete goals to level up.`);
            void buy(s.catalogId);
          },
          foot,
        );
        b.title = unlocked ? s.description : `Unlocks at Lv ${reqLv} — ${s.description}`;
        b.classList.toggle('pl-poor', poor || !unlocked);
        b.classList.toggle('pl-locked', !unlocked);
        return b;
      })),
      el('p', { className: 'pl-note' }, 'Tap something to buy it. It goes straight into the room.'),
    ];
  }

  function mine(): Child[] {
    const item = itemOf(chosen), at = placed(chosen);
    const def = item && ITEM_CATALOG[item.catalogId];
    const things = state.home.inventory.filter((i) => ITEM_CATALOG[i.catalogId].category !== 'wearable' && (hasModel(i.catalogId) || ['rug', 'finish'].includes(ITEM_CATALOG[i.catalogId].category)));
    const arrow = (label: string, name: string, dx: number, dy: number) => button(label, `pl-btn pl-arrow pl-arrow-${name}`, () => nudge(dx, dy), `Move ${name}`);
    return [
      item && def && el('section', { className: 'pl-choice pl-chosen' },
        el('h3', {}, item.label),
        el('div', { className: 'pl-tools' },
          at && !at.parentId && ['floor', 'surface', 'rug', 'wall'].includes(def.category) && el('div', { className: 'pl-arrows' }, arrow('←', 'left', -1, 0), arrow('↑', 'back', 0, -1), arrow('↓', 'forward', 0, 1), arrow('→', 'right', 1, 0)),
          el('div', { className: 'pl-row' },
            at && def.category === 'floor' && button('Turn', 'pl-btn', turn),
            !at && button('Put it out', 'pl-btn pl-btn-primary', () => void putOut(item)),
            at && !def.essential && button('Put away', 'pl-btn', putAway),
            button('Done', 'pl-btn', () => { chosen = null; render(true); }))),
        swatches('Color', def.colors.map((hex, i) => ({ hex, label: `Color ${i + 1}` })), item.color, (hex) => void hooks.send({ type: 'recolor_item', itemId: item.id, color: hex }))),
      el('p', { className: 'pl-note' }, item ? (at?.parentId ? 'It’s sitting on something. Move that and this comes along.' : 'Drag it in the room, or use the arrows. Colors are free.') : 'Tap something here or in the room to move it, turn it, or change its color.'),
      el('div', { className: 'pl-cards pl-cards-big' }, ...things.map((i) => {
        const b = card(i, i.color, () => { chosen = chosen === i.id ? null : i.id; render(true); }, el('small', {}, placed(i.id) ? 'In the room' : 'Put away'));
        b.setAttribute('aria-pressed', String(i.id === chosen));
        return b;
      })),
    ];
  }

  const homes = (): Child[] => [
    el('p', { className: 'pl-note' }, 'All three become yours as you level up. Your things come along.'),
    el('div', { className: 'pl-homes' }, ...SHELL_ORDER.map((id) => {
      const [a, b] = HOMES[id];
      const unlocked = isShellUnlocked(state, id);
      const reqLv = requiredLevelForShell(id);
      const swatch = el('i', { aria: { hidden: 'true' } });
      swatch.style.background = `linear-gradient(${a} 0 62%, ${b} 62%)`;
      const card = button(swatch, 'pl-card pl-home', () => {
        if (!unlocked) return void hooks.say(`Unlocks at Lv ${reqLv} — complete goals to level up.`);
        if (id !== state.home.shellId) void hooks.send({ type: 'switch_shell', shellId: id });
      });
      card.append(
        el('span', {}, SHELL_DEFS[id].label),
        el('small', {}, !unlocked ? `Lv ${reqLv}` : id === state.home.shellId ? 'You are here' : 'Move here'),
      );
      card.classList.toggle('pl-locked', !unlocked);
      card.setAttribute('aria-pressed', String(id === state.home.shellId));
      return card;
    })),
  ];

  function mood(): Child[] {
    const { settings, home } = state;
    const rain = button(home.life.rainEnabled ? 'Stop the rain' : 'Make it rain', 'pl-btn pl-btn-primary', () => void hooks.send({ type: 'update_settings', rainEnabled: !home.life.rainEnabled }));
    return [
      el('div', { className: 'pl-cards pl-cards-big', role: 'group', aria: { label: 'Light' } }, ...LIGHTS.map((l) => {
        const sky = el('i', { aria: { hidden: 'true' } });
        sky.style.background = l.sky;
        const b = button(sky, 'pl-card pl-home', () => void hooks.send({ type: 'update_settings', lightOverride: l.value }));
        b.append(el('span', {}, l.label));
        b.setAttribute('aria-pressed', String(settings.lightOverride === l.value));
        return b;
      })),
      el('div', { className: 'pl-row' }, rain),
      el('section', { className: 'pl-choice' }, el('h3', {}, 'Armchair'), el('div', { className: 'pl-row' }, ...([['window', 'By the window'], ['hearth', 'By the rug']] as const).map(([spot, label]) => {
        const b = button(label, 'pl-btn', () => void hooks.send({ type: 'swap_chair_spot', spot }));
        b.setAttribute('aria-pressed', String(home.chairSpot === spot));
        return b;
      }))),
    ];
  }

  function render(force = false) {
    const next = JSON.stringify([tab, chosen, aisle, Math.floor(state.coins), state.home.life.progression.level, layout(), state.home.inventory, state.settings, state.home.life.rainEnabled, state.home.chairSpot]);
    if (!force && next === key) return;
    key = next;
    nav.show(tab);
    redraw(body, { shop, mine, homes, mood }[tab]());
    mark();
  }
  render();

  return {
    update(next: PorchlightState) { state = next; render(); },
    /** True while the pointer in the room should pick things up. */
    drag(phase: 'start' | 'move' | 'end', at: { x: number; y: number }): boolean {
      if (phase === 'start') {
        const hit = [...layout().placements].filter((p) => {
          const def = ITEM_CATALOG[itemOf(p.itemId)!.catalogId], { w, h } = sizeOf(p);
          // A tall piece is easier to grab by the part you can see.
          const reach = def.category === 'rug' ? 0 : def.tall ? 2.6 : 1.4;
          return !p.parentId && ['floor', 'surface', 'rug'].includes(def.category) && at.x >= p.x - 0.4 && at.x <= p.x + w + 0.4 && at.y >= p.y - reach && at.y <= p.y + h + 0.3;
        }).sort((a, b) => Number(ITEM_CATALOG[itemOf(a.itemId)!.catalogId].category === 'rug') - Number(ITEM_CATALOG[itemOf(b.itemId)!.catalogId].category === 'rug') || b.y - a.y)[0];
        if (!hit) return false;
        chosen = hit.itemId;
        tab = 'mine';
        grab = { dx: at.x - hit.x, dy: at.y - hit.y };
        render(true);
        return true;
      }
      const p = placed(chosen);
      if (!grab || !p || !chosen) return false;
      const x = Math.round(at.x - grab.dx), y = Math.round(at.y - grab.dy);
      if ((x !== p.x || y !== p.y) && !moving) {
        const next = moveItemWithChildren(layout(), chosen, x, y), ok = validateLayout(next, state.home.inventory).ok;
        const { w, h } = sizeOf(p);
        hooks.mark({ x: x + w / 2, y: y + h / 2, width: w, bad: !ok });
        if (ok) {
          moving = true;
          void commit(next, true).finally(() => { moving = false; });
        }
      }
      if (phase === 'end') { grab = null; mark(); }
      return true;
    },
    dispose() { clearTimeout(spotTimer); hooks.mark(null); },
  };
}
export type DecorateHandle = ReturnType<typeof mountDecorate>;
