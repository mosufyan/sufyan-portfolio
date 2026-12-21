/** Build the chart for Owner Assistant funnel.summary replies. */

export function buildFunnelAssistantVisuals(funnel: {
  windowDays: number;
  contactMessages: number;
  contactReplied: number;
  contactShortlisted: number;
  cvExports: number;
  cvOtpVerified: number;
  cvHighRisk: number;
  uniqueVisitorEmails: number;
  replyRate: number;
}): { chartJson: string; markdown: string } {
  const days = funnel.windowDays;
  const replyPct = Math.round((funnel.replyRate || 0) * 100);

  const chart = {
    type: 'bars' as const,
    title: `Visitor funnel · last ${days}d (reply ${replyPct}%)`,
    items: [
      { label: 'Inquiries', value: funnel.contactMessages },
      { label: 'Replied', value: funnel.contactReplied },
      { label: 'Shortlisted', value: funnel.contactShortlisted },
      { label: 'CV exports', value: funnel.cvExports },
      { label: 'OTP CV', value: funnel.cvOtpVerified },
      { label: 'High-risk CV', value: funnel.cvHighRisk },
      { label: 'Unique emails', value: funnel.uniqueVisitorEmails },
    ],
  };

  const chartJson = JSON.stringify(chart, null, 2);
  const markdown = [
    `### Funnel snapshot (${days}d)`,
    `- **Inquiries:** ${funnel.contactMessages} · **Reply rate:** ${replyPct}%`,
    `- **CV exports:** ${funnel.cvExports} · **Unique emails:** ${funnel.uniqueVisitorEmails}`,
    '',
    '```chart',
    chartJson,
    '```',
  ].join('\n');

  return { chartJson, markdown };
}
