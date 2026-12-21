import type { ArcadeGameId } from './catalog';

/** Colour of a legend swatch: the game's `--arcade-*` token for that thing. */
export type HowToSwatch = 'accent' | 'good' | 'warn' | 'bad' | 'muted';

export interface HowToLegend {
  swatch: HowToSwatch;
  /** Short mark drawn inside the swatch (a letter, symbol or emoji). */
  glyph: string;
  label: string;
}

export interface HowToKey {
  /** Key caps pressed together or as alternatives, e.g. ['Space', '↑']. */
  keys: string[];
  action: string;
}

export type HowToGesture = 'tap' | 'swipe-left' | 'swipe-right' | 'swipe-down' | 'swipe' | 'drag' | 'hold' | 'button' | 'type';

export interface HowToTouch {
  gesture: HowToGesture;
  action: string;
}

export interface HowToPlay {
  /** One-line goal, shown on the intro card and as the walkthrough's first heading. */
  goal: string;
  /** What the visitor will see on screen, as a colour legend. */
  legend: HowToLegend[];
  keyboard: HowToKey[];
  touch: HowToTouch[];
  scoring: string[];
  tip: string;
}

/**
 * First-run walkthrough and intro copy. Plain English: the site's page translator translates it.
 * Swatch colours match what each game draws, so the legend reads like the real screen.
 */
