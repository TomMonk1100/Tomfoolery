"""Boil the log from watch.py down to what the page shows.

usage: python story.py <log.json>     (writes story.json beside the page)
"""
import json, random, re, sys
from pathlib import Path

here = Path(__file__).parent
sys.path.insert(0, str(here.parent))
import train

log = json.loads(Path(sys.argv[1]).read_text())
lines, _, _, happened = train.read(here.parent / 'lines.txt')
kept = lines[7::24]
random.seed(21)
plain = lambda s: re.sub(r'\{(\w+)\}', lambda m: train.SLOTS[m[1]], s)
taught = [[plain(happened[k]), plain(l)] for k, _, l in random.sample([x for x in lines if x not in kept], 9)]
taught += [['an idea', s] for s in random.sample(list(train.schemes(here.parent / 'plans.txt')), 3)]
story = {k: log[k] for k in ('steps', 'kept', 'ask', 'looks')} | {'taught': taught}
(here / 'story.json').write_text(json.dumps(story, ensure_ascii=False))
last = log['looks'][-1]
print(last['step'], '/', log['steps'], last['at'], 's', last['test'], last['says'])
