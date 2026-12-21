/**
 * Plain-language view of a change the Owner Assistant proposes: what changes, how risky it is,
 * and what to say once it is confirmed or cancelled. Shared by the server and the Confirm card.
 */
import { portfolioSettingLabel } from './ownerGovernance.ts';

export type OwnerActionRisk = 'low' | 'medium' | 'high';

export type OwnerActionRow = {
  label: string;
  /** Null when there is nothing on that side (something new, or something deleted). */
  before: string | null;
  after: string | null;
  /** For on/off values, so the card can colour them. */
  state?: 'on' | 'off';
};

export type OwnerActionView = {
  title: string;
  impact: string;
  rows: OwnerActionRow[];
  done: string;
  cancelled: string;
};

type Fields = Record<string, unknown>;

const isOtpGate = (key: string) => key.startsWith('requireOtp') || key === 'strictOtpForAll';

/** Turning these off removes something visitors use. */
const VISITOR_FEATURES = new Set([
  'enableBooking',
  'enableContactForm',
  'enableCvDownloads',
  'enablePortfolioChat',
  'enableLiveChat',
  'enableAnnouncements',
  'enableDigitalCard',
  'enableResumeStudio',
  'enableArcade',
  'showArcadeRecords',
  'enableCaseStudies',
  'enableRoleFit',
  'notifyOnNewInquiry',
]);
/** Turning these on can add AI or voice cost. */
const PAID_FEATURES = new Set(['enableChatLlm', 'enableVoiceAgent', 'enableVoiceRealtime']);

function settingRisk(key: string, value: unknown): OwnerActionRisk {
  if (isOtpGate(key)) return value === false ? 'high' : 'low';
  if (key === 'incidentMode' || key === 'maintenanceMode') return value ? 'high' : 'medium';
  if (key === 'enableOwnerAssistant') return value ? 'low' : 'high';
  if (key === 'enableOwnerAssistantForDelegates') return value ? 'high' : 'low';
  if (VISITOR_FEATURES.has(key)) return value ? 'low' : 'medium';
  if (PAID_FEATURES.has(key)) return value ? 'medium' : 'low';
  if (key === 'bookingUrl' || key.startsWith('chatMax') || key === 'chatRateWindowHours') return 'medium';
  if (key === 'siteLocalesEnabled' || key === 'chatVoiceLocalesEnabled') return 'medium';
  return 'low';
}

/** The riskiest single change decides the colour of the whole card. */
export function settingsPatchRisk(patch: Fields): OwnerActionRisk {
  const risks = Object.entries(patch).map(([key, value]) => settingRisk(key, value));
  return risks.includes('high') ? 'high' : risks.includes('medium') ? 'medium' : 'low';
}

function settingImpact(key: string, value: unknown): string {
  if (isOtpGate(key)) {
    return value === false
      ? 'Visitors will no longer have to prove their email address here.'
      : 'Visitors will have to enter an emailed code first.';
  }
  switch (key) {
    case 'incidentMode':
      return value
        ? 'Pauses contact, CV downloads, chat and booking, and shows your incident message.'
        : 'Everything that was paused goes back to your saved settings.';
    case 'maintenanceMode':
      return value ? 'Visitors will see your maintenance message.' : 'The maintenance message goes away.';
    case 'enableOwnerAssistant':
      return value ? '' : 'This assistant stops working until you turn it back on in Site Controls.';
    case 'enableOwnerAssistantForDelegates':
      return value ? 'Delegates can use this assistant within the permissions you gave them.' : '';
    case 'enableBooking':
      return value ? 'Visitors will see the Book a call button.' : 'Visitors will no longer see the Book a call button.';
  }
  if (PAID_FEATURES.has(key) && value) return 'This can add AI usage costs.';
  if (VISITOR_FEATURES.has(key) && value === false) return 'Visitors will no longer have this on your site.';
  return '';
}

