import { describe, expect, it } from 'vitest';
import {
  chatRegistrationBlocked,
  chatVerificationNotice,
  chatWelcomeDetailsCopy,
} from './chatAccessGate';

describe('chatAccessGate', () => {
  it('shows OTP unavailable only when mail transport is down and OTP is required', () => {
    expect(
      chatVerificationNotice({
        requireOtpForChat: true,
        otpSupported: false,
        liveChatEnabled: true,
        liveChatAvailable: false,
      })
    ).toMatch(/Email OTP is temporarily unavailable/i);
  });

  it('does not blame OTP when mail works but live sessions are disabled', () => {
    const notice = chatVerificationNotice({
      requireOtpForChat: true,
      otpSupported: true,
      liveChatEnabled: false,
      liveChatAvailable: false,
    });
    expect(notice).toBeTruthy();
    expect(notice).not.toMatch(/Email OTP/i);
    expect(notice).toMatch(/live chat sessions|Site Controls|contact form/i);
  });

  it('still explains sessions are off when OTP requirement is already disabled', () => {
    const notice = chatVerificationNotice({
      requireOtpForChat: false,
      otpSupported: true,
      liveChatEnabled: false,
      liveChatAvailable: false,
    });
    expect(notice).toBeTruthy();
    expect(notice).not.toMatch(/Email OTP is temporarily unavailable|one-time code|verify your email/i);
    expect(notice).toMatch(/live chat sessions|Site Controls/i);
    expect(notice).toMatch(/OTP is a separate toggle/i);
  });

  it('returns no notice when verified chat sessions are available', () => {
    expect(
      chatVerificationNotice({
        requireOtpForChat: true,
        otpSupported: true,
        liveChatEnabled: true,
        liveChatAvailable: true,
      })
    ).toBeNull();
  });

  it('returns no notice when OTP is off and live sessions are available', () => {
    expect(
      chatVerificationNotice({
        requireOtpForChat: false,
        otpSupported: false,
        liveChatEnabled: true,
        liveChatAvailable: true,
      })
    ).toBeNull();
  });

  it('blocks registration when OTP is required but mail is down', () => {
    expect(
      chatRegistrationBlocked({
        requireOtpForChat: true,
        otpSupported: false,
        liveChatEnabled: true,
        liveChatAvailable: false,
      })
    ).toBe(true);
  });

  it('blocks registration when live chat sessions are unavailable', () => {
    expect(
      chatRegistrationBlocked({
        requireOtpForChat: true,
        otpSupported: true,
        liveChatEnabled: false,
        liveChatAvailable: false,
      })
    ).toBe(true);
  });

  it('allows registration when live chat is available', () => {
    expect(
      chatRegistrationBlocked({
        requireOtpForChat: true,
        otpSupported: true,
        liveChatEnabled: true,
        liveChatAvailable: true,
      })
    ).toBe(false);
  });

  it('allows registration when OTP is off even if mail transport is down', () => {
    expect(
      chatRegistrationBlocked({
        requireOtpForChat: false,
        otpSupported: false,
        liveChatEnabled: true,
        liveChatAvailable: true,
      })
    ).toBe(false);
  });

  it('welcome copy mentions OTP only when OTP is required', () => {
    expect(chatWelcomeDetailsCopy(true)).toMatch(/one-time code/i);
    expect(chatWelcomeDetailsCopy(false)).not.toMatch(/one-time code|OTP|verify your email/i);
    expect(chatWelcomeDetailsCopy(false)).toMatch(/no email code/i);
  });
});
