import { describe, expect, it } from 'vitest';
import {
  complete,
  createCtf,
  decodeBase64,
  DEMO_COMMANDS,
  encodeBase64,
  globMatch,
  HOME,
  MISSION_COUNT,
  missionPoints,
  MISSIONS,
  resolvePath,
  runCommand,
  timeBonus,
  type CommandResult,
  type CtfState,
  type TermLine,
} from './logic';

const text = (lines: TermLine[]) => lines.map((l) => l.map((s) => s.text).join('')).join('\n');

/** Runs commands in order; returns the last result and all printed text. */
function play(state: CtfState, commands: string[], nowSec = 0): { last: CommandResult; out: string } {
  let s = state;
  let last: CommandResult = { state, lines: [], clear: false, event: 'none' };
  let out = '';
  for (const c of commands) {
    last = runCommand(s, c, nowSec);
    s = last.state;
    out += `${text(last.lines)}\n`;
  }
  return { last, out };
}

const atMission = (index: number): CtfState => {
  const s = createCtf(0);
  return { ...s, mission: index, fs: MISSIONS[index].build() };
};

const firstFlag = (out: string) => /FLAG\{[^}]+\}/.exec(out)?.[0] ?? '';

describe('terminal ctf: shell', () => {
  it('resolves absolute, relative, ~ and .. paths', () => {
    expect(resolvePath(HOME, 'logs')).toBe('/home/guest/logs');
    expect(resolvePath(HOME, './logs/')).toBe('/home/guest/logs');
    expect(resolvePath(HOME, '..')).toBe('/home');
    expect(resolvePath('/srv/backups', '~/notes.txt')).toBe('/home/guest/notes.txt');
    expect(resolvePath('/srv', '~')).toBe(HOME);
    expect(resolvePath(HOME, '/a/b/../c')).toBe('/a/c');
    expect(resolvePath(HOME, '../../../..')).toBe('/');
  });

  it('cd, pwd and errors for missing paths or files', () => {
    const { last, out } = play(atMission(1), ['cd logs', 'pwd', 'cd ../nope', 'cd ~/notes.txt']);
    expect(out).toContain('/home/guest/logs');
    expect(out).toContain('cd: no such file or directory: ../nope');
    expect(out).toContain('cd: not a directory: ~/notes.txt');
    expect(last.state.cwd).toBe('/home/guest/logs');
    expect(text(runCommand(last.state, 'cd', 0).lines)).toContain('cd');
    expect(runCommand(last.state, 'cd', 0).state.cwd).toBe(HOME);
  });

  it('ls hides dotfiles unless -a, and -l shows a long listing', () => {
    const s = atMission(0);
    expect(play(s, ['ls']).out).not.toContain('.secret');
    const all = play(s, ['ls -a']).out;
    expect(all).toContain('.secret');
    expect(all).toContain('projects/');
    const long = play(s, ['ls -la']).out;
    expect(long).toMatch(/-rw-r--r--.*\.secret/);
    expect(long).toMatch(/drwxr-xr-x.*projects\//);
    expect(play(s, ['ls -z']).out).toContain("invalid option -- 'z'");
  });

  it('grep -r searches directories and prints relative paths; -i ignores case', () => {
    const s = atMission(1);
    const out = play(s, ['grep -r flag logs/']).out;
    expect(out).toContain('logs/auth.log:');
    expect(firstFlag(out)).toBe(MISSIONS[1].flag);
    expect(play(s, ['grep flag logs']).out).toContain('Is a directory');
    expect(play(s, ['grep -r FLAG{ logs']).out).toContain('logs/auth.log:');
    expect(play(s, ['grep -ri LEAKED']).out).toContain('logs/auth.log:');
    expect(play(s, ['grep -r LEAKED']).out).toContain('(no matches)');
    expect(play(s, ['grep admin notes.txt']).out).toContain('the admin left a key');
  });

  it('find -name matches simple globs from a start path', () => {
    const found = (cmd: string) => text(runCommand(atMission(3), cmd, 0).lines.slice(1));
    expect(found("find /srv -name '*.old'")).toBe('/srv/backups/2026-12-01/tmp/signing_key.old');
    expect(found('find -name .env*')).toBe('./.env.example');
    expect(found('find /srv/www')).toBe('/srv/www\n/srv/www/index.html');
    expect(found('find /srv -type z')).toContain('unknown predicate');
    expect(globMatch('*.log', 'auth.log')).toBe(true);
    expect(globMatch('a?c', 'abc')).toBe(true);
    expect(globMatch('*.log', 'auth.log.1')).toBe(false);
    expect(globMatch('*', '')).toBe(true);
  });

  it('decodes and encodes base64 without atob/Buffer', () => {
    expect(decodeBase64('aGVsbG8=')).toBe('hello');
    expect(decodeBase64('aGVsbG8')).toBe('hello');
    expect(decodeBase64('aGk_')).toBe(decodeBase64('aGk/'));
    expect(decodeBase64('not base64!')).toBeNull();
    expect(decodeBase64('')).toBeNull();
    expect(encodeBase64('hello')).toBe('aGVsbG8=');
    expect(encodeBase64('FLAG{x}')).toBe('RkxBR3t4fQ==');
    expect(decodeBase64(encodeBase64('round trip ✓'))).toBe('round trip ✓');
    expect(play(createCtf(), ['base64 -d aGVsbG8=']).out).toContain('hello');
    expect(play(createCtf(), ['base64 -d %%%']).out).toContain('base64: invalid input');
  });

  it('unknown commands, pipes and misc built-ins', () => {
    const { out, last } = play(createCtf(), ['frobnicate', 'cat x | grep y', 'whoami', 'echo hi $USER', 'history']);
    expect(out).toContain('command not found: frobnicate');
    expect(out).toContain('Pipes, redirects and chaining are not supported');
    expect(out).toContain('guest');
    expect(out).toContain('hi guest');
    expect(out).toMatch(/1 {2}frobnicate/);
    expect(last.state.history).toHaveLength(5);
    expect(runCommand(last.state, 'clear', 0).clear).toBe(true);
  });

  it('tab-completes commands and paths', () => {
    const s = atMission(1);
    expect(complete(s, 'gr').value).toBe('grep ');
    expect(complete(s, 'c').options).toEqual(['cd', 'cat', 'clear']);
    expect(complete(s, 'cat no').value).toBe('cat notes.txt ');
    expect(complete(s, 'ls lo').value).toBe('ls logs/');
    expect(complete(s, 'cat logs/a').options).toEqual(['access.log', 'app.log', 'archive/', 'auth.log']);
    expect(complete(s, 'cat logs/au').value).toBe('cat logs/auth.log ');
    expect(complete(s, 'cat .s').value).toBe('cat .secret ');
  });
});

describe('terminal ctf: missions', () => {
  it('has five missions with fake FLAG{...} flags and lessons', () => {
    expect(MISSION_COUNT).toBe(5);
    for (const m of MISSIONS) {
      expect(m.flag).toMatch(/^FLAG\{[a-z0-9_]+\}$/);
      expect(m.lesson.length).toBeGreaterThan(10);
      expect(m.hints.length).toBeGreaterThan(0);
    }
  });

  it('1: hidden dotfile needs ls -a', () => {
    const { out } = play(atMission(0), ['ls', 'ls -a', 'cat .secret']);
    expect(firstFlag(out)).toBe(MISSIONS[0].flag);
  });

  it('2: log hunting with grep -r', () => {
    expect(firstFlag(play(atMission(1), ['cat notes.txt', 'grep -r flag logs/']).out)).toBe(MISSIONS[1].flag);
  });

  it('3: encoded config value decodes with base64 -d', () => {
    const { out } = play(atMission(2), ['cat README.md', 'cat app/config/settings.yaml']);
    const token = /api_token: (\S+)/.exec(out)?.[1] ?? '';
    expect(firstFlag(out)).toBe('');
    expect(firstFlag(play(atMission(2), [`base64 -d ${token}`]).out)).toBe(MISSIONS[2].flag);
  });

  it('4: .env.example points at a rotated key found with find -name', () => {
    const { out } = play(atMission(3), ['ls -a', 'cat .env.example', "find /srv -name '*.old'"]);
    expect(out).toContain('.old file under /srv');
    const path = /\/srv\/\S+\.old/.exec(out)?.[0] ?? '';
    expect(firstFlag(play(atMission(3), ['ls -l ' + path, `cat ${path}`]).out)).toBe(MISSIONS[3].flag);
  });

  it('5: bash history leads to an encoded token in /tmp', () => {
    const { out } = play(atMission(4), ['cat ~/.bash_history', 'ls -a /tmp', 'cat /tmp/.cache_t']);
    expect(out).toContain('/tmp/.cache_t');
    const encoded = out.trim().split('\n').pop() ?? '';
    expect(firstFlag(play(atMission(4), [`base64 -d ${encoded}`]).out)).toBe(MISSIONS[4].flag);
    expect(firstFlag(play(atMission(4), ['base64 -d /tmp/.cache_t']).out)).toBe(MISSIONS[4].flag);
  });
});

describe('terminal ctf: scoring', () => {
  it('1000 minus 150 per hint (min 300) plus a time bonus up to 200', () => {
    expect(missionPoints(0, 10)).toBe(1200);
    expect(missionPoints(2, 10)).toBe(900);
    expect(missionPoints(10, 10)).toBe(500);
    expect(missionPoints(0, 10_000)).toBe(1000);
    expect(timeBonus(0)).toBe(200);
    expect(timeBonus(150)).toBeLessThan(200);
    expect(timeBonus(150)).toBeGreaterThan(timeBonus(250));
    expect(timeBonus(400)).toBe(0);
  });

  it('hints cost points, wrong flags cost 25 (never below 0), and missions advance', () => {
    let s = createCtf(0);
    let r = runCommand(s, 'submit FLAG{nope}', 5);
    expect(r.event).toBe('wrong');
    expect(text(r.lines)).toContain('Incorrect flag');
    expect(r.state.total).toBe(0);
    r = runCommand(r.state, 'hint', 5);
    r = runCommand(r.state, 'hint', 5);
    expect(r.state.hintsUsed).toBe(2);
    r = runCommand(r.state, `submit ${MISSIONS[0].flag}`, 20);
    expect(r.event).toBe('solved');
    expect(r.state.total).toBe(1000 - 300 + 200);
    expect(text(r.lines)).toContain(MISSIONS[0].lesson);
    expect(r.state.mission).toBe(1);
    expect(r.state.hintsUsed).toBe(0);
    expect(r.state.cwd).toBe(HOME);
    s = runCommand(r.state, 'submit FLAG{still_nope}', 30).state;
    expect(s.total).toBe(900 - 25);
    expect(runCommand(s, 'submit notaflag', 30).state.total).toBe(875);
  });

  it('solving all five finishes the run with the summed score', () => {
    let s = createCtf(0);
    let r: CommandResult | null = null;
    for (const m of MISSIONS) {
      r = runCommand(s, `submit ${m.flag}`, s.missionStartSec + 10);
      s = r.state;
    }
    expect(r?.event).toBe('finished');
    expect(s.over).toBe(true);
    expect(s.total).toBe(5 * 1200);
    expect(runCommand(s, 'ls', 99).lines).toEqual([]);
  });

  it('exit ends early and keeps the score so far', () => {
    const solved = runCommand(createCtf(0), `submit ${MISSIONS[0].flag}`, 400).state;
    const r = runCommand(solved, 'exit', 401);
    expect(r.event).toBe('exit');
    expect(r.state.over).toBe(true);
    expect(r.state.total).toBe(1000);
  });
});

describe('terminal ctf demo script', () => {
  it('opens with a plain shell command', () => {
    expect(DEMO_COMMANDS[0]).toBe('ls');
  });

  it('runs every command cleanly and clears every mission in order', () => {
    let s = createCtf(0);
    let out = '';
    const events: string[] = [];
    DEMO_COMMANDS.forEach((cmd, i) => {
      expect(s.over).toBe(false);
      const r = runCommand(s, cmd, i * 6);
      const errors = r.lines.flat().filter((seg) => seg.tone === 'err');
      expect(errors, cmd).toEqual([]);
      if (cmd.startsWith('submit ')) expect(out, `${cmd} is found before it is submitted`).toContain(cmd.slice(7));
      out = r.event === 'solved' ? '' : `${out}${text(r.lines)}\n`;
      events.push(r.event);
      s = r.state;
    });
    expect(events.filter((e) => e === 'solved')).toHaveLength(MISSION_COUNT - 1);
    expect(events.filter((e) => e === 'wrong')).toHaveLength(0);
    expect(events.at(-1)).toBe('finished');
    expect(s.over).toBe(true);
    expect(s.solved).toBe(MISSION_COUNT);
    expect(s.total).toBeGreaterThan(0);
  });
});
