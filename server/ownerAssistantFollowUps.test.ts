import { describe, expect, it } from 'vitest';
import {
  buildOwnerAssistantFollowUps,
  buildOwnerAssistantWriteFollowUps,
  detectOwnerFollowUpStage,
  listOwnerAssistantSuggestions,
} from './ownerAssistantFollowUps.ts';

describe('ownerAssistantFollowUps', () => {
  it('exposes four to five starter suggestions', () => {
    const starters = listOwnerAssistantSuggestions();
    expect(starters.length).toBeGreaterThanOrEqual(4);
    expect(starters.length).toBeLessThanOrEqual(5);
    expect(starters.join(' ').toLowerCase()).toMatch(/cisco|crm|messages|site controls/);
    expect(starters.join(' ').toLowerCase()).not.toMatch(/architecture stack/);
  });

  it('returns contextual console follow-ups after a CRM ask', () => {
    const chips = buildOwnerAssistantFollowUps('Summarize open CRM follow-ups');
    expect(chips.length).toBeGreaterThanOrEqual(3);
    expect(chips.length).toBeLessThanOrEqual(4);
    expect(chips.join(' ').toLowerCase()).toMatch(/message|crm|funnel|reply|draft/);
    expect(chips.join(' ').toLowerCase()).not.toMatch(/summarize open crm follow-ups/);
  });

  it('after unreplied/list reply, offers draft as the next step', () => {
    const reply =
      'You have 2 unreplied inquiries.\n- **MSG-AAA** from a@example.com — Leadership Discussion\n- **MSG-BBB** from b@example.com — Speaking request';
    expect(
      detectOwnerFollowUpStage('Which messages have I not replied to?', { assistantReply: reply })
    ).toBe('messages_unreplied');
    const chips = buildOwnerAssistantFollowUps('Which messages have I not replied to?', {
      assistantReply: reply,
    });
    expect(chips[0]?.toLowerCase()).toMatch(/draft/);
    expect(chips.join(' ').toLowerCase()).toMatch(/draft.*reply|unreplied|shortlisted|crm/);
  });

  it('after a draft reply, offers post/send as the next step', () => {
    const reply =
      'Draft ready for **MSG-FE4C1A3F**\n- **Subject:** Re: Leadership Discussion\n- **Body:** Thanks for reaching out — happy to connect.';
    expect(
      detectOwnerFollowUpStage('Draft an owner reply for the latest message', {
        assistantReply: reply,
      })
    ).toBe('messages_draft');
    const chips = buildOwnerAssistantFollowUps('Draft an owner reply for the latest message', {
      assistantReply: reply,
    });
    expect(chips[0]?.toLowerCase()).toMatch(/post|send/);
    expect(chips.join(' ').toLowerCase()).toMatch(/post|revise|draft/);
  });

  it('after send is proposed, offers awaiting_confirm write chips', () => {
    const chips = buildOwnerAssistantFollowUps('ok post the reply', {
      pendingOp: 'messages.sendOwnerReply',
      assistantReply: 'Proposed send — confirm in the card.',
    });
    expect(detectOwnerFollowUpStage('ok post the reply', { pendingOp: 'messages.sendOwnerReply' })).toBe(
      'write_awaiting_confirm'
    );
    expect(chips.join(' ').toLowerCase()).toMatch(/risk|cancel|crm|message/);
  });

  it('write lifecycle chips: awaiting_confirm → applied → cancelled', () => {
    const awaiting = buildOwnerAssistantWriteFollowUps({
      writeStage: 'awaiting_confirm',
      op: 'messages.sendOwnerReply',
    });
    const applied = buildOwnerAssistantWriteFollowUps({
      writeStage: 'applied',
      op: 'messages.sendOwnerReply',
    });
    const cancelled = buildOwnerAssistantWriteFollowUps({
      writeStage: 'cancelled',
      op: 'messages.sendOwnerReply',
    });
    expect(awaiting.join(' ').toLowerCase()).toMatch(/risk|cancel/);
    expect(applied.join(' ').toLowerCase()).toMatch(/draft|crm|funnel|message/);
    expect(cancelled.join(' ').toLowerCase()).toMatch(/revise|propose|draft/);
    expect(awaiting).not.toEqual(applied);
    expect(applied).not.toEqual(cancelled);

    const settingsApplied = buildOwnerAssistantFollowUps('confirmed', {
      writeStage: 'applied',
      op: 'settings.patch',
    });
    expect(settingsApplied.join(' ').toLowerCase()).toMatch(/site controls|locale|delegate|funnel/);
  });

  it('keeps message chips after post/send reply follow-ups', () => {
    const chips = buildOwnerAssistantFollowUps('ok post the reply');
    expect(chips.join(' ').toLowerCase()).toMatch(/message|crm|funnel|reply|inbox|draft|post/);
  });

  it('returns portfolio follow-ups after a Cisco role ask', () => {
    const chips = buildOwnerAssistantFollowUps('What is Mohammed’s current role at Cisco?');
    expect(chips.length).toBeGreaterThanOrEqual(3);
    expect(chips.join(' ').toLowerCase()).toMatch(/cisco|before|hcl|security|zero trust|cloud/);
    expect(chips.join(' ').toLowerCase()).not.toMatch(/current role at cisco/);
  });

  it('varies follow-ups by prior ask topic', () => {
    const crm = buildOwnerAssistantFollowUps('List recent contact messages');
    const certs = buildOwnerAssistantFollowUps('What certifications does he hold?');
    const role = buildOwnerAssistantFollowUps('What is Mohammed’s current role at Cisco?');
    expect(crm).not.toEqual(certs);
    expect(certs).not.toEqual(role);
  });
});
