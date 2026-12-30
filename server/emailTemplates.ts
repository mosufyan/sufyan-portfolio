/**
 * One branded template for every email: the exact site logo, the visitor's light or dark mode,
 * cyan or amber accent, and language. Tables and inline styles only, because mail apps drop the rest.
 */
import { EMAIL_COPY, type CodePurpose } from './emailCopy.ts';
import { getEmailPalette, type EmailAccent, type EmailPalette, type EmailTheme } from './emailTheme.ts';
import type { SiteLocaleId } from '../src/i18n/locales.ts';
import { PERSONAL_INFO } from '../src/data/portfolioData.ts';

export const EMAIL_SITE_URL = 'https://www.mohammedsufyan.com';
/** The logo travels inside the email (inline attachment), so it shows even when remote pictures are blocked. */
export const EMAIL_LOGO_CID = 'brand-logo';
/** Same files the site header uses. */
export const EMAIL_LOGO_FILE: Record<EmailAccent, string> = {
  cyan: 'pwa-192x192.png',
  amber: 'pwa-192x192-amber.png',
};

export interface EmailStyle {
  theme: EmailTheme;
  accent: EmailAccent;
  locale: SiteLocaleId;
  /** Adds "Book a call" to the signature. It opens the site's booking card, so the email code check there still applies. */
  booking?: boolean;
  /** Only previews change this. */
  logoSrc?: string;
}
export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
type Row = [label: string, value: string, ltr?: boolean];

const EMPLOYER = 'Cisco Systems Inc.';
const FONT = "'Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',Arial,'Nirmala UI','Noto Sans',sans-serif";
const MONO = "'SF Mono',Consolas,Menlo,'Courier New',monospace";

export function escapeEmailHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const esc = escapeEmailHtml;
const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();
export const isRtlLocale = (locale: SiteLocaleId) => locale === 'ar-SA' || locale === 'ur-IN';
/** A site link that opens in the reader's language. */
const link = (locale: SiteLocaleId, hash = '') => `${EMAIL_SITE_URL}/?lang=${locale}${hash}`;

function greeting(locale: SiteLocaleId, name?: string): string {
  const { hello } = EMAIL_COPY[locale];
  return `${name ? `${hello} ${oneLine(name)}` : hello}${isRtlLocale(locale) ? '،' : ','}`;
}

function startsWithGreeting(body: string, name?: string): boolean {
  const first = body.trim().split(/\r?\n/, 1)[0].slice(0, 80).toLowerCase();
  const firstName = name?.trim().split(/\s+/, 1)[0].toLowerCase();
  return /^(hi|hello|hey|dear|good (morning|afternoon|evening))\b/.test(first) || Boolean(firstName && first.startsWith(`${firstName},`));
}

function kit(p: EmailPalette, rtl: boolean) {
  const start = rtl ? 'right' : 'left';
  return {
    paragraph: (text: string, color = p.text, size = 16) =>
      `<p style="margin:0 0 16px;font-size:${size}px;line-height:1.65;color:${color}">${text}</p>`,
    heading: (text: string) =>
      `<p style="margin:28px 0 12px;font-size:16px;line-height:1.4;font-weight:700;color:${p.textStrong}">${esc(text)}</p>`,
    rows: (rows: Row[]) =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border:1px solid ${p.border};border-radius:12px;border-collapse:separate;background:${p.panelBg}">${rows
        .map(([label, value, ltr], i) => {
          const line = i ? `border-top:1px solid ${p.border};` : '';
          return `<tr><td width="34%" valign="top" align="${start}" style="${line}padding:12px 16px;font-size:14px;line-height:1.5;color:${p.textMuted}">${esc(label)}</td><td valign="top" align="${start}" style="${line}padding:12px 16px;font-size:15px;line-height:1.5;font-weight:600;color:${p.textStrong};word-break:break-word">${ltr ? `<span dir="ltr">${esc(value)}</span>` : esc(value)}</td></tr>`;
        })
        .join('')}</table>`,
    quote: (text: string, strong = false, title = '') =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="${start}" dir="auto" style="border-${start}:3px solid ${p.accent};background:${p.panelBg};padding:16px 18px;font-size:${strong ? 16 : 15}px;line-height:1.7;color:${strong ? p.textStrong : p.text};word-break:break-word">${title ? `<strong style="color:${p.textStrong}">${esc(title)}</strong><br>` : ''}${esc(text).replace(/\r?\n/g, '<br>')}</td></tr></table>`,
    button: (label: string, href: string) =>
      `<table role="presentation" cellpadding="0" cellspacing="0" align="${start}" style="margin:8px 0 20px"><tr><td bgcolor="${p.ctaBg}" style="border-radius:10px;background:${p.ctaBg}"><a href="${esc(href)}" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:700;color:${p.ctaText};text-decoration:none">${esc(label)}</a></td></tr></table><div style="clear:both;line-height:0;font-size:0">&nbsp;</div>`,
    code: (label: string, code: string) =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td align="center" style="border:1px solid ${p.accentSoftBorder};border-radius:14px;background:${p.accentSoftBg};padding:22px 12px"><p style="margin:0 0 8px;font-size:14px;color:${p.text}">${esc(label)}</p><p dir="ltr" style="margin:0;font-family:${MONO};font-size:38px;line-height:1.2;font-weight:700;letter-spacing:8px;color:${p.accent}">${esc(code)}</p></td></tr></table>`,
    badge: (text: string, bg: string, color: string) =>
      `<p style="margin:0 0 16px"><span style="display:inline-block;padding:5px 12px;border-radius:8px;background:${bg};color:${color};font-size:14px;font-weight:700">${esc(text)}</span></p>`,
    list: (items: string[]) =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px">${items
        .map((item, i) => `<tr><td width="36" valign="top" align="${start}" style="padding:0 0 10px"><div style="width:24px;height:24px;border-radius:12px;background:${p.accentSoftBg};color:${p.accent};font-size:13px;line-height:24px;font-weight:700;text-align:center">${i + 1}</div></td><td valign="top" align="${start}" style="padding:0 0 10px;font-size:15px;line-height:24px;color:${p.text}">${esc(item)}</td></tr>`)
        .join('')}</table>`,
  };
}

