/**
 * Build the site-text translation catalog: every visitor-facing English string in the
 * public components, content data and user-facing utils.
 *
 *   npm run i18n:extract          → writes src/i18n/catalog.en.json
 *   npm run i18n:extract -- --check → exits 1 if the catalog is out of date (CI)
 *
 * The catalog is what the dictionaries in src/i18n/dictionaries translate, and what the runtime
 * translator (src/i18n/domTranslator.ts) looks up. Extra strings are harmless (never shown);
 * missing strings stay English until the next extract + translate.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';
import { normalizeSource } from '../src/i18n/normalize.ts';
import { diagramLabels } from '../src/i18n/diagramLabels.ts';
import { SCENARIOS } from '../src/arcade/games/phish-or-legit/scenarios.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'src/i18n/catalog.en.json');

/** Admin-only UI stays English: never extracted. */
const ADMIN_FILE = /^(Owner|AiProviders|CvAnalytics|AlertNotifyConfigFields|ChatConfigFields|BookingLinkField|SiteLanguagesField|AssistantMetricChart|SiteTranslationsPanel)/;

function sourceFiles() {
  const out = [];
  const add = (dir, filter) => {
    for (const name of fs.readdirSync(path.join(ROOT, dir))) {
      if (/(?:\.test\.|\.d\.ts$)/.test(name) || !/\.(tsx?|mjs)$/.test(name)) continue;
      if (filter && !filter(name)) continue;
      out.push(path.join(dir, name));
    }
  };
  add('src/components', (n) => !ADMIN_FILE.test(n));
  // architectureKnowledge is what the chat AI reads, never shown on the page.
  add('src/data', (n) => !/^architectureKnowledge/.test(n));
  // Utils that only build Owner Console text, owner-side validation, or ATS plain text
  // (ATS parsers expect English) are skipped.
  add('src/utils', (n) => !/^(owner|assistantFunnel|assistantPortfolio|assistantCharts|assistantDisplayText|announcementValidation|contactMessageLogValidation|cvDownloadLogValidation|portfolioContentValidation|atsFormatter|engagementTelemetry|grokRealtimeVoice|voiceTransport|chatSessionExpiry|ownerPolicySync|aiProviders|voiceLocales|siteInsights)/.test(n));
  // Arcade chrome and game UI. Game data is read separately (GAME_DATA below): questions, hints and
  // lessons are translated; code, logs, shell output and sample messages stay English.
  add('src/arcade', (n) => !/^(registry|icons|types)\./.test(n));
  for (const game of fs.readdirSync(path.join(ROOT, 'src/arcade/games'))) {
    add(`src/arcade/games/${game}`, (n) => n.endsWith('.tsx') && !/^(harness|preview)\./.test(n));
  }
  out.push('src/App.tsx');
  return out.sort();
}

/** JSX attributes whose values are visible / spoken text. */
const TEXT_ATTRS = new Set(['placeholder', 'title', 'alt', 'aria-label', 'aria-description', 'aria-roledescription', 'label']);
/** Object keys / attributes that never hold display text. */
const NON_TEXT_KEYS = new Set([
  'className', 'class', 'id', 'key', 'href', 'src', 'type', 'role', 'target', 'rel', 'name', 'htmlFor',
  'icon', 'color', 'accent', 'variant', 'size', 'url', 'link', 'image', 'logo', 'email', 'phone',
  'credentialId', 'slug', 'path', 'route', 'mime', 'mimeType', 'format', 'lang', 'locale', 'dir', 'tone',
  'layoutId', 'testId', 'data-testid', 'autoComplete', 'inputMode', 'pattern', 'method', 'encType',
  'd', 'viewBox', 'fill', 'stroke', 'transform', 'gradient', 'from', 'to', 'via', 'ease',
  'keywords', 'skill', 'skills', 'tags', 'value', 'boxShadow', 'font', 'backgroundSize', 'textShadow', 'filter',
]);

/** In src/data these keys are visible content (job titles, skill chips), not identifiers. */
const CONTENT_KEYS = new Set(['role', 'skills', 'tags', 'name']);
let inData = false;

