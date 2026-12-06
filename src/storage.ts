import type { Answers, StorageMode } from './types';

/** What is kept in the browser. Never sent anywhere. */
export interface Saved {
  v: 1;
  savedAt: string;
  answers: Answers;
}

export interface Store {
  load(): Saved | null;
  save(answers: Answers): Saved | null;
  clear(): void;
  readonly mode: StorageMode;
}

export function storageKey(campaignId: string): string {
  return `find-your-voice:v1:${campaignId}`;
}

/** A store for one campaign's draft. Falls back to keeping nothing if storage is blocked. */
export function createStore(mode: StorageMode, campaignId: string): Store {
  const key = storageKey(campaignId);
  let area: Storage | null = null;
  try {
    if (mode === 'local') area = globalThis.localStorage ?? null;
    if (mode === 'session') area = globalThis.sessionStorage ?? null;
  } catch {
    area = null; // storage can throw when blocked by browser settings
  }
  return {
    mode: area ? mode : 'none',
    load() {
      if (!area) return null;
      try {
        const parsed = JSON.parse(area.getItem(key) ?? 'null') as Saved | null;
        return parsed && parsed.v === 1 && parsed.answers ? parsed : null;
      } catch {
        return null;
      }
    },
    save(answers) {
      if (!area) return null;
      const saved: Saved = { v: 1, savedAt: new Date().toISOString(), answers };
      try {
        area.setItem(key, JSON.stringify(saved));
        return saved;
      } catch {
        return null; // quota or private mode
      }
    },
    clear() {
      try {
        area?.removeItem(key);
      } catch {
        /* nothing saved */
      }
    },
  };
}
