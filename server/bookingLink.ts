/**
 * Hands the owner's scheduling link to visitors who passed the email-OTP gate.
 * While requireOtpForBooking is on, the link is left out of portfolio_settings/public
 * (toPublicPortfolioSettings), so this endpoint is the only way to obtain it.
 */
import type { Request, Response } from 'express';
import { normalizeBookingUrl } from '../src/utils/booking.ts';
import type { SessionReceiptPayload } from './telemetry.ts';

export interface BookingPolicy {
  incidentMode: boolean;
  enableBooking?: boolean;
  bookingUrl?: string;
  requireOtpForBooking?: boolean;
}

export interface BookingLinkDeps {
  loadPolicy: () => Promise<BookingPolicy>;
  verifyReceipt: (token: string) => SessionReceiptPayload | null;
  rejectOrigin: (req: Request, res: Response) => boolean;
  /** Resolves true when the request was already answered with 429. */
  rateLimited: (req: Request, res: Response) => Promise<boolean>;
}

/** POST { sessionReceipt } → { url } */
export function createBookingLinkHandler(deps: BookingLinkDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      if (!req.is('application/json')) {
        res.status(415).json({ error: 'Content-Type must be application/json.' });
        return;
      }
      if (deps.rejectOrigin(req, res)) return;
      if (await deps.rateLimited(req, res)) return;

      const policy = await deps.loadPolicy();
      const url = policy.enableBooking && !policy.incidentMode ? normalizeBookingUrl(policy.bookingUrl) : '';
      if (!url) {
        res.status(404).json({ error: 'Booking is not available right now. Please use the contact form.' });
        return;
      }
      if (policy.requireOtpForBooking !== false) {
        const token = (req.body as { sessionReceipt?: unknown } | undefined)?.sessionReceipt;
        const receipt =
          typeof token === 'string' && token.length <= 4096 ? deps.verifyReceipt(token) : null;
        // Receipts are also issued after a domain check alone; only an entered code counts here.
        if (receipt?.verificationStatus !== 'otp_verified') {
          res.status(401).json({ error: 'Session verification expired. Please re-verify.' });
          return;
        }
      }
      res.status(200).json({ url });
    } catch {
      res.status(500).json({ error: 'Unable to open the booking page. Please retry.' });
    }
  };
}
