import { mountChooser, type ChooserController } from './chooser';
import { mount, type Controller, type MountOptions } from './ui';
import type { Campaign, ExportKind, StorageMode } from './types';

/**
 * <find-your-voice src="/campaigns/x.json" stylesheet="/find-your-voice.css">
 *
 * Attributes: src (same-origin campaign URL), stylesheet, storage
 * (local | session | none), exports (comma list), review (boolean), no-intro
 * (boolean: the page supplies its own heading), locale.
 * Or put the campaign inside as <script type="application/json">…</script>.
 * For several campaigns on one page, give `campaigns` (a same-origin campaign
 * list URL) instead of `src`; `buttons-up-to` (default 4) is how many campaigns
 * stay as large buttons above the form; `param` names the query parameter that opens one
 * directly (default "campaign").
 * Theme it from the page's CSS with the --fyv-* custom properties.
 * Fires `fyv-ready` with the Controller once mounted (the ChooserController
 * when given `campaigns`).
 */
export interface FindYourVoiceElement extends HTMLElement {
  controller: Controller | null;
  /** Set instead of controller when the element shows a campaign list. */
  chooser: ChooserController | null;
  /** Extra options (theme, brand, strings, onChange) set from script before it connects. */
  options: Partial<MountOptions>;
}

let defaultStylesheet: string | null = null;

/** Where the element loads its CSS from when it has no stylesheet attribute. */
export function setDefaultStylesheet(url: string | null): void {
  defaultStylesheet = url;
}

// Built on first use, not at import, so the module also loads in Node (for
// validateCampaign and compose) where HTMLElement doesn't exist.
function makeElementClass(): CustomElementConstructor {
  return class extends HTMLElement implements FindYourVoiceElement {
    controller: Controller | null = null;
    chooser: ChooserController | null = null;
    options: Partial<MountOptions> = {};

    connectedCallback(): void {
      if (this.controller || this.chooser) return;
      const exportsAttr = this.getAttribute('exports');
      const shared = {
        stylesheet: this.getAttribute('stylesheet') ?? defaultStylesheet ?? undefined,
        storage: (this.getAttribute('storage') as StorageMode | null) ?? undefined,
        exports: exportsAttr ? (exportsAttr.split(',').map((x) => x.trim()) as ExportKind[]) : undefined,
        reviewMode: this.hasAttribute('review'),
        intro: !this.hasAttribute('no-intro'),
        locale: this.getAttribute('locale') ?? undefined,
      };
      const list = this.getAttribute('campaigns');
      if (list) {
        const { back: _back, ...extra } = this.options;
        mountChooser(this, {
          ...shared,
          ...extra,
          campaigns: list,
          param: this.getAttribute('param') ?? undefined,
          buttonsUpTo: this.hasAttribute('buttons-up-to') ? Number(this.getAttribute('buttons-up-to')) : undefined,
        })
          .then((chooser) => {
            this.chooser = chooser;
            this.dispatchEvent(new CustomEvent('fyv-ready', { detail: chooser }));
          })
          .catch((err: unknown) => console.error(err));
        return;
      }
      const inline = this.querySelector('script[type="application/json"]')?.textContent;
      const src = this.getAttribute('src');
      const campaign: Campaign | string | null = inline ? (JSON.parse(inline) as Campaign) : src;
      if (!campaign) {
        console.error('find-your-voice: give the element a src or campaigns attribute, or an inline JSON campaign');
        return;
      }
      mount(this, {
        ...shared,
        ...this.options,
        campaign,
      })
        .then((controller) => {
          this.controller = controller;
          this.dispatchEvent(new CustomEvent('fyv-ready', { detail: controller }));
        })
        .catch((err: unknown) => console.error(err));
    }

    disconnectedCallback(): void {
      this.controller?.destroy();
      this.controller = null;
      this.chooser?.destroy();
      this.chooser = null;
    }
  };
}

/** Register <find-your-voice> (or another tag name). Safe to call twice. */
export function defineElement(tag = 'find-your-voice'): void {
  if (!customElements.get(tag)) customElements.define(tag, makeElementClass());
}
