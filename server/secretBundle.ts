/**
 * The site's secrets and settings live in one Secret Manager entry, a JSON object of NAME -> value, because Google
 * bills per stored secret. Cloud Run passes it in as APP_SECRETS; this spreads it into process.env.
 * Import it before any module that reads settings. Without APP_SECRETS (local, tests) it does nothing.
 */
export function applySecretBundle(env: NodeJS.ProcessEnv): string[] {
  const raw = env.APP_SECRETS;
  if (!raw) return [];
  let bundle: unknown;
  try {
    bundle = JSON.parse(raw);
  } catch {
    // The parser's own message can quote part of the secret.
    throw new Error('APP_SECRETS is not valid JSON.');
  }
  if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
    throw new Error('APP_SECRETS must be a JSON object.');
  }
  const entries = Object.entries(bundle);
  for (const [name, value] of entries) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(name) || typeof value !== 'string') {
      throw new Error('APP_SECRETS must map setting names to text values.');
    }
  }
  for (const [name, value] of entries) env[name] = value;
  delete env.APP_SECRETS;
  return entries.map(([name]) => name);
}

applySecretBundle(process.env);
