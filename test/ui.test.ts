import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '../src/ui';
import { defineElement } from '../src/element';
import { example } from './helpers';

const tick = () => new Promise((r) => setTimeout(r, 0));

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

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('mount', () => {
  it('walks through the four steps and updates the preview as people type', async () => {
    const el = host();
    await mount(el, { campaign: example() });
    const root = el.shadowRoot!;
    expect(root.querySelector('.fyv-title')?.textContent).toContain('library open later');
    expect(root.querySelectorAll('.fyv-format')).toHaveLength(6);

    button(root, 'Next: who').click();
    expect(root.activeElement?.textContent).toBe("Who it's to, and who it's from");
    type(root.querySelector('input[autocomplete="name"]')!, 'Test Participant A');
    expect(root.querySelector('.fyv-letter')?.textContent).toContain('My name is Test Participant A');

    button(root, 'Next: write').click();
    type(root.querySelector('textarea')!, 'I read there every evening.');
    expect(root.querySelector('.fyv-letter')?.textContent).toContain('I read there every evening.');

    button(root, 'Next: send').click();
    expect(root.querySelector('.fyv-warning')?.textContent).toBe('Still to fill in: who it goes to');
    expect(root.querySelectorAll('.fyv-export')).toHaveLength(4);
  });

  it('leaves out the intro when the page has its own heading', async () => {
    const el = host();
    await mount(el, { campaign: example(), intro: false });
    expect(el.shadowRoot!.querySelector('.fyv-title')).toBeNull();
    expect(el.shadowRoot!.querySelectorAll('.fyv-format')).toHaveLength(6);
  });

  it('hides unverified points unless in review mode', async () => {
    const a = host();
    await mount(a, { campaign: example() });
    button(a.shadowRoot!, '3. Write').click();
    expect(a.shadowRoot!.textContent).not.toContain('no source yet');

    const b = host();
    await mount(b, { campaign: example(), reviewMode: true, storage: 'none' });
    button(b.shadowRoot!, '3. Write').click();
    const box = [...b.shadowRoot!.querySelectorAll<HTMLInputElement>('.fyv-point input')].at(-1)!;
    expect(box.disabled).toBe(true);
    expect(b.shadowRoot!.textContent).toContain('Needs a source');
  });

  it('renders what people type as text, never markup', async () => {
    const el = host();
    await mount(el, { campaign: example() });
    button(el.shadowRoot!, 'Next: who').click();
    type(el.shadowRoot!.querySelector('input[autocomplete="name"]')!, '<img src=x onerror=alert(1)>');
    expect(el.shadowRoot!.querySelector('img')).toBeNull();
    expect(el.shadowRoot!.querySelector('.fyv-letter')?.textContent).toContain('<img src=x');
  });

  it('uses no inline style attributes, so it runs under a strict CSP', async () => {
    const el = host();
    await mount(el, { campaign: example(), stylesheet: '/find-your-voice.css', reviewMode: true });
    const root = el.shadowRoot!;
    for (const label of ['2. Who', '3. Write', '4. Send', '1. Choose']) {
      button(root, label).click();
      expect(root.querySelectorAll('[style]')).toHaveLength(0);
    }
    expect(root.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe('/find-your-voice.css');
  });

  it('restores a saved draft and clears it', async () => {
    const first = host();
    await mount(first, { campaign: example() });
    button(first.shadowRoot!, 'Next: who').click();
    type(first.shadowRoot!.querySelector('input[autocomplete="name"]')!, 'Test Participant B');
    await new Promise((r) => setTimeout(r, 350));

    const second = host();
    const controller = await mount(second, { campaign: example() });
    expect(controller.answers.name).toBe('Test Participant B');
    controller.clear();
    expect(controller.answers.name).toBe('');
    expect(localStorage.length).toBe(0);
  });

  it('applies theme values and reports contrast problems', async () => {
    const el = host();
    const controller = await mount(el, { campaign: example(), theme: { brand: '#d1b0ff', action: '#000080', radius: 4 } });
    expect(el.style.getPropertyValue('--fyv-brand')).toBe('#d1b0ff');
    expect(el.style.getPropertyValue('--fyv-radius')).toBe('4px');
    expect(controller.warnings[0]).toContain('main button');
  });

  it('refuses an invalid campaign and says so on the page', async () => {
    const el = host();
    await expect(mount(el, { campaign: { ...example(), asks: [] } })).rejects.toThrow('asks needs at least one entry');
    expect(el.shadowRoot!.querySelector('[role="alert"]')?.textContent).toContain('could not load');
  });
});

describe('<find-your-voice>', () => {
  it('shows a postcard with its address side, counts characters and prints a 6 x 4 card', async () => {
    const el = host();
    await mount(el, { campaign: example(), storage: 'none' });
    const root = el.shadowRoot!;
    [...root.querySelectorAll<HTMLButtonElement>('.fyv-format')].find((b) => b.textContent?.includes('Postcard'))!.click();
    button(root, 'Next: who').click();
    const select = root.querySelector('select');
    if (select) {
      select.value = 'council';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const card = root.querySelector('.fyv-letter.fyv-postcard')!;
    expect(card).not.toBeNull();
    expect(card.querySelector('.fyv-postcard-stamp')?.textContent).toBe('Stamp');
    const lines = [...card.querySelectorAll('.fyv-postcard-line')].map((n) => n.textContent);
    expect(lines).toEqual(['Exampleville City Council', 'City Hall, 1 Example Street', 'Exampleville, EX 00000']);
    expect(root.querySelector('.fyv-preview-head .fyv-muted')?.textContent).toMatch(/of about 300 characters/);
    expect(root.querySelector('.fyv-print')?.classList.contains('fyv-print-postcard')).toBe(true);

    button(root, '3. Write').click();
    const story = root.querySelector<HTMLTextAreaElement>('textarea')!;
    type(story, 'x '.repeat(200));
    const count = root.querySelector('.fyv-preview-head .fyv-over');
    expect(count?.textContent).toMatch(/untick a point or shorten your words/);
  });

  it('offers "Something else" with a box people fill in, shown only when chosen', async () => {
    const el = host();
    await mount(el, { campaign: example(), storage: 'none' });
    const root = el.shadowRoot!;
    button(root, 'Next: who').click();
    const box = root.querySelector<HTMLElement>('.fyv-role-other')!;
    expect(box.hidden).toBe(true);
    const other = [...root.querySelectorAll<HTMLInputElement>('.fyv-chip input')].find((i) => i.value === 'other')!;
    expect(other.labels?.[0]?.textContent).toBe('Something else');
    other.checked = true;
    other.dispatchEvent(new Event('change', { bubbles: true }));
    expect(box.hidden).toBe(false);
    type(box.querySelector('input')!, 'a nurse in Tacoma');
    expect(root.querySelector('.fyv-letter')?.textContent).toContain("I'm a nurse in Tacoma");
  });

  it('mounts from an inline JSON campaign', async () => {
    defineElement();
    const el = document.createElement('find-your-voice');
    const data = document.createElement('script');
    data.type = 'application/json';
    data.textContent = JSON.stringify(example());
    el.append(data);
    el.setAttribute('storage', 'none');
    const ready = new Promise((r) => el.addEventListener('fyv-ready', r));
    document.body.append(el);
    await ready;
    await tick();
    expect(el.shadowRoot?.querySelector('.fyv-title')?.textContent).toContain('library');
  });
});
