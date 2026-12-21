import { createRng } from '../../engine/input';

/**
 * Terminal CTF: a fully simulated shell over an in-memory filesystem. Nothing here touches a real
 * machine; every "flag" and "token" is obviously fake game text.
 */

export const USER = 'guest';
export const HOST = 'sufyan-portfolio';
export const HOME = '/home/guest';
/** The UI keeps at most this many output lines. */
export const MAX_LINES = 400;

export const BASE_POINTS = 1000;
export const HINT_COST = 150;
export const MIN_BASE_POINTS = 300;
export const MAX_TIME_BONUS = 200;
export const WRONG_FLAG_PENALTY = 25;
/** Solved within FAST seconds: full time bonus, fading to zero at SLOW seconds. */
const FAST_SECONDS = 45;
const SLOW_SECONDS = 300;
const MAX_GREP_LINES = 200;

export type Tone = 'out' | 'muted' | 'dir' | 'user' | 'cmd' | 'err' | 'good' | 'warn' | 'title';

export interface Segment {
  text: string;
  tone: Tone;
}

/** One output line made of coloured segments; the UI renders them as plain text. */
export type TermLine = Segment[];

export interface FileNode {
  kind: 'file';
  content: string;
  mode: string;
  owner: string;
}

export interface DirNode {
  kind: 'dir';
  children: Map<string, FsNode>;
  mode: string;
  owner: string;
}

export type FsNode = FileNode | DirNode;

type Entry = FsNode | string;

interface NodeOptions {
  mode?: string;
  owner?: string;
}

function file(content: string, opts: NodeOptions = {}): FileNode {
  return { kind: 'file', content, mode: opts.mode ?? '-rw-r--r--', owner: opts.owner ?? USER };
}

function dir(entries: Record<string, Entry>, opts: NodeOptions = {}): DirNode {
  const children = new Map<string, FsNode>();
  for (const [name, entry] of Object.entries(entries)) {
    children.set(name, typeof entry === 'string' ? file(entry) : entry);
  }
  return { kind: 'dir', children, mode: opts.mode ?? 'drwxr-xr-x', owner: opts.owner ?? USER };
}

const ROOT: NodeOptions = { owner: 'root' };

/** The skeleton every mission shares; `extra` top-level entries override the defaults (e.g. /tmp). */
function world(home: Record<string, Entry>, extra: Record<string, Entry> = {}): DirNode {
  return dir(
    {
      etc: dir(
        {
          hostname: file(HOST, ROOT),
          motd: file('Welcome to the training box. Everything here is simulated.', ROOT),
          passwd: file('root:x:0:0:root:/root:/bin/sh\nguest:x:1000:1000::/home/guest:/bin/sh', ROOT),
        },
        ROOT
      ),
      home: dir({ guest: dir(home) }, ROOT),
      tmp: dir({}, { owner: 'root', mode: 'drwxrwxrwt' }),
      ...extra,
    },
    ROOT
  );
}

// ---------------------------------------------------------------------------------------------
// Base64 (pure, no atob/Buffer)
// ---------------------------------------------------------------------------------------------

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

