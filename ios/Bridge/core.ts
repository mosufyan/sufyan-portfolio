/**
 * The website's own rules, bundled for the iPhone app's JavaScriptCore.
 * Everything crosses the bridge as JSON strings. No DOM, network or storage is used here.
 */
import * as voice from '../../src/utils/voiceLocales';
import './polyfills';
import * as portfolio from '../../src/data/portfolioData';
import { CASE_STUDIES, CASE_STUDY_PATTERN_NOTE, visibleCaseStudies } from '../../src/data/caseStudies';
import { ARCHITECTURE_FLOWS } from '../../src/data/architectureFlows';
import { ARCHITECTURE_INTEGRATIONS, INTEGRATION_CATEGORIES } from '../../src/data/architectureIntegrations';
import { ARCADE_GAME_IDS, ARCADE_GAME_LABELS, ARCADE_SCORE_CAP, playableArcadeGames } from '../../src/arcade/catalog';
import { HOW_TO_PLAY } from '../../src/arcade/howToPlay';
import { parseArcadeRecords } from '../../src/arcade/records';
import { Dictionary, translateText } from '../../src/i18n/domTranslator';
import { MESSAGES, translate } from '../../src/i18n/translate';
import { SITE_LOCALE_IDS, localeDirection, siteLocaleLabel } from '../../src/i18n/locales';
import { OWNER_NAME } from '../../src/i18n/ownerName';
import { collectCmsStrings, translationBatches, type CmsContent } from '../../src/i18n/cmsStrings';
import keepEnglish from '../../src/i18n/keepEnglish.json';
import { SHARE_CARD_TRACKS } from '../../src/utils/ogShare';
import * as festive from '../../src/utils/festiveCalendar';
import * as share from '../../src/utils/skillShare';
import * as skills from '../../src/utils/skillMatcher';
import * as gov from '../../src/utils/ownerGovernance';
import * as ann from '../../src/utils/announcementValidation';
import * as contactLog from '../../src/utils/contactMessageLogValidation';
import * as phone from '../../src/utils/phoneValidation';
import * as tracking from '../../src/utils/ownerTracking';
import * as insights from '../../src/utils/siteInsights';
import * as pillars from '../../src/utils/recognitionPillars';
import * as content from '../../src/utils/portfolioContentValidation';
import * as merge from '../../src/utils/portfolioContentMerge';
import * as cloud from '../../src/utils/portfolioCloudDocs';
import * as charts from '../../src/utils/assistantCharts';
import * as actions from '../../src/utils/ownerAssistantActions';
import * as perms from '../../src/utils/ownerAssistantPermissions';
import * as ai from '../../src/utils/aiProviders';
import * as booking from '../../src/utils/booking';
import * as cv from '../../src/utils/cvShareConfig';
import { buildAtsPlainTextResume } from '../../src/utils/atsFormatter';
import { extractDisplayMarkdownFromToolPayload, looksLikeBrokenDiagramDump, voiceCaptionWithVisuals } from '../../src/utils/assistantVisualMarkdown';
import { getCompanyDurationLabel } from '../../src/data/employmentTenures';
import { buildVCardString } from '../../src/utils/vcard';
import { buildOwnerPolicySyncPayload } from '../../src/utils/ownerPolicySync';
import { buildCsvFromDownloadLogs } from '../../src/utils/cvDownloadLogValidation';
import { games } from './games';

declare const CONTROLS: unknown;
/** The owner's "missing translations" list, by the website's rule. British English only stores spelling changes. */
const words = {
  missing(locale: keyof typeof MESSAGES, entries: Record<string, string>, content: CmsContent): string[] {
    if (locale === 'en-US' || (locale as string) === 'en-GB') return [];
    const keep = new Set<string>(keepEnglish), d = new Dictionary(locale, Object.entries(entries));
    return collectCmsStrings(content).filter((s) => !keep.has(s) && d.lookup(s) === null);
  },
  batches: (strings: string[]) => translationBatches(strings),
};
const lib: Record<string, Record<string, unknown>> = {
  words,
  voice,
  festive, share, skills, gov, ann, contactLog, phone, tracking, insights, pillars, content, merge, cloud,
  charts, actions, perms, ai, booking, cv,
  misc: { extractDisplayMarkdownFromToolPayload, looksLikeBrokenDiagramDump, voiceCaptionWithVisuals, getCompanyDurationLabel, buildAtsPlainTextResume, buildVCardString, buildOwnerPolicySyncPayload, buildCsvFromDownloadLogs,
    visibleCaseStudies, playableArcadeGames, parseArcadeRecords },
};

