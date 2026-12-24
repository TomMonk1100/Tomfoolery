import { expect, it, vi } from 'vitest';

let answer = '', slow = 0, asked = 0;
vi.mock('./brain-file.js', () => ({
  WASM: '', COMPAT: '', fetchBrain: async () => new Blob([]),
  Wllama: class {
    setCompat() {} async loadModel() {} async exit() {}
    async createCompletion() {
      asked++; const text = answer; await new Promise((r) => { setTimeout(r, slow); });
      return (async function* () { yield { choices: [{ text, finish_reason: 'stop', logprobs: { content: [{ token: text, logprob: -0.5, top_logprobs: [] }] } }] }; })();
    }
  },
}));
const { makeBrain } = await import('./brain.js'), now = { time: 'night', mood: 'smug' }, later = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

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
