import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EMAIL_COPY } from './emailCopy';
import {
  emailLogo,
  htmlWithHostedLogo,
  ownerAccessEmail,
  ownerAlertEmail,
  ownerDigestEmail,
  ownerInquiryEmail,
  parseEmailLocale,
  visitorCodeEmail,
  visitorReceiptEmail,
  visitorReplyEmail,
} from './siteEmails';
import type { VisitorTelemetryReport } from './telemetry';

const look = { theme: 'light', accent: 'amber', locale: 'hi-IN' };

describe('site emails', () => {
  it('names the right purpose for every code', () => {
    const want = {
      pdf: 'cv', print: 'cv', ats: 'cv', install: 'install', architecture: 'architecture',
      casestudies: 'caseStudies', rolefit: 'roleFit', booking: 'booking', contact: 'contact', chat: 'liveChat',
    } as const;
    for (const [action, purpose] of Object.entries(want)) {
      const mail = visitorCodeEmail({ ...look, name: 'Alex', code: '482913', purpose: action as keyof typeof want });
      expect(mail.text).toContain(EMAIL_COPY['hi-IN'].purposes[purpose]);
      expect(mail.accent).toBe('amber');
    }
  });

  it('falls back to English for an unknown language', () => {
    expect(parseEmailLocale('xx')).toBe('en-US');
    expect(parseEmailLocale('<script>')).toBe('en-US');
    expect(parseEmailLocale(undefined)).toBe('en-US');
    expect(parseEmailLocale('ta-IN')).toBe('ta-IN');
  });

  it('attaches the real logo file for each accent', () => {
    const file = (name: string) => fs.readFileSync(path.join(__dirname, '../public', name));
    expect(emailLogo('cyan')?.content.equals(file('pwa-192x192.png'))).toBe(true);
    expect(emailLogo('amber')?.content.equals(file('pwa-192x192-amber.png'))).toBe(true);
    expect(htmlWithHostedLogo('<img src="cid:brand-logo">', 'amber')).toBe('<img src="https://www.mohammedsufyan.com/pwa-192x192-amber.png">');
  });

  it('greets once when a reply already has a greeting', () => {
    const base = { ...look, locale: 'en-US', name: 'Alex Morgan', subject: 'Re: Role' };
    expect(visitorReplyEmail({ ...base, body: 'Hi Alex,\nTuesday works.' }).text).not.toContain('Hello Alex Morgan');
    expect(visitorReplyEmail({ ...base, body: 'Tuesday works.' }).text).toContain('Hello Alex Morgan,');
  });

  it('keeps replies light when the message has no recorded mode', () => {
    expect(visitorReplyEmail({ name: 'A', subject: 'Re: x', body: 'Yes' }).html).toContain('content="light"');
  });

  it('gives the visitor a copy and the owner the details', () => {
    const receipt = visitorReceiptEmail({ ...look, name: 'Alex', messageId: 'MSG-1', subject: 'Role', message: 'Hello there' });
    expect(receipt.subject).toContain('MSG-1');
    expect(receipt.text).toContain('Hello there');
    const owner = ownerInquiryEmail({
      ...look, subjectLine: '[Portfolio Inquiry] Role', name: 'Alex', email: 'alex@example.com', subject: 'Role', message: 'Hello there', messageId: 'MSG-1', at: 'now',
    });
    expect(owner.html).toContain('mailto:alex%40example.com?subject=Re%3A%20Role');
    expect(owner.text).toContain('Site language: Hindi');
  });

  it('flags risky access, urgent alerts and the summary', () => {
    const telemetry = {
      downloadId: 'D1', sessionId: 'S1', ip: { ipAddress: '203.0.113.9', isp: 'Example', asn: 'AS1', timezone: 'UTC' },
      risk: { isVpnSuspected: true, riskLevel: 'high', riskReasons: ['VPN'] }, clientTimezone: 'UTC', clientLanguage: 'en',
      clientScreen: '1x1', referrer: '', userAgent: 'UA', verificationStatus: 'otp_verified',
    } as unknown as VisitorTelemetryReport;
    const access = ownerAccessEmail({
      ...look, subjectLine: 's', title: 'CV opened', name: 'Alex', email: 'alex@example.com', reason: 'Hiring', action: 'PDF', format: 'Full',
      verification: 'Code entered', location: 'Testville', at: 'now', telemetry,
    });
    expect(access.text).toMatch(/^WARNING/);
    expect(access.text).toContain('203.0.113.9');
    expect(ownerAlertEmail({ subjectLine: 's', level: 'urgent', title: 'T', detail: 'D', at: 'now' }).html).toContain('Urgent');
    const digest = ownerDigestEmail({
      subjectLine: 's', queued: [{ id: '1', eventType: 'new_inquiry', alertClass: 'digest', title: 'New inquiry', detail: 'Alex', createdAtMs: 0 }], body: 'Views: 4',
    });
    expect(digest.text).toContain('1 alert since');
    expect(digest.text).toContain('Views: 4');
  });
});