/** Decodes standard or URL-safe base64 (padding optional). Returns null for invalid input. */
export function decodeBase64(input: string): string | null {
  const clean = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const body = clean.replace(/={1,2}$/, '');
  if (!body || !/^[A-Za-z0-9+/]+$/.test(body) || body.length % 4 === 1) return null;
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of body) {
    buffer = (buffer << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
    buffer &= (1 << bits) - 1;
  }
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

// ---------------------------------------------------------------------------------------------
// Missions
// ---------------------------------------------------------------------------------------------

export interface Mission {
  title: string;
  objective: string;
  hints: string[];
  flag: string;
  lesson: string;
  build: () => DirNode;
}

const ts = (i: number) => {
  const s = 7 + i * 13;
  return `2026-12-18T23:${String(10 + Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}Z`;
};

function noisyLog(seed: number, count: number, make: (i: number, pick: <T>(list: T[]) => T) => string): string {
  const rng = createRng(seed);
  const pick = <T,>(list: T[]) => list[Math.floor(rng() * list.length)];
  return Array.from({ length: count }, (_, i) => make(i, pick)).join('\n');
}

const MISSION_2_FLAG = 'FLAG{z3r0_tru5t_w1ns}';

function authLog(): string {
  const lines = noisyLog(22, 34, (i, pick) => {
    const user = pick(['deploy', 'ci-bot', 'guest', 'backup', 'monitor']);
    const ip = `10.0.${pick([1, 2, 4, 7])}.${pick([11, 23, 42, 87, 130])}`;
    const what = pick([
      `sshd[21${i}]: Accepted publickey for ${user} from ${ip}`,
      `sshd[21${i}]: Failed password for invalid user ${user} from ${ip}`,
      `sudo: ${user} : TTY=pts/0 ; COMMAND=/usr/bin/systemctl status web`,
      `sshd[21${i}]: session closed for user ${user}`,
    ]);
    return `${ts(i)} ${what}`;
  }).split('\n');
  lines.splice(23, 0, `${ts(23)} auth-debug: leaked flag -> ${MISSION_2_FLAG}`);
  return lines.join('\n');
}

const MISSION_3_FLAG = 'FLAG{b4s3_64_1s_n0t_3ncrypt10n}';
const MISSION_4_FLAG = 'FLAG{r0t4t3d_k3ys_m0st_d13}';
const MISSION_5_FLAG = 'FLAG{h1st0ry_n3v3r_f0rg3ts}';

export const MISSIONS: Mission[] = [
  {
    title: 'Hidden file',
    objective: 'Someone stashed a flag in your home directory, but plain `ls` shows nothing suspicious. Find it.',
    hints: [
      'Files whose names start with a dot are hidden from a plain `ls`.',
      'Try `ls -a` to show hidden files.',
      'Run `cat .secret` and submit what you find.',
    ],
    flag: 'FLAG{h1dd3n_n0t_s3cur3}',
    lesson: 'A dotfile is hidden, not protected: use permissions and a secret manager instead.',
    build: () =>
      world({
        'notes.txt': 'Welcome, recruit.\nThe previous intern swore the flag is "hidden" in this directory.\nRegular `ls` will not show it.',
        projects: dir({ 'todo.md': '- [x] hide the flag\n- [ ] actually secure the flag' }),
        '.profile': 'export PS1="\\u@\\h:\\w$ "',
        '.secret': 'FLAG{h1dd3n_n0t_s3cur3}',
      }),
  },
  {
    title: 'Log hunting',
    objective: 'The admin left a key in the logs. Search every log file under ~/logs for the flag.',
    hints: [
      'Reading every log by hand is slow. `grep` searches text for you.',
      '`grep -r` searches a whole directory recursively.',
      'Run `grep -r flag logs/` from your home directory.',
    ],
    flag: MISSION_2_FLAG,
    lesson: 'Never log secrets: mask tokens before they are written, and lock down who can read logs.',
    build: () =>
      world({
        'notes.txt': 'the admin left a key in the logs...',
        '.secret': 'nice try. not every dotfile has the flag. the logs are where the action is.',
        logs: dir({
          'app.log': noisyLog(21, 30, (i, pick) =>
            `${ts(i)} ${pick(['INFO', 'INFO', 'WARN', 'DEBUG'])} ${pick(['GET /api/health 200', 'cache miss key=user:42', 'worker heartbeat ok', 'POST /api/login 302', 'retrying upstream (1/3)'])}`
          ),
          'auth.log': authLog(),
          'access.log': noisyLog(23, 40, (i, pick) =>
            `10.0.3.${(i * 7) % 250} - - [18/Dec/2026:23:${String(10 + (i % 50)).padStart(2, '0')}] "${pick(['GET /', 'GET /blog', 'GET /favicon.ico', 'POST /contact'])} HTTP/1.1" ${pick([200, 200, 304, 404])}`
          ),
          archive: dir({ 'auth.log.1': 'rotated 2026-12-17: nothing interesting here, just sshd chatter.' }),
        }),
      }),
  },
  {
    title: 'Encoded secret',
    objective: 'The app config "protects" its API token by encoding it. Find the token in ~/app and decode it.',
    hints: [
      'Config files live in ~/app/config. `cat` them.',
      'A long string of letters, digits, + and / ending in = is usually base64.',
      'Copy the api_token value and run `base64 -d <value>`.',
    ],
    flag: MISSION_3_FLAG,
    lesson: 'Base64 is encoding, not encryption: anyone can decode it. Keep tokens in a secret manager.',
    build: () =>
      world({
        'README.md': 'Service config lives in ~/app/config.\nSecurity review: "we encoded the token, so it is safe" (it is not).',
        app: dir({
          config: dir({
            'settings.yaml': [
              'service: portfolio-api',
              'port: 8080',
              'log_level: info',
              '# token is encoded for "security"',
              `api_token: ${encodeBase64(MISSION_3_FLAG)}`,
            ].join('\n'),
            'features.yaml': 'dark_mode: true\narcade: true',
          }),
          src: dir({ 'main.py': 'from config import load\n\nsettings = load("config/settings.yaml")\nprint("listening on", settings["port"])' }),
        }),
      }),
  },
  {
    title: 'Rotated key',
    objective: 'The signing key was rotated, but an old copy was left behind somewhere under /srv. Find it.',
    hints: [
      'Check the hidden config template in your home directory: `ls -a`, then `cat .env.example`.',
      'It says the old key is a `.old` file somewhere under /srv. Searching by name is a job for `find`.',
      "Run `find /srv -name '*.old'`, then `cat` the path it prints.",
    ],
    flag: MISSION_4_FLAG,
    lesson: 'Rotating a key is not done until every old copy is revoked and deleted.',
    build: () =>
      world(
        {
          'notes.txt': 'Ops handover: key rotation finished on 12/01. Probably.',
          '.env.example': [
            '# copy to .env and fill in real values from the vault',
            'DB_HOST=localhost',
            'DB_USER=app',
            'DB_PASSWORD=<set-in-vault>',
            '# NOTE(ops): the signing key was rotated on 12/01.',
            '# a copy of the old one was "temporarily" saved as a .old file under /srv',
            '# (owned by root, but -rw-r--r--, so anyone can read it...)',
          ].join('\n'),
        },
        {
          srv: dir(
            {
              www: dir({ 'index.html': '<h1>it works</h1>' }, ROOT),
              backups: dir(
                {
                  '2026-11-15': dir({ 'db.sql.gz': 'binary dump (simulated)' }, ROOT),
                  '2026-11-30': dir({ 'db.sql.gz': 'binary dump (simulated)', logs: dir({ 'cron.log': 'backup ok' }, ROOT) }, ROOT),
                  '2026-12-01': dir(
                    {
                      'db.sql.gz': 'binary dump (simulated)',
                      tmp: dir({ 'signing_key.old': file(MISSION_4_FLAG, ROOT) }, ROOT),
                    },
                    ROOT
                  ),
                },
                ROOT
              ),
            },
            ROOT
          ),
        }
      ),
  },
  {
    title: 'Shell history',
    objective: 'The deploy token file was deleted, but the shell remembers. Follow the trail to recover the flag.',
    hints: [
      'Bash saves past commands in a hidden file in your home directory: `cat ~/.bash_history`.',
      'The history shows the token was copied, encoded, into a hidden file in /tmp. Try `ls -a /tmp`.',
      'Run `cat /tmp/.cache_t`, then `base64 -d` the value (or `base64 -d /tmp/.cache_t`).',
    ],
    flag: MISSION_5_FLAG,
    lesson: 'Shell history remembers everything: never put secrets on the command line.',
    build: () =>
      world(
        {
          deploy: dir({
            'deploy.sh': '#!/bin/sh\n# reads $DEPLOY_TOKEN from the environment\necho "deploying..."',
            'gitlog.txt': [
              'commit 9f2c1e7 (HEAD -> main)',
              '    remove token file',
              '',
              'commit 41ab0d3',
              '    add deploy script (token cached for CI, see history)',
            ].join('\n'),
          }),
          '.bash_history': [
            'cd ~/deploy',
            'git status',
            'export DEPLOY_TOKEN=$(cat ~/deploy/.token)',
            'echo $DEPLOY_TOKEN | base64 > /tmp/.cache_t',
            'rm ~/deploy/.token',
            'git commit -am "remove token file"',
            'history -c  # hmm, did that work?',
          ].join('\n'),
        },
        {
          tmp: dir(
            {
              '.cache_t': encodeBase64(MISSION_5_FLAG),
              'build-1291.log': 'build ok in 41s',
            },
            { owner: 'root', mode: 'drwxrwxrwt' }
          ),
        }
      ),
  },
];

export const MISSION_COUNT = MISSIONS.length;

/** Attract mode: a believable run through every mission, one command line per entry. */
export const DEMO_COMMANDS: readonly string[] = [
  'ls',
  'ls -a',
  'cat .secret',
  `submit ${MISSIONS[0].flag}`,
  'ls logs',
  'grep -r flag logs/',
  `submit ${MISSION_2_FLAG}`,
  'cat app/config/settings.yaml',
  `base64 -d ${encodeBase64(MISSION_3_FLAG)}`,
  `submit ${MISSION_3_FLAG}`,
  'hint',
  'cat .env.example',
  "find /srv -name '*.old'",
  'cat /srv/backups/2026-12-01/tmp/signing_key.old',
  `submit ${MISSION_4_FLAG}`,
  'cat ~/.bash_history',
  'ls -a /tmp',
  'base64 -d /tmp/.cache_t',
  `submit ${MISSION_5_FLAG}`,
];

// ---------------------------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------------------------

export function timeBonus(seconds: number): number {
  if (seconds <= FAST_SECONDS) return MAX_TIME_BONUS;
  if (seconds >= SLOW_SECONDS) return 0;
  return Math.round((MAX_TIME_BONUS * (SLOW_SECONDS - seconds)) / (SLOW_SECONDS - FAST_SECONDS));
}

export function missionPoints(hintsUsed: number, seconds: number): number {
  return Math.max(MIN_BASE_POINTS, BASE_POINTS - HINT_COST * hintsUsed) + timeBonus(seconds);
}

// ---------------------------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------------------------

/** Absolute, normalised path for `input` typed in `cwd`. Supports `~`, `.`, `..`, absolute and relative. */
export function resolvePath(cwd: string, input: string): string {
  let path = input;
  if (path === '~' || path.startsWith('~/')) path = HOME + path.slice(1);
  const parts = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean);
  for (const seg of path.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return `/${parts.join('/')}`;
}

export function lookup(root: DirNode, absPath: string): FsNode | null {
  let node: FsNode = root;
  for (const seg of absPath.split('/').filter(Boolean)) {
    if (node.kind !== 'dir') return null;
    const next = node.children.get(seg);
    if (!next) return null;
    node = next;
  }
  return node;
}

/** `/home/guest/logs` -> `~/logs`. */
export function displayPath(absPath: string): string {
  if (absPath === HOME) return '~';
  return absPath.startsWith(`${HOME}/`) ? `~${absPath.slice(HOME.length)}` : absPath;
}

const sortKey = (name: string) => name.replace(/^\.+/, '').toLowerCase();

function sortedNames(node: DirNode): string[] {
  return [...node.children.keys()].sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.localeCompare(b));
}

