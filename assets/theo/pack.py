"""Turn the trained model into one quantized file the page can run, cut into parts.
GitHub refuses files over 100 MB, so no part is bigger than 40 MB. Joined end to end they are an ordinary GGUF.

usage: python pack.py <trained folder> <any SmolLM2-135M .gguf, for its settings> <folder for the parts> [quant]
"""
import hashlib, sys
from pathlib import Path
import numpy as np
import torch
from gguf import GGMLQuantizationType as Q, GGUFReader, GGUFValueType, GGUFWriter, quants
from safetensors.torch import load_file

NAMES = {'self_attn.q_proj': 'attn_q', 'self_attn.k_proj': 'attn_k', 'self_attn.v_proj': 'attn_v', 'self_attn.o_proj': 'attn_output', 'mlp.gate_proj': 'ffn_gate',
         'mlp.up_proj': 'ffn_up', 'mlp.down_proj': 'ffn_down', 'input_layernorm': 'attn_norm', 'post_attention_layernorm': 'ffn_norm'}


def main(trained, base, out, quant_name='Q8_0'):
    quant_type = getattr(Q, quant_name)
    w = {k: v.float() for k, v in load_file(Path(trained) / 'model.safetensors').items()}; r = GGUFReader(base); out = Path(out); out.mkdir(parents=True, exist_ok=True)
    whole = out / 'theo.gguf'; g = GGUFWriter(whole, 'llama')
    heads = int(r.fields['llama.attention.head_count'].contents()); kv = int(r.fields['llama.attention.head_count_kv'].contents())
    for name, f in r.fields.items():
        if name.startswith('GGUF.') or name in ('general.architecture', 'tokenizer.chat_template', 'general.name') or name.startswith('quantize.'):
            continue
        g.add_key_value(name, f.contents(), f.types[0], f.types[-1] if f.types[0] == GGUFValueType.ARRAY else None)
    g.add_name('Theo')

    def turn(x, n):  # the same shuffle llama.cpp's own converter does for its rotary positions
        return x.reshape(n, 2, x.shape[0] // n // 2, *x.shape[1:]).swapaxes(1, 2).reshape(x.shape)
    for t in r.tensors:
        if t.name == 'token_embd.weight': x = w['model.embed_tokens.weight']
        elif t.name == 'output_norm.weight': x = w['model.norm.weight']
        else:
            _, i, short, _ = t.name.split('.'); long = next(k for k, v in NAMES.items() if v == short); x = w[f'model.layers.{i}.{long}.weight']
            if short == 'attn_q': x = turn(x, heads)
            if short == 'attn_k': x = turn(x, kv)
        a = x.numpy().astype(np.float32); assert list(a.shape) == list(reversed([int(d) for d in t.shape])), t.name
        if a.ndim == 1:
            g.add_tensor(t.name, a)
        else:
            q = Q.Q8_0 if t.name == 'token_embd.weight' else quant_type
            g.add_tensor(t.name, quants.quantize(a, q), raw_dtype=q)
    g.write_header_to_file(); g.write_kv_data_to_file(); g.write_tensors_to_file(); g.close()
    all_ = whole.read_bytes(); whole.unlink(); size = 40_000_000; parts = range(0, len(all_), size)
    part_sizes = []
    for i, at in enumerate(parts):
        chunk = all_[at:at + size]
        (out / f'theo.gguf.{i}.bin').write_bytes(chunk)
        part_sizes.append(len(chunk))
    print(len(all_), 'bytes in', len(parts), 'parts', part_sizes, 'sha256:', hashlib.sha256(all_).hexdigest())


if __name__ == '__main__':
    main(*sys.argv[1:5])
