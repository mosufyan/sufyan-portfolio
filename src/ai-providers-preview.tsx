/**
 * Dev-only preview (ai-providers-preview.html, not part of the production build): the real
 * Owner Console "AI providers" panel against a fake API, so no sign-in or API key is needed.
 *
 * Query: ?state=credits|nokey|error
 */
import { createRoot } from 'react-dom/client';
import AiProvidersPanel from './components/AiProvidersPanel';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import { sanitizeAiProviderConfig, defaultAiProviderConfig, type AiProvidersView } from './utils/aiProviders';
import './index.css';
import './theme/lightTheme.css';
import './theme/accentThemes.css';

const state = new URLSearchParams(window.location.search).get('state');
const now = Date.now();
let view: AiProvidersView = {
  config: defaultAiProviderConfig(),
  providers: [
    state === 'credits'
      ? { id: 'grok', keySet: true, state: 'paused', reason: 'credits', pausedUntilMs: now + 900_000 }
      : { id: 'grok', keySet: true, state: 'ok', lastOkAtMs: now },
    state === 'nokey'
      ? { id: 'claude', keySet: false, state: 'no_key' }
      : { id: 'claude', keySet: true, state: 'ok', lastOkAtMs: now },
  ],
  lastSwitch:
    state === 'credits'
      ? { from: 'grok', to: 'claude', reason: 'credits', task: 'visitorChat', atMs: now - 60_000 }
      : null,
  backupUsedToday: state === 'credits' ? 12 : 0,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.includes('/api/owner/ai-providers')) return realFetch(input, init);
  if (state === 'error') return json({ error: 'Unable to load AI provider settings.' }, 500);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/test')) {
    const failing = view.providers.find((p) => p.id === body.provider && p.state !== 'ok');
    return json({
      result: failing
        ? { ok: false, kind: failing.reason ?? 'not_configured', latencyMs: 120 }
        : { ok: true, model: `${body.provider}-preview`, latencyMs: 840 },
      providers: view.providers,
    });
  }
  if (init?.method === 'POST') view = { ...view, config: sanitizeAiProviderConfig(body.config) };
  return json({ ...view, durable: true });
};

function Preview() {
  const { isLight } = useTheme();
  return (
    <main className="site-theme min-h-screen p-3">
      <h1 className={`mx-auto max-w-3xl py-3 text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-white'}`}>
        AI providers preview (fake data)
      </h1>
      <div className="mx-auto max-w-3xl">
        <AiProvidersPanel isLight={isLight} />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <Preview />
  </ThemeProvider>
);
