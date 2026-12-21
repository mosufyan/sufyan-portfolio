import { describe, expect, it } from 'vitest';
import { isSessionExpiredResponse } from './chatSessionExpiry';

describe('isSessionExpiredResponse', () => {
  it('treats 404 as expired/gone so closed sessions force reverify', () => {
    expect(isSessionExpiredResponse(404, { error: 'Chat session not found.' })).toBe(true);
  });

  it('matches lowercase and uppercase SESSION_EXPIRED codes', () => {
    expect(isSessionExpiredResponse(401, { code: 'session_expired' })).toBe(true);
    expect(isSessionExpiredResponse(401, { code: 'SESSION_EXPIRED' })).toBe(true);
  });

  it('matches receipt-required copy used by voice realtime branches', () => {
    expect(
      isSessionExpiredResponse(401, {
        error: 'Chat session receipt required.',
        code: 'SESSION_EXPIRED',
      })
    ).toBe(true);
  });

  it('ignores unrelated 401/429 errors', () => {
    expect(isSessionExpiredResponse(401, { error: 'Unauthorized owner.' })).toBe(false);
    expect(isSessionExpiredResponse(429, { error: 'Too many requests' })).toBe(false);
    expect(isSessionExpiredResponse(200, { code: 'session_expired' })).toBe(false);
  });
});
