/**
 * Makes the Back button (and the back swipe) close an open dialog instead of
 * leaving the page. Opening adds a history entry; closing any other way takes
 * it off again.
 *
 * The page router ignores history entries with no state, so while the dialog is
 * open both entries have none, and the router's own state is put back after.
 * A link followed while it is open (from search, say) takes the entry off
 * first, or Back would land on an address the router no longer knows.
 */
export function backCloses(dialog: HTMLDialogElement, close: () => void, signal: AbortSignal): () => void {
  let ours = false;
  let undoing = false;
  let router: unknown = null;
  let undone: (() => void) | null = null;
  /** The address of the entry left ahead of us once the dialog has closed. */
  let spent = '';

  const restore = () => history.replaceState(router, '');

  const undo = () => new Promise<void>((done) => {
    ours = false;
    spent = location.href;
    undoing = true;
    undone = done;
    history.back();
  });

  window.addEventListener('popstate', () => {
    if (undoing) {
      undoing = false;
      restore();
      undone?.();
    } else if (ours) {
      ours = false;
      // An entry with a state of its own is another page: leave it alone.
      if (history.state === null) restore();
      spent = location.href;
      close();
    } else if (history.state === null && location.href === spent) {
      // Forward, onto the entry the dialog left behind: step straight off it.
      undoing = true;
      history.back();
    }
  }, { signal });

  document.addEventListener('astro:before-preparation', (event) => {
    if (!ours || event.navigationType === 'traverse') return;
    const load = event.loader;
    event.loader = async () => {
      await undo();
      spent = '';
      await load();
    };
  }, { signal });

  dialog.addEventListener('close', () => {
    if (ours) void undo();
  }, { signal });

  /** Call once the dialog is open. */
  return () => {
    if (ours) return;
    ours = true;
    router = history.state;
    history.replaceState(null, '');
    history.pushState(null, '');
  };
}
