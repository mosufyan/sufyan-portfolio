import { describe, expect, it } from 'vitest';
import { DEFAULT_PORTFOLIO_SETTINGS } from './ownerGovernance.ts';
import { buildOwnerPolicySyncPayload } from './ownerPolicySync.ts';

describe('buildOwnerPolicySyncPayload', () => {
  it('includes owner assistant flags so the API runtime can enable', () => {
    const payload = buildOwnerPolicySyncPayload([], {
      ...DEFAULT_PORTFOLIO_SETTINGS,
      enableOwnerAssistant: true,
      enableOwnerAssistantForDelegates: true,
    });
    expect(payload.enableOwnerAssistant).toBe(true);
    expect(payload.enableOwnerAssistantForDelegates).toBe(true);
  });

  it('defaults assistant flags off when settings leave them off', () => {
    const payload = buildOwnerPolicySyncPayload([], DEFAULT_PORTFOLIO_SETTINGS);
    expect(payload.enableOwnerAssistant).toBe(false);
    expect(payload.enableOwnerAssistantForDelegates).toBe(false);
  });

  it('syncs the case-study switches and forces the OTP gate on in incident mode', () => {
    const off = buildOwnerPolicySyncPayload([], {
      ...DEFAULT_PORTFOLIO_SETTINGS,
      enableCaseStudies: false,
      requireOtpForCaseStudies: false,
    });
    expect(off.enableCaseStudies).toBe(false);
    expect(off.requireOtpForCaseStudies).toBe(false);

    const incident = buildOwnerPolicySyncPayload([], {
      ...DEFAULT_PORTFOLIO_SETTINGS,
      requireOtpForCaseStudies: false,
      incidentMode: true,
    });
    expect(incident.requireOtpForCaseStudies).toBe(true);
  });
});
