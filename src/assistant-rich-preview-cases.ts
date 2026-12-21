/**
 * Fixture replies for local responsive screenshot captures.
 * Covers text / PTT / S2S, visitor + owner, mermaid, charts, markdown, emails/links.
 */
import { PERSONAL_INFO } from './data/portfolioData';
import { buildFunnelAssistantVisuals } from './utils/assistantFunnelVisuals';
import { careerChart, certCategoryChart, skillsChart } from './utils/assistantPortfolioVisuals';

const withCareerVisuals = (answer: string) => `${answer}\n\n${careerChart()}`;
const withCertVisuals = (answer: string) => `${answer}\n\n${certCategoryChart()}`;
const withSkillsVisuals = (answer: string) => `${answer}\n\n${skillsChart()}`;

export type AssistantModality = 'text' | 'ptt' | 's2s';
export type AssistantKind = 'visitor' | 'owner';

export type RichPreviewCase = {
  id: number;
  title: string;
  modality: AssistantModality;
  assistant: AssistantKind;
  user: string;
  reply: string;
};

const email = PERSONAL_INFO.email;
const linkedin = PERSONAL_INFO.linkedin;

const funnel = buildFunnelAssistantVisuals({
  windowDays: 30,
  contactMessages: 48,
  contactReplied: 31,
  contactShortlisted: 9,
  cvExports: 22,
  cvOtpVerified: 14,
  cvHighRisk: 3,
  uniqueVisitorEmails: 37,
  replyRate: 0.645,
});

const simpleFlow = [
  '```mermaid',
  'flowchart TB',
  '  A["Visitor"] --> B["Chat"]',
  '  B --> C["Answer"]',
  '  C --> D["Follow-up"]',
  '  classDef a fill:#083344,stroke:#22d3ee,color:#e2e8f0',
  '  classDef b fill:#2e1065,stroke:#a78bfa,color:#e2e8f0',
  '  class A,B a',
  '  class C,D b',
  '```',
].join('\n');

const barsMini = [
  '```chart',
  JSON.stringify({
    type: 'bars',
    title: 'Weekly voice turns',
    items: [
      { label: 'Mon', value: 12, color: '#22d3ee' },
      { label: 'Tue', value: 18, color: '#a78bfa' },
      { label: 'Wed', value: 9, color: '#34d399' },
      { label: 'Thu', value: 21, color: '#fbbf24' },
      { label: 'Fri', value: 15, color: '#f472b6' },
    ],
  }),
  '```',
].join('\n');

const donutMini = [
  '```chart',
  JSON.stringify({
    type: 'donut',
    title: 'Channel mix',
    items: [
      { label: 'Text', value: 42, color: '#22d3ee' },
      { label: 'PTT', value: 28, color: '#a78bfa' },
      { label: 'S2S', value: 19, color: '#34d399' },
    ],
  }),
  '```',
].join('\n');

function c(
  id: number,
  title: string,
  modality: AssistantModality,
  assistant: AssistantKind,
  user: string,
  reply: string
): RichPreviewCase {
  return { id, title, modality, assistant, user, reply };
}

