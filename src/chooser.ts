import { clear, h } from './dom';
import { defaultStrings, type Strings } from './strings';
import { validateCampaignList } from './template';
import { mount, type Controller, type MountOptions } from './ui';
import type { CampaignChoice, CampaignList } from './types';

export interface ChooserOptions extends Omit<MountOptions, 'campaign' | 'back' | 'lead'> {
  /** The list, or a same-origin URL to fetch it from. */
  campaigns: CampaignList | string;
  /**
   * The query parameter that names the chosen campaign, so a link or QR code
   * can open one directly (`?campaign=library-hours`). Default `campaign`;
   * `null` leaves the address alone.
   */
  param?: string | null;
  /**
   * Up to this many campaigns show as large buttons that stay above the form,
   * so people can switch with one click. More than this, and the list gives way
   * to the form, with a button back to the list. Default 4.
   */
  buttonsUpTo?: number;
}

export interface ChooserController {
  readonly list: CampaignList;
  /** The open campaign's form, or null while the list shows. */
  readonly current: Controller | null;
  /** Open one campaign by id. */
  choose(id: string): Promise<void>;
  /** Close the open campaign and show only the list. */
  showList(): void;
  destroy(): void;
}

/**
 * Mount a chooser: a list of campaigns, then the form for the one picked.
 * With a single campaign it goes straight to the form.
 */
export async function mountChooser(target: HTMLElement | string, options: ChooserOptions): Promise<ChooserController> {
  const host = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (!host) throw new Error(`find-your-voice: no element matches ${String(target)}`);
  const s: Strings = { ...defaultStrings, ...options.strings };
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  host.setAttribute('data-fyv-host', '');
  const param = options.param === undefined ? 'campaign' : options.param;

  let list: CampaignList;
  try {
    list = typeof options.campaigns === 'string' ? await fetchList(options.campaigns) : options.campaigns;
    const errors = validateCampaignList(list);
    if (errors.length) throw new Error(`find-your-voice: invalid campaign list:\n- ${errors.join('\n- ')}`);
  } catch (err) {
    clear(shadow);
    shadow.append(h('p', { class: 'fyv-error', attrs: { role: 'alert' } }, s.loadError));
    throw err;
  }

  const single = list.campaigns.length === 1;
  const asButtons = !single && list.campaigns.length <= (options.buttonsUpTo ?? 4);
  let current: Controller | null = null;

  const setParam = (id: string | null): void => {
    if (!param || single) return;
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(param, id);
    else url.searchParams.delete(param);
    history.replaceState(history.state, '', url);
  };

  /** The list heading, or with `form` the open form's first heading. */
  const focusHeading = (form = false): void => {
    const headings = shadow.querySelectorAll<HTMLElement>('.fyv-h2');
    headings[form && asButtons ? 1 : 0]?.focus();
  };

  /** The heading and campaign cards; `selected` marks the open one. */
  const picker = (selected: string | null): HTMLElement => {
    const grid = h('div', { class: asButtons ? 'fyv-formats fyv-campaigns is-buttons' : 'fyv-formats fyv-campaigns' });
    for (const c of list.campaigns) {
      grid.append(card(c, asButtons ? c.id === selected : null, () => void choose(c.id, true)));
    }
    return h(
      'section',
      { class: 'fyv-section fyv-picker', attrs: { 'aria-label': s.headingCampaigns, part: 'campaigns' } },
      h('h2', { class: 'fyv-h2', attrs: { tabindex: '-1', part: 'campaigns-heading' } }, s.headingCampaigns),
      grid,
    );
  };

  const showList = (focus = true): void => {
    current?.destroy();
    current = null;
    setParam(null);
    clear(shadow);
    if (options.stylesheet) shadow.append(h('link', { attrs: { rel: 'stylesheet', href: options.stylesheet } }));
    shadow.append(h('div', { class: 'fyv' }, picker(null)));
    if (focus) focusHeading();
  };

  const choose = async (id: string, focus = false): Promise<void> => {
    const entry = list.campaigns.find((c) => c.id === id);
    if (!entry) throw new Error(`find-your-voice: no campaign "${id}" in the list`);
    current?.destroy();
    const { campaigns: _list, param: _param, ...rest } = options;
    current = await mount(host, {
      ...rest,
      campaign: entry.src,
      back: single || asButtons ? undefined : { label: s.otherCampaigns, onClick: () => showList() },
      lead: asButtons ? picker(id) : undefined,
    });
    setParam(id);
    if (focus) focusHeading(true);
  };

  const wanted = param ? new URLSearchParams(window.location.search).get(param) : null;
  const start = single ? list.campaigns[0]!.id : list.campaigns.find((c) => c.id === wanted)?.id;
  if (start) await choose(start);
  else showList(false);

  return {
    list,
    get current() {
      return current;
    },
    choose: (id) => choose(id, true),
    showList: () => showList(),
    destroy: () => {
      current?.destroy();
      current = null;
      clear(shadow);
    },
  };
}

/** A campaign card. `pressed` is null for a plain list, or whether it's the open one. */
function card(c: CampaignChoice, pressed: boolean | null, onClick: () => void): HTMLButtonElement {
  // Parts let a host page restyle the cards: ::part(campaign), ::part(campaign-selected).
  const attrs: Record<string, string> = { type: 'button', part: pressed ? 'campaign campaign-selected' : 'campaign' };
  if (pressed !== null) attrs['aria-pressed'] = String(pressed);
  return h(
    'button',
    { class: pressed ? 'fyv-card fyv-campaign is-selected' : 'fyv-card fyv-campaign', attrs, on: { click: onClick } },
    c.eyebrow ? h('span', { class: 'fyv-campaign-eyebrow' }, c.eyebrow) : null,
    h('span', { class: 'fyv-format-name' }, c.title),
    c.summary ? h('span', {}, c.summary) : null,
  );
}

async function fetchList(url: string): Promise<CampaignList> {
  const res = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`find-your-voice: ${url} returned ${res.status}`);
  return (await res.json()) as CampaignList;
}
