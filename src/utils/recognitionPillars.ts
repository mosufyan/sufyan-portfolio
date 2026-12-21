import type { Award, Recommendation } from '../data/portfolioData';

export type RecognitionPillarId =
  | 'platform-security'
  | 'architecture-ai'
  | 'knowledge-mentorship'
  | 'execution-impact'
  | 'tenure-consistency';

export type OrgFilterId = 'all' | 'Cisco' | 'HCL' | 'TCS';

export const RECOGNITION_PILLAR_IDS: RecognitionPillarId[] = [
  'platform-security',
  'architecture-ai',
  'knowledge-mentorship',
  'execution-impact',
  'tenure-consistency',
];

/** Hand-picked placement for the original awards; anything else is placed by its wording. */
const SEED_AWARD_PILLAR: Record<string, RecognitionPillarId> = {
  'award-cisco-ptw-sep2026': 'platform-security',
  'award-hcl-star-mar2025': 'platform-security',
  'award-hcl-star-dec2024': 'platform-security',
  'award-hcl-achieve-o4': 'platform-security',
  'award-hcl-achieve-o3': 'platform-security',
  'award-hcl-deliv-sep2021': 'platform-security',
  'award-hcl-tech-mar2022': 'architecture-ai',
  'award-hcl-achieve-o2': 'architecture-ai',
  'award-hcl-shining-mar2023': 'architecture-ai',
  'award-hcl-shining-dec2022': 'architecture-ai',
  'award-hcl-kc-mar2026': 'knowledge-mentorship',
  'award-hcl-kc-dec2025': 'knowledge-mentorship',
  'award-hcl-kc-aug2022': 'knowledge-mentorship',
  'award-hcl-kc-sep2020': 'knowledge-mentorship',
  'award-cisco-ptw-aug2026': 'execution-impact',
  'award-hcl-champ-feb2025': 'execution-impact',
  'award-hcl-champ-jan2025': 'execution-impact',
  'award-hcl-spark-apr2021': 'execution-impact',
  'award-tcs-service-2019': 'tenure-consistency',
  'award-tcs-spot-2017': 'tenure-consistency',
};

const SEED_REC_PILLAR: Record<string, RecognitionPillarId> = {
  'rec-justin-tang': 'platform-security',
  'rec-abhishek-ghimire': 'platform-security',
  'rec-omar-khalid': 'platform-security',
  'rec-shijia-hu': 'platform-security',
  'rec-rakesh-chandrappa': 'platform-security',
  'rec-shanjeev-rajendran': 'architecture-ai',
  'rec-ganesh-chandan': 'architecture-ai',
  'rec-rakshith-kumar': 'architecture-ai',
  'rec-laxmi-prasad-sahu': 'architecture-ai',
  'rec-saifullah-kazi': 'architecture-ai',
  'rec-manje-gowda': 'knowledge-mentorship',
  'rec-neha-gupta': 'knowledge-mentorship',
  'rec-gowtham-r': 'knowledge-mentorship',
  'rec-arpitha-patil': 'knowledge-mentorship',
  'rec-pradnya-patil': 'knowledge-mentorship',
  'rec-alex-medovar': 'execution-impact',
  'rec-sharukh-ainan': 'execution-impact',
  'rec-lathish-naidu': 'execution-impact',
  'rec-ravikiran-shetty': 'execution-impact',
  'rec-shashikiran-shetty': 'tenure-consistency',
  'rec-asthik-hebbar': 'tenure-consistency',
  'rec-sudarshana-ms': 'tenure-consistency',
  'rec-sahil-ahmed': 'tenure-consistency',
};

/** Checked in order: "Knowledge Champion" is mentorship, not execution. */
const AWARD_RULES: Array<[RegExp, RecognitionPillarId]> = [
  [/knowledge|mentor|coach|training|teach/, 'knowledge-mentorship'],
  [/long service|service commitment|tenure|years of service|on[- ]the[- ]spot|loyalty/, 'tenure-consistency'],
  [/technical excellence|innovation|innovator|architect|shining star|achievers? league|patent/, 'architecture-ai'],
  [/champion|spark|together|collaborat|teamwork|team award|rapid/, 'execution-impact'],
];

export function pillarForAward(award: Award): RecognitionPillarId {
  const seeded = SEED_AWARD_PILLAR[award.id];
  if (seeded) return seeded;
  const text = `${award.title} ${award.category} ${award.description}`.toLowerCase();
  return AWARD_RULES.find(([pattern]) => pattern.test(text))?.[1] ?? 'platform-security';
}

export function pillarForRecommendation(rec: Recommendation): RecognitionPillarId {
  const seeded = SEED_REC_PILLAR[rec.id];
  if (seeded) return seeded;
  if (rec.relationshipType === 'direct_report') return 'knowledge-mentorship';
  if (rec.relationshipType === 'peer') return 'architecture-ai';
  return 'platform-security';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "SEP 2026" / "October 2026" / "2019" → sortable number (0 when unknown). */
export function recognitionDateValue(date: string): number {
  const year = Number(date.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);
  const month = MONTHS.findIndex((m) => date.toLowerCase().includes(m));
  return year * 12 + Math.max(month, 0);
}

const newestFirst = <T extends { date: string }>(items: T[]) =>
  items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => recognitionDateValue(b.item.date) - recognitionDateValue(a.item.date) || a.index - b.index)
    .map(({ item }) => item);

export function groupRecognitionByPillar(
  awards: Award[],
  recommendations: Recommendation[]
): Record<RecognitionPillarId, { awards: Award[]; recommendations: Recommendation[] }> {
  const groups = Object.fromEntries(
    RECOGNITION_PILLAR_IDS.map((id) => [id, { awards: [] as Award[], recommendations: [] as Recommendation[] }])
  ) as Record<RecognitionPillarId, { awards: Award[]; recommendations: Recommendation[] }>;
  for (const award of awards) groups[pillarForAward(award)].awards.push(award);
  for (const rec of recommendations) groups[pillarForRecommendation(rec)].recommendations.push(rec);
  for (const id of RECOGNITION_PILLAR_IDS) groups[id].awards = newestFirst(groups[id].awards);
  return groups;
}

/** Short label + Honors filter for an organization name; unknown employers filter to "all". */
export function organizationShortName(organization: string): { name: string; filter: OrgFilterId } {
  if (/cisco/i.test(organization)) return { name: 'Cisco', filter: 'Cisco' };
  if (/\bhcl/i.test(organization)) return { name: 'HCL', filter: 'HCL' };
  if (/\btcs\b|tata consultancy/i.test(organization)) return { name: 'TCS', filter: 'TCS' };
  return { name: organization.split(/\s+/)[0] || organization, filter: 'all' };
}
