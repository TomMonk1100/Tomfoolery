/**
 * Where his brain is kept: public/theo/brain-3, one 145 MB file cut into four
 * parts GitHub will take. A new brain gets a new folder, so nobody ends up with half
 * of each.
 */
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url';
import compat from '@wllama/wllama-compat/wasm/wllama.wasm?url';

export { Wllama } from '@wllama/wllama';
export const WASM = new URL(wasm, location.href).href, COMPAT = new URL(compat, location.href).href;
export const BRAIN = 'brain-3', SIZE = '145 MB';
const PART_SIZE = 40_000_000, PARTS = [0, 1, 2, 3].map((i) => `/theo/${BRAIN}/theo.gguf.${i}.bin`), BYTES = 144810624;
const CACHE = 'theo-brain-v1', KEY = `/theo/${BRAIN}/theo.gguf.full`;

/** `progress` hears 0 to 1. */
export async function fetchBrain(progress) {
  let cache = null;
  if ('caches' in globalThis) {
    const hit = await Promise.race([
      (async () => {
        cache = await caches.open(CACHE);
        for (const req of await cache.keys()) if (!req.url.includes(`/${BRAIN}/`)) await cache.delete(req);
        const m = await cache.match(KEY);
        if (!m) return null;
        const blob = await m.blob();
        if (blob.size === BYTES) return blob;
        await cache.delete(KEY);
        return null;
      })().catch(() => { cache = null; return null; }),
      new Promise((r) => { setTimeout(r, 1500, null); }),
    ]);
    if (hit) { progress?.(1); return hit; }
  }
  const buf = new Uint8Array(BYTES);
  let got = 0;
  const part = async (url, offset) => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const read = r.body.getReader(); let mine = 0;
    for (;;) {
      const { done, value } = await read.read().catch((e) => { got -= mine; throw e; });
      if (done) return mine;
      if (offset + mine + value.length > BYTES) { got -= mine; throw new Error(`${url}: too many bytes`); }
      buf.set(value, offset + mine);
      mine += value.length;
      got += value.length;
      progress?.(Math.min(1, got / BYTES));
    }
  };
  // One dropped connection should not cost him the other parts.
  const stubborn = async (url, offset) => { for (let go = 0; ; go++) { try { return await part(url, offset); } catch (e) { if (go > 1) throw e; await new Promise((r) => { setTimeout(r, 800); }); } } };
  const sizes = await Promise.all(PARTS.map((url, idx) => stubborn(url, idx * PART_SIZE)));
  const total = sizes.reduce((a, b) => a + b, 0);
  if (total !== BYTES) throw new Error(`his brain came out ${total} bytes`);
  const whole = new Blob([buf]);
  if (cache) {
    try { cache.put(KEY, new Response(whole, { headers: { 'Content-Type': 'application/octet-stream' } })).catch(() => {}); }
    catch { /* private browsing or quota */ }
  }
  return whole;
}
