import { describe, expect, it } from 'vitest';
import { planMessagesCrmUpdate, planMessagesTriageUpdate } from './ownerAssistantOps.ts';

describe('ownerAssistantOps message plan helpers', () => {
  it('triage plan omits ownerNote when not provided', () => {
    const plan = planMessagesTriageUpdate({
      messageId: 'MSG-1234',
      triageStatus: 'shortlisted',
    });
    expect(plan).toEqual({
      messageId: 'MSG-1234',
      triageStatus: 'shortlisted',
    });
    expect(plan && 'ownerNote' in plan).toBe(false);
  });

  it('triage plan keeps ownerNote when provided', () => {
    const plan = planMessagesTriageUpdate({
      messageId: 'MSG-1234',
      triageStatus: 'done',
      ownerNote: 'Called back',
    });
    expect(plan?.ownerNote).toBe('Called back');
  });

  it('crm plan does not default triage/note or wipe omitted CRM fields', () => {
    const plan = planMessagesCrmUpdate({
      messageId: 'MSG-9999',
      leadCompany: 'Acme',
    });
    expect(plan).toEqual({
      messageId: 'MSG-9999',
      crm: { leadCompany: 'Acme' },
    });
    expect(plan && 'triageStatus' in plan).toBe(false);
    expect(plan && 'ownerNote' in plan).toBe(false);
    expect(plan?.crm).not.toHaveProperty('leadRole');
  });
});
