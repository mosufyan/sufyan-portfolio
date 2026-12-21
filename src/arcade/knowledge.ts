/**
 * Published arcade help for the visitor assistant and the Owner Assistant.
 * Built from the catalog and the same how-to-play copy the games show.
 */
import { ARCADE_GAME_IDS, ARCADE_GAME_LABELS, type ArcadeGameId } from './catalog';
import { HOW_TO_PLAY } from './howToPlay';

const TEACHES: Record<ArcadeGameId, string> = {
  'packet-runner': 'Firewalls, latency spikes and timeouts on a network path.',
  'firewall-defender': 'Blocking attacks without shooting real users.',
  techle: 'Everyday infrastructure vocabulary.',
  'terminal-ctf': 'Shell basics: hidden files, search, and not leaving secrets in plain sight.',
  'oncall-hero': 'Alert triage and error budgets.',
  'container-tetris': 'Packing work onto machines without leaving awkward gaps.',
  'phish-or-legit': 'Phishing, look-alike domains and risky permission prompts.',
  'pipeline-snake': 'A CI pipeline that grows when commits land and fails when tests break.',
  'code-typer': 'Reading and typing real Python, TypeScript, Bash and YAML.',
  'scale-it': 'CDN, load balancer, cache, replicas and queues under a traffic spike.',
  'trace-hunt': 'Finding the span that caused a slow or failed request, not the symptom.',
  'query-lab': 'Filtering security events until the rows answer the incident question.',
  'least-privilege': 'Granting only the access a job needs.',
  'regex-relay': 'Writing a pattern that catches bad log lines and leaves clean lines alone.',
  'merge-conflict': 'Choosing a merge that keeps the behaviour the tests require.',
  'recall-or-reject': 'Keeping retrieved passages that support an answer and rejecting look-alikes.',
};

function norm(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function arcadeGameFromQuestion(question: string): ArcadeGameId | null {
  const q = norm(question);
  let best: ArcadeGameId | null = null;
  let bestLen = 0;
  for (const id of ARCADE_GAME_IDS) {
    const title = norm(ARCADE_GAME_LABELS[id].title);
    const idWords = norm(id.replace(/-/g, ' '));
    for (const needle of [title, idWords]) {
      if (needle.length >= 4 && q.includes(needle) && needle.length > bestLen) {
        best = id;
        bestLen = needle.length;
      }
    }
  }
  return best;
}

export function isArcadeHelpQuestion(question: string): boolean {
  const q = question.toLowerCase();
  if (!/\b(arcade|mini-?games?|how (do|can|to) (i |you )?play|how to play)\b/.test(q) && !arcadeGameFromQuestion(question)) {
    return false;
  }
  return (
    /\b(arcade|mini-?game|how to play|how do i play|how can i play|controls|touch|keyboard)\b/.test(q) ||
    Boolean(arcadeGameFromQuestion(question) && /\b(play|game|controls|score|learn|teach)\b/.test(q))
  );
}

function howToText(id: ArcadeGameId): string {
  const label = ARCADE_GAME_LABELS[id];
  const how = HOW_TO_PLAY[id];
  const keys = how.keyboard.map((row) => `${row.keys.join(' or ')}: ${row.action}`).join('; ');
  const touch = how.touch.map((row) => row.action).join('; ');
  return [
    `${label.title} (${label.minutes} min). ${how.goal}`,
    `What you learn: ${TEACHES[id]}`,
    `Keyboard: ${keys}.`,
    `Touch: ${touch}.`,
    `Scoring: ${how.scoring.join(' ')}`,
    `Tip: ${how.tip}`,
  ].join(' ');
}

/** A grounded how-to-play answer, or null when the question is not about playing a game. */
export function answerArcadeHelp(question: string): { answer: string; topic: string } | null {
  if (!isArcadeHelpQuestion(question)) return null;
  const id = arcadeGameFromQuestion(question);
  if (id) return { topic: `Arcade — ${ARCADE_GAME_LABELS[id].title}`, answer: howToText(id) };
  const list = ARCADE_GAME_IDS.map((game) => `${ARCADE_GAME_LABELS[game].title}: ${ARCADE_GAME_LABELS[game].blurb}`).join(' ');
  return {
    topic: 'Engineering Arcade',
    answer: `The Engineering Arcade has ${ARCADE_GAME_IDS.length} optional tech games. The owner turns the arcade on and picks the games in Site Controls. Ask how to play a game by name for keyboard and touch controls. ${list}`,
  };
}

export function arcadeKnowledgeChunks(): Array<{ id: string; topic: string; text: string; keywords: string[] }> {
  const overview = answerArcadeHelp('arcade games how to play')!;
  return [
    {
      id: 'arcade-overview',
      topic: overview.topic,
      text: overview.answer,
      keywords: ['arcade', 'games', 'play', 'how', 'mini'],
    },
    ...ARCADE_GAME_IDS.map((id) => ({
      id: `arcade-${id}`,
      topic: `Arcade — ${ARCADE_GAME_LABELS[id].title}`,
      text: howToText(id),
      keywords: [id, ...norm(ARCADE_GAME_LABELS[id].title).split(' '), 'play', 'game', 'arcade', 'controls'],
    })),
  ];
}
