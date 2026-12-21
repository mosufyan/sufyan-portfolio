/**
 * Test builds only: answers from the website's own assistants' knowledge, without any AI service.
 * Visitor questions use the published portfolio knowledge. Owner questions use the same architecture
 * explanations, dashboards and charts as the Owner Assistant's tools, over sample numbers.
 */
import { answerPortfolioQuestion } from '../../server/chatKnowledge';
import { explainArchitecture } from '../../server/ownerAssistantArchitecture';
import { buildFunnelAssistantVisuals } from '../../src/utils/assistantFunnelVisuals';
import { statsCharts, type StatsTopic } from '../../src/utils/ownerAssistantVisuals';

const days = (counts: number[]) => counts.map((count, i) => ({ day: `Dec ${7 + i}`, count }));
const TOPICS: [RegExp, StatsTopic, string][] = [
  [/vital|speed|fast|slow|performance|lcp/, 'performance', 'Pages load well for most visitors. Time to first byte is the one to watch.'],
  [/arcade|game/, 'arcade', 'Packet Runner is the most played game, and Techle players nearly always finish.'],
  [/scroll|section|read|engag/, 'engagement', 'Visitors spend the longest on the case studies.'],
  [/risk/, 'cv_risk', 'Most CV downloads look ordinary. Three were flagged high risk.'],
  [/cv|download/, 'cv', 'There were 18 CV downloads, mostly from the United States.'],
  [/inquir|message/, 'inquiries', 'You have 4 new inquiries out of 31.'],
  [/share/, 'shares', 'The Executive card is shared the most.'],
  [/chat|voice/, 'chat', 'Visitors asked 214 questions, and 9 asked for you in person.'],
  [/site|page ?view|traffic|visitor/, 'site', 'The site had 1,284 page views from 862 browsers.'],
  [/overview|dashboard|summary|week|stat|chart/, 'overview', 'Here is this week at a glance.'],
];

Object.assign(globalThis, {
  visitorAnswer: (q: string) => JSON.stringify(answerPortfolioQuestion(q)),
  ownerAnswer(q: string, telemetry: string) {
    const l = q.toLowerCase();
    if (/funnel|convert/.test(l)) {
      const { markdown: visuals } = buildFunnelAssistantVisuals({ windowDays: 30, contactMessages: 48, contactReplied: 31, contactShortlisted: 9, cvExports: 22, cvOtpVerified: 14, cvHighRisk: 3, uniqueVisitorEmails: 37, replyRate: 0.645 });
      return JSON.stringify({ reply: `You replied to 31 of 48 inquiries in the last 30 days.\n\n${visuals}` });
    }
    if (/architect|stack|flow|diagram|integration|secur|deploy/.test(l)) {
      const a = explainArchitecture(q);
      return JSON.stringify({ reply: `${a.answer}\n\n${a.displayMarkdown}` });
    }
    const hit = TOPICS.find(([re]) => re.test(l));
    if (!hit) return JSON.stringify({ reply: answerPortfolioQuestion(q).answer });
    const site = JSON.parse(telemetry);
    for (const v of site.insights?.vitals ?? []) v.device = 'all';
    const data = {
      site: { ...site, ogByTrack: { executive: 34, security: 21, platform: 11, ai: 7 } },
      inquiries: { total: 31, new: 4, byStatus: { new: 4, replied: 19, shortlisted: 6, closed: 2 }, last14Days: days([1, 3, 0, 2, 4, 1, 2, 5, 3, 2, 1, 4, 2, 1]) },
      cvDownloads: { total: 18, byCountry: { 'United States': 9, India: 4, 'United Kingdom': 3, Germany: 2 }, byRisk: { low: 12, medium: 3, high: 3 }, last14Days: days([0, 2, 1, 1, 3, 0, 1, 2, 2, 1, 0, 3, 1, 1]) },
      chat: { botQuestions: 214, llmCalls: 151, voiceTurns: 38, voiceRealtimeSessions: 12, liveRequests: 9, openSessions: 1, localeUsage: { 'en-US': 160, 'hi-IN': 24, 'ur-IN': 18, 'te-IN': 12 } },
    };
    return JSON.stringify({ reply: `${hit[2]}\n\n${statsCharts(hit[1], data)}` });
  },
});
