import { append, clear, h, uid } from './dom';
import { copyText, downloadText, fileName, mailtoHref, printLetter } from './exporters';
import { createStore, type Store } from './storage';
import { defaultStrings, fmt, type Strings } from './strings';
import { compose, countWords, findFormat, initialAnswers, OTHER_ROLE, validateCampaign, type Composed } from './template';
import { applyTheme, checkTheme } from './theme';
import type { Answers, Brand, Campaign, ExportKind, StorageMode, Theme } from './types';

export interface MountOptions {
  /** The campaign, or a same-origin URL to fetch it from. */
  campaign: Campaign | string;
  /** URL of find-your-voice.css. Loaded inside the form's shadow root. */
  stylesheet?: string;
  /** Where drafts are kept. Default 'local'. */
  storage?: StorageMode;
  theme?: Theme;
  brand?: Brand;
  strings?: Partial<Strings>;
  /** Which ways out to offer, in order. Default all four. */
  exports?: ExportKind[];
  /** Show unverified points (flagged, never usable) so organizers can review a campaign. */
  reviewMode?: boolean;
  /** Show the campaign's eyebrow, title and summary above the first step. Default true; turn off when the page has its own heading. */
  intro?: boolean;
  locale?: string;
  /** A button at the start of the top bar, e.g. back to a list of campaigns. */
  back?: { label: string; onClick: () => void };
  /** An element shown above the form, e.g. the campaign buttons. */
  lead?: HTMLElement;
  onChange?: (answers: Answers, composed: Composed) => void;
}

export interface Controller {
  readonly campaign: Campaign;
  readonly answers: Answers;
  /** Contrast problems found in the theme, if any. */
  readonly warnings: string[];
  compose(): Composed;
  /** Forget this person's answers here and in storage. */
  clear(): void;
  destroy(): void;
}

const STEPS = ['choose', 'who', 'write', 'send'] as const;
type Step = (typeof STEPS)[number];
const ALL_EXPORTS: ExportKind[] = ['print', 'copy', 'email', 'download'];

/** Mount the form into `target`'s shadow root. */
export async function mount(target: HTMLElement | string, options: MountOptions): Promise<Controller> {
  const host = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!host) throw new Error(`find-your-voice: no element matches ${String(target)}`);
  const s: Strings = { ...defaultStrings, ...options.strings };
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  clear(shadow);
  host.setAttribute('data-fyv-host', '');
  if (options.stylesheet) shadow.append(h('link', { attrs: { rel: 'stylesheet', href: options.stylesheet } }));

  let campaign: Campaign;
  try {
    campaign = typeof options.campaign === 'string' ? await fetchCampaign(options.campaign) : options.campaign;
    const errors = validateCampaign(campaign);
    if (errors.length) throw new Error(`find-your-voice: invalid campaign:\n- ${errors.join('\n- ')}`);
  } catch (err) {
    shadow.append(h('p', { class: 'fyv-error', attrs: { role: 'alert' } }, s.loadError));
    throw err;
  }

  applyTheme(host, options.theme);
  const warnings = checkTheme(options.theme);
  for (const w of warnings) console.warn(w);

  const ui = new Form(shadow, campaign, options, s);
  return {
    campaign,
    get answers() {
      return { ...ui.answers, points: [...ui.answers.points] };
    },
    warnings,
    compose: () => ui.composed(),
    clear: () => ui.reset(),
    destroy: () => {
      ui.destroy();
      clear(shadow);
    },
  };
}

async function fetchCampaign(url: string): Promise<Campaign> {
  const res = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`find-your-voice: ${url} returned ${res.status}`);
  return (await res.json()) as Campaign;
}

class Form {
  answers: Answers;
  private step: Step = 'choose';
  private store: Store;
  private savedAt: Date | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly exportsOffered: ExportKind[];

  private readonly root: HTMLDivElement;
  private readonly status: HTMLSpanElement;
  private readonly nav: HTMLElement;
  private readonly main: HTMLDivElement;
  private readonly previewTitle: HTMLHeadingElement;
  private readonly previewWords: HTMLSpanElement;
  private readonly previewBody: HTMLDivElement;
  private readonly live: HTMLParagraphElement;
  private readonly printView: HTMLDivElement;

