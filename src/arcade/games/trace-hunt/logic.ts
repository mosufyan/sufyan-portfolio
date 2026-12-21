/** Trace Hunt rules. Pure data and scoring; the component only draws and handles input. */

import { createRng } from '../../engine/input';

export const ROUND_COUNT = 8;
export const FIRST_TRY_POINTS = 140;
export const LATER_POINTS = 100;

export type SpanStatus = 'ok' | 'slow' | 'error';

export interface TraceSpan {
  id: string;
  service: string;
  name: string;
  ms: number;
  status: SpanStatus;
}

export interface TraceRound {
  id: string;
  title: string;
  spans: TraceSpan[];
  causeId: string;
  lesson: string;
}

export const ROUNDS: TraceRound[] = [
  {
    id: 'cache-miss',
    title: 'Checkout got slow after a deploy.',
    causeId: 'redis',
    lesson: 'The API span is slow because it waited on Redis. The cache miss is the cause; the API time is the symptom.',
    spans: [
      { id: 'edge', service: 'edge', name: 'GET /checkout', ms: 420, status: 'slow' },
      { id: 'api', service: 'checkout-api', name: 'load cart', ms: 390, status: 'slow' },
      { id: 'redis', service: 'redis', name: 'GET cart:1842', ms: 360, status: 'slow' },
      { id: 'db', service: 'postgres', name: 'SELECT cart', ms: 18, status: 'ok' },
    ],
  },
  {
    id: 'db-timeout',
    title: 'Search returned an error.',
    causeId: 'query',
    lesson: 'The search service failed because the database query timed out. Retrying the API would not fix the query.',
    spans: [
      { id: 'edge', service: 'edge', name: 'GET /search', ms: 2100, status: 'error' },
      { id: 'search', service: 'search-api', name: 'query', ms: 2080, status: 'error' },
      { id: 'query', service: 'postgres', name: 'SELECT products', ms: 2000, status: 'error' },
      { id: 'cache', service: 'redis', name: 'GET suggest', ms: 4, status: 'ok' },
    ],
  },
  {
    id: 'retry-storm',
    title: 'Payments latency jumped, then recovered.',
    causeId: 'retry',
    lesson: 'Three quick retries piled onto a slow dependency. The first call was slow; the retries made the trace longer.',
    spans: [
      { id: 'pay', service: 'payments', name: 'charge', ms: 900, status: 'slow' },
      { id: 'bank', service: 'bank-api', name: 'authorize', ms: 280, status: 'slow' },
      { id: 'retry', service: 'payments', name: 'retry ×3', ms: 600, status: 'slow' },
      { id: 'ledger', service: 'ledger', name: 'write', ms: 12, status: 'ok' },
    ],
  },
  {
    id: 'auth-deny',
    title: 'A partner call failed immediately.',
    causeId: 'auth',
    lesson: 'The request never reached the database. The identity check denied it, so later spans never ran.',
    spans: [
      { id: 'edge', service: 'edge', name: 'POST /export', ms: 22, status: 'error' },
      { id: 'auth', service: 'identity', name: 'check token', ms: 18, status: 'error' },
      { id: 'api', service: 'export-api', name: 'build file', ms: 0, status: 'ok' },
    ],
  },
  {
    id: 'cold-start',
    title: 'The first request after idle was slow.',
    causeId: 'boot',
    lesson: 'The worker spent the time starting up. Downstream calls after boot were fast.',
    spans: [
      { id: 'edge', service: 'edge', name: 'GET /report', ms: 1500, status: 'slow' },
      { id: 'boot', service: 'report-worker', name: 'cold start', ms: 1400, status: 'slow' },
      { id: 'render', service: 'report-worker', name: 'render', ms: 70, status: 'ok' },
      { id: 'store', service: 'object-store', name: 'PUT report', ms: 20, status: 'ok' },
    ],
  },
  {
    id: 'queue-lag',
    title: 'Email receipts arrived minutes late.',
    causeId: 'queue',
    lesson: 'The send itself was fast. The message sat in the queue, which is why the receipt lagged.',
    spans: [
      { id: 'api', service: 'orders', name: 'place order', ms: 40, status: 'ok' },
      { id: 'queue', service: 'mail-queue', name: 'wait', ms: 180000, status: 'slow' },
      { id: 'mail', service: 'mailer', name: 'send receipt', ms: 90, status: 'ok' },
    ],
  },
  {
    id: 'n-plus-one',
    title: 'The profile page made dozens of queries.',
    causeId: 'loop',
    lesson: 'Each profile field triggered its own query. The database was healthy; the loop was the cause.',
    spans: [
      { id: 'page', service: 'web', name: 'GET /profile', ms: 860, status: 'slow' },
      { id: 'loop', service: 'profile-api', name: 'load fields ×40', ms: 820, status: 'slow' },
      { id: 'one', service: 'postgres', name: 'SELECT field', ms: 16, status: 'ok' },
    ],
  },
  {
    id: 'dns',
    title: 'A new region could not reach the API.',
    causeId: 'dns',
    lesson: 'The connection never started. Name lookup failed, so the API span shows no work.',
    spans: [
      { id: 'client', service: 'client', name: 'POST /events', ms: 5000, status: 'error' },
      { id: 'dns', service: 'resolver', name: 'lookup api.example', ms: 5000, status: 'error' },
      { id: 'api', service: 'events-api', name: 'accept', ms: 0, status: 'ok' },
    ],
  },
];

