/** Least Privilege: the grant must match the job exactly. Extra permissions fail the review. */

export const ROUND_COUNT = 8;
export const FIRST_POINTS = 120;
export const LATER_POINTS = 70;

export interface Permission {
  id: string;
  label: string;
}

export interface PrivilegeRound {
  id: string;
  job: string;
  permissions: Permission[];
  required: string[];
  lesson: string;
}

const P = (id: string, label: string): Permission => ({ id, label });

export const ROUNDS: PrivilegeRound[] = [
  {
    id: 'read-bucket',
    job: 'A report job reads objects from the reports bucket and writes nothing.',
    permissions: [P('read', 'Read reports bucket'), P('write', 'Write reports bucket'), P('admin', 'Admin on the project'), P('list', 'List all buckets')],
    required: ['read'],
    lesson: 'Reading one bucket does not need write, list-all, or project admin.',
  },
  {
    id: 'write-queue',
    job: 'A worker publishes finished jobs to one queue and does not read other queues.',
    permissions: [P('publish', 'Publish to jobs-done'), P('consume', 'Consume jobs-done'), P('all-queues', 'Publish to every queue'), P('delete', 'Delete the queue')],
    required: ['publish'],
    lesson: 'Publishing to one queue is enough. Consuming, deleting, or a wildcard publish is extra.',
  },
  {
    id: 'rotate-own',
    job: 'A service rotates only its own API key.',
    permissions: [P('rotate-own', 'Rotate own key'), P('rotate-all', 'Rotate every key'), P('read-secrets', 'Read all secrets'), P('create-user', 'Create users')],
    required: ['rotate-own'],
    lesson: 'The service needs to change its own key. Reading every secret is a different power.',
  },
  {
    id: 'deploy-one',
    job: 'CI deploys the web service to staging and must not touch production.',
    permissions: [P('deploy-stg', 'Deploy web to staging'), P('deploy-prod', 'Deploy web to production'), P('deploy-all', 'Deploy every service'), P('ssh', 'SSH to nodes')],
    required: ['deploy-stg'],
    lesson: 'Staging deploy is the job. Production deploy and node SSH are not required to ship staging.',
  },
  {
    id: 'read-write-table',
    job: 'An importer reads the staging table and writes rows back to that same table.',
    permissions: [P('read-stg', 'Read staging table'), P('write-stg', 'Write staging table'), P('write-prod', 'Write production table'), P('drop', 'Drop tables')],
    required: ['read-stg', 'write-stg'],
    lesson: 'This job needs both read and write on staging. Production write and drop are extra.',
  },
  {
    id: 'break-glass',
    job: 'On-call may read production logs during an incident. They must not change config.',
    permissions: [P('read-logs', 'Read production logs'), P('edit-config', 'Edit production config'), P('read-config', 'Read production config'), P('owner', 'Owner of production')],
    required: ['read-logs'],
    lesson: 'Incident read access to logs is not permission to change config or own the project.',
  },
  {
    id: 'shared-sa',
    job: 'A metrics sidecar reads CPU stats from its own node.',
    permissions: [P('read-node', 'Read this node’s metrics'), P('read-all', 'Read every node’s metrics'), P('exec', 'Run commands on the node'), P('token', 'Create cluster tokens')],
    required: ['read-node'],
    lesson: 'A sidecar on one node does not need cluster-wide metrics or command execution.',
  },
  {
    id: 'backup',
    job: 'The nightly backup copies the audit bucket to the archive bucket. It must not delete either bucket.',
    permissions: [P('read-audit', 'Read audit bucket'), P('write-archive', 'Write archive bucket'), P('delete-audit', 'Delete audit objects'), P('delete-archive', 'Delete the archive bucket')],
    required: ['read-audit', 'write-archive'],
    lesson: 'A copy needs read on the source and write on the destination. Delete is not part of a copy.',
  },
];

export type GrantVerdict = 'exact' | 'missing' | 'extra' | 'both';

