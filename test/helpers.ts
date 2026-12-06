import { readFileSync } from 'node:fs';
import type { Answers, Campaign } from '../src/types';
import { initialAnswers } from '../src/template';

export function example(): Campaign {
  return JSON.parse(readFileSync('campaigns/example-library-hours.json', 'utf8')) as Campaign;
}

export function filled(campaign: Campaign, patch: Partial<Answers> = {}): Answers {
  return {
    ...initialAnswers(campaign),
    name: 'Test Participant A',
    recipient: 'Exampleville City Council',
    recipientId: 'council',
    story: 'I study at the library after my shift.',
    ...patch,
  };
}