const FIELD_LABELS: Record<string, string> = {
  ruleType: 'Rule',
  matchType: 'Applies to',
  value: 'Value',
  note: 'Note',
  senderName: 'Name',
  senderEmail: 'Email',
  visitorName: 'Name',
  visitorEmail: 'Email',
  triageStatus: 'Status',
  ownerNote: 'Your note',
  to: 'To',
  body: 'Message',
  text: 'Message',
};

/** Internal identifiers, timestamps and technical details the owner does not need to read. */
const HIDDEN_FIELD =
  /^(id|uid|.*Ids?|.*Uid|.*At|.*AtMs|.*AtIso|.*Ms|updatedBy|userAgent|hostname|timezone|messages|theme|accent|sortOrder|order)$/;

function humanize(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase().trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

function formatValue(value: unknown, isSetting: boolean): string {
  if (typeof value === 'boolean') return isSetting ? (value ? 'On' : 'Off') : value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return 'Empty';
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => formatValue(item, isSetting)).join(', ') : 'None';
  }
  if (typeof value === 'object') {
    const fields = value as Fields;
    if ('read' in fields || 'write' in fields) {
      return fields.write ? 'Read and change' : fields.read ? 'Read only' : 'No access';
    }
    return Object.entries(fields)
      .map(([key, item]) => `${humanize(key)}: ${formatValue(item, isSetting)}`)
      .join(', ');
  }
  const text = String(value);
  return /^[a-z]{2}-[A-Z]{2}$/.test(text) ? languageName(text) : text;
}

const asFields = (value: unknown): Fields | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null;

function buildRows(before: Fields | null, after: Fields | null, isSetting: boolean): OwnerActionRow[] {
  const label = (key: string) => (isSetting ? portfolioSettingLabel(key) : humanize(key));
  const filled = (value: unknown) =>
    value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && !value.length);
  const rows: OwnerActionRow[] = [];
  for (const key of Object.keys(after ?? before ?? {})) {
    if (!isSetting && HIDDEN_FIELD.test(key)) continue;
    const was = before?.[key];
    const next = after?.[key];
    if (after && before) {
      if (JSON.stringify(was) === JSON.stringify(next) || (!filled(was) && !filled(next))) continue;
    } else if (!filled(after ? next : was)) {
      continue;
    }
    rows.push({
      label: label(key),
      before: before && key in before ? formatValue(was, isSetting) : null,
      after: after ? formatValue(next, isSetting) : null,
      ...(typeof next === 'boolean' && isSetting ? { state: next ? ('on' as const) : ('off' as const) } : {}),
    });
  }
  // A deleted record can have dozens of fields; the first few identify it.
  return after ? rows : rows.slice(0, 5);
}

const DELETE_IMPACT = 'This is permanent and cannot be undone.';

