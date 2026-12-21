/** Languages offered by the pills, in display order. */
export const LANGUAGES = ['python', 'typescript', 'bash', 'yaml'] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = {
  python: 'Python',
  typescript: 'TypeScript',
  bash: 'Bash',
  yaml: 'YAML',
};

export interface Snippet {
  /** Shown in the editor tab. */
  file: string;
  /** 2–6 lines, ≤ 60 chars each, ASCII only, spaces (never tabs), no trailing whitespace. */
  code: string;
}

const s = (file: string, ...lines: string[]): Snippet => ({ file, code: lines.join('\n') });

export const SNIPPETS: Record<Language, readonly Snippet[]> = {
  python: [
    s('fetch.py', 'async def fetch(url):', '    async with session.get(url) as r:', '        return await r.json()'),
    s(
      'retry.py',
      'for attempt in range(3):',
      '    try:',
      '        return call_api()',
      '    except TimeoutError:',
      '        time.sleep(2 ** attempt)'
    ),
    s('user.py', '@dataclass', 'class User:', '    id: int', '    email: str', '    active: bool = True'),
    s(
      'top_ips.py',
      'counts = Counter()',
      'with open("access.log") as f:',
      '    for line in f:',
      '        counts[line.split()[0]] += 1',
      'print(counts.most_common(5))'
    ),
    s('app.py', '@app.get("/health")', 'def health():', '    return {"status": "ok", "version": VERSION}'),
    s(
      'chunks.py',
      'def chunks(items, size):',
      '    for i in range(0, len(items), size):',
      '        yield items[i:i + size]'
    ),
    s(
      'test_double.py',
      '@pytest.mark.parametrize("n,want", [(1, 2), (2, 4)])',
      'def test_double(n, want):',
      '    assert double(n) == want'
    ),
  ],
  typescript: [
    s('user.ts', 'interface User {', '  id: string;', '  email: string;', '  roles: Role[];', '}'),
    s(
      'api.ts',
      'export async function getUser(id: string) {',
      '  const res = await fetch(`/api/users/${id}`);',
      '  if (!res.ok) throw new Error(`HTTP ${res.status}`);',
      '  return (await res.json()) as User;',
      '}'
    ),
    s(
      'total.ts',
      'const total = orders',
      '  .filter((o) => o.status === "paid")',
      '  .reduce((sum, o) => sum + o.amount, 0);'
    ),
    s('sleep.ts', 'export const sleep = (ms: number) =>', '  new Promise<void>((resolve) => setTimeout(resolve, ms));'),
    s(
      'useToggle.ts',
      'export function useToggle(initial = false) {',
      '  const [on, setOn] = useState(initial);',
      '  const toggle = () => setOn((v) => !v);',
      '  return [on, toggle] as const;',
      '}'
    ),
    s(
      'state.ts',
      'type State =',
      '  | { status: "loading" }',
      '  | { status: "ok"; data: User[] }',
      '  | { status: "error"; message: string };'
    ),
    s(
      'config.ts',
      'export const config = {',
      '  port: Number(process.env.PORT ?? 3000),',
      '  debug: process.env.NODE_ENV !== "production",',
      '} satisfies AppConfig;'
    ),
  ],
  bash: [
    s(
      'deploy.sh',
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'docker build -t app:latest .',
      'docker push registry.local/app:latest'
    ),
    s(
      'backup.sh',
      'for db in users orders billing; do',
      '  pg_dump "$db" | gzip > "backup/${db}.sql.gz"',
      'done'
    ),
    s(
      'wait.sh',
      'until curl -fsS http://localhost:8080/health; do',
      '  echo "waiting for api..."',
      '  sleep 2',
      'done'
    ),
    s('errors.sh', 'grep -E "ERROR|WARN" app.log \\', "  | awk '{print $3}' \\", '  | sort | uniq -c | sort -rn | head'),
    s('cleanup.sh', 'find /tmp -name "*.log" -mtime +7 -delete', 'du -sh /var/log/* | sort -h | tail -n 5'),
    s('env.sh', 'if [[ -z "${API_URL:-}" ]]; then', '  echo "API_URL is not set" >&2', '  exit 1', 'fi'),
    s(
      'ship.sh',
      'git switch -c feat/typing-game',
      'git add -A && git commit -m "feat: add code typer"',
      'git push -u origin HEAD'
    ),
  ],
  yaml: [
    s('ci.yml', 'on: [push]', 'jobs:', '  test:', '    runs-on: ubuntu-latest', '    steps:', '      - run: npm ci && npm test'),
    s('compose.yml', 'services:', '  db:', '    image: postgres:16', '    ports:', '      - "5432:5432"'),
    s('deployment.yml', 'apiVersion: apps/v1', 'kind: Deployment', 'metadata:', '  name: web', 'spec:', '  replicas: 3'),
    s('service.yml', 'kind: Service', 'spec:', '  selector:', '    app: web', '  ports:', '    - port: 80'),
    s(
      'dependabot.yml',
      'version: 2',
      'updates:',
      '  - package-ecosystem: npm',
      '    directory: "/"',
      '    schedule:',
      '      interval: weekly'
    ),
    s('probe.yml', 'livenessProbe:', '  httpGet:', '    path: /healthz', '    port: 8080', '  periodSeconds: 10'),
    s(
      'alerts.yml',
      '- alert: HighErrorRate',
      '  expr: rate(http_errors_total[5m]) > 0.05',
      '  for: 10m',
      '  labels:',
      '    severity: page'
    ),
  ],
};
