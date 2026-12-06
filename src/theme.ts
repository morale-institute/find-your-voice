import type { Theme } from './types';

/** Theme keys and the CSS custom properties they set. Hosts can also set these in CSS. */
export const THEME_VARS: Record<keyof Theme, string> = {
  brand: '--fyv-brand',
  action: '--fyv-action',
  ink: '--fyv-ink',
  inkInverse: '--fyv-ink-inverse',
  surface: '--fyv-surface',
  background: '--fyv-bg',
  muted: '--fyv-muted',
  fontHeading: '--fyv-font-heading',
  fontBody: '--fyv-font-body',
  radius: '--fyv-radius',
};

/** Set theme values on the host element through the CSSOM (allowed under a strict CSP). */
export function applyTheme(host: HTMLElement, theme: Theme = {}): void {
  for (const [key, cssVar] of Object.entries(THEME_VARS) as Array<[keyof Theme, string]>) {
    const value = theme[key];
    if (value === undefined || value === '') continue;
    host.style.setProperty(cssVar, key === 'radius' ? `${value}px` : String(value));
  }
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two hex colours, or null if either isn't a hex colour. */
export function contrastRatio(a: string, b: string): number | null {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return null;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Pairs that must reach 4.5:1 (WCAG AA for body text). Returns a message per failing pair. */
export function checkTheme(theme: Theme = {}): string[] {
  const t = { ink: '#000000', surface: '#ffffff', brand: '#e8e8e8', action: '#ffd166', background: '#f6f6f6', muted: '#4a4a4a', ...theme };
  const pairs: Array<[string, string, string]> = [
    ['ink', 'surface', 'text on cards'],
    ['ink', 'background', 'text on the background'],
    ['ink', 'brand', 'text on selected items'],
    ['ink', 'action', 'text on the main button'],
    ['muted', 'surface', 'secondary text on cards'],
  ];
  const warnings: string[] = [];
  for (const [fg, bg, what] of pairs) {
    const ratio = contrastRatio(t[fg as keyof typeof t] as string, t[bg as keyof typeof t] as string);
    if (ratio !== null && ratio < 4.5) {
      warnings.push(`find-your-voice: ${what} (${fg} on ${bg}) is ${ratio.toFixed(2)}:1, below 4.5:1`);
    }
  }
  return warnings;
}