/** Depth-first walk over files, with paths relative to the start (e.g. `logs/auth.log`). */
function walkFiles(node: DirNode, prefix: string, visit: (rel: string, f: FileNode) => void) {
  for (const name of sortedNames(node)) {
    const child = node.children.get(name);
    if (!child) continue;
    const rel = prefix + name;
    if (child.kind === 'file') visit(rel, child);
    else walkFiles(child, `${rel}/`, visit);
  }
}

function walkAll(node: DirNode, prefix: string, visit: (rel: string, name: string, n: FsNode) => void) {
  for (const name of sortedNames(node)) {
    const child = node.children.get(name);
    if (!child) continue;
    const rel = `${prefix}/${name}`;
    visit(rel, name, child);
    if (child.kind === 'dir') walkAll(child, rel, visit);
  }
}

/** Shell-style glob for names: `*` any run, `?` one character. No regex, so no ReDoS. */
export function globMatch(pattern: string, name: string): boolean {
  let p = 0;
  let n = 0;
  let star = -1;
  let mark = 0;
  while (n < name.length) {
    if (p < pattern.length && (pattern[p] === '?' || pattern[p] === name[n])) {
      p++;
      n++;
    } else if (p < pattern.length && pattern[p] === '*') {
      star = p++;
      mark = n;
    } else if (star !== -1) {
      p = star + 1;
      n = ++mark;
    } else {
      return false;
    }
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

// ---------------------------------------------------------------------------------------------
// Shell state + commands
// ---------------------------------------------------------------------------------------------

export interface CtfState {
  /** Index into MISSIONS of the active mission. */
  mission: number;
  fs: DirNode;
  cwd: string;
  /** Commands the visitor typed (for `history` and ↑/↓). */
  history: string[];
  /** Banked score: solved missions minus wrong-flag penalties. */
  total: number;
  hintsUsed: number;
  missionStartSec: number;
  solved: number;
  lastLesson: string | null;
  over: boolean;
}

export type CtfEvent = 'none' | 'hint' | 'wrong' | 'solved' | 'finished' | 'exit';

export interface CommandResult {
  state: CtfState;
  lines: TermLine[];
  /** `clear`: the UI wipes the screen before appending `lines`. */
  clear: boolean;
  event: CtfEvent;
}

export const COMMANDS = [
  'help',
  'ls',
  'cd',
  'pwd',
  'cat',
  'grep',
  'find',
  'whoami',
  'history',
  'echo',
  'base64',
  'clear',
  'hint',
  'submit',
  'exit',
] as const;

const seg = (text: string, tone: Tone = 'out'): Segment => ({ text, tone });
const line = (text: string, tone: Tone = 'out'): TermLine => [seg(text, tone)];

export function promptLine(cwd: string, command: string): TermLine {
  return [seg(`${USER}@${HOST}`, 'user'), seg(':'), seg(displayPath(cwd), 'dir'), seg('$ '), seg(command, 'cmd')];
}

export function missionIntro(index: number): TermLine[] {
  const m = MISSIONS[index];
  return [
    line(''),
    line(`== Mission ${index + 1}/${MISSION_COUNT}: ${m.title} ==`, 'title'),
    line(m.objective),
    line('Type `hint` if you are stuck, `submit FLAG{...}` when you find it.', 'muted'),
  ];
}

export function welcomeLines(): TermLine[] {
  return [
    line('Terminal CTF: a simulated shell. Nothing here runs on a real machine.', 'muted'),
    line('Type `help` to list commands. Tab completes, arrow keys recall history.', 'muted'),
    ...missionIntro(0),
  ];
}

function loadMission(state: CtfState, index: number, nowSec: number): CtfState {
  return { ...state, mission: index, fs: MISSIONS[index].build(), cwd: HOME, hintsUsed: 0, missionStartSec: nowSec };
}

export function createCtf(nowSec = 0): CtfState {
  const base: CtfState = {
    mission: 0,
    fs: MISSIONS[0].build(),
    cwd: HOME,
    history: [],
    total: 0,
    hintsUsed: 0,
    missionStartSec: nowSec,
    solved: 0,
    lastLesson: null,
    over: false,
  };
  return loadMission(base, 0, nowSec);
}

/** Potential points for the active mission if it were solved at `nowSec`. */
export function currentMissionValue(state: CtfState, nowSec: number): number {
  return missionPoints(state.hintsUsed, Math.max(0, nowSec - state.missionStartSec));
}

interface Tokens {
  tokens: string[];
  operator: boolean;
  unterminated: boolean;
}

export function tokenize(input: string): Tokens {
  const tokens: string[] = [];
  let cur = '';
  let started = false;
  let quote: string | null = null;
  let operator = false;
  for (const ch of input) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started || cur) tokens.push(cur);
      cur = '';
      started = false;
    } else {
      if ('|;&<>'.includes(ch)) operator = true;
      cur += ch;
    }
  }
  if (started || cur) tokens.push(cur);
  return { tokens, operator, unterminated: quote !== null };
}

