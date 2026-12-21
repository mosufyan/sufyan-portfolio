/**
 * Normalize assistant/caption text for on-screen display:
 * restore spoken-style emails/URLs to literal forms, keep contact facts readable.
 */
/** Always between spaces, so words that contain "dot" stay whole and matching cannot backtrack. */
const SPOKEN_DOT = /\s+(?:dot|period|point|devotee)\s+/gi;
const SPOKEN_SLASH = /\s+(?:slash|\/)\s+/gi;

/** "dot", "at" and "slash" as voice replies spell them in the site's other languages. */
const NATIVE_DOT = 'ڈاٹ|دوت|نقطة|डॉट|डाट|డాట్|ಡಾಟ್|டாட்';
const NATIVE_AT = 'ایٹ|اٹ|آت|أت|ऐट|एट|अट|ఎట్|అట్|యాట్|ಅಟ್|ಆಟ್|ಎಟ್|ಆಯ್ಟ್|அட்|ஆட்|ஏட்|அட்';
const NATIVE_SLASH = 'سلیش|سلاش|स्लैश|స్లాష్|ಸ್ಲ್ಯಾಶ್|ಸ್ಲಾಶ್|ஸ்லாஷ்';
/** The owner's name as the start of a fully transliterated email address. */
const NATIVE_SUFYAN =
  'sufyan|سفیان|سفيان|صوفيان|सुफ़ियान|सूफ़ियान|सुफियान|सूफियान|सुफ़यान|సుఫ్యాన్|సుఫియాన్|సూఫియాన్|ಸುಫಿಯಾನ್|ಸುಫ್ಯಾನ್|ಸೂಫಿಯಾನ್|சுஃப்யான்|சுஃபியான்|சுபியான்';
const LINKEDIN_WORD =
  /linked\s?in|لنکڈ\s?ا[ِ]?ن|لینکڈ\s?ان|لينكد\s?إن|لينكدإن|लिंक्ड\s?इन|लिंक्डइन|లింక్డ్\s?ఇన్|లింక్డ్‌ఇన్|లింక్డ్ఇన్|ಲಿಂಕ್ಡ್\s?ಇನ್|ಲಿಂಕ್ಡ್‌ಇನ್|ಲಿಂಕ್ಡ್ಇನ್|லிங்க்ட்\s?இன்|லிங்க்ட்இன்/i;

/** "sufyan ڈاٹ net ایٹ gmail ڈاٹ com" → the English words, which the steps below turn into an address. */
function nativeSpellingToEnglish(text: string): string {
  const between = (words: string, replacement: string) =>
    [new RegExp(`(?<=[a-z0-9])\\s*(?:${words})\\s*(?=[a-z0-9])`, 'gi'), replacement] as const;
  return [between(NATIVE_DOT, '.'), between(NATIVE_AT, '@'), between(NATIVE_SLASH, '/')].reduce(
    (out, [pattern, replacement]) => out.replace(pattern, replacement),
    text
  );
}

/** Collapse “sufyan dot net at gmail dot com” → sufyan.net@gmail.com (best-effort). */
export function restoreSpokenEmail(text: string): string {
  return text.replace(
    /\b([a-z0-9][a-z0-9_+-]*(?:\s+(?:dot|period|point|devotee)\s+[a-z0-9_+-]+)+)\s+(?:at|@)\s+([a-z0-9][a-z0-9-]*(?:\s+(?:dot|period|point|devotee)\s+[a-z0-9-]+)+)\b/gi,
    (_full, local: string, domain: string) => {
      const left = local.replace(SPOKEN_DOT, '.');
      const right = domain.replace(SPOKEN_DOT, '.');
      return `${left}@${right}`;
    }
  );
}

/** Collapse “linkedin.com slash in slash mohammed-sufyan” → linkedin.com/in/mohammed-sufyan. */
export function restoreSpokenUrlPath(text: string): string {
  return text.replace(
    /\b((?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|mohammedsufyan\.com)(?:(?:\s*\/\s*|\s+slash\s+)[a-z0-9._~-]+)+)\b/gi,
    (full) => full.replace(SPOKEN_SLASH, '/').replace(/\s+/g, '')
  );
}

/** Known contact literals — if a spoken variant appears, force the canonical form. */
export function enforceCanonicalContact(
  text: string,
  contacts: { email?: string; linkedin?: string } = {}
): string {
  let out = restoreSpokenUrlPath(restoreSpokenEmail(text));
  const email = (contacts.email || '').trim();
  if (email.includes('@')) {
    const [local, domain] = email.split('@');
    const spoken = new RegExp(
      `${escapeRegExp(local).replace(/\\\./g, '(?:\\.|\\s*(?:dot|period|point|devotee)\\s*)')}` +
        `\\s*(?:at|@)\\s*` +
        `${escapeRegExp(domain).replace(/\\\./g, '(?:\\.|\\s*(?:dot|period|point|devotee)\\s*)')}`,
      'gi'
    );
    out = out.replace(spoken, email);
    // Whole address in another script: "سفیان ڈاٹ نیٹ ایٹ جی میل ڈاٹ کام".
    out = out.replace(
      new RegExp(
        `(?:${NATIVE_SUFYAN})\\s*(?:${NATIVE_DOT}|\\.)\\s*\\S+\\s+(?:${NATIVE_AT}|@)\\s+\\S+(?:\\s+\\S+)?\\s+(?:${NATIVE_DOT}|\\.)\\s*[^\\s،۔।,.]+`,
        'gi'
      ),
      email
    );
  }
  const linkedin = (contacts.linkedin || '').trim();
  if (linkedin) {
    const bare = linkedin.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    out = out.replace(
      new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?${escapeRegExp(bare)}`, 'gi'),
      linkedin
    );
    // A bare "linkedin.com", or the profile misspelled ("linkedin.com/in/mohammedsufyan"): use the real
    // one. Other people's profiles are left alone.
    const slug = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');
    const own = slug(bare.split('/').pop() || '');
    let linked = false;
    out = out.replace(
      /(?<![\w.-])(?:https?:\/\/)?(?:www\.)?linkedin\.com(?![\w-]|\.\w)(\/[a-z0-9._~%/-]*)?/gi,
      (found, rest: string = '') => {
        linked = true;
        const path = slug(rest.replace(/^\/in\b/i, ''));
        const trail = found.endsWith('.') ? '.' : '';
        return !path || path === own ? `${linkedin}${trail}` : found;
      }
    );
    // Contact answers that name LinkedIn without any address still get the link.
    if (email && out.includes(email) && LINKEDIN_WORD.test(out) && !linked) {
      out = `${out.trimEnd()}\n\nLinkedIn: ${linkedin}`;
    }
  }
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function prepareAssistantDisplayText(
  text: string,
  contacts?: { email?: string; linkedin?: string }
): string {
  let out = nativeSpellingToEnglish(text.replace(/\r\n/g, '\n'));
  out = restoreSpokenEmail(out);
  out = restoreSpokenUrlPath(out);
  out = enforceCanonicalContact(out, contacts);
  return out;
}

/** 'rtl' for mainly Urdu or Arabic text, also when it opens with an English name. */
export function assistantTextDirection(text: string): 'rtl' | undefined {
  const prose = text.replace(/```[\s\S]*?```|https?:\/\/\S+|\S+@\S+/g, '');
  const rtl = prose.match(/[\u0590-\u08ff\ufb50-\ufefc]/g)?.length ?? 0;
  const latin = prose.match(/[a-z]/gi)?.length ?? 0;
  return rtl > 0 && rtl >= latin * 0.4 ? 'rtl' : undefined;
}
