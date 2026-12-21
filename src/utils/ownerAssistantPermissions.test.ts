import { describe, expect, it } from 'vitest';
import {
  canAssistantAccess,
  sanitizeAssistantPermissions,
  OWNER_ASSISTANT_AREAS,
} from './ownerAssistantPermissions.ts';

describe('ownerAssistantPermissions', () => {
  it('lists all console areas from the spec', () => {
    expect(OWNER_ASSISTANT_AREAS).toEqual([
      'cms',
      'settings',
      'rules',
      'messages',
      'downloads',
      'chat',
      'funnel',
      'alerts',
      'audit',
      'delegates',
      'profile',
    ]);
  });

  it('primary owner has full access when feature enabled', () => {
    expect(
      canAssistantAccess(
        { kind: 'primary', featureEnabled: true },
        'cms',
        'write'
      )
    ).toBe(true);
  });

  it('denies everyone when feature disabled', () => {
    expect(
      canAssistantAccess(
        { kind: 'primary', featureEnabled: false },
        'cms',
        'read'
      )
    ).toBe(false);
  });

  it('delegate requires master + area write', () => {
    const actor = {
      kind: 'delegate' as const,
      featureEnabled: true,
      delegatesEnabled: true,
      permissions: sanitizeAssistantPermissions({
        cms: { read: true, write: true },
        audit: { read: true, write: false },
      }),
    };
    expect(canAssistantAccess(actor, 'cms', 'write')).toBe(true);
    expect(canAssistantAccess(actor, 'audit', 'write')).toBe(false);
    expect(canAssistantAccess(actor, 'settings', 'read')).toBe(false);
  });

  it('write implies read', () => {
    const perms = sanitizeAssistantPermissions({
      rules: { read: false, write: true },
    });
    expect(perms.rules).toEqual({ read: true, write: true });
  });

  it('sanitize is idempotent', () => {
    const once = sanitizeAssistantPermissions({
      cms: { read: true, write: false },
      messages: { write: true },
    });
    expect(sanitizeAssistantPermissions(once)).toEqual(once);
  });

  it('delegates cannot gain delegates write via sanitize alone', () => {
    const perms = sanitizeAssistantPermissions({
      delegates: { read: true, write: true },
    });
    // stored shape may keep write true, but canAssistantAccess for delegate+delegates+write is false
    expect(
      canAssistantAccess(
        {
          kind: 'delegate',
          featureEnabled: true,
          delegatesEnabled: true,
          permissions: perms,
        },
        'delegates',
        'write'
      )
    ).toBe(false);
  });
});