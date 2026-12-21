/**
 * Build src/i18n/dictionaries/en-GB.json: the catalog strings whose spelling differs in British
 * English. Rule-based, so it needs no API key and can never reword anything.
 *
 *   npm run i18n:en-gb
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CATALOG = path.join(ROOT, 'src/i18n/catalog.en.json');
const OUT = path.join(ROOT, 'src/i18n/dictionaries/en-GB.json');

/** Proper names keep their own spelling. */
const PROTECTED = [
  'Security & Trust Organization', 'Initial Learning Program', 'OpenAI API', 'App Check', 'localization',
];

const RULES = [
  // Not in #anchors or <a|b> command arguments.
  [/(?<![#|])\b(hono|colo|behavio|favo|endeavo|demeano|labo|neighbo)r(s|ed|ing|able|ably|ite|ites|ful|al)?\b/gi, '$1ur$2'],
  // organize → organise, optimization → optimisation (not size, prize, resize, seize, capsize).
  [/\b((?!re|cap|over|down|up)[a-z]{3,}?)iz(e|es|ed|er|ers|ing|able|ation|ations)\b/gi, '$1is$2'],
  [/\b(anal|paral|catal)yz(e|es|ed|er|ers|ing)\b/gi, '$1ys$2'],
  [/\b(cent)er(s|ed)?\b/gi, (_, a, b) => `${a}re${b === 'ed' ? 'd' : (b ?? '')}`],
  [/\b(licen)se(s)?\b/gi, '$1ce$2'],
  [/\b(defen|offen)se\b/gi, '$1ce'],
  [/\bprogram(s)?\b/gi, 'programme$1', (text) => !/programming/i.test(text)],
  [/\b(catalog)(s)?\b/gi, '$1ue$2'],
  [/\b(travel|cancel|label|model|signal)(ed|ing|er|ers)\b/gi, '$1l$2'],
  [/\b(fulfill|enroll|skillful)(ment)?\b/gi, (m) => m.replace(/ll/i, 'l')],
  [/\bgray\b/gi, 'grey'],
  [/\bjudgment(s)?\b/gi, 'judgement$1'],
];

const matchCase = (from, to) =>
  from === from.toUpperCase() && /[A-Z]{2}/.test(from)
    ? to.toUpperCase()
    : from[0] === from[0].toUpperCase()
      ? to[0].toUpperCase() + to.slice(1)
      : to;

export function toBritish(text) {
  const saved = [];
  let out = text;
  for (const name of PROTECTED) {
    out = out.replaceAll(name, (m) => `\u0001${saved.push(m) - 1}\u0001`);
  }
  for (const [re, to, when] of RULES) {
    if (when && !when(text)) continue;
    out = out.replace(re, (m) => matchCase(m, m.replace(new RegExp(re.source.replace('(?<![#|])', ''), 'i'), to)));
  }
  return out.replace(/\u0001(\d+)\u0001/g, (_, i) => saved[Number(i)]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  // Case-sensitive lookups in English: certificates and courses are listed under their own names.
  const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
  const entries = catalog.map((s) => [s, toBritish(s)]).filter(([a, b]) => a !== b);
  fs.writeFileSync(OUT, `${JSON.stringify(Object.fromEntries(entries), null, 1)}\n`);
  console.log(`en-GB: ${entries.length} strings differ from US English.`);
}