function signatureLinks(style: EmailStyle): Array<[label: string, href: string]> {
  const c = EMAIL_COPY[style.locale];
  return [
    [c.website, link(style.locale)],
    ['LinkedIn', PERSONAL_INFO.linkedin],
    [c.certifications, link(style.locale, '#certifications')],
    ...(style.booking ? [[c.bookCall, link(style.locale, '#contact')] as [string, string]] : []),
  ];
}

/** `signature` for personal emails, `short` for codes, `owner` for the owner's own notices. */
type Footer = 'signature' | 'short' | 'owner';

function footerHtml(style: EmailStyle, p: EmailPalette, footer: Footer): string {
  const c = EMAIL_COPY[style.locale], rtl = isRtlLocale(style.locale), gap = rtl ? 'left' : 'right';
  const textLink = (label: string) => `<a href="${link(style.locale)}" style="font-size:14px;font-weight:600;color:${p.accent};text-decoration:none">${esc(label)}</a>`;
  if (footer === 'owner') return `<p style="margin:0">${textLink('Open the site')}</p>`;
  const why = `<p style="margin:0;font-size:13px;line-height:1.6;color:${p.textMuted}">${esc(c.why)}</p>`;
  if (footer === 'short') return `<p style="margin:0 0 6px">${textLink('mohammedsufyan.com')}</p>${why}`;
  const outline = p.theme === 'light' ? '#cbd5e1' : '#334155';
  const links = signatureLinks(style)
    .map(([label, href]) => `<a href="${href}" style="display:inline-block;margin:0 0 8px;margin-${gap}:8px;padding:8px 14px;border:1px solid ${outline};border-radius:9px;font-size:14px;font-weight:600;color:${p.accent};text-decoration:none">${esc(label)}</a>`)
    .join('');
  return `<p style="margin:0 0 2px;font-size:16px;font-weight:700;color:${p.textStrong}">${esc(c.name)}</p><p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:${p.textMuted}">${esc(c.role)}${rtl ? '،' : ','} <span dir="ltr">${EMPLOYER}</span><br>${esc(c.city)}</p><p style="margin:0 0 8px">${links}</p>${why}`;
}

