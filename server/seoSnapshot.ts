import {
  AWARDS,
  CERTIFICATIONS,
  EDUCATION,
  PERSONAL_INFO,
  TECHNICAL_DISCIPLINES,
  WORK_EXPERIENCE,
} from './livePortfolioContent.ts';
import { CASE_STUDIES } from '../src/data/caseStudies.ts';
import { DEFAULT_SITE_LOCALE, SITE_LOCALE_IDS, isSiteLocaleId, type SiteLocaleId } from '../src/i18n/locales.ts';

export const CANONICAL_ORIGIN = 'https://www.mohammedsufyan.com';

/**
 * Search engines and link unfurlers that get the pre-rendered snapshot. AI training crawlers are
 * deliberately absent (robots.txt blocks them); they receive the plain SPA shell.
 */
const CRAWLER_UA =
  /\b(googlebot|google-inspectiontool|bingbot|msnbot|duckduckbot|applebot(?!-extended)|yandex(bot)?|baiduspider|linkedinbot|twitterbot|facebookexternalhit|slackbot|slack-imgproxy|discordbot|telegrambot|whatsapp|skypeuripreview|pinterestbot|redditbot|embedly)\b/i;

export function isCrawlerUserAgent(ua: unknown): boolean {
  return typeof ua === 'string' && ua.length <= 512 && CRAWLER_UA.test(ua);
}

export function escapeSeoHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** `?lang=` values that are real site locales other than the default. */
export function requestedSeoLocale(raw: unknown): SiteLocaleId | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isSiteLocaleId(value) && value !== DEFAULT_SITE_LOCALE ? value : null;
}

export function localeUrl(locale: SiteLocaleId): string {
  return locale === DEFAULT_SITE_LOCALE ? `${CANONICAL_ORIGIN}/` : `${CANONICAL_ORIGIN}/?lang=${locale}`;
}

export function hreflangLinks(): string {
  const links = SITE_LOCALE_IDS.map(
    (id) => `<link rel="alternate" hreflang="${id}" href="${escapeSeoHtml(localeUrl(id))}" />`
  );
  links.push(`<link rel="alternate" hreflang="x-default" href="${CANONICAL_ORIGIN}/" />`);
  return links.join('\n    ');
}

const unique = <T,>(items: T[]): T[] => [...new Set(items)];

/** JSON for a <script type="application/ld+json"> block; `<` is escaped so data can't close the tag. */
export function buildPersonJsonLd(): string {
  const person = {
    '@type': 'Person',
    '@id': `${CANONICAL_ORIGIN}/#person`,
    name: PERSONAL_INFO.name,
    url: `${CANONICAL_ORIGIN}/`,
    image: `${CANONICAL_ORIGIN}/og-social-banner.jpg`,
    jobTitle: 'Software Engineer — STO CTO Operations',
    description: PERSONAL_INFO.tagline,
    worksFor: { '@type': 'Organization', name: 'Cisco Systems Inc.' },
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'San Jose',
      addressRegion: 'CA',
      addressCountry: 'US',
    },
    alumniOf: EDUCATION.map((e) => ({ '@type': 'EducationalOrganization', name: e.institution })),
    knowsAbout: unique(TECHNICAL_DISCIPLINES.map((d) => d.title)).slice(0, 20),
    hasCredential: CERTIFICATIONS.slice(0, 30).map((c) => ({
      '@type': 'EducationalOccupationalCredential',
      name: c.title,
      credentialCategory: 'certification',
      recognizedBy: { '@type': 'Organization', name: c.issuer },
      ...(c.credentialUrl ? { url: c.credentialUrl } : {}),
    })),
    award: AWARDS.slice(0, 20).map((a) => `${a.title} — ${a.organization}`),
    sameAs: [PERSONAL_INFO.linkedin],
  };
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ProfilePage',
        '@id': `${CANONICAL_ORIGIN}/#profile`,
        url: `${CANONICAL_ORIGIN}/`,
        name: `${PERSONAL_INFO.name} — Security & Cloud Architect`,
        inLanguage: SITE_LOCALE_IDS,
        mainEntity: { '@id': `${CANONICAL_ORIGIN}/#person` },
      },
      {
        '@type': 'WebSite',
        '@id': `${CANONICAL_ORIGIN}/#website`,
        url: `${CANONICAL_ORIGIN}/`,
        name: 'Mohammed Sufyan Portfolio',
        inLanguage: SITE_LOCALE_IDS,
        publisher: { '@id': `${CANONICAL_ORIGIN}/#person` },
      },
      person,
    ],
  };
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

