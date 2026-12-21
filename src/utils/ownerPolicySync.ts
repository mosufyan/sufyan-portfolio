import type { AccessRuleRecord, PortfolioSettings } from './ownerGovernance.ts';
import { getEffectivePortfolioSettings } from './ownerGovernance.ts';

/** Body for POST /api/owner/policy-sync (primary owner only). */
export function buildOwnerPolicySyncPayload(
  rules: AccessRuleRecord[],
  settings: PortfolioSettings
): Record<string, unknown> {
  const effective = getEffectivePortfolioSettings(settings);
  return {
    rules: rules.map((r) => ({
      ruleType: r.ruleType,
      matchType: r.matchType,
      value: r.value,
      note: r.note,
    })),
    strictOtpForAll: effective.requireOtpForCv,
    requireOtpForChat: effective.requireOtpForChat,
    requireOtpForContact: effective.requireOtpForContact,
    requireOtpForCv: effective.requireOtpForCv,
    enableContactForm: effective.enableContactForm,
    enableCvDownloads: effective.enableCvDownloads,
    enablePwaInstall: effective.enablePwaInstall,
    enablePortfolioArchitecture: effective.enablePortfolioArchitecture,
    requireOtpForArchitecture: effective.requireOtpForArchitecture,
    enableCaseStudies: effective.enableCaseStudies,
    requireOtpForCaseStudies: effective.requireOtpForCaseStudies,
    requireOtpForRoleFit: effective.requireOtpForRoleFit,
    // Raw values: the server applies incident mode itself.
    enableBooking: settings.enableBooking,
    bookingUrl: settings.bookingUrl,
    requireOtpForBooking: settings.requireOtpForBooking,
    enableSiteTelemetry: effective.enableSiteTelemetry,
    enableRoleFit: effective.enableRoleFit,
    enableArcade: settings.enableArcade,
    arcadeGamesEnabled: [...settings.arcadeGamesEnabled],
    showArcadeRecords: settings.showArcadeRecords,
    incidentMode: settings.incidentMode,
    notifyOnNewInquiry: settings.notifyOnNewInquiry,
    enablePortfolioChat: effective.enablePortfolioChat,
    enableLiveChat: effective.enableLiveChat,
    enableChatLlm: effective.enableChatLlm,
    enableVoiceAgent: effective.enableVoiceAgent,
    enableVoiceRealtime: effective.enableVoiceRealtime,
    chatMaxQuestionsPerVisitor: settings.chatMaxQuestionsPerVisitor,
    chatMaxLlmPerVisitor: settings.chatMaxLlmPerVisitor,
    chatMaxLiveSessionsPerVisitor: settings.chatMaxLiveSessionsPerVisitor,
    chatMaxVoiceTurnsPerVisitor: settings.chatMaxVoiceTurnsPerVisitor,
    chatMaxVoiceRealtimeSessionsPerVisitor: settings.chatMaxVoiceRealtimeSessionsPerVisitor,
    chatMaxVoiceRealtimeMinutesPerVisitor: settings.chatMaxVoiceRealtimeMinutesPerVisitor,
    chatRateWindowHours: settings.chatRateWindowHours,
    chatLlmModel: settings.chatLlmModel,
    voiceSttModel: settings.voiceSttModel,
    voiceTtsVoiceId: settings.voiceTtsVoiceId,
    voiceRealtimeModel: settings.voiceRealtimeModel,
    chatVoiceLocalesEnabled: settings.chatVoiceLocalesEnabled,
    chatVoiceLocaleDefault: settings.chatVoiceLocaleDefault,
    chatShowSuggestions: settings.chatShowSuggestions,
    chatOfferLiveAgent: settings.chatOfferLiveAgent,
    alertEmailEnabled: settings.alertEmailEnabled,
    alertEmailUrgent: settings.alertEmailUrgent,
    alertEmailWarning: settings.alertEmailWarning,
    alertEmailDigest: settings.alertEmailDigest,
    alertClassNewInquiry: settings.alertClassNewInquiry,
    alertClassLiveChat: settings.alertClassLiveChat,
    alertClassRiskDownload: settings.alertClassRiskDownload,
    alertClassUnusualTraffic: settings.alertClassUnusualTraffic,
    alertClassChatLimit: settings.alertClassChatLimit,
    alertClassOverdueCrm: settings.alertClassOverdueCrm,
    // Owner-console only — must sync so Express runtime matches Site Controls.
    enableOwnerAssistant: settings.enableOwnerAssistant,
    enableOwnerAssistantForDelegates: settings.enableOwnerAssistantForDelegates,
  };
}
