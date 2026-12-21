import { describe, expect, it } from 'vitest';
import { buildFunnelAssistantVisuals } from './assistantFunnelVisuals';

describe('buildFunnelAssistantVisuals', () => {
  it('builds one chart with a short summary for funnel metrics', () => {
    const out = buildFunnelAssistantVisuals({
      windowDays: 30,
      contactMessages: 10,
      contactReplied: 4,
      contactShortlisted: 2,
      cvExports: 8,
      cvOtpVerified: 7,
      cvHighRisk: 1,
      uniqueVisitorEmails: 12,
      replyRate: 0.4,
    });
    expect(out.markdown).toContain('```chart');
    expect(out.markdown).not.toContain('```mermaid');
    expect(out.markdown).toContain('Inquiries');
    expect(JSON.parse(out.chartJson).items.length).toBeGreaterThan(3);
  });
});
