/** Every run on Tom's Bench as a spreadsheet, for anyone who wants the numbers. */
import type { APIRoute } from 'astro';
import { RUNS } from '../lib/bench';

const COLUMNS: [string, (run: (typeof RUNS)[number]) => string | number][] = [
  ['run', (run) => run.n],
  ['started_central', (run) => run.at],
  ['model', (run) => run.model],
  ['engine', (run) => run.engine],
  ['tom_rating', (run) => run.rating.toFixed(1)],
  ['clerk_score', (run) => run.clerkScore.toFixed(1)],
  ['capability_score', (run) => run.taskScore.toFixed(1)],
  ['story_tokens_per_second', (run) => run.story],
  ['list_tokens_per_second', (run) => run.list],
  ['time_to_first_token_seconds', (run) => run.firstToken],
  ['clerk_minutes', (run) => run.minutes],
  ['clerk_output_tokens', (run) => run.tokens],
  ['peak_vram_mib', (run) => run.vram],
  ['swap_growth_gib', (run) => run.swap],
  ['gates', (run) => run.gates],
];
const cell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));

export const GET: APIRoute = () =>
  new Response(`${[COLUMNS.map(([name]) => name), ...RUNS.map((run) => COLUMNS.map(([, value]) => cell(value(run))))].map((row) => row.join(',')).join('\n')}\n`, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
