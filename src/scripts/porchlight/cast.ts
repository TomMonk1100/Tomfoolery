import { paintKitty, KITTY_BOX, MEME_LOOKS, type KittyAct } from './art/kitty';
import { paintVillager, VILLAGER_BOX, type Act, type Facing, type Mood, type Prop } from './art/villager';
import type { LightKeyName } from './lighting';
import type { AppearanceRecipe } from './sim/appearance';
import type { MotifId } from './sim/drawer';
import type { PetState } from './sim/life';
import type { ActivitySlot } from './sim/types';

export type Who = 'me' | 'cat';
export type Pop = 'heart' | 'note' | 'star' | 'zzz' | 'crumb' | 'coin' | 'drop' | 'puff' | 'question';
export interface Spot { x: number; y: number }

/** One thing someone does. A scene is a short list of these for each of them. */
interface Beat {
  act?: Act;
  cat?: KittyAct;
  /** Milliseconds. Walking takes as long as it takes. */
  ms?: number;
  mood?: Mood;
  hold?: Prop | null;
  facing?: Facing;
  to?: Spot;
  run?: boolean;
  say?: string;
  pop?: Pop;
  /** One pop now, then another each time this many milliseconds pass. */
  every?: number;
  then?: () => void;
}

export interface CastHooks {
  say(who: Who, text: string, ms: number): void;
  pop(who: Who, kind: Pop): void;
  random?(): number;
}

export type SceneName =
  | 'hello' | 'toast' | 'stew' | 'play' | 'pat' | 'look' | 'buy' | 'meme' | 'poke' | 'payday' | 'wake'
  | 'baked' | 'wish' | 'broke' | 'home' | 'garden' | 'tune' | 'undo' | 'tired' | 'hungry';

export interface Actor {
  surface: HTMLCanvasElement;
  x: number;
  y: number;
  /** Room pixels for each pixel of the surface. */
  scale: number;
  footX: number;
  footY: number;
  visible: boolean;
  /** Room pixels from the feet to the top of the head. */
  tall: number;
}

const HOME: Spot = { x: 872, y: 772 };
// Park the companion cleanly beside the armchair instead of crowding the resident's shoes.
const CAT_HOME: Spot = { x: 1126, y: 794 };
/** In front of the table, so the work never hides whoever is doing it. */
const TABLE: Spot = { x: 772, y: 796 };
const WINDOW: Spot = { x: 1010, y: 690 };
const DOOR: Spot = { x: 880, y: 1420 };
const DENSITY = 2; // main.ts draws at this density too
const WALK = 260, RUN = 620;

const pick = <T,>(list: readonly T[], n: number): T => list[Math.min(list.length - 1, Math.floor(n * list.length))];
export const sizeAt = (y: number) => Math.max(1.12, Math.min(1.62, 1.5 + (y - 800) * 0.0021));

const IDLE_LINES = [
  'Quiet afternoon in Breckenridge.',
  'Smells like warm flour in here.',
  'Might water the window box later.',
  'The light hits the rug nice right now.',
  'Kettle’s almost ready.',
  'Not a bad day to stay in.',
  'I alphabetized the spoons again.',
  'Good bread takes a little patience.',
] as const;
const POKES: readonly { mood: Mood; act: Act; say: string }[] = [
  { mood: 'happy', act: 'wave', say: 'Hi! You have a very large finger.' },
  { mood: 'blep', act: 'idle', say: 'Boop received.' },
  { mood: 'surprised', act: 'cheer', say: 'AH! Oh. It’s you.' },
  { mood: 'smug', act: 'think', say: 'You may poke me once per minute. That was one.' },
  { mood: 'love', act: 'dance', say: 'Attention! My favorite!' },
];
const CAT_LINES = ['mrrp.', 'mlem.', 'No.', '…', 'I live here. You visit.', 'Feed me or I’ll sing.', 'Prrrrrrt.'] as const;
const TOAST_LINES = ['Crunch. Ten out of ten. Would toast again.', 'Oh, this is GOOD toast.', 'Toast is just bread with ambition.', 'The crumbs are for the cat. The cat disagrees.'] as const;
const LOOK_LINES = ['Who is THAT? Oh wait. That’s me!', 'I look like I own a boat.', 'Ooh. Very fancy. Very me.', 'Twirl test: passed.', 'Even the cat looked up.'] as const;
const JOB_LINES = {
  baker: ['Knead, knead, knead. I’m kneaded.', 'Flour everywhere. It’s a lifestyle.'],
  stitcher: ['Sew far, sew good.', 'I only stabbed myself once!'],
  gardener: ['Drink up, tiny salad.', 'I’m rooting for you. Get it?'],
} as const;