/** Splits `-la -i` style flags from positional args. Returns the unknown flag letter, if any. */
function parseFlags(args: string[], allowed: string): { flags: Set<string>; rest: string[]; bad: string | null } {
  const flags = new Set<string>();
  const rest: string[] = [];
  let bad: string | null = null;
  for (const a of args) {
    if (a.length > 1 && a.startsWith('-') && !a.startsWith('--')) {
      for (const ch of a.slice(1)) {
        if (allowed.includes(ch)) flags.add(ch);
        else bad ??= ch;
      }
    } else {
      rest.push(a);
    }
  }
  return { flags, rest, bad };
}

type Exec = { lines: TermLine[]; state?: CtfState; event?: CtfEvent; clear?: boolean };

function longEntry(name: string, node: FsNode): TermLine {
  const size = node.kind === 'file' ? node.content.length : 4096;
  const meta = `${node.mode}  1 ${node.owner.padEnd(5)} ${node.owner.padEnd(5)} ${String(size).padStart(5)} Dec 18 23:41 `;
  return [seg(meta, 'muted'), node.kind === 'dir' ? seg(`${name}/`, 'dir') : seg(name)];
}

function cmdLs(state: CtfState, args: string[]): Exec {
  const { flags, rest, bad } = parseFlags(args, 'alh');
  if (bad) return { lines: [line(`ls: invalid option -- '${bad}'`, 'err')] };
  const all = flags.has('a');
  const long = flags.has('l');
  const targets = rest.length ? rest : ['.'];
  const lines: TermLine[] = [];
  targets.forEach((target, i) => {
    const node = lookup(state.fs, resolvePath(state.cwd, target));
    if (!node) {
      lines.push(line(`ls: cannot access '${target}': No such file or directory`, 'err'));
      return;
    }
    if (node.kind === 'file') {
      lines.push(long ? longEntry(target, node) : line(target));
      return;
    }
    if (targets.length > 1) {
      if (i > 0) lines.push(line(''));
      lines.push(line(`${target}:`, 'muted'));
    }
    const names = sortedNames(node).filter((n) => all || !n.startsWith('.'));
    const entries: [string, FsNode][] = names.flatMap((n) => {
      const child = node.children.get(n);
      return child ? [[n, child] as [string, FsNode]] : [];
    });
    if (all) entries.unshift(['.', node], ['..', node]);
    if (long) {
      for (const [n, child] of entries) lines.push(longEntry(n, child));
    } else if (entries.length) {
      const parts: Segment[] = [];
      entries.forEach(([n, child], j) => {
        if (j > 0) parts.push(seg('  '));
        parts.push(child.kind === 'dir' ? seg(n === '.' || n === '..' ? n : `${n}/`, 'dir') : seg(n));
      });
      lines.push(parts);
    }
  });
  return { lines };
}

