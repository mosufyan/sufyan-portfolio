import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VOICE_LOCALE_ID,
  VOICE_LOCALE_IDS,
  getVoiceLocale,
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
  voiceLocaleReplyInstruction,
} from './voiceLocales';

describe('voiceLocales', () => {
  it('exposes the v1 catalog ids', () => {
    expect([...VOICE_LOCALE_IDS]).toEqual([
      'en-US',
      'en-GB',
      'hi-IN',
      'te-IN',
      'kn-IN',
      'ta-IN',
      'ur-IN',
      'ar-SA',
    ]);
  });

  it('sanitizes enabled locale lists and always keeps at least en-US when empty', () => {
    expect(sanitizeEnabledVoiceLocales(undefined)).toEqual([...VOICE_LOCALE_IDS]);
    expect(sanitizeEnabledVoiceLocales(['hi-IN', 'nope', 'te-IN', 'hi-IN'])).toEqual([
      'hi-IN',
      'te-IN',
    ]);
    expect(sanitizeEnabledVoiceLocales([])).toEqual([DEFAULT_VOICE_LOCALE_ID]);
  });

  it('resolves default locale within the enabled set', () => {
    expect(sanitizeVoiceLocaleDefault('en-GB', ['en-US', 'en-GB'])).toBe('en-GB');
    expect(sanitizeVoiceLocaleDefault('te-IN', ['en-US', 'hi-IN'])).toBe('en-US');
    expect(sanitizeVoiceLocaleDefault('', ['hi-IN'])).toBe('hi-IN');
  });

  it('resolves visitor locale against enabled list', () => {
    expect(resolveVoiceLocaleId('te-IN', ['en-US', 'te-IN'], 'en-US')).toBe('te-IN');
    expect(resolveVoiceLocaleId('hi-IN', ['en-US'], 'en-US')).toBe('en-US');
    expect(resolveVoiceLocaleId('garbage', ['en-GB'], 'en-GB')).toBe('en-GB');
  });

  it('projects public visitor options from enabled ids', () => {
    const options = listPublicVoiceLocales(['en-US', 'hi-IN']);
    expect(options).toEqual([
      { id: 'en-US', label: 'English (US)', nativeLabel: 'English (US)' },
      { id: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
    ]);
  });

  it('builds reply instructions for each locale', () => {
    expect(voiceLocaleReplyInstruction('en-GB')).toMatch(/British/i);
    expect(voiceLocaleReplyInstruction('hi-IN')).toMatch(/Hindi/i);
    expect(voiceLocaleReplyInstruction('kn-IN')).toMatch(/Kannada/i);
    expect(voiceLocaleReplyInstruction('ta-IN')).toMatch(/Tamil/i);
    expect(voiceLocaleReplyInstruction('ur-IN')).toMatch(/Urdu/i);
    expect(voiceLocaleReplyInstruction('ar-SA')).toMatch(/Arabic/i);
    expect(getVoiceLocale('te-IN').ttsLanguage).toBe('te');
    expect(getVoiceLocale('kn-IN').ttsLanguage).toBe('kn');
    expect(getVoiceLocale('ta-IN').sttLanguage).toBe('ta');
    expect(getVoiceLocale('ur-IN').ttsLanguage).toBe('ur');
    expect(getVoiceLocale('ar-SA').sttLanguage).toBe('ar');
  });
});
