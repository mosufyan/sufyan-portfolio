import { useEffect, useState, type KeyboardEvent } from 'react';
import { AlertTriangle, Check, Loader2, RefreshCw, Workflow } from 'lucide-react';
import {
  AI_CONFIG_LIMITS,
  AI_DEFAULT_MODELS,
  AI_DEFAULT_TIMEOUT_SEC,
  AI_FAILURE_LABELS,
  AI_MODEL_SUGGESTIONS,
  AI_PROVIDER_IDS,
  AI_PROVIDER_LABELS,
  AI_TASK_IDS,
  AI_TASK_LABELS,
  type AiFailureKind,
  type AiProviderConfig,
  type AiProviderId,
  type AiProvidersView,
  type AiProviderStatus,
  type AiTaskConfig,
  type AiTaskId,
} from '../utils/aiProviders';

const ENDPOINT = '/api/owner/ai-providers';

const TASK_HINTS: Record<AiTaskId, string> = {
  visitorChat: 'Rewords answers the site has already found. A small, fast model is enough.',
  ownerAssistant: 'Uses tools and proposes changes. Pick a strong model.',
  siteTranslation: 'Translates site content into the enabled languages.',
};

type TestResult = {
  ok: boolean;
  model?: string;
  kind?: AiFailureKind | 'not_configured';
  latencyMs: number;
};

async function callApi<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || 'Unable to reach the AI provider settings.');
  return json;
}

