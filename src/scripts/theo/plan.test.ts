import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

let answer = '';
vi.mock('./brain-file.js', () => ({
  WASM: '', COMPAT: '', fetchBrain: async () => new Blob([]),
  Wllama: class {
    setCompat() {} async loadModel() {} async exit() {}
    async createCompletion() {
      return { choices: [{ text: answer, finish_reason: 'stop', logprobs: { token_logprobs: [-0.4] } }] };
    }
  },
}));

const { around, grammar, parse } = await import('./theo-plan.js');
const { DREAMS } = await import('./dreams.js');
const { HAPPENED, makeBrain } = await import('./brain.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const readAsset = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function validateGbnf(gbnf: string) {
  const lines = gbnf.split('\n').filter((l) => l.trim().length > 0);
  const defined = new Set<string>();
  const refs = new Set<string>();

  for (const line of lines) {
    const m = line.match(/^([a-z]+)\s*::=\s*(.+)$/);
    expect(m, `Invalid GBNF rule line: ${line}`).not.toBeNull();
    defined.add(m![1]);

    const rhs = m![2];
    let inQuote = false;
    let escaped = false;
    let depth = 0;
    let token = '';

    for (let i = 0; i < rhs.length; i++) {
      const ch = rhs[i];
      if (inQuote) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inQuote = false;
        }
        continue;
      }

      if (ch === '"') {
        if (token) { refs.add(token); token = ''; }
        inQuote = true;
      } else if (ch === '[') {
        if (token) { refs.add(token); token = ''; }
        // Skip character class [...]
        const end = rhs.indexOf(']', i + 1);
        expect(end, `Unclosed character class in: ${line}`).toBeGreaterThan(i);
        i = end;
      } else if (ch === '(') {
        if (token) { refs.add(token); token = ''; }
        depth++;
      } else if (ch === ')') {
        if (token) { refs.add(token); token = ''; }
        depth--;
        expect(depth, `Unbalanced ')' in: ${line}`).toBeGreaterThanOrEqual(0);
      } else if (/[a-z]/.test(ch)) {
        token += ch;
      } else {
        if (token) { refs.add(token); token = ''; }
      }
    }
    if (token) refs.add(token);

    expect(inQuote, `Unclosed quote in: ${line}`).toBe(false);
    expect(depth, `Unbalanced '(' in: ${line}`).toBe(0);
  }

  expect(defined.has('root')).toBe(true);
  for (const r of refs) {
    expect(defined.has(r), `Undefined non-terminal "${r}" in GBNF`).toBe(true);
  }
}

describe('around()', () => {
  it('includes bowl, dish, player, conditional yarn, and crumb in perches unless crumb is false', () => {
    const base = around();
    for (const prop of ['bowl', 'dish', 'player', 'crumb']) {
      expect(base.places).toContain(prop);
      expect(base.things).toContain(prop);
      expect(base.looks).toContain(prop);
    }
    expect(base.perches).toContain('crumb');
    expect(base.places).not.toContain('yarn');
    expect(base.things).not.toContain('yarn');
    expect(base.looks).not.toContain('yarn');
    expect(base.things).not.toContain('glow');
    expect(base.looks).not.toContain('bird');
    expect(base.box).toBe(false);

    const full = around({ box: true, bird: true, glowLow: true, yarn: true, crumb: true });
    expect(full.box).toBe(true);
    expect(full.places).toContain('yarn');
    expect(full.things).toContain('yarn');
    expect(full.looks).toContain('yarn');
    expect(full.places).toContain('box');
    expect(full.perches).toContain('box');
    expect(full.perches).toContain('crumb');
    expect(full.round).toContain('box');
    expect(full.looks).toContain('bird');
    expect(full.things).toContain('glow');

    const noCrumb = around({ yarn: false, crumb: false });
    expect(noCrumb.places).not.toContain('yarn');
    expect(noCrumb.things).not.toContain('yarn');
    expect(noCrumb.looks).not.toContain('yarn');
    expect(noCrumb.perches).not.toContain('crumb');
  });
});

