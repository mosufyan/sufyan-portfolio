import { describe, expect, it } from 'vitest';
import { AWARDS, CERTIFICATIONS } from '../data/portfolioData';
import { parseAssistantChart } from './assistantCharts';
import { portfolioChartFor, withPortfolioChart } from './assistantPortfolioVisuals';

const chart = (question: string, topics: string[] = []) => {
  const fence = portfolioChartFor(question, topics);
  return fence ? parseAssistantChart(fence.replace(/^```chart\s|\s```$/g, '')) : null;
};
const total = (question: string) => chart(question)!.items.reduce((sum, item) => sum + item.value, 0);

describe('portfolioChartFor', () => {
  it.each([
    ['What certifications does he hold?', 'donut', 'Certifications by category'],
    ['Which AWS certifications does he hold?', 'bars', 'Certifications by provider'],
    ['What awards has he received?', 'donut', 'Awards by employer'],
    ['What are his technical skills?', 'bars', 'Technical disciplines'],
    ['How many years of experience does he have?', 'bars', 'Years with each employer'],
    ['What is his current role at Cisco?', 'timeline', 'Career timeline'],
    ['What did he do at HCL?', 'timeline', 'Roles at HCLTech'],
    ['Where did he study?', 'timeline', 'Education'],
    ['Show me his stats', 'stats', 'At a glance'],
  ])('%s', (question, type, title) => {
    expect(chart(question)).toMatchObject({ type, title });
  });

  it('counts every certification and award', () => {
    expect(total('What certifications does he hold?')).toBe(CERTIFICATIONS.length);
    expect(total('Certifications by provider')).toBe(CERTIFICATIONS.length);
    expect(total('What awards has he received?')).toBe(AWARDS.length);
  });

  it('uses what the answer drew on when the question is not in English', () => {
    expect(chart('उनके पास कौन से प्रमाणपत्र हैं?', ['Certifications — Cloud'])).toMatchObject({ type: 'donut' });
  });

  it('does not mistake a case study for his studies', () => {
    expect(portfolioChartFor('Tell me about the security data platform case study', ['Case study — Security data platform'])).toBe('');
    expect(portfolioChartFor('Show me his case studies', ['Case study — Security data platform'])).toBe('');
    expect(chart('What did he study at university?')).toMatchObject({ title: 'Education' });
  });

  it('adds nothing to contact questions, refusals or answers that already have a chart', () => {
    expect(portfolioChartFor('How can I contact him?', ['Contact'])).toBe('');
    const refusal = { answer: 'No.', sources: [] };
    expect(withPortfolioChart('certifications', refusal)).toBe(refusal);
    const done = { answer: 'x\n```chart\n{}\n```', sources: ['Contact'] };
    expect(withPortfolioChart('certifications', done)).toBe(done);
  });
});
