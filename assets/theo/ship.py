"""Train, pick the best pass, pack brain-3, update brain-file.js, and benchmark.

usage:
  python assets/theo/ship.py [--base HuggingFaceTB/SmolLM2-135M-Instruct] [--passes 3] [--quant Q8_0] [--ref path.gguf]
"""
import argparse, hashlib, itertools, math, random, re, shutil, sys, tempfile, time
from pathlib import Path
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
sys.path.insert(0, str(HERE))
import pack, train

TARGET_BRAIN = 'brain-3'
NUM_WORDS = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight'}


def plain(s):
    return re.sub(r'\{(\w+)\}', lambda m: train.SLOTS.get(m[1], m[1]), s)


def norm(s):
    return re.sub(r'\s+', ' ', s.strip().lower().replace('\u2019', "'"))


def expand_variants(raw):
    m = re.search(r'<([^>]+)>', raw)
    if not m:
        return [raw]
    opts = m[1].split('|')
    out = []
    for opt in opts:
        out.extend(expand_variants(raw[:m.start()] + opt + raw[m.end():]))
    return out


def lesson_counts():
    total_lines = 0
    for name in ('lines.txt', 'lines-2.txt', 'lines-3.txt'):
        lines, wants, _, _ = train.read(HERE / name)
        total_lines += len(lines) + len(wants)
    total_plans = 0
    for name in ('plans.txt', 'plans-2.txt', 'plans-3.txt'):
        for raw in (HERE / name).read_text().splitlines():
            if raw.strip() and not raw.strip().startswith('#'):
                total_plans += 1
    return total_lines, total_plans


def collect_known():
    seen_lines = set()
    for name in ('lines.txt', 'lines-2.txt', 'lines-3.txt'):
        lines, wants, _, _ = train.read(HERE / name)
        for _, _, line in lines:
            seen_lines.add(norm(plain(line)))
        for _, _, raw in wants:
            seen_lines.add(norm(plain(raw)))
    seen_titles = set()
    for name in ('plans.txt', 'plans-2.txt', 'plans-3.txt'):
        for raw in (HERE / name).read_text().splitlines():
            s = raw.strip()
            if not s or s.startswith('#'):
                continue
            for v in expand_variants(s):
                ideas, _ = v.split(' | ', 1)
                for title in ideas.split(' // '):
                    seen_titles.add(norm(title))
    return seen_lines, seen_titles


def resolve_ref_gguf(tmp_dir, ref_arg):
    if ref_arg:
        return Path(ref_arg).resolve(), None
    candidates = sorted(
        (d for d in (REPO / 'public/theo').glob('brain-*') if d.is_dir() and list(d.glob('theo.gguf.*.bin'))),
        key=lambda d: int(d.name.split('-')[-1]) if d.name.split('-')[-1].isdigit() else 0,
    )
    if not candidates:
        raise SystemExit('Could not find public/theo/brain-*/theo.gguf.*.bin. Pass --ref <path.gguf>.')
    src = candidates[-1]
    parts = sorted(src.glob('theo.gguf.*.bin'), key=lambda p: int(p.name.split('.')[-2]))
    ref = tmp_dir / 'ref.gguf'
    with ref.open('wb') as out:
        for p in parts:
            out.write(p.read_bytes())
    lic = (src / 'LICENSE.txt').read_bytes() if (src / 'LICENSE.txt').exists() else None
    print(f'Reference GGUF built from {src.name} ({len(parts)} parts)', flush=True)
    return ref, lic


def resolve_base(base_arg):
    p = Path(base_arg)
    if p.exists():
        return str(p.resolve())
    from huggingface_hub import snapshot_download
    print(f'Downloading base model {base_arg}...', flush=True)
    return snapshot_download(base_arg)


def eval_loss(model, tok, test):
    dev = next(model.parameters()).device
    was_train = model.training
    model.eval()
    total = count = 0
    with torch.no_grad():
        for prompt, comp in test:
            a = tok(prompt).input_ids
            b = tok(comp).input_ids
            ids = torch.tensor([a + b], device=dev)
            lab = torch.tensor([[-100] * len(a) + b], device=dev)
            total += model(input_ids=ids, labels=lab).loss.item() * len(b)
            count += len(b)
    if was_train:
        model.train()
    return total / max(1, count)