/** Call a shared website helper by name: `call('gov', 'sanitizePortfolioSettings', '[{…}]')`. */
export function call(module: string, name: string, argsJson: string): string {
  const fn = lib[module]?.[name];
  if (typeof fn !== 'function') throw new Error(`Unknown helper ${module}.${name}`);
  const out = (fn as (...a: unknown[]) => unknown)(...(JSON.parse(argsJson) as unknown[]));
  return JSON.stringify(out === undefined ? null : out);
}

/** Festive helpers take dates, so they get their own entry point. */
export function activeFestival(settingsJson: string, nowMs: number): string {
  const now = new Date(nowMs);
  const settings = festive.sanitizeFestiveSettings(JSON.parse(settingsJson));
  const id = festive.activeFestival(settings, now);
  if (!id) return 'null';
  const info = festive.FESTIVALS[id];
  const own = settings.festivals[id];
  return JSON.stringify({
    ...info,
    title: festive.withYear(own.title || info.title, now),
    subtitle: festive.withYear(own.title ? own.subtitle : own.subtitle || info.subtitle, now),
    banner: own.banner,
  });
}
export function festivalWindows(nowMs: number): string {
  return JSON.stringify(festive.FESTIVAL_IDS.map((id) => {
    const w = festive.nextFestivalWindow(id, new Date(nowMs));
    return { ...festive.FESTIVALS[id], start: w ? w.start.getTime() : null, end: w ? w.end.getTime() : null };
  }));
}

let dict: Dictionary | null = null;
export function loadDictionary(locale: string, entriesJson: string): void {
  if (locale === 'en-US') { dict = null; return; }
  const entries: Record<string, string> = {};
  const l = locale as keyof typeof MESSAGES;
  for (const [key, english] of Object.entries(MESSAGES['en-US'])) {
    const t = (MESSAGES[l] as Record<string, string>)?.[key];
    if (english && t && !english.includes('{')) entries[english] = t;
  }
  Object.assign(entries, JSON.parse(entriesJson));
  dict = new Dictionary(l, Object.entries(entries));
}
export const tr = (text: string): string => (dict ? translateText(dict, text) ?? text : text);
export const message = (locale: string, key: string, varsJson: string): string =>
  translate(locale as never, key as never, JSON.parse(varsJson));

export const game = {
  start(id: string, seed: number, reduced: boolean, extra: string): string {
    return JSON.stringify(games[id]!.start(seed, reduced, extra ? JSON.parse(extra) : {}));
  },
  act(id: string, action: string, payload: string): string {
    return JSON.stringify(games[id]!.act(action, payload ? JSON.parse(payload) : {}));
  },
};

export function siteData(): string {
  return JSON.stringify({
    person: { ...portfolio.PERSONAL_INFO },
    stats: portfolio.STATS,
    shareTracks: SHARE_CARD_TRACKS,
    disciplines: portfolio.TECHNICAL_DISCIPLINES,
    experience: portfolio.WORK_EXPERIENCE,
    certifications: portfolio.CERTIFICATIONS,
    certificationCategories: portfolio.CERTIFICATION_CATEGORIES.map(({ certs, ...c }) => ({ ...c, certIds: certs.map((x) => x.id) })),
    awards: portfolio.AWARDS,
    awardGroups: portfolio.AWARDS_BY_ORGANIZATION.map(({ awards, ...o }) => ({ ...o, awardIds: awards.map((x) => x.id) })),
    education: portfolio.EDUCATION,
    announcements: portfolio.ANNOUNCEMENTS,
    recommendations: portfolio.LINKEDIN_RECOMMENDATIONS,
    skillPresets: portfolio.SKILL_FILTER_PRESETS,
    caseStudies: CASE_STUDIES,
    caseStudyPatternNote: CASE_STUDY_PATTERN_NOTE,
    flows: ARCHITECTURE_FLOWS,
    integrations: ARCHITECTURE_INTEGRATIONS,
    integrationCategories: INTEGRATION_CATEGORIES,
    controls: CONTROLS,
    games: ARCADE_GAME_IDS.map((id) => ({ id, ...ARCADE_GAME_LABELS[id], cap: ARCADE_SCORE_CAP[id], how: HOW_TO_PLAY[id] })),
    locales: SITE_LOCALE_IDS.map((id) => ({ id, ...siteLocaleLabel(id), rtl: localeDirection(id) === 'rtl', ownerName: OWNER_NAME[id] })),
    phoneCountries: phone.PHONE_COUNTRY_OPTIONS,
    defaultSettings: gov.DEFAULT_PORTFOLIO_SETTINGS,
    alertLabels: gov.OWNER_ALERT_EVENT_LABELS,
    assistantAreas: perms.OWNER_ASSISTANT_AREA_LABELS,
    aiLabels: { providers: ai.AI_PROVIDER_LABELS, tasks: ai.AI_TASK_LABELS, failures: ai.AI_FAILURE_LABELS },
    announcementBadges: ann.ANNOUNCEMENT_BADGES,
  });
}