  constructor(
    shadow: ShadowRoot,
    private readonly campaign: Campaign,
    private readonly options: MountOptions,
    private readonly s: Strings,
  ) {
    this.store = createStore(options.storage ?? 'local', campaign.id);
    const saved = this.store.load();
    this.answers = { ...initialAnswers(campaign), ...(saved?.answers ?? {}) };
    if (saved) this.savedAt = new Date(saved.savedAt);
    this.exportsOffered = (options.exports ?? ALL_EXPORTS).filter((e) => ALL_EXPORTS.includes(e));

    this.status = h('span', { class: 'fyv-saved' });
    this.nav = h('nav', { class: 'fyv-steps', attrs: { 'aria-label': s.stepsLabel } });
    this.main = h('div', { class: 'fyv-main' });
    const previewId = uid('preview');
    this.previewTitle = h('h2', { class: 'fyv-preview-title', attrs: { id: previewId } });
    this.previewWords = h('span', { class: 'fyv-muted' });
    this.previewBody = h('div', { class: 'fyv-letter' });
    this.live = h('p', { class: 'fyv-live', attrs: { role: 'status', 'aria-live': 'polite' } });
    this.printView = h('div', { class: 'fyv-print' });

    const brand: Brand = { poweredBy: true, ...options.brand };
    this.root = h(
      'div',
      { class: 'fyv' },
      options.lead ?? null,
      h(
        'div',
        { class: 'fyv-bar' },
        options.back
          ? h('button', { class: 'fyv-button fyv-quiet fyv-back', attrs: { type: 'button' }, on: { click: options.back.onClick } }, options.back.label)
          : null,
        this.status,
        h('button', { class: 'fyv-button fyv-quiet', attrs: { type: 'button' }, on: { click: () => this.reset() } }, s.clear),
      ),
      this.nav,
      h(
        'div',
        { class: 'fyv-layout' },
        this.main,
        h(
          'aside',
          { class: 'fyv-preview', attrs: { 'aria-labelledby': previewId } },
          h('div', { class: 'fyv-preview-head' }, this.previewTitle, this.previewWords),
          this.previewBody,
        ),
      ),
      this.live,
      brand.poweredBy ? h('p', { class: 'fyv-powered fyv-muted' }, s.poweredBy) : null,
    );
    shadow.append(this.root, this.printView);
    this.render(false);
  }

  composed(): Composed {
    return compose(this.campaign, this.answers, { strings: this.s, locale: this.options.locale });
  }

  reset(): void {
    this.store.clear();
    this.answers = initialAnswers(this.campaign);
    this.savedAt = null;
    this.step = 'choose';
    this.render(true);
    this.announce(this.s.cleared);
  }

  destroy(): void {
    clearTimeout(this.saveTimer);
  }

