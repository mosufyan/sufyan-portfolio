import { afterEach, describe, expect, it, vi } from 'vitest';

describe('distributedStore (memory fallback)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('reports redis disabled when Upstash env is unset', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    const mod = await import('./distributedStore.ts');
    expect(mod.isDistributedStoreEnabled()).toBe(false);
  });

  it('rate-limits in memory after maxRequests', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    const mod = await import('./distributedStore.ts');
    const key = `test-ip-${Date.now()}`;
    const now = Date.now();

    for (let i = 0; i < 3; i++) {
      const result = await mod.checkDistributedRateLimit('contact', key, {
        maxRequests: 3,
        windowMs: 60_000,
        now,
      });
      expect(result.limited).toBe(false);
      expect(result.backend).toBe('memory');
    }

    const blocked = await mod.checkDistributedRateLimit('contact', key, {
      maxRequests: 3,
      windowMs: 60_000,
      now,
    });
    expect(blocked.limited).toBe(true);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('fails closed when Redis incr throws', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    vi.resetModules();
    vi.doMock('@upstash/redis', () => ({
      Redis: class {
        incr() {
          return Promise.reject(new Error('redis down'));
        }
        pexpire() {
          return Promise.resolve(1);
        }
        pttl() {
          return Promise.resolve(1000);
        }
        get() {
          return Promise.resolve(null);
        }
        set() {
          return Promise.resolve('OK');
        }
      },
    }));
    const mod = await import('./distributedStore.ts');
    const result = await mod.checkDistributedRateLimit('chat', 'fail-closed-key', {
      maxRequests: 5,
      windowMs: 60_000,
    });
    expect(result.limited).toBe(true);
    expect(result.backend).toBe('redis');
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
    vi.doUnmock('@upstash/redis');
  });

  it('loadDistributedOwnerPolicy returns fallback without redis', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
    const mod = await import('./distributedStore.ts');
    const fallback = {
      rules: [],
      strictOtpForAll: true,
      requireOtpForChat: true,
      requireOtpForContact: true,
      requireOtpForCv: true,
      enableContactForm: true,
      enableCvDownloads: true,
      enablePwaInstall: true,
      enablePortfolioArchitecture: true,
      requireOtpForArchitecture: true,
      enableCaseStudies: true,
      requireOtpForCaseStudies: true,
      requireOtpForRoleFit: true,
      enableSiteTelemetry: true,
      enableRoleFit: true,
      incidentMode: false,
      notifyOnNewInquiry: true,
      enablePortfolioChat: true,
      enableLiveChat: true,
      enableChatLlm: false,
      enableVoiceAgent: false,
      enableVoiceRealtime: false,
      chatMaxQuestionsPerVisitor: 10,
      chatMaxLlmPerVisitor: 5,
      chatMaxLiveSessionsPerVisitor: 3,
      chatMaxVoiceTurnsPerVisitor: 8,
      chatMaxVoiceRealtimeSessionsPerVisitor: 2,
      chatMaxVoiceRealtimeMinutesPerVisitor: 5,
      chatRateWindowHours: 24,
      chatLlmModel: '',
      voiceSttModel: '',
      voiceTtsVoiceId: '',
      voiceRealtimeModel: '',
      chatVoiceLocalesEnabled: [
        'en-US',
        'en-GB',
        'hi-IN',
        'te-IN',
        'kn-IN',
        'ta-IN',
        'ur-IN',
        'ar-SA',
      ],
      chatVoiceLocaleDefault: 'en-US',
      chatShowSuggestions: true,
      chatOfferLiveAgent: true,
      alertEmailEnabled: true,
      alertEmailUrgent: true,
      alertEmailWarning: true,
      alertEmailDigest: true,
      alertClassNewInquiry: 'digest' as const,
      alertClassLiveChat: 'urgent' as const,
      alertClassRiskDownload: 'warning' as const,
      alertClassUnusualTraffic: 'warning' as const,
      alertClassChatLimit: 'digest' as const,
      alertClassOverdueCrm: 'warning' as const,
      enableOwnerAssistant: false,
      enableOwnerAssistantForDelegates: false,
    };
    await expect(mod.loadDistributedOwnerPolicy(fallback)).resolves.toEqual(fallback);

    expect(mod.isBookingOpen()).toBe(false);
    const booking = { ...fallback, enableBooking: true, bookingUrl: 'https://cal.com/someone/30min' };
    await mod.loadDistributedOwnerPolicy(booking);
    expect(mod.isBookingOpen()).toBe(true);
    for (const off of [{ enableBooking: false }, { bookingUrl: '' }, { incidentMode: true }]) {
      await mod.loadDistributedOwnerPolicy({ ...booking, ...off });
      expect(mod.isBookingOpen()).toBe(false);
    }
  });

  it('fails closed on policy load when Redis get throws', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    vi.resetModules();
    vi.doMock('@upstash/redis', () => ({
      Redis: class {
        incr() {
          return Promise.resolve(1);
        }
        pexpire() {
          return Promise.resolve(1);
        }
        pttl() {
          return Promise.resolve(1000);
        }
        get() {
          return Promise.reject(new Error('redis down'));
        }
        set() {
          return Promise.resolve('OK');
        }
      },
    }));
    const mod = await import('./distributedStore.ts');
    const fallback = {
      rules: [],
      strictOtpForAll: false,
      requireOtpForChat: false,
      requireOtpForContact: false,
      requireOtpForCv: false,
      enableContactForm: true,
      enableCvDownloads: true,
      enablePwaInstall: true,
      enablePortfolioArchitecture: true,
      requireOtpForArchitecture: false,
      enableCaseStudies: true,
      requireOtpForCaseStudies: false,
      requireOtpForRoleFit: false,
      enableSiteTelemetry: true,
      enableRoleFit: true,
      incidentMode: false,
      notifyOnNewInquiry: true,
      enablePortfolioChat: true,
      enableLiveChat: true,
      enableChatLlm: true,
      enableVoiceAgent: false,
      enableVoiceRealtime: false,
      chatMaxQuestionsPerVisitor: 10,
      chatMaxLlmPerVisitor: 5,
      chatMaxLiveSessionsPerVisitor: 3,
      chatMaxVoiceTurnsPerVisitor: 8,
      chatMaxVoiceRealtimeSessionsPerVisitor: 2,
      chatMaxVoiceRealtimeMinutesPerVisitor: 5,
      chatRateWindowHours: 24,
      chatLlmModel: '',
      voiceSttModel: '',
      voiceTtsVoiceId: '',
      voiceRealtimeModel: '',
      chatVoiceLocalesEnabled: ['en-US'],
      chatVoiceLocaleDefault: 'en-US',
      chatShowSuggestions: true,
      chatOfferLiveAgent: true,
      alertEmailEnabled: true,
      alertEmailUrgent: true,
      alertEmailWarning: true,
      alertEmailDigest: true,
      alertClassNewInquiry: 'digest' as const,
      alertClassLiveChat: 'urgent' as const,
      alertClassRiskDownload: 'warning' as const,
      alertClassUnusualTraffic: 'warning' as const,
      alertClassChatLimit: 'digest' as const,
      alertClassOverdueCrm: 'warning' as const,
      enableOwnerAssistant: false,
      enableOwnerAssistantForDelegates: false,
    };
    const locked = await mod.loadDistributedOwnerPolicy(fallback);
    expect(locked.incidentMode).toBe(true);
    expect(locked.enableContactForm).toBe(false);
    expect(locked.enableCvDownloads).toBe(false);
    expect(locked.enablePortfolioChat).toBe(false);
    expect(locked.enableLiveChat).toBe(false);
    expect(locked.enableChatLlm).toBe(false);
    expect(locked.strictOtpForAll).toBe(true);
    expect(locked.requireOtpForChat).toBe(true);
    expect(locked.requireOtpForContact).toBe(true);
    expect(locked.requireOtpForCv).toBe(true);
    expect(locked.requireOtpForArchitecture).toBe(true);
    expect(locked.requireOtpForCaseStudies).toBe(true);
    expect(locked.requireOtpForRoleFit).toBe(true);
    vi.doUnmock('@upstash/redis');
  });

  it('loads case-study switches from the stored policy and falls back when absent', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    vi.resetModules();
    let stored: Record<string, unknown> | null = {
      enableCaseStudies: false,
      requireOtpForCaseStudies: false,
      requireOtpForRoleFit: false,
    };
    vi.doMock('@upstash/redis', () => ({
      Redis: class {
        get() {
          return Promise.resolve(stored);
        }
        set() {
          return Promise.resolve('OK');
        }
      },
    }));
    const mod = await import('./distributedStore.ts');
    const fallback = {
      enableCaseStudies: true,
      requireOtpForCaseStudies: true,
      requireOtpForRoleFit: true,
    } as unknown as Parameters<typeof mod.loadDistributedOwnerPolicy>[0];
    const loaded = await mod.loadDistributedOwnerPolicy(fallback);
    expect(loaded.enableCaseStudies).toBe(false);
    expect(loaded.requireOtpForCaseStudies).toBe(false);
    expect(loaded.requireOtpForRoleFit).toBe(false);

    stored = { enableCaseStudies: 'nope' };
    const defaulted = await mod.loadDistributedOwnerPolicy(fallback);
    expect(defaulted.enableCaseStudies).toBe(true);
    expect(defaulted.requireOtpForCaseStudies).toBe(true);
    expect(defaulted.requireOtpForRoleFit).toBe(true);
    vi.doUnmock('@upstash/redis');
  });

  it('saveDistributedOwnerPolicy fails closed when Redis set throws', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    vi.resetModules();
    vi.doMock('@upstash/redis', () => ({
      Redis: class {
        incr() {
          return Promise.resolve(1);
        }
        pexpire() {
          return Promise.resolve(1);
        }
        pttl() {
          return Promise.resolve(1000);
        }
        get() {
          return Promise.resolve(null);
        }
        set() {
          return Promise.reject(new Error('redis down'));
        }
      },
    }));
    const mod = await import('./distributedStore.ts');
    const ok = await mod.saveDistributedOwnerPolicy({
      rules: [],
      strictOtpForAll: false,
      requireOtpForChat: false,
      requireOtpForContact: false,
      requireOtpForCv: false,
      enableContactForm: true,
      enableCvDownloads: true,
      enablePwaInstall: true,
      enablePortfolioArchitecture: true,
      requireOtpForArchitecture: false,
      enableCaseStudies: true,
      requireOtpForCaseStudies: false,
      requireOtpForRoleFit: false,
      enableSiteTelemetry: true,
      enableRoleFit: true,
      incidentMode: false,
      notifyOnNewInquiry: true,
      enablePortfolioChat: true,
      enableLiveChat: true,
      enableChatLlm: true,
      enableVoiceAgent: false,
      enableVoiceRealtime: false,
      chatMaxQuestionsPerVisitor: 10,
      chatMaxLlmPerVisitor: 5,
      chatMaxLiveSessionsPerVisitor: 3,
      chatMaxVoiceTurnsPerVisitor: 8,
      chatMaxVoiceRealtimeSessionsPerVisitor: 2,
      chatMaxVoiceRealtimeMinutesPerVisitor: 5,
      chatRateWindowHours: 24,
      chatLlmModel: '',
      voiceSttModel: '',
      voiceTtsVoiceId: '',
      voiceRealtimeModel: '',
      chatVoiceLocalesEnabled: ['en-US'],
      chatVoiceLocaleDefault: 'en-US',
      chatShowSuggestions: true,
      chatOfferLiveAgent: true,
      alertEmailEnabled: true,
      alertEmailUrgent: true,
      alertEmailWarning: true,
      alertEmailDigest: true,
      alertClassNewInquiry: 'digest' as const,
      alertClassLiveChat: 'urgent' as const,
      alertClassRiskDownload: 'warning' as const,
      alertClassUnusualTraffic: 'warning' as const,
      alertClassChatLimit: 'digest' as const,
      alertClassOverdueCrm: 'warning' as const,
      enableOwnerAssistant: false,
      enableOwnerAssistantForDelegates: false,
    });
    expect(ok).toBe(false);
    vi.doUnmock('@upstash/redis');
  });

  it('chat quota incr fails closed when Redis throws', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
    vi.resetModules();
    vi.doMock('@upstash/redis', () => ({
      Redis: class {
        incr() {
          return Promise.reject(new Error('redis down'));
        }
        pexpire() {
          return Promise.resolve(1);
        }
        pttl() {
          return Promise.resolve(1000);
        }
        get() {
          return Promise.resolve(null);
        }
        set() {
          return Promise.resolve('OK');
        }
      },
    }));
    const mod = await import('./distributedStore.ts');
    const result = await mod.incrDistributedChatQuota('visitor-abc', 'question', 60_000);
    expect(result.error).toBe(true);
    expect(result.backend).toBe('redis');
    expect(result.count).toBeGreaterThan(1_000);
    vi.doUnmock('@upstash/redis');
  });
});

describe('firebaseAdmin (unconfigured)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('reports not configured without credentials', async () => {
    vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
    vi.stubEnv('GOOGLE_APPLICATION_CREDENTIALS', '');
    const mod = await import('./firebaseAdmin.ts');
    expect(mod.isFirebaseAdminConfigured()).toBe(false);
    await expect(mod.adminWriteCvDownload('CV-TEST', { downloadId: 'CV-TEST' })).resolves.toBe(false);
    await expect(mod.adminWriteContactMessage('MSG-TEST', { messageId: 'MSG-TEST' })).resolves.toBe(
      false
    );
  });
});