/** Exactly 50 screenshot use cases. */
export const RICH_PREVIEW_CASES: RichPreviewCase[] = [
  c(
    1,
    'Career timeline + Mermaid',
    'text',
    'visitor',
    'Walk me through your career path.',
    withCareerVisuals(
      [
        '## Career path',
        'Here is a compact timeline of recent roles.',
        '',
        '- **Cisco** — security data platforms',
        '- Earlier cloud / data engineering roles',
      ].join('\n')
    )
  ),
  c(
    2,
    'Skills bars chart',
    'text',
    'visitor',
    'What are your strongest technical disciplines?',
    withSkillsVisuals(
      [
        '### Technical strengths',
        'Relative depth across core disciplines:',
      ].join('\n')
    )
  ),
  c(
    3,
    'Certifications donut + Mermaid',
    'text',
    'visitor',
    'Summarize your certifications.',
    withCertVisuals(
      [
        '### Certifications',
        'Grouped by category with counts:',
      ].join('\n')
    )
  ),
  c(
    4,
    'Contact email + LinkedIn links',
    'text',
    'visitor',
    'How can I reach you?',
    [
      '## Contact',
      `Email **[${email}](mailto:${email})** or connect on [LinkedIn](${linkedin}).`,
      '',
      '1. Prefer email for recruiting',
      '2. LinkedIn for networking',
    ].join('\n')
  ),
  c(
    5,
    'Spoken email restored to literal',
    'text',
    'visitor',
    'Say your email slowly.',
    `You can reach me at ${email.replace('@', ' at ').replace(/\./g, ' dot ')} — written form: **${email}**.`
  ),
  c(
    6,
    'Bold + numbered list only',
    'text',
    'visitor',
    'What can you help with?',
    [
      'I can help with:',
      '',
      '1. **Experience** and role fit',
      '2. **Skills** and stack depth',
      '3. **Certifications** and learning path',
      '4. **Contact** details',
    ].join('\n')
  ),
  c(
    7,
    'Simple Mermaid flowchart',
    'text',
    'visitor',
    'Show how a chat turn works.',
    ['### Chat turn flow', '', simpleFlow].join('\n')
  ),
  c(
    8,
    'Mixed markdown + bare URL',
    'text',
    'visitor',
    'Share your LinkedIn URL as plain text.',
    `Profile: ${linkedin}\n\nAlso email ${email}.`
  ),
  c(
    9,
    'Code fence snippet',
    'text',
    'visitor',
    'Show a sample policy key.',
    [
      'Example setting key:',
      '',
      '```',
      'enableVoiceRealtime: true',
      'chatVoiceLocaleDefault: en-US',
      '```',
    ].join('\n')
  ),
  c(
    10,
    'Owner funnel chart + Mermaid',
    'text',
    'owner',
    'Show the visitor funnel for 30 days.',
    funnel.markdown
  ),
  c(
    11,
    'Owner OTP settings summary',
    'text',
    'owner',
    'Summarize OTP-related settings.',
    [
      '### OTP controls',
      '- **requireOtpForChat** — on',
      '- **requireOtpForContact** — on',
      '- **requireOtpForCv** — on',
      '',
      'Say **confirm** after I stage a change.',
    ].join('\n')
  ),
  c(
    12,
    'Owner weekly bars',
    'text',
    'owner',
    'Chart voice usage this week.',
    ['### Voice usage', '', barsMini].join('\n')
  ),
  c(
    13,
    'Owner channel donut',
    'text',
    'owner',
    'Break down text vs voice channels.',
    ['### Channel mix', '', donutMini].join('\n')
  ),
  c(
    14,
    'Owner contact allowlist tip',
    'text',
    'owner',
    'How do I allow an email?',
    [
      '## Access rules',
      `To allow a visitor, add their address (example **${email}**) to the allow list, then confirm.`,
      '',
      simpleFlow,
    ].join('\n')
  ),
  c(
    15,
    'Heading hierarchy sample',
    'text',
    'visitor',
    'Outline your background briefly.',
    [
      '# Mohammed Sufyan',
      '## Software Engineer',
      '### Focus',
      'Security data platforms, multi-cloud systems, and enterprise credentials.',
    ].join('\n')
  ),
  c(
    16,
    'Italic + bold combo',
    'text',
    'visitor',
    'One-line pitch?',
    '*Security-minded* engineer shipping **data platforms** at scale.'
  ),
  c(
    17,
    'Bullet list with links',
    'text',
    'visitor',
    'Give me next steps to connect.',
    [
      '- Email: [${email}](mailto:${email})'.replaceAll('${email}', email),
      `- LinkedIn: [Profile](${linkedin})`,
      '- Mention **portfolio chat** in the subject',
    ].join('\n')
  ),
  // —— PTT (18–34) ——
  c(
    18,
    'PTT career Mermaid captions',
    'ptt',
    'visitor',
    'Tell me your career timeline.',
    withCareerVisuals('**Career timeline** while you hold the mic — diagram below.')
  ),
  c(
    19,
    'PTT skills chart captions',
    'ptt',
    'visitor',
    'What skills stand out?',
    withSkillsVisuals('Here are the **discipline levels**:')
  ),
  c(
    20,
    'PTT certs visuals',
    'ptt',
    'visitor',
    'Certifications overview.',
    withCertVisuals('Certification categories:')
  ),
  c(
    21,
    'PTT email literal in captions',
    'ptt',
    'visitor',
    'What is your email?',
    `Email me at **${email}** — also on [LinkedIn](${linkedin}).`
  ),
  c(
    22,
    'PTT spoken LinkedIn restored',
    'ptt',
    'visitor',
    'Spell the LinkedIn URL.',
    `LinkedIn: linkedin slash in slash mohammed-sufyan → **${linkedin}**`
  ),
  c(
    23,
    'PTT funnel owner',
    'ptt',
    'owner',
    'Funnel snapshot please.',
    funnel.markdown
  ),
  c(
    24,
    'PTT simple flow',
    'ptt',
    'visitor',
    'Diagram a screening flow.',
    ['### Screening', '', simpleFlow].join('\n')
  ),
  c(
    25,
    'PTT bars mini',
    'ptt',
    'owner',
    'Voice turns this week.',
    barsMini
  ),
  c(
    26,
    'PTT donut mini',
    'ptt',
    'owner',
    'Channel mix?',
    donutMini
  ),
  c(
    27,
    'PTT markdown list',
    'ptt',
    'visitor',
    'What should I ask next?',
    [
      'Try asking about:',
      '',
      '- **Cisco** impact metrics',
      '- **Cloud** certifications',
      '- How to **schedule** a call',
    ].join('\n')
  ),
  c(
    28,
    'PTT contact CTA',
    'ptt',
    'visitor',
    'Best way to follow up?',
    `Send a note to [${email}](mailto:${email}) with role + team context.`
  ),
  c(
    29,
    'PTT owner settings checklist',
    'ptt',
    'owner',
    'Voice feature flags?',
    [
      '### Voice flags',
      '1. **enableVoiceAgent**',
      '2. **enableVoiceRealtime**',
      '3. Locale pack enabled',
    ].join('\n')
  ),
  c(
    30,
    'PTT mixed chart + email',
    'ptt',
    'owner',
    'Usage plus who to ping.',
    [
      'Ops contact stays **' + email + '**.',
      '',
      barsMini,
    ].join('\n')
  ),
  c(
    31,
    'PTT long soft wrap',
    'ptt',
    'visitor',
    'Give a longer answer.',
    [
      '**Summary:** I design and operate security-focused data platforms,',
      'bridging analytics, governance, and multi-cloud delivery so teams',
      `can ship safely. Reach out via ${email} when you want details.`,
    ].join(' ')
  ),
  c(
    32,
    'PTT mermaid + bullets',
    'ptt',
    'visitor',
    'Show engagement loop.',
    ['### Loop', '- Ask', '- Answer', '- Follow up', '', simpleFlow].join('\n')
  ),
  c(
    33,
    'PTT owner high-risk note',
    'ptt',
    'owner',
    'Any high-risk CV exports?',
    [
      '### CV risk',
      `- **High risk:** 3 in the last 30d`,
      `- Review in Owner Console, then email stakeholders at **${email}** if needed.`,
      '',
      funnel.markdown,
    ].join('\n')
  ),
  c(
    34,
    'PTT inline code',
    'ptt',
    'owner',
    'Which model key?',
    'Current chat model key is `chatLlmModel` — change only after **confirm**.'
  ),
  // —— S2S (35–50) ——
  c(
    35,
    'S2S career Mermaid',
    's2s',
    'visitor',
    'Live: career path?',
    withCareerVisuals('On the live call — **career diagram**:')
  ),
  c(
    36,
    'S2S skills chart',
    's2s',
    'visitor',
    'Live: skills?',
    withSkillsVisuals('Live call skills snapshot:')
  ),
  c(
    37,
    'S2S certs',
    's2s',
    'visitor',
    'Live: certs?',
    withCertVisuals('Live call certification mix:')
  ),
  c(
    38,
    'S2S email + LinkedIn',
    's2s',
    'visitor',
    'Live: how do I contact you?',
    [
      '## Contact',
      `- Email: [${email}](mailto:${email})`,
      `- LinkedIn: [Open profile](${linkedin})`,
    ].join('\n')
  ),
  c(
    39,
    'S2S funnel owner',
    's2s',
    'owner',
    'Live: funnel?',
    funnel.markdown
  ),
  c(
    40,
    'S2S channel donut',
    's2s',
    'owner',
    'Live: channels?',
    ['### Live channel mix', '', donutMini].join('\n')
  ),
  c(
    41,
    'S2S simple flow',
    's2s',
    'visitor',
    'Live: diagram the call.',
    ['### Live call path', '', simpleFlow].join('\n')
  ),
  c(
    42,
    'S2S bars usage',
    's2s',
    'owner',
    'Live: weekly turns.',
    barsMini
  ),
  c(
    43,
    'S2S spoken email',
    's2s',
    'visitor',
    'Live: email address?',
    `Written form stays **${email}** even if spoken as “sufyan dot net at gmail dot com”.`
  ),
  c(
    44,
    'S2S markdown FAQ',
    's2s',
    'visitor',
    'Live: FAQ.',
    [
      '### Quick FAQ',
      '1. **Open to roles?** Selective — message with context.',
      '2. **Best contact?** Email first.',
      `3. **Link?** [LinkedIn](${linkedin})`,
    ].join('\n')
  ),
  c(
    45,
    'S2S owner confirm reminder',
    's2s',
    'owner',
    'Live: can you flip OTP?',
    [
      'I can **stage** OTP changes on the live call, but you must tap **Confirm** in the panel.',
      '',
      simpleFlow,
    ].join('\n')
  ),
  c(
    46,
    'S2S mixed visuals owner',
    's2s',
    'owner',
    'Live: funnel + channels.',
    [funnel.markdown, '', donutMini].join('\n')
  ),
  c(
    47,
    'S2S visitor bold list',
    's2s',
    'visitor',
    'Live: strengths?',
    [
      '- **Platforms** — security data',
      '- **Cloud** — multi-cloud delivery',
      '- **AI** — practical LLM features',
    ].join('\n')
  ),
  c(
    48,
    'S2S bare mailto style',
    's2s',
    'visitor',
    'Live: just the email.',
    email
  ),
  c(
    49,
    'S2S long mermaid + text',
    's2s',
    'visitor',
    'Live: full background with diagram.',
    withCareerVisuals(
      [
        '### Background',
        `Reach **${email}** after the call if you want a deeper walkthrough.`,
        '',
        'Highlights:',
        '- Enterprise security data',
        '- Multi-cloud systems',
      ].join('\n')
    )
  ),
  c(
    50,
    'S2S everything combo',
    's2s',
    'owner',
    'Live: rich status dump.',
    [
      '### Live status',
      `- Ops email: [${email}](mailto:${email})`,
      `- Profile: [LinkedIn](${linkedin})`,
      '',
      '**Channel mix** and **funnel** below.',
      '',
      donutMini,
      '',
      funnel.markdown,
    ].join('\n')
  ),
];

export function getRichPreviewCase(id: number): RichPreviewCase | undefined {
  return RICH_PREVIEW_CASES.find((row) => row.id === id);
}
