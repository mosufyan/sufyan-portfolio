import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_FIELD_LENGTHS,
  applySecurityHeaders,
  buildContentSecurityPolicy,
  buildContentSecurityPolicyReportOnly,
  createRateLimitBucket,
  escapeHtml,
  isAiStudioPreviewHost,
  isSpaDocumentPath,
  isAllowedRequestOrigin,
  isBlockedBotUserAgent,
  isCloudflareEdgeProxied,
  isCspStrictStylesEnabled,
  isDisallowedFetchSite,
  isFormSubmitFallbackAllowed,
  isHoneypotTriggered,
  isRateLimited,
  isValidEmailAddress,
  isValidPhoneNumber,
  rateLimitRetryAfterSeconds,
  resolveAllowedOrigins,
  resolveSafeBaseUrl,
  sanitizeDisplayName,
  sanitizeHeaderValue,
  securityRequestHost,
  shouldAllowPreviewIframe,
  shouldChallengeAnonymousChatWithTurnstile,
  verifyTurnstileToken,
} from './security';

describe('sanitizeHeaderValue / sanitizeDisplayName', () => {
  it('strips CR/LF and control chars to block header injection', () => {
    expect(sanitizeHeaderValue('hello\r\nBcc: evil@x.com')).toBe('hello Bcc: evil@x.com');
    expect(sanitizeDisplayName('Alice "Admin" <root>')).toBe('Alice Admin root');
  });
});