function cmdCd(state: CtfState, args: string[]): Exec {
  const target = args[0] ?? '~';
  const abs = resolvePath(state.cwd, target);
  const node = lookup(state.fs, abs);
  if (!node) return { lines: [line(`cd: no such file or directory: ${target}`, 'err')] };
  if (node.kind !== 'dir') return { lines: [line(`cd: not a directory: ${target}`, 'err')] };
  return { lines: [], state: { ...state, cwd: abs } };
}

function cmdCat(state: CtfState, args: string[]): Exec {
  if (!args.length) return { lines: [line('cat: missing file operand', 'err')] };
  const lines: TermLine[] = [];
  for (const target of args) {
    const node = lookup(state.fs, resolvePath(state.cwd, target));
    if (!node) lines.push(line(`cat: ${target}: No such file or directory`, 'err'));
    else if (node.kind === 'dir') lines.push(line(`cat: ${target}: Is a directory`, 'err'));
    else for (const text of node.content.split('\n')) lines.push(line(text));
  }
  return { lines };
}

function joinRel(base: string, rel: string): string {
  if (!base) return rel;
  return base.endsWith('/') ? base + rel : `${base}/${rel}`;
}

function cmdGrep(state: CtfState, args: string[]): Exec {
  const { flags, rest, bad } = parseFlags(args, 'riRn');
  if (bad) return { lines: [line(`grep: invalid option -- '${bad}'`, 'err')] };
  const recursive = flags.has('r') || flags.has('R');
  const ignoreCase = flags.has('i');
  const [pattern, ...paths] = rest;
  if (pattern === undefined || pattern === '') return { lines: [line('usage: grep [-r] [-i] pattern [path]', 'err')] };
  if (!paths.length && !recursive) {
    return { lines: [line('grep: no file given (try `grep pattern file` or `grep -r pattern dir`)', 'err')] };
  }
  const needle = ignoreCase ? pattern.toLowerCase() : pattern;
  const matches = (text: string) => (ignoreCase ? text.toLowerCase() : text).includes(needle);
  const targets = paths.length ? paths : [''];
  const showNames = recursive || targets.length > 1;
  const lines: TermLine[] = [];
  const errors: TermLine[] = [];
  const scan = (name: string, f: FileNode) => {
    for (const text of f.content.split('\n')) {
      if (lines.length >= MAX_GREP_LINES) return;
      if (matches(text)) lines.push(showNames ? [seg(name, 'dir'), seg(':', 'muted'), seg(text)] : line(text));
    }
  };
  for (const target of targets) {
    const node = lookup(state.fs, resolvePath(state.cwd, target || '.'));
    if (!node) errors.push(line(`grep: ${target}: No such file or directory`, 'err'));
    else if (node.kind === 'file') scan(target, node);
    else if (!recursive) errors.push(line(`grep: ${target}: Is a directory (use grep -r)`, 'err'));
    else walkFiles(node, '', (rel, f) => scan(joinRel(target, rel), f));
  }
  if (!lines.length && !errors.length) lines.push(line('(no matches)', 'muted'));
  return { lines: [...errors, ...lines] };
}