export function gradeGrant(required: readonly string[], granted: readonly string[]): GrantVerdict {
  const need = new Set(required);
  const got = new Set(granted);
  const missing = required.some((id) => !got.has(id));
  const extra = granted.some((id) => !need.has(id));
  if (!missing && !extra) return 'exact';
  if (missing && extra) return 'both';
  return missing ? 'missing' : 'extra';
}

export interface PrivilegeState {
  index: number;
  score: number;
  submits: number;
  granted: string[];
  revealed: boolean;
  verdict: GrantVerdict | null;
  done: boolean;
}

export function createPrivilege(): PrivilegeState {
  return { index: 0, score: 0, submits: 0, granted: [], revealed: false, verdict: null, done: false };
}

export function currentPrivilege(state: PrivilegeState): PrivilegeRound {
  return ROUNDS[Math.min(state.index, ROUNDS.length - 1)]!;
}

export function togglePermission(state: PrivilegeState, id: string): PrivilegeState {
  if (state.done || state.revealed) return state;
  const round = currentPrivilege(state);
  if (!round.permissions.some((perm) => perm.id === id)) return state;
  const granted = state.granted.includes(id) ? state.granted.filter((item) => item !== id) : [...state.granted, id];
  return { ...state, granted, verdict: null };
}

export function submitGrant(state: PrivilegeState): PrivilegeState {
  if (state.done || state.revealed) return state;
  const round = currentPrivilege(state);
  const submits = state.submits + 1;
  const verdict = gradeGrant(round.required, state.granted);
  if (verdict !== 'exact') return { ...state, submits, verdict };
  const points = submits === 1 ? FIRST_POINTS : LATER_POINTS;
  return { ...state, submits, verdict, revealed: true, score: state.score + points };
}

export function nextPrivilege(state: PrivilegeState): PrivilegeState {
  if (!state.revealed || state.done) return state;
  if (state.index + 1 >= ROUNDS.length) return { ...state, done: true };
  return { index: state.index + 1, score: state.score, submits: 0, granted: [], revealed: false, verdict: null, done: false };
}

export const DEMO_STEP_MS = 900;
export const DEMO_RETHINK_MS = 1400;
export const DEMO_READ_MS = 1500;

export type PrivilegeDemoMove =
  | { kind: 'toggle'; id: string; delay: number }
  | { kind: 'submit'; delay: number }
  | { kind: 'next'; delay: number };

/** The grant the autopilot aims for: exact, except a first-try slip on some rounds (varied by `run`). */
export function demoGrant(round: PrivilegeRound, index: number, run: number, submits: number): string[] {
  if (submits > 0 || (index + run) % 3 !== 1) return round.required;
  if (round.required.length > 1) return round.required.slice(0, -1);
  const decoys = round.permissions.filter((perm) => !round.required.includes(perm.id));
  return [...round.required, decoys[run % decoys.length]!.id];
}

/** Attract-mode autopilot: one visible decision per call, ticking permissions top to bottom. */
export function demoPrivilegeMove(state: PrivilegeState, run: number): PrivilegeDemoMove | null {
  if (state.done) return null;
  if (state.revealed) return { kind: 'next', delay: DEMO_READ_MS };
  const round = currentPrivilege(state);
  const want = demoGrant(round, state.index, run, state.submits);
  const flip = round.permissions.find((perm) => want.includes(perm.id) !== state.granted.includes(perm.id));
  if (flip) return { kind: 'toggle', id: flip.id, delay: state.verdict ? DEMO_RETHINK_MS : DEMO_STEP_MS };
  return { kind: 'submit', delay: DEMO_STEP_MS };
}

export function applyPrivilegeDemoMove(state: PrivilegeState, move: PrivilegeDemoMove): PrivilegeState {
  if (move.kind === 'toggle') return togglePermission(state, move.id);
  if (move.kind === 'submit') return submitGrant(state);
  return nextPrivilege(state);
}
