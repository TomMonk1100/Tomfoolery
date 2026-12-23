import { describe, expect, it, vi } from 'vitest';
import { createLifecycle } from '../lifecycle';

const root = () => ({ isConnected: true }) as HTMLElement;

describe('Porchlight page lifecycle', () => {
  it('skips other pages and mounts and disposes just once per visit', async () => {
    const dispose = vi.fn();
    const mount = vi.fn(async () => dispose);
    const load = vi.fn(async () => ({ mount }));
    const page = createLifecycle(load);
    await page.enter(null);
    expect(load).not.toHaveBeenCalled();

    for (let visit = 1; visit <= 3; visit++) {
      const element = root();
      await Promise.all([page.enter(element), page.enter(element)]);
      await page.enter(element);
      expect(mount).toHaveBeenCalledTimes(visit);
      expect(dispose).toHaveBeenCalledTimes(visit - 1);
      page.leave();
      page.leave();
      expect(dispose).toHaveBeenCalledTimes(visit);
    }
  });

  it('ignores an import that resolves after leaving the page', async () => {
    const mount = vi.fn(async () => vi.fn());
    const loaded = Promise.withResolvers<{ mount: typeof mount }>();
    const page = createLifecycle(() => loaded.promise);
    const visit = page.enter(root());
    page.leave();
    loaded.resolve({ mount });
    await visit;
    expect(mount).not.toHaveBeenCalled();
  });

  it('disposes a late renderer without disturbing a restored visit on the same root', async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const pending = Promise.withResolvers<() => void>();
    const stale = vi.fn();
    const current = vi.fn();
    const mount = vi.fn(async (_root: HTMLElement, _signal: AbortSignal): Promise<() => void> => current)
      .mockImplementationOnce((_root, signal) => {
        started.resolve(signal);
        return pending.promise;
      });
    const page = createLifecycle(async () => ({ mount }));
    const element = root();
    const first = page.enter(element);
    const signal = await started.promise;
    page.leave();
    expect(signal.aborted).toBe(true);
    await page.enter(element);
    pending.resolve(stale);
    await first;
    expect(stale).toHaveBeenCalledOnce();
    expect(current).not.toHaveBeenCalled();
    page.leave();
    expect(current).toHaveBeenCalledOnce();
  });
});
