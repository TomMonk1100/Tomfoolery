/**
 * Makes the Back button (and the back swipe) close an open dialog instead of
 * leaving the page. Opening adds a history entry; closing any other way takes
 * it off again.
 *
 * A single LIFO stack coordinates nested dialogs so the router's original
 * history state is preserved until the last open dialog closes, popstate only
 * closes the topmost dialog, and close-then-reopen while an undo traversal is
 * in flight is queued instead of corrupting the history stack.
 */
interface Entry {
  readonly dialog: HTMLDialogElement;
  readonly close: () => void;
}

const stack: Entry[] = [];
let savedState: unknown = null;
let hasSavedState = false;
let pendingUndos = 0;
let undoWaiters: Array<() => void> = [];
const pendingPushes: Entry[] = [];
/** The address left ahead of us after the stack emptied (for Forward bounce). */
let spentHref = '';
let spentGen = 0;
let canBounce = false;
let gen = 0;
let bound = false;

function restore(): void {
  if (!hasSavedState) return;
  const state = savedState;
  hasSavedState = false;
  savedState = null;
  canBounce = state !== null;
  if (history.state === null) history.replaceState(state, '');
}

function flushUndoWaiters(): void {
  const waiters = undoWaiters.splice(0);
  waiters.forEach((fn) => fn());
}

function ensureBound(): void {
  if (bound) return;
  bound = true;

  window.addEventListener('popstate', () => {
    if (pendingUndos > 0) {
      pendingUndos -= 1;
      if (pendingUndos === 0) {
        if (pendingPushes.length > 0) {
          const queued = pendingPushes.splice(0);
          for (const item of queued) {
            history.pushState(null, '');
            stack.push(item);
            gen += 1;
          }
        } else if (stack.length === 0) {
          restore();
        }
        flushUndoWaiters();
      }
      return;
    }

    if (stack.length > 0) {
      const top = stack.pop()!;
      if (stack.length === 0) {
        restore();
        spentHref = location.href;
        spentGen = gen;
      }
      top.close();
      return;
    }

    if (canBounce && history.state === null && location.href === spentHref && spentGen === gen) {
      // Forward onto the entry a closed dialog left behind: step straight off it.
      spentHref = '';
      pendingUndos += 1;
      history.back();
    }
  });

  document.addEventListener('astro:before-preparation', (event) => {
    if (stack.length === 0 && pendingUndos === 0 && pendingPushes.length === 0) return;
    if (event.navigationType === 'traverse') {
      stack.length = 0;
      pendingPushes.length = 0;
      hasSavedState = false;
      savedState = null;
      spentHref = '';
      canBounce = false;
      return;
    }
    const load = event.loader;
    event.loader = async () => {
      pendingPushes.length = 0;
      const toUndo = stack.length;
      stack.length = 0;
      if (toUndo > 0) {
        await new Promise<void>((resolve) => {
          undoWaiters.push(resolve);
          pendingUndos += 1;
          history.go(-toUndo);
        });
      } else if (pendingUndos > 0) {
        await new Promise<void>((resolve) => {
          undoWaiters.push(resolve);
        });
      }
      spentHref = '';
      await load();
    };
  });
}

export function backCloses(dialog: HTMLDialogElement, close: () => void, signal: AbortSignal): () => void {
  ensureBound();
  const entry: Entry = { dialog, close };

  dialog.addEventListener('close', () => {
    const queuedIdx = pendingPushes.indexOf(entry);
    if (queuedIdx !== -1) {
      pendingPushes.splice(queuedIdx, 1);
      return;
    }
    const idx = stack.indexOf(entry);
    if (idx === -1) return;
    stack.splice(idx, 1);
    if (stack.length === 0) {
      spentHref = location.href;
      spentGen = gen;
    }
    pendingUndos += 1;
    history.back();
  }, { signal });

  signal.addEventListener('abort', () => {
    const queuedIdx = pendingPushes.indexOf(entry);
    if (queuedIdx !== -1) pendingPushes.splice(queuedIdx, 1);
    const idx = stack.indexOf(entry);
    if (idx !== -1) stack.splice(idx, 1);
  }, { once: true });

  /** Call once the dialog is open. */
  return () => {
    if (stack.includes(entry) || pendingPushes.includes(entry)) return;
    if (pendingUndos > 0) {
      pendingPushes.push(entry);
      return;
    }
    if (!hasSavedState) {
      savedState = history.state;
      hasSavedState = true;
      canBounce = false;
      history.replaceState(null, '');
    }
    history.pushState(null, '');
    stack.push(entry);
    gen += 1;
  };
}
