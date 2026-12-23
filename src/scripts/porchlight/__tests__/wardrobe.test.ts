import { describe, expect, it } from 'vitest';
import { dressed, sleeveDye } from '../art/rig/tailoring';
import { parseSaveExport, serializeSave } from '../save/export';
import {
  BROW_SHAPES, EYE_SHAPES, EYEWEAR_STYLES, FACE_SHAPES, FACIAL_HAIR_STYLES, HAIR_CUTS, MOUTH_SHAPES, NOSE_SHAPES, SKIN_SWATCHES,
  ACCESSORIES, BOTTOM_STYLES, CHARACTER_PRESETS, FABRICS, ONE_PIECES, OUTERWEAR_STYLES, SHOE_STYLES, TOP_STYLES,
  cloneAppearance, dressedFor, type WardrobeRecipe,
} from '../sim/appearance';
import { createInitialState } from '../sim/engine';

const base = CHARACTER_PRESETS[1].appearance.wardrobe;

describe('Porchlight wardrobe', () => {
  it('meets the release catalog without counting empty choices', () => {
    const count = (list: readonly string[]) => new Set(list.filter(k => k !== 'none' && k !== 'plain')).size;
    expect([TOP_STYLES, BOTTOM_STYLES, ONE_PIECES, OUTERWEAR_STYLES, SHOE_STYLES, ACCESSORIES, FABRICS].map(count))
      .toEqual([10, 8, 5, 6, 6, 10, 6]);
  });

  it('meets the face and hair catalog without counting bare choices', () => {
    const count = (list: readonly string[]) => new Set(list.filter(k => k !== 'none')).size;
    expect([FACE_SHAPES, EYE_SHAPES, BROW_SHAPES, NOSE_SHAPES, MOUTH_SHAPES, FACIAL_HAIR_STYLES, EYEWEAR_STYLES].map(count))
      .toEqual([8, 10, 10, 8, 8, 10, 8]);
    expect(new Set(HAIR_CUTS.map(cut => cut.slice(1).join())).size).toBe(24);
    expect(new Set(SKIN_SWATCHES.map(s => s.hex)).size).toBe(24);
  });

  it.each(ONE_PIECES.filter(k => k !== 'none'))('%s dyes its lower half and leaves the saved separates alone', (onePiece) => {
    const saved: WardrobeRecipe = { ...base, onePiece, topColor: '#dfb8b2', bottomColor: '#455a75' };
    const before = structuredClone(saved);
    expect(dressed(saved)).toMatchObject({ onePiece, bottomColor: '#dfb8b2' });
    expect(saved).toEqual(before);
    expect(dressed({ ...saved, onePiece: 'none' })).toMatchObject({ top: base.top, bottom: base.bottom, bottomColor: '#455a75' });
  });

  it('keeps the shirt sleeve under a pinafore', () => {
    expect(sleeveDye({ ...base, onePiece: 'pinafore', topColor: '#975347' })).not.toBe('#975347');
    expect(sleeveDye({ ...base, onePiece: 'jumpsuit', topColor: '#975347' })).toBe('#975347');
  });

  it('saves every new piece and all four outfits, and changes only when asked', () => {
    const appearance = cloneAppearance(CHARACTER_PRESETS[1].appearance);
    const outfit = (i: number): WardrobeRecipe => ({
      ...base, onePiece: ONE_PIECES[i + 1], accessory: ACCESSORIES[i + 1], fabric: FABRICS[i + 1], accentColor: '#c8513c',
    });
    appearance.outfits = { home: outfit(0), work: outfit(1), sleep: outfit(2), favorite: outfit(3) };
    const state = createInitialState({ presetId: 'tall_baker' });
    for (let i = 0; i < ACCESSORIES.length; i++) {
      appearance.wardrobe = {
        ...base, accessory: ACCESSORIES[i], fabric: FABRICS[i % FABRICS.length], onePiece: ONE_PIECES[i % ONE_PIECES.length],
        top: TOP_STYLES[i % TOP_STYLES.length], outerwear: OUTERWEAR_STYLES[i % OUTERWEAR_STYLES.length], accentColor: '#c8513c',
      };
      const loaded = parseSaveExport(serializeSave({ ...state, resident: { ...state.resident, appearance } }, 2));
      expect(loaded.ok).toBe(true);
      if (loaded.ok) expect(loaded.state.resident.appearance).toEqual(appearance);
    }
    expect(dressedFor(appearance, 'nap')).toBe(appearance);
    appearance.automaticOutfits = true;
    expect(dressedFor(appearance, 'nap').wardrobe).toEqual(appearance.outfits.sleep);
    expect(dressedFor(appearance).wardrobe).toEqual(appearance.outfits.home);
  });
});
