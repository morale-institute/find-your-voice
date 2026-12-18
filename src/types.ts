/** Schema version of a campaign file. Bump when a change would break old files. */
export const CAMPAIGN_SCHEMA = 1 as const;

/**
 * How far a talking point has been checked.
 * - `checked`: an organizer checked it against the listed sources.
 * - `organizer`: the organization's own statement (for example what it has done).
 * - `unverified`: not checked yet. Never shown to the public or put in a letter;
 *   visible only in review mode, so organizers can see what still needs a source.
 */
export type PointStatus = 'checked' | 'organizer' | 'unverified';

export interface Source {
  id: string;
  title: string;
  url?: string;
  /** ISO date the source was last checked, e.g. "2026-01-31". */
  checkedAt?: string;
}

export interface Point {
  id: string;
  /** One or two plain sentences, written to be read in a letter. */
  text: string;
  status: PointStatus;
  /** Ids from `Campaign.sources`. */
  sources?: string[];
  /** Ticked when someone first opens the form. */
  selected?: boolean;
}

export interface Ask {
  id: string;
  /** What the person picks, e.g. "Extend weekday hours". */
  label: string;
  /** The sentence that goes in the letter. */
  text: string;
  default?: boolean;
}

export interface Role {
  id: string;
  /** Shown on the button, e.g. "A parent or guardian". */
  label: string;
  /** Used in a sentence, e.g. "a parent". */
  phrase: string;
}

export type FormatKind = 'letter' | 'email' | 'call' | 'speech' | 'op-ed' | 'postcard';
export const FORMAT_KINDS: readonly FormatKind[] = ['letter', 'email', 'call', 'speech', 'op-ed', 'postcard'];

export interface Format {
  id: string;
  kind: FormatKind;
  label: string;
  hint?: string;
  /** e.g. "About 5 minutes". */
  time?: string;
  /** Email subject; tokens allowed. */
  subject?: string;
  /**
   * The template. Tokens: {{name}} {{recipient}} {{role}} {{contact}} {{date}}
   * {{story}} {{ask}} {{title}} {{points}} {{points:list}} {{points:first}}
   * {{points:rest}}. Sections: {{#contact}}…{{/contact}} keeps its text only when
   * the value is filled in; {{^contact}}…{{/contact}} only when it is empty.
   */
  body: string;
  /** Use at most this many of the chosen points, in campaign order. */
  maxPoints?: number;
  /** Shown as a guide next to the word count. */
  wordLimit?: number;
  /**
   * Shown as a guide next to a character count, in place of words. The preview
   * warns past it. Postcards fit about 300.
   */
  charLimit?: number;
  /** Add a numbered list of the chosen points' sources at the end. */
  includeSources?: boolean;
}

export interface RecipientOption {
  id: string;
  /** Shown in the list. */
  label: string;
  /** Used in the letter, e.g. "Exampleville City Council". */
  name: string;
  email?: string;
  phone?: string;
  /** Postal address, one line per line, for the address side of a postcard. */
  address?: string[];
  note?: string;
}

export interface RecipientSpec {
  /** Field label, e.g. "Your city council". */
  label: string;
  hint?: string;
  placeholder?: string;
  /** A fixed list. Without it the person types the name. */
  options?: RecipientOption[];
}

export interface StorySpec {
  prompt: string;
  guidance?: string;
  placeholder?: string;
  maxWords?: number;
  required?: boolean;
}

export interface Campaign {
  schema: typeof CAMPAIGN_SCHEMA;
  /** Stable id; drafts are saved under it. */
  id: string;
  title: string;
  /** Short line above the title. */
  eyebrow?: string;
  summary?: string;
  recipient: RecipientSpec;
  roles?: Role[];
  /**
   * Add a "Something else" choice after the roles, with a box where people
   * describe themselves. What they type stands in for {{role}}, so ask for a
   * phrase that finishes "I'm…". Needs `roles`; its choice uses the id "other".
   */
  roleOther?: { label?: string; prompt?: string; placeholder?: string };
  points: Point[];
  asks: Ask[];
  story?: StorySpec;
  formats: Format[];
  sources?: Source[];
}

/** One entry in a campaign list: enough to show it in the chooser. */
export interface CampaignChoice {
  /** The campaign's own id; also what `?campaign=` matches. */
  id: string;
  title: string;
  eyebrow?: string;
  summary?: string;
  /** Same-origin URL of the campaign file. */
  src: string;
}

/** Several campaigns on one page. People pick one, then fill in its form. */
export interface CampaignList {
  schema: typeof CAMPAIGN_SCHEMA;
  campaigns: CampaignChoice[];
}

/** What one person has filled in. Kept only in their browser. */
export interface Answers {
  format: string;
  recipient: string;
  recipientId?: string;
  name: string;
  contact: string;
  role?: string;
  /** What they typed for "Something else", when `role` is "other". */
  roleOther?: string;
  points: string[];
  story: string;
  ask?: string;
}

export interface Theme {
  /** Selected states and the preview's shadow. */
  brand?: string;
  /** The main button. */
  action?: string;
  /** Text and borders. */
  ink?: string;
  /** Text on dark grounds, if any. */
  inkInverse?: string;
  /** Cards and the letter preview. */
  surface?: string;
  /** Behind the form. */
  background?: string;
  /** Secondary text. */
  muted?: string;
  fontHeading?: string;
  fontBody?: string;
  /** Corner radius in px. */
  radius?: number;
}

export interface Brand {
  /** The organization's name, used in the print footer. */
  name?: string;
  /** Show "Made with Find Your Voice". Default true. */
  poweredBy?: boolean;
  /** A line at the foot of printed letters. */
  printFooter?: string;
}

export type ExportKind = 'print' | 'copy' | 'email' | 'download';
export type StorageMode = 'local' | 'session' | 'none';