function cmdFind(state: CtfState, args: string[]): Exec {
  let start = '.';
  let i = 0;
  if (args[0] !== undefined && !args[0].startsWith('-')) {
    start = args[0];
    i = 1;
  }
  let name: string | null = null;
  let type: 'f' | 'd' | null = null;
  for (; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];
    if ((flag === '-name' || flag === '-type') && value === undefined) {
      return { lines: [line(`find: missing argument to \`${flag}'`, 'err')] };
    }
    if (flag === '-name') name = value;
    else if (flag === '-type' && (value === 'f' || value === 'd')) type = value;
    else return { lines: [line(`find: unknown predicate \`${flag}' (try find [path] -name pattern)`, 'err')] };
  }
  const abs = resolvePath(state.cwd, start);
  const node = lookup(state.fs, abs);
  if (!node) return { lines: [line(`find: '${start}': No such file or directory`, 'err')] };
  const base = start.length > 1 && start.endsWith('/') ? start.slice(0, -1) : start;
  const keep = (n: string, kind: FsNode['kind']) =>
    (name === null || globMatch(name, n)) && (type === null || (type === 'f') === (kind === 'file'));
  const lines: TermLine[] = [];
  const startName = abs === '/' ? '/' : abs.slice(abs.lastIndexOf('/') + 1);
  if (keep(base === '.' ? '.' : startName, node.kind)) lines.push(line(base, node.kind === 'dir' ? 'dir' : 'out'));
  if (node.kind === 'dir') {
    walkAll(node, base === '/' ? '' : base, (rel, n, child) => {
      if (keep(n, child.kind)) lines.push(line(rel, child.kind === 'dir' ? 'dir' : 'out'));
    });
  }
  return { lines };
}

