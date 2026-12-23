import {
  ACCESSORIES, BOTTOM_STYLES, CHARACTER_PRESETS, CHEST_PRINT_KINDS, CLOTH_SWATCHES, COVERING_STYLES, EYEWEAR_STYLES, EYE_SHAPES, EYE_SWATCHES,
  FABRICS, FACE_MARK_KINDS, FACIAL_HAIR_STYLES, HAIR_CUTS, HAIR_SWATCHES, HEARING_AID_SIDES, MOUTH_SHAPES, ONE_PIECES, OUTERWEAR_STYLES,
  SHOE_STYLES, SKIN_SWATCHES, TOP_STYLES,
  applyCut, cloneAppearance, shuffleAppearance, type AppearanceRecipe, type SavedLook,
} from '../sim/appearance';
import { skinOf } from '../art/villager';
import { bust, button, el, outfit, redraw, swatches, tabs, wholePerson, words, type Child } from './kit';

export interface ClosetHooks {
  apply(look: AppearanceRecipe): void;
  saveLook(label: string, look: AppearanceRecipe): void;
  deleteLook(id: string): void;
}

const TABS = { clothes: 'Clothes', hair: 'Hair', face: 'Face', people: 'People', looks: 'Saved' } as const;
type Tab = keyof typeof TABS;

const PRINTS = CHEST_PRINT_KINDS.filter((p) => p !== 'test_sun_text');
const BRIGHTS = [
  { hex: '#e8615a', label: 'Tomato' }, { hex: '#f29ab0', label: 'Bubblegum' }, { hex: '#ffcf5c', label: 'Lemon' }, { hex: '#7fc48a', label: 'Mint' },
  { hex: '#6db6d8', label: 'Sky' }, { hex: '#9a86d6', label: 'Grape' }, { hex: '#f7f3ea', label: 'Milk' }, ...CLOTH_SWATCHES,
];
const HAIR = [...HAIR_SWATCHES, { hex: '#e27d9a', label: 'Pink' }, { hex: '#5c9fb5', label: 'Teal' }, { hex: '#8c6bb8', label: 'Purple' }, { hex: '#d8574a', label: 'Cherry' }];

type Change = (look: AppearanceRecipe) => void;