def benchmark(best_dir, happened):
    dev = torch.device('cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu')
    tok = AutoTokenizer.from_pretrained(best_dir)
    model = AutoModelForCausalLM.from_pretrained(best_dir, dtype=torch.float16 if dev.type == 'cuda' else torch.float32).to(dev)
    model.eval()
    rng = random.Random(42)
    keys = sorted(happened.keys())
    seen_lines, seen_titles = collect_known()
    thought_prompts = []
    for i in range(64):
        k = keys[i % len(keys)]
        when = rng.choice(train.TIMES)
        mood = rng.choice(train.MOODS)
        thought_prompts.append((k, f'{when}. theo feels {mood}.\nnow: {plain(happened[k])}.\ntheo thinks:'))
    torch.manual_seed(11)
    nl_id = tok('\n').input_ids[0]
    line_hits = 0
    samples = {}
    with torch.no_grad():
        for k, prompt in thought_prompts:
            x = {a: b.to(dev) for a, b in tok(prompt, return_tensors='pt').items()}
            y = model.generate(**x, do_sample=True, temperature=0.85, top_p=0.92, max_new_tokens=28, eos_token_id=nl_id, pad_token_id=tok.eos_token_id)
            out = tok.decode(y[0, x['input_ids'].shape[1]:], skip_special_tokens=True).strip()
            if norm(out) in seen_lines:
                line_hits += 1
            if k in ('yarn', 'vacuum', 'focus', 'impostor', 'snoopy', 'tidy', 'pet', 'mug') and k not in samples:
                samples[k] = out
        idea_hits = 0
        idea_samples = []
        for i in range(24):
            when = rng.choice(train.TIMES)
            mood = rng.choice(train.MOODS)
            prompt = f"{when}. theo feels {mood}.\ntheo's idea:"
            x = {a: b.to(dev) for a, b in tok(prompt, return_tensors='pt').items()}
            y = model.generate(**x, do_sample=True, temperature=0.95, top_p=0.92, max_new_tokens=90, eos_token_id=nl_id, pad_token_id=tok.eos_token_id)
            out = tok.decode(y[0, x['input_ids'].shape[1]:], skip_special_tokens=True).strip()
            title = out.split(' | ', 1)[0].strip()
            if norm(title) in seen_titles:
                idea_hits += 1
            if i < 4:
                idea_samples.append(out)
    print('\n--- Benchmark (copy into docs/theo.md) ---')
    print(f'Thoughts that repeat a lesson word for word: {line_hits} of 64')
    print(f'Idea titles that repeat a lesson: {idea_hits} of 24')
    for k, v in samples.items():
        print(f'  sample [{k}]: {v}')
    for s in idea_samples:
        print(f'  sample [idea]: {s}')


def update_brain_file(size_mb, part_count, total_bytes):
    path = REPO / 'src/scripts/theo/brain-file.js'
    text = path.read_text()
    word = NUM_WORDS.get(part_count, str(part_count))
    idxs = ', '.join(str(i) for i in range(part_count))
    text = re.sub(
        r'public/theo/brain-\d+, one \d+ MB file cut into [a-z0-9]+ parts',
        f'public/theo/{TARGET_BRAIN}, one {size_mb} MB file cut into {word} parts',
        text,
    )
    text = re.sub(
        r"export const BRAIN = 'brain-\d+', SIZE = '\d+ MB';",
        f"export const BRAIN = '{TARGET_BRAIN}', SIZE = '{size_mb} MB';",
        text,
    )
    text = re.sub(
        r'PARTS = \[[^\]]+\]\.map\(\(i\) => `/theo/\$\{BRAIN\}/theo\.gguf\.\$\{i\}\.bin`\), BYTES = \d+;',
        f'PARTS = [{idxs}].map((i) => `/theo/${{BRAIN}}/theo.gguf.${{i}}.bin`), BYTES = {total_bytes};',
        text,
    )
    path.write_text(text)
    print(f'Updated {path.relative_to(REPO)} -> {TARGET_BRAIN}, {size_mb} MB, {part_count} parts, {total_bytes} bytes', flush=True)


def write_notice(out_dir, total_lines, total_plans, quant, part_names, sha256_hex):
    n = len(part_names)
    word = NUM_WORDS.get(n, str(n))
    bits = {'Q8_0': '8 bits', 'Q5_K': '5 bits (K-quant, embeddings 8 bits)', 'Q5_1': '5 bits (embeddings 8 bits)', 'Q5_0': '5 bits (embeddings 8 bits)', 'Q4_K': '4 bits (K-quant, embeddings 8 bits)'}.get(quant, quant)
    rounded_lines = f'{(total_lines // 50) * 50:,}'
    join_cmd = f"cat {' '.join(part_names)} > theo.gguf"
    text = (
        "Theo's brain\n\n"
        "This is a changed copy of SmolLM2-135M-Instruct by Hugging Face\n"
        "(https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct), shared under the\n"
        "Apache License 2.0. The license is in LICENSE.txt beside this file.\n\n"
        f"What changed: it was trained further on about {rounded_lines} short lines and {total_plans} plans to\n"
        f"think like one black cat, then rounded to {bits} and cut into {word} parts.\n"
        "The lessons and the scripts are in assets/theo in\n"
        "https://github.com/TomMonk1100/Tomfoolery, and docs/theo.md there explains them.\n\n"
        "To put the parts back together:\n"
        f"{join_cmd}\n\n"
        "sha256 of the whole file:\n"
        f"{sha256_hex}\n\n"
        "In the page it is run by wllama (https://github.com/ngxson/wllama), MIT license.\n"
    )
    (out_dir / 'NOTICE.txt').write_text(text)