/** Readable, semantic version of the page for crawlers that don't run JavaScript. */
export function buildCrawlerSnapshot(): string {
  const e = escapeSeoHtml;
  const experience = WORK_EXPERIENCE.map(
    (company) => `<article>
<h3>${e(company.company)}</h3>
<p>${e(company.tenure)} · ${e(company.location)}</p>
${company.roles
  .map(
    (role) => `<h4>${e(role.role)}</h4>
<p>${e(role.period)} · ${e(role.location)}</p>
<ul>${role.highlights.slice(0, 4).map((h) => `<li>${e(h)}</li>`).join('')}</ul>`
  )
  .join('\n')}
</article>`
  ).join('\n');
  const skills = TECHNICAL_DISCIPLINES.map(
    (d) => `<li><strong>${e(d.title)}</strong>: ${e(d.technologies.join(', '))}</li>`
  ).join('');
  const certs = CERTIFICATIONS.map((c) => `<li>${e(c.title)} — ${e(c.issuer)}</li>`).join('');
  const awards = AWARDS.slice(0, 20).map((a) => `<li>${e(a.title)} — ${e(a.organization)}</li>`).join('');
  const education = EDUCATION.map(
    (ed) => `<li>${e(ed.degree)}, ${e(ed.field)} — ${e(ed.institution)} (${e(ed.period)})</li>`
  ).join('');
  return `<div data-seo-snapshot="1">
<header><h1>${e(PERSONAL_INFO.name)}</h1><p>${e(PERSONAL_INFO.title)}</p><p>${e(PERSONAL_INFO.tagline)}</p><p>${e(PERSONAL_INFO.location)}</p></header>
<main>
<section id="philosophy"><h2>Philosophy</h2><p>${e(PERSONAL_INFO.philosophy.body)}</p></section>
<section id="experience"><h2>Experience</h2>${experience}</section>
<section id="case-studies"><h2>Case studies</h2><ul>${CASE_STUDIES.map((study) => `<li><strong>${e(study.title)}</strong> — ${e(study.problem)} ${e(study.outcome)}</li>`).join('')}</ul></section>
<section id="skills"><h2>Skills</h2><ul>${skills}</ul></section>
<section id="certifications"><h2>Certifications</h2><ul>${certs}</ul></section>
<section id="honors"><h2>Honors &amp; Awards</h2><ul>${awards}</ul></section>
<section id="education"><h2>Education</h2><ul>${education}</ul></section>
<section id="contact"><h2>Contact</h2><p><a href="${e(PERSONAL_INFO.linkedin)}">LinkedIn</a></p><p>${e(PERSONAL_INFO.openTo)}</p></section>
</main>
</div>`;
}

let cachedJsonLd: string | null = null;
let cachedSnapshot: string | null = null;

/**
 * Applied to every HTML response: richer JSON-LD, hreflang alternates, and a self-referencing
 * canonical for `?lang=` pages. Crawlers additionally get the snapshot inside #root
 * (React's createRoot replaces it on the client).
 */
export function applySeoEnhancements(
  html: string,
  opts: { lang?: unknown; userAgent?: unknown }
): string {
  cachedJsonLd ??= buildPersonJsonLd();
  const locale = requestedSeoLocale(opts.lang);
  let out = html
    .replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      () => `<script type="application/ld+json">${cachedJsonLd}</script>`
    )
    .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, () => {
      const canonical = escapeSeoHtml(locale ? localeUrl(locale) : `${CANONICAL_ORIGIN}/`);
      return `<link rel="canonical" href="${canonical}" />\n    ${hreflangLinks()}`;
    });
  if (locale) {
    out = out.replace(/<html lang="[^"]*"/, `<html lang="${locale}"`);
  }
  if (isCrawlerUserAgent(opts.userAgent)) {
    cachedSnapshot ??= buildCrawlerSnapshot();
    out = out.replace('<div id="root"></div>', () => `<div id="root">${cachedSnapshot}</div>`);
  }
  return out;
}
