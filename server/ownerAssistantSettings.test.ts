import { describe, expect, it } from 'vitest';
import { DEFAULT_PORTFOLIO_SETTINGS } from '../src/utils/ownerGovernance.ts';
import { describeOwnerAction, settingsPatchRisk } from '../src/utils/ownerAssistantActions.ts';
import { sanitizeSettingsPatch, settingsPatchSchema } from './ownerAssistantSettings.ts';

/** Deliberately left to the console: see ownerAssistantSettings.ts. */
const CONSOLE_ONLY = /model|voiceid|^alert|voice(Agent)?(Id|Name)/i;

describe('owner assistant settings', () => {
  it('can change every on/off Site Control, so new ones are never forgotten', () => {
    const schema = JSON.stringify(settingsPatchSchema());
    const missing = Object.entries(DEFAULT_PORTFOLIO_SETTINGS)
      .filter(([key, value]) => typeof value === 'boolean' && !CONSOLE_ONLY.test(key) && !schema.includes(`"${key}"`))
      .map(([key]) => key);
    expect(missing).toEqual([]);
    expect(schema).toContain('"enableBooking"');
  });

  it('lets the assistant turn the arcade on, pick games by title and feature one', () => {
    const current = { ...DEFAULT_PORTFOLIO_SETTINGS } as never;
    expect(sanitizeSettingsPatch({ enableArcade: true }, current)).toEqual({ enableArcade: true });
    expect(sanitizeSettingsPatch({ arcadeGamesEnabled: ['Techle', 'scale it', 'Scale It!'] }, current)).toEqual({
      arcadeGamesEnabled: ['techle', 'scale-it'],
    });
    expect(sanitizeSettingsPatch({ arcadeFeaturedGame: 'Techle' }, current)).toEqual({ arcadeFeaturedGame: 'techle' });
    expect(sanitizeSettingsPatch({ arcadeGamesEnabled: ['not-a-game'] }, current)).toBeNull();
    expect(sanitizeSettingsPatch({ arcadeFeaturedGame: 'not-a-game' }, current)).toBeNull();
  });

  it('lets the assistant turn case studies off and pick them by title', () => {
    const current = { ...DEFAULT_PORTFOLIO_SETTINGS } as never;
    expect(sanitizeSettingsPatch({ enableCaseStudies: false }, current)).toEqual({ enableCaseStudies: false });
    expect(sanitizeSettingsPatch({ caseStudiesEnabled: ['Security data platform', 'security-document-search'] }, current)).toEqual({
      caseStudiesEnabled: ['security-data-platform', 'security-document-search'],
    });
    expect(sanitizeSettingsPatch({ caseStudiesEnabled: [] }, current)).toEqual({ caseStudiesEnabled: [] });
    expect(sanitizeSettingsPatch({ caseStudiesEnabled: ['not-a-study'] }, current)).toBeNull();
  });

  it('drops unknown keys', () => {
    const patch = sanitizeSettingsPatch({ enableBooking: true, hacked: 1 } as never, { ...DEFAULT_PORTFOLIO_SETTINGS } as never);
    expect(JSON.stringify(patch)).not.toContain('hacked');
  });

  it('marks turning off an OTP gate as high risk and Book a call as medium', () => {
    expect(settingsPatchRisk({ requireOtpForChat: false })).toBe('high');
    expect(settingsPatchRisk({ incidentMode: true })).toBe('high');
    expect(settingsPatchRisk({ enableBooking: false })).toBe('medium');
    expect(settingsPatchRisk({ requireOtpForChat: true })).toBe('low');
  });

  it('says what happened in plain words', () => {
    const view = describeOwnerAction({ op: 'settings.patch', summary: '', before: { enableBooking: true }, after: { enableBooking: false } });
    expect(view.done).toMatch(/book a call/i);
    expect(`${view.title} ${view.done} ${view.cancelled}`).not.toMatch(/enableBooking|[{}]/);
  });
});
