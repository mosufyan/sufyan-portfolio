/**
 * Request IDs, structured JSON logs, in-process metrics, optional Sentry + Slack.
 */
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface RequestLogContext {
  requestId: string;
  method: string;
  path: string;
  statusCode?: number;
  durationMs?: number;
  ip?: string;
  route?: string;
}

const metrics = {
  httpRequests: 0,
  httpErrors: 0,
  http4xx: 0,
  rateLimitDenials: 0,
  otpIssued: 0,
  otpVerified: 0,
  chatQuestions: 0,
  chatLiveStarts: 0,
  chatRagHits: 0,
  chatRagMisses: 0,
  chatLlmEnrichments: 0,
  aiFailovers: 0,
  voiceTurns: 0,
  voiceRealtimeSessions: 0,
  voiceRealtimeTranscripts: 0,
  ownerAssistantAsks: 0,
  ownerAssistantConfirms: 0,
  ownerAssistantCancels: 0,
  ownerAssistantVoiceTurns: 0,
  ownerAssistantRealtimeSessions: 0,
  cspReports: 0,
  clientErrors: 0,
  alertsDispatched: 0,
  sentryEvents: 0,
  slackEvents: 0,
  startedAtMs: Date.now(),
};

export type MetricName = keyof typeof metrics;

export function bumpMetric(name: MetricName, by = 1): void {
  if (name === 'startedAtMs') return;
  metrics[name] += by;
}

export function getObservabilitySnapshot() {
  return {
    ...metrics,
    uptimeSec: Math.floor((Date.now() - metrics.startedAtMs) / 1000),
    sentryConfigured: Boolean((process.env.SENTRY_DSN || '').trim()),
    slackWebhookConfigured: Boolean((process.env.SLACK_ALERT_WEBHOOK_URL || '').trim()),
    cspStrictStyles: (process.env.CSP_STRICT_STYLES || '').toLowerCase() === 'true',
  };
}

/**
 * Gate for GET /api/metrics.
 * Production requires a non-empty METRICS_TOKEN and Bearer auth only (no ?token=).
 * Dev remains open when token is unset.
 */
export function authorizeMetricsScrape(input: {
  tokenEnv: string | undefined;
  authHeader: string | undefined;
  nodeEnv: string | undefined;
  queryToken?: string | undefined;
}): { ok: true } | { ok: false; status: 401 } {
  const token = (input.tokenEnv || '').trim();
  const isProd = (input.nodeEnv || '').trim() === 'production';

  if (!token) {
    if (isProd) return { ok: false, status: 401 };
    return { ok: true };
  }

  const auth = typeof input.authHeader === 'string' ? input.authHeader : '';
  const presented = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (presented && presented === token) return { ok: true };
  return { ok: false, status: 401 };
}

