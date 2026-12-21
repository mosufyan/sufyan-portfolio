/**
 * Machine-translate the site-text catalog (src/i18n/catalog.en.json) into every site locale with
 * Grok, writing reviewable JSON maps to src/i18n/dictionaries/<locale>.json ({ "English": "translation" }).
 *
 *   npm run i18n:translate                    → fill missing strings for all locales
 *   npm run i18n:translate -- hi-IN ta-IN     → only these locales
 *   npm run i18n:translate -- --prune         → also drop entries no longer in the catalog
 *
 * British English is rule-based instead: npm run i18n:en-gb.
 * Names and commands listed in src/i18n/keepEnglish.json are skipped.
 *
 * Resumable: existing translations are kept (edit the JSON to correct one). Needs GROK_API_KEY
 * in .env. Placeholders like {0} must survive translation or the entry is skipped (stays English).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Dictionary } from '../src/i18n/domTranslator.ts';
import { OWNER_NAME } from '../src/i18n/ownerName.ts';
import { MESSAGES } from '../src/i18n/translate.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/catalog.en.json'), 'utf8'));
const KEEP_ENGLISH = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/keepEnglish.json'), 'utf8')));
const OUT_DIR = path.join(ROOT, 'src/i18n/dictionaries');

const LOCALES = {
  'hi-IN': 'Hindi (hi-IN, Devanagari script)',
  'te-IN': 'Telugu (te-IN, Telugu script)',
  'kn-IN': 'Kannada (kn-IN, Kannada script)',
  'ta-IN': 'Tamil (ta-IN, Tamil script)',
  'ur-IN': 'Urdu (ur-IN, Perso-Arabic Nastaliq script)',
  'ar-SA': 'Modern Standard Arabic (ar-SA)',
};

const API_KEY = (process.env.GROK_API_KEY || '').trim();
const BASE = (process.env.GROK_API_BASE_URL || 'https://api.x.ai/v1').replace(/\/$/, '');
const MODEL = process.env.GROK_I18N_MODEL || process.env.GROK_MODEL || 'grok-4.3';
const BATCH_CHARS = 6000;
const CONCURRENCY = Number(process.env.I18N_CONCURRENCY || 6);

if (!API_KEY) {
  console.error('GROK_API_KEY is not set (.env).');
  process.exit(1);
}

const args = process.argv.slice(2);
const prune = args.includes('--prune');
const only = args.filter((a) => !a.startsWith('--'));
const targets = Object.keys(LOCALES).filter((l) => only.length === 0 || only.includes(l));

const placeholders = (s) => (s.match(/\{\d+\}/g) || []).sort().join(',');

function systemPrompt(locale) {
  return [
    `You are a professional localizer translating the website of a senior software / security / cloud engineer into ${LOCALES[locale]}.`,
    'Audience: recruiters and hiring managers. Use natural, professional, concise wording a native speaker would expect on a modern tech website; short UI labels stay short.',
    'Keep in the original Latin script: company and product names (Cisco Systems Inc., HCL America Inc./HCLTech, Tata Consultancy Services, AWS, Azure, GCP, Databricks, Kubernetes, LinkedIn, Cloudflare, Grok...), certification titles, technology names, acronyms (CV, OTP, QR, PDF, ATS, SRE, CI/CD, API, AI), code, commands, file names, email addresses and URLs.',
    `Write the site owner's name, Mohammed Sufyan, as ${OWNER_NAME[locale]}.`,
    'Keep numbers, symbols, arrows, bullets (· • → ↗), emoji, and placeholders like {0} exactly as they appear. Do not add quotes or explanations.',
    'Reply with JSON {"t": [...]} containing one translated string per input string, same order and count.',
  ].join(' ');
}

async function callGrok(locale, batch, attempt = 1) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt(locale) },
        { role: 'user', content: JSON.stringify({ s: batch }) },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      return callGrok(locale, batch, attempt + 1);
    }
    throw new Error(`Grok ${res.status}: ${text.slice(0, 200)}`);
  }
  const body = await res.json();
  const content = body.choices?.[0]?.message?.content || '';
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    if (attempt < 3) return callGrok(locale, batch, attempt + 1);
    throw new Error('Grok returned invalid JSON');
  }
  const out = Array.isArray(parsed.t) ? parsed.t : [];
  if (out.length !== batch.length) {
    if (attempt < 3) return callGrok(locale, batch, attempt + 1);
    throw new Error(`Grok returned ${out.length} strings for ${batch.length}`);
  }
  return { out, usage: body.usage };
}

function batches(list) {
  const out = [];
  let cur = [];
  let size = 0;
  for (const s of list) {
    if (cur.length && (size + s.length > BATCH_CHARS || cur.length >= 60)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(s);
    size += s.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

async function pool(tasks, n) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < tasks.length) {
        const idx = i++;
        results[idx] = await tasks[idx]();
      }
    }),
  );
  return results;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const catalogSet = new Set(CATALOG);
let totalTokens = 0;

for (const locale of targets) {
  const file = path.join(OUT_DIR, `${locale}.json`);
  const existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  if (prune) for (const k of Object.keys(existing)) if (!catalogSet.has(k)) delete existing[k];
  const limit = Number(process.env.I18N_LIMIT || 0);
  // Same lookup as the page: skip what t() messages, "A · B" splitting or patterns already cover.
  const messages = Object.entries(MESSAGES['en-US']).map(([key, en]) => [en, MESSAGES[locale][key]]);
  const dict = new Dictionary(locale, [...messages.filter(([en, t]) => t && !en.includes('{')), ...Object.entries(existing)]);
  const covered = (s) => dict.lookup(s.replace(/\{(\d+)\}/g, '1$1')) !== null;
  const missing = CATALOG.filter((s) => !(s in existing) && !KEEP_ENGLISH.has(s) && !covered(s)).slice(0, limit || undefined);
  const work = batches(missing);
  console.log(`${locale}: ${Object.keys(existing).length} kept, ${missing.length} to translate in ${work.length} batches`);
  let skipped = 0;
  let done = 0;
  const save = () => {
    const sorted = Object.fromEntries(Object.entries(existing).sort(([a], [b]) => a.localeCompare(b, 'en')));
    fs.writeFileSync(file, `${JSON.stringify(sorted, null, 1)}\n`);
  };
  await pool(
    work.map((batch) => async () => {
      try {
        const { out, usage } = await callGrok(locale, batch);
        totalTokens += usage?.total_tokens || 0;
        batch.forEach((src, i) => {
          const t = typeof out[i] === 'string' ? out[i].trim() : '';
          if (!t || placeholders(t) !== placeholders(src)) {
            skipped++;
            return;
          }
          existing[src] = t;
        });
      } catch (err) {
        console.warn(`  ${locale} batch failed: ${err.message}`);
        skipped += batch.length;
      }
      done++;
      if (done % 5 === 0) {
        save();
        process.stdout.write(`  ${locale} ${done}/${work.length}\n`);
      }
    }),
    CONCURRENCY,
  );
  save();
  console.log(`${locale}: done (${Object.keys(existing).length} entries, ${skipped} skipped → stay English)`);
}
console.log(`Total tokens: ${totalTokens}`);
