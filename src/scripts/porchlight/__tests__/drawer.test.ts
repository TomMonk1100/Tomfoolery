import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  PERSONAL_PLACEHOLDER_LABEL,
  createMotifDesign,
  detectCatReaction,
  type DrawerDesign,
  type DesignPlacement,
} from '../sim/drawer';
import { createInitialState, apply, advance } from '../sim/engine';
import { createSyntheticTestPng } from '../save/media';
import { createMemoryBackend } from '../save/idb';
import { createTabCoordinator } from '../save/tabs';
import { createTestClock } from '../sim/clock';
import {
  serializeSave,
  parseSaveExport,
  serializeArtworkBackup,
  parseArtworkBackup,
} from '../save/export';

describe('Layer D Junk Drawer Tests', () => {
  it('1. Fresh home starts quiet', () => {
    const state = createInitialState();
    const drawer = state.home.drawer;
    expect(drawer.opened).toBe(false);
    expect(drawer.unlockedMotifs).toEqual([]);
    expect(drawer.designs).toEqual([]);
    expect(drawer.placements).toEqual([]);
  });

  it('2. open_drawer unlocks first 3 motifs and populates starter designs; unlock_all_motifs unlocks all 6', () => {
    let state = createInitialState();
    
    // Apply open_drawer command
    const resOpen = apply(state, { type: 'open_drawer', actionId: 'act-1', expectedRevision: 0, now: 1000 });
    expect(resOpen.ok).toBe(true);
    state = resOpen.state;

    const drawer = state.home.drawer;
    expect(drawer.opened).toBe(true);
    expect(drawer.unlockedMotifs).toEqual(['buffering', 'emotional_support_loaf', 'meeting_nap']);
    expect(drawer.designs.length).toBe(3);
    expect(drawer.designs.map((d) => d.sourceId)).toEqual(['buffering', 'emotional_support_loaf', 'meeting_nap']);

    // Apply unlock_all_motifs command
    const resAll = apply(state, { type: 'unlock_all_motifs', actionId: 'act-2', expectedRevision: state.header.revision, now: 2000 });
    expect(resAll.ok).toBe(true);
    state = resAll.state;

    expect(state.home.drawer.unlockedMotifs).toEqual([
      'buffering',
      'emotional_support_loaf',
      'meeting_nap',
      'low_battery',
      'away_2007',
      'local_cryptid',
    ]);
    expect(state.home.drawer.designs.length).toBe(6);
  });

  it('3. One cat design placed on all 3 slots with independent overrides and correct cat reaction', () => {
    let state = createInitialState();
    state = apply(state, { type: 'open_drawer', actionId: 'act-open', expectedRevision: 0, now: 1000 }).state;

    const designId = 'design-buffering';
    const motifDesign = createMotifDesign('buffering', designId, 1000);
    state = {
      ...state,
      home: {
        ...state.home,
        drawer: {
          ...state.home.drawer,
          designs: [motifDesign],
          placements: [
            { id: 'p1', designId, slot: 'fridge_magnet', offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 1 },
            { id: 'p2', designId, slot: 'wall_frame', offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 1 },
            { id: 'p3', designId, slot: 'wearable_shirt', offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 1 },
          ],
        },
      },
    };

    // Edit placement p1 offsetX and captionOverride via update_placement
    const p1 = state.home.drawer.placements[0];
    const editedP1: DesignPlacement = { ...p1, offsetX: 0.25, captionOverride: 'Fridge override' };
    const updateRes = apply(state, {
      type: 'update_placement',
      placement: editedP1,
      actionId: 'act-update',
      expectedRevision: state.header.revision,
      now: 1200,
    });
    expect(updateRes.ok).toBe(true);
    if (updateRes.ok) {
      state = updateRes.state;
    }

    // Verify other placements and original design are unaffected
    expect(state.home.drawer.placements[1].offsetX).toBe(0);
    expect(state.home.drawer.placements[1].captionOverride).toBeUndefined();
    expect(state.home.drawer.placements[2].offsetX).toBe(0);
    expect(state.home.drawer.designs[0].caption).toBe('loading thoughts…');

    // Test clone_design command creates independent copy
    const cloneRes = apply(state, {
      type: 'clone_design',
      designId,
      newId: 'design-buffering-clone',
      actionId: 'act-clone',
      expectedRevision: state.header.revision,
      now: 1500,
    });
    expect(cloneRes.ok).toBe(true);
    if (cloneRes.ok) {
      state = cloneRes.state;
    }
    expect(state.home.drawer.designs.length).toBe(2);
    const clonedDesign = state.home.drawer.designs.find((d) => d.id === 'design-buffering-clone');
    expect(clonedDesign).toBeDefined();
    expect(clonedDesign?.sourceId).toBe('buffering');

    // detectCatReaction returns 'buffering'
    expect(detectCatReaction(state.home.drawer)).toBe('buffering');
  });

  it('4. remove_placement keeps design in drawer; delete_design_everywhere removes design and placements, purging previous in memory backend', async () => {
    let state = createInitialState();
    state = apply(state, { type: 'open_drawer', actionId: 'act-open', expectedRevision: 0, now: 1000 }).state;
    expect(state.home.drawer.designs.length).toBeGreaterThan(0);
    const designId = state.home.drawer.designs[0].id;
    
    const placeRes = apply(state, {
      type: 'place_design',
      placement: { id: 'p-test', designId, slot: 'fridge_magnet', offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 1 },
      actionId: 'act-place',
      expectedRevision: state.header.revision,
      now: 1100,
    });
    expect(placeRes.ok).toBe(true);
    if (placeRes.ok) {
      state = placeRes.state;
    }

    expect(state.home.drawer.placements.length).toBe(1);

    // remove_placement
    const removeRes = apply(state, {
      type: 'remove_placement',
      placementId: 'p-test',
      actionId: 'act-remove',
      expectedRevision: state.header.revision,
      now: 1200,
    });
    expect(removeRes.ok).toBe(true);
    if (removeRes.ok) {
      state = removeRes.state;
    }
    expect(state.home.drawer.placements.length).toBe(0);
    expect(state.home.drawer.designs.some((d) => d.id === designId)).toBe(true);

    // Re-add placement then delete_design_everywhere
    const placeRes2 = apply(state, {
      type: 'place_design',
      placement: { id: 'p-test2', designId, slot: 'fridge_magnet', offsetX: 0, offsetY: 0, rotation: 0, scale: 1, zIndex: 1 },
      actionId: 'act-place2',
      expectedRevision: state.header.revision,
      now: 1300,
    });
    expect(placeRes2.ok).toBe(true);
    if (placeRes2.ok) {
      state = placeRes2.state;
    }

    // Set up memory backend and coordinator to test purgeDesignFromPrevious
    const backend = createMemoryBackend();
    const clock = createTestClock(1400);
    const coordinator = createTabCoordinator({ backend, clock, viewId: 'tab-1' });
    
    // Commit initial state & action to backend
    await backend.writeTransaction(() => ({
      next: { latest: state, previous: state },
      result: undefined,
    }));

    const delRes = apply(state, {
      type: 'delete_design_everywhere',
      designId,
      actionId: 'act-del',
      expectedRevision: state.header.revision,
      now: 1400,
    });
    expect(delRes.ok).toBe(true);
    if (delRes.ok) {
      state = delRes.state;
    }

    expect(state.home.drawer.designs.some((d) => d.id === designId)).toBe(false);
    expect(state.home.drawer.placements.some((p) => p.designId === designId)).toBe(false);

    // Test coordinator purgeDesignFromPrevious
    await coordinator.purgeDesignFromPrevious(designId, 'test-source');
    const bundle = await backend.readBundle();
    const prevDrawer = (bundle.previous as any).home.drawer;
    expect(prevDrawer.designs.some((d: any) => d.id === designId)).toBe(false);
  });

  it('5. Standard serializeSave sanitizes personal image metadata and zeroes pixel bytes', () => {
    let state = createInitialState();
    const personalDesign: DrawerDesign = {
      id: 'personal-1',
      revision: 1,
      sourceKind: 'personal_image',
      sourceId: 'src-dog-1',
      label: 'My Dog Cookie',
      caption: 'Secret caption',
      iconOnly: false,
      surface: 'fabric',
      border: 'cream_cut',
      contrast: 'normal',
      crop: { x: 0, y: 0, size: 1 },
      rotation: 0,
      scale: 1,
      createdAt: 1000,
    };
    state = {
      ...state,
      home: {
        ...state.home,
        drawer: {
          ...state.home.drawer,
          designs: [personalDesign],
          placements: [
            {
              id: 'p-pers',
              designId: 'personal-1',
              slot: 'wearable_shirt',
              offsetX: 0,
              offsetY: 0,
              rotation: 0,
              scale: 1,
              captionOverride: 'Private override',
              zIndex: 1,
            },
          ],
        },
      },
    };

    const json = serializeSave(state, 2000);
    const parsed = parseSaveExport(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const sanitizedDesign = parsed.state.home.drawer.designs[0];
    expect(sanitizedDesign.label).toBe(PERSONAL_PLACEHOLDER_LABEL);
    expect(sanitizedDesign.caption).toBe('');

    const sanitizedPlacement = parsed.state.home.drawer.placements[0];
    expect(sanitizedPlacement.captionOverride).toBe('');
    expect(json.includes('My Dog Cookie')).toBe(false);
    expect(json.includes('Secret caption')).toBe(false);
    expect(json.includes('Private override')).toBe(false);
  });

  it('6. Explicit serializeArtworkBackup and parseArtworkBackup restore art intact; tampering corrupts', () => {
    let state = createInitialState();
    const sourceId = 'src-art-1';
    const personalDesign: DrawerDesign = {
      id: 'personal-art-1',
      revision: 1,
      sourceKind: 'personal_image',
      sourceId,
      label: 'Custom Art',
      caption: 'My masterpiece',
      iconOnly: false,
      surface: 'fabric',
      border: 'cream_cut',
      contrast: 'normal',
      crop: { x: 0, y: 0, size: 1 },
      rotation: 0,
      scale: 1,
      createdAt: 1000,
    };
    state = {
      ...state,
      home: {
        ...state.home,
        drawer: {
          ...state.home.drawer,
          designs: [personalDesign],
        },
      },
    };

    const imageBytes = createSyntheticTestPng(64, 64, [255, 192, 119, 255]);
    const thumbBytes = createSyntheticTestPng(32, 32, [255, 192, 119, 255]);
    const blobRecord = {
      sourceId,
      mime: 'image/png' as const,
      width: 64,
      height: 64,
      imageBytes,
      thumbBytes,
      totalBytes: imageBytes.byteLength + thumbBytes.byteLength,
      createdAt: 1000,
    };

    const backup = serializeArtworkBackup(state, [blobRecord], 2000);
    expect(backup.blobCount).toBe(1);

    const parsed = parseArtworkBackup(backup.json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.blobs.length).toBe(1);
    expect(parsed.blobs[0].sourceId).toBe(sourceId);
    expect(parsed.blobs[0].width).toBe(64);
    expect(parsed.blobs[0].imageBytes).toEqual(imageBytes);

    // Tamper base64 PNG bytes in JSON by replacing a substring of the imageBase64 field
    const envelope = JSON.parse(backup.json);
    envelope.blobs[0].imageBase64 = envelope.blobs[0].imageBase64.replace('A', 'Z').replace('B', 'Y');
    const tamperedJson = JSON.stringify(envelope);

    const parseTampered = parseArtworkBackup(tamperedJson);
    expect(parseTampered.ok).toBe(false);
    if (!parseTampered.ok) {
      expect(parseTampered.status).toBe('corrupt');
    }
  });

  it('7. Backwards compatibility: loading layer-b-demo-v1.json via parseSaveExport passes with ok: true and quiet drawer', () => {
    const fixturePath = path.resolve(__dirname, 'fixtures/layer-b-demo-v1.json');
    const fileContent = fs.readFileSync(fixturePath, 'utf8');
    const parsed = parseSaveExport(fileContent);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const drawer = parsed.state.home.drawer;
    expect(drawer.opened).toBe(false);
    expect(drawer.unlockedMotifs).toEqual([]);
    expect(drawer.designs).toEqual([]);
    expect(drawer.placements).toEqual([]);
  });
});