function cmdBase64(state: CtfState, args: string[]): Exec {
  const decode = args.some((a) => a === '-d' || a === '-D' || a === '--decode');
  const rest = args.filter((a) => a !== '-d' && a !== '-D' && a !== '--decode');
  if (!rest.length) return { lines: [line('usage: base64 [-d] <text|file>', 'err')] };
  let input = rest.join(' ');
  const node = rest.length === 1 ? lookup(state.fs, resolvePath(state.cwd, rest[0])) : null;
  if (node?.kind === 'file') input = node.content.trim();
  if (!decode) return { lines: [line(encodeBase64(input))] };
  const out = decodeBase64(input);
  if (out === null) return { lines: [line('base64: invalid input', 'err')] };
  return { lines: out.split('\n').map((t) => line(t)) };
}

function cmdEcho(state: CtfState, args: string[]): Exec {
  const text = args
    .join(' ')
    .replace(/\$USER\b/g, USER)
    .replace(/\$HOME\b/g, HOME)
    .replace(/\$PWD\b/g, state.cwd);
  return { lines: [line(text)] };
}

const HELP: [string, string][] = [
  ['ls [-a] [-l] [path]', 'list files (-a shows hidden dotfiles)'],
  ['cd [path] / pwd', 'move around (~, .., absolute and relative)'],
  ['cat <file>', 'print a file'],
  ['grep [-r] [-i] <pat> [path]', 'search text (-r: into directories)'],
  ['find [path] -name <glob>', 'find files by name (* and ? wildcards)'],
  ['base64 -d <text|file>', 'decode base64'],
  ['echo, whoami, history, clear', ''],
  ['hint', `reveal a hint (-${HINT_COST} pts this mission)`],
  ['submit FLAG{...}', 'submit a flag'],
  ['exit', 'end the run and keep your score'],
];

function cmdHelp(): Exec {
  return {
    lines: [
      line('Commands (simulated; nothing runs on a real machine):', 'muted'),
      ...HELP.map(([cmd, desc]) => [seg(`  ${cmd.padEnd(29)}`, 'cmd'), seg(desc, 'muted')]),
    ],
  };
}

function cmdHint(state: CtfState): Exec {
  const hints = MISSIONS[state.mission].hints;
  if (state.hintsUsed >= hints.length) {
    return {
      lines: [
        line('No hints left for this mission. Here is everything so far:', 'muted'),
        ...hints.map((h, i): TermLine => [seg(`  ${i + 1}. `, 'warn'), seg(h, 'warn')]),
      ],
    };
  }
  const n = state.hintsUsed + 1;
  return {
    lines: [[seg(`Hint ${n}/${hints.length} (-${HINT_COST} pts): `, 'muted'), seg(hints[state.hintsUsed], 'warn')]],
    state: { ...state, hintsUsed: n },
    event: 'hint',
  };
}

function cmdSubmit(state: CtfState, args: string[], nowSec: number): Exec {
  const guess = args.join(' ').trim();
  if (!/^FLAG\{[^}]+\}$/.test(guess)) {
    return { lines: [line('usage: submit FLAG{...}  (copy the whole flag, braces included)', 'err')] };
  }
  const mission = MISSIONS[state.mission];
  if (guess !== mission.flag) {
    const total = Math.max(0, state.total - WRONG_FLAG_PENALTY);
    return {
      lines: [line(`x Incorrect flag (-${state.total - total} pts). Keep digging.`, 'err')],
      state: { ...state, total },
      event: 'wrong',
    };
  }
  const seconds = Math.max(0, nowSec - state.missionStartSec);
  const bonus = timeBonus(seconds);
  const points = missionPoints(state.hintsUsed, seconds);
  const solvedState: CtfState = {
    ...state,
    total: state.total + points,
    solved: state.solved + 1,
    lastLesson: mission.lesson,
  };
  const lines: TermLine[] = [
    line(`[ok] Flag accepted! Mission ${state.mission + 1}/${MISSION_COUNT} complete: +${points} pts`, 'good'),
    line(`     base ${points - bonus}, time bonus +${bonus}, hints used ${state.hintsUsed}`, 'muted'),
    [seg('Lesson: ', 'title'), seg(mission.lesson)],
  ];
  if (state.mission + 1 >= MISSION_COUNT) {
    lines.push(line(''), line(`All ${MISSION_COUNT} missions cleared. Final score: ${solvedState.total}`, 'good'));
    return { lines, state: { ...solvedState, over: true }, event: 'finished' };
  }
  return {
    lines: [...lines, ...missionIntro(state.mission + 1)],
    state: loadMission(solvedState, state.mission + 1, nowSec),
    event: 'solved',
  };
}

const READ_ONLY = new Set(['rm', 'mv', 'cp', 'touch', 'mkdir', 'chmod', 'chown', 'vim', 'vi', 'nano']);
const NO_NETWORK = new Set(['curl', 'wget', 'ssh', 'scp', 'ping', 'nc']);

