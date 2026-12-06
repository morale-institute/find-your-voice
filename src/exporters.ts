/** Ways to get the finished text out. None of them sends anything over the network. */

/** Longest mailto: link we build; some mail apps and browsers cut off longer ones. */
export const MAILTO_LIMIT = 1900;

export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the older way */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed'; // CSSOM, allowed under a strict CSP
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** A mailto: link, or null when the text is too long to fit in one. */
export function mailtoHref(to: string, subject: string, body: string): string | null {
  const params = [
    subject ? `subject=${encodeURIComponent(subject)}` : '',
    body ? `body=${encodeURIComponent(body)}` : '',
  ].filter(Boolean);
  const href = `mailto:${to.split(',').map((a) => encodeURIComponent(a.trim())).join(',')}${params.length ? `?${params.join('&')}` : ''}`;
  return href.length <= MAILTO_LIMIT ? href : null;
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text.endsWith('\n') ? text : `${text}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A safe file name from a title: "Library hours" -> "library-hours.txt". */
export function fileName(title: string, ext = 'txt'): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${base || 'letter'}.${ext}`;
}

export const PRINTING_ATTR = 'data-fyv-printing';

/**
 * Print only the letter. Marks <html> so the page-level print rules in
 * find-your-voice.css hide everything except the form's print view.
 */
export function printLetter(): void {
  const root = document.documentElement;
  root.setAttribute(PRINTING_ATTR, '');
  const done = () => {
    root.removeAttribute(PRINTING_ATTR);
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  try {
    window.print();
  } finally {
    // Some browsers return from print() only after the dialog closes and never fire afterprint.
    setTimeout(done, 1000);
  }
}
