import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { createBookingLinkHandler, type BookingPolicy } from './bookingLink.ts';
import { signSessionReceipt, verifySessionReceipt, type VerificationStatus } from './telemetry.ts';

const SECRET = 'test-secret';
const URL_ = 'https://cal.com/someone/30min';

function receipt(verificationStatus: VerificationStatus, issuedAt = Date.now(), secret = SECRET) {
  return signSessionReceipt(
    { sessionId: 's1', name: 'A', email: 'a@example.com', phone: '', reason: 'intro', verificationStatus, issuedAt },
    secret
  );
}

async function call(policy: Partial<BookingPolicy>, body: unknown = {}, json = true) {
  let status = 0;
  let payload: Record<string, unknown> = {};
  const res = {
    setHeader() {},
    status(code: number) {
      status = code;
      return res;
    },
    json(value: Record<string, unknown>) {
      payload = value;
      return res;
    },
  };
  const handler = createBookingLinkHandler({
    loadPolicy: async () => ({
      incidentMode: false,
      enableBooking: true,
      bookingUrl: URL_,
      requireOtpForBooking: true,
      ...policy,
    }),
    verifyReceipt: (token) => verifySessionReceipt(token, SECRET),
    rejectOrigin: () => false,
    rateLimited: async () => false,
  });
  await handler({ is: () => json, body } as unknown as Request, res as unknown as Response);
  return { status, payload };
}

describe('booking link endpoint', () => {
  it('returns the link for a receipt backed by an entered email code', async () => {
    expect(await call({}, { sessionReceipt: receipt('otp_verified') })).toEqual({
      status: 200,
      payload: { url: URL_ },
    });
  });

  it.each([
    ['no receipt', undefined],
    ['a domain-check receipt', receipt('mx_verified')],
    ['an expired receipt', receipt('otp_verified', 0)],
    ['a forged receipt', receipt('otp_verified', Date.now(), 'other')],
    ['a non-string receipt', { a: 1 }],
  ])('refuses %s and never reveals the link', async (_name, sessionReceipt) => {
    const { status, payload } = await call({}, { sessionReceipt });
    expect(status).toBe(401);
    expect(JSON.stringify(payload)).not.toContain('cal.com');
  });

  it('requires a code when the owner setting has not been synced yet', async () => {
    expect((await call({ requireOtpForBooking: undefined })).status).toBe(401);
  });

  it('skips the code only when the owner turned it off', async () => {
    expect((await call({ requireOtpForBooking: false })).status).toBe(200);
  });

  it('is unavailable when off, unset, invalid, or in incident mode', async () => {
    const body = { sessionReceipt: receipt('otp_verified') };
    for (const policy of [
      { enableBooking: false },
      { bookingUrl: '' },
      { bookingUrl: 'https://example.com/x' },
      { incidentMode: true },
    ]) {
      expect((await call(policy, body)).status).toBe(404);
    }
  });

  it('rejects non-JSON requests', async () => {
    expect((await call({}, {}, false)).status).toBe(415);
  });
});
