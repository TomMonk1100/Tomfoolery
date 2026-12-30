/**
 * Tom's Bench. src/data/bench-runs.json holds what each run measured, copied from
 * the bench's own ledger in the order they ran. A new run goes at the end of it.
 * The scores are worked out here, so they can't drift from the measurements.
 *
 * Every setup is named by what it is: model, quantization and engine. Never a codename.
 */
import runs from '../data/bench-runs.json';

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const share = ([passed, total]: readonly number[]) => (passed / total) * 100;

const GATES: Record<string, string> = {
  vram_headroom_ok: 'VRAM',
  swap_ok: 'swap',
  schema_100: 'schema',
  no_truncated_chunks: 'truncation',
  whisper_no_loops: 'Whisper',
};

export const RUNS = runs.map((run, i) => {
  const clerk = mean(run.clerk);
  const tasks = mean([share(run.tasks), share(run.longctx)]);
  const [day, time] = run.at.split('T');
  const [hour, minute] = time.split(':').map(Number);
  return {
    ...run,
    n: i + 1,
    name: `${run.model} · ${run.engine}`,
    baseline: 'baseline' in run,
    clerkScore: clerk,
    taskScore: tasks,
    /** Tom Rating v2 */
    rating: 0.7 * clerk + 0.3 * tasks,
    day: new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    time: `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'a.m.' : 'p.m.'}`,
    gates: run.failed.length ? `Failed: ${run.failed.map((gate) => GATES[gate]).join(', ')}` : 'Passed',
  };
});
export type Run = (typeof RUNS)[number];

export const one = (value: number) => value.toFixed(1);

/** Best first. Runs that round to the same rating share a rank. */
const sorted = [...RUNS].sort((a, b) => Number(one(b.rating)) - Number(one(a.rating)) || a.n - b.n);
export const RANKED = sorted.map((run) => ({ ...run, rank: 1 + sorted.findIndex((other) => one(other.rating) === one(run.rating)) }));

const baseline = RUNS.filter((run) => run.baseline);
const spread = (values: number[]) => [Math.min(...values), Math.max(...values)] as const;
export const BASELINE = spread(baseline.map((run) => run.rating));
export const BASELINE_STORY = spread(baseline.map((run) => run.story));

/** One line for each setup, fastest first. The baseline ran three times, so it gets its middle run. */
const middle = [...baseline].sort((a, b) => a.story - b.story)[Math.floor(baseline.length / 2)];
export const SPEEDS = [middle, ...RUNS.filter((run) => !run.baseline)].sort((a, b) => b.story - a.story);
