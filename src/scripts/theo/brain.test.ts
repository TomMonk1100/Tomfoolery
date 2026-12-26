import { expect, it, vi } from 'vitest';

let answer = '', slow = 0, asked = 0, lastOpts: any = null, tokenLogprobs = [-0.5];
vi.mock('./brain-file.js', () => ({
  WASM: '', COMPAT: '', fetchBrain: async () => new Blob([]),
  Wllama: class {
    setCompat() {} async loadModel() {} async exit() {}
    async createCompletion(opts: any) {
      asked++; lastOpts = opts; const text = answer, lps = [...tokenLogprobs];
      await new Promise((r) => { setTimeout(r, slow); });
      if (opts?.stream === false) {
        return { choices: [{ text, finish_reason: 'stop', logprobs: { token_logprobs: lps } }] };
      }
      return (async function* () {
        yield { choices: [{ text, finish_reason: 'stop', logprobs: { content: [{ token: text, logprob: lps[0], top_logprobs: [] }] } }] };
      })();
    }
  },
}));
const { makeBrain } = await import('./brain.js'), now = { time: 'night', mood: 'smug' }, later = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const { around, parse } = await import('./theo-plan.js');
const { makeTaste } = await import('./taste.js');

it('keeps a thought that came too late and says it the next time', async () => {
  const heard: any[] = [], brain = makeBrain({ tell: (what: string, about: any) => { heard.push([what, about]); } } as any); await brain.wake(() => {});
  answer = 'I meant to do that.'; slow = 40; expect(await brain.think('pet', now, 5)).toBe(null); await later(80);
  expect(await brain.think('pet', now, 5)).toBe('I meant to do that.'); expect(asked).toBe(1);
  // Now that he has said it, he won't say it again.
  slow = 0; expect(await brain.think('pet', now, 60)).toBe(null); expect(heard.filter(([w]) => w === 'judge').at(-1)[1].why).toBe('he has said it already');
});

it('says so when he wants nothing he can name', async () => {
  const heard: any[] = [], brain = makeBrain({ tell: (what: string, about: any) => { heard.push([what, about]); } } as any); await brain.wake(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0.99); answer = 'hm'; await brain.ponder(now, {}); vi.restoreAllMocks(); expect(heard.at(-1)[1].why).toMatch(/settle/);
});

it('uses non-streaming completion when observing is false and still checks sureness', async () => {
  slow = 0;
  const heard: any[] = [], brain = makeBrain({ observing: () => false, tell: (what: string, about: any) => { heard.push([what, about]); } } as any);
  await brain.wake(() => {});

  answer = 'maybe a snack.'; tokenLogprobs = [-2.5];
  expect(await brain.think('pet', now, 500)).toBe(null);
  expect(lastOpts.stream).toBe(false);
  expect(lastOpts.logprobs).toBe(1);
  expect(heard.filter(([w]) => w === 'word')).toHaveLength(0);
  expect(heard.filter(([w]) => w === 'judge').at(-1)[1].why).toBe('he wasn’t sure enough of it');

  answer = 'very good pets.'; tokenLogprobs = [-0.4, -0.6];
  expect(await brain.think('pet', now, 500)).toBe('very good pets.');
  expect(lastOpts.stream).toBe(false);
  expect(lastOpts.logprobs).toBe(1);
  expect(heard.filter(([w]) => w === 'word')).toHaveLength(0);
  expect(heard.filter(([w]) => w === 'judge').at(-1)[1].why).toBe('');
});

it('uses streaming completion with logprobs: 4 and emits word events when observing is true', async () => {
  slow = 0; tokenLogprobs = [-0.5];
  const heard: any[] = [], brain = makeBrain({ observing: () => true, tell: (what: string, about: any) => { heard.push([what, about]); } } as any);
  await brain.wake(() => {});

  answer = 'purring nicely.';
  expect(await brain.think('pet', now, 500)).toBe('purring nicely.');
  expect(lastOpts.stream).toBe(true);
  expect(lastOpts.logprobs).toBe(4);
  expect(heard.filter(([w]) => w === 'word').length).toBeGreaterThan(0);
});

it('doubt() accepts Crumb as a known name and rejects unknown proper nouns', async () => {
  slow = 0; tokenLogprobs = [-0.5];
  const heard: any[] = [], brain = makeBrain({ tell: (what: string, about: any) => { heard.push([what, about]); } } as any);
  await brain.wake(() => {});

  answer = 'Steve is very loud.';
  expect(await brain.think('vacuum', now, 500)).toBe(null);
  expect(heard.filter(([w]) => w === 'judge').at(-1)[1].why).toBe('he named somebody who isn’t here');

  answer = 'Crumb is very loud.';
  expect(await brain.think('vacuum', now, 500)).toBe('Crumb is very loud.');
  expect(heard.filter(([w]) => w === 'judge').at(-1)[1].why).toBe('');
});

it('top() places named items before before: so back-to-back thoughts share a stable prompt prefix', async () => {
  slow = 0; tokenLogprobs = [-0.5];
  const brain = makeBrain({ observing: () => false } as any);
  await brain.wake(() => {});

  answer = 'Barnaby';
  expect(await brain.name('mug')).toContain('Barnaby');

  brain.remember('hello');
  answer = 'that mug looks shaky.';
  await brain.think('pet', now, 500);
  const firstPrompt: string = lastOpts.prompt;
  expect(firstPrompt).toContain('the coffee mug is Barnaby.');
  expect(firstPrompt).toContain('before:');
  expect(firstPrompt.indexOf('the coffee mug is Barnaby')).toBeLessThan(firstPrompt.indexOf('before:'));

  brain.remember('sun');
  answer = 'time for a nice wash.';
  await brain.think('wash', now, 500);
  const secondPrompt: string = lastOpts.prompt;
  const prefixEnd = 'the coffee mug is Barnaby.';
  const idx1 = firstPrompt.indexOf(prefixEnd) + prefixEnd.length;
  const idx2 = secondPrompt.indexOf(prefixEnd) + prefixEnd.length;
  expect(firstPrompt.slice(0, idx1)).toBe(secondPrompt.slice(0, idx2));
});

