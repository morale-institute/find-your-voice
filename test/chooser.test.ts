import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountChooser } from '../src/chooser';
import { defineElement } from '../src/element';
import { validateCampaignList } from '../src/template';
import type { Campaign, CampaignList } from '../src/types';
import { example } from './helpers';

const tick = () => new Promise((r) => setTimeout(r, 0));

function second(): Campaign {
  return { ...example(), id: 'park-benches', title: 'More benches in the park', eyebrow: 'Parks' };
}

const list: CampaignList = {
  schema: 1,
  campaigns: [
    { id: 'example-library-hours', title: 'Keep the library open later', eyebrow: 'Libraries', summary: 'Ask the council.', src: '/c/library.json' },
    { id: 'park-benches', title: 'More benches in the park', src: '/c/park.json' },
  ],
};

function host(): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}

function button(root: ShadowRoot, text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text));
  if (!found) throw new Error(`no button "${text}"`);
  return found;
}

beforeEach(() => {
  history.replaceState(null, '', '/write');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const body =
        url === '/c/list.json' ? list : url === '/c/library.json' ? example() : url === '/c/park.json' ? second() : null;
      return { ok: body !== null, status: body ? 200 : 404, json: async () => body };
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('mountChooser', () => {
  it('past buttonsUpTo, lists the campaigns, opens one, and goes back to the list', async () => {
    const el = host();
    const chooser = await mountChooser(el, { campaigns: list, buttonsUpTo: 1 });
    const root = el.shadowRoot!;
    expect(root.querySelector('.fyv-h2')?.textContent).toBe('What do you want to write about?');
    const cards = root.querySelectorAll('.fyv-campaign');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.textContent).toContain('Libraries');
    expect(cards[0]?.textContent).toContain('Ask the council.');

    button(root, 'More benches').click();
    await tick();
    await tick();
    expect(chooser.current?.campaign.id).toBe('park-benches');
    expect(root.querySelector('.fyv-title')?.textContent).toBe('More benches in the park');
    expect(root.activeElement?.textContent).toBe('How do you want to reach them?');
    expect(new URL(location.href).searchParams.get('campaign')).toBe('park-benches');

    button(root, 'Choose a different campaign').click();
    expect(chooser.current).toBeNull();
    expect(root.querySelectorAll('.fyv-campaign')).toHaveLength(2);
    expect(root.activeElement?.textContent).toBe('What do you want to write about?');
    expect(new URL(location.href).searchParams.has('campaign')).toBe(false);
  });

  it('keeps up to four campaigns as large buttons above the form', async () => {
    const el = host();
    const chooser = await mountChooser(el, { campaigns: list });
    const root = el.shadowRoot!;
    expect(root.querySelector('.fyv-campaigns.is-buttons')).not.toBeNull();
    expect([...root.querySelectorAll('.fyv-campaign')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);

    button(root, 'More benches').click();
    await tick();
    await tick();
    expect(chooser.current?.campaign.id).toBe('park-benches');
    expect([...root.querySelectorAll('.fyv-campaign')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(root.querySelector('.fyv-back')).toBeNull();
    expect([...root.querySelectorAll('.fyv-campaign')].map((b) => b.getAttribute('part'))).toEqual([
      'campaign',
      'campaign campaign-selected',
    ]);
    expect(root.querySelector('.fyv-picker')?.getAttribute('part')).toBe('campaigns');
    expect(root.activeElement?.textContent).toBe('How do you want to reach them?');

    button(root, 'Keep the library open later').click();
    await tick();
    await tick();
    expect(chooser.current?.campaign.id).toBe('example-library-hours');
    expect(root.querySelector('.fyv-campaign.is-selected')?.textContent).toContain('Libraries');
    expect(new URL(location.href).searchParams.get('campaign')).toBe('example-library-hours');
  });

  it('opens the campaign named in the address, for links and QR codes', async () => {
    history.replaceState(null, '', '/write?campaign=example-library-hours');
    const el = host();
    const chooser = await mountChooser(el, { campaigns: '/c/list.json' });
    expect(chooser.current?.campaign.id).toBe('example-library-hours');
    const pressed = el.shadowRoot!.querySelector('.fyv-campaign[aria-pressed="true"]');
    expect(pressed?.textContent).toContain('Keep the library open later');
  });

  it('shows the list when the address names an unknown campaign', async () => {
    history.replaceState(null, '', '/write?campaign=nope');
    const el = host();
    const chooser = await mountChooser(el, { campaigns: list });
    expect(chooser.current).toBeNull();
    expect(el.shadowRoot!.querySelectorAll('.fyv-campaign')).toHaveLength(2);
  });

  it('goes straight to the form when there is only one campaign', async () => {
    const el = host();
    const chooser = await mountChooser(el, { campaigns: { schema: 1, campaigns: [list.campaigns[0]!] } });
    expect(chooser.current?.campaign.id).toBe('example-library-hours');
    expect(el.shadowRoot!.querySelector('.fyv-back')).toBeNull();
    expect(location.search).toBe('');
  });

  it("keeps each campaign's draft separate", async () => {
    const el = host();
    const chooser = await mountChooser(el, { campaigns: list });
    await chooser.choose('example-library-hours');
    button(el.shadowRoot!, 'Next: who').click();
    const input = el.shadowRoot!.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
    input.value = 'Test Participant A';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(chooser.current?.answers.name).toBe('Test Participant A');
    await chooser.choose('park-benches');
    expect(chooser.current?.answers.name).toBe('');
  });

  it('shows an error for a broken list', async () => {
    const el = host();
    await expect(mountChooser(el, { campaigns: { schema: 1, campaigns: [] } as CampaignList })).rejects.toThrow(
      /at least one/,
    );
    expect(el.shadowRoot!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('works as <find-your-voice campaigns>', async () => {
    defineElement();
    const el = document.createElement('find-your-voice');
    el.setAttribute('campaigns', '/c/list.json');
    const ready = new Promise<CustomEvent>((r) => el.addEventListener('fyv-ready', (e) => r(e as CustomEvent)));
    document.body.append(el);
    await ready;
    expect(el.shadowRoot!.querySelectorAll('.fyv-campaign')).toHaveLength(2);
  });
});

describe('validateCampaignList', () => {
  it('catches missing fields and repeated ids', () => {
    expect(validateCampaignList(list)).toEqual([]);
    expect(
      validateCampaignList({
        schema: 1,
        campaigns: [
          { id: 'a', title: 'A', src: '/a' },
          { id: 'a', title: '', src: '/b' },
        ],
      }),
    ).toEqual(['campaigns[1].title is required', 'campaign id "a" is used twice']);
    expect(validateCampaignList({ schema: 2, campaigns: [] })).toEqual([
      'schema must be 1',
      'campaigns needs at least one entry',
    ]);
  });
});