function shell(style: EmailStyle, p: EmailPalette, o: { title: string; preheader: string; body: string; footer: Footer }): string {
  const c = EMAIL_COPY[style.locale], rtl = isRtlLocale(style.locale), dir = rtl ? 'rtl' : 'ltr', start = rtl ? 'right' : 'left';
  const gap = rtl ? 'left' : 'right';
  return `<!DOCTYPE html>
<html lang="${style.locale}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="${p.theme}">
<meta name="supported-color-schemes" content="${p.theme}">
<title>${esc(o.title)}</title>
<style>:root{color-scheme:${p.theme}}@media(max-width:600px){.pad{padding-left:20px!important;padding-right:20px!important}.outer{padding:0!important}.card{border-radius:0!important;border-left:0!important;border-right:0!important}}</style>
</head>
<body style="margin:0;padding:0;background:${p.pageBg}" bgcolor="${p.pageBg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${p.pageBg}">${esc(o.preheader)}</div>
<div role="main" lang="${style.locale}" dir="${dir}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${p.pageBg}" style="background:${p.pageBg};font-family:${FONT}"><tr><td class="outer" align="center" style="padding:32px 12px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" dir="${dir}" bgcolor="${p.cardBg}" style="max-width:600px;background:${p.cardBg};border:1px solid ${p.border};border-radius:16px;border-collapse:separate;overflow:hidden">
<tr><td height="4" bgcolor="${p.accent}" style="height:4px;font-size:0;line-height:0;background:${p.accent}">&nbsp;</td></tr>
<tr><td class="pad" bgcolor="${p.headerBg}" style="background:${p.headerBg};border-bottom:1px solid ${p.border};padding:20px 32px">
<table role="presentation" cellpadding="0" cellspacing="0" align="${start}"><tr>
<td valign="middle" style="padding-${gap}:14px"><a href="${link(style.locale)}"><img src="${style.logoSrc ?? `cid:${EMAIL_LOGO_CID}`}" width="52" height="52" alt="MS" style="display:block;width:52px;height:52px;border:0;border-radius:10px"></a></td>
<td valign="middle" align="${start}"><a href="${link(style.locale)}" style="font-size:19px;line-height:1.35;font-weight:700;color:${p.textStrong};text-decoration:none">${esc(c.name)}</a><br><span style="font-size:14px;line-height:1.5;color:${p.textMuted}">${esc(o.footer === 'owner' ? 'Owner notification' : c.role)}</span></td>
</tr></table></td></tr>
<tr><td class="pad" align="${start}" style="padding:32px 32px 16px">
<h1 style="margin:0 0 16px;font-size:25px;line-height:1.35;font-weight:700;color:${p.textStrong}">${esc(o.title)}</h1>
${o.body}
</td></tr>
<tr><td class="pad" align="${start}" bgcolor="${p.footerBg}" style="background:${p.footerBg};border-top:1px solid ${p.border};padding:22px 32px 26px">
${footerHtml(style, p, o.footer)}
</td></tr></table>
</td></tr></table>
</div>
</body></html>`;
}

const plain = (lines: Array<string | false | undefined>, footer: string) => [...lines.filter((l) => l !== false && l !== undefined), '', '--', footer, EMAIL_SITE_URL].join('\n');

const plainSignature = (style: EmailStyle) => {
  const c = EMAIL_COPY[style.locale];
  return ['', c.name, `${c.role}, ${EMPLOYER}`, c.city, ...signatureLinks(style).slice(1).map(([label, href]) => `${label}: ${href}`)];
};

export function formatEmailTime(at: Date, locale: SiteLocaleId, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short', timeZone: timeZone || 'UTC' };
  // Latin digits, so the date matches the other numbers in the email.
  const tag = locale === 'ar-SA' ? 'ar-SA-u-ca-gregory-nu-latn' : locale === 'ur-IN' ? 'ur-IN-u-nu-latn' : locale;
  try {
    return `${new Intl.DateTimeFormat(tag, options).format(at)}${timeZone ? '' : ' UTC'}`;
  } catch {
    return `${new Intl.DateTimeFormat(tag, { ...options, timeZone: 'UTC' }).format(at)} UTC`;
  }
}

/** Any verification code. The code is in the subject too, so it can be read from the notification. */
export function codeEmail(style: EmailStyle, d: { name?: string; code: string; purpose: CodePurpose; minutes: number; at: Date; timeZone?: string }): RenderedEmail {
  const c = EMAIL_COPY[style.locale], p = getEmailPalette(style.theme, style.accent), k = kit(p, isRtlLocale(style.locale));
  const hello = greeting(style.locale, d.name);
  const valid = c.validFor.replace('{n}', String(d.minutes));
  const rows: Row[] = [[c.forLabel, c.purposes[d.purpose]], [c.validLabel, valid], [c.requestedLabel, formatEmailTime(d.at, style.locale, d.timeZone)]];
  const body = k.paragraph(`${esc(hello)}<br>${esc(c.codeIntro)}`) + k.code(c.codeLabel, d.code) + k.rows(rows) + k.paragraph(esc(c.neverShare), p.text, 15) + k.paragraph(`${esc(c.notYou)}<br>${esc(c.noReply)}`, p.textMuted, 14);
  return {
    subject: `${d.code} · ${c.codeSubject}`,
    html: shell(style, p, { title: c.codeTitle, preheader: `${c.codeIntro} ${valid}.`, body, footer: 'short' }),
    text: plain([hello, c.codeIntro, '', `${c.codeLabel}: ${d.code}`, '', ...rows.map(([a, b]) => `${a}: ${b}`), '', c.neverShare, c.notYou, c.noReply], c.why),
  };
}

