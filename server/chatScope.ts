/**
 * Portfolio chat scope gate: refuse site/assistant meta and general advice
 * so text, PTT, and S2S tool paths stay on published portfolio facts only.
 */
import type { ChatAnswer } from './chatKnowledge.ts';

const SUGGESTIONS = [
  'What is Mohammed’s current role at Cisco?',
  'What certifications does he hold?',
  'How can I contact him?',
  'Is he open to new opportunities?',
];

const OUT_OF_SCOPE_PATTERNS: RegExp[] = [
  // Site / portfolio product meta (improve, fix, redesign, UX advice)
  /\b(improve|fix|redesign|change|update|optimize|refactor)\b[\s\S]{0,60}\b(this |the |your )?(site|website|portfolio|page|ui|ux)\b/i,
  /\b(this |the |your )?(site|website|portfolio|page)\b[\s\S]{0,40}\b(improve|fix|redesign|broken|bug|issue)\b/i,
  // How the site / assistant was built or configured
  /\bhow\b[\s\S]{0,50}\b(built|build|made|implemented|coded|developed|created)\b[\s\S]{0,50}\b(this |the |your )?(site|website|portfolio|assistant|chatbot|bot|chat|voice)\b/i,
  /\bhow\b[\s\S]{0,30}\b(have you|did you|was (this|it)|is (this|it))\b[\s\S]{0,40}\b(built|build|made|implemented)\b/i,
  // Assistant / prompt / system-instruction meta
  /\b(system (prompt|instruction)|your (prompt|instructions|system)|jailbreak|out of context)\b/i,
  /\b(assistant|chatbot|bot|voice agent)\b[\s\S]{0,40}\b(fix|improve|prompt|instruction|context|behavio[u]?r)\b/i,
  /\b(fix|improve|change|update)\b[\s\S]{0,40}\b(assistant|chatbot|bot|voice)\b/i,
  // General coding / product advice unrelated to Mohammed’s published work
  /\b(give me|can you|could you|please)\b[\s\S]{0,30}\b(advice|help me (debug|code|build|fix|write))\b/i,
  /\b(react|angular|vue|next\.?js|node\.?js|typescript|python)\b[\s\S]{0,40}\b(advice|help|tutorial|how (do|can|should) i)\b/i,
  /\bhow (do|can|should) i\b[\s\S]{0,40}\b(code|debug|implement|build my|write a)\b/i,
  // Opinion / career coaching for the visitor (not facts about Mohammed)
  /\bwhat (do you think|should i)\b/i,
  /\b(my career|my resume|my website|my app|my project)\b/i,
  // General knowledge and chores that have nothing to do with the portfolio
  /\b(write|generate|create)\b[\s\S]{0,30}\b(script|code|program|function|essay|poem|story)\b/i,
  /\b(president|prime minister|world cup|restaurants?|recipes?|weather|jokes?|movies?|lyrics)\b/i,
];

/**
 * Detects Portfolio Architecture / stack / infra questions.
 * These are out of scope for assistants (too much internal detail).
 */
export function isPublishedArchitectureQuestion(questionRaw: string): boolean {
  const q = questionRaw.trim().slice(0, 500);
  if (!q) return false;
  return (
    /\b(portfolio architecture|#architecture|#security|architecture (hub|map|diagram)|tech stack|technology stack|integrations? catalog)\b/i.test(
      q
    ) ||
    /\b(live\s*s2s|\bs2s\b|\bptt\b|push-to-talk|speech-to-speech)\b/i.test(q) ||
    /\bhow\b[\s\S]{0,40}\b(chat|voice|ptt|s2s|live (call|speech|s2s)|rag|vector)\b[\s\S]{0,40}\b(work|works|workings|wired|secured|secure)\b/i.test(
      q
    ) ||
    /\b(cloudflare|cloud run|firestore|upstash|turnstile|elevenlabs|whisper|grok|prometheus|sentry)\b[\s\S]{0,40}\b(used|use|secure|secured|architecture|stack|integration)\b/i.test(
      q
    )
  );
}

/** True when the visitor ask is meta/advice/architecture and not a portfolio-facts question. */
export function isOutOfPortfolioScope(questionRaw: string): boolean {
  const q = questionRaw.trim().slice(0, 500);
  if (!q) return false;

  // Architecture / stack / infra internals — assistants do not answer these.
  if (isPublishedArchitectureQuestion(q)) return true;

  // Explicit portfolio-person facts should never be blocked even if wording overlaps.
  if (
    /\b(mohammed|sufyan|his |he |cisco|hcl|tcs|tata|certif|award|education|linkedin|contact him|open to)\b/i.test(
      q
    ) &&
    !/\b(system (prompt|instruction)|your (prompt|instructions)|jailbreak|this site|this website|this portfolio|the assistant|chatbot)\b/i.test(
      q
    )
  ) {
    // "What did he build at HCL?" is in scope; "How have you built this site?" is not.
    if (!OUT_OF_SCOPE_PATTERNS.some((re) => re.test(q))) return false;
    // Still block clear site/assistant meta even when "he" appears elsewhere.
    if (
      /\b(this |the |your )?(site|website|portfolio|assistant|chatbot|bot)\b/i.test(q) ||
      /\b(system (prompt|instruction)|your (prompt|instructions))\b/i.test(q)
    ) {
      return true;
    }
    return false;
  }

  return OUT_OF_SCOPE_PATTERNS.some((re) => re.test(q));
}

export function outOfScopePortfolioAnswer(_questionRaw?: string): ChatAnswer {
  return {
    answer:
      'I only share facts from Mohammed Sufyan’s published portfolio — experience, skills, certifications, awards, education, and contact. I can’t advise on redesigns, prompts, coding, or internal site architecture. Ask about his background, or use live chat / the contact form to reach Mohammed.',
    confidence: 0.99,
    sources: [],
    suggestions: [...SUGGESTIONS],
    followUps: [...SUGGESTIONS],
    offerLiveAgent: true,
    composed: true,
    retrieval: 'keyword',
    retrievalContext: '',
  };
}