/** Words the filters below reject (lowercase or built at runtime) but visitors do see. */
const EXTRA = [
  'role', 'roles', 'credential', 'credentials', 'cert', 'certs', 'matching', 'highlighted', 'more', 'proofs',
  'pages', 'words', 'endorsements', 'awards', 'quotes', 'AI', 'for skill "{0}"', 'Dark', 'Light', 'Cyan', 'Amber',
  '{0} awards, {1} quotes', 'Verify to {0}', 'Technical Skills', 'On', 'Off',
  // Whole sentences: "Verify to" + the button's name does not read naturally in most languages.
  'Verify to Book a Call', 'Verify to Print CV', 'Verify to Copy ATS Text', 'Verify to Install App',
  'Verify to View Architecture Map', 'Verify to Download PDF',
  // Festive banner: the year is filled in at runtime (src/utils/festiveCalendar.ts).
  'Happy New Year {0}',
  'Systems Eng.', 'Tech Lead', 'Lead Architect', 'Security Data Platform',
  'Flagship Cloud, AI & Architecture Credentials', 'Run', 'HCL', 'Systems Eng. → IT Analyst', 'Tech Lead → Lead Architect',
  // Charts in chat answers (src/utils/assistantPortfolioVisuals.ts).
  'total', 'years', 'Certifications by category', 'Certifications by provider', 'Awards by employer',
  'Technical disciplines', 'Years with each employer', 'Career timeline', 'Roles at HCLTech', 'Roles at TCS',
  'At a glance', 'Years of experience', 'Awards', 'Employers', 'TCS',
  // First chat suggestions, sent by the server (server/portfolioChat*).
  // Arcade: words drawn on a canvas, and the Terminal CTF lines that speak to the player.
  'mem limit {0}%', 'matched',
  'failing test', 'Server HP', 'Served', 'Wave', 'WAVE', 'Blocked', 'False positives', 'false positive', 'shoot', 'let through',
  'Block attacks. Let real users through.', 'New threat', 'Faster traffic incoming', 'errors {0}%', 'cost ${0}',
  'Terminal CTF: a simulated shell. Nothing here runs on a real machine.',
  'Type `help` to list commands. Tab completes, arrow keys recall history.',
  '== Mission {0}/{1}: {2} ==', 'Type `hint` if you are stuck, `submit FLAG{...}` when you find it.',
  'Commands (simulated; nothing runs on a real machine):', 'No hints left for this mission. Here is everything so far:',
  'Hint {0}/{1} (-{2} pts):', 'Lesson:', 'x Incorrect flag (-{0} pts). Keep digging.',
  '[ok] Flag accepted! Mission {0}/{1} complete: +{2} pts', 'base {0}, time bonus +{1}, hints used {2}',
  'All {0} missions cleared. Final score: {1}', 'Run ended. Score: {0}',
  'Pipes, redirects and chaining are not supported here. Run one command at a time.',
  'list files (-a shows hidden dotfiles)', 'move around (~, .., absolute and relative)', 'print a file',
  'search text (-r: into directories)', 'find files by name (* and ? wildcards)', 'decode base64',
  'reveal a hint (-{0} pts this mission)', 'submit a flag', 'end the run and keep your score',
  'What is Mohammed’s current role at Cisco?', 'Which clouds and platforms has he worked with?',
  'Summarize his security / Zero Trust experience', 'How can I contact him or request a CV?',
];