  /** Update answers from an input, save (debounced) and refresh the preview without a re-render. */
  private set(patch: Partial<Answers>, rerender = false): void {
    this.answers = { ...this.answers, ...patch };
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const saved = this.store.save(this.answers);
      if (saved) this.savedAt = new Date(saved.savedAt);
      this.renderStatus();
    }, 300);
    if (rerender) this.renderMain(false);
    this.renderPreview();
  }

  private announce(message: string): void {
    this.live.textContent = '';
    // A new text node after clearing makes screen readers read repeated messages.
    setTimeout(() => (this.live.textContent = message), 50);
  }

  private render(focus: boolean): void {
    this.renderStatus();
    this.renderNav();
    this.renderMain(focus);
    this.renderPreview();
  }

  private renderStatus(): void {
    const s = this.s;
    this.status.textContent =
      this.store.mode === 'none'
        ? s.storageOff
        : this.savedAt
          ? fmt(s.savedAt, { time: this.savedAt.toLocaleTimeString(this.options.locale, { hour: 'numeric', minute: '2-digit' }) })
          : s.notSaved;
  }

  private renderNav(): void {
    const labels: Record<Step, string> = { choose: this.s.stepChoose, who: this.s.stepWho, write: this.s.stepWrite, send: this.s.stepSend };
    clear(this.nav);
    const list = h('ol', { class: 'fyv-step-list' });
    STEPS.forEach((step, i) => {
      const current = step === this.step;
      list.append(
        h(
          'li',
          {},
          h(
            'button',
            {
              class: `fyv-step${current ? ' is-current' : ''}${STEPS.indexOf(this.step) > i ? ' is-done' : ''}`,
              attrs: { type: 'button', 'aria-current': current ? 'step' : undefined },
              on: { click: () => this.go(step) },
            },
            `${i + 1}. ${labels[step]}`,
          ),
        ),
      );
    });
    this.nav.append(list);
  }

  private go(step: Step): void {
    this.step = step;
    this.renderNav();
    this.renderMain(true);
    this.renderPreview();
  }

  private renderMain(focus: boolean): void {
    clear(this.main);
    const sections = {
      choose: () => this.chooseStep(),
      who: () => this.whoStep(),
      write: () => this.writeStep(),
      send: () => this.sendStep(),
    }[this.step]();
    append(this.main, sections);

    const i = STEPS.indexOf(this.step);
    const nextLabels = [this.s.nextWho, this.s.nextWrite, this.s.nextSend];
    const prev = STEPS[i - 1];
    const next = STEPS[i + 1];
    this.main.append(
      h(
        'div',
        { class: 'fyv-actions' },
        h('button', { class: 'fyv-button', attrs: { type: 'button', disabled: !prev }, on: { click: () => prev && this.go(prev) } }, this.s.back),
        next
          ? h('button', { class: 'fyv-button fyv-primary', attrs: { type: 'button' }, on: { click: () => this.go(next) } }, nextLabels[i] ?? '')
          : null,
      ),
    );
    if (focus) this.main.querySelector<HTMLElement>('h2')?.focus();
  }

  private heading(text: string): HTMLHeadingElement {
    return h('h2', { class: 'fyv-h2', attrs: { tabindex: '-1' } }, text);
  }

  private chooseStep(): Node[] {
    const c = this.campaign;
    const intro = this.options.intro === false ? null : h(
      'div',
      { class: 'fyv-intro' },
      c.eyebrow ? h('p', { class: 'fyv-eyebrow' }, c.eyebrow) : null,
      h('p', { class: 'fyv-title' }, c.title),
      c.summary ? h('p', { class: 'fyv-summary' }, c.summary) : null,
    );
    const grid = h('div', { class: 'fyv-formats' });
    for (const f of c.formats) {
      const on = f.id === this.answers.format;
      grid.append(
        h(
          'button',
          {
            class: `fyv-card fyv-format${on ? ' is-selected' : ''}`,
            attrs: { type: 'button', 'aria-pressed': on ? 'true' : 'false' },
            on: { click: () => this.set({ format: f.id }, true) },
          },
          h('span', { class: 'fyv-format-name' }, f.label),
          f.hint ? h('span', {}, f.hint) : null,
          f.time ? h('span', { class: 'fyv-muted' }, f.time) : null,
        ),
      );
    }
    const section = h('section', { class: 'fyv-section' }, this.heading(this.s.headingChoose), grid);
    return intro ? [intro, section] : [section];
  }

  private whoStep(): Node[] {
    const s = this.s;
    const c = this.campaign;
    const a = this.answers;
    const section = h('section', { class: 'fyv-section fyv-panel' }, this.heading(s.headingWho));

    const recipientId = uid('recipient');
    const hintId = uid('recipient-hint');
    let recipientField: HTMLElement;
    if (c.recipient.options?.length) {
      const select = h(
        'select',
        {
          class: 'fyv-input',
          attrs: { id: recipientId, 'aria-describedby': c.recipient.hint ? hintId : undefined },
          on: {
            change: (e) => {
              const opt = c.recipient.options?.find((o) => o.id === (e.target as HTMLSelectElement).value);
              this.set({ recipientId: opt?.id, recipient: opt?.name ?? '' });
            },
          },
        },
        h('option', { attrs: { value: '' } }, c.recipient.placeholder ?? ''),
        ...c.recipient.options.map((o) =>
          h('option', { attrs: { value: o.id }, props: { selected: o.id === a.recipientId } }, o.label),
        ),
      );
      recipientField = select;
    } else {
      recipientField = h('input', {
        class: 'fyv-input',
        attrs: {
          id: recipientId,
          type: 'text',
          autocomplete: 'off',
          placeholder: c.recipient.placeholder,
          'aria-describedby': c.recipient.hint ? hintId : undefined,
        },
        props: { value: a.recipient },
        on: { input: (e) => this.set({ recipient: (e.target as HTMLInputElement).value, recipientId: undefined }) },
      });
    }
    section.append(
      h(
        'div',
        { class: 'fyv-field' },
        h('label', { attrs: { for: recipientId } }, c.recipient.label),
        recipientField,
        c.recipient.hint ? h('p', { class: 'fyv-hint', attrs: { id: hintId } }, c.recipient.hint) : null,
      ),
    );

    const nameId = uid('name');
    section.append(
      h(
        'div',
        { class: 'fyv-field' },
        h('label', { attrs: { for: nameId } }, s.nameLabel),
        h('input', {
          class: 'fyv-input',
          attrs: { id: nameId, type: 'text', autocomplete: 'name', placeholder: s.namePlaceholder },
          props: { value: a.name },
          on: { input: (e) => this.set({ name: (e.target as HTMLInputElement).value }) },
        }),
      ),
    );

    if (c.roles?.length) {
      const group = uid('role');
      const choices = [...c.roles.map((r) => ({ id: r.id, label: r.label }))];
      if (c.roleOther) choices.push({ id: OTHER_ROLE, label: c.roleOther.label ?? s.roleOtherLabel });
      const other = c.roleOther ? this.roleOtherField(c.roleOther) : null;
      if (other) other.hidden = a.role !== OTHER_ROLE;
      section.append(
        h(
          'fieldset',
          { class: 'fyv-field fyv-fieldset' },
          h('legend', {}, s.roleLegend),
          h(
            'div',
            { class: 'fyv-chips' },
            ...choices.map((r) => {
              const id = uid('role-opt');
              return h(
                'span',
                { class: 'fyv-chip' },
                h('input', {
                  attrs: { type: 'radio', id, name: group, value: r.id },
                  props: { checked: r.id === a.role },
                  on: {
                    change: () => {
                      this.set({ role: r.id });
                      if (other) other.hidden = r.id !== OTHER_ROLE;
                    },
                  },
                }),
                h('label', { attrs: { for: id } }, r.label),
              );
            }),
          ),
          other,
        ),
      );
    }

    const contactId = uid('contact');
    const contactHint = uid('contact-hint');
    section.append(
      h(
        'div',
        { class: 'fyv-field' },
        h('label', { attrs: { for: contactId } }, s.contactLabel),
        h('input', {
          class: 'fyv-input',
          attrs: { id: contactId, type: 'text', autocomplete: 'email', placeholder: s.contactPlaceholder, 'aria-describedby': contactHint },
          props: { value: a.contact },
          on: { input: (e) => this.set({ contact: (e.target as HTMLInputElement).value }) },
        }),
        h('p', { class: 'fyv-hint', attrs: { id: contactHint } }, s.contactHint),
      ),
    );
    return [section];
  }

  private writeStep(): Node[] {
    const s = this.s;
    const c = this.campaign;
    const format = findFormat(c, this.answers.format);
    const out: Node[] = [];

    const visible = c.points.filter((p) => p.status !== 'unverified' || this.options.reviewMode);
    if (visible.length) {
      const list = h('ul', { class: 'fyv-points' });
      for (const p of visible) {
        const id = uid('point');
        const unverified = p.status === 'unverified';
        const on = this.answers.points.includes(p.id);
        const sources = (p.sources ?? [])
          .map((sid) => c.sources?.find((src) => src.id === sid))
          .filter((src) => src !== undefined);
        const badge = { checked: s.statusChecked, organizer: s.statusOrganizer, unverified: s.statusUnverified }[p.status];
        list.append(
          h(
            'li',
            { class: `fyv-point${on ? ' is-selected' : ''}${unverified ? ' is-unverified' : ''}` },
            h('input', {
              attrs: { type: 'checkbox', id, disabled: unverified },
              props: { checked: on && !unverified },
              on: {
                change: (e) => {
                  const checked = (e.target as HTMLInputElement).checked;
                  const points = checked ? [...this.answers.points, p.id] : this.answers.points.filter((x) => x !== p.id);
                  this.set({ points: c.points.map((x) => x.id).filter((x) => points.includes(x)) });
                  (e.target as HTMLInputElement).closest('li')?.classList.toggle('is-selected', checked);
                },
              },
            }),
            h(
              'div',
              { class: 'fyv-point-body' },
              h('label', { attrs: { for: id } }, p.text),
              h(
                'p',
                { class: 'fyv-source' },
                h('span', { class: `fyv-badge fyv-badge-${p.status}` }, badge),
                ...sources.flatMap((src) => [
                  ' ',
                  src.url
                    ? h('a', { attrs: { href: src.url, target: '_blank', rel: 'noopener noreferrer' } }, src.title)
                    : src.title,
                  src.checkedAt ? ` (${fmt(s.checkedOn, { date: src.checkedAt })})` : '',
                ]),
              ),
            ),
          ),
        );
      }
      out.push(
        h(
          'section',
          { class: 'fyv-section fyv-panel' },
          this.heading(s.headingPoints),
          h('p', { class: 'fyv-hint' }, s.pointsHint),
          format.maxPoints ? h('p', { class: 'fyv-hint' }, fmt(s.pointsLimit, { n: format.maxPoints })) : null,
          list,
        ),
      );
    }

    if (c.story) {
      const id = uid('story');
      const guideId = uid('story-guide');
      const count = h('span', { class: 'fyv-muted' });
      const updateCount = () => {
        const n = countWords(this.answers.story);
        count.textContent = c.story?.maxWords ? fmt(s.storyWordsOf, { n, max: c.story.maxWords }) : fmt(s.storyWords, { n });
      };
      updateCount();
      out.push(
        h(
          'section',
          { class: 'fyv-section fyv-panel' },
          h('h2', { class: 'fyv-h2', attrs: { tabindex: '-1' } }, s.headingStory),
          h('label', { attrs: { for: id } }, c.story.prompt),
          h('textarea', {
            class: 'fyv-input fyv-textarea',
            attrs: { id, rows: '6', placeholder: c.story.placeholder, 'aria-describedby': c.story.guidance ? guideId : undefined },
            props: { value: this.answers.story },
            on: {
              input: (e) => {
                this.set({ story: (e.target as HTMLTextAreaElement).value });
                updateCount();
              },
            },
          }),
          h('div', { class: 'fyv-row' }, c.story.guidance ? h('p', { class: 'fyv-hint', attrs: { id: guideId } }, c.story.guidance) : h('span'), count),
        ),
      );
    }

    if (c.asks.length > 1) {
      const group = uid('ask');
      out.push(
        h(
          'section',
          { class: 'fyv-section fyv-panel' },
          h(
            'fieldset',
            { class: 'fyv-fieldset' },
            h('legend', { class: 'fyv-h2' }, s.headingAsk),
            ...c.asks.map((ask) => {
              const id = uid('ask-opt');
              return h(
                'div',
                { class: 'fyv-radio' },
                h('input', {
                  attrs: { type: 'radio', id, name: group, value: ask.id },
                  props: { checked: ask.id === this.answers.ask },
                  on: { change: () => this.set({ ask: ask.id }) },
                }),
                h('label', { attrs: { for: id } }, ask.label),
              );
            }),
          ),
        ),
      );
    }
    return out;
  }

  private sendStep(): Node[] {
    const s = this.s;
    const composed = this.composed();
    const missingLabels = { name: s.missingName, recipient: s.missingRecipient, story: s.missingStory, points: s.missingPoints };
    const buttons = h('div', { class: 'fyv-exports' });
    const meta: Record<ExportKind, [string, string, () => void]> = {
      print: [s.exportPrint, s.exportPrintHint, () => this.print()],
      copy: [s.exportCopy, s.exportCopyHint, () => void this.copy()],
      email: [s.exportEmail, s.exportEmailHint, () => void this.email()],
      download: [s.exportDownload, s.exportDownloadHint, () => this.download()],
    };
    for (const kind of this.exportsOffered) {
      const [label, hint, run] = meta[kind];
      buttons.append(
        h(
          'button',
          { class: 'fyv-card fyv-export', attrs: { type: 'button' }, on: { click: run } },
          h('span', { class: 'fyv-format-name' }, label),
          h('span', { class: 'fyv-muted' }, hint),
        ),
      );
    }
    return [
      h(
        'section',
        { class: 'fyv-section fyv-panel' },
        this.heading(s.headingSend),
        composed.missing.length
          ? h('p', { class: 'fyv-warning' }, fmt(s.stillToFill, { list: composed.missing.map((m) => missingLabels[m]).join(', ') }))
          : null,
        buttons,
        h('p', { class: 'fyv-hint' }, this.store.mode === 'none' ? s.storageOff : s.savedNote),
      ),
    ];
  }

  private renderPreview(): void {
    const composed = this.composed();
    const s = this.s;
    this.previewTitle.textContent = fmt(s.previewHeading, { format: composed.format.label });
    const { charLimit, wordLimit } = composed.format;
    const over = charLimit !== undefined && composed.chars > charLimit;
    this.previewWords.textContent = charLimit
      ? fmt(over ? s.previewCharsOver : s.previewCharsOf, { n: composed.chars, max: charLimit })
      : wordLimit
        ? fmt(s.previewWordsOf, { n: composed.words, max: wordLimit })
        : fmt(s.previewWords, { n: composed.words });
    this.previewWords.className = over ? 'fyv-muted fyv-over' : 'fyv-muted';

    const postcard = composed.format.kind === 'postcard';
    const address = postcard ? this.postcardAddress() : [];
    this.previewBody.className = postcard ? 'fyv-letter fyv-postcard' : 'fyv-letter';
    clear(this.previewBody);
    append(this.previewBody, postcard ? postcardNodes(composed, address, s) : letterNodes(composed, s));

    this.printView.className = postcard ? 'fyv-print fyv-print-postcard' : 'fyv-print';
    clear(this.printView);
    append(this.printView, postcard ? postcardNodes(composed, address, s) : letterNodes(composed, s));
    if (this.options.brand?.printFooter) {
      this.printView.append(h('p', { class: 'fyv-print-footer' }, this.options.brand.printFooter));
    }
    this.options.onChange?.(this.answers, composed);
  }

  /** The box for "Something else": a phrase that finishes "I'm…". */
  private roleOtherField(spec: NonNullable<Campaign['roleOther']>): HTMLElement {
    const id = uid('role-other');
    const hint = uid('role-other-hint');
    return h(
      'div',
      { class: 'fyv-field fyv-role-other' },
      h('label', { attrs: { for: id } }, spec.prompt ?? this.s.roleOtherPrompt),
      h('input', {
        class: 'fyv-input',
        attrs: { id, type: 'text', placeholder: spec.placeholder ?? this.s.roleOtherPlaceholder, 'aria-describedby': hint },
        props: { value: this.answers.roleOther ?? '' },
        on: { input: (e) => this.set({ roleOther: (e.target as HTMLInputElement).value }) },
      }),
      h('p', { class: 'fyv-hint', attrs: { id: hint } }, this.s.roleOtherHint),
    );
  }

  /** The recipient's name, then their postal address if the campaign gives one. */
  private postcardAddress(): string[] {
    const option = this.campaign.recipient.options?.find((o) => o.id === this.answers.recipientId);
    const name = this.answers.recipient.trim() || option?.name || '';
    return [name, ...(option?.address ?? [])].filter(Boolean);
  }

  private print(): void {
    this.renderPreview();
    this.announce(this.s.printing);
    printLetter();
  }

  private async copy(): Promise<void> {
    const ok = await copyText(this.composed().text);
    this.announce(ok ? this.s.copied : this.s.copyFailed);
  }

  private async email(): Promise<void> {
    const composed = this.composed();
    const to = this.campaign.recipient.options?.find((o) => o.id === this.answers.recipientId)?.email ?? '';
    const href = mailtoHref(to, composed.subject, composed.text);
    if (href) {
      window.location.href = href;
      return;
    }
    await copyText(composed.text);
    const short = mailtoHref(to, composed.subject, '');
    if (short) window.location.href = short;
    this.announce(this.s.emailTooLong);
  }

  private download(): void {
    const name = fileName(this.campaign.title);
    downloadText(name, this.composed().text);
    this.announce(fmt(this.s.downloaded, { file: name }));
  }
}

