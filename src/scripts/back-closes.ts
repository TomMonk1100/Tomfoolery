/**
 * Makes the Back button (and the back swipe) close an open dialog instead of
 * leaving the page. Opening adds a history entry; closing any other way takes
 * it off again.
 *
 * The page router ignores history entries with no state, so while the dialog is
 * open both entries have none, and the router's own state is put back after.
 */
export function backCloses(dialog: HTMLDialogElement, close: () => void, signal: AbortSignal): () => void {
  let ours = false;
  let undoing = false;
  let router: unknown = null;

  const restore = () => history.replaceState(router, '');

  window.addEventListener('popstate', () => {
    if (undoing) {
      undoing = false;
      restore();
    } else if (ours) {
      ours = false;
      restore();
      close();
    }
  }, { signal });

  dialog.addEventListener('close', () => {
    if (!ours) return;
    ours = false;
    undoing = true;
    history.back();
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