/** Prometheus text exposition (process-local counters; multi-replica scrapes aggregate). */
export function formatPrometheusMetrics(extraLabels: Record<string, string> = {}): string {
  const snap = getObservabilitySnapshot();
  const labelParts = Object.entries(extraLabels)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}="${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  const labels = labelParts.length ? `{${labelParts.join(',')}}` : '';
  const lines: string[] = [
    '# HELP sufyan_portfolio_http_requests_total HTTP requests observed',
    '# TYPE sufyan_portfolio_http_requests_total counter',
    `sufyan_portfolio_http_requests_total${labels} ${snap.httpRequests}`,
    '# HELP sufyan_portfolio_http_errors_total HTTP 5xx responses',
    '# TYPE sufyan_portfolio_http_errors_total counter',
    `sufyan_portfolio_http_errors_total${labels} ${snap.httpErrors}`,
    '# HELP sufyan_portfolio_http_client_errors_total HTTP 4xx responses',
    '# TYPE sufyan_portfolio_http_client_errors_total counter',
    `sufyan_portfolio_http_client_errors_total${labels} ${snap.http4xx}`,
    '# HELP sufyan_portfolio_rate_limit_denials_total Rate-limit 429 responses',
    '# TYPE sufyan_portfolio_rate_limit_denials_total counter',
    `sufyan_portfolio_rate_limit_denials_total${labels} ${snap.rateLimitDenials}`,
    '# HELP sufyan_portfolio_otp_issued_total OTP challenges issued',
    '# TYPE sufyan_portfolio_otp_issued_total counter',
    `sufyan_portfolio_otp_issued_total${labels} ${snap.otpIssued}`,
    '# HELP sufyan_portfolio_otp_verified_total OTP challenges verified',
    '# TYPE sufyan_portfolio_otp_verified_total counter',
    `sufyan_portfolio_otp_verified_total${labels} ${snap.otpVerified}`,
    '# HELP sufyan_portfolio_chat_questions_total Portfolio chat questions',
    '# TYPE sufyan_portfolio_chat_questions_total counter',
    `sufyan_portfolio_chat_questions_total${labels} ${snap.chatQuestions}`,
    '# HELP sufyan_portfolio_chat_live_starts_total Live chat session starts',
    '# TYPE sufyan_portfolio_chat_live_starts_total counter',
    `sufyan_portfolio_chat_live_starts_total${labels} ${snap.chatLiveStarts}`,
    '# HELP sufyan_portfolio_chat_rag_hits_total Chat answers with retrieval hits',
    '# TYPE sufyan_portfolio_chat_rag_hits_total counter',
    `sufyan_portfolio_chat_rag_hits_total${labels} ${snap.chatRagHits}`,
    '# HELP sufyan_portfolio_chat_rag_misses_total Chat answers with weak/empty retrieval',
    '# TYPE sufyan_portfolio_chat_rag_misses_total counter',
    `sufyan_portfolio_chat_rag_misses_total${labels} ${snap.chatRagMisses}`,
    '# HELP sufyan_portfolio_chat_llm_enrichments_total AI enrichments applied',
    '# TYPE sufyan_portfolio_chat_llm_enrichments_total counter',
    `sufyan_portfolio_chat_llm_enrichments_total${labels} ${snap.chatLlmEnrichments}`,
    '# HELP sufyan_portfolio_ai_failovers_total AI provider failures that triggered failover',
    '# TYPE sufyan_portfolio_ai_failovers_total counter',
    `sufyan_portfolio_ai_failovers_total${labels} ${snap.aiFailovers}`,
    '# HELP sufyan_portfolio_voice_turns_total Voice PTT turns',
    '# TYPE sufyan_portfolio_voice_turns_total counter',
    `sufyan_portfolio_voice_turns_total${labels} ${snap.voiceTurns}`,
    '# HELP sufyan_portfolio_voice_realtime_sessions_total Live S2S session grants',
    '# TYPE sufyan_portfolio_voice_realtime_sessions_total counter',
    `sufyan_portfolio_voice_realtime_sessions_total${labels} ${snap.voiceRealtimeSessions}`,
    '# HELP sufyan_portfolio_voice_realtime_transcripts_total Live S2S captions persisted to chat sessions',
    '# TYPE sufyan_portfolio_voice_realtime_transcripts_total counter',
    `sufyan_portfolio_voice_realtime_transcripts_total${labels} ${snap.voiceRealtimeTranscripts}`,
    '# HELP sufyan_portfolio_owner_assistant_asks_total Owner assistant text asks',
    '# TYPE sufyan_portfolio_owner_assistant_asks_total counter',
    `sufyan_portfolio_owner_assistant_asks_total${labels} ${snap.ownerAssistantAsks}`,
    '# HELP sufyan_portfolio_owner_assistant_confirms_total Owner assistant confirmed writes',
    '# TYPE sufyan_portfolio_owner_assistant_confirms_total counter',
    `sufyan_portfolio_owner_assistant_confirms_total${labels} ${snap.ownerAssistantConfirms}`,
    '# HELP sufyan_portfolio_owner_assistant_cancels_total Owner assistant cancelled pending writes',
    '# TYPE sufyan_portfolio_owner_assistant_cancels_total counter',
    `sufyan_portfolio_owner_assistant_cancels_total${labels} ${snap.ownerAssistantCancels}`,
    '# HELP sufyan_portfolio_owner_assistant_voice_turns_total Owner assistant PTT turns',
    '# TYPE sufyan_portfolio_owner_assistant_voice_turns_total counter',
    `sufyan_portfolio_owner_assistant_voice_turns_total${labels} ${snap.ownerAssistantVoiceTurns}`,
    '# HELP sufyan_portfolio_owner_assistant_realtime_sessions_total Owner assistant Live S2S session grants',
    '# TYPE sufyan_portfolio_owner_assistant_realtime_sessions_total counter',
    `sufyan_portfolio_owner_assistant_realtime_sessions_total${labels} ${snap.ownerAssistantRealtimeSessions}`,
    '# HELP sufyan_portfolio_csp_reports_total CSP violation reports received',
    '# TYPE sufyan_portfolio_csp_reports_total counter',
    `sufyan_portfolio_csp_reports_total${labels} ${snap.cspReports}`,
    '# HELP sufyan_portfolio_client_errors_total Browser client_error beacons',
    '# TYPE sufyan_portfolio_client_errors_total counter',
    `sufyan_portfolio_client_errors_total${labels} ${snap.clientErrors}`,
    '# HELP sufyan_portfolio_alerts_dispatched_total Owner alerts dispatched',
    '# TYPE sufyan_portfolio_alerts_dispatched_total counter',
    `sufyan_portfolio_alerts_dispatched_total${labels} ${snap.alertsDispatched}`,
    '# HELP sufyan_portfolio_uptime_seconds Process uptime',
    '# TYPE sufyan_portfolio_uptime_seconds gauge',
    `sufyan_portfolio_uptime_seconds${labels} ${snap.uptimeSec}`,
  ];
  return `${lines.join('\n')}\n`;
}

