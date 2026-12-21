/**
 * Seeded quiet environmental event scheduler & Field Notes catalog (Phase 8).
 *
 * Design principles (from Breckenridge-Sky-Window.md §10):
 * - At most ONE autonomous story moment runs at a time, separated by generous quiet gaps.
 * - Seeded deterministically by Texas local date + observer ID + event ID.
 * - Deduplicated per session so nothing repeats like a mechanical loop.
 * - Every discovery has a keyboard/touch-accessible still entry inside Field Notes.
 * - No intrusive popups, toast storms, or achievement counters.
 */

export type FieldNoteCategory = 'first-five' | 'reserve' | 'existing';

export interface FieldNoteEntry {
  readonly id: string;
  readonly title: string;
  readonly category: FieldNoteCategory;
  readonly anchorId?: string;
  readonly cue: string;
  readonly caption: string;
  readonly reducedMotionText: string;
  readonly href?: string;
  readonly minSunAltDeg?: number;
  readonly maxSunAltDeg?: number;
  readonly maxRainIntensity?: number;
}

export const FIELD_NOTES: readonly FieldNoteEntry[] = [
  // --- First Five Core Moments ---
  {
    id: 'last-warm-patch',
    title: 'The last warm patch',
    category: 'first-five',
    anchorId: 'meadow-pets',
    cue: 'At the front steps',
    caption: 'Scout and Theo have the run of the yard. Tap each of them to see who got the warm spot.',
    reducedMotionText: 'At the front steps.',
    minSunAltDeg: -1,
    maxSunAltDeg: 11,
    maxRainIntensity: 0.25,
  },
  {
    id: 'b-comes-on',
    title: 'The B comes on',
    category: 'first-five',
    anchorId: 'burch-hotel-illust',
    cue: 'Walker Street at dusk',
    caption: 'The green B belongs to the old Burch Hotel. First National Bank moved into the tower long after the hotel opened.',
    reducedMotionText: 'Walker Street at dusk.',
    minSunAltDeg: -6,
    maxSunAltDeg: 3,
  },
  {
    id: 'moth-duty',
    title: 'Moth duty',
    category: 'first-five',
    anchorId: 'meadow-pets',
    cue: 'After the porch light comes on',
    caption: 'The porch light has a tiny visitor. Tap the lantern to give it a rest.',
    reducedMotionText: 'After the porch light comes on.',
    maxSunAltDeg: -2,
    maxRainIntensity: 0.15,
  },
  {
    id: 'late-pickup',
    title: 'Look up from Walker',
    category: 'first-five',
    anchorId: 'walker-oaks-sw',
    cue: 'Over the rooftops',
    caption: 'Watch for swallows above the bank. Across Breckenridge Avenue, the old oil derrick recalls the boom years.',
    reducedMotionText: 'Over the rooftops.',
    minSunAltDeg: 2,
    maxRainIntensity: 0.25,
  },
  {
    id: 'make-a-wish',
    title: 'Make a wish',
    category: 'first-five',
    cue: 'After dark',
    caption: 'Tap an open patch of night sky for a shooting star.',
    reducedMotionText: 'After dark.',
    maxSunAltDeg: -7,
    maxRainIntensity: 0.2,
  },
  // --- Curated Reserve Moments ---
  {
    id: 'scout-knows-road',
    title: 'Porch weather',
    category: 'reserve',
    anchorId: 'meadow-pets',
    cue: 'Around the yard',
    minSunAltDeg: 4,
    maxRainIntensity: 0.25,
    caption: 'Look for a butterfly near the steps. The limestone and tin roof take their cues from Central Texas ranch homes.',
    reducedMotionText: 'Around the yard.',
  },
  {
    id: 'north-star-lesson',
    title: 'Water for the herd',
    category: 'reserve',
    anchorId: 'ranch-north',
    cue: 'Out in the pasture',
    caption: 'The wheel of a stock windmill catches the breeze to draw water for livestock. Watch its speed change with the wind.',
    reducedMotionText: 'Out in the pasture.',
    minSunAltDeg: 0,
    maxRainIntensity: 0.4,
  },
  {
    id: 'one-small-landing',
    title: 'One small landing',
    category: 'reserve',
    cue: 'On a moonlit night',
    caption: 'Light from the Moon takes about 1.3 seconds to reach us. Try landing there yourself.',
    reducedMotionText: 'On a moonlit night.',
    href: '/game',
  },
  {
    id: 'crossing-guard',
    title: 'The crossing guard',
    category: 'reserve',
    anchorId: 'mile-long-bridge',
    cue: 'Over Hubbard Creek',
    maxSunAltDeg: -2,
    caption: 'Follow the tiny cars along U.S. 180. Locals call this stretch of road the Mile Long Bridge.',
    reducedMotionText: 'Over Hubbard Creek.',
  },
  {
    id: 'light-still-on',
    title: 'Two banks, one street',
    category: 'reserve',
    anchorId: 'burch-hotel-illust',
    cue: '101 East Walker Street',
    caption: 'The old bank with four columns on West Walker is now the Swenson Memorial Museum. The tower here stands on East Walker.',
    reducedMotionText: '101 East Walker Street.',
  },
  {
    id: 'seasonal-ground',
    title: 'Still water',
    anchorId: 'mile-long-bridge',
    category: 'reserve',
    cue: 'Beyond the bridge',
    caption: 'Watch for a widening ring on the reservoir. Something just broke the surface.',
    reducedMotionText: 'Beyond the bridge.',
  },
  // --- Preserved Existing Discoveries ---
  {
    id: 'wildlife-patrol',
    title: 'Evening lights',
    category: 'existing',
    anchorId: 'meadow-pets',
    cue: 'At the edge of the yard',
    caption: 'A few pinpoints of light come and go as the yard slips into evening.',
    reducedMotionText: 'At the edge of the yard.',
    maxSunAltDeg: -3,
    maxRainIntensity: 0.22,
  },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export interface EventScheduleContext {
  readonly texasDateKey: string; // e.g., '2026-12-19'
  readonly observerId: string;
  readonly sunAltDeg: number;
  readonly rainIntensity: number;
  readonly nowMs: number;
  readonly viewId: import('./landmarks').SceneViewId;
}

export interface ActiveSceneEvent {
  readonly id: string;
  readonly startedAtMs: number;
  readonly durationMs: number;
}

export class QuietEventScheduler {
  private active: ActiveSceneEvent | null = null;
  private lastEndedAtMs = 0;
  private readonly seenThisSession = new Set<string>();
  private readonly quietGapMs: number;

  constructor(quietGapMs = 75_000) {
    this.quietGapMs = quietGapMs;
  }

  getActive(nowMs: number): ActiveSceneEvent | null {
    if (this.active && nowMs >= this.active.startedAtMs + this.active.durationMs) {
      this.lastEndedAtMs = nowMs;
      this.active = null;
    }
    return this.active;
  }

  /** Clear any currently active scene story event (e.g., when switching Town <-> Bridge views). */
  clearActive(): void {
    this.active = null;
  }

  /** Manually trigger a deliberate visitor discovery (e.g., wishing star or clicking a Field Note). */
  trigger(id: string, nowMs: number, durationMs = 6000): ActiveSceneEvent {
    this.active = { id, startedAtMs: nowMs, durationMs };
    this.seenThisSession.add(id);
    return this.active;
  }

  /**
   * Poll once every few seconds. Starts at most one eligible un-seen quiet story
   * moment when conditions match and the minimum quiet gap has elapsed.
   */
  tick(ctx: EventScheduleContext): ActiveSceneEvent | null {
    const running = this.getActive(ctx.nowMs);
    if (running) return running;
    if (this.lastEndedAtMs > 0 && ctx.nowMs - this.lastEndedAtMs < this.quietGapMs) {
      return null;
    }

    const candidates = FIELD_NOTES.filter((note) => {
      if (this.seenThisSession.has(note.id)) return false;
      if (note.id === 'make-a-wish' || note.id === 'one-small-landing' || note.id === 'seasonal-ground') {
        return false;
      }
      if (note.id === 'crossing-guard' && ctx.viewId !== 'bridge-study') return false;
      if (note.anchorId) {
        const location = note.anchorId === 'mile-long-bridge' ? 'bridge-study'
          : note.anchorId === 'meadow-pets' ? 'homestead'
          : note.anchorId === 'ranch-north' ? 'ranch' : 'town';
        if (location !== ctx.viewId) return false;
      }
      if (note.minSunAltDeg !== undefined && ctx.sunAltDeg < note.minSunAltDeg) return false;
      if (note.maxSunAltDeg !== undefined && ctx.sunAltDeg > note.maxSunAltDeg) return false;
      if (note.maxRainIntensity !== undefined && ctx.rainIntensity > note.maxRainIntensity) return false;
      return true;
    });

    if (candidates.length === 0) return null;

    // Deterministic daily ordering so a visitor returning today sees unhurried variety.
    candidates.sort((a, b) => {
      const ha = hashSeed(`${ctx.texasDateKey}:${ctx.observerId}:${a.id}`);
      const hb = hashSeed(`${ctx.texasDateKey}:${ctx.observerId}:${b.id}`);
      return ha - hb;
    });

    const pick = candidates[0];
    return this.trigger(pick.id, ctx.nowMs, pick.id === 'b-comes-on' ? 8500 : 7000);
  }
}
