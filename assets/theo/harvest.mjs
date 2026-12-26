/**
 * Runs Theo's brain ahead of time and writes down what it thinks, so nobody's
 * computer has to. The page (brain.js) picks from what is kept.
 *
 *   npm i --no-save node-llama-cpp
 *   cat assets/theo/brain-3/theo.gguf.*.bin > /tmp/theo.gguf
 *   node assets/theo/harvest.mjs /tmp/theo.gguf /tmp/raw.json     # about 40 minutes on four cores
 *   node assets/theo/keep.mjs /tmp/raw.json                       # writes src/scripts/theo/thoughts.json
 */
import { writeFileSync } from 'node:fs';
import { HAPPENED } from '../../src/scripts/theo/brain.js';
import { DREAMS } from '../../src/scripts/theo/dreams.js';
import { NEEDS } from '../../src/scripts/theo/needs.js';
import { around, grammar } from '../../src/scripts/theo/theo-plan.js';

const { getLlama, LlamaGrammar, LlamaGrammarEvaluationState } = await import(process.env.LLAMA ?? 'node-llama-cpp');
const [file, out] = process.argv.slice(2), only = process.env.ONLY?.split(','), MORE = +(process.env.MORE ?? 1);
const llama = await getLlama({ gpu: false, build: 'never' }), model = await llama.loadModel({ modelPath: file });
const context = await model.createContext({ contextSize: 384, sequences: 8, threads: 4 }), seats = Array.from({ length: 8 }, () => context.getSequence());

const PLAIN = { dream: 'fly', mug: 'the coffee mug', box: 'the box', bird: 'the red bird', glow: 'the glowing man' };
const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => PLAIN[k]), pick = (l) => l[Math.floor(Math.random() * l.length)], chance = (p) => Math.random() < p;
const TIMES = ['morning', 'midday', 'afternoon', 'evening', 'night'], MOODS = ['smug', 'clingy', 'curious', 'sleepy', 'wild', 'offended'], KINDS = Object.keys(HAPPENED);
/** Where he might be, how he might feel and what might have happened, in the words he was trained on. */
function scene(skip) {
  const need = chance(0.3) ? pick(Object.keys(NEEDS)) : null, mood = need ? NEEDS[need].mood : pick(MOODS), time = ['town', 'glow'].includes(skip) ? pick(['evening', 'night']) : skip === 'sun' ? pick(TIMES.slice(0, 3)) : pick(TIMES);
  const before = chance(0.55) ? pick(KINDS.filter((k) => k !== skip && k !== 'dream')) : null, past = [need && NEEDS[need].body, before && HAPPENED[before]].filter(Boolean);
  return { mood, time, need, before, top: fill(`${time}. theo feels ${mood}.${past.length ? ` before: ${past.join('; ')}.` : ''}`) };
}
async function ask(seat, prompt, heat, max = 28, gbnf) {
  await seat.clearHistory(); const said = [], sure = []; let done = false, state;
  if (gbnf) state = new LlamaGrammarEvaluationState({ model, grammar: new LlamaGrammar(llama, { grammar: gbnf, stopGenerationTriggers: ['\n'] }) });
  for await (const r of seat.evaluateWithMetadata(model.tokenize(prompt), { confidence: true }, { seed: Math.floor(Math.random() * 2 ** 31), temperature: heat, topP: 0.92, topK: 40, minP: 0.05, grammarEvaluationState: state })) {
    if (model.isEogToken(r.token) || model.detokenize([r.token], false, said).includes('\n')) { done = true; break; }
    said.push(r.token); sure.push(Math.log(r.confidence)); if (said.length >= max) break;
  }
  return done && said.length ? { text: model.detokenize(said).trim(), sure: +(sure.reduce((a, b) => a + b, 0) / sure.length).toFixed(2) } : null;
}

const jobs = [], got = []; const add = (group, n, f) => { if (!only || only.includes(group)) for (let i = 0; i < n * MORE; i++) jobs.push([group, f]); };
for (const kind of KINDS) add('say', 140, async (s) => { const w = scene(kind), a = await ask(s, `${w.top}\nnow: ${fill(HAPPENED[kind])}.\ntheo thinks:`, 0.85); return a && { kind, ...a, mood: w.mood, time: w.time, before: w.before }; });
add('want', 1500, async (s) => { const w = scene(), a = await ask(s, `${w.top}\ntheo wants:`, 1); return a && { ...a, mood: w.mood, time: w.time, need: w.need }; });
// Left to himself he hardly ever asks for some things, so he is started off.
for (const [need, { ways }] of Object.entries(NEEDS)) for (const act of ways) add('want', 45, async (s) => { let w; do w = scene(); while (w.need && w.need !== need); const a = await ask(s, `${w.top}\ntheo wants: ${act}.`, 1); return a && { ...a, text: `${act}. ${a.text}`, mood: w.mood, time: w.time, need: w.need }; });
const room = () => around({ box: chance(0.6), bird: chance(0.25), yarn: chance(0.7), crumb: true }), feels = () => (chance(0.62) ? null : pick(['tired', 'wild']));
const idea = (more) => async (s) => { const w = scene(), can = { ...room(), feels: feels(), ...more?.() }; if (can.focus === 'box' && !can.box) return null; const a = await ask(s, `${w.top}\ntheo's idea:`, 1, 130, grammar(can)); return a && { ...a, mood: w.mood, time: w.time, dream: can.dream, focus: can.focus }; };
add('idea', 700, idea());
for (const focus of ['mug', 'plant', 'chair', 'window', 'crumb', 'yarn', 'player', 'box', 'bowl', 'dish']) add('focus', 60, idea(() => ({ focus })));
for (const [dream, d] of Object.entries(DREAMS)) add('lesson', 45, idea(() => ({ dream, title: `${d.lesson} ${1 + Math.floor(Math.random() * 6)}` })));
for (const thing of ['mug', 'box', 'bird', 'glow']) add('name', 120, async (s) => { const a = await ask(s, `${scene().top}\ntheo names ${PLAIN[thing]}:`, 1.05); return a && { ...a, thing }; });

// Shuffled, so a run that is cut short still has some of everything.
for (let i = jobs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [jobs[i], jobs[j]] = [jobs[j], jobs[i]]; }
const all = jobs.length, t0 = Date.now(); let n = 0;
await Promise.all(seats.map(async (s) => {
  for (let job; (job = jobs.shift());) { try { const a = await job[1](s); if (a) got.push({ group: job[0], ...a }); } catch (e) { if (!(n % 500)) console.error(e.message); } if (++n % 500 === 0) { console.log(`${n} of ${all}, ${got.length} kept, ${Math.round((Date.now() - t0) / 1000)} s`); writeFileSync(out, JSON.stringify(got)); } }
}));
writeFileSync(out, JSON.stringify(got)); console.log(`${got.length} thoughts in ${Math.round((Date.now() - t0) / 1000)} s`); process.exit();