function looksLikeText(raw) {
  const s = raw.trim();
  if (s.length < 2 || s.length > 6000) return false;
  if (!/\p{L}/u.test(s)) return false;
  if (!/[A-Za-z]/.test(s)) return false; // already non-English (font-loading samples)
  if (/^(https?:|mailto:|tel:|data:|\/|#|\.\/|\.\.\/)/.test(s)) return false;
  if (/^[<?[\\]/.test(s) || /^[A-Z]+;|^[A-Z-]+:[^ ]/.test(s)) return false; // markup, queries, selectors, regex, vCard
  if (/\{0\}px|-gradient\(|^(start|end) \d+%$|^(flowchart|sequenceDiagram) |^\S+\.(png|pdf|vcf)$|^no(opener|referrer)|^xM/.test(s)) return false; // CSS, diagrams, file names
  if (/\b\d+px\b|rgba?\(|monospace|system-ui|sans-serif/.test(s)) return false; // CSS values
  // Needs at least one real word of 2+ letters outside placeholders.
  const words = s.replace(/\{\d+\}/g, ' ').match(/\p{L}{2,}/gu) || [];
  if (words.length === 0) return false;
  if (!/\s/.test(s) && /^[a-z]+$/.test(s)) return false; // lone lowercase keyword ("absolute", "agentic")
  if (s.length <= 3 && !/\s/.test(s)) return false; // "AI", "A4", "AE"
  if (/^\{0\}[-\w]{1,3}$/.test(s)) return false;
  if (/^[\w.-]+@[\w.-]+$/.test(s)) return false; // email
  // Tailwind / CSS class lists: tokens with ':' or '[' or many hyphenated tokens.
  const tokens = s.split(/\s+/);
  const classy = tokens.filter((t) => /[:[\]]|^-?[a-z]+(-[a-z0-9./%]+)+$/.test(t)).length;
  if (tokens.length >= 2 && classy / tokens.length > 0.5) return false;
  if (tokens.length === 1) {
    // Single tokens: keep capitalised words / acronyms-with-words; drop identifiers & keys.
    if (/^[a-z][a-zA-Z0-9]*$/.test(s) && s.length > 1) return /^[a-z]+$/.test(s) && s.length <= 14 ? true : false;
    if (/^[a-z0-9_.:/-]+$/.test(s)) return false; // kebab / snake / paths
    if (/^[A-Z0-9_]+$/.test(s) && s.includes('_')) return false; // CONSTANT_CASE
  }
  if (/^[\w-]+\(.*\)$/.test(s) && !/\s/.test(s)) return false; // fn(call)
  if (/^[a-z]+(\.[a-zA-Z]+)+$/.test(s)) return false; // i18n keys / dotted paths
  if (/^(rgba?|hsla?|var|calc|url|color-mix)\(|^!|^arcade-/.test(s)) return false;
  return true;
}

/** Keys in game data that hold sentences for the player, per file. Everything else there is code or sample data. */
const GAME_DATA = {
  'least-privilege/logic.ts': ['job', 'lesson'],
  'merge-conflict/logic.ts': ['title', 'testName', 'lesson', 'label'],
  'oncall-hero/logic.ts': [],
  'phish-or-legit/scenarios.ts': ['context', 'reason', 'lesson'],
  'query-lab/logic.ts': ['question', 'lesson'],
  'recall-or-reject/logic.ts': ['question', 'lesson', 'text'],
  'regex-relay/logic.ts': ['prompt', 'lesson'],
  'scale-it/logic.ts': ['label', 'blurb', 'name', 'lb', 'app'],
  'terminal-ctf/logic.ts': ['title', 'objective', 'hints', 'lesson'],
  'trace-hunt/logic.ts': ['title', 'lesson'],
};

const strings = new Set(EXTRA);
const keep = (raw) => {
  // Content diagrams (case studies) are drawn with translated labels: catalog the labels, not the source.
  if (inData && /^\s*(flowchart|graph|sequenceDiagram)\b/.test(raw)) {
    for (const label of diagramLabels(raw)) keep(label);
    return;
  }
  const norm = normalizeSource(raw);
  if (norm && looksLikeText(norm)) strings.add(norm);
};

function gameData(node, keys, key, sentences) {
  if (!node || typeof node.type !== 'string' || node.type.startsWith('TS')) return;
  if (node.type === 'StringLiteral' || node.type === 'TemplateLiteral') {
    const text = node.type === 'StringLiteral' ? node.value : templateText(node);
    // Coaching sentences (Scale It!) are plain return values.
    if (keys.includes(key) || (sentences && /^[A-Z].*\s.*\.$/.test(text))) keep(text);
    return;
  }
  let next = key;
  if (node.type === 'ObjectProperty') next = node.key.name ?? node.key.value;
  // Least Privilege: P(id, 'Read reports bucket').
  if (node.type === 'CallExpression') {
    if (node.callee.name === 'P') keep(node.arguments[1].value);
    next = '';
  }
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'key' || k === 'extra' || /omments$/.test(k)) continue;
    const v = node[k];
    if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && gameData(c, keys, next, sentences));
    else if (v && typeof v.type === 'string') gameData(v, keys, next, sentences);
  }
}

function templateText(node) {
  // `${n} roles` → "{0} roles" (runtime normalises digits the same way).
  let out = '';
  node.quasis.forEach((q, i) => {
    out += q.value.cooked ?? q.value.raw;
    if (i < node.expressions.length) out += `{${i}}`;
  });
  return out;
}

function walk(node, parent, parentKey) {
  if (!node || typeof node.type !== 'string') return;
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'TSTypeAnnotation':
    case 'TSTypeAliasDeclaration':
    case 'TSInterfaceDeclaration':
    case 'TSLiteralType':
      return;
    case 'CallExpression': {
      const callee = node.callee;
      const name = callee.type === 'MemberExpression' ? `${callee.object?.name}.${callee.property?.name}` : callee.name;
      if (/^console\.|^(require|import|cn|clsx|twMerge|querySelector|getElementById|addEventListener|removeEventListener|getItem|setItem|removeItem|trackEngagement|matchMedia)$/.test(name || '') ||
          /\.(querySelector|querySelectorAll|getItem|setItem|removeItem|addEventListener|removeEventListener|matchMedia|startsWith|endsWith|includes|split|replace|test|get|getAll|has|set|append|delete|closest|toggle|add|remove|contains)$/.test(name || '')) {
        return;
      }
      break;
    }
    case 'BinaryExpression':
      if (['===', '!==', '==', '!='].includes(node.operator)) return; // comparisons hold keys
      break;
    case 'JSXAttribute': {
      const attr = typeof node.name.name === 'string' ? node.name.name : `${node.name.namespace?.name}:${node.name.name?.name}`;
      if (!TEXT_ATTRS.has(attr)) {
        if (NON_TEXT_KEYS.has(attr) || attr.startsWith('data-') || attr.startsWith('on') || attr.startsWith('aria-')) return;
      }
      break;
    }
    case 'ObjectProperty': {
      const k = node.key.type === 'Identifier' ? node.key.name : node.key.value;
      if (NON_TEXT_KEYS.has(k) && !(inData && CONTENT_KEYS.has(k))) return;
      walk(node.value, node, 'value');
      return;
    }
    case 'JSXText':
      keep(node.value);
      return;
    case 'StringLiteral':
      if (parentKey === 'source' || parent?.type === 'TSLiteralType') return;
      keep(node.value);
      return;
    case 'TemplateLiteral':
      if (parent?.type === 'TaggedTemplateExpression') return;
      keep(templateText(node));
      for (const e of node.expressions) walk(e, node, 'expressions');
      return;
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'comments' || key.endsWith('Comments')) continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach((c) => c && typeof c.type === 'string' && walk(c, node, key));
    else if (v && typeof v.type === 'string') walk(v, node, key);
  }
}

for (const rel of sourceFiles()) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  inData = rel.startsWith('src/data');
  const ast = parse(code, { sourceType: 'module', plugins: ['typescript', 'jsx'], errorRecovery: true });
  walk(ast.program, null, 'program');
}

