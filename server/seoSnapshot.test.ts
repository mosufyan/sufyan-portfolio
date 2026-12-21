import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applySeoEnhancements, buildPersonJsonLd, isCrawlerUserAgent, requestedSeoLocale } from './seoSnapshot.ts';

const shell = readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';

describe('SEO enhancements', () => {
  it('recognises search and preview crawlers but not AI scrapers or browsers', () => {
    expect(isCrawlerUserAgent(GOOGLEBOT)).toBe(true);
    expect(isCrawlerUserAgent('LinkedInBot/1.0')).toBe(true);
    expect(isCrawlerUserAgent('facebookexternalhit/1.1')).toBe(true);
    expect(isCrawlerUserAgent(CHROME)).toBe(false);
    expect(isCrawlerUserAgent('GPTBot/1.0')).toBe(false);
    expect(isCrawlerUserAgent('Applebot-Extended/0.1')).toBe(false);
    expect(isCrawlerUserAgent(undefined)).toBe(false);
  });

  it('only accepts real non-default locales', () => {
    expect(requestedSeoLocale('hi-IN')).toBe('hi-IN');
    expect(requestedSeoLocale('en-US')).toBeNull();
    expect(requestedSeoLocale('"><b>')).toBeNull();
    expect(requestedSeoLocale(['ar-SA', 'x'])).toBe('ar-SA');
  });

  it('adds JSON-LD, hreflang, and a snapshot only for crawlers', () => {
    const browser = applySeoEnhancements(shell, { userAgent: CHROME });
    expect(browser).toContain('<div id="root"></div>');
    expect(browser).toContain('hreflang="x-default"');
    expect(browser.match(/hreflang=/g)).toHaveLength(9);
    expect(browser).toContain('"hasCredential"');
    expect(browser.match(/application\/ld\+json/g)).toHaveLength(1);
    expect(browser).toContain('<meta name="robots" content="noai, noimageai, noarchive" />');

    const bot = applySeoEnhancements(shell, { userAgent: GOOGLEBOT });
    expect(bot).toContain('data-seo-snapshot="1"');
    expect(bot).toMatch(/<h1>Mohammed Sufyan<\/h1>/);
    expect(bot).toContain('<section id="experience">');
    expect(bot).toContain('<section id="case-studies">');
    expect(bot).toContain('Security data platform');
  });

  it('makes ?lang= pages self-canonical', () => {
    const html = applySeoEnhancements(shell, { lang: 'ta-IN', userAgent: CHROME });
    expect(html).toContain('<link rel="canonical" href="https://www.mohammedsufyan.com/?lang=ta-IN" />');
    expect(html).toMatch(/<html lang="ta-IN"/);
    const injected = applySeoEnhancements(shell, { lang: '"><img src=x onerror=alert(1)>', userAgent: CHROME });
    expect(injected).not.toContain('onerror');
  });

  it('cannot break out of the JSON-LD script', () => {
    expect(buildPersonJsonLd()).not.toContain('<');
    expect(() => JSON.parse(buildPersonJsonLd())).not.toThrow();
  });
});
