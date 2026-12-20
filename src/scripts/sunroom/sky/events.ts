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
    cue: 'Late golden hour in the south meadow',
    caption: 'As evening shadow reaches the limestone slab, Scout glances at the last sunny spot — and Theo claims it first with zero apologies.',
    reducedMotionText: 'Still study: Scout sitting calmly beside Theo on the warm corner of the south meadow slab.',
    minSunAltDeg: -1,
    maxSunAltDeg: 11,
    maxRainIntensity: 0.25,
  },
  {
    id: 'b-comes-on',
    title: 'The B comes on',
    category: 'first-five',
    anchorId: 'burch-hotel-illust',
    cue: 'Civil dusk (~2° to −4° sun elevation)',
    caption: 'The Burch Hotel green B warms up in two stages: a steady cool tube catch first, then full emerald glow settling quietly into the evening.',
    reducedMotionText: 'Still study: the rooftop green B steady at dusk against the tan brick mansard parapet.',
    minSunAltDeg: -6,
    maxSunAltDeg: 3,
  },
  {
    id: 'moth-duty',
    title: 'Moth duty',
    category: 'first-five',
    anchorId: 'meadow-pets',
    cue: 'Calm evening after lantern lights',
    caption: 'A lone pale moth makes one slow loop past the oil lantern. Theo tracks it calmly with half-closed eyes; tapping the lantern lets it rest.',
    reducedMotionText: 'Still study: moth resting gently beside the warm glass of the south fencepost lantern.',
    maxSunAltDeg: -2,
    maxRainIntensity: 0.15,
  },
  {
    id: 'late-pickup',
    title: 'The late pickup',
    category: 'first-five',
    anchorId: 'walker-oaks-sw',
    cue: 'After dark on Walker Street',
    caption: 'A pickup passes the darkened storefronts on Walker Street. Scout hears it first.',
    reducedMotionText: 'Still study: headlights under the streetlamps on Walker Street.',
    maxSunAltDeg: -4,
  },
  {
    id: 'make-a-wish',
    title: 'Make a wish',
    category: 'first-five',
    cue: 'Tap an open patch of dark sky',
    caption: 'A single quiet shooting star arcs silently across the Bortle-3 sky. One per deliberate tap — no fireworks, no score.',
    reducedMotionText: 'Still study: a brief silver-gold meteor streak fading quietly above the constellations.',
    maxSunAltDeg: -7,
    maxRainIntensity: 0.2,
  },
  // --- Curated Reserve Moments ---
  {
    id: 'scout-knows-road',
    title: 'Scout knows the road',
    category: 'reserve',
    anchorId: 'meadow-pets',
    cue: 'Just before a pickup enters the road',
    maxSunAltDeg: -2,
    caption: 'Scout lifts her ears a beat before distant headlights clear the cedar line — tied directly to the scheduled truck.',
    reducedMotionText: 'Still study: Scout looking alertly down the road lane.',
  },
  {
    id: 'north-star-lesson',
    title: 'North star lesson',
    category: 'reserve',
    anchorId: 'ranch-north',
    cue: 'Clear night looking north (Polaris)',
    caption: 'Follow the Big Dipper pointer stars north to find Polaris resting ~32.8° up — matching Breckenridge’s latitude above the ranch.',
    reducedMotionText: 'Polaris guide line drawn cleanly from Dubhe and Merak above the north ranch horizon.',
    maxSunAltDeg: -10,
    maxRainIntensity: 0.15,
  },
  {
    id: 'one-small-landing',
    title: 'One small landing',
    category: 'reserve',
    cue: 'Click or study the Moon',
    caption: 'Moonlight travels ~1.28 seconds from Sea of Tranquility to West Texas. Ready to fly a gentle descent yourself?',
    reducedMotionText: 'Links cleanly to the Moon Lander mini-game at /game.',
    href: '/game',
  },
  {
    id: 'crossing-guard',
    title: 'The crossing guard',
    category: 'reserve',
    anchorId: 'mile-long-bridge',
    cue: 'Hubbard Creek after dark',
    maxSunAltDeg: -2,
    caption: 'One pair of warm headlights traces the Mile-Long Bridge behind the foreground guardrail while its broken reflection skips across Hubbard Creek.',
    reducedMotionText: 'Still study: reflection ribbon under the US-180 bridge span at dusk.',
  },
  {
    id: 'light-still-on',
    title: 'A light still on',
    category: 'reserve',
    anchorId: 'courthouse-west',
    cue: 'Late night looking west at downtown',
    caption: 'Every window turns off by 11 PM except one warm upper office pane in the courthouse — maybe someone catching up on county records.',
    reducedMotionText: 'One warm upper limestone window remains lit late into the night.',
    maxSunAltDeg: -14,
  },
  {
    id: 'seasonal-ground',
    title: 'Seasonal ground',
    category: 'reserve',
    cue: 'Changes quietly across Texas seasons',
    caption: 'Subtle spring sage-green, dry July straw, October rust, and pale January frost — labeled as illustrated scenery.',
    reducedMotionText: 'Illustrated palette gently reflects the local Breckenridge calendar month.',
  },
  // --- Preserved Existing Discoveries ---
  {
    id: 'wildlife-patrol',
    title: 'Evening wildlife',
    category: 'existing',
    anchorId: 'meadow-pets',
    cue: 'Twilight & night meadow edge',
    caption: 'An armadillo shuffles along at dusk; an opossum takes the quiet midnight shift. Never crowded together.',
    reducedMotionText: 'Armadillo and opossum sightings are noted softly without looping jitter.',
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