def main():
    ap = argparse.ArgumentParser(description='Train, pack, install, and benchmark Theo brain-3.')
    ap.add_argument('--base', default='HuggingFaceTB/SmolLM2-135M-Instruct', help='Local HF folder or Hugging Face repo id')
    ap.add_argument('--passes', type=int, default=3, help='Number of training passes (default: 3)')
    ap.add_argument('--quant', default='Q8_0', help='GGUF quant for 2D block weights (embeddings stay Q8_0)')
    ap.add_argument('--ref', default=None, help='Path to a SmolLM2-135M .gguf reference file')
    args = ap.parse_args()

    t0 = time.time()
    with tempfile.TemporaryDirectory(prefix='theo-ship-') as tmp:
        tmp_dir = Path(tmp)
        ref_gguf, lic_bytes = resolve_ref_gguf(tmp_dir, args.ref)
        base_dir = resolve_base(args.base)

        data, kept = train.lessons()
        _, _, _, happened = data
        test = [(f'afternoon. theo feels curious.\nnow: {plain(happened[k])}.\ntheo thinks:', ' ' + plain(l) + '\n') for k, _, l in kept]
        print(f'Loaded {len(data[0])} lines, {len(data[1])} wants, {len(kept)} held-out test lines', flush=True)

        out_model = tmp_dir / 'theo'
        scores = {}
        pass_ends = {}

        def watch_cb(n, all_, loss, model, tok):
            if not pass_ends:
                for p_idx in range(1, args.passes + 1):
                    pass_ends[math.floor(all_ * p_idx / args.passes)] = p_idx
            if n == 0 or n in pass_ends:
                score = eval_loss(model, tok, test)
                label = 'start' if n == 0 else f'pass{pass_ends[n]}'
                scores[label] = score
                print(f'EVAL {label} (step {n}/{all_}): held-out test loss = {score:.4f}', flush=True)

        train.main(base_dir, str(out_model), args.passes, data, watch_cb)

        pass_dirs = {}
        for p_idx in range(1, args.passes):
            cand = tmp_dir / f'theo-pass{p_idx}'
            if cand.exists():
                pass_dirs[f'pass{p_idx}'] = cand
        pass_dirs[f'pass{args.passes}'] = out_model

        ranked = sorted(pass_dirs.items(), key=lambda kv: scores.get(kv[0], float('inf')))
        best_label, best_dir = ranked[0]
        print('\n--- Pass selection ---')
        for label, _ in sorted(pass_dirs.items()):
            mark = '  <-- winner' if label == best_label else ''
            print(f'  {label}: test loss {scores.get(label, float("nan")):.4f}{mark}')

        dest = REPO / 'public/theo' / TARGET_BRAIN
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True, exist_ok=True)
        print(f'\nPacking {best_label} with quant={args.quant} into {dest.relative_to(REPO)}...', flush=True)
        pack.main(str(best_dir), str(ref_gguf), str(dest), args.quant)

        parts = sorted(dest.glob('theo.gguf.*.bin'), key=lambda p: int(p.name.split('.')[-2]))
        if not parts:
            raise SystemExit('Packing produced no .bin parts.')
        h = hashlib.sha256()
        total_bytes = 0
        for p in parts:
            chunk = p.read_bytes()
            h.update(chunk)
            total_bytes += len(chunk)
        sha256_hex = h.hexdigest()
        size_mb = round(total_bytes / 1_000_000)

        if lic_bytes is not None:
            (dest / 'LICENSE.txt').write_bytes(lic_bytes)
        total_lines, total_plans = lesson_counts()
        write_notice(dest, total_lines, total_plans, args.quant, [p.name for p in parts], sha256_hex)
        update_brain_file(size_mb, len(parts), total_bytes)

        old_dir = REPO / 'public/theo/brain-2'
        if old_dir.exists():
            shutil.rmtree(old_dir)
            print('Removed public/theo/brain-2/', flush=True)

        benchmark(str(best_dir), happened)
        print(f'\nDone in {round((time.time() - t0) / 60, 1)} min. Total {total_bytes} bytes ({size_mb} MB) in {len(parts)} parts. sha256: {sha256_hex}')
        print('Next: update docs/theo.md with the numbers above, run npm run verify, and commit/push.')


if __name__ == '__main__':
    main()
