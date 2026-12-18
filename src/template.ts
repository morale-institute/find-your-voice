import { FORMAT_KINDS, type Answers, type Campaign, type CampaignList, type Format, type Point, type Source } from './types';
import { defaultStrings, type Strings } from './strings';

export interface Composed {
  format: Format;
  subject: string;
  /** The letter or script itself. */
  body: string;
  /** Sources of the points used, numbered in order, when the format includes them. */
  sources: Source[];
  /** `body` plus a plain-text sources list: what is copied, emailed or downloaded. */
  text: string;
  words: number;
  /** Characters in `body`. */
  chars: number;
  /** Keys of things still to fill in: name, recipient, story, points. */
  missing: Array<'name' | 'recipient' | 'story' | 'points'>;
}

export interface ComposeOptions {
  strings?: Partial<Strings>;
  date?: Date;
  locale?: string;
}

const TOKEN = /\{\{\s*([a-z]+)(?::([a-z]+))?\s*\}\}/g;
const SECTION = /\{\{([#^])\s*([a-z]+)\s*\}\}([\s\S]*?)\{\{\/\s*\2\s*\}\}/g;
export const KNOWN_TOKENS = [
  'name',
  'recipient',
  'role',
  'contact',
  'date',
  'story',
  'ask',
  'title',
  'points',
] as const;
const POINT_MODIFIERS = ['list', 'first', 'rest'];
/** The id of the "Something else" role choice. */
export const OTHER_ROLE = 'other';

/** The points a person picked that can be used: never unverified ones. */
export function usablePoints(campaign: Campaign, answers: Answers, format?: Format): Point[] {
  const picked = campaign.points.filter(
    (p) => p.status !== 'unverified' && answers.points.includes(p.id),
  );
  return format?.maxPoints ? picked.slice(0, format.maxPoints) : picked;
}

export function findFormat(campaign: Campaign, id: string): Format {
  const first = campaign.formats[0];
  if (!first) throw new Error('find-your-voice: a campaign needs at least one format');
  return campaign.formats.find((f) => f.id === id) ?? first;
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Turn a campaign and someone's answers into the finished text. Pure. */
export function compose(campaign: Campaign, answers: Answers, options: ComposeOptions = {}): Composed {
  const s = { ...defaultStrings, ...options.strings };
  const format = findFormat(campaign, answers.format);
  const points = usablePoints(campaign, answers, format);
  const role =
    answers.role === OTHER_ROLE && campaign.roleOther
      ? answers.roleOther?.trim() || s.placeholderRole
      : (campaign.roles?.find((r) => r.id === answers.role)?.phrase ?? s.placeholderRole);
  const ask = (campaign.asks.find((a) => a.id === answers.ask) ?? campaign.asks[0])?.text ?? '';
  const date = new Intl.DateTimeFormat(options.locale, { dateStyle: 'long' }).format(
    options.date ?? new Date(),
  );

  const raw: Record<string, string> = {
    name: answers.name.trim(),
    recipient: answers.recipient.trim(),
    role,
    contact: answers.contact.trim(),
    date,
    story: answers.story.trim(),
    ask,
    title: campaign.title,
    points: points.map((p) => p.text).join(' '),
  };
  const shown: Record<string, string> = {
    ...raw,
    name: raw.name || s.placeholderName,
    recipient: raw.recipient || s.placeholderRecipient,
    story: raw.story || s.placeholderStory,
  };

  const fill = (template: string): string =>
    template
      .replace(SECTION, (_w, kind: string, key: string, inner: string) => {
        const has = Boolean(raw[key]);
        return (kind === '#') === has ? inner : '';
      })
      .replace(TOKEN, (whole, key: string, mod?: string) => {
        if (key === 'points') {
          if (mod === 'list') return points.map((p) => `• ${p.text}`).join('\n');
          if (mod === 'first') return points[0]?.text ?? '';
          if (mod === 'rest') return points.slice(1).map((p) => p.text).join(' ');
          return shown.points ?? '';
        }
        return key in shown ? (shown[key] ?? '') : whole;
      });

  const body = tidy(fill(format.body));
  const subject = tidy(fill(format.subject ?? '')).replace(/\n+/g, ' ');

  let sources: Source[] = [];
  if (format.includeSources) {
    const ids = [...new Set(points.flatMap((p) => p.sources ?? []))];
    sources = ids
      .map((id) => campaign.sources?.find((src) => src.id === id))
      .filter((src): src is Source => Boolean(src));
  }
  const text = sources.length
    ? `${body}\n\n${s.sourcesTextHeading}\n${sources
        .map((src, i) => `${i + 1}. ${src.title}${src.url ? ` (${src.url})` : ''}`)
        .join('\n')}`
    : body;

  const usesPoints = /\{\{\s*points/.test(format.body);
  const missing: Composed['missing'] = [];
  if (!raw.name) missing.push('name');
  if (!raw.recipient) missing.push('recipient');
  if (campaign.story?.required !== false && campaign.story && !raw.story) missing.push('story');
  if (usesPoints && points.length === 0) missing.push('points');

  return { format, subject, body, sources, text, words: countWords(body), chars: body.length, missing };
}

/** Trim each line, drop empty bullet lines and collapse runs of blank lines. */
function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Starting answers for a campaign. */
export function initialAnswers(campaign: Campaign): Answers {
  const onlyRecipient = campaign.recipient.options?.length === 1 ? campaign.recipient.options[0] : undefined;
  return {
    format: campaign.formats[0]?.id ?? '',
    recipient: onlyRecipient?.name ?? '',
    recipientId: onlyRecipient?.id,
    name: '',
    contact: '',
    role: campaign.roles?.[0]?.id,
    points: campaign.points.filter((p) => p.selected && p.status !== 'unverified').map((p) => p.id),
    story: '',
    ask: (campaign.asks.find((a) => a.default) ?? campaign.asks[0])?.id,
  };
}

/** Check a campaign file before using it. Returns a list of problems; empty means fine. */
/** Problems in a campaign list file, as plain sentences. Empty means it's fine. */
export function validateCampaignList(input: unknown): string[] {
  const l = input as Partial<CampaignList> | null;
  if (!l || typeof l !== 'object') return ['campaign list must be an object'];
  const errors: string[] = [];
  if (l.schema !== 1) errors.push('schema must be 1');
  if (!Array.isArray(l.campaigns) || l.campaigns.length === 0) {
    errors.push('campaigns needs at least one entry');
    return errors;
  }
  const seen = new Set<string>();
  l.campaigns.forEach((c, i) => {
    for (const key of ['id', 'title', 'src'] as const) {
      if (typeof c?.[key] !== 'string' || !c[key]) errors.push(`campaigns[${i}].${key} is required`);
    }
    if (c?.id && seen.has(c.id)) errors.push(`campaign id "${c.id}" is used twice`);
    if (c?.id) seen.add(c.id);
  });
  return errors;
}

export function validateCampaign(input: unknown): string[] {
  const errors: string[] = [];
  const c = input as Partial<Campaign> | null;
  if (!c || typeof c !== 'object') return ['campaign must be an object'];
  if (c.schema !== 1) errors.push('schema must be 1');
  for (const key of ['id', 'title'] as const) {
    if (typeof c[key] !== 'string' || !c[key]) errors.push(`${key} is required`);
  }
  if (!c.recipient || typeof c.recipient.label !== 'string') errors.push('recipient.label is required');
  if (!Array.isArray(c.formats) || c.formats.length === 0) errors.push('formats needs at least one entry');
  if (!Array.isArray(c.points)) errors.push('points must be a list');
  if (!Array.isArray(c.asks) || c.asks.length === 0) errors.push('asks needs at least one entry');
  if (errors.length) return errors;

  const campaign = c as Campaign;
  const sourceIds = new Set((campaign.sources ?? []).map((src) => src.id));
  const unique = (label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${label} id "${id}" is used twice`);
      seen.add(id);
    }
  };
  if (campaign.roleOther && !campaign.roles?.length) errors.push('roleOther needs roles');
  if (campaign.roleOther && campaign.roles?.some((r) => r.id === OTHER_ROLE)) {
    errors.push(`role id "${OTHER_ROLE}" is kept for roleOther; rename that role`);
  }
  unique('format', campaign.formats.map((f) => f.id));
  unique('point', campaign.points.map((p) => p.id));
  unique('ask', campaign.asks.map((a) => a.id));
  unique('source', (campaign.sources ?? []).map((src) => src.id));

  for (const p of campaign.points) {
    if (!['checked', 'organizer', 'unverified'].includes(p.status)) {
      errors.push(`point "${p.id}" has an unknown status "${p.status}"`);
    }
    if (p.status === 'checked' && !(p.sources ?? []).length) {
      errors.push(`point "${p.id}" is marked checked but lists no sources`);
    }
    for (const id of p.sources ?? []) {
      if (!sourceIds.has(id)) errors.push(`point "${p.id}" cites unknown source "${id}"`);
    }
  }
  for (const f of campaign.formats) {
    if (!FORMAT_KINDS.includes(f.kind)) errors.push(`format "${f.id}" has an unknown kind "${f.kind}"`);
    if (f.charLimit !== undefined && !(Number.isInteger(f.charLimit) && f.charLimit > 0)) {
      errors.push(`format "${f.id}" charLimit must be a whole number above 0`);
    }
    for (const template of [f.body, f.subject ?? '']) {
      for (const m of template.matchAll(TOKEN)) {
        const [, key = '', mod] = m;
        if (!(KNOWN_TOKENS as readonly string[]).includes(key)) {
          errors.push(`format "${f.id}" uses unknown token {{${key}}}`);
        } else if (mod && (key !== 'points' || !POINT_MODIFIERS.includes(mod))) {
          errors.push(`format "${f.id}" uses unknown token {{${key}:${mod}}}`);
        }
      }
    }
  }
  return errors;
}
