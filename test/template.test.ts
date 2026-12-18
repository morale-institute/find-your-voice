import { describe, expect, it } from 'vitest';
import { compose, initialAnswers, usablePoints, validateCampaign } from '../src/template';
import { example, filled } from './helpers';

const date = new Date('2026-01-31T12:00:00Z');

describe('compose', () => {
  it('fills an email from the answers', () => {
    const c = example();
    const out = compose(c, filled(c), { date, locale: 'en-US' });
    expect(out.subject).toBe('Library opening hours');
    expect(out.body).toContain('Dear Exampleville City Council,');
    expect(out.body).toContain("My name is Test Participant A and I'm a resident in Exampleville.");
    expect(out.body).toContain('Evening visits made up a third');
    expect(out.body).toContain('I study at the library after my shift.');
    expect(out.body).toContain('until 8 pm');
    expect(out.missing).toEqual([]);
  });

  it('shows placeholders and lists what is missing', () => {
    const c = example();
    const out = compose(c, initialAnswers(c), { date });
    expect(out.body).toContain('[Your name]');
    expect(out.body).toContain('[Your story]');
    expect(out.missing).toEqual(['name', 'recipient', 'story']);
  });

  it('keeps an optional section only when its value is filled in', () => {
    const c = example();
    expect(compose(c, filled(c), { date }).body).not.toContain('reach me');
    expect(compose(c, filled(c, { contact: 'participant-a@example.org' }), { date }).body).toContain(
      'You can reach me at participant-a@example.org.',
    );
  });

  it('never uses an unverified point, even if it was picked', () => {
    const c = example();
    const answers = filled(c, { points: ['unverified-example', 'evening-use'] });
    const out = compose(c, answers, { date });
    expect(out.body).not.toContain('no source yet');
    expect(usablePoints(c, answers).map((p) => p.id)).toEqual(['evening-use']);
  });

  it('limits points to the format and keeps campaign order', () => {
    const c = example();
    const answers = filled(c, { format: 'call', points: ['study', 'cost', 'evening-use'] });
    expect(usablePoints(c, answers, c.formats.find((f) => f.id === 'call')).map((p) => p.id)).toEqual([
      'evening-use',
      'cost',
    ]);
  });

  it('adds numbered sources to the copied text', () => {
    const c = example();
    const out = compose(c, filled(c), { date });
    expect(out.sources.map((s) => s.id)).toEqual(['annual-report', 'budget']);
    expect(out.text).toMatch(/Sources\n1\. Exampleville Public Library annual report \(example\) \(https:\/\/example\.org/);
  });

  it('supports points:list, points:first and points:rest', () => {
    const c = example();
    const op = compose(c, filled(c, { format: 'op-ed' }), { date });
    expect(op.body.startsWith('To the editor:\n\nEvening visits')).toBe(true);
    expect(op.body).toContain('Two more evening hours');
    c.formats[0]!.body = '{{points:list}}';
    expect(compose(c, filled(c), { date }).body).toBe(
      "• Evening visits made up a third of the library's visits last year.\n• Two more evening hours on weekdays would cost less than one percent of the library's budget.",
    );
  });

  it('flags a missing point when the format needs points', () => {
    const c = example();
    expect(compose(c, filled(c, { points: [] }), { date }).missing).toEqual(['points']);
  });

  it('does not interpret what people type as template tokens or markup', () => {
    const c = example();
    const out = compose(c, filled(c, { name: '{{ask}} <img src=x onerror=alert(1)>' }), { date });
    expect(out.body).toContain('{{ask}} <img src=x onerror=alert(1)>');
  });
});

describe('validateCampaign', () => {
  it('accepts the example', () => {
    expect(validateCampaign(example())).toEqual([]);
  });

  it('reports broken references and unknown tokens', () => {
    const c = example();
    c.points[0]!.sources = ['nope'];
    c.points[1]!.sources = [];
    c.formats[0]!.body = '{{nmae}} {{points:all}}';
    c.formats.push({ ...c.formats[0]! });
    expect(validateCampaign(c)).toEqual([
      'format id "email" is used twice',
      'point "evening-use" cites unknown source "nope"',
      'point "cost" is marked checked but lists no sources',
      'format "email" uses unknown token {{nmae}}',
      'format "email" uses unknown token {{points:all}}',
      'format "email" uses unknown token {{nmae}}',
      'format "email" uses unknown token {{points:all}}',
    ]);
  });

  it('rejects things that are not campaigns', () => {
    expect(validateCampaign(null)).toEqual(['campaign must be an object']);
    expect(validateCampaign({ schema: 2 })).toContain('schema must be 1');
  });
});

describe('postcard format', () => {
  it('counts characters and keeps to its point limit', () => {
    const c = example();
    const out = compose(c, filled(c, { format: 'postcard', points: c.points.filter((p) => p.status !== 'unverified').map((p) => p.id) }));
    expect(out.format.kind).toBe('postcard');
    expect(out.chars).toBe(out.body.length);
    expect(out.body.startsWith('Dear Exampleville City Council,')).toBe(true);
    expect(usablePoints(c, filled(c), out.format).length).toBeLessThanOrEqual(2);
  });

  it('rejects an unknown kind and a bad character limit', () => {
    const c = example();
    const card = c.formats.find((f) => f.id === 'postcard')!;
    (card as { kind: string }).kind = 'telegram';
    card.charLimit = -5;
    expect(validateCampaign(c)).toEqual([
      'format "postcard" has an unknown kind "telegram"',
      'format "postcard" charLimit must be a whole number above 0',
    ]);
  });
});

describe('roleOther', () => {
  it('uses what people type for {{role}}, or the placeholder when empty', () => {
    const c = example();
    expect(compose(c, filled(c, { role: 'other', roleOther: ' a nurse in Tacoma ' })).body).toContain("I'm a nurse in Tacoma");
    expect(compose(c, filled(c, { role: 'other', roleOther: '' })).body).toContain("I'm a member of the community");
  });

  it('needs roles, and keeps the id "other" for itself', () => {
    const c = example();
    c.roles![0]!.id = 'other';
    expect(validateCampaign(c)).toContain('role id "other" is kept for roleOther; rename that role');
    delete c.roles;
    expect(validateCampaign(c)).toContain('roleOther needs roles');
  });
});