/** Copy of a contact message, sent to the visitor. */
export function receiptEmail(style: EmailStyle, d: { name?: string; reference: string; subject: string; message: string; at: Date; timeZone?: string }): RenderedEmail {
  const c = EMAIL_COPY[style.locale], p = getEmailPalette(style.theme, style.accent), k = kit(p, isRtlLocale(style.locale));
  const hello = greeting(style.locale, d.name);
  const rows: Row[] = [[c.reference, d.reference, true], [c.subject, d.subject], [c.received, formatEmailTime(d.at, style.locale, d.timeZone)]];
  const body = k.paragraph(`${esc(hello)}<br>${esc(c.receiptIntro)}`) + k.rows(rows) + k.heading(c.message) + k.quote(d.message) + k.heading(c.nextTitle) + k.list(c.nextSteps) + k.button(c.visit, link(style.locale));
  return {
    subject: `${c.receiptSubject} (${oneLine(d.reference)})`,
    html: shell(style, p, { title: c.receiptTitle, preheader: c.receiptIntro, body, footer: 'signature' }),
    text: plain([hello, c.receiptIntro, '', ...rows.map(([a, b]) => `${a}: ${b}`), '', `${c.message}:`, d.message, '', c.nextTitle, ...c.nextSteps.map((s, i) => `${i + 1}. ${s}`), ...plainSignature(style)], c.why),
  };
}

/** The owner's own words to a visitor; the words themselves are never changed. */
export function replyEmail(style: EmailStyle, d: { name?: string; subject?: string; body: string; original?: string }): RenderedEmail {
  const c = EMAIL_COPY[style.locale], p = getEmailPalette(style.theme, style.accent), k = kit(p, isRtlLocale(style.locale));
  // Drafts often open with their own greeting; don't say hello twice.
  const hello = startsWithGreeting(d.body, d.name) ? '' : greeting(style.locale, d.name);
  const body = (hello && k.paragraph(esc(hello))) + k.quote(d.body, true) + k.paragraph(esc(c.replyHint), p.textMuted, 15) + (d.original ? k.heading(c.yourMessage) + k.quote(d.original) : '') + k.button(c.visit, link(style.locale));
  return {
    subject: oneLine(d.subject || c.replySubject).slice(0, 200),
    html: shell(style, p, { title: c.replyTitle, preheader: oneLine(d.body).slice(0, 120), body, footer: 'signature' }),
    text: plain([hello || false, hello ? '' : false, d.body, '', c.replyHint, ...(d.original ? ['', `${c.yourMessage}:`, d.original] : []), ...plainSignature(style)], c.why),
  };
}

/** Anything sent to the owner: new messages, alerts, digests, download notices. English, like the owner console. */
export function ownerEmail(style: Omit<EmailStyle, 'locale'>, d: { subject: string; title: string; level?: 'urgent' | 'warning'; intro?: string; rows?: Array<[string, string]>; message?: string; messageLabel?: string; items?: Array<{ title: string; detail: string }>; action?: { label: string; href: string } }): RenderedEmail {
  const full: EmailStyle = { ...style, locale: 'en-US' }, p = getEmailPalette(style.theme, style.accent), k = kit(p, false);
  const rows = (d.rows ?? []).filter(([, value]) => value);
  const light = p.theme === 'light';
  // Fixed colours, so neither label can be mistaken for a link in any accent.
  const badge = d.level === 'urgent' ? k.badge('Urgent', light ? '#be123c' : '#fb7185', light ? '#ffffff' : '#1f0509') : k.badge('Warning', '#fbbf24', '#1c1303');
  const body = [
    d.level && badge,
    d.intro && k.paragraph(esc(d.intro)),
    d.message && k.heading(d.messageLabel ?? 'Message') + k.quote(d.message, true),
    rows.length > 0 && k.rows(rows),
    ...(d.items ?? []).map((item) => k.quote(item.detail, false, item.title)),
    d.action && k.button(d.action.label, d.action.href),
  ].filter(Boolean).join('');
  return {
    subject: oneLine(d.subject).slice(0, 200),
    html: shell(full, p, { title: d.title, preheader: oneLine(d.intro || d.message || d.title).slice(0, 120), body, footer: 'owner' }),
    text: plain([d.level && d.level.toUpperCase(), d.title, d.intro, '', d.message, '', ...rows.map(([a, b]) => `${a}: ${b}`), ...(d.items ?? []).map((i) => `- ${i.title}: ${i.detail}`), d.action && `${d.action.label}: ${d.action.href}`], 'Owner notification'),
  };
}
