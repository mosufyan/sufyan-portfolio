/**
 * Visitor-facing chat registration / OTP gate helpers.
 * Keep OTP-outage copy distinct from "live sessions disabled" so Site Controls
 * misconfiguration is not mistaken for a mail transport failure — and so turning
 * off Require OTP is never confused with disabling live chat sessions.
 */

export interface ChatAccessGateInput {
  requireOtpForChat: boolean;
  /** Outbound email transport can send OTP codes. */
  otpSupported: boolean;
  /**
   * Owner Site Controls “Enable live chat sessions” (`enableLiveChat`), independent
   * of whether OTP mail is ready.
   */
  liveChatEnabled: boolean;
  /** Verified/live chat path is enabled and ready for registration. */
  liveChatAvailable: boolean;
}

const LIVE_SESSIONS_OFF =
  'Live chat sessions are turned off in Site Controls. Turn on “Enable live chat sessions” (OTP is a separate toggle). Or use the contact form.';

/** Amber banner under the welcome CTA (null = no warning). */
export function chatVerificationNotice(input: ChatAccessGateInput): string | null {
  if (input.liveChatAvailable) return null;

  if (!input.liveChatEnabled) {
    return LIVE_SESSIONS_OFF;
  }

  if (input.requireOtpForChat && !input.otpSupported) {
    return 'Email OTP is temporarily unavailable. Please use the contact form instead.';
  }

  return LIVE_SESSIONS_OFF;
}

/** Whether the register / Send OTP action should be blocked. */
export function chatRegistrationBlocked(input: ChatAccessGateInput): boolean {
  if (!input.liveChatAvailable) return true;
  if (input.requireOtpForChat && !input.otpSupported) return true;
  return false;
}

/** Welcome-panel body copy; OTP language only when OTP is required. */
export function chatWelcomeDetailsCopy(requireOtpForChat: boolean): string {
  if (requireOtpForChat) {
    return 'To chat about Mohammed’s experience, skills, or opportunities, we’ll collect a few details and verify your email with a one-time code. Then you can ask questions with concise answers and suggested follow-ups.';
  }
  return 'To chat about Mohammed’s experience, skills, or opportunities, we’ll collect a few details (no email code required). Then you can ask questions with concise answers and suggested follow-ups.';
}
