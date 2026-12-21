import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_BOOT_SCRIPT_HASH } from './security';

/** Executable inline <script> blocks (no src, not JSON-LD) in the SPA shell. */
function inlineScripts(html: string): string[] {
  const out: string[] = [];
  const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
  for (const match of html.matchAll(re)) {
    if (/type\s*=\s*["']application\/ld\+json["']/i.test(match[1])) continue;
    out.push(match[2]);
  }
  return out;
}

describe('CSP theme boot script hash', () => {
  it('matches the only executable inline script in index.html', () => {
    const html = readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
    const scripts = inlineScripts(html);
    expect(scripts).toHaveLength(1);
    const digest = createHash('sha256').update(scripts[0], 'utf8').digest('base64');
    // If this fails, the theme boot script changed: production CSP would block it.
    expect(THEME_BOOT_SCRIPT_HASH).toBe(`'sha256-${digest}'`);
  });
});