/** Tap anything and the person in the room is wearing it. There is no Save button to miss. */
export function mountCloset(host: HTMLElement, start: AppearanceRecipe, saved: readonly SavedLook[], seed: number, hooks: ClosetHooks, first: Tab = 'clothes') {
  let look = cloneAppearance(start), looks = saved, tab: Tab = first, shuffles = 0;
  const past: AppearanceRecipe[] = [];
  const nav = tabs(TABS, 'Closet', (id) => { tab = id; render(); });
  const body = el('div', { className: 'pl-choices' });
  const undo = button('Undo', 'pl-btn', () => {
    const before = past.pop();
    if (before) { look = before; hooks.apply(look); render(); }
  });
  const shuffle = button('Surprise me', 'pl-btn pl-btn-primary', () => change((l) => {
    const locks = tab === 'hair' ? ['build', 'face', 'details', 'wardrobe', 'mannerism'] as const : tab === 'people' ? ['mannerism'] as const : tab === 'face' ? ['build', 'hair', 'details', 'wardrobe', 'mannerism'] as const : ['build', 'face', 'hair', 'details', 'mannerism'] as const;
    Object.assign(l, shuffleAppearance(l, locks, seed + ++shuffles * 7919, shuffles).appearance);
  }));
  host.replaceChildren(el('div', { className: 'pl-panel-top' }, nav.row, el('div', { className: 'pl-row' }, shuffle, undo)), body);

  function change(edit: Change) {
    past.push(cloneAppearance(look));
    if (past.length > 30) past.shift();
    const next = cloneAppearance(look);
    edit(next);
    next.customized = true;
    next.automaticOutfits = false;
    look = next;
    hooks.apply(look);
    render();
  }

  /** Every choice is a little picture of this very person wearing it. */
  function options<T extends string>(
    title: string,
    list: readonly T[],
    current: T | undefined,
    edit: (l: AppearanceRecipe, v: T) => void,
    view: 'body' | 'bust' = 'body',
    colors?: HTMLElement,
    hideOuterwear = false,
  ): HTMLElement {
    return el('section', { className: 'pl-choice' },
      el('h3', {}, title),
      el('div', { className: 'pl-cards', role: 'group', aria: { label: title } }, ...list.map((value) => {
        const shown = cloneAppearance(look);
        edit(shown, value);
        const label = words(value);
        const b = button(
          view === 'body' ? outfit(shown, 72, 74, hideOuterwear) : bust(shown, 72, 68),
          'pl-card',
          () => change((l) => edit(l, value)),
          `${title}: ${label}`,
        );
        b.append(el('span', { className: 'pl-card-label' }, label));
        b.title = label;
        b.setAttribute('aria-pressed', String((current ?? 'none') === value));
        return b;
      })), colors);
  }
  const color = (title: string, list: readonly { hex: string; label: string }[], current: string, edit: (l: AppearanceRecipe, hex: string) => void) =>
    swatches(title, list, current, (hex) => change((l) => edit(l, hex)));
  const slider = (title: string, value: number, edit: (l: AppearanceRecipe, v: number) => void) => {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(value) });
    input.addEventListener('change', () => change((l) => edit(l, Number(input.value))));
    return el('label', { className: 'pl-slider' }, title, input);
  };

  function clothes(): Child[] {
    const w = look.wardrobe, dress = w.onePiece && w.onePiece !== 'none';
    return [
      options('Dresses and one-pieces', ONE_PIECES, w.onePiece, (l, v) => { l.wardrobe.onePiece = v; }, 'body', undefined, true),
      !dress && options('Tops', TOP_STYLES, w.top, (l, v) => { l.wardrobe.top = v; }, 'body', undefined, true),
      el('section', { className: 'pl-choice' }, el('h3', {}, dress ? 'Dress color' : 'Top color'), color('Top color', BRIGHTS, w.topColor, (l, v) => { l.wardrobe.topColor = v; })),
      options('Patterns', FABRICS, w.fabric ?? 'plain', (l, v) => { l.wardrobe.fabric = v; }, 'body', color('Pattern color', BRIGHTS, w.accentColor ?? '', (l, v) => { l.wardrobe.accentColor = v; }), true),
      !dress && options('Bottoms', BOTTOM_STYLES, w.bottom, (l, v) => { l.wardrobe.bottom = v; }, 'body', color('Bottoms color', BRIGHTS, w.bottomColor, (l, v) => { l.wardrobe.bottomColor = v; })),
      options('Jackets and aprons', OUTERWEAR_STYLES, w.outerwear, (l, v) => { l.wardrobe.outerwear = v; }, 'body', color('Jacket color', BRIGHTS, w.outerwearColor, (l, v) => { l.wardrobe.outerwearColor = v; })),
      options('Hats', COVERING_STYLES, look.hair.covering, (l, v) => { l.hair.covering = v; }, 'bust', color('Hat color', BRIGHTS, look.hair.coveringColor, (l, v) => { l.hair.coveringColor = v; })),
      options('Shoes', SHOE_STYLES, w.shoes, (l, v) => { l.wardrobe.shoes = v; }, 'body', color('Shoe color', BRIGHTS, w.shoeColor, (l, v) => { l.wardrobe.shoeColor = v; })),
      options('Little extras', ACCESSORIES, w.accessory, (l, v) => { l.wardrobe.accessory = v; }),
      options('Shirt picture', PRINTS, w.chestPrint, (l, v) => { l.wardrobe.chestPrint = v; }, 'body', undefined, true),
    ];
  }
  function hair(): Child[] {
    const h = look.hair;
    const cut = HAIR_CUTS.find(([, f, c, s, b]) => f === h.frontStyle && c === h.crownStyle && s === h.sideStyle && b === h.backStyle)?.[0];
    return [
      el('section', { className: 'pl-choice' }, el('h3', {}, 'Hair color'), color('Hair color', HAIR, h.color, (l, v) => { l.hair.color = v; l.hair.gray = 0; })),
      options('Haircuts', HAIR_CUTS.map(([name]) => name), cut, (l, v) => { l.hair.covering = 'none'; applyCut(l.hair, HAIR_CUTS.find(([name]) => name === v)!); }, 'bust'),
      options('Beards', FACIAL_HAIR_STYLES, h.facialHair, (l, v) => { l.hair.facialHair = v; }, 'bust'),
      slider('Gray', h.gray, (l, v) => { l.hair.gray = v; }),
    ];
  }
  function face(): Child[] {
    const f = look.face, b = look.build;
    return [
      el('section', { className: 'pl-choice' }, el('h3', {}, 'Skin'), color('Skin', SKIN_SWATCHES, skinOf(f), (l, v) => { const s = SKIN_SWATCHES.find((x) => x.hex === v)!; l.face.skinDepth = s.depth; l.face.undertone = s.undertone; })),
      options('Eyes', EYE_SHAPES, f.eyeShape, (l, v) => { l.face.eyeShape = v; }, 'bust', color('Eye color', EYE_SWATCHES.map((hex, i) => ({ hex, label: `Color ${i + 1}` })), f.eyeColor, (l, v) => { l.face.eyeColor = l.face.eyeColorRight = v; })),
      options('Mouth', MOUTH_SHAPES, f.mouthShape, (l, v) => { l.face.mouthShape = v; }, 'bust'),
      options('Glasses', EYEWEAR_STYLES, look.hair.eyewear, (l, v) => { l.hair.eyewear = v; }, 'bust', color('Glasses color', BRIGHTS, look.hair.eyewearColor, (l, v) => { l.hair.eyewearColor = v; })),
      el('section', { className: 'pl-choice' }, el('h3', {}, 'Marks'), el('div', { className: 'pl-row' }, ...FACE_MARK_KINDS.map((kind) => {
        const on = f.marks.some((m) => m.kind === kind);
        const btn = button(words(kind), 'pl-btn', () => change((l) => {
          l.face.marks = on ? l.face.marks.filter((m) => m.kind !== kind) : [...l.face.marks, { id: `mark-${kind}`, kind, x: kind === 'mole' ? -0.36 : kind === 'scar' ? 0.4 : 0, y: 0.2, scale: 1, side: kind === 'freckles' || kind === 'blush' ? 'both' : 'left' }];
        }));
        btn.setAttribute('aria-pressed', String(on));
        return btn;
      }))),
      options('Hearing aids', HEARING_AID_SIDES, look.hair.hearingAid, (l, v) => { l.hair.hearingAid = v; }, 'bust'),
      el('section', { className: 'pl-choice' }, el('h3', {}, 'Shape'),
        slider('Height', b.height, (l, v) => { l.build.height = v; }), slider('Width', b.width, (l, v) => { l.build.width = v; }), slider('Tummy', b.belly, (l, v) => { l.build.belly = v; }), slider('Age', f.age, (l, v) => { l.face.age = v; })),
    ];
  }
  const people = (): Child[] => [
    el('p', { className: 'pl-note' }, 'Become somebody new. Your name and home stay the same.'),
    el('div', { className: 'pl-cards pl-cards-big' }, ...CHARACTER_PRESETS.map((p) => {
      const b = button(wholePerson(p.appearance, 82, 108), 'pl-card', () => change((l) => Object.assign(l, cloneAppearance(p.appearance))), p.label);
      b.append(el('span', {}, p.label));
      b.setAttribute('aria-pressed', String(look.presetId === p.id));
      return b;
    })),
  ];
  function kept(): Child[] {
    const name = el('input', { className: 'pl-input', maxLength: 32, placeholder: 'Sunday best', aria: { label: 'Name this look' } });
    return [
      el('form', { className: 'pl-row', onsubmit: (e: Event) => { e.preventDefault(); hooks.saveLook(name.value.trim() || `Look ${looks.length + 1}`, look); } }, name, el('button', { type: 'submit', className: 'pl-btn pl-btn-primary' }, 'Save this look')),
      el('div', { className: 'pl-cards pl-cards-big' }, ...looks.map((s) => {
        const b = button(wholePerson(s.appearance, 82, 108), 'pl-card', () => change((l) => Object.assign(l, cloneAppearance(s.appearance))), `Wear ${s.label}`);
        b.append(el('span', {}, s.label));
        return el('div', { className: 'pl-kept' }, b, button('Remove', 'pl-btn pl-btn-small', () => hooks.deleteLook(s.id), `Remove ${s.label}`));
      })),
      !looks.length && el('p', { className: 'pl-note' }, 'Save an outfit and it will be here, one tap away.'),
    ];
  }

  function render() {
    nav.show(tab);
    undo.disabled = !past.length;
    shuffle.hidden = tab === 'looks';
    redraw(body, { clothes, hair, face, people, looks: kept }[tab]());
  }
  render();
  return {
    update(next: AppearanceRecipe, list: readonly SavedLook[]) {
      const same = JSON.stringify(list) === JSON.stringify(looks);
      looks = list;
      if (JSON.stringify(next) !== JSON.stringify(look) && !past.length) { look = cloneAppearance(next); render(); }
      else if (!same) render();
    },
  };
}
export type ClosetHandle = ReturnType<typeof mountCloset>;
