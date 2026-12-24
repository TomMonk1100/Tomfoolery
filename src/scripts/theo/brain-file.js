/**
 * Where his brain is kept: public/theo/brain-2, one 145 MB file cut into parts
 * GitHub will take. A new brain gets a new folder, so nobody ends up with half
 * of each.
 */
import wasm from '@wllama/wllama/esm/wasm/wllama.wasm?url';
import compat from '@wllama/wllama-compat/wasm/wllama.wasm?url';

export { Wllama } from '@wllama/wllama';
export const WASM = new URL(wasm, location.href).href, COMPAT = new URL(compat, location.href).href;
export const BRAIN = 'brain-2', SIZE = '145 MB';
const PARTS = [0, 1, 2, 3].map((i) => `/theo/${BRAIN}/theo.gguf.${i}.bin`), BYTES = 144810624;

/** `progress` hears 0 to 1. */
export async function fetchBrain(progress) {
  let got = 0;
  const part = async (url) => {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const bits = [], read = r.body.getReader(); let mine = 0;
    for (;;) { const { done, value } = await read.read().catch((e) => { got -= mine; throw e; }); if (done) return new Blob(bits); bits.push(value); got += value.length; mine += value.length; progress?.(Math.min(1, got / BYTES)); }
  };
  // One dropped connection should not cost him the other parts.
  const stubborn = async (url) => { for (let go = 0; ; go++) { try { return await part(url); } catch (e) { if (go > 1) throw e; await new Promise((r) => { setTimeout(r, 800); }); } } };
  const parts = await Promise.all(PARTS.map(stubborn)), whole = new Blob(parts);
  if (whole.size !== BYTES) throw new Error(`his brain came out ${whole.size} bytes`);
  return whole;
}