describe('parse()', () => {
  it('parses plans involving bowl, dish, player, yarn, and crumb', () => {
    const can = around({ box: true, bird: true, glowLow: true, yarn: true, crumb: true });

    const combined = parse('jump on crumb; tap player; lick bowl; sniff dish; push yarn', can);
    expect(combined).not.toBeNull();
    expect(combined).toHaveLength(5);
    expect(combined![0]).toMatchObject({ on: 'crumb' });
    expect(combined![1]).toMatchObject({ touch: 'tap', thing: 'player' });
    expect(combined![2]).toMatchObject({ touch: 'lick', thing: 'bowl' });
    expect(combined![3]).toMatchObject({ touch: 'sniff', thing: 'dish' });
    expect(combined![4]).toMatchObject({ touch: 'push', thing: 'yarn' });

    expect(parse('walk to crumb; jump on crumb', can)).toHaveLength(2);
    expect(parse('walk to player; tap player', can)).toHaveLength(2);
    expect(parse('walk to bowl; lick bowl', can)).toHaveLength(2);
    expect(parse('walk to dish; sniff dish', can)).toHaveLength(2);
    expect(parse('walk to yarn; push yarn', can)).toHaveLength(2);
  });

  it('rejects yarn when yarn: false and jump on crumb when crumb: false', () => {
    const noYarn = around({ yarn: false, crumb: true });
    expect(parse('push yarn; sit', noYarn)).toBeNull();
    expect(parse('walk to yarn; sit', noYarn)).toBeNull();
    expect(parse('sit; look at yarn', noYarn)).toBeNull();

    const noCrumb = around({ yarn: true, crumb: false });
    expect(parse('jump on crumb; sit', noCrumb)).toBeNull();
    expect(parse('walk to crumb; tap crumb', noCrumb)).not.toBeNull();
  });
});

describe('grammar() with focus and feels', () => {
  it('emits valid GBNF with focusbeat and focusmove for focus: crumb, mug, and box', () => {
    const room = around({ box: true, yarn: true, crumb: true });

    const gCrumb = grammar({ ...room, focus: 'crumb' });
    validateGbnf(gCrumb);
    expect(gCrumb).toContain('focusbeat ::= focusmove');
    expect(gCrumb).toContain('focusmove ::=');
    expect(gCrumb).toContain('" to crumb"');
    expect(gCrumb).toContain('"jump on crumb"');
    expect(gCrumb).toContain('(touch " crumb")');
    expect(gCrumb).toContain('"look at crumb"');

    const gMug = grammar({ ...room, focus: 'mug' });
    validateGbnf(gMug);
    expect(gMug).toContain('focusbeat ::= focusmove');
    expect(gMug).toContain('focusmove ::= (touch " mug") | "look at mug"');

    const gBox = grammar({ ...room, focus: 'box' });
    validateGbnf(gBox);
    expect(gBox).toContain('focusbeat ::= focusmove');
    expect(gBox).toContain('"jump over box"');
    expect(gBox).toContain('"hide behind box"');

    const gNoFocus = grammar(room);
    validateGbnf(gNoFocus);
    expect(gNoFocus).not.toContain('focusbeat');
    expect(gNoFocus).not.toContain('focusmove');
  });

  it('respects NOT.tired by omitting "run" and "jump over box" when tired', () => {
    const room = around({ box: true, yarn: true, crumb: true });
    const gTired = grammar({ ...room, focus: 'box', feels: 'tired' });
    validateGbnf(gTired);
    expect(gTired).toContain('focusbeat ::= focusmove');
    expect(gTired).toContain('"hide behind box"');
    expect(gTired).not.toContain('"run"');
    expect(gTired).not.toContain('"jump over box"');
    expect(gTired).not.toContain('"hop"');
    expect(gTired).not.toContain('"spin"');
    expect(gTired).not.toContain('"kick"');
    expect(gTired).not.toContain('"wiggle"');
    expect(gTired).not.toContain('"quickly"');
    expect(gTired).not.toContain('"stand tall"');
    expect(gTired).not.toContain('"stretch"');
  });
});

describe('asset plans and DREAMS clues', () => {
  const can = around({ box: true, bird: true, glowLow: true, yarn: true, crumb: true });

  it('every clue .try string in DREAMS parses cleanly', () => {
    for (const [dreamId, dream] of Object.entries(DREAMS) as [string, any][]) {
      for (const [idx, clue] of dream.clues.entries()) {
        const beats = parse(clue.try, can);
        expect(beats, `DREAMS.${dreamId}.clues[${idx}].try failed to parse: "${clue.try}"`).not.toBeNull();
      }
    }
  });

  for (const file of ['assets/theo/plans.txt', 'assets/theo/plans-2.txt', 'assets/theo/plans-3.txt']) {
    it(`every plan in ${file} (including all <...> variants) parses cleanly`, () => {
      const lines = readAsset(file).split(/\r?\n/);
      const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
      let checked = 0;

      for (const [idx, raw] of lines.entries()) {
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const lengths = [...trimmed.matchAll(/<([^>]+)>/g)].map((m) => m[1].split('|').length);
        const lcm = lengths.reduce((a, b) => (a * b) / gcd(a, b), 1);

        for (let k = 0; k < lcm; k++) {
          const expanded = trimmed.replace(/<([^>]+)>/g, (_, inner) => {
            const opts = inner.split('|');
            return opts[Math.floor((k / lcm) * opts.length)];
          });
          const parts = expanded.split(' | ');
          expect(parts, `${file}:${idx + 1} missing " | ": ${expanded}`).toHaveLength(2);
          const beats = parse(parts[1], can);
          expect(beats, `${file}:${idx + 1} failed to parse: "${parts[1]}"`).not.toBeNull();
          checked++;
        }
      }

      expect(checked).toBeGreaterThan(0);
    });
  }
});

