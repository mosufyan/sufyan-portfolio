/**
 * "Book a call" scheduling link helpers.
 *
 * The owner pastes a public scheduling page URL in Site Controls. Only HTTPS links on
 * known scheduling hosts are accepted, so a mistyped or tampered setting cannot turn the
 * public button into a link to an arbitrary site.
 */

export const BOOKING_URL_MAX_LENGTH = 300;

/** Hosts (and their subdomains) accepted for the public booking link. */
export const BOOKING_ALLOWED_HOSTS = [
  'cal.com',
  'calendly.com',
  'calendar.app.google',
  'calendar.google.com',
  'zcal.co',
  'savvycal.com',
  'tidycal.com',
  'outlook.office.com',
] as const;

function isAllowedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return BOOKING_ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/**
 * Returns the normalized booking URL, or '' when the input is empty or not an accepted
 * HTTPS scheduling link.
 */
export function normalizeBookingUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > BOOKING_URL_MAX_LENGTH) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:') return '';
  if (parsed.username || parsed.password) return '';
  if (parsed.port) return '';
  if (!isAllowedHost(parsed.hostname)) return '';
  const href = parsed.toString();
  return href.length <= BOOKING_URL_MAX_LENGTH ? href : '';
}

/** Owner-facing validation message for the Site Controls field ('' when valid or empty). */
export function bookingUrlError(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > BOOKING_URL_MAX_LENGTH) {
    return `Booking link must be at most ${BOOKING_URL_MAX_LENGTH} characters.`;
  }
  if (normalizeBookingUrl(trimmed)) return '';
  return `Use an https:// link on a supported scheduler (${BOOKING_ALLOWED_HOSTS.join(', ')}).`;
}

export type BookingAccess = { mode: 'gated' } | { mode: 'link'; href: string };

/**
 * How visitors reach the scheduling page, or null when booking is off or misconfigured.
 * While the OTP gate is on, the public settings carry no link (toPublicPortfolioSettings).
 */
export function resolveBookingAccess(settings: {
  enableBooking: boolean;
  bookingUrl: string;
  requireOtpForBooking: boolean;
}): BookingAccess | null {
  if (!settings.enableBooking) return null;
  if (settings.requireOtpForBooking) return { mode: 'gated' };
  const href = normalizeBookingUrl(settings.bookingUrl);
  return href ? { mode: 'link', href } : null;
}
