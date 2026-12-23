import type { PorchlightState } from '../sim/types';

export type TabMessage =
  | { type: 'committed'; senderId: string; revision: number; state: PorchlightState }
  | { type: 'request_control'; senderId: string }
  | { type: 'owner_released'; senderId: string }
  | { type: 'blob_deleted'; senderId: string; sourceId: string };

export interface ChannelAdapter {
  postMessage(msg: TabMessage): void;
  subscribe(listener: (msg: TabMessage) => void): () => void;
  close(): void;
}

export interface LockHandle {
  release(): void;
}

export interface LocksAdapter {
  tryAcquire(name: string): Promise<LockHandle | null>;
}

export function createBrowserChannel(name: string): ChannelAdapter | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  const channel = new BroadcastChannel(name);
  return {
    postMessage(msg: TabMessage) {
      channel.postMessage(msg);
    },
    subscribe(listener: (msg: TabMessage) => void) {
      const handler = (event: MessageEvent) => {
        listener(event.data);
      };
      channel.addEventListener('message', handler);
      return () => {
        channel.removeEventListener('message', handler);
      };
    },
    close() {
      channel.close();
    },
  };
}

export function createBrowserLocks(): LocksAdapter | null {
  if (typeof navigator === 'undefined' || !navigator.locks?.request) {
    return null;
  }
  return {
    tryAcquire(name: string): Promise<LockHandle | null> {
      return new Promise<LockHandle | null>((resolveAcquire) => {
        let settled = false;
        let released = false;
        let resolveRelease: (() => void) | null = null;
        const releasePromise = new Promise<void>((resolve) => {
          resolveRelease = resolve;
        });

        const handle: LockHandle = {
          release() {
            if (released) return;
            released = true;
            if (resolveRelease) {
              resolveRelease();
            }
          },
        };

        navigator.locks
          .request(name, { ifAvailable: true }, async (lock) => {
            if (!lock) {
              if (!settled) {
                settled = true;
                resolveAcquire(null);
              }
              return;
            }
            if (!settled) {
              settled = true;
              resolveAcquire(handle);
            }
            await releasePromise;
          })
          .catch(() => {
            if (!settled) {
              settled = true;
              resolveAcquire(null);
            }
          });
      });
    },
  };
}

export function createMemoryBus() {
  const adapters = new Set<{
    viewId?: string;
    listener(msg: TabMessage): void;
    closed: boolean;
  }>();

  return {
    connect(viewId?: string): ChannelAdapter {
      const adapterInfo = {
        viewId,
        listener: (_msg: TabMessage) => {},
        closed: false,
      };
      adapters.add(adapterInfo);

      return {
        postMessage(msg: TabMessage) {
          if (adapterInfo.closed) return;
          for (const other of adapters) {
            if (other !== adapterInfo && !other.closed) {
              other.listener(msg);
            }
          }
        },
        subscribe(listener: (msg: TabMessage) => void) {
          adapterInfo.listener = listener;
          return () => {
            adapterInfo.listener = () => {};
          };
        },
        close() {
          adapterInfo.closed = true;
          adapters.delete(adapterInfo);
        },
      };
    },
  };
}

export function createMemoryLocks(): LocksAdapter {
  const holders = new Map<string, symbol>();

  return {
    async tryAcquire(name: string): Promise<LockHandle | null> {
      if (holders.has(name)) {
        return null;
      }
      const token = Symbol();
      holders.set(name, token);

      let released = false;
      return {
        release() {
          if (released) return;
          released = true;
          if (holders.get(name) === token) {
            holders.delete(name);
          }
        },
      };
    },
  };
}
