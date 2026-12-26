import { beforeEach, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
const { HAPPENED, makeBrain } = await import('./brain.js');
const { around, parse } = await import('./theo-plan.js');
const { makeTaste } = await import('./taste.js');
const { DREAMS } = await import('./dreams.js');
const { NEEDS } = await import('./needs.js');
const { default: book } = await import('./thoughts.json') as any;

const now = { time: 'night', mood: 'smug', body: [], fit: null, lesson: null } as any, room = around({ box: true, bird: true, yarn: true, crumb: true });
const small = { say: { pet: [['first', 0, 4], ['second', 1, 0], ['after the mug', 1, 0, 'mugAfter']] }, want: [['nap', 'my eyes are heavy', 0, 4], ['mug', 'it is too far from the floor', 0, 4]], idea: [['a walk', 'walk to rug; sit', 0, 4], ['a chase', 'run to plant; hop', 0, 4], ['a box thing', 'hide behind box; sit', 0, 4]], lesson: { 'flying lesson': ['jump on chair; hop'] }, name: { mug: ['Barnaby'] }, rare: ['the moon owes me money.'], taught: { say: { pet: [['only when clingy', 'clingy']] }, want: [['loaf', 'be bread', 'smug']], idea: [['a sit', 'sit; loaf']] } };
async function awake(b: any = small, more: any = {}) { const heard: any[] = [], brain: any = makeBrain({ fetchBook: async () => b, tell: (w: string, a: any) => heard.push([w, a]), ...more } as any); await brain.wake(); return { brain, heard }; }
beforeEach(() => { kept.clear(); vi.restoreAllMocks(); });

it('has nothing to say until his thoughts have loaded, and carries on if they never do', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const brain: any = makeBrain({ fetchBook: async () => { throw new Error('offline'); } } as any);
  expect(brain.think('pet', now)).toBeNull(); expect(await brain.wake()).toBe(false); expect(brain.think('pet', now)).toBeNull(); brain.ponder(now, room); expect(brain.takeWish()).toBeNull();
});

it('does not say the same thing twice until it has said everything, even on the next visit', async () => {
  const { brain } = await awake({ ...small, rare: [] }), lines = new Set<string>(); for (let i = 0; i < 4; i++) lines.add(brain.think('pet', now).text); expect(lines.size).toBe(4); expect(brain.think('pet', { ...now, mood: 'clingy' })).not.toBeNull(); lines.clear(); kept.clear();
  const again = (await awake({ ...small, rare: [] })).brain; for (let i = 0; i < 7; i++) lines.add(again.think('pet', now).text); expect(lines.size).toBe(7); // three of his, four by hand
  expect(lines).not.toContain('only when clingy'); const third = (await awake({ ...small, rare: [] })).brain; expect(third.think('pet', { ...now, mood: 'clingy' }).text).toBeTruthy();
  expect(again.think('pet', now)).not.toBeNull();
});

it('leans towards the mood he is in and what has just happened, and still surprises', async () => {
  const n: Record<string, number> = {};
  for (let i = 0; i < 1500; i++) { kept.clear(); const { brain } = await awake({ ...small, rare: [] }); brain.remember('mugAfter'); const s = brain.think('pet', now).text; n[s] = (n[s] ?? 0) + 1; }
  expect(n.first).toBeGreaterThan(n.second * 2); expect(n['after the mug']).toBeGreaterThan(n.second * 2); expect(n.second).toBeGreaterThan(10);
});

it('can talk himself into something', async () => {
  const { brain } = await awake({ ...small, say: { pet: [['I need a nap.', 0, 4]] }, rare: [] }); let wish: any = null;
  for (let i = 0; i < 200 && !wish?.led; i++) { brain.think('pet', now); wish = brain.takeWish(); } expect(wish).toMatchObject({ led: expect.any(String) });
});

it('wants only what helps when his body is short of something', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99); const { brain } = await awake(); brain.ponder({ ...now, fit: ['nap'] }, room); expect(brain.takeWish()).toMatchObject({ act: 'nap', why: 'my eyes are heavy' });
});

it('has only ideas the room and his legs allow', async () => {
  for (let i = 0; i < 40; i++) {
    const { brain } = await awake(); expect(brain.scheme(now, { ...around({ box: false, crumb: true }), feels: 'tired' }).idea).toMatch(/a walk|a sit/); expect(brain.scheme(now, { ...room, focus: 'box' }, true).idea).toBe('a box thing');
  }
  const { brain } = await awake(small, { dull: (s: string) => s !== 'a chase' }); expect(brain.scheme(now, room).idea).toBe('a chase'); expect(brain.scheme(now, { ...room, title: 'flying lesson 3' })).toMatchObject({ idea: 'flying lesson 3', beats: [{ on: 'chair' }, {}] });
});

it('forgets what he was about to do when something comes up', async () => { const { brain } = await awake(); brain.holdWish({ act: 'nap' }); brain.invalidate(); expect(brain.takeWish()).toBeNull(); });

it('names a thing once and calls it that', async () => {
  const { brain } = await awake({ ...small, say: { mugAfter: [['the mug fell.', 0, 4]] }, rare: [] }); expect(brain.name('mug')).toContain('Barnaby'); expect(brain.name('mug')).toBeNull(); expect(brain.happened('mugAfter')).toContain('Barnaby');
});

it('has a book with enough in it for everything that can happen', () => {
  for (const kind of Object.keys(HAPPENED)) expect(book.say[kind]?.length, kind).toBeGreaterThan(11);
  for (const { ways } of Object.values(NEEDS) as any[]) for (const act of ways.filter((w: string) => w !== 'itch')) expect(book.want.some(([a]: string[]) => a === act), act).toBe(true);
  for (const [, plan] of [...book.idea, ...book.taught.idea]) expect(parse(plan, room), plan).not.toBeNull();
  for (const d of Object.values(DREAMS) as any[]) { expect(book.lesson[d.lesson]?.length, d.lesson).toBeGreaterThan(7); for (const plan of book.lesson[d.lesson]) expect(parse(plan, room), plan).not.toBeNull(); }
  for (const thing of ['mug', 'box', 'bird', 'glow']) expect(book.name[thing].length + book.taught.name[thing].length).toBeGreaterThan(15);
});

it('remembers ideas marked good and bad', async () => {
  const taste = makeTaste(); await taste.ready; const rate = (idea: string, yes: boolean) => taste.rate({ idea, beats: parse('walk to rug; sit', room), mood: 'smug', time: 'night' } as any, yes);
  await rate('first', true); await rate('bad idea', false); expect(taste.dull('bad idea')).toBe(true); expect(taste.encore(room, false)).toBeNull(); expect(taste.encore(room, true)?.idea).toBe('first');
  await rate('second', true); await rate('third', true); expect(taste.encore(room, false)?.rated).toBe(true);
});