export const HOW_TO_PLAY: Record<ArcadeGameId, HowToPlay> = {
  'packet-runner': {
    goal: 'Keep your data packet racing across the network for as long as you can.',
    legend: [
      { swatch: 'accent', glyph: '◆', label: 'Your packet' },
      { swatch: 'bad', glyph: '▮', label: 'Firewall: jump over it' },
      { swatch: 'bad', glyph: '▲', label: 'Latency spike: jump over it' },
      { swatch: 'bad', glyph: '✈', label: 'Timeout drone: duck under it (from 150 points)' },
    ],
    keyboard: [
      { keys: ['Space', '↑'], action: 'Jump' },
      { keys: ['↓'], action: 'Duck (hold)' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [
      { gesture: 'tap', action: 'Tap anywhere to jump' },
      { gesture: 'swipe-down', action: 'Swipe down to duck' },
      { gesture: 'button', action: 'Or use the Jump and Duck buttons' },
    ],
    scoring: ['Your score grows with distance.', 'The network speeds up the longer you survive.'],
    tip: 'Once drones show up, watch the sky: duck under them instead of jumping.',
  },
  'firewall-defender': {
    goal: 'You are the firewall. Shoot the attacks, let the real users reach the server.',
    legend: [
      { swatch: 'accent', glyph: '▲', label: 'Your firewall turret' },
      { swatch: 'bad', glyph: '⚠', label: 'Attack (SQLi, XSS, bot…): shoot it' },
      { swatch: 'good', glyph: '✓', label: 'Real user: let it through' },
      { swatch: 'bad', glyph: '✱', label: 'DDoS swarm: clear it fast' },
    ],
    keyboard: [
      { keys: ['←', '→'], action: 'Move (or A / D)' },
      { keys: ['Space'], action: 'Fire (hold to keep firing)' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [
      { gesture: 'drag', action: 'Touch the playfield to aim and shoot; drag to move' },
      { gesture: 'hold', action: 'Or hold the Fire button to shoot' },
    ],
    scoring: [
      'Block an attack: +50, worth more each wave.',
      'Shoot a real user: −100 and you lose health.',
      'An attack that reaches the server costs health. At 0 health the run ends.',
    ],
    tip: 'Read before you fire: green pills with a ✓ are customers.',
  },
  techle: {
    goal: 'Guess the five-letter tech word in six tries.',
    legend: [
      { swatch: 'good', glyph: 'C', label: 'Right letter, right spot' },
      { swatch: 'warn', glyph: 'A', label: 'In the word, wrong spot' },
      { swatch: 'muted', glyph: 'X', label: 'Not in the word' },
    ],
    keyboard: [
      { keys: ['A–Z'], action: 'Type a letter' },
      { keys: ['Enter'], action: 'Submit your guess' },
      { keys: ['Backspace'], action: 'Delete a letter' },
    ],
    touch: [{ gesture: 'type', action: 'Use the on-screen keyboard; it colours letters as you learn them' }],
    scoring: ['Fewer guesses, more points: (7 − guesses) × 100.', 'One daily word for everyone, then practice rounds.'],
    tip: 'Every answer is a tech term, like CACHE, QUEUE or LINUX.',
  },
  'terminal-ctf': {
    goal: 'Use real shell commands to find the hidden flag in each of five missions.',
    legend: [
      { swatch: 'accent', glyph: '$', label: 'Prompt: type a command here' },
      { swatch: 'warn', glyph: '⚑', label: 'FLAG{…}: what you are hunting for' },
      { swatch: 'muted', glyph: '?', label: 'hint: help when stuck (costs points)' },
    ],
    keyboard: [
      { keys: ['Enter'], action: 'Run the command' },
      { keys: ['↑', '↓'], action: 'Previous commands' },
      { keys: ['Tab'], action: 'Complete a command or path' },
      { keys: ['submit FLAG{…}'], action: 'Hand in a flag' },
    ],
    touch: [
      { gesture: 'tap', action: 'Tap the terminal to open the keyboard' },
      { gesture: 'button', action: 'Quick buttons type ls -a, cat, grep -r and more' },
    ],
    scoring: [
      'Each mission: 1000 points, −150 per hint, plus up to 200 for speed.',
      'A wrong flag costs 25. Type exit to finish with your score so far.',
    ],
    tip: 'Start with ls -a: hidden files begin with a dot.',
  },
  'oncall-hero': {
    goal: 'You are on call for 60 seconds. Fix firing services before the error budget burns out.',
    legend: [
      { swatch: 'bad', glyph: '!', label: 'FIRING: tap it to resolve' },
      { swatch: 'good', glyph: '✓', label: 'OK: leave it alone' },
      { swatch: 'warn', glyph: '%', label: 'Error budget: the run ends at 0%' },
    ],
    keyboard: [
      { keys: ['1–9'], action: 'Resolve that service' },
      { keys: ['←', '→', 'Enter'], action: 'Or move and resolve' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'tap', action: 'Tap a red, firing service to resolve it' }],
    scoring: [
      '+100 per fix, up to +50 more for speed.',
      'Fixes in a row build a combo, up to ×2.',
      'Paging a healthy service: −25 and the combo resets.',
    ],
    tip: 'Fix the alert whose timer bar is shortest first.',
  },
  'container-tetris': {
    goal: 'Schedule falling pods onto three nodes. Fill a whole row to clear it.',
    legend: [
      { swatch: 'accent', glyph: 'N', label: 'Pods: nginx, redis, api, db…' },
      { swatch: 'accent', glyph: '▁', label: 'The node below lights up where the pod will land' },
      { swatch: 'bad', glyph: '┄', label: 'Memory limit: keep the stack under it' },
      { swatch: 'good', glyph: '≡', label: 'Full row: node scheduled, row clears' },
    ],
    keyboard: [
      { keys: ['←', '→'], action: 'Move' },
      { keys: ['↑', 'X'], action: 'Rotate (Z rotates back)' },
      { keys: ['↓'], action: 'Drop faster' },
      { keys: ['Space'], action: 'Drop instantly' },
    ],
    touch: [
      { gesture: 'tap', action: 'Tap to rotate' },
      { gesture: 'swipe', action: 'Drag sideways to move' },
      { gesture: 'swipe-down', action: 'Swipe down to drop' },
      { gesture: 'button', action: 'Or use the buttons under the board' },
    ],
    scoring: ['Clear 1, 2, 3 or 4 rows: 100, 300, 500 or 800 × level.', 'Every 10 rows the level goes up and pods fall faster.'],
    tip: 'Leave one column open for the long nginx pod to clear four rows at once.',
  },
  'phish-or-legit': {
    goal: 'Ten messages, one question each: is it phishing or legit?',
    legend: [
      { swatch: 'bad', glyph: '←', label: 'Phish: urgency, odd links, look-alike domains' },
      { swatch: 'good', glyph: '→', label: 'Legit: expected, right domain, no pressure' },
      { swatch: 'accent', glyph: '①', label: 'After you answer, the clues are highlighted' },
    ],
    keyboard: [
      { keys: ['←'], action: 'Phish' },
      { keys: ['→'], action: 'Legit' },
      { keys: ['Enter'], action: 'Next message' },
    ],
    touch: [
      { gesture: 'swipe-left', action: 'Swipe left for phish' },
      { gesture: 'swipe-right', action: 'Swipe right for legit' },
      { gesture: 'button', action: 'Or tap the Phish and Legit buttons' },
    ],
    scoring: ['+100 per right answer, +20 more for each one in a row.', 'A perfect run of ten scores 1,900.'],
    tip: 'Read the sender’s domain letter by letter: c0ntoso is not contoso.',
  },
  'pipeline-snake': {
    goal: 'Steer the pipeline, eat commits to grow it, and never crash.',
    legend: [
      { swatch: 'accent', glyph: '▶', label: 'Pipeline head' },
      { swatch: 'good', glyph: '●', label: 'Commit: eat it to grow' },
      { swatch: 'bad', glyph: '✕', label: 'Failing test: avoid it' },
      { swatch: 'muted', glyph: '▢', label: 'Walls and your own pipeline end the run' },
    ],
    keyboard: [
      { keys: ['↑', '↓', '←', '→'], action: 'Steer (or W A S D)' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [
      { gesture: 'swipe', action: 'Swipe to turn' },
      { gesture: 'button', action: 'Or use the arrow pad' },
    ],
    scoring: ['Each commit: 10 × the speed level.', 'Every 5 commits the pipeline speeds up and a failing test appears.'],
    tip: 'You can line up two turns ahead, so tight corners are easier than they look.',
  },
  'code-typer': {
    goal: 'Type real code as fast and accurately as you can in 60 seconds.',
    legend: [
      { swatch: 'good', glyph: 'a', label: 'Typed correctly' },
      { swatch: 'bad', glyph: 'b', label: 'Mistake: fix it to keep going' },
      { swatch: 'accent', glyph: '▏', label: 'Cursor: the next character' },
    ],
    keyboard: [
      { keys: ['type'], action: 'Type the code exactly' },
      { keys: ['Enter'], action: 'New line (indentation fills in)' },
      { keys: ['Backspace'], action: 'Fix a mistake' },
    ],
    touch: [{ gesture: 'type', action: 'Tap the code to open your keyboard' }],
    scoring: ['Score = words per minute × accuracy.', 'The clock starts on your first key. Pick a language first.'],
    tip: 'Accuracy beats speed: every mistake lowers your score.',
  },
  'scale-it': {
    goal: 'Design a system that survives each traffic spike within budget.',
    legend: [
      { swatch: 'accent', glyph: '•', label: 'Traffic flowing through your design' },
      { swatch: 'bad', glyph: '!', label: 'Red tier: overloaded, requests dropped' },
      { swatch: 'good', glyph: '✓', label: 'Under budget and latency target: level passed' },
    ],
    keyboard: [
      { keys: ['Tab'], action: 'Move between components' },
      { keys: ['Enter'], action: 'Add a component or run' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [
      { gesture: 'tap', action: 'Tap + and − to add or remove components' },
      { gesture: 'button', action: 'Then tap Run simulation' },
    ],
    scoring: ['Pass a level: 1000 + 5 × unspent budget + latency headroom.', 'Each failed run takes 100 off that level.'],
    tip: 'Read-heavy traffic? A CDN and cache help more than extra servers.',
  },
  'trace-hunt': {
    goal: 'Read each request trace and tap the span that actually caused the failure or the delay.',
    legend: [
      { swatch: 'good', glyph: '●', label: 'Healthy span' },
      { swatch: 'warn', glyph: '●', label: 'Slow span: a symptom, unless it is the cause' },
      { swatch: 'bad', glyph: '●', label: 'Failed span' },
      { swatch: 'accent', glyph: '①', label: 'Your pick, then the real cause is revealed' },
    ],
    keyboard: [
      { keys: ['↑', '↓'], action: 'Move between spans' },
      { keys: ['Enter'], action: 'Choose the highlighted span, then go to the next trace' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [
      { gesture: 'tap', action: 'Tap the span you think caused the problem' },
      { gesture: 'button', action: 'Tap Next trace after the explanation' },
    ],
    scoring: ['A first-try cause scores 140.', 'A later correct try scores 100.', 'Eight traces in a run.'],
    tip: 'A slow parent often waits on a child. Look for the deepest span that is slow or failed.',
  },
  'query-lab': {
    goal: 'Answer each incident question by filtering the event table until only the right rows remain.',
    legend: [
      { swatch: 'accent', glyph: '▣', label: 'A filter chip you can turn on' },
      { swatch: 'good', glyph: '✓', label: 'The result matches the expected rows' },
      { swatch: 'bad', glyph: '!', label: 'The result still has extra or missing rows' },
    ],
    keyboard: [
      { keys: ['Tab'], action: 'Move between filter chips' },
      { keys: ['Space', 'Enter'], action: 'Toggle the focused chip, or check the result' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'tap', action: 'Tap chips to build the filter, then tap Check result' }],
    scoring: ['A correct result on the first check scores 150.', 'A later correct check scores 90.', 'Six questions in a run.'],
    tip: 'Start from the question: who, which host, and which action. Extra chips hide the rows you need.',
  },
  'least-privilege': {
    goal: 'Give each job only the permissions it needs. Extra access fails the review.',
    legend: [
      { swatch: 'accent', glyph: '☑', label: 'A permission you granted' },
      { swatch: 'good', glyph: '✓', label: 'The grant matches the job exactly' },
      { swatch: 'bad', glyph: '!', label: 'Something is missing, or something extra was granted' },
    ],
    keyboard: [
      { keys: ['1–9'], action: 'Toggle that permission' },
      { keys: ['Enter'], action: 'Submit the grant, then continue' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'tap', action: 'Tap permissions to grant or remove them, then tap Submit' }],
    scoring: ['An exact grant on the first submit scores 120.', 'A later exact grant scores 70.', 'Eight jobs in a run.'],
    tip: 'Read access is not write access. A wildcard is almost always more than the job needs.',
  },
  'regex-relay': {
    goal: 'Write a pattern that matches every bad log line and none of the clean lines.',
    legend: [
      { swatch: 'bad', glyph: '✕', label: 'A line the pattern should catch' },
      { swatch: 'good', glyph: '✓', label: 'A clean line the pattern must leave alone' },
      { swatch: 'accent', glyph: '=', label: 'Lines your pattern currently matches' },
    ],
    keyboard: [
      { keys: ['type'], action: 'Type the pattern' },
      { keys: ['Enter'], action: 'Check the pattern, then continue' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'type', action: 'Tap the pattern box, type, then tap Check pattern' }],
    scoring: ['A correct pattern on the first check scores 150.', 'A later correct check scores 90.', 'Six sets in a run.'],
    tip: 'Use ^ and $ when the whole line must match. A bare word also matches inside a longer clean line.',
  },
  'merge-conflict': {
    goal: 'Pick the merge that keeps the change you need and leaves the tests green.',
    legend: [
      { swatch: 'accent', glyph: 'A', label: 'Our change' },
      { swatch: 'warn', glyph: 'B', label: 'Their change' },
      { swatch: 'good', glyph: '✓', label: 'The resolution the tests accept' },
    ],
    keyboard: [
      { keys: ['1–3'], action: 'Choose that resolution' },
      { keys: ['Enter'], action: 'Continue after the test result' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'tap', action: 'Tap a resolution, then tap Next pull request' }],
    scoring: ['The right resolution on the first pick scores 130.', 'A later correct pick scores 80.', 'Six pull requests in a run.'],
    tip: 'Read the failing test name. The right merge is the one that keeps both required behaviours.',
  },
  'recall-or-reject': {
    goal: 'Keep the retrieved passages that support the answer, and reject the ones that only look related.',
    legend: [
      { swatch: 'accent', glyph: '☑', label: 'A passage you kept' },
      { swatch: 'good', glyph: '✓', label: 'Your kept set matches the supporting passages' },
      { swatch: 'warn', glyph: '?', label: 'A passage that shares words but does not answer' },
    ],
    keyboard: [
      { keys: ['1–6'], action: 'Keep or reject that passage' },
      { keys: ['Enter'], action: 'Submit the kept passages, then continue' },
      { keys: ['P'], action: 'Pause' },
    ],
    touch: [{ gesture: 'tap', action: 'Tap passages to keep or reject them, then tap Submit' }],
    scoring: ['An exact set on the first submit scores 140.', 'A later exact set scores 80.', 'Six questions in a run.'],
    tip: 'A passage can mention the same product and still fail to answer the question. Keep only what the answer needs.',
  },
};
