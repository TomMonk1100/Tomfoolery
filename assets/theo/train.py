"""Teach a small open model (SmolLM2-135M-Instruct, Apache 2.0) to be Theo.

usage: python train.py <model folder> <where to save it> [passes]
He studies lines.txt, lines-2.txt, plans.txt and plans-2.txt. Every pass is saved
beside the last, because the final one is not always the best (see watch.py).
"""
import random, re, sys, time
from pathlib import Path
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

random.seed(7); torch.manual_seed(7)
TIMES = ['morning', 'midday', 'afternoon', 'evening', 'night']
MOODS = ['smug', 'sleepy', 'clingy', 'wild', 'offended', 'curious']
SLOTS = {'mug': 'the coffee mug', 'box': 'the box', 'bird': 'the red bird', 'glow': 'the glowing man'}


HERE = Path(__file__).parent


def lessons():
    """Everything he is taught, and the lines kept back to mark him with."""
    lines, wants, names, happened = read(HERE / 'lines.txt')
    more, want_more, _, _ = read(HERE / 'lines-2.txt')
    kept = more[29::30]
    return (lines + [x for i, x in enumerate(more) if i % 30 != 29], wants + want_more, names, happened), kept


def read(path):
    lines, wants, names, happened, kind = [], [], {}, {}, None
    only = None
    for raw in Path(path).read_text().splitlines():
        raw = raw.strip()
        if not raw or raw.startswith('#'):
            continue
        head = re.match(r'\[(\w+)(?::(\w+))?\]\s*(.*)', raw)
        if head:
            kind, only = head.groups(), None
            if kind[0] not in ('next', 'names') and kind[2]:
                happened[kind[0]] = kind[2]
        elif raw.startswith('?'):
            only = raw[1:].split()
        elif kind[0] == 'names':
            names[kind[1]] = [n.strip() for n in raw.split(',')]
        elif kind[0] == 'next':
            wants.append((kind[1], kind[2].split(), raw))
        else:
            lines.append((kind[0], only, raw))
    return lines, wants, names, happened


PARTS = ['paw up', 'wiggle', 'hop', 'spin', 'shake head', 'nod', 'tilt head', 'tail up', 'tail puffed', 'tail wag', 'wink', 'eyes wide', 'squint', 'tongue out', 'purr', 'slowly', 'quickly', 'look at human', 'look at ceiling']


def schemes(*paths):
    """One telling of every plan. Now and then a beat goes missing or gets a flourish, so he learns the words and not the scripts."""
    for raw in '\n'.join(p.read_text() for p in paths).splitlines():
        if not raw.strip() or raw.startswith('#'):
            continue
        n = random.random()
        raw = re.sub(r'<([^>]+)>', lambda m: (w := m[1].split('|'))[int(n * len(w))], raw)
        ideas, plan = raw.split(' | ')
        beats = plan.split('; ')
        if len(beats) > 4 and random.random() < 0.25:
            beats.pop(random.randrange(1, len(beats) - 1))
        if random.random() < 0.35:
            k = random.randrange(len(beats)); extra = random.choice(PARTS)
            if beats[k].count(' + ') < 2 and extra not in beats[k] and not ('look at' in extra and 'look at' in beats[k]):
                beats[k] += ' + ' + extra
        yield f"{random.choice(ideas.split(' // '))} | {'; '.join(beats)}"


def context(happened, names, only=None, skip=()):
    """The same few words the page will write: when, how he feels, what he did, what things are called."""
    when = [w for w in only or [] if w in TIMES]; mood = [w for w in only or [] if w in MOODS]
    known = {k: random.choice(v) for k, v in names.items() if random.random() < 0.6}
    fill = lambda s: re.sub(r'\{(\w+)\}', lambda m: known.get(m[1], SLOTS[m[1]]), s)
    before = random.sample([v for k, v in happened.items() if k not in skip], random.choice([0, 1, 2, 2]))
    top = f"{random.choice(when or TIMES)}. theo feels {random.choice(mood or MOODS)}."
    if before:
        top += ' before: ' + '; '.join(before) + '.'
    called = [f'{SLOTS[k]} is {n}' for k, n in known.items()]
    random.shuffle(called)
    if called:
        top += ' ' + ', '.join(called) + '.'
    return top, fill


def examples(data):
    lines, wants, names, happened = data
    for kind, only, line in lines:
        top, fill = context(happened, names, only, (kind,))
        yield f'{fill(top)}\nnow: {fill(happened[kind])}.\ntheo thinks:', ' ' + fill(line)
    for act, moods, line in wants * 2:
        top, fill = context(happened, names, moods, (act,))
        yield f'{fill(top)}\ntheo wants:', f' {act}. {fill(line)}'
    for _ in range(3):
        for scheme in schemes(HERE / 'plans.txt', HERE / 'plans-2.txt'):
            top, fill = context(happened, names)
            yield f"{fill(top)}\ntheo's idea:", ' ' + scheme
    for thing, list_ in names.items():
        for name in list_:
            yield f'theo names {SLOTS[thing]}:', ' ' + name


def main(base, out, passes=4, data=None, watch=None):
    """`watch(step, steps, loss, model, tok)` is called before every step, for looking over his shoulder."""
    tok = AutoTokenizer.from_pretrained(base); model = AutoModelForCausalLM.from_pretrained(base, dtype=torch.float32)
    data = data or lessons()[0]; model.train()
    size, all_, ends = 16, [], []
    for _ in range(passes):
        some = list(examples(data)); random.shuffle(some)
        some = [(tok(p).input_ids, tok(c + '\n').input_ids) for p, c in some]
        # Neighbours of about the same length waste less padding.
        for i in range(0, len(some), size * 8):
            near = sorted(some[i:i + size * 8], key=lambda e: len(e[0]) + len(e[1])); few = [near[j:j + size] for j in range(0, len(near), size)]
            random.shuffle(few); all_ += few
        ends.append(len(all_))
    opt = torch.optim.AdamW(model.parameters(), lr=1e-4, weight_decay=0.05, betas=(0.9, 0.98)); start = time.time()
    for n, group in enumerate(all_):
        for g in opt.param_groups:
            g['lr'] = 1e-4 * min(1, (n + 1) / 15) * (1 - 0.95 * n / len(all_))
        long = max(len(p) + len(c) for p, c in group)
        ids = torch.zeros(len(group), long, dtype=torch.long); lab = torch.full_like(ids, -100)
        for k, (p, c) in enumerate(group):
            ids[k, :len(p) + len(c)] = torch.tensor(p + c); lab[k, len(p):len(p) + len(c)] = torch.tensor(c)
        with torch.autocast('cpu', torch.bfloat16):
            loss = model(input_ids=ids, labels=lab).loss
        if watch:
            watch(n, len(all_), loss.item(), model, tok)
        loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); opt.zero_grad()
        if n + 1 in ends[:-1]:
            model.save_pretrained(f'{out}-pass{ends.index(n + 1) + 1}'); tok.save_pretrained(f'{out}-pass{ends.index(n + 1) + 1}')
        if n % 20 == 0 or n == len(all_) - 1:
            print(f'{n}/{len(all_)} loss {loss.item():.2f} {time.time() - start:.0f}s', flush=True)
    if watch:
        watch(len(all_), len(all_), None, model, tok)
    model.eval(); model.to(torch.float16).save_pretrained(out); tok.save_pretrained(out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 4)
