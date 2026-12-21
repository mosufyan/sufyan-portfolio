/**
 * Shareable skill-filter links, e.g. https://www.mohammedsufyan.com/?skill=Kubernetes&skill=Zero%20Trust
 *
 * Used by the "Share Filter" buttons (client) and by link-preview meta tags (server), so a
 * recruiter can send "his Kubernetes + security experience" as one URL with a matching preview.
 */

import { normalizeSelectedSkills } from './skillMatcher';

export const SKILL_SHARE_MAX_SKILLS = 6;
export const SKILL_SHARE_SKILL_MAX_LENGTH = 80;
export const SKILL_SHARE_LABEL_MAX_LENGTH = 60;

/** Parse `skill` query values (string, repeated params, or comma lists) into clean skill names. */
export function parseSharedSkills(raw: unknown): string[] {
  const values = Array.isArray(raw) ? raw : [raw];
  const skills = values
    .filter((value): value is string => typeof value === 'string')
    .flatMap((value) => value.split(','))
    .map((skill) => skill.trim().slice(0, SKILL_SHARE_SKILL_MAX_LENGTH))
    .filter((skill) => skill.length > 0);
  return normalizeSelectedSkills(skills).slice(0, SKILL_SHARE_MAX_SKILLS);
}

/**
 * Canonical share URL for a skill filter: same origin and path, only `skill` params, and no
 * hash (the app scrolls skill deep links to Experience on load). Other query params such as
 * CV presets or owner-console hashes are dropped so they are never leaked into a shared link.
 */
export function buildSkillShareUrl(currentHref: string, skills: string[]): string {
  const url = new URL(currentHref);
  url.search = '';
  url.hash = '';
  for (const skill of parseSharedSkills(skills)) {
    url.searchParams.append('skill', skill);
  }
  return url.toString();
}

/**
 * Short human label for previews: "Kubernetes + Zero Trust" (at most 3 names, then "+N more"),
 * clamped to SKILL_SHARE_LABEL_MAX_LENGTH characters. '' when there are no skills.
 */
export function formatSkillShareLabel(raw: unknown): string {
  const skills = parseSharedSkills(raw);
  if (skills.length === 0) return '';
  const shown = skills.slice(0, 3);
  const rest = skills.length - shown.length;
  const label = `${shown.join(' + ')}${rest > 0 ? ` +${rest} more` : ''}`;
  if (label.length <= SKILL_SHARE_LABEL_MAX_LENGTH) return label;
  return `${label.slice(0, SKILL_SHARE_LABEL_MAX_LENGTH - 1).trimEnd()}…`;
}
