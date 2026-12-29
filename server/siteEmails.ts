/** Turns what happened on the site into a finished email. Looks and wording live in emailTemplates.ts and emailCopy.ts. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getVoiceLocale, isVoiceLocaleId } from '../src/utils/voiceLocales.ts';
import type { SiteLocaleId } from '../src/i18n/locales.ts';
import type { CodePurpose } from './emailCopy.ts';
import { isBookingOpen } from './distributedStore.ts';
import { parseEmailAccent, parseEmailTheme, type EmailAccent } from './emailTheme.ts';
import {
  codeEmail,
  EMAIL_LOGO_CID,
  EMAIL_LOGO_FILE,
  EMAIL_SITE_URL,
  ownerEmail,
  receiptEmail,
  replyEmail,
  type EmailStyle,
  type RenderedEmail,
} from './emailTemplates.ts';
import type { OtpPendingPayload, VisitorTelemetryReport } from './telemetry.ts';
import type { DigestAlertItem } from './ownerNotify.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CODE_MINUTES = 10;

export interface Look {
  theme?: unknown;
  accent?: unknown;
  locale?: unknown;
}
/** An email plus the accent its attached logo needs. */
export interface SiteEmail extends RenderedEmail {
  accent: EmailAccent;
}

export function parseEmailLocale(value: unknown): SiteLocaleId {
  return isVoiceLocaleId(value) ? value : 'en-US';
}

const styleOf = (look: Look): EmailStyle => ({
  theme: parseEmailTheme(look.theme),
  accent: parseEmailAccent(look.accent),
  locale: parseEmailLocale(look.locale),
  booking: isBookingOpen(),
});
const withAccent = (style: { accent: EmailAccent }, mail: RenderedEmail): SiteEmail => ({ ...mail, accent: style.accent });

const logoCache = new Map<EmailAccent, Buffer | null>();
/** The site's own logo file. The production image has only `dist`, where the build copies `public`. */
export function emailLogo(accent: EmailAccent): { filename: string; content: Buffer; cid: string } | null {
  if (!logoCache.has(accent)) {
    const file = ['public', 'dist'].map((dir) => path.join(ROOT, dir, EMAIL_LOGO_FILE[accent])).find((p) => fs.existsSync(p));
    logoCache.set(accent, file ? fs.readFileSync(file) : null);
  }
  const content = logoCache.get(accent);
  return content ? { filename: 'mohammed-sufyan-logo.png', content, cid: EMAIL_LOGO_CID } : null;
}

/** Without the file, point at the copy on the site instead of showing a broken picture. */
export function htmlWithHostedLogo(html: string, accent: EmailAccent): string {
  return html.replaceAll(`cid:${EMAIL_LOGO_CID}`, `${EMAIL_SITE_URL}/${EMAIL_LOGO_FILE[accent]}`);
}

export type CodeAction = OtpPendingPayload['action'] | 'contact' | 'chat';
const ACTION_PURPOSE: Record<CodeAction, CodePurpose> = {
  pdf: 'cv',
  print: 'cv',
  ats: 'cv',
  install: 'install',
  architecture: 'architecture',
  casestudies: 'caseStudies',
  rolefit: 'roleFit',
  booking: 'booking',
  contact: 'contact',
  chat: 'liveChat',
};

export function visitorCodeEmail(d: Look & { name: string; code: string; purpose: CodeAction; timeZone?: string }): SiteEmail {
  const style = styleOf(d);
  return withAccent(style, codeEmail(style, { name: d.name, code: d.code, purpose: ACTION_PURPOSE[d.purpose], minutes: CODE_MINUTES, at: new Date(), timeZone: d.timeZone }));
}

export function visitorReceiptEmail(d: Look & { name: string; messageId: string; subject: string; message: string; timeZone?: string }): SiteEmail {
  const style = styleOf(d);
  return withAccent(style, receiptEmail(style, { name: d.name, reference: d.messageId, subject: d.subject || '-', message: d.message, at: new Date(), timeZone: d.timeZone }));
}

export function visitorReplyEmail(d: Look & { name: string; subject: string; body: string; original?: string }): SiteEmail {
  // Replies to older messages that never recorded a mode stay light.
  const style = styleOf({ ...d, theme: d.theme ?? 'light' });
  return withAccent(style, replyEmail(style, { name: d.name, subject: d.subject, body: d.body, original: d.original?.slice(0, 2000) }));
}