export function createCast(hooks: CastHooks) {
  const rand = hooks.random ?? Math.random;
  const surface = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w * DENSITY;
    c.height = h * DENSITY;
    return c;
  };
  const make = (box: { width: number; height: number; footX: number; footY: number }, at: Spot, tall: number): Actor => ({
    surface: surface(box.width, box.height), ...at, scale: 1, footX: box.footX, footY: box.footY, visible: true, tall,
  });
  const me = make(VILLAGER_BOX, HOME, 236), cat = make(KITTY_BOX, CAT_HOME, 128);
  const queue: Record<Who, Beat[]> = { me: [], cat: [] };
  const clock: Record<Who, { t: number; popped: number; from: Spot; began: boolean; facing: Facing }> = {
    me: { t: 0, popped: 0, from: { ...HOME }, began: false, facing: 'front' },
    cat: { t: 0, popped: 0, from: { ...CAT_HOME }, began: false, facing: 'left' },
  };
  let look: AppearanceRecipe | null = null;
  let art: CanvasImageSource | null = null;
  let pet: PetState | null = null;
  let job: ActivitySlot | null = null;
  let lightKey: LightKeyName = 'dusk';
  let still = false;
  let quietMs = 0, lastLine = -1, hush = 0;

  const line = (list: readonly string[]) => {
    let i = Math.floor(rand() * list.length);
    if (i === lastLine) i = (i + 1) % list.length;
    lastLine = i;
    return list[i];
  };
  const actor = (who: Who) => (who === 'me' ? me : cat);
  const away = () => Boolean(job && job.kind !== 'nap' && job.mode !== 'home');

  function start(who: Who, beats: Beat[]) {
    queue[who] = beats;
    clock[who].t = 0;
    clock[who].popped = 0;
    clock[who].began = false;
  }

  function walk(who: Who, to: Spot, run = false): Beat[] {
    const from = actor(who);
    return Math.hypot(from.x - to.x, from.y - to.y) < 12 ? [] : [{ to, run }];
  }

  /** What they get on with when nobody is asking for anything. */
  function busy(): Beat[] | null {
    if (!job) return null;
    if (job.kind === 'nap') return [{ act: 'nap', ms: 6000, mood: 'sleepy', pop: 'zzz', every: 1500 }];
    if (away()) return me.visible && me.y < 1200 ? [{ to: DOOR, run: true, then: () => { me.visible = false; } }] : [{ ms: 2000 }];
    const say = rand() < 0.4 ? line(JOB_LINES[job.trade]) : undefined;
    if (job.trade === 'baker') return [...walk('me', TABLE), { act: 'bake', hold: 'loaf', ms: 4200, mood: 'happy', say, pop: 'puff', every: 700 }];
    if (job.trade === 'gardener') return [...walk('me', WINDOW), { act: 'water', hold: 'can', ms: 4200, mood: 'happy', say, pop: 'drop', every: 900 }];
    return [...walk('me', HOME), { act: 'bake', hold: 'shirt', ms: 4200, mood: 'calm', say, pop: 'star', every: 1100 }];
  }

  function idle(who: Who): Beat[] {
    const n = rand();
    if (who === 'me') {
      const work = busy();
      if (work) return work;
      const chat = quietMs > 28_000 && rand() < 0.35;
      if (chat) quietMs = 0;
      const say = chat ? line(IDLE_LINES) : undefined;
      const back = Math.hypot(me.x - HOME.x, me.y - HOME.y) > 60 ? walk('me', HOME) : [];
      if (n < 0.44) return [...back, { act: 'idle', ms: 3200 + rand() * 2600, mood: 'happy', say }];
      if (n < 0.54) return [{ act: 'think', ms: 2600, mood: 'calm', say, pop: 'question' }];
      if (n < 0.64) return [...walk('me', WINDOW), { act: 'idle', facing: 'back', ms: 2600 }, { act: 'idle', ms: 1400, say }];
      if (n < 0.74) return [{ act: 'dance', ms: 2600, mood: 'happy', pop: 'note', every: 800 }];
      if (n < 0.82) return [{ act: 'sit', ms: 4600, hold: 'book', mood: 'calm', say }];
      if (n < 0.9) return [{ act: 'yawn', ms: 1900, mood: 'sleepy' }, { act: 'idle', ms: 2200, say }];
      return pet && pet.status !== 'just_us' ? patBeats() : [{ act: 'wave', ms: 1800, mood: 'happy', say }];
    }
    if (hush > 0) return [{ cat: 'sit', ms: 2400, facing: me.x < cat.x ? 'left' : 'right' }];
    const roam = (): Spot => ({ x: 1085 + rand() * 88, y: 776 + rand() * 34 });
    if (n < 0.24) return [{ cat: 'sit', ms: 4200 }];
    if (n < 0.44) return [{ cat: 'blep', ms: 3600, say: rand() < 0.4 ? 'mlem.' : undefined }];
    if (n < 0.62) return [{ cat: 'loaf', ms: 5200 }];
    if (n < 0.76) return [{ cat: 'sleep', ms: 8200, pop: 'zzz', every: 2200 }];
    if (n < 0.9) return [{ to: roam() }, { cat: 'stare', ms: 2600, facing: me.x < cat.x ? 'left' : 'right' }];
    if (n < 0.96) return [{ cat: 'dance', ms: 3200, pop: 'note', every: 900 }];
    return [{ to: { x: 1250, y: 780 }, run: true }, { to: { x: 940, y: 840 }, run: true }, { to: roam(), run: true }, { cat: 'melt', ms: 3000 }];
  }

  function patBeats(): Beat[] {
    const side = me.x <= cat.x ? -1 : 1;
    const to = { x: cat.x + side * 116, y: cat.y - 4 };
    return [...walk('me', to), {
      act: 'pet', facing: side < 0 ? 'right' : 'left', ms: 2400, mood: 'love', pop: 'heart', every: 600,
    }];
  }

  const cheer = (say?: string, pop: Pop = 'star'): Beat => ({ act: 'cheer', ms: 1500, mood: 'sparkle', say, pop, every: 260 });

  /** Everything a button can set off. Someone always moves at once. */
  function play(name: SceneName, detail: { text?: string; meme?: MotifId; hold?: Prop } = {}) {
    quietMs = 0;
    hush = 5200;
    if (away() && name !== 'payday') {
      start('cat', [{ cat: 'stare', ms: 2200, say: 'They’re at work. I’m in charge.' }]);
      return;
    }
    me.visible = true;
    const catWatch: Beat[] = [{ cat: 'stare', ms: 2600, facing: me.x < cat.x ? 'left' : 'right' }];
    const scenes: Record<SceneName, () => [Beat[], Beat[]?]> = {
      hello: () => [[{ act: 'wave', ms: 2600, mood: 'happy', say: detail.text, pop: 'heart' }], [{ cat: 'blep', ms: 3000 }]],
      toast: () => [[{ act: 'eat', hold: 'toast', ms: 2700, mood: 'chewing', pop: 'crumb', every: 420 }, cheer(line(TOAST_LINES), 'heart')], catWatch],
      stew: () => [[{ act: 'eat', hold: 'stew', ms: 3000, mood: 'chewing', pop: 'heart', every: 700 }, cheer('My compliments to me!', 'heart')], [{ cat: 'scream', ms: 3400, say: 'Where is MINE?' }]],
      play: () => {
        const n = rand();
        if (n < 0.5 || !pet || pet.status === 'just_us') {
          return [
            [...walk('me', HOME), { act: 'dance', ms: 5200, mood: 'happy', pop: 'note', every: 380, say: line(['Dance break!', 'Shake what the bakery gave you!', 'Nobody’s watching. Except the cat.']) }, cheer()],
            [{ cat: 'dance', ms: 6600, pop: 'note', every: 560 }, { cat: 'melt', ms: 2200 }],
          ];
        }
        if (n < 0.78) {
          return [
            [{ act: 'spin', ms: 900, mood: 'surprised', say: 'ZOOMIES!' }, { act: 'cheer', ms: 3400, mood: 'happy', pop: 'star', every: 700 }],
            [{ to: { x: 1290, y: 790 }, run: true }, { to: { x: 700, y: 850 }, run: true }, { to: { x: 1240, y: 830 }, run: true }, { to: { x: 760, y: 800 }, run: true }, { to: CAT_HOME, run: true }, { cat: 'melt', ms: 2600, say: 'Worth it.' }],
          ];
        }
        return [
          [{ act: 'think', facing: 'right', ms: 1700, mood: 'smug', say: 'Staring contest. Go.' }, { act: 'idle', facing: 'right', ms: 1900, mood: 'surprised' }, { act: 'yawn', ms: 900, mood: 'sad' }, { act: 'cheer', ms: 1400, mood: 'happy', say: 'You always win!', pop: 'star', every: 300 }],
          [{ cat: 'stare', facing: 'left', ms: 3900 }, { cat: 'shades', ms: 2800, say: 'Undefeated.' }],
        ];
      },
      pat: () => [patBeats(), [{ cat: 'pet', ms: 3400, pop: 'heart', every: 900 }, { cat: 'blep', ms: 2600, say: line(CAT_LINES) }]],
      look: () => [[{ act: 'spin', ms: 900, mood: 'happy', pop: 'star', every: 220 }, { act: 'idle', ms: 2200, mood: 'sparkle', say: detail.text ?? (rand() < 0.4 ? line(LOOK_LINES) : undefined) }], [{ cat: rand() < 0.3 ? 'judge' : 'stare', ms: 3200 }]],
      buy: () => [[{ act: 'show', hold: detail.hold ?? 'present', ms: 1900, mood: 'sparkle', say: detail.text, pop: 'star', every: 260 }, cheer()], [{ cat: 'box', ms: 4200, say: 'The box is mine.' }]],
      meme: () => {
        const act = detail.meme ? MEME_LOOKS[detail.meme][0] : 'blep';
        const fast = act === 'zoom';
        return [
          [{ act: 'idle', facing: 'right', ms: 1300, mood: 'surprised', pop: 'question' }, { act: 'cheer', ms: 2600, mood: 'happy', say: line(['HAHA. Look at that cat!', 'I’m printing this one.', 'It’s so true though.', 'This is art.']), pop: 'star', every: 500 }],
          fast ? [{ to: { x: 1280, y: 800 }, run: true }, { to: { x: 760, y: 846 }, run: true }, { to: CAT_HOME, run: true }, { cat: 'melt', ms: 2000 }] : [{ cat: act, ms: 5600, pop: act === 'dance' ? 'note' : undefined, every: 700 }],
        ];
      },
      poke: () => { const p = pick(POKES, rand()); return [[{ act: p.act, ms: 2200, mood: p.mood, say: p.say, pop: p.mood === 'love' ? 'heart' : 'star' }]]; },
      payday: () => {
        const back: Beat[] = me.y > 1000 || !me.visible ? [{ to: HOME, run: true }] : walk('me', HOME);
        me.visible = true;
        return [[...back, { act: 'show', hold: 'coin', ms: 2200, mood: 'sparkle', say: detail.text ?? line(['PAYDAY!', 'We’re rich! Ish!', 'Cha-ching!']), pop: 'coin', every: 160 }, cheer(undefined, 'coin')], [{ cat: 'dance', ms: 3600 }]];
      },
      wake: () => [[{ act: 'yawn', ms: 1700, mood: 'sleepy', say: 'I dreamed I was a baguette.' }, cheer()], catWatch],
      baked: () => [[...walk('me', TABLE), { act: 'bake', hold: 'loaf', ms: 1400, mood: 'happy', pop: 'puff', every: 260 }, { act: 'show', hold: 'loaf', ms: 2400, mood: 'sparkle', say: 'Look at my son. He’s bread.', pop: 'star', every: 300 }], [{ cat: 'loaf', ms: 5400, say: 'I am also bread.' }]],
      wish: () => [[...(queue.me[0]?.act === 'nap' ? [] : queue.me.slice(0, 2)), { ...cheer(detail.text, 'heart'), ms: 2200 }]],
      broke: () => [[{ act: 'think', ms: 2400, mood: 'sad', say: detail.text ?? 'My pockets are just lint and dreams.', pop: 'question' }], catWatch],
      tired: () => [[{ act: 'yawn', ms: 2400, mood: 'sleepy', say: 'Too… sleepy… Nap first?' }], catWatch],
      hungry: () => [[{ act: 'think', ms: 2400, mood: 'sad', say: 'I can’t work on an empty tummy. Toast?' }], catWatch],
      home: () => [[{ act: 'spin', ms: 900, mood: 'surprised', pop: 'star', every: 220 }, cheer(detail.text ?? 'I love it here!')], [{ to: { x: 1200, y: 830 } }, { cat: 'stare', ms: 2400 }]],
      garden: () => [[...walk('me', WINDOW), { act: 'water', hold: 'can', ms: 3000, mood: 'happy', say: 'Drink up, tiny salad.', pop: 'drop', every: 420 }], catWatch],
      tune: () => [[{ act: 'dance', ms: 4200, mood: 'happy', pop: 'note', every: 300, say: 'This one goes out to the cat.' }], [{ cat: 'dance', ms: 4200, pop: 'note', every: 700 }]],
      undo: () => [[{ act: 'idle', ms: 1600, mood: 'smug', say: 'That never happened.' }]],
    };
    const [mine, cats] = scenes[name]();
    start('me', mine);
    if (cats) start('cat', cats);
  }

  function begin(who: Who, beat: Beat) {
    const c = clock[who], a = actor(who);
    c.began = true;
    c.from = { x: a.x, y: a.y };
    c.facing = beat.facing ?? (beat.to ? Math.abs(beat.to.x - a.x) > Math.abs(beat.to.y - a.y) * 0.6 || who === 'cat' ? (beat.to.x > a.x ? 'right' : 'left') : beat.to.y < a.y ? 'back' : 'front' : who === 'me' ? 'front' : c.facing);
    if (beat.say) hooks.say(who, beat.say, Math.max(2600, beat.say.length * 62));
    if (beat.pop) hooks.pop(who, beat.pop);
  }

  function advance(who: Who, ms: number) {
    const c = clock[who], a = actor(who);
    if (!queue[who].length) start(who, idle(who));
    const beat = queue[who][0];
    if (!c.began) begin(who, beat);
    c.t += ms;
    let done: boolean;
    if (beat.to) {
      const far = Math.hypot(beat.to.x - c.from.x, (beat.to.y - c.from.y) * 1.5);
      const raw = still || !far ? 1 : Math.min(1, ((c.t / 1000) * (beat.run ? RUN : WALK)) / far);
      // Soft cubic smoothstep easing so starts and stops feel grounded.
      const part = raw * raw * (3 - 2 * raw);
      a.x = c.from.x + (beat.to.x - c.from.x) * part;
      a.y = c.from.y + (beat.to.y - c.from.y) * part;
      done = raw >= 1;
    } else done = c.t >= (beat.ms ?? 1000);
    if (beat.pop && beat.every && Math.floor(c.t / beat.every) > c.popped) {
      c.popped = Math.floor(c.t / beat.every);
      hooks.pop(who, beat.pop);
    }
    if (done) {
      queue[who].shift();
      c.t = 0;
      c.popped = 0;
      c.began = false;
      beat.then?.();
    }
  }

  function clear(a: Actor) {
    const ctx = a.surface.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, a.surface.width, a.surface.height);
    ctx.scale(DENSITY, DENSITY);
    return ctx;
  }

  function paint() {
    const mine = queue.me[0], c = clock.me;
    me.scale = sizeAt(me.y) / DENSITY;
    if (me.visible && look) {
      paintVillager(clear(me), look, {
        act: mine?.to ? 'walk' : mine?.act ?? 'idle', t: (c.t / 1000) * (mine?.run ? 1.8 : 1), mood: mine?.mood ?? 'happy',
        hold: mine?.hold, facing: c.facing, art, still, lightKey,
      });
    }
    const theirs = queue.cat[0], k = clock.cat;
    cat.scale = (sizeAt(cat.y) * 0.98) / DENSITY;
    cat.visible = Boolean(pet && pet.status !== 'just_us');
    if (cat.visible && pet) {
      paintKitty(clear(cat), {
        act: theirs?.to ? (theirs.run ? 'zoom' : 'walk') : theirs?.cat ?? 'sit', t: k.t / 1000, still,
        facing: k.facing === 'back' ? 'front' : k.facing, coat: pet.coat, species: pet.species, collar: pet.collarColor,
        lightKey,
      });
    }
  }

  return {
    me, cat, play, paint,
    /** Moves time along. The caller paints afterwards. */
    step(ms: number) {
      quietMs += ms;
      hush = Math.max(0, hush - ms);
      advance('me', ms);
      if (pet && pet.status !== 'just_us') advance('cat', ms);
    },
    setStill(next: boolean) { still = next; },
    setLight(next: LightKeyName) { lightKey = next; },
    setLook(next: AppearanceRecipe, shirt: CanvasImageSource | null) { look = next; art = shirt; },
    setPet(next: PetState) { pet = next; },
    setJob(next: ActivitySlot | null, settled = true) {
      const same = next?.id === job?.id;
      job = next;
      if (same) return;
      if (settled) start('me', busy() ?? []);
      else if (away()) { me.visible = false; me.y = DOOR.y; }
      if (!job && !me.visible) { me.visible = true; me.x = HOME.x; me.y = HOME.y; }
    },
    /** True while a scene is running, so reduced motion still shows each step. */
    acting: () => hush > 0 || Boolean(job),
    /** Someone who is walking or dancing wants a smoother picture. */
    lively: () => [queue.me[0], queue.cat[0]].some((b) => b && (b.to || !['idle', 'sit', 'nap', 'think'].includes(b.act ?? 'idle') || ['zoom', 'dance', 'shades', 'pet'].includes(b.cat ?? ''))),
  };
}
export type Cast = ReturnType<typeof createCast>;
