import { afterEach, describe, expect, it } from 'vitest';
import { checkTheme, contrastRatio } from '../src/theme';
import { createStore, storageKey } from '../src/storage';
import { fileName, mailtoHref, MAILTO_LIMIT } from '../src/exporters';
import { example, filled } from './helpers';

describe('theme', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
    expect(contrastRatio('red', '#fff')).toBeNull();
  });

  it('warns about text that would be hard to read', () => {
    expect(checkTheme()).toEqual([]);
    const warnings = checkTheme({ action: '#000080' });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('text on the main button');
  });
});

describe('storage', () => {
  afterEach(() => localStorage.clear());

  it('saves, loads and clears a draft under the campaign id', () => {
    const c = example();
    const store = createStore('local', c.id);
    expect(store.load()).toBeNull();
    store.save(filled(c));
    expect(JSON.parse(localStorage.getItem(storageKey(c.id))!).answers.name).toBe('Test Participant A');
    expect(store.load()?.answers.name).toBe('Test Participant A');
    store.clear();
    expect(store.load()).toBeNull();
  });

  it('keeps nothing in none mode', () => {
    const c = example();
    const store = createStore('none', c.id);
    expect(store.mode).toBe('none');
    expect(store.save(filled(c))).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('ignores a damaged draft', () => {
    localStorage.setItem(storageKey('x'), '{not json');
    expect(createStore('local', 'x').load()).toBeNull();
  });
});

describe('exports', () => {
  it('builds a mailto link and refuses one that is too long', () => {
    expect(mailtoHref('council@example.org', 'Hi there', 'Line 1\nLine 2')).toBe(
      'mailto:council%40example.org?subject=Hi%20there&body=Line%201%0ALine%202',
    );
    expect(mailtoHref('', '', 'x'.repeat(MAILTO_LIMIT))).toBeNull();
  });

  it('makes safe file names', () => {
    expect(fileName('Ask the council: keep it open!')).toBe('ask-the-council-keep-it-open.txt');
    expect(fileName('***')).toBe('letter.txt');
  });
});
