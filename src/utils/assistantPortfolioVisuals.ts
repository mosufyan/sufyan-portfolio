/**
 * Charts for questions about the portfolio, drawn from the published portfolio data.
 * Used by the visitor assistant and by the Owner Assistant's portfolio answers.
 */
import * as seed from '../data/portfolioData';
import { EDUCATION, PERSONAL_INFO } from '../data/portfolioData';
import { EMPLOYMENT_TENURES } from '../data/employmentTenures';
import { chartFence, type AssistantChartItem } from './assistantCharts';
import { hasAssistantVisualFences } from './assistantVisualMarkdown';

export interface PortfolioVisualsContent {
  AWARDS: typeof seed.AWARDS;
  AWARDS_BY_ORGANIZATION: Array<{ organization: string; tagline: string; awards: seed.Award[] }>;
  CERTIFICATIONS: typeof seed.CERTIFICATIONS;
  CERTIFICATION_CATEGORIES: typeof seed.CERTIFICATION_CATEGORIES;
  TECHNICAL_DISCIPLINES: typeof seed.TECHNICAL_DISCIPLINES;
  WORK_EXPERIENCE: typeof seed.WORK_EXPERIENCE;
}

let content: () => PortfolioVisualsContent = () => seed;

/** The server plugs in its live CMS snapshot so chart counts match the site. */
export function setPortfolioVisualsContent(source: () => PortfolioVisualsContent): void {
  content = source;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function shortCompany(name: string): string {
  if (/tata consultancy/i.test(name)) return 'TCS';
  if (/hcl/i.test(name)) return 'HCLTech';
  if (/cisco/i.test(name)) return 'Cisco';
  return name;
}

const decimalYear = (date: Date) => date.getFullYear() + date.getMonth() / 12;

/** "Sep 2019 — Jun 2022 · 2 yrs 10 mos" or "2006 — 2010" as decimal years. */
function periodRange(period: string): { start: number; end: number } | null {
  const [from, to] = period.split('·')[0].split('—').map((part) => part.trim());
  const year = (part: string | undefined, isEnd: boolean): number | null => {
    if (!part) return null;
    if (/present/i.test(part)) return decimalYear(new Date());
    const match = part.match(/^(?:([A-Za-z]{3})[a-z]*\s+)?(\d{4})$/);
    if (!match) return null;
    const month = match[1] ? MONTHS.indexOf(match[1].toLowerCase()) : 0;
    return Number(match[2]) + (month + (isEnd && match[1] ? 1 : 0)) / 12;
  };
  const start = year(from, false);
  const end = year(to, true);
  return start && end ? { start, end } : null;
}

function timeline(title: string, rows: Array<{ label: string; period: string }>): string {
  const items = rows.flatMap((row): AssistantChartItem[] => {
    const range = periodRange(row.period);
    return range
      ? [{ label: row.label, value: 0, display: row.period.split('·')[0].trim(), ...range }]
      : [];
  });
  return items.length ? chartFence({ type: 'timeline', title, items }) : '';
}

const employers = () => content().WORK_EXPERIENCE.slice().reverse();

export const careerChart = () =>
  timeline(
    'Career timeline',
    employers().map((c) => ({ label: `${shortCompany(c.company)} · ${c.roles[0]?.role || ''}`, period: c.tenure }))
  );

function rolesChart(pattern: RegExp): string {
  const company = content().WORK_EXPERIENCE.find((c) => pattern.test(c.company));
  if (!company) return '';
  return timeline(
    `Roles at ${shortCompany(company.company)}`,
    company.roles.slice().reverse().map((r) => ({ label: r.role, period: r.period }))
  );
}

function tenureChart(): string {
  const { tcs, hcl, cisco } = EMPLOYMENT_TENURES;
  const years = (start: Date, end: Date) =>
    Math.round((decimalYear(end) - decimalYear(start)) * 10) / 10;
  return chartFence({
    type: 'bars',
    title: 'Years with each employer',
    unit: 'years',
    items: [
      { label: 'TCS', value: years(tcs.start, tcs.end) },
      { label: 'HCLTech', value: years(hcl.start, hcl.end) },
      { label: 'Cisco', value: years(cisco.start, new Date()) },
    ],
  });
}

export const skillsChart = () =>
  chartFence({
    type: 'bars',
    title: 'Technical disciplines',
    unit: '%',
    items: content().TECHNICAL_DISCIPLINES.map((d) => ({ label: d.title, value: d.level })),
  });

export const certCategoryChart = () =>
  chartFence({
    type: 'donut',
    title: 'Certifications by category',
    items: content().CERTIFICATION_CATEGORIES.map((c) => ({ label: c.name, value: c.certs.length })),
  });

function certIssuerChart(): string {
  const counts = new Map<string, number>();
  for (const cert of content().CERTIFICATIONS) counts.set(cert.issuer, (counts.get(cert.issuer) || 0) + 1);
  return chartFence({
    type: 'bars',
    title: 'Certifications by provider',
    items: [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
  });
}

export const awardsChart = () =>
  chartFence({
    type: 'donut',
    title: 'Awards by employer',
    items: content().AWARDS_BY_ORGANIZATION.map((o) => ({ label: shortCompany(o.organization), value: o.awards.length })),
  });

const educationChart = () =>
  timeline(
    'Education',
    EDUCATION.slice().reverse().map((e) => ({ label: `${e.degree} · ${e.field}`, period: e.period }))
  );

const overviewChart = () =>
  chartFence({
    type: 'stats',
    title: 'At a glance',
    items: [
      { label: 'Years of experience', value: 0, display: PERSONAL_INFO.experienceYears },
      { label: 'Certifications', value: content().CERTIFICATIONS.length },
      { label: 'Awards', value: content().AWARDS.length },
      { label: 'Employers', value: content().WORK_EXPERIENCE.length },
      { label: 'Technical disciplines', value: content().TECHNICAL_DISCIPLINES.length },
    ],
  });

/**
 * The chart that fits the question, or '' when none would help (contact, availability, small talk).
 * `topics` are what the answer drew on: they decide for questions not written in English.
 */
export function portfolioChartFor(question: string, topics: string[]): string {
  const q = question.toLowerCase();
  if (/\bcase stud(y|ies)\b/.test(q)) return '';
  const cert = /certif|credential/.test(q);
  const award = /\baward|\bhonou?r|recognition/.test(q);
  const skill = /\bskill|technolog|\bclouds?\b|platform|\baws\b|azure|\bgcp\b|databricks|python|devops|discipline|strength/.test(q);
  const career = /experience|career|\broles?\b|employer|compan|worked|cisco|\bhcl|\btcs\b|\btata\b|\bjobs?\b|security|zero.?trust/.test(q);

  if (/at a glance|\bstat(s|istics)?\b|\bnumbers\b|highlights|\bprofile\b|who is|background/.test(q) || [cert, award, skill].filter(Boolean).length > 1 && !/\b(aws|azure|gcp|databricks|cloud)\b/.test(q)) {
    return overviewChart();
  }
  if (cert) {
    return /\baws\b|amazon|azure|microsoft|google|gcp|databricks|provider|issuer|vendor|skillsoft/.test(q)
      ? certIssuerChart()
      : certCategoryChart();
  }
  if (award) return awardsChart();
  if (/educat|universit|college|degree|cgpa|graduat|stud(y|ied)/.test(q)) return educationChart();
  if (/\b(contact|email|e-mail|reach|hire|resume|cv|linkedin|phone|open to|available|opportunit\w*|recommend\w*|testimonial\w*)\b/.test(q)) return '';
  if (/how long|how many years|years of|longest|tenure|duration/.test(q)) return tenureChart();
  if (skill && !/cisco|\bhcl|\btcs\b/.test(q)) return skillsChart();
  if (career) {
    if (/before|compare|versus|\bvs\b|overview|timeline|path|progress|history/.test(q)) {
      if (!/\bhcl|\btcs\b|\btata\b/.test(q) || /compare|versus|\bvs\b|before/.test(q)) return careerChart();
    }
    if (/\bhcl/.test(q)) return rolesChart(/hcl/i);
    if (/\btcs\b|\btata\b/.test(q)) return rolesChart(/tata/i);
    return careerChart();
  }

  const topic = topics[0] || '';
  if (/^Certifications/.test(topic)) return certCategoryChart();
  if (/^Awards/.test(topic)) return awardsChart();
  if (/^Skills/.test(topic)) return skillsChart();
  if (/^Education/.test(topic)) return educationChart();
  if (/^Experience/.test(topic)) return careerChart();
  if (/^(About|Career highlights)/.test(topic)) return overviewChart();
  return '';
}

/** Adds the fitting chart to an answer that found something in the portfolio. */
export function withPortfolioChart<T extends { answer: string; sources: string[] }>(question: string, answer: T): T {
  if (!answer.sources.length || hasAssistantVisualFences(answer.answer)) return answer;
  const chart = portfolioChartFor(question, answer.sources);
  return chart ? { ...answer, answer: `${answer.answer.trim()}\n\n${chart}` } : answer;
}