const mailto = (email: string, subject: string) => `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}`;

export function ownerInquiryEmail(
  d: Look & { subjectLine: string; name: string; email: string; phone?: string; subject?: string; message: string; messageId?: string; note?: string; at: string }
): SiteEmail {
  const style = styleOf(d);
  return withAccent(
    style,
    ownerEmail(style, {
      subject: d.subjectLine,
      title: `New message from ${d.name}`,
      message: d.message,
      rows: [
        ['From', d.name],
        ['Email', d.email],
        ['Phone', d.phone || 'Not provided'],
        ['Subject', d.subject || 'Not provided'],
        ['Site language', getVoiceLocale(style.locale).label],
        ['Reference', d.messageId ?? ''],
        ['Received', d.at],
        ['Details', d.note ?? ''],
      ],
      action: { label: `Reply to ${d.name}`, href: mailto(d.email, `Re: ${d.subject || 'Your message'}`) },
    })
  );
}

export function ownerAccessEmail(
  d: Look & {
    subjectLine: string;
    title: string;
    name?: string;
    email?: string;
    phone?: string;
    reason: string;
    action: string;
    format: string;
    verification: string;
    location: string;
    at: string;
    telemetry: VisitorTelemetryReport;
  }
): SiteEmail {
  const style = styleOf(d);
  const { ip, risk, ...visit } = d.telemetry;
  return withAccent(
    style,
    ownerEmail(style, {
      subject: d.subjectLine,
      title: d.title,
      level: risk.isVpnSuspected || risk.riskLevel === 'high' ? 'warning' : undefined,
      message: d.reason,
      messageLabel: 'Their reason',
      rows: [
        ['Name', d.name || 'Not provided'],
        ['Email', d.email || 'Not provided'],
        ['Phone', d.phone || 'Not provided'],
        ['Action', `${d.action} (${d.format})`],
        ['Email check', d.verification],
        ['Risk', `${risk.riskLevel}${risk.isVpnSuspected ? ', VPN or proxy suspected' : ''}`],
        ['Risk signals', risk.riskReasons.join(', ')],
        ['Location', d.location],
        ['IP address', ip.ipAddress || 'Unknown'],
        ['Network', [ip.isp, ip.asn && `(${ip.asn})`].filter(Boolean).join(' ')],
        ['Time zones', `${ip.timezone || 'Unknown'} (network), ${visit.clientTimezone || 'Unknown'} (browser)`],
        ['Came from', visit.referrer || 'Direct'],
        ['Device', [visit.clientLanguage, visit.clientScreen].filter(Boolean).join(', ')],
        ['Browser', visit.userAgent.slice(0, 180)],
        ['Reference', visit.downloadId],
        ['Session', visit.sessionId],
        ['Time', d.at],
      ],
      action: d.email ? { label: `Email ${d.name || d.email}`, href: mailto(d.email, 'Following up from my portfolio') } : undefined,
    })
  );
}

const CONSOLE = { label: 'Open the owner console', href: `${EMAIL_SITE_URL}/#owner/chat` };

export function ownerAlertEmail(d: Look & { subjectLine: string; level: 'urgent' | 'warning'; title: string; detail: string; at: string }): SiteEmail {
  const style = styleOf(d);
  return withAccent(
    style,
    ownerEmail(style, { subject: d.subjectLine, title: d.title, level: d.level, message: d.detail, messageLabel: 'Details', rows: [['Time', d.at]], action: CONSOLE })
  );
}

export function ownerDigestEmail(d: Look & { subjectLine: string; queued: DigestAlertItem[]; body: string }): SiteEmail {
  const style = styleOf(d);
  return withAccent(
    style,
    ownerEmail(style, {
      subject: d.subjectLine,
      title: 'Your site summary',
      intro: d.queued.length ? `${d.queued.length} ${d.queued.length === 1 ? 'alert' : 'alerts'} since the last summary.` : undefined,
      items: d.queued.map((item) => ({ title: item.title, detail: `${item.detail}\n${new Date(item.createdAtMs).toUTCString()}` })),
      message: d.body,
      messageLabel: 'Activity',
      action: CONSOLE,
    })
  );
}
