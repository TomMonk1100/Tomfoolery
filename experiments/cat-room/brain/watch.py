"""Train him from scratch and write down what he says along the way.

usage: python watch.py <untrained model folder> <where to save it> <log.json> [passes]

He is asked the same things over and over, always with the same dice, and is
marked on lines that were kept out of the lessons.
"""
import json, random, re, sys, time
from pathlib import Path
import torch
import train

ASK = [
    ('pet', 'You pet him', "evening. theo feels clingy.\nnow: the human is petting theo.\ntheo thinks:", 24),
    ('mug', 'He eyes your coffee mug', "morning. theo feels smug.\nnow: theo is about to push the coffee mug off the table.\ntheo thinks:", 24),
    ('monstera', 'He meets the monstera', "afternoon. theo feels curious.\nnow: theo is sniffing the big monstera plant.\ntheo thinks:", 24),
    ('dream', 'He falls asleep', "night. theo feels sleepy.\nnow: theo is asleep and dreaming.\ntheo thinks:", 24),
    ('name', 'He names the mug', "theo names the coffee mug:", 10),
    ('idea', 'He has an idea', "afternoon. theo feels wild.\ntheo's idea:", 90),
]


def main(base, out, log, passes=6):
    data = train.read(Path(__file__).with_name('lines.txt')); lines, wants, names, happened = data
    kept = lines[7::24]; data = ([x for x in lines if x not in kept], wants, names, happened)
    test = [(f'afternoon. theo feels curious.\nnow: {plain(happened[k])}.\ntheo thinks:', ' ' + plain(l) + '\n') for k, _, l in kept]
    story = {'started': time.time(), 'steps': 0, 'kept': len(kept), 'lessons': len(data[0]) + len(wants), 'ask': [[k, t] for k, t, *_ in ASK], 'loss': [], 'looks': []}
    looks = lambda n, all_: n in (0, 3, 6, 10, 15, 22, 30, 40, 55, 75) or (n > 75 and n % 35 == 0) or n == all_

    def watch(n, all_, loss, model, tok):
        story['steps'] = all_
        if loss is not None:
            story['loss'].append(round(loss, 3))
        if not looks(n, all_):
            return
        dice = random.getstate(), torch.get_rng_state(); model.eval(); says = []
        with torch.no_grad(), torch.autocast('cpu', torch.bfloat16):
            for key, _, prompt, most in ASK:
                torch.manual_seed(4); x = tok(prompt, return_tensors='pt')
                y = model.generate(**x, do_sample=True, temperature=0.8, top_p=0.92, max_new_tokens=most, eos_token_id=tok('\n').input_ids[0], pad_token_id=tok.eos_token_id)
                says.append(tok.decode(y[0, x.input_ids.shape[1]:], skip_special_tokens=True).strip()[:400])
            total = count = 0
            for p, c in test:
                a, b = tok(p).input_ids, tok(c).input_ids; ids = torch.tensor([a + b]); lab = torch.tensor([[-100] * len(a) + b])
                total += model(input_ids=ids, labels=lab).loss.item() * len(b); count += len(b)
        model.train(); random.setstate(dice[0]); torch.set_rng_state(dice[1])
        story['looks'].append({'step': n, 'at': round(time.time() - story['started']), 'test': round(total / count, 3), 'says': says})
        Path(log).write_text(json.dumps(story, ensure_ascii=False))
        print(n, round(total / count, 2), says[0], flush=True)

    train.main(base, out, passes, data, watch)


def plain(s):
    return re.sub(r'\{(\w+)\}', lambda m: train.SLOTS[m[1]], s)


if __name__ == '__main__':
    main(*sys.argv[1:4], int(sys.argv[4]) if len(sys.argv) > 4 else 6)
