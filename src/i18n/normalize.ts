/**
 * Shared by the catalog extractor (scripts/i18n-extract.mjs), the translation script and the
 * runtime DOM translator, so source strings match exactly in all three.
 */

/** Collapse whitespace like JSX/HTML rendering does and trim. */
export function normalizeSource(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

const NUMBER = /\d+(?:[.,:]\d+)*/g;

/** "Showing 3 of 20 roles" → { template: "Showing {0} of {1} roles", values: ["3", "20"] }. */
export function toNumberTemplate(text: string): { template: string; values: string[] } {
  const values: string[] = [];
  const template = text.replace(NUMBER, (m) => `{${values.push(m) - 1}}`);
  return { template, values };
}

/** Put the numbers back into a translated template. Unknown slots are left as-is. */
export function fillNumberTemplate(template: string, values: readonly string[]): string {
  return template.replace(/\{(\d+)\}/g, (m, i: string) => values[Number(i)] ?? m);
}