it('scheme() includes can.focus constraint in limit', async () => {
  slow = 0; tokenLogprobs = [-0.5];
  const heard: any[] = [], brain = makeBrain({ observing: () => false, tell: (what: string, about: any) => { heard.push([what, about]); } } as any);
  await brain.wake(() => {});

  const can = { ...around({ box: true, yarn: true, crumb: true }), focus: 'crumb', feels: 'tired' };
  answer = 'riding the round horse | walk to crumb; jump on crumb';
  const res = await brain.scheme(now, can, false);
  expect(res).not.toBeNull();
  expect(res!.idea).toBe('riding the round horse');
  const askEvent = heard.filter(([w]) => w === 'ask').at(-1)[1];
  expect(askEvent.limit).toContain('It has to involve the crumb.');
  expect(askEvent.limit).toContain('He’s too tired to run or jump, so he can’t pick those.');
});

it('taste tracks likedCount and requires >2 likes for automatic encore unless manual is true', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
  try {
    const can = around({ box: true, yarn: true, crumb: true });
    const taste = makeTaste();
    await taste.ready;
    expect(taste.likedCount).toBe(0);
    expect(taste.encore(can, false)).toBeNull();
    expect(taste.encore(can, true)).toBeNull();

    await taste.rate({ idea: 'first idea', beats: parse('walk to rug; sit', can), mood: 'smug', time: 'night' }, true);
    expect(taste.likedCount).toBe(1);
    expect(taste.encore(can, false)).toBeNull();
    expect(taste.encore(can, true)?.idea).toBe('first idea');

    await taste.rate({ idea: 'bad idea', beats: parse('walk to rug; loaf', can), mood: 'smug', time: 'night' }, false);
    expect(taste.likedCount).toBe(1);
    expect(taste.dull('bad idea')).toBe(true);
    expect(taste.encore(can, false)).toBeNull();

    await taste.rate({ idea: 'second idea', beats: parse('walk to chair; sit', can), mood: 'smug', time: 'night' }, true);
    expect(taste.likedCount).toBe(2);
    expect(taste.encore(can, false)).toBeNull();
    expect(taste.encore(can, true)).not.toBeNull();

    await taste.rate({ idea: 'third idea', beats: parse('walk to corner; loaf', can), mood: 'smug', time: 'night' }, true);
    expect(taste.likedCount).toBe(3);
    const auto = taste.encore(can, false);
    expect(auto).not.toBeNull();
    expect(auto!.rated).toBe(true);
    expect(auto!.beats.length).toBeGreaterThan(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('rejects stale ponder() reply after brain.invalidate()', async () => {
  const heard: any[] = [], brain = makeBrain({ observing: () => false, tell: (w: string, a: any) => heard.push([w, a]) } as any);
  await brain.wake(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  answer = 'nap. time for a quiet nap.'; slow = 40; tokenLogprobs = [-0.4];
  const p = brain.ponder(now, {});
  brain.invalidate();
  await p;
  vi.restoreAllMocks();
  slow = 0;
  expect(brain.takeWish()).toBeNull();
  expect(heard.filter(([w]) => w === 'judge').at(-1)?.[1].why).toBe('the moment passed');
});

it('rejects stale scheme() reply after brain.invalidate()', async () => {
  const heard: any[] = [], brain = makeBrain({ observing: () => false, tell: (w: string, a: any) => heard.push([w, a]) } as any);
  await brain.wake(() => {});
  const can = around({ box: true, yarn: true, crumb: true });
  answer = 'late plan | walk to rug; sit'; slow = 40; tokenLogprobs = [-0.4];
  const p = brain.scheme(now, can);
  brain.invalidate();
  const res = await p;
  slow = 0;
  expect(res).toBeNull();
  expect(heard.filter(([w]) => w === 'judge').at(-1)?.[1].why).toBe('the moment passed');
});

it('rejects infeasible ponder() act when can.acts excludes it', async () => {
  const heard: any[] = [], brain = makeBrain({ observing: () => false, tell: (w: string, a: any) => heard.push([w, a]) } as any);
  await brain.wake(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  answer = 'mug. going to shove that mug.'; slow = 0; tokenLogprobs = [-0.4];
  await brain.ponder(now, { acts: ['sit', 'loaf', 'nap'] });
  vi.restoreAllMocks();
  expect(brain.takeWish()).toBeNull();
  expect(heard.filter(([w]) => w === 'judge').at(-1)?.[1].why).toBe('not possible right now');
});

it('keeps an idea you asked for, even if you pet him while he thinks', async () => {
  const brain = makeBrain({ observing: () => false } as any);
  await brain.wake(() => {});
  answer = 'late plan | walk to rug; sit'; slow = 40; tokenLogprobs = [-0.4];
  const p = brain.scheme(now, around({ box: true, yarn: true, crumb: true }), true);
  brain.invalidate();
  const res = await p;
  slow = 0;
  expect(res?.beats.length).toBe(2);
});