inData = false;
for (const [file, keys] of Object.entries(GAME_DATA)) {
  const code = fs.readFileSync(path.join(ROOT, 'src/arcade/games', file), 'utf8');
  gameData(parse(code, { sourceType: 'module', plugins: ['typescript'] }).program, keys, '', file.startsWith('scale-it'));
}
// Clues quoted from the (translated) context line of a Phish or Legit? case.
for (const { fields, tells } of SCENARIOS) {
  for (const { text } of tells) if (fields.context?.includes(text)) strings.add(normalizeSource(text));
}

// en.ts keys are already translated by hand — their English values still belong in the catalog
// so en-GB spelling and any DOM fallback stay consistent.
const catalog = [...strings].sort((a, b) => a.localeCompare(b, 'en'));
const json = `${JSON.stringify(catalog, null, 1)}\n`;

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== json) {
    console.error('src/i18n/catalog.en.json is out of date: run `npm run i18n:extract` (then `npm run i18n:translate`).');
    process.exit(1);
  }
  console.log(`i18n catalog up to date (${catalog.length} strings).`);
} else {
  fs.writeFileSync(OUT, json);
  const chars = catalog.reduce((n, s) => n + s.length, 0);
  console.log(`Wrote ${catalog.length} strings (${chars} chars) to ${path.relative(ROOT, OUT)}.`);
}