/** The letter as paragraphs, with a numbered sources list. Text only, never HTML. */
function letterNodes(composed: Composed, s: Strings): Node[] {
  const nodes: Node[] = composed.body.split(/\n{2,}/).map((para) => h('p', {}, para));
  if (composed.sources.length) {
    nodes.push(
      h(
        'div',
        { class: 'fyv-sources' },
        h('p', { class: 'fyv-sources-title' }, s.sourcesHeading),
        h('ol', {}, ...composed.sources.map((src) => h('li', {}, src.url ? `${src.title} (${src.url})` : src.title))),
      ),
    );
  }
  return nodes;
}

/** A postcard: the message on the left, a stamp box and the address on the right. Text only. */
function postcardNodes(composed: Composed, address: string[], s: Strings): Node[] {
  return [
    h('div', { class: 'fyv-postcard-message' }, ...composed.body.split(/\n{2,}/).map((para) => h('p', {}, para))),
    h(
      'div',
      { class: 'fyv-postcard-address', attrs: { 'aria-label': s.postcardAddress } },
      h('span', { class: 'fyv-postcard-stamp', attrs: { 'aria-hidden': 'true' } }, s.postcardStamp),
      ...address.map((line) => h('span', { class: 'fyv-postcard-line' }, line)),
    ),
  ];
}
