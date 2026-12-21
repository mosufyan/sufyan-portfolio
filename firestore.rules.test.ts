/**
 * Firestore security rules — default-deny + collection smoke.
 * Run via: npm run test:rules (starts emulator through firebase emulators:exec).
 */
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { ARCADE_GAME_IDS } from './src/arcade/catalog';

const PROJECT_ID = 'demo-sufyan-portfolio';
const RULES = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: RULES,
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

/** Mirrors a full Owner Console Site Controls save payload. */
function buildPortfolioSettingsPayload(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    availabilityStatus: 'open',
    availabilityText: 'Open to roles',
    maintenanceMode: false,
    maintenanceMessage: 'Back soon.',
    enableContactForm: true,
    enableCvDownloads: true,
    strictOtpForAll: true,
    requireOtpForChat: true,
    requireOtpForContact: true,
    requireOtpForCv: true,
    showAnnouncementsBadge: true,
    enableAnnouncements: true,
    enableResumeStudio: true,
    enableDigitalCard: true,
    enableBooking: true,
    bookingUrl: 'https://cal.com/someone/30min',
    requireOtpForBooking: true,
    siteLocalesEnabled: ['en-US', 'en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'],
    enableCommandPalette: true,
    enableTerminal: true,
    enablePwaInstall: true,
    enablePortfolioArchitecture: true,
    requireOtpForArchitecture: true,
    requireOtpForCaseStudies: true,
    requireOtpForRoleFit: true,
    enableSkillFilter: true,
    enableReadingModes: true,
    enableScrollHud: true,
    enableSiteTelemetry: true,
    incidentMode: false,
    incidentMessage: 'Incident.',
    notifyOnNewInquiry: true,
    enablePortfolioChat: true,
    enableLiveChat: true,
    enableChatLlm: true,
    enableVoiceAgent: true,
    enableVoiceRealtime: true,
    chatMaxQuestionsPerVisitor: 20,
    chatMaxLlmPerVisitor: 10,
    chatMaxLiveSessionsPerVisitor: 3,
    chatMaxVoiceTurnsPerVisitor: 10,
    chatMaxVoiceRealtimeSessionsPerVisitor: 2,
    chatMaxVoiceRealtimeMinutesPerVisitor: 15,
    chatRateWindowHours: 24,
    chatLlmModel: 'grok-4-1-fast-non-reasoning',
    voiceSttModel: 'grok-stt',
    voiceTtsVoiceId: 'ara',
    voiceRealtimeModel: 'grok-realtime',
    chatVoiceLocalesEnabled: ['en-US', 'hi-IN', 'te-IN'],
    chatVoiceLocaleDefault: 'en-US',
    chatShowSuggestions: true,
    chatOfferLiveAgent: true,
    alertEmailEnabled: true,
    alertEmailUrgent: true,
    alertEmailWarning: true,
    alertEmailDigest: true,
    alertClassNewInquiry: 'urgent',
    alertClassLiveChat: 'urgent',
    alertClassRiskDownload: 'warning',
    alertClassUnusualTraffic: 'warning',
    alertClassChatLimit: 'digest',
    alertClassOverdueCrm: 'warning',
    enableOwnerAssistant: false,
    enableOwnerAssistantForDelegates: false,
    updatedByUid: 'owner-uid',
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe('firestore.rules', () => {
  it('denies unauthenticated create on cv_downloads (server-only path)', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, 'cv_downloads', 'dl-test-1'), {
        downloadId: 'dl-test-1',
      })
    );
  });

  it('denies unauthenticated create on contact_messages', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, 'contact_messages', 'MSG-test'), {
        messageId: 'MSG-test',
      })
    );
  });

  it('denies unauthenticated read of portfolio_settings', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'portfolio_settings', 'site'), {
        maintenanceMode: false,
      });
    });
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'portfolio_settings', 'site')));
  });

  it('allows owner update of portfolio_settings/global with voice locales', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertSucceeds(
      setDoc(
        doc(owner.firestore(), 'portfolio_settings', 'global'),
        buildPortfolioSettingsPayload()
      )
    );
  });

  it('allows owner Site Controls save with the full default locale catalog', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    // Production default enables all 8 locales — rules must stay under the
    // 1000-expression budget or Save & Sync is permission-denied.
    const fullCatalog = [
      'en-US',
      'en-GB',
      'hi-IN',
      'te-IN',
      'kn-IN',
      'ta-IN',
      'ur-IN',
      'ar-SA',
    ];
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'portfolio_settings', 'global'), {
        availabilityStatus: 'open',
        seed: true,
      });
    });
    await assertSucceeds(
      setDoc(
        doc(owner.firestore(), 'portfolio_settings', 'global'),
        buildPortfolioSettingsPayload({
          chatVoiceLocalesEnabled: fullCatalog,
          chatVoiceLocaleDefault: 'en-US',
        })
      )
    );
  });

  it('allows the largest possible Site Controls save, first time and again', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const ref = doc(owner.firestore(), 'portfolio_settings', 'global');
    // Every optional field, every list full and the last option of each choice: the most expressions a save can use.
    const largest = buildPortfolioSettingsPayload({
      availabilityStatus: 'unavailable',
      enableRoleFit: true,
      enableArcade: true,
      arcadeGamesEnabled: [...ARCADE_GAME_IDS],
      arcadeFeaturedGame: ARCADE_GAME_IDS[ARCADE_GAME_IDS.length - 1],
      showArcadeRecords: true,
      enableCaseStudies: true,
      caseStudiesEnabled: ['security-data-platform', 'security-document-search'],
      chatVoiceLocalesEnabled: ['en-US', 'en-GB', 'hi-IN', 'te-IN', 'kn-IN', 'ta-IN', 'ur-IN', 'ar-SA'],
      chatVoiceLocaleDefault: 'ar-SA',
      alertClassNewInquiry: 'digest',
      alertClassLiveChat: 'digest',
      alertClassRiskDownload: 'digest',
      alertClassUnusualTraffic: 'digest',
      alertClassChatLimit: 'digest',
      alertClassOverdueCrm: 'digest',
    });
    await assertSucceeds(setDoc(ref, largest));
    await assertSucceeds(setDoc(ref, largest));
    await assertFails(setDoc(ref, { ...largest, availabilityStatus: 'maybe' }));
    await assertFails(setDoc(ref, { ...largest, updatedByUid: 'someone-else' }));
  });

  it('allows an empty booking link on portfolio_settings/global', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertSucceeds(
      setDoc(
        doc(owner.firestore(), 'portfolio_settings', 'global'),
        buildPortfolioSettingsPayload({ enableBooking: false, bookingUrl: '' })
      )
    );
  });

  it('denies booking links that are not https on a known scheduler', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    for (const bookingUrl of [
      'http://cal.com/someone',
      'https://example.com/book',
      'https://cal.com.evil.io/book',
      'javascript:alert(1)',
    ]) {
      await assertFails(
        setDoc(
          doc(owner.firestore(), 'portfolio_settings', 'global'),
          buildPortfolioSettingsPayload({ bookingUrl })
        )
      );
    }
  });

  it('denies portfolio_settings/global without the booking fields', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const payload = buildPortfolioSettingsPayload();
    delete payload.enableBooking;
    await assertFails(setDoc(doc(owner.firestore(), 'portfolio_settings', 'global'), payload));
  });

  it('denies site languages that drop en-US, are empty, or name unknown locales', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    for (const siteLocalesEnabled of [[], ['hi-IN'], ['en-US', 'fr-FR'], 'en-US']) {
      await assertFails(
        setDoc(
          doc(owner.firestore(), 'portfolio_settings', 'global'),
          buildPortfolioSettingsPayload({ siteLocalesEnabled })
        )
      );
    }
  });

  it('denies owner portfolio_settings/global when voice locale default is not enabled', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertFails(
      setDoc(
        doc(owner.firestore(), 'portfolio_settings', 'global'),
        buildPortfolioSettingsPayload({
          chatVoiceLocalesEnabled: ['en-US'],
          chatVoiceLocaleDefault: 'hi-IN',
        })
      )
    );
  });

  it('accepts the role-fit toggle as a boolean or absent, and rejects other types', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const ref = doc(owner.firestore(), 'portfolio_settings', 'global');
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload({ enableRoleFit: false })));
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload()));
    await assertFails(setDoc(ref, buildPortfolioSettingsPayload({ enableRoleFit: 'yes' })));
  });

  it('accepts arcade settings and rejects malformed ones', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const ref = doc(owner.firestore(), 'portfolio_settings', 'global');
    const arcade = {
      enableArcade: true,
      arcadeGamesEnabled: ['packet-runner', 'techle'],
      arcadeFeaturedGame: 'techle',
      enableCaseStudies: true,
      caseStudiesEnabled: ['security-data-platform', 'security-document-search'],
    };
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload(arcade)));
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload({ ...arcade, arcadeFeaturedGame: '' })));
    await assertFails(
      setDoc(ref, buildPortfolioSettingsPayload({ ...arcade, arcadeGamesEnabled: new Array(17).fill('techle') }))
    );
    await assertFails(setDoc(ref, buildPortfolioSettingsPayload({ ...arcade, arcadeGamesEnabled: 'techle' })));
    await assertFails(setDoc(ref, buildPortfolioSettingsPayload({ ...arcade, enableArcade: 'yes' })));
    await assertFails(
      setDoc(ref, buildPortfolioSettingsPayload({ ...arcade, arcadeFeaturedGame: '<img onerror=x>' }))
    );
  });

  it('accepts case-study settings and rejects malformed ones', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const ref = doc(owner.firestore(), 'portfolio_settings', 'global');
    const studies = { enableCaseStudies: true, caseStudiesEnabled: ['security-data-platform'] };
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload(studies)));
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload({ ...studies, caseStudiesEnabled: [] })));
    await assertFails(setDoc(ref, buildPortfolioSettingsPayload({ ...studies, caseStudyNote: 'nope' })));
    await assertSucceeds(
      setDoc(ref, buildPortfolioSettingsPayload({ ...studies, requireOtpForCaseStudies: false }))
    );
    await assertFails(
      setDoc(ref, buildPortfolioSettingsPayload({ ...studies, requireOtpForCaseStudies: 'yes' }))
    );
    await assertSucceeds(setDoc(ref, buildPortfolioSettingsPayload({ requireOtpForRoleFit: false })));
    await assertFails(setDoc(ref, buildPortfolioSettingsPayload({ requireOtpForRoleFit: 'no' })));
    // Optional, so settings saved before 1.8.2 still validate.
    const withoutRoleFitOtp = buildPortfolioSettingsPayload();
    delete withoutRoleFitOtp.requireOtpForRoleFit;
    await assertSucceeds(setDoc(ref, withoutRoleFitOtp));

    const withoutCaseStudyOtp = buildPortfolioSettingsPayload(studies);
    delete withoutCaseStudyOtp.requireOtpForCaseStudies;
    await assertFails(setDoc(ref, withoutCaseStudyOtp));

    const pub = doc(owner.firestore(), 'portfolio_settings', 'public');
    await assertSucceeds(
      setDoc(pub, {
        availabilityStatus: 'open',
        availabilityText: '',
        maintenanceMode: false,
        maintenanceMessage: 'Back soon.',
        enableContactForm: true,
        enableCvDownloads: true,
        showAnnouncementsBadge: true,
        enableAnnouncements: true,
        enableResumeStudio: true,
        enableDigitalCard: true,
        enableBooking: false,
        bookingUrl: '',
        requireOtpForBooking: true,
        siteLocalesEnabled: ['en-US'],
        enableCommandPalette: true,
        enableTerminal: true,
        enablePwaInstall: true,
        enablePortfolioArchitecture: true,
        enableSkillFilter: true,
        enableReadingModes: true,
        enableScrollHud: true,
        enableSiteTelemetry: true,
        enableArcade: true,
        arcadeGamesEnabled: ['packet-runner', 'techle'],
        arcadeFeaturedGame: 'techle',
        ...studies,
        incidentMode: false,
        incidentMessage: 'Incident.',
        enablePortfolioChat: true,
        enableLiveChat: true,
        chatShowSuggestions: true,
        chatOfferLiveAgent: true,
        updatedByUid: 'owner-uid',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('lets visitors read festive themes and only the owner write a valid festive doc', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const ref = doc(owner.firestore(), 'portfolio_settings', 'festive');
    const festival = { mode: 'auto', banner: true, title: '', subtitle: '' };
    const valid = (over: Record<string, unknown> = {}) => ({
      enabled: true,
      festivals: { christmas: festival, eidfitr: { ...festival, mode: 'on', title: 'Eid Mubarak from Sufyan' } },
      updatedByUid: 'owner-uid',
      updatedAt: serverTimestamp(),
      ...over,
    });
    await assertSucceeds(setDoc(ref, valid()));
    await assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'portfolio_settings', 'festive')));

    await assertFails(setDoc(ref, valid({ festivals: { christmas: { ...festival, mode: 'always' } } })));
    await assertFails(setDoc(ref, valid({ festivals: { halloween: festival } })));
    await assertFails(setDoc(ref, valid({ festivals: { christmas: { ...festival, title: 'x'.repeat(81) } } })));
    await assertFails(setDoc(ref, valid({ festivals: { christmas: { ...festival, html: '<b>' } } })));
    await assertFails(setDoc(ref, valid({ enabled: 'yes' })));
    await assertFails(setDoc(ref, valid({ updatedByUid: 'someone-else' })));
    await assertFails(setDoc(ref, valid({ extra: true })));

    const visitor = testEnv.authenticatedContext('visitor-uid', { email: 'v@example.com', email_verified: true });
    await assertFails(
      setDoc(doc(visitor.firestore(), 'portfolio_settings', 'festive'), valid({ updatedByUid: 'visitor-uid' }))
    );
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'portfolio_settings', 'global')));
  });

  it('allows owner write of portfolio_settings/public UX slice', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertSucceeds(
      setDoc(doc(owner.firestore(), 'portfolio_settings', 'public'), {
        availabilityStatus: 'open',
        availabilityText: 'Open to roles',
        maintenanceMode: false,
        maintenanceMessage: 'Back soon.',
        enableContactForm: true,
        enableCvDownloads: true,
        showAnnouncementsBadge: true,
        enableAnnouncements: true,
        enableResumeStudio: true,
        enableDigitalCard: true,
        enableBooking: false,
        bookingUrl: '',
        requireOtpForBooking: true,
        siteLocalesEnabled: ['en-US', 'ar-SA'],
        enableCommandPalette: true,
        enableTerminal: true,
        enablePwaInstall: true,
        enablePortfolioArchitecture: true,
        enableSkillFilter: true,
        enableReadingModes: true,
        enableScrollHud: true,
        enableSiteTelemetry: true,
        incidentMode: false,
        incidentMessage: 'Incident.',
        enablePortfolioChat: true,
        enableLiveChat: true,
        chatShowSuggestions: true,
        chatOfferLiveAgent: true,
        updatedByUid: 'owner-uid',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows unauthenticated get of a published announcement', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'announcements', 'ann-public-1'), {
        date: '2026-01-01',
        title: 'Public milestone',
        summary: 'A published announcement for rules smoke testing.',
        badge: 'MILESTONE',
        linkUrl: '',
        status: 'published',
        scheduledAtMs: 0,
        authorUid: 'owner-uid',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
    const db = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'announcements', 'ann-public-1')));
  });

  it('allows owner portfolio_settings/global with owner assistant flags', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertSucceeds(
      setDoc(
        doc(owner.firestore(), 'portfolio_settings', 'global'),
        buildPortfolioSettingsPayload({
          enableOwnerAssistant: true,
          enableOwnerAssistantForDelegates: true,
        })
      )
    );
  });

  it('allows delegate assistantPermissions on admin create and permissions-only update', async () => {
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    const adminId = 'delegate-uid-1';
    await assertSucceeds(
      setDoc(doc(owner.firestore(), 'admins', adminId), {
        uid: adminId,
        email: 'delegate@example.com',
        role: 'admin',
        createdByUid: 'owner-uid',
        createdAt: serverTimestamp(),
        assistantPermissions: {
          messages: { read: true, write: false },
          delegates: { read: true, write: false },
        },
      })
    );
    await assertSucceeds(
      updateDoc(doc(owner.firestore(), 'admins', adminId), {
        assistantPermissions: {
          cms: { read: true, write: true },
        },
      })
    );
    await assertFails(
      updateDoc(doc(owner.firestore(), 'admins', adminId), {
        assistantPermissions: {
          cms: { read: false, write: true },
        },
      })
    );
  });

  it('site_translations: anyone can read a language, nobody can write from a client', async () => {
    const entry = { entries: { abc: { s: 'Skills', t: 'कौशल' } } };
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'site_translations', 'hi-IN'), entry);
    });
    const visitor = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(visitor, 'site_translations', 'hi-IN')));
    await assertFails(setDoc(doc(visitor, 'site_translations', 'hi-IN'), entry));
    const owner = testEnv.authenticatedContext('owner-uid', {
      email: 'sufyan.net@gmail.com',
      email_verified: true,
    });
    await assertFails(setDoc(doc(owner.firestore(), 'site_translations', 'ar-SA'), entry));
  });

  it('denies unauthenticated get of a draft announcement', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'announcements', 'ann-draft-1'), {
        date: '2026-01-01',
        title: 'Draft only',
        summary: 'This draft must stay owner-private under rules.',
        badge: 'MILESTONE',
        linkUrl: '',
        status: 'draft',
        scheduledAtMs: 0,
        authorUid: 'owner-uid',
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'announcements', 'ann-draft-1')));
  });
});
