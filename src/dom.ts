/**
 * A tiny element builder. Text always goes in as text nodes, never as HTML, so
 * nothing a person types can become markup. No style attributes either: the
 * form must work under `style-src 'self'` with no 'unsafe-inline'.
 */
type Child = Node | string | null | undefined | false;
type Props = {
  class?: string;
  attrs?: Record<string, string | boolean | undefined>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>;
  props?: Record<string, unknown>;
};

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (options.class) el.className = options.class;
  for (const [name, value] of Object.entries(options.attrs ?? {})) {
    if (value === undefined || value === false) continue;
    if (name === 'style') throw new Error('find-your-voice: no inline styles');
    el.setAttribute(name, value === true ? '' : value);
  }
  for (const [name, value] of Object.entries(options.props ?? {})) {
    (el as unknown as Record<string, unknown>)[name] = value;
  }
  for (const [name, handler] of Object.entries(options.on ?? {})) {
    el.addEventListener(name, handler as EventListener);
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

export function clear(el: Node): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `fyv-${prefix}-${counter}`;
}
