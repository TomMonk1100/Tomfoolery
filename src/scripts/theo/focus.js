/**
 * Quiet Company focus timer state machine (wall-clock anchored, pure ES module).
 */

export const FOCUS_MODES = ['25', '45', '60', 'untimed'];

/** Format a focus snapshot for display. */
export function formatFocus(snap) {
  if (!snap?.active) return '25:00';
  if (snap.mode === 'untimed') return 'Quiet';
  const sec = Math.ceil(Math.max(0, snap.remainingMs) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Create a wall-clock anchored focus session controller. */
export function makeFocus({ now = () => Date.now() } = {}) {
  let active = false;
  let paused = false;
  let mode = '25';
  let startedAt = 0;
  let deadlineMs = 0;
  let remainingMs = 0;
  let completed = false;

  function snapshot(nowMs = now()) {
    const rem = !active || mode === 'untimed' ? 0 : paused ? remainingMs : Math.max(0, deadlineMs - nowMs);
    const elapsed = active ? Math.max(0, nowMs - startedAt) : 0;
    return { active, paused, mode, deadlineMs, remainingMs: rem, elapsedMs: elapsed, completed };
  }

  function start(modeIn = '25', nowMs = now()) {
    const s = String(modeIn);
    const norm = s === 'untimed' ? 'untimed' : ['25', '45', '60'].includes(s) ? s : '25';
    active = true;
    paused = false;
    completed = false;
    mode = norm;
    startedAt = nowMs;
    if (norm === 'untimed') {
      deadlineMs = 0;
      remainingMs = 0;
    } else {
      const durMs = Number(norm) * 60_000;
      deadlineMs = nowMs + durMs;
      remainingMs = durMs;
    }
    return snapshot(nowMs);
  }

  function stop() {
    active = false;
    paused = false;
    deadlineMs = 0;
    remainingMs = 0;
    completed = false;
    return snapshot();
  }

  function pause(nowMs = now()) {
    if (!active || paused || mode === 'untimed') return false;
    remainingMs = Math.max(0, deadlineMs - nowMs);
    deadlineMs = 0;
    paused = true;
    return true;
  }

  function resume(nowMs = now()) {
    if (!active || !paused || mode === 'untimed') return false;
    deadlineMs = nowMs + remainingMs;
    paused = false;
    return true;
  }

  function reconcile(nowMs = now()) {
    if (!active || paused || completed || mode === 'untimed') {
      return { event: 'none', ...snapshot(nowMs) };
    }
    if (nowMs >= deadlineMs) {
      active = false;
      completed = true;
      deadlineMs = 0;
      remainingMs = 0;
      return { event: 'complete', durationMin: Number(mode), ...snapshot(nowMs) };
    }
    return { event: 'none', ...snapshot(nowMs) };
  }

  return { start, stop, pause, resume, reconcile, snapshot };
}