export interface HuntState {
  index: number;
  score: number;
  tries: number;
  picked: string | null;
  revealed: boolean;
  done: boolean;
}

export function createHunt(): HuntState {
  return { index: 0, score: 0, tries: 0, picked: null, revealed: false, done: false };
}

export function currentRound(state: HuntState): TraceRound {
  return ROUNDS[Math.min(state.index, ROUNDS.length - 1)]!;
}

export function pickSpan(state: HuntState, spanId: string): HuntState {
  if (state.done || state.revealed) return state;
  const round = currentRound(state);
  if (!round.spans.some((span) => span.id === spanId)) return state;
  const tries = state.tries + 1;
  const correct = spanId === round.causeId;
  if (!correct) return { ...state, tries, picked: spanId };
  const points = tries === 1 ? FIRST_TRY_POINTS : LATER_POINTS;
  return { ...state, tries, picked: spanId, revealed: true, score: state.score + points };
}

export function nextTrace(state: HuntState): HuntState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= ROUNDS.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, tries: 0, picked: null, revealed: false, done: false };
}

/** Share of demo rounds where the autopilot first falls for a symptom span. */
export const DEMO_MISS_RATE = 0.3;

/** A loud symptom that is not the cause: the span a hurried responder would blame first. */
export function decoySpan(round: TraceRound): TraceSpan | undefined {
  return round.spans.find((span) => span.id !== round.causeId && span.status !== 'ok');
}

/** Span ids the demo autopilot picks per round, in order; each list ends with the cause. */
export function demoScript(seed: number): string[][] {
  const rng = createRng(seed);
  return ROUNDS.map((round) => {
    const decoy = decoySpan(round);
    return decoy && rng() < DEMO_MISS_RATE ? [decoy.id, round.causeId] : [round.causeId];
  });
}

export type DemoAction = { type: 'move'; cursor: number } | { type: 'pick'; spanId: string } | { type: 'next' };

/** Next autopilot move: walk the cursor one span at a time to the planned pick, pick it, then go on. */
export function demoAction(state: HuntState, cursor: number, script: readonly string[][]): DemoAction {
  if (state.revealed) return { type: 'next' };
  const round = currentRound(state);
  const plan = script[state.index] ?? [round.causeId];
  const spanId = plan[Math.min(state.tries, plan.length - 1)] ?? round.causeId;
  const target = Math.max(0, round.spans.findIndex((span) => span.id === spanId));
  if (cursor < target) return { type: 'move', cursor: cursor + 1 };
  if (cursor > target) return { type: 'move', cursor: cursor - 1 };
  return { type: 'pick', spanId };
}