export function structuredLog(
  level: LogLevel,
  message: string,
  fields: Record<string, unknown> = {}
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg: message,
    service: 'sufyan-portfolio',
    ...fields,
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId?: string;
  }
}

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming =
    (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].trim()) ||
    (typeof req.headers['cf-ray'] === 'string' && req.headers['cf-ray'].trim()) ||
    '';
  const requestId = (incoming.slice(0, 64) || crypto.randomBytes(8).toString('hex')).replace(
    /[^\w\-.:]/g,
    ''
  );
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const started = Date.now();
  bumpMetric('httpRequests');

  res.on('finish', () => {
    const durationMs = Date.now() - started;
    const statusCode = res.statusCode;
    if (statusCode >= 500) bumpMetric('httpErrors');
    if (statusCode >= 400 && statusCode < 500) bumpMetric('http4xx');
    if (statusCode === 429) bumpMetric('rateLimitDenials');

    const isApi = req.path.startsWith('/api/');
    const level: LogLevel = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
    if (isApi || statusCode >= 400) {
      structuredLog(level, 'http_request', {
        requestId,
        method: req.method,
        path: req.path.slice(0, 200),
        statusCode,
        durationMs,
        ip: typeof req.ip === 'string' ? req.ip.slice(0, 64) : undefined,
      });
    }
  });

  next();
}

