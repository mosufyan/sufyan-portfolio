import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SITE_LOCALE_IDS } from '../src/i18n/locales';
import { CODE_PURPOSES, EMAIL_COPY } from './emailCopy';
import { codeEmail, EMAIL_LOGO_CID, EMAIL_LOGO_FILE, ownerEmail, receiptEmail, replyEmail } from './emailTemplates';
import { getEmailPalette } from './emailTheme';

const at = new Date('2026-12-20T11:42:00Z');
const style = { theme: 'dark', accent: 'cyan', locale: 'en-US' } as const;

function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('email templates', () => {
  it('has every phrase in every site language', () => {
    for (const locale of SITE_LOCALE_IDS) {
      const copy = EMAIL_COPY[locale];
      for (const value of [...Object.values(copy).filter((v) => typeof v === 'string'), ...Object.values(copy.purposes), ...copy.nextSteps]) expect(value).toBeTruthy();
      expect(Object.keys(copy.purposes).sort()).toEqual([...CODE_PURPOSES].sort());
      expect(copy.validFor).toContain('{n}');
      if (!locale.startsWith('en')) expect(copy.codeTitle).not.toBe(EMAIL_COPY['en-US'].codeTitle);
    }
  });

  it('follows the visitor’s language, direction, mode and accent', () => {
    const mail = codeEmail({ theme: 'light', accent: 'amber', locale: 'ur-IN' }, { code: '482913', purpose: 'cv', minutes: 10, at });
    expect(mail.html).toContain('<html lang="ur-IN" dir="rtl">');
    expect(mail.html).toContain(EMAIL_COPY['ur-IN'].purposes.cv);
    expect(mail.html).toContain(getEmailPalette('light', 'amber').accent);
    expect(mail.html).toContain('content="light"');
    expect(mail.subject).toContain('482913');
    expect(mail.text).toContain('482913');
  });

  it('asks people not to reply to code emails only', () => {
    for (const locale of SITE_LOCALE_IDS) {
      const { noReply } = EMAIL_COPY[locale];
      const code = codeEmail({ ...style, locale }, { code: '482913', purpose: 'contact', minutes: 10, at });
      const receipt = receiptEmail({ ...style, locale }, { reference: 'r1', subject: 'Role', message: 'Hello', at });
      const reply = replyEmail({ ...style, locale }, { body: 'Hello' });
      for (const part of ['html', 'text'] as const) {
        expect(code[part]).toContain(noReply);
        expect(receipt[part]).not.toContain(noReply);
        expect(reply[part]).not.toContain(noReply);
      }
    }
  });

  it('uses the same logo files as the site header, attached to the email', () => {
    expect(codeEmail(style, { code: '1', purpose: 'cv', minutes: 10, at }).html).toContain(`src="cid:${EMAIL_LOGO_CID}"`);
    const mark = fs.readFileSync(path.join(__dirname, '../src/components/BrandMark.tsx'), 'utf8') + fs.readFileSync(path.join(__dirname, '../src/brand/brandMark.ts'), 'utf8');
    for (const file of Object.values(EMAIL_LOGO_FILE)) {
      expect(mark).toContain(`'/${file}'`);
      expect(fs.existsSync(path.join(__dirname, '../public', file))).toBe(true);
    }
  });

  it('never lets visitor text become markup or extra headers', () => {
    const evil = '<img src=x onerror=alert(1)>"\'';
    const mails = [
      receiptEmail(style, { name: evil, reference: evil, subject: evil, message: evil, at }),
      replyEmail(style, { name: evil, subject: 'Re: hi\r\nBcc: a@example.com', body: evil, original: evil }),
      ownerEmail(style, { subject: 'New\r\nBcc: a@example.com', title: evil, intro: evil, rows: [[evil, evil]], message: evil, items: [{ title: evil, detail: evil }] }),
    ];
    for (const mail of mails) {
      expect(mail.html).not.toContain('<img src=x');
      expect(mail.subject).not.toMatch(/[\r\n]/);
    }
  });

  it('keeps text readable in every mode and accent', () => {
    for (const theme of ['dark', 'light'] as const) {
      for (const accent of ['cyan', 'amber'] as const) {
        const p = getEmailPalette(theme, accent);
        for (const bg of [p.cardBg, p.headerBg, p.footerBg, p.panelBg]) {
          for (const fg of [p.text, p.textMuted, p.textStrong, p.accent]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(p.ctaText, p.ctaBg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accent, p.accentSoftBg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('signs personal emails, keeps codes short, and never puts the scheduling link in an email', () => {
    const reply = replyEmail({ ...style, booking: true }, { body: 'Yes' });
    for (const text of ['Cisco Systems Inc.', 'https://www.linkedin.com/in/mohammed-sufyan', '#certifications', 'Book a call', '#contact']) expect(reply.html).toContain(text);
    expect(reply.text).toContain('LinkedIn: https://www.linkedin.com/in/mohammed-sufyan');
    expect(replyEmail(style, { body: 'Yes' }).html).not.toContain('Book a call');
    expect(receiptEmail(style, { reference: 'R', subject: 'S', message: 'M', at }).html).toContain('LinkedIn');

    const code = codeEmail({ ...style, booking: true }, { code: '482913', purpose: 'cv', minutes: 10, at }).html;
    expect(code).not.toMatch(/LinkedIn|Book a call/);
    expect(code.match(/<a /g)).toHaveLength(3); // logo, name, one footer link
  });

  it('gives warnings and urgent alerts their own colours in every accent', () => {
    for (const accent of ['cyan', 'amber'] as const) {
      for (const theme of ['dark', 'light'] as const) {
        for (const level of ['warning', 'urgent'] as const) {
          const [, bg, color] = ownerEmail({ theme, accent }, { subject: 's', title: 't', level }).html.match(/background:(#\w{6});color:(#\w{6});[^>]*>(?:Warning|Urgent)</)!;
          expect(bg).not.toBe(getEmailPalette(theme, accent).accent);
          expect(contrast(color, bg)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
