/** Which experiments this visitor has opened. Kept on their own device only. */
const KEY = 'tomfoolery:lab-lit';

export function readLit(): Set<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string') : []);
  } catch {
    return new Set();
  }
}

export function light(slug: string): void {
  const lit = readLit();
  if (lit.has(slug)) return;
  lit.add(slug);
  try {
    localStorage.setItem(KEY, JSON.stringify([...lit]));
  } catch {
    /* Private browsing: the bulbs just don't stay on. */
  }
}

/** A piece not opened yet; any piece once they all have been. Never `not`. */
export function pickUnlit(slugs: string[], lit: Set<string>, not = '', random = Math.random): string | undefined {
  const fresh = slugs.filter((s) => !lit.has(s));
  const pool = (fresh.length ? fresh : slugs).filter((s) => s !== not);
  return pool[Math.floor(random() * pool.length)] ?? slugs[0];
}