function execute(state: CtfState, cmd: string, args: string[], nowSec: number): Exec {
  switch (cmd) {
    case 'help':
      return cmdHelp();
    case 'ls':
      return cmdLs(state, args);
    case 'cd':
      return cmdCd(state, args);
    case 'pwd':
      return { lines: [line(state.cwd)] };
    case 'cat':
      return cmdCat(state, args);
    case 'grep':
      return cmdGrep(state, args);
    case 'find':
      return cmdFind(state, args);
    case 'whoami':
      return { lines: [line(USER)] };
    case 'history':
      return { lines: state.history.map((h, i) => [seg(`${String(i + 1).padStart(4)}  `, 'muted'), seg(h)]) };
    case 'echo':
      return cmdEcho(state, args);
    case 'base64':
      return cmdBase64(state, args);
    case 'clear':
      return { lines: [], clear: true };
    case 'hint':
      return cmdHint(state);
    case 'submit':
      return cmdSubmit(state, args, nowSec);
    case 'exit':
      return {
        lines: [line('logout', 'muted'), line(`Run ended. Score: ${state.total}`, 'good')],
        state: { ...state, over: true },
        event: 'exit',
      };
    case 'sudo':
      return { lines: [line(`${USER} is not in the sudoers file. This incident will be reported.`, 'err')] };
    default:
      if (READ_ONLY.has(cmd)) return { lines: [line(`${cmd}: read-only training box (no changes allowed)`, 'err')] };
      if (NO_NETWORK.has(cmd)) return { lines: [line(`${cmd}: network is disabled in this sandbox`, 'err')] };
      return { lines: [line(`command not found: ${cmd}`, 'err')] };
  }
}

/** Runs one typed command line. Pure: returns the next state and the lines to print. */
export function runCommand(state: CtfState, raw: string, nowSec: number): CommandResult {
  const input = raw.trim();
  if (state.over) return { state, lines: [], clear: false, event: 'none' };
  const echo = promptLine(state.cwd, input);
  if (!input) return { state, lines: [echo], clear: false, event: 'none' };
  const withHistory: CtfState = { ...state, history: [...state.history, input] };
  const { tokens, operator, unterminated } = tokenize(input);
  if (unterminated) return { state: withHistory, lines: [echo, line('syntax error: unterminated quote', 'err')], clear: false, event: 'none' };
  if (operator) {
    return {
      state: withHistory,
      lines: [echo, line('Pipes, redirects and chaining are not supported here. Run one command at a time.', 'err')],
      clear: false,
      event: 'none',
    };
  }
  const [cmd, ...args] = tokens;
  const result = execute(withHistory, cmd, args, nowSec);
  return {
    state: result.state ?? withHistory,
    lines: result.clear ? result.lines : [echo, ...result.lines],
    clear: Boolean(result.clear),
    event: result.event ?? 'none',
  };
}

export interface Completion {
  value: string;
  /** More than one candidate: show them to the visitor. */
  options: string[];
}

function commonPrefix(words: string[]): string {
  if (!words.length) return '';
  let prefix = words[0];
  for (const w of words) while (!w.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}

/** Tab completion of command names (first word) and paths (later words). */
export function complete(state: CtfState, value: string): Completion {
  const match = /^(.*?)(\S*)$/.exec(value);
  const before = match?.[1] ?? '';
  const word = match?.[2] ?? '';
  if (before.trim() === '') {
    const hits = COMMANDS.filter((c) => c.startsWith(word));
    if (hits.length === 1) return { value: `${before}${hits[0]} `, options: [] };
    const common = commonPrefix([...hits]);
    return { value: before + (common.length > word.length ? common : word), options: hits.length > 1 ? [...hits] : [] };
  }
  const slash = word.lastIndexOf('/');
  const dirPart = word.slice(0, slash + 1);
  const prefix = word.slice(slash + 1);
  const node = lookup(state.fs, resolvePath(state.cwd, dirPart || '.'));
  if (!node || node.kind !== 'dir') return { value, options: [] };
  const names = sortedNames(node).filter((n) => n.startsWith(prefix) && (prefix.startsWith('.') || !n.startsWith('.')));
  if (names.length === 1) {
    const child = node.children.get(names[0]);
    return { value: `${before}${dirPart}${names[0]}${child?.kind === 'dir' ? '/' : ' '}`, options: [] };
  }
  const common = commonPrefix(names);
  return {
    value: before + dirPart + (common.length > prefix.length ? common : prefix),
    options: names.length > 1 ? names.map((n) => (node.children.get(n)?.kind === 'dir' ? `${n}/` : n)) : [],
  };
}