/** Optional Sentry via envelope HTTP (no SDK dependency). */
export async function captureException(
  error: unknown,
  context: Record<string, unknown> = {}
): Promise<void> {
  const dsn = (process.env.SENTRY_DSN || '').trim();
  if (!dsn) return;

  try {
    const parsed = new URL(dsn);
    // DSN: https://<key>@<host>/<projectId>
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\//, '');
    if (!publicKey || !projectId) return;

    const ingestHost = parsed.host;
    const eventId = crypto.randomBytes(16).toString('hex');
    const err = error instanceof Error ? error : new Error(String(error));
    const payload = {
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'node',
      level: 'error',
      server_name: 'sufyan-portfolio',
      environment: process.env.NODE_ENV || 'development',
      message: err.message.slice(0, 500),
      exception: {
        values: [
          {
            type: err.name || 'Error',
            value: err.message.slice(0, 1000),
            stacktrace: err.stack
              ? {
                  frames: err.stack
                    .split('\n')
                    .slice(1, 12)
                    .map((line) => ({ filename: line.trim().slice(0, 260) })),
                }
              : undefined,
          },
        ],
      },
      tags: { service: 'sufyan-portfolio' },
      extra: context,
    };

    const url = `https://${ingestHost}/api/${projectId}/store/`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      bumpMetric('sentryEvents');
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    structuredLog('warn', 'sentry_capture_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function postSlackAlert(input: {
  title: string;
  detail: string;
  alertClass: string;
  requestId?: string;
}): Promise<boolean> {
  const webhook = (process.env.SLACK_ALERT_WEBHOOK_URL || '').trim();
  if (!webhook) return false;

  const color =
    input.alertClass === 'urgent' ? '#e11d48' : input.alertClass === 'warning' ? '#d97706' : '#64748b';
  const body = {
    text: `[${input.alertClass.toUpperCase()}] ${input.title}`,
    attachments: [
      {
        color,
        text: input.detail.slice(0, 2000),
        footer: input.requestId ? `requestId=${input.requestId}` : 'sufyan-portfolio',
        ts: Math.floor(Date.now() / 1000),
      },
    ],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        structuredLog('warn', 'slack_webhook_non_ok', { status: res.status });
        return false;
      }
      bumpMetric('slackEvents');
      return true;
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    structuredLog('warn', 'slack_webhook_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Boolean readiness map for agent/bot abuse controls (no secrets).
 * `cloudflareEdge` is request-derived when a headers object is supplied.
 */
export function evaluateBotProtection(options?: {
  cloudflareEdge?: boolean;
}): {
  uaBlocklist: true;
  honeypot: true;
  fetchMetadata: true;
  originAllowlist: true;
  robotsNoAi: true;
  turnstile: boolean;
  redisSharedLimits: boolean;
  adminSdkWrites: boolean;
  appCheck: boolean;
  sessionSecret: boolean;
  trustProxy: boolean;
  cloudflareEdge: boolean | null;
  cspStrictStyles: boolean;
  metricsExport: true;
} {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    uaBlocklist: true,
    honeypot: true,
    fetchMetadata: true,
    originAllowlist: true,
    robotsNoAi: true,
    turnstile: Boolean(
      (process.env.TURNSTILE_SECRET_KEY || '').trim() &&
        ((process.env.VITE_TURNSTILE_SITE_KEY || '').trim() ||
          (process.env.TURNSTILE_SITE_KEY || '').trim())
    ),
    redisSharedLimits: Boolean(
      (process.env.UPSTASH_REDIS_REST_URL || '').trim() &&
        (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
    ),
    adminSdkWrites: Boolean(
      (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim() ||
        (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim()
    ),
    appCheck: Boolean(
      (process.env.VITE_RECAPTCHA_SITE_KEY || '').trim() ||
        (process.env.RECAPTCHA_SITE_KEY || '').trim()
    ),
    sessionSecret: Boolean(process.env.SESSION_SECRET?.trim()),
    trustProxy: !isProd || process.env.TRUST_PROXY !== '0',
    cloudflareEdge:
      typeof options?.cloudflareEdge === 'boolean' ? options.cloudflareEdge : null,
    cspStrictStyles: (process.env.CSP_STRICT_STYLES || '').toLowerCase() === 'true',
    metricsExport: true,
  };
}

export function evaluateGoldPathHardening(): {
  score: number;
  max: number;
  items: Array<{ id: string; ok: boolean; label: string }>;
  productionReady: boolean;
} {
  const isProd = process.env.NODE_ENV === 'production';
  const items = [
    {
      id: 'session_secret',
      ok: Boolean(process.env.SESSION_SECRET?.trim()),
      label: 'SESSION_SECRET explicitly set',
    },
    {
      id: 'turnstile',
      ok: Boolean(
        (process.env.TURNSTILE_SECRET_KEY || '').trim() &&
          ((process.env.VITE_TURNSTILE_SITE_KEY || '').trim() ||
            (process.env.TURNSTILE_SITE_KEY || '').trim())
      ),
      label: 'Cloudflare Turnstile configured',
    },
    {
      id: 'redis',
      ok: Boolean(
        (process.env.UPSTASH_REDIS_REST_URL || '').trim() &&
          (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
      ),
      label: 'Upstash Redis configured',
    },
    {
      id: 'admin_sdk',
      ok: Boolean(
        (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim() ||
          (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim()
      ),
      label: 'Firebase Admin SDK configured',
    },
    {
      id: 'mail',
      ok: Boolean(
        (process.env.RESEND_API_KEY || '').trim() ||
          ((process.env.GMAIL_USER || '').trim() && (process.env.GMAIL_APP_PASSWORD || '').trim()) ||
          ((process.env.SMTP_HOST || '').trim() && (process.env.SMTP_USER || '').trim())
      ),
      label: 'Outbound email transport configured',
    },
    {
      id: 'sentry',
      ok: Boolean((process.env.SENTRY_DSN || '').trim()),
      label: 'Sentry DSN configured',
    },
    {
      id: 'slack',
      ok: Boolean((process.env.SLACK_ALERT_WEBHOOK_URL || '').trim()),
      label: 'Slack alert webhook configured',
    },
    {
      id: 'trust_proxy',
      ok: !isProd || process.env.TRUST_PROXY !== '0',
      label: 'Trust proxy enabled for production edge',
    },
    {
      id: 'app_check',
      ok: Boolean(
        (process.env.VITE_RECAPTCHA_SITE_KEY || '').trim() ||
          (process.env.RECAPTCHA_SITE_KEY || '').trim()
      ),
      label: 'Firebase App Check site key configured',
    },
    {
      id: 'csp_report',
      ok: true,
      label: 'CSP report endpoint + metrics counters',
    },
  ];
  const okCount = items.filter((i) => i.ok).length;
  const strict = (process.env.STRICT_PROD_HARDENING || '').toLowerCase() === 'true';
  return {
    score: okCount,
    max: items.length,
    items,
    productionReady: !strict || !isProd || okCount === items.length,
  };
}