export function describeOwnerAction(action: {
  op: string;
  summary: string;
  before: unknown;
  after: unknown;
}): OwnerActionView {
  const before = asFields(action.before);
  const after = asFields(action.after);
  const isSetting = action.op === 'settings.patch' || action.op === 'alerts.patchConfig' || action.op === 'festive.patch';
  const rows = buildRows(before, after, isSetting);
  const view = (title: string, done: string, impact = ''): OwnerActionView => ({
    title,
    impact,
    rows,
    done,
    cancelled: `Cancelled. Nothing was changed.`,
  });
  const pick = (source: Fields | null, ...keys: string[]) =>
    keys.map((key) => source?.[key]).find((item): item is string => typeof item === 'string' && item !== '') || '';

  if (isSetting) {
    const done = rows
      .map((row) => (row.state ? `${row.label} is now ${row.state}.` : `${row.label} is now ${row.after}.`))
      .join(' ');
    const impact = [...new Set(Object.entries(after ?? {}).map(([key, value]) => settingImpact(key, value)))]
      .filter(Boolean)
      .join(' ');
    const [first] = rows;
    const title =
      rows.length === 1
        ? first.state
          ? `Turn ${first.state} ${first.label}`
          : `Change ${first.label}`
        : `Change ${rows.length} settings`;
    return view(title, done || 'Your settings were saved.', impact);
  }

  const person = pick(before, 'senderName', 'visitorName', 'senderEmail', 'visitorEmail', 'email') || 'this person';
  const item = pick(after, 'title', 'name', 'role', 'company') || pick(before, 'title', 'name', 'role', 'company') || 'this item';
  switch (action.op) {
    case 'rules.add':
    case 'downloads.quickRule': {
      const blocked = after?.ruleType === 'block';
      const target = pick(after, 'value');
      return {
        ...view(
          `${blocked ? 'Block' : 'Allow'} ${target}`,
          `${target} is now ${blocked ? 'blocked' : 'allowed'}.`,
          blocked ? 'They will not be able to contact you or download your CV.' : 'They get past your block rules.'
        ),
        rows: buildRows(null, after, false),
      };
    }
    case 'rules.remove': {
      const target = pick(before, 'value');
      return view(`Remove the rule for ${target}`, `The rule for ${target} was removed.`, 'It stops applying straight away.');
    }
    case 'messages.updateTriage':
      return view(`Update the inquiry from ${person}`, `The inquiry from ${person} was updated.`);
    case 'messages.updateCrm':
      return view(`Update lead details for ${person}`, `Lead details for ${person} were updated.`);
    case 'messages.sendOwnerReply': {
      const to = pick(after, 'to');
      return {
        ...view(`Send an email to ${to}`, `Your reply was sent to ${to}.`, 'It is sent straight away and cannot be taken back.'),
        rows: buildRows(null, after, false).filter((row) => row.label !== 'Status'),
      };
    }
    case 'messages.delete':
      return view(`Delete the inquiry from ${person}`, `The inquiry from ${person} was deleted.`, DELETE_IMPACT);
    case 'downloads.delete':
      return view('Delete this CV download record', 'The CV download record was deleted.', DELETE_IMPACT);
    case 'chat.closeSession':
      return view(`Close the chat with ${person}`, `The chat with ${person} was closed.`, 'They can no longer send messages in it.');
    case 'chat.deleteSession':
      return view(`Delete the chat with ${person}`, `The chat with ${person} was deleted.`, DELETE_IMPACT);
    case 'chat.ownerReply':
      return {
        ...view(
          `Send a chat message to ${pick(after, 'to') || 'the visitor'}`,
          `Your message was sent to ${pick(after, 'to') || 'the visitor'}.`,
          'The visitor sees it straight away.'
        ),
        rows: buildRows(null, after, false),
      };
    case 'chat.handoff':
      return view(`Take over the chat with ${person}`, `You have taken over the chat with ${person}.`);
    case 'delegates.add':
      return view(
        `Add ${pick(after, 'email')} as a delegate`,
        `${pick(after, 'email')} is now a delegate.`,
        'They will be able to open your Owner Console.'
      );
    case 'delegates.remove':
      return view(
        `Remove delegate ${pick(before, 'email')}`,
        `${pick(before, 'email')} is no longer a delegate.`,
        'They lose access to your Owner Console.'
      );
    case 'delegates.setAssistantPermissions':
      return view(action.summary, 'The delegate’s assistant permissions were updated.');
    case 'cms.upsert':
      return view(
        before ? `Update ${item}` : `Add ${item}`,
        before ? `${item} was updated.` : `${item} was added.`,
        'Visitors will see this on your site.'
      );
    case 'cms.softDelete':
      return view(`Remove ${item} from your site`, `${item} was removed from your site.`, 'Visitors will no longer see it.');
    case 'cms.restoreSeed':
      return view('Show this item again', 'The item is back on your site.');
    default:
      return view(action.summary, 'Done. The change was applied.');
  }
}
