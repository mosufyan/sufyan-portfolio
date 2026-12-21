import { test, expect } from './fixtures';

const origin = () => test.info().project.use.baseURL as string;

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Server checks do not depend on screen size.');
});

test('every owner endpoint refuses signed-out and forged requests', async ({ request }) => {
  for (const path of [
    'assistant/ask',
    'assistant/confirm',
    'chat/close',
    'chat/delete',
    'chat/reply',
    'digest-email',
    'policy-sync',
    'presence',
    'reply-message',
  ]) {
    for (const extra of [{}, { Authorization: 'Bearer forged.token.value' }] as Record<string, string>[]) {
      const response = await request.post(`/api/owner/${path}`, {
        data: {},
        headers: { Origin: origin(), ...extra },
      });
      expect(response.status(), path).toBe(401);
    }
  }
  for (const path of ['owner/chat/sessions', 'owner/telemetry', 'owner/ai-providers', 'metrics']) {
    expect((await request.get(`/api/${path}`)).status(), path).toBe(401);
  }
});

test('other websites cannot post forms or read responses', async ({ request }) => {
  const headers = { Origin: 'https://evil.example' };
  expect((await request.post('/api/contact', { data: {}, headers })).status()).toBe(403);
  const status = await request.get('/api/status', { headers });
  expect(status.headers()['access-control-allow-origin']).toBeUndefined();
});

test('private files are never served', async ({ request }) => {
  for (const path of ['.env', '.git/config', 'package.json', 'firestore.rules', 'server.ts']) {
    const response = await request.get(`/${path}`);
    expect(response.status(), path).toBe(404);
    expect((await response.text()).toLowerCase(), path).not.toContain('<!doctype html');
  }
  const home = await request.get('/');
  expect(home.status()).toBe(200);
  expect((await home.text()).toLowerCase()).toContain('<!doctype html');
});

test('no server API key is in the code sent to visitors', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const scripts = [...new Set([...html.matchAll(/\/assets\/[^"]+\.js/g)].map((m) => m[0]))];
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) {
    const code = await (await request.get(script)).text();
    expect(code, script).not.toMatch(
      /sk-ant-[\w-]{10}|xai-\w{20}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}/
    );
  }
});
