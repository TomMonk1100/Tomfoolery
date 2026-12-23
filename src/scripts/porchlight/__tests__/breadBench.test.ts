import { describe, it, expect } from 'vitest';
import { createInitialState, apply } from '../sim/engine';
import {
  MAX_LOAF_STROKES,
  MAX_STROKE_POINTS,
  LOAF_ELLIPSE_RADIUS,
  simplifyStroke,
  sanitizeLoafStrokes,
  STENCILS,
} from '../sim/loaf';
import { serializeSave, parseSaveExport } from '../save/export';
import { validateState } from '../save/validate';
import type { NormPoint, LoafStroke } from '../sim/types';

describe('Porchlight Bread Bench (Card B05)', () => {
  it('1. simplifyStroke clamps, dedups, simplifies 50 points to <= 16, and rounds', () => {
    // Clamping outside ellipse
    const outOfBounds: NormPoint[] = [
      [2.0, 0.0],
      [0.0, 3.0],
    ];
    const clamped = simplifyStroke(outOfBounds);
    expect(clamped.length).toBeGreaterThan(0);
    for (const pt of clamped) {
      const dist = Math.hypot(pt[0], pt[1]);
      expect(dist).toBeLessThanOrEqual(LOAF_ELLIPSE_RADIUS + 1e-5);
    }

    // Dropping duplicates
    const withDupes: NormPoint[] = [
      [0.1, 0.1],
      [0.1, 0.1],
      [0.2, 0.2],
      [0.2, 0.2],
    ];
    const deduped = simplifyStroke(withDupes);
    expect(deduped.length).toBe(2);

    // 50-point curved stroke simplified to <= MAX_STROKE_POINTS (16)
    const curve50: NormPoint[] = Array.from({ length: 50 }, (_, i) => [
      Math.cos((i / 49) * Math.PI) * 0.8,
      Math.sin((i / 49) * Math.PI) * 0.8,
    ]);
    const simplified = simplifyStroke(curve50);
    expect(simplified.length).toBeLessThanOrEqual(MAX_STROKE_POINTS);
    expect(simplified.length).toBeGreaterThanOrEqual(2);

    // Deterministic rounding (test coordinates have at most 3 decimal places)
    for (const pt of simplified) {
      expect(pt[0]).toBe(Math.round(pt[0] * 1000) / 1000);
      expect(pt[1]).toBe(Math.round(pt[1] * 1000) / 1000);
    }
  });

  it('2. sanitizeLoafStrokes caps at 6, drops 1-point degenerate strokes, and preserves depth', () => {
    const strokes: LoafStroke[] = [
      { depth: 'deep', points: [[0, 0], [0.1, 0.1]] },
      { depth: 'shallow', points: [[0, 0], [0.2, 0.2]] },
      { depth: 'deep', points: [[0, 0]] }, // 1-point degenerate
      { depth: 'deep', points: [[0.1, 0], [0.3, 0]] },
      { depth: 'shallow', points: [[0, 0.1], [0, 0.3]] },
      { depth: 'deep', points: [[-0.2, 0], [-0.4, 0]] },
      { depth: 'shallow', points: [[0.2, 0.2], [0.4, 0.4]] },
      { depth: 'deep', points: [[-0.1, -0.1], [-0.3, -0.3]] }, // 8th stroke
    ];

    const sanitized = sanitizeLoafStrokes(strokes);
    expect(sanitized.length).toBeLessThanOrEqual(MAX_LOAF_STROKES);
    expect(sanitized.length).toBe(6); // capped at 6
    for (const s of sanitized) {
      expect(s.points.length).toBeGreaterThanOrEqual(2);
      expect(['shallow', 'deep']).toContain(s.depth);
    }
    // Verify depth preservation
    expect(sanitized[0].depth).toBe('deep');
    expect(sanitized[1].depth).toBe('shallow');
  });

  it('3. Crooked three-ray sun survives bake_loaf -> serializeSave -> parseSaveExport -> validateState', () => {
    const sunStencil = STENCILS.find((s) => s.id === 'three_ray_sun');
    expect(sunStencil).toBeDefined();

    // Make slightly crooked coordinates
    const crookedStrokes: LoafStroke[] = sunStencil!.strokes.map((stroke, sIdx) => ({
      depth: stroke.depth,
      points: stroke.points.map(([x, y], pIdx) => [
        x + (sIdx === 0 && pIdx === 0 ? 0.03 : 0.01),
        y - (pIdx === 1 ? 0.02 : 0.0),
      ] as NormPoint),
    }));

    const initialState = createInitialState({ now: 1000 });
    const bakeRes = apply(initialState, {
      type: 'bake_loaf',
      actionId: 'bake-sun',
      expectedRevision: 0,
      now: 1000,
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      strokes: crookedStrokes,
      eatNow: false,
    });
    expect(bakeRes.ok).toBe(true);
    if (!bakeRes.ok) return;

    const savedState = bakeRes.state;
    const jsonText = serializeSave(savedState, 5000);
    const parseRes = parseSaveExport(jsonText);
    expect(parseRes.ok).toBe(true);
    if (!parseRes.ok) return;

    const validatedRes = validateState(parseRes.state);
    expect(validatedRes.status).toBe('ok');
    if (validatedRes.status !== 'ok') return;

    const loadedLoaf = validatedRes.state.home.latestLoaf;
    expect(loadedLoaf).not.toBeNull();
    expect(loadedLoaf?.shape).toBe('round');
    expect(loadedLoaf?.doughColor).toBe('honey');
    expect(loadedLoaf?.bakeColor).toBe('golden');
    expect(loadedLoaf?.strokes.length).toBe(crookedStrokes.length);
  });

  it('4. Baking messy loaf (0 strokes & 6 crossed strokes) at 0 meters feeds Robin and allows start_errand', () => {
    const testCases: { name: string; strokes: LoafStroke[] }[] = [
      { name: '0 strokes', strokes: [] },
      {
        name: '6 crossed strokes',
        strokes: Array.from({ length: 6 }, (_, i) => ({
          depth: (i % 2 === 0 ? 'deep' : 'shallow') as 'deep' | 'shallow',
          points: [
            [-0.5 + i * 0.1, -0.5] as NormPoint,
            [0.5 - i * 0.1, 0.5] as NormPoint,
          ],
        })),
      },
    ];

    for (const tc of testCases) {
      let state = createInitialState({ now: 1000 });
      // Zero out coins, stamina, fullness, joy
      state = {
        ...state,
        coins: 0,
        resident: {
          ...state.resident,
          meters: { stamina: 0, fullness: 0, joy: 0 },
        },
      };

      const bakeRes = apply(state, {
        type: 'bake_loaf',
        actionId: `bake-${tc.name.replace(/\s+/g, '-')}`,
        expectedRevision: 0,
        now: 1000,
        shape: 'long',
        doughColor: 'rye',
        bakeColor: 'deep',
        strokes: tc.strokes,
        eatNow: true,
      });

      expect(bakeRes.ok).toBe(true);
      if (!bakeRes.ok) continue;

      const fedState = bakeRes.state;
      expect(fedState.resident.meters.fullness).toBe(30);
      expect(fedState.resident.meters.stamina).toBe(8);
      expect(fedState.resident.meters.joy).toBe(16);

      // Immediately try start_errand
      const errandRes = apply(fedState, {
        type: 'start_errand',
        actionId: `errand-${tc.name.replace(/\s+/g, '-')}`,
        expectedRevision: fedState.header.revision,
        now: 1000,
        trade: 'baker',
      });
      expect(errandRes.ok).toBe(true);
    }
  });

  it('5. bake_loaf with eatNow: false saves loaf and adds +16 joy without modifying fullness/stamina', () => {
    let state = createInitialState({ now: 1000 });
    state = {
      ...state,
      resident: {
        ...state.resident,
        meters: { stamina: 50, fullness: 50, joy: 20 },
      },
    };

    const bakeRes = apply(state, {
      type: 'bake_loaf',
      actionId: 'bake-save-only',
      expectedRevision: 0,
      now: 1000,
      shape: 'round',
      doughColor: 'oat',
      bakeColor: 'pale',
      strokes: [],
      eatNow: false,
    });

    expect(bakeRes.ok).toBe(true);
    if (!bakeRes.ok) return;

    const nextState = bakeRes.state;
    expect(nextState.resident.meters.stamina).toBe(50);
    expect(nextState.resident.meters.fullness).toBe(50);
    expect(nextState.resident.meters.joy).toBe(36); // 20 + 16
    expect(nextState.home.latestLoaf).not.toBeNull();
  });

  it('6. validateState accepts legacy v1 snapshot with defaults and rejects invalid loaf/shape/outcome', () => {
    const baseLegacy = {
      header: {
        schemaVersion: 1,
        saveId: 'legacy-save',
        revision: 1,
        lastSettledAt: 0,
        remainders: { staminaRemainderMs: 0, fullnessRemainderMs: 0, joyRemainderMs: 0 },
        seed: 123,
        rngCalls: 0,
      },
      resident: {
        name: 'Robin',
        meters: { stamina: 80, fullness: 80, joy: 80 },
        skills: { baker: 0, stitcher: 0, gardener: 0 },
      },
      coins: 30,
      home: {
        shellId: 'mesquite_cottage',
      },
      activity: null,
      history: {
        settledActionIds: [],
        settledEventIds: [],
      },
      settings: {
        soundEnabled: true,
        reducedMotion: false,
        lightOverride: 'auto',
      },
    };

    // Accepts legacy snapshot omitting latestLoaf, extraPlate, pendingInvitation, etc.
    const res = validateState(baseLegacy);
    expect(res.status).toBe('ok');
    if (res.status === 'ok') {
      expect(res.state.home.latestLoaf).toBeNull();
      expect(res.state.home.extraPlate).toBeNull();
      expect(res.state.history.pendingInvitation).toBeNull();
      expect(res.state.history.returnedOffer).toBeNull();
      expect(res.state.history.notebook).toEqual([]);
      expect(res.state.history.savedLoaves).toEqual([]);
      expect(res.state.history.recentOutcomes).toEqual([]);
      expect(res.state.history.firstLoafResponded).toBe(false);
    }

    // Rejects loaf with > 6 strokes
    const invalidStrokesCount = JSON.parse(JSON.stringify(baseLegacy));
    invalidStrokesCount.home.latestLoaf = {
      id: 'loaf-bad',
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      bakedAt: 0,
      strokes: Array.from({ length: 7 }, () => ({
        depth: 'deep',
        points: [[0, 0], [0.1, 0.1]],
      })),
    };
    expect(validateState(invalidStrokesCount).status).toBe('corrupt');

    // Rejects loaf with > 16 points in a stroke
    const invalidPointsCount = JSON.parse(JSON.stringify(baseLegacy));
    invalidPointsCount.home.latestLoaf = {
      id: 'loaf-bad-pts',
      shape: 'round',
      doughColor: 'honey',
      bakeColor: 'golden',
      bakedAt: 0,
      strokes: [
        {
          depth: 'deep',
          points: Array.from({ length: 17 }, (_, i) => [i * 0.01, 0]),
        },
      ],
    };
    expect(validateState(invalidPointsCount).status).toBe('corrupt');

    // Rejects invalid shape
    const invalidShape = JSON.parse(JSON.stringify(baseLegacy));
    invalidShape.home.latestLoaf = {
      id: 'loaf-bad-shape',
      shape: 'triangle',
      doughColor: 'honey',
      bakeColor: 'golden',
      bakedAt: 0,
      strokes: [],
    };
    expect(validateState(invalidShape).status).toBe('corrupt');

    // Rejects invalid outcome in extraPlate
    const invalidOutcome = JSON.parse(JSON.stringify(baseLegacy));
    invalidOutcome.home.extraPlate = {
      loafId: 'loaf-1',
      outcome: 'bogus_outcome',
      line: 'hello',
      loaf: {
        id: 'loaf-1',
        shape: 'round',
        doughColor: 'honey',
        bakeColor: 'golden',
        bakedAt: 0,
        strokes: [],
      },
      resolvedAt: 0,
    };
    expect(validateState(invalidOutcome).status).toBe('corrupt');
  });
});