function time(ms: number): string {
  return new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function statusText(p: AiProviderStatus): string {
  switch (p.state) {
    case 'ok':
      return 'Working';
    case 'paused':
      return `${p.reason ? AI_FAILURE_LABELS[p.reason] : 'Paused'}. Retried after ${
        p.pausedUntilMs ? time(p.pausedUntilMs) : 'a short pause'
      }`;
    case 'no_key':
      return `No API key on the server (${p.id === 'grok' ? 'GROK_API_KEY' : 'ANTHROPIC_API_KEY'})`;
    case 'off':
      return 'Switched off below';
    default:
      return p.reason ? `Last call failed: ${AI_FAILURE_LABELS[p.reason]}` : 'Not used yet. Run a test to check it';
  }
}

/**
 * Owner control for written AI replies: which provider answers first, automatic failover, and the
 * model per assistant. Saved through its own endpoint, separately from the Site Controls form.
 */
export default function AiProvidersPanel({ isLight }: { isLight: boolean }) {
  const [view, setView] = useState<AiProvidersView | null>(null);
  const [draft, setDraft] = useState<AiProviderConfig | null>(null);
  const [busy, setBusy] = useState<'load' | 'save' | string>('load');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [tests, setTests] = useState<Record<string, TestResult>>({});

  const rowCard = isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800/80 bg-[#070b14]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';
  const inputCls = isLight
    ? 'border-slate-300 bg-white text-slate-900 placeholder-slate-500 focus:border-sky-500'
    : 'border-slate-700 bg-[#070b14] text-slate-100 placeholder-slate-400 focus:border-cyan-500';
  const buttonCls = isLight
    ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
    : 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800';
  const okCls = isLight ? 'text-emerald-700' : 'text-emerald-300';
  const badCls = isLight ? 'text-rose-700' : 'text-rose-300';
  const fieldCls = `w-full rounded-lg border px-3 py-2 text-xs focus:outline-none ${inputCls}`;
  const labelCls = `block text-[10px] font-mono uppercase mb-1 ${mutedCls}`;

  const load = async () => {
    setBusy('load');
    setMessage(null);
    try {
      const next = await callApi<AiProvidersView>(ENDPOINT);
      setView(next);
      setDraft(next.config);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Unable to load.' });
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!draft || busy) return;
    setBusy('save');
    setMessage(null);
    try {
      const next = await callApi<AiProvidersView & { durable: boolean }>(ENDPOINT, { config: draft });
      setView(next);
      setDraft(next.config);
      setMessage({
        ok: true,
        text: next.durable
          ? 'AI provider settings saved. Other server instances pick them up within 30 seconds.'
          : 'Applied, but only until this server restarts: no database is connected here.',
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Unable to save.' });
    } finally {
      setBusy('');
    }
  };

  const runTest = async (provider: AiProviderId, task: AiTaskId) => {
    if (!draft || busy) return;
    const key = `${provider}:${task}`;
    setBusy(key);
    setMessage(null);
    try {
      const { result, providers } = await callApi<{ result: TestResult; providers: AiProviderStatus[] }>(
        `${ENDPOINT}/test`,
        { provider, task, config: draft }
      );
      setTests((prev) => ({ ...prev, [key]: result }));
      setView((prev) => (prev ? { ...prev, providers } : prev));
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Unable to test.' });
    } finally {
      setBusy('');
    }
  };

  const setTask = (task: AiTaskId, patch: Partial<AiTaskConfig>) =>
    setDraft((prev) =>
      prev ? { ...prev, tasks: { ...prev.tasks, [task]: { ...prev.tasks[task], ...patch } } } : prev
    );

  // This panel sits inside the Site Controls form: Enter must save this panel, not that form.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      if (event.target.type !== 'checkbox') void save();
    }
  };

  const dirty = Boolean(view && draft && JSON.stringify(view.config) !== JSON.stringify(draft));
  const noBackup =
    draft?.failover && view?.providers.some((p) => !p.keySet || (p.id === 'claude' && !draft.claudeEnabled));

  return (
    <section
      aria-labelledby="ai-providers-title"
      data-testid="ai-providers-panel"
      onKeyDown={onKeyDown}
      className={`rounded-xl border p-3.5 space-y-3 ${rowCard}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 id="ai-providers-title" className={`flex items-center gap-1.5 text-xs font-semibold ${titleCls}`}>
            <Workflow className="w-3.5 h-3.5" aria-hidden="true" />
            AI providers &amp; failover
          </h4>
          <p className={`mt-1 text-[11px] leading-relaxed ${mutedCls}`}>
            If the first provider runs out of credits, times out or fails, the other one answers. Covers
            written replies only: voice input, spoken replies and live voice always use Grok.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={Boolean(busy)}
          aria-label="Reload AI provider status"
          title="Reload (discards unsaved changes here)"
          className={`shrink-0 rounded-lg border p-2 disabled:opacity-60 ${buttonCls}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy === 'load' ? 'animate-spin' : ''}`} aria-hidden="true" />
        </button>
      </div>

      {view && draft && (
        <>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {view.providers.map((p) => (
              <li key={p.id} className={`rounded-lg border px-3 py-2 ${rowCard}`}>
                <div className={`text-xs font-medium ${titleCls}`}>{AI_PROVIDER_LABELS[p.id]}</div>
                <div
                  className={`text-[11px] ${p.state === 'ok' ? okCls : p.state === 'paused' ? badCls : mutedCls}`}
                >
                  {statusText(p)}
                </div>
              </li>
            ))}
          </ul>

          <p className={`text-[11px] ${mutedCls}`}>
            {view.lastSwitch
              ? `Last failover: ${AI_PROVIDER_LABELS[view.lastSwitch.from]} → ${
                  view.lastSwitch.to ? AI_PROVIDER_LABELS[view.lastSwitch.to] : 'no provider available'
                }, ${AI_TASK_LABELS[view.lastSwitch.task]}, ${time(view.lastSwitch.atMs)} (${
                  AI_FAILURE_LABELS[view.lastSwitch.reason]
                }).`
              : 'No failover recorded yet.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer ${rowCard}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={draft.failover}
                onChange={(e) => setDraft({ ...draft, failover: e.target.checked })}
              />
              <span>
                <span className={`block font-medium ${titleCls}`}>Automatic failover</span>
                <span className={`block text-[11px] ${mutedCls}`}>Use the other provider when the first one fails.</span>
              </span>
            </label>
            <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs cursor-pointer ${rowCard}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={draft.claudeEnabled}
                onChange={(e) => setDraft({ ...draft, claudeEnabled: e.target.checked })}
              />
              <span>
                <span className={`block font-medium ${titleCls}`}>Allow Claude</span>
                <span className={`block text-[11px] ${mutedCls}`}>
                  Chat text may be sent to Anthropic. Off means Grok only.
                </span>
              </span>
            </label>
          </div>

          {noBackup && (
            <p className={`flex items-start gap-1.5 text-[11px] ${isLight ? 'text-amber-800' : 'text-amber-200'}`}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Failover is on, but only one provider can be used, so there is no backup right now.
            </p>
          )}

          {AI_TASK_IDS.map((task) => {
            const t = draft.tasks[task];
            return (
              <fieldset key={task} className={`rounded-lg border p-3 ${rowCard}`}>
                <legend className={`px-1 text-xs font-medium ${titleCls}`}>{AI_TASK_LABELS[task]}</legend>
                <p className={`mb-2 text-[11px] ${mutedCls}`}>{TASK_HINTS[task]}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label>
                    <span className={labelCls}>Answers first</span>
                    <select
                      value={t.primary}
                      onChange={(e) => setTask(task, { primary: e.target.value as AiProviderId })}
                      className={fieldCls}
                    >
                      {AI_PROVIDER_IDS.map((id) => (
                        <option key={id} value={id}>
                          {AI_PROVIDER_LABELS[id]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className={labelCls}>Timeout per provider (seconds)</span>
                    <input
                      type="number"
                      min={AI_CONFIG_LIMITS.timeoutSecMin}
                      max={AI_CONFIG_LIMITS.timeoutSecMax}
                      value={t.timeoutSec || ''}
                      placeholder={`empty → ${AI_DEFAULT_TIMEOUT_SEC[task]}`}
                      onChange={(e) => setTask(task, { timeoutSec: Number(e.target.value) || 0 })}
                      className={fieldCls}
                    />
                  </label>
                  {AI_PROVIDER_IDS.map((provider) => {
                    const field = provider === 'grok' ? 'grokModel' : 'claudeModel';
                    const id = `ai-model-${task}-${provider}`;
                    const key = `${provider}:${task}`;
                    const result = tests[key];
                    return (
                      <div key={provider}>
                        <label htmlFor={id} className={labelCls}>
                          {provider === 'grok' ? 'Grok' : 'Claude'} model
                        </label>
                        <div className="flex gap-2">
                          <input
                            id={id}
                            type="text"
                            list={`ai-models-${provider}`}
                            maxLength={AI_CONFIG_LIMITS.modelMaxLength}
                            value={t[field]}
                            placeholder={`empty → ${AI_DEFAULT_MODELS[task][provider]}`}
                            onChange={(e) => setTask(task, { [field]: e.target.value })}
                            className={`min-w-0 ${fieldCls}`}
                          />
                          <button
                            type="button"
                            onClick={() => void runTest(provider, task)}
                            disabled={Boolean(busy)}
                            aria-label={`Test ${provider === 'grok' ? 'Grok' : 'Claude'} for ${AI_TASK_LABELS[task]}`}
                            className={`shrink-0 rounded-lg border px-3 text-xs disabled:opacity-60 ${buttonCls}`}
                          >
                            {busy === key ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : 'Test'}
                          </button>
                        </div>
                        <p role="status" className={`mt-1 text-[11px] ${result?.ok ? okCls : badCls}`}>
                          {result &&
                            (result.ok
                              ? `${result.model} replied in ${(result.latencyMs / 1000).toFixed(1)} s`
                              : !result.kind || result.kind === 'not_configured'
                                ? 'No API key on the server'
                                : AI_FAILURE_LABELS[result.kind])}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          {AI_PROVIDER_IDS.map((provider) => (
            <datalist key={provider} id={`ai-models-${provider}`}>
              {AI_MODEL_SUGGESTIONS[provider].map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
          ))}

          <label className="block">
            <span className={labelCls}>Backup answers per day, visitor chat ({view.backupUsedToday} used today)</span>
            <input
              type="number"
              min={AI_CONFIG_LIMITS.backupDailyCapMin}
              max={AI_CONFIG_LIMITS.backupDailyCapMax}
              value={draft.backupDailyCap || ''}
              onChange={(e) => setDraft({ ...draft, backupDailyCap: Number(e.target.value) })}
              className={fieldCls}
            />
            <span className={`mt-1 block text-[11px] ${mutedCls}`}>
              Limits what public chat can spend on the backup. Past it, visitors get the built-in answers.
            </span>
          </label>
        </>
      )}

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`flex items-start gap-1.5 text-[11px] ${message.ok ? okCls : badCls}`}
        >
          {message.ok ? (
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          {message.text}
        </p>
      )}

      {draft && (
        <div className="flex items-center justify-end gap-3">
          {dirty && <span className={`text-[11px] ${mutedCls}`}>Unsaved changes</span>}
          <button
            type="button"
            onClick={() => void save()}
            disabled={Boolean(busy) || !dirty}
            className={`rounded-lg border px-4 py-2 text-xs font-medium disabled:opacity-60 ${buttonCls}`}
          >
            {busy === 'save' ? 'Saving…' : 'Save AI providers'}
          </button>
        </div>
      )}
    </section>
  );
}
