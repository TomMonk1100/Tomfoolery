import { describe, expect, it } from 'vitest';
import { FOCUS_MODES, formatFocus, makeFocus } from './focus.js';

describe('focus timer', () => {
  it('exports FOCUS_MODES and defaults unknown modes to 25', () => {
    expect(FOCUS_MODES).toEqual(['25', '45', '60', 'untimed']);

    const timer = makeFocus();
    const fromUnknown = timer.start('99' as unknown as (typeof FOCUS_MODES)[number], 1000);
    expect(fromUnknown.mode).toBe('25');
    expect(fromUnknown.deadlineMs).toBe(1000 + 25 * 60_000);

    const fromEmpty = timer.start(undefined as unknown as (typeof FOCUS_MODES)[number], 2000);
    expect(fromEmpty.mode).toBe('25');
    expect(fromEmpty.deadlineMs).toBe(2000 + 25 * 60_000);
  });

  it('stores single deadlineMs = startedAt + minutes * 60_000 for timed modes and formats mm:ss', () => {
    const timer = makeFocus();
    const t0 = 10_000;

    for (const minutes of [25, 45, 60] as const) {
      const mode = String(minutes) as '25' | '45' | '60';
      const snap = timer.start(mode, t0);
      expect(snap.active).toBe(true);
      expect(snap.mode).toBe(mode);
      expect(snap.deadlineMs).toBe(t0 + minutes * 60_000);
      expect(formatFocus(snap)).toBe(`${minutes}:00`);
    }

    timer.start('25', t0);
    const mid = timer.reconcile(t0 + 90_000);
    expect(mid).toMatchObject({ event: 'none', active: true });
    expect(formatFocus(mid)).toBe('23:30');

    const lastFive = timer.reconcile(t0 + 25 * 60_000 - 5_000);
    expect(lastFive).toMatchObject({ event: 'none', active: true });
    expect(formatFocus(lastFive)).toBe('0:05');
  });

  it('reconciles tab suspension once without duplicate endings', () => {
    const timer = makeFocus();
    const startedAt = 1000;
    timer.start('25', startedAt);

    const jumpedAt = startedAt + 30 * 60_000;
    const first = timer.reconcile(jumpedAt);
    expect(first).toMatchObject({ event: 'complete', durationMin: 25 });

    const second = timer.reconcile(jumpedAt + 1000);
    expect(second).toMatchObject({ event: 'none' });
    expect(timer.snapshot(jumpedAt + 1000).active).toBe(false);
  });

  it('pauses and resumes cleanly, shifting deadlineMs by the paused duration and completing once', () => {
    const timer = makeFocus();
    const startedAt = 1000;
    const startSnap = timer.start('25', startedAt);

    const pauseAt = startedAt + 15 * 60_000;
    expect(timer.pause(pauseAt)).toBe(true);

    const resumeAt = pauseAt + 5 * 60_000;
    const whilePaused = timer.reconcile(resumeAt);
    expect(whilePaused).toMatchObject({ event: 'none', active: true });
    expect(formatFocus(whilePaused)).toBe('10:00');

    expect(timer.resume(resumeAt)).toBe(true);
    const resumedSnap = timer.snapshot(resumeAt);
    expect(resumedSnap.deadlineMs).toBe(startSnap.deadlineMs + 5 * 60_000);

    expect(timer.reconcile(startSnap.deadlineMs)).toMatchObject({
      event: 'none',
      active: true,
    });

    const atNewDeadline = timer.reconcile(startSnap.deadlineMs + 5 * 60_000);
    expect(atNewDeadline).toMatchObject({ event: 'complete', durationMin: 25 });

    expect(timer.reconcile(startSnap.deadlineMs + 6 * 60_000)).toMatchObject({
      event: 'none',
    });
  });

  it('cancels cleanly via stop() and returns none past the original deadline', () => {
    const timer = makeFocus();
    const startedAt = 5000;
    const snap = timer.start('25', startedAt);

    timer.stop();
    expect(timer.snapshot(startedAt + 1000).active).toBe(false);
    expect(timer.reconcile(snap.deadlineMs + 60_000)).toMatchObject({
      event: 'none',
      active: false,
    });
  });

  it('overwrites cleanly on repeated start() calls without stale or duplicate endings', () => {
    const timer = makeFocus();
    const t0 = 1000;
    const first = timer.start('25', t0);

    const t1 = t0 + 10 * 60_000;
    const second = timer.start('45', t1);
    expect(second.mode).toBe('45');
    expect(second.deadlineMs).toBe(t1 + 45 * 60_000);

    // Past the overwritten 25-min deadline -> still active in 45-min mode, no stale complete.
    expect(timer.reconcile(first.deadlineMs + 1000)).toMatchObject({
      event: 'none',
      active: true,
      mode: '45',
    });

    expect(timer.reconcile(second.deadlineMs)).toMatchObject({
      event: 'complete',
      durationMin: 45,
    });
    expect(timer.reconcile(second.deadlineMs + 5000)).toMatchObject({
      event: 'none',
      active: false,
    });
  });

  it('handles untimed mode as Quiet with no pause/resume and no completion after 24 hours', () => {
    const timer = makeFocus();
    const t0 = 1000;
    const snap = timer.start('untimed', t0);

    expect(snap.mode).toBe('untimed');
    expect(snap.active).toBe(true);
    expect(formatFocus(snap)).toBe('Quiet');

    expect(timer.pause(t0 + 1000)).toBe(false);
    expect(timer.resume(t0 + 2000)).toBe(false);

    const later = timer.reconcile(t0 + 24 * 60 * 60_000);
    expect(later).toMatchObject({
      event: 'none',
      active: true,
      mode: 'untimed',
    });
    expect(formatFocus(later)).toBe('Quiet');
  });
});
