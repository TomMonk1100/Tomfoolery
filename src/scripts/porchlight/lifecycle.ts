type SceneModule = {
  mount(root: HTMLElement, signal: AbortSignal): Promise<() => void>;
};

/** Astro swaps and browser history can both report the same visit. */
export function createLifecycle(load: () => Promise<SceneModule>) {
  let active: { root: HTMLElement; controller: AbortController; dispose?: () => void } | undefined;

  function leave() {
    const visit = active;
    active = undefined;
    visit?.controller.abort();
    visit?.dispose?.();
  }

  async function enter(root: HTMLElement | null) {
    if (active?.root === root) return;
    leave();
    if (!root?.isConnected) return;

    const visit = active = { root, controller: new AbortController() };
    const { signal } = visit.controller;
    try {
      const scene = await load();
      if (signal.aborted || !root.isConnected) return;
      const dispose = await scene.mount(root, signal);
      if (signal.aborted || !root.isConnected) dispose();
      else active.dispose = dispose;
    } catch (error) {
      if (signal.aborted) return;
      leave();
      throw error;
    }
  }

  return { enter, leave };
}