describe('escapeHtml', () => {
  it('escapes HTML special characters for email templates', () => {
    expect(escapeHtml(`<script>alert("x")</script>&'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;'
    );
  });
});

describe('isValidEmailAddress', () => {
  it('accepts normal addresses', () => {
    expect(isValidEmailAddress('sufyan.net@gmail.com')).toBe(true);
    expect(isValidEmailAddress('a.b+tag@example.co.uk')).toBe(true);
  });

  it('rejects delimiter / control abuse', () => {
    expect(isValidEmailAddress('a@b.com?cc=evil')).toBe(false);
    expect(isValidEmailAddress('a@b.com#frag')).toBe(false);
    expect(isValidEmailAddress('not-an-email')).toBe(false);
    expect(isValidEmailAddress('a@b')).toBe(false);
    expect(isValidEmailAddress('a b@c.com')).toBe(false);
  });
});

describe('isValidPhoneNumber', () => {
  it('allows empty and valid numbers', () => {
    expect(isValidPhoneNumber('')).toBe(true);
    expect(isValidPhoneNumber('+1 (408) 555-1212')).toBe(true);
  });

  it('rejects short or illegal phones', () => {
    expect(isValidPhoneNumber('123')).toBe(false);
    expect(isValidPhoneNumber('abc-defg-hijk')).toBe(false);
  });
});

describe('honeypot', () => {
  it('triggers only when website field is non-empty', () => {
    expect(isHoneypotTriggered('')).toBe(false);
    expect(isHoneypotTriggered('   ')).toBe(false);
    expect(isHoneypotTriggered('http://spam')).toBe(true);
    expect(isHoneypotTriggered(undefined)).toBe(false);
  });
});

describe('rate limiting', () => {
  it('allows up to max requests then blocks', () => {
    const bucket = createRateLimitBucket();
    const now = 1_000_000;
    for (let i = 0; i < 15; i++) {
      expect(isRateLimited('1.2.3.4', bucket, { maxRequests: 15, now })).toBe(false);
    }
    expect(isRateLimited('1.2.3.4', bucket, { maxRequests: 15, now })).toBe(true);
    expect(rateLimitRetryAfterSeconds('1.2.3.4', bucket, now)).toBeGreaterThan(0);
  });

  it('resets after the window', () => {
    const bucket = createRateLimitBucket();
    const now = 1_000_000;
    expect(isRateLimited('9.9.9.9', bucket, { maxRequests: 1, windowMs: 1000, now })).toBe(false);
    expect(isRateLimited('9.9.9.9', bucket, { maxRequests: 1, windowMs: 1000, now })).toBe(true);
    expect(isRateLimited('9.9.9.9', bucket, { maxRequests: 1, windowMs: 1000, now: now + 1001 })).toBe(false);
  });
});

describe('CSP / headers', () => {
  it('allows Google Fonts, Turnstile, and Firebase in production CSP', () => {
    const csp = buildContentSecurityPolicy(false);
    expect(csp).toContain('fonts.googleapis.com');
    expect(csp).toContain('fonts.gstatic.com');
    expect(csp).toContain('challenges.cloudflare.com');
    expect(csp).toContain('*.googleapis.com');
    expect(csp).toContain('*.firebaseapp.com');
    expect(csp).toContain('firebaseappcheck.googleapis.com');
    expect(csp).toContain('recaptcha');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toMatch(/script-src 'self' 'sha256-[^']+'/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("'sha256-pCrfXYNocevuZblZ4epGE4LhCUUnOvgj+20PK/yK3Bs='");
  });

  it('lets reCAPTCHA connect in both production policies, limited to its own path', () => {
    for (const csp of [
      buildContentSecurityPolicy(false),
      buildContentSecurityPolicyReportOnly(false),
    ]) {
      const connectSrc = csp.split('; ').find((d) => d.startsWith('connect-src '))!.split(' ');
      expect(connectSrc).toContain('https://www.google.com/recaptcha/');
      expect(connectSrc).not.toContain('https://www.google.com');
      expect(connectSrc).not.toContain('https://*.google.com');
    }
  });

  it('allows Grok live S2S WebSocket in production connect-src', () => {
    const csp = buildContentSecurityPolicy(false);
    // Browser opens wss://api.x.ai/v1/realtime with an ephemeral client secret.
    // Dev CSP allows broad ws:/wss:; prod must allow this host explicitly.
    expect(csp).toMatch(/connect-src[^;]*wss:\/\/api\.x\.ai/);
    expect(csp).not.toMatch(/connect-src[^;]*\bws:/);
  });

  it('applies core security headers', () => {
    const headers: Record<string, string> = {};
    applySecurityHeaders((k, v) => {
      headers[k] = v;
    }, { isDev: false, isHttps: true });
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin-allow-popups');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Strict-Transport-Security']).toContain('max-age=31536000');
    expect(headers['Content-Security-Policy']).toContain("default-src 'self'");
    expect(headers['Content-Security-Policy']).toContain("media-src 'self' data: blob:");
    expect(headers['Content-Security-Policy']).toContain('report-uri /api/csp-report');
    expect(headers['Content-Security-Policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(headers['Content-Security-Policy-Report-Only']).toContain("script-src 'self'");
    expect(headers['Content-Security-Policy-Report-Only']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it('keeps Vite-friendly CSP in development (no script hash so unsafe-inline works)', () => {
    const csp = buildContentSecurityPolicy(true);
    expect(csp).toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toMatch(/script-src[^;]*'unsafe-eval'/);
    expect(csp).not.toMatch(/script-src[^;]*'sha256-/);
  });

  it('defaults to compatible style-src (unsafe-inline) so React/Motion cannot blank the page', () => {
    expect(isCspStrictStylesEnabled({})).toBe(false);
    expect(isCspStrictStylesEnabled({ CSP_STRICT_STYLES: 'false' })).toBe(false);
    const csp = buildContentSecurityPolicy(false, {}, {});
    expect(csp).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
    expect(csp).not.toContain('style-src-elem');
    expect(csp).not.toContain('style-src-attr');
  });

  it('CSP_STRICT_STYLES splits style-src-elem / style-src-attr (attrs still allowed)', () => {
    expect(isCspStrictStylesEnabled({ CSP_STRICT_STYLES: 'true' })).toBe(true);
    expect(isCspStrictStylesEnabled({ CSP_STRICT_STYLES: '1' })).toBe(true);
    const csp = buildContentSecurityPolicy(false, {}, { CSP_STRICT_STYLES: 'true' });
    expect(csp).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(csp).toContain("style-src-elem 'self' https://fonts.googleapis.com");
    expect(csp).toContain("style-src-attr 'unsafe-inline'");
    // Blanket style-src must not keep unsafe-inline when the attr/elem split is active.
    expect(csp).not.toContain("style-src 'self' 'unsafe-inline'");
  });

  it('report-only strips style unsafe-inline and surfaces elem/attr directives for telemetry', () => {
    const reportOnly = buildContentSecurityPolicyReportOnly(false, {}, {});
    expect(reportOnly).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(reportOnly).toContain("style-src-elem 'self' https://fonts.googleapis.com");
    expect(reportOnly).toContain("style-src-attr 'none'");
    expect(reportOnly).not.toMatch(/style-src[^;]*'unsafe-inline'/);
    expect(reportOnly).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    // Prod report-only still allows the hashed theme boot script.
    expect(reportOnly).toContain("'sha256-pCrfXYNocevuZblZ4epGE4LhCUUnOvgj+20PK/yK3Bs='");
  });

  it('applySecurityHeaders honors CSP_STRICT_STYLES kill switch via env', () => {
    const prev = process.env.CSP_STRICT_STYLES;
    process.env.CSP_STRICT_STYLES = 'true';
    try {
      const headers: Record<string, string> = {};
      applySecurityHeaders((k, v) => {
        headers[k] = v;
      }, { isDev: false, isHttps: true });
      expect(headers['Content-Security-Policy']).toContain("style-src-attr 'unsafe-inline'");
      expect(headers['Content-Security-Policy']).toContain('style-src-elem');
      expect(headers['Content-Security-Policy-Report-Only']).toContain("style-src-attr 'none'");
    } finally {
      if (prev === undefined) delete process.env.CSP_STRICT_STYLES;
      else process.env.CSP_STRICT_STYLES = prev;
    }
  });

  it('allows AI Studio preview iframe in dev or on ais-dev/ais-pre hosts while staying strict for custom domain and generic Cloud Run hosts', () => {
    expect(isAiStudioPreviewHost('ais-dev-abc-123.us-west2.run.app')).toBe(true);
    expect(isAiStudioPreviewHost('ais-pre-abc.us-west2.run.app')).toBe(true);
    expect(isAiStudioPreviewHost('sufyan-portfolio-abc123-uc.a.run.app')).toBe(false);
    expect(isAiStudioPreviewHost('www.mohammedsufyan.com')).toBe(false);
    expect(securityRequestHost('www.mohammedsufyan.com')).toBe('www.mohammedsufyan.com');
    expect(securityRequestHost(['ais-dev-abc.us-west2.run.app', 'evil.example'])).toBe(
      'ais-dev-abc.us-west2.run.app'
    );
    expect(isSpaDocumentPath('/')).toBe(true);
    expect(isSpaDocumentPath('/index.html')).toBe(true);
    expect(isSpaDocumentPath('/.env')).toBe(false);
    expect(isSpaDocumentPath('/server.ts')).toBe(false);
    expect(shouldAllowPreviewIframe({ isDev: true, host: 'localhost:3000' }, {})).toBe(true);
    expect(shouldAllowPreviewIframe({ isDev: false, host: 'ais-pre-abc.us-west2.run.app' }, {})).toBe(true);
    expect(shouldAllowPreviewIframe({ isDev: false, host: 'sufyan-portfolio-abc123-uc.a.run.app' }, {})).toBe(false);
    expect(shouldAllowPreviewIframe({ isDev: false, host: 'www.mohammedsufyan.com' }, {})).toBe(false);

    const headers: Record<string, string> = {};
    applySecurityHeaders((k, v) => {
      headers[k] = v;
    }, { isDev: true, isHttps: true, allowPreviewIframe: true });
    expect(headers['X-Frame-Options']).toBeUndefined();
    expect(headers['Content-Security-Policy']).toContain('https://aistudio.google.com');
    expect(headers['Content-Security-Policy']).not.toContain("frame-ancestors 'none'");
  });
});

describe('origin allowlist', () => {
  it('allows missing origin in non-production and matching hosts', () => {
    const allowed = resolveAllowedOrigins('https://www.mohammedsufyan.com', 3000);
    expect(isAllowedRequestOrigin(undefined, allowed, { requireOrigin: false })).toBe(true);
    expect(isAllowedRequestOrigin(undefined, allowed, { requireOrigin: true })).toBe(false);
    expect(isAllowedRequestOrigin('https://www.mohammedsufyan.com/contact', allowed)).toBe(true);
    expect(isAllowedRequestOrigin('https://evil.example', allowed)).toBe(false);
  });
});

describe('FormSubmit gate', () => {
  it('requires explicit opt-in in every environment', () => {
    expect(isFormSubmitFallbackAllowed({ NODE_ENV: 'production' })).toBe(false);
    expect(
      isFormSubmitFallbackAllowed({ NODE_ENV: 'production', ALLOW_FORMSUBMIT_FALLBACK: 'true' })
    ).toBe(true);
    expect(isFormSubmitFallbackAllowed({ NODE_ENV: 'development' })).toBe(false);
  });
});

describe('Turnstile verify', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('skips when secret is not configured outside production', async () => {
    await expect(
      verifyTurnstileToken(undefined, undefined, undefined, { failOpenWithoutSecret: true })
    ).resolves.toEqual({
      ok: true,
      skipped: true,
    });
  });

  it('fails closed when secret is missing in production mode', async () => {
    await expect(
      verifyTurnstileToken(undefined, undefined, undefined, { failOpenWithoutSecret: false })
    ).resolves.toEqual({
      ok: false,
      skipped: false,
      error: 'Bot verification is not configured. Please try again later.',
    });
  });

  it('rejects empty token when secret is set', async () => {
    const result = await verifyTurnstileToken('', 'secret');
    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(false);
  });

  it('accepts successful siteverify response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        json: async () => ({ success: true }),
      })
    );
    const result = await verifyTurnstileToken('token-value-ok', 'secret');
    expect(result).toEqual({ ok: true, skipped: false });
  });
});

describe('field length constants', () => {
  it('keeps message cap large enough for portfolio inquiries', () => {
    expect(MAX_FIELD_LENGTHS.message).toBeGreaterThanOrEqual(2000);
    expect(MAX_FIELD_LENGTHS.email).toBe(254);
  });
});

describe('anti-bot & fetch-metadata hardening', () => {
  it('blocks known AI scrapers and vulnerability scanners unconditionally', () => {
    expect(isBlockedBotUserAgent('Mozilla/5.0 (compatible; GPTBot/1.0)')).toBe(true);
    expect(isBlockedBotUserAgent('ClaudeBot/1.0')).toBe(true);
    expect(isBlockedBotUserAgent('CCBot/2.0')).toBe(true);
    expect(isBlockedBotUserAgent('Bytespider')).toBe(true);
    expect(isBlockedBotUserAgent('AI2Bot')).toBe(true);
    expect(isBlockedBotUserAgent('PetalBot')).toBe(true);
    expect(isBlockedBotUserAgent('DuckAssistBot/1.0')).toBe(true);
    expect(isBlockedBotUserAgent('sqlmap/1.7')).toBe(true);
    expect(isBlockedBotUserAgent('Scrapy/2.11')).toBe(true);
  });

  it('blocks empty UA or scripting clients on sensitive POST mutations while allowing normal browsers', () => {
    const chrome =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(isBlockedBotUserAgent(chrome, true)).toBe(false);
    expect(isBlockedBotUserAgent(undefined, true)).toBe(true);
    expect(isBlockedBotUserAgent('python-requests/2.31.0', true)).toBe(true);
    expect(isBlockedBotUserAgent('HeadlessChrome/128.0.0.0', true)).toBe(true);
    expect(isBlockedBotUserAgent('Playwright/1.48', true)).toBe(true);
    expect(isBlockedBotUserAgent('browser-use/0.1', true)).toBe(true);
    expect(isBlockedBotUserAgent('curl/8.5.0', true)).toBe(true);
    expect(isBlockedBotUserAgent('Playwright/1.48', false)).toBe(false);
  });

  it('rejects explicit cross-site Fetch Metadata requests', () => {
    expect(isDisallowedFetchSite('cross-site')).toBe(true);
    expect(isDisallowedFetchSite('same-origin')).toBe(false);
    expect(isDisallowedFetchSite('same-site')).toBe(false);
    expect(isDisallowedFetchSite(undefined)).toBe(false);
  });

  it('detects Cloudflare edge from CF-Ray / CF-Connecting-IP headers', () => {
    expect(isCloudflareEdgeProxied({ 'cf-ray': 'abc-SJC' })).toBe(true);
    expect(isCloudflareEdgeProxied({ 'cf-connecting-ip': '1.2.3.4' })).toBe(true);
    expect(isCloudflareEdgeProxied({})).toBe(false);
  });

  it('requires Turnstile for unverified ask/voice when secret is configured', () => {
    expect(shouldChallengeAnonymousChatWithTurnstile('', true)).toBe(true);
    expect(shouldChallengeAnonymousChatWithTurnstile('   ', true)).toBe(true);
    expect(shouldChallengeAnonymousChatWithTurnstile('visitor@example.com', true)).toBe(false);
    expect(shouldChallengeAnonymousChatWithTurnstile('', false)).toBe(false);
  });

  it('prevents host header injection when resolving dynamic OG base URL', () => {
    const allowed = resolveAllowedOrigins('https://www.mohammedsufyan.com', 3000);
    expect(
      resolveSafeBaseUrl(
        {
          hostHeader: 'evil.com" onmouseover="alert(1)',
          protoHeader: 'https',
        },
        allowed
      )
    ).toBe('https://www.mohammedsufyan.com');
    expect(
      resolveSafeBaseUrl(
        {
          hostHeader: 'ais-dev-abc.us-west2.run.app',
          protoHeader: 'https',
        },
        allowed
      )
    ).toBe('https://ais-dev-abc.us-west2.run.app');
    expect(
      resolveSafeBaseUrl(
        {
          hostHeader: 'sufyan-portfolio-abc123-uc.a.run.app',
          protoHeader: 'https',
        },
        allowed
      )
    ).toBe('https://www.mohammedsufyan.com');
    expect(
      resolveSafeBaseUrl(
        {
          hostHeader: 'localhost:3000',
          protoHeader: 'http',
        },
        allowed
      )
    ).toBe('http://localhost:3000');
  });
});