describe('assets/theo/lines-3.txt validation', () => {
  const RUDE = /\b(fuck\w*|shit\w*|bitch\w*|damn|crap|sex\w*|naked|porn\w*|rape\w*|suicid\w*|murder\w*|nazi\w*|gun|guns|blood\w*|die|kill\w*|christmas|santa)\b/i;

  it('every [kind] header matches HAPPENED verbatim and every content line passes doubt() checks', async () => {
    const lines = readAsset('assets/theo/lines-3.txt').split(/\r?\n/);
    let currentKind: string | null = null;
    let isNext = false;
    let kindLines = 0;
    let headersChecked = 0;
    const seenKinds = new Set<string>();

    let brain = makeBrain({ observing: () => false } as any);
    await brain.wake(() => {});

    for (const [idx, raw] of lines.entries()) {
      const s = raw.trim();
      if (!s || s.startsWith('#')) continue;

      const head = s.match(/^\[(\w+)(?::(\w+))?\]\s*(.*)$/);
      if (head) {
        if (head[1] === 'next') {
          isNext = true;
          currentKind = head[2];
        } else {
          isNext = false;
          currentKind = head[1];
          expect((HAPPENED as Record<string, string>)[currentKind], `lines-3.txt:${idx + 1} unknown HAPPENED key [${currentKind}]`).toBe(head[3]);
          seenKinds.add(currentKind);
          headersChecked++;
          // Fresh brain per section so `said` (capped at 60) never interferes across sections.
          brain = makeBrain({ observing: () => false } as any);
          await brain.wake(() => {});
        }
        continue;
      }

      if (s.startsWith('?')) continue;
      expect(currentKind, `lines-3.txt:${idx + 1} line outside section: ${s}`).not.toBeNull();

      // Explicit doubt() checks (length, word count, word length <= 12, charset, RUDE, no banned substrings, no unexpected capitalized words).
      const words = s.toLowerCase().match(/[a-z']+/g) ?? [];
      expect(s.length, `lines-3.txt:${idx + 1} length < 3: "${s}"`).toBeGreaterThanOrEqual(3);
      expect(s.length, `lines-3.txt:${idx + 1} length > 84: "${s}"`).toBeLessThanOrEqual(84);
      expect(words.length, `lines-3.txt:${idx + 1} no words: "${s}"`).toBeGreaterThan(0);
      expect(words.length, `lines-3.txt:${idx + 1} word count > 18: "${s}"`).toBeLessThanOrEqual(18);
      for (const w of words) {
        expect(w.length, `lines-3.txt:${idx + 1} word "${w}" > 12 chars in "${s}"`).toBeLessThanOrEqual(12);
      }
      expect(s, `lines-3.txt:${idx + 1} invalid charset: "${s}"`).toMatch(/^[\w '’.,!?;:-]+$/);
      expect(s, `lines-3.txt:${idx + 1} banned substring: "${s}"`).not.toMatch(/theo (feels|thinks|wants)|\bnow:|before:/);
      expect(RUDE.test(s), `lines-3.txt:${idx + 1} RUDE match: "${s}"`).toBe(false);
      expect(
        words.some((x, i) => i > 2 && x === words[i - 1] && x === words[i - 2] && x === words[i - 3]),
        `lines-3.txt:${idx + 1} repeated word 4x: "${s}"`,
      ).toBe(false);
      if (s !== s.toUpperCase()) {
        const caps = s.match(/\b[A-Z][a-z]+/g) ?? [];
        expect(
          caps.filter((n) => n !== 'Crumb'),
          `lines-3.txt:${idx + 1} unexpected capitalized word in "${s}"`,
        ).toEqual([]);
      }

      if (!isNext && currentKind) {
        answer = s;
        const said = await brain.think(currentKind, { time: 'night', mood: 'smug' }, 500);
        expect(said, `lines-3.txt:${idx + 1} rejected by brain.doubt(): "${s}"`).toBe(s.replace(/'/g, '’'));
        kindLines++;
      }
    }

    expect(headersChecked).toBeGreaterThan(0);
    expect(seenKinds.size).toBe(headersChecked);
    expect(kindLines).toBeGreaterThan(0);
  });
});
