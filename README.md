# Find Your Voice

A form that helps people write to the people who represent them. An organization writes a campaign once: the facts, with their sources, the asks and a template for each kind of message. People pick how they want to reach out (email, printed letter, postcard, phone call, public comment or letter to the editor), add their own story, and leave with a finished message they can print, save as PDF, copy, email or download.

- **Runs in the browser only.** No server, no accounts, no network calls beyond loading the campaign file from your own site. Drafts are kept in the browser (or not at all) and can be cleared with one button.
- **Works under a strict Content Security Policy.** No inline scripts or styles, no third-party anything. `script-src 'self'; style-src 'self'` is enough (plus `connect-src 'self'` if the campaign is fetched).
- **Yours to brand.** Colours, fonts and corner radius are CSS custom properties. Every piece of text can be replaced. It warns when a colour pair is below 4.5:1 contrast.
- **Facts carry their sources.** Each talking point is marked checked, from the organization, or unverified. Unverified points are never shown to the public or put in a message.
- **Accessible.** Real buttons, labels and fieldsets, keyboard and screen-reader friendly, 44px touch targets, focus moves to each step's heading.

Status: early (0.x). The campaign format may still change.

## Use it on a plain HTML page

Copy `dist/find-your-voice.iife.js` and `dist/find-your-voice.css` to your site, then:

```html
<link rel="stylesheet" href="/find-your-voice.css" />
<script src="/find-your-voice.iife.js" defer></script>

<find-your-voice src="/campaigns/library-hours.json"></find-your-voice>
```

The stylesheet goes in the page as well as in the form: in the page it only adds the print rules, so printing shows the letter alone.

Attributes: `src` (a same-origin campaign URL), `stylesheet` (defaults to `find-your-voice.css` beside the script), `storage` (`local`, `session` or `none`), `exports` (for example `print,copy`), `review` (show unverified points to organizers), `no-intro` (leave out the campaign's title and summary when the page has its own heading) and `locale`. You can also put the campaign inside the element as `<script type="application/json">…</script>`.

### Several campaigns on one page

Give the element a campaign list instead of a single campaign:

```html
<find-your-voice campaigns="/campaigns/index.json"></find-your-voice>
```

```json
{
  "schema": 1,
  "campaigns": [
    { "id": "library-hours", "title": "Keep the library open later", "eyebrow": "Libraries", "summary": "Ask the council to extend weekday hours.", "src": "/campaigns/library-hours.json" },
    { "id": "park-benches", "title": "More benches in the park", "src": "/campaigns/park-benches.json" }
  ]
}
```

People see the campaigns as cards and pick one. With up to four campaigns, the cards are large buttons that stay above the form, with the open one marked, so people can switch with one click. With more, the cards give way to the form, which gets a "Choose a different campaign" button. Change the cut-off with `buttons-up-to` (`buttonsUpTo` in `mountChooser()`). Each `id` must match the campaign file's own `id`. Treat it as permanent once you share a link: it's the link's slug and the key drafts are saved under. The address gets `?campaign=<id>`, so a link or QR code can open one campaign directly. Change the parameter's name with `param`, or use `mountChooser()` with `param: null` to leave the address alone. A list with one campaign goes straight to its form. Each campaign keeps its own draft.

## Use it from npm

```js
import { mount } from 'find-your-voice';
import stylesheet from 'find-your-voice/style.css?url'; // or any URL to the CSS file
import campaign from './library-hours.json';

const form = await mount('#form', {
  campaign,
  stylesheet,
  storage: 'local',
  theme: { brand: '#e3e3e3', action: '#ffd166', fontHeading: 'Georgia, serif' },
  brand: { name: 'Example Neighborhood Association', poweredBy: false },
  strings: { headingChoose: 'Pick a way to speak up' },
});

form.compose().text; // the finished message
form.clear(); // forget this person's answers
```

## Theme

Set any of these on the element or an ancestor:

| Variable             | What                                  | Default     |
| -------------------- | ------------------------------------- | ----------- |
| `--fyv-brand`        | Selected states, the preview's shadow | `#e3e3e3`   |
| `--fyv-action`       | The main button                       | `#ffd166`   |
| `--fyv-ink`          | Text and borders                      | `#000000`   |
| `--fyv-surface`      | Cards and the letter                  | `#ffffff`   |
| `--fyv-bg`           | Behind the form                       | transparent |
| `--fyv-muted`        | Secondary text                        | `#4a4a4a`   |
| `--fyv-radius`       | Corner radius                         | `12px`      |
| `--fyv-font-heading` | Headings                              | body font   |
| `--fyv-font-body`    | Everything else                       | system-ui   |
| `--fyv-postcard-paper` | The postcard                        | `#fffdf6`   |
| `--fyv-postcard-ink` | Text on the postcard                  | `#1a1a1a`   |
| `--fyv-postcard-font` | The postcard's handwriting           | device handwriting fonts |
| `--fyv-postcard-size` | The postcard's text size             | `1.0625rem` |

Text sits in `--fyv-ink` on every other colour, so pick brand and action colours that keep 4.5:1 with it.

The campaign chooser also exposes [CSS parts](https://developer.mozilla.org/en-US/docs/Web/CSS/::part) for the page to style: `campaigns` (the section), `campaigns-heading`, `campaign` (each card) and `campaign-selected` (the open one). For example, `find-your-voice::part(campaign-selected) { background: #000; color: #fff; }`.

## Write a campaign

A campaign is one JSON file. [`campaigns/example-library-hours.json`](campaigns/example-library-hours.json) is a made-up example using every feature. The parts:

- `recipient`: who it goes to, as a fixed list (with optional email for "Open in my email app") or a free-text field.
- `roles`: how people describe themselves ("a parent"), used in sentences.
- `roleOther`: adds a "Something else" choice after the roles, with a box where people describe themselves in their own words ("a nurse in Tacoma"). What they type stands in for `{{role}}`. Optional `label`, `prompt` and `placeholder`; `{}` uses the defaults. Its choice uses the id `other`, so no role may.
- `sources` and `points`: each point is a sentence or two with a `status` (`checked` needs at least one source; `organizer` is the organization's own statement; `unverified` is held back).
- `asks`: what people can ask for.
- `story`: the prompt for the person's own words.
- `formats`: one template per way of reaching out. Tokens are `{{name}} {{recipient}} {{role}} {{contact}} {{date}} {{story}} {{ask}} {{title}} {{points}} {{points:list}} {{points:first}} {{points:rest}}`. `{{#contact}}…{{/contact}}` keeps its text only when filled in; `{{^contact}}…{{/contact}}` only when empty. `kind` is one of `letter`, `email`, `postcard`, `call`, `speech` or `op-ed`. `maxPoints`, `wordLimit`, `charLimit` and `includeSources` are optional.
- **Postcards**: a format with `"kind": "postcard"` shows a card-shaped preview with a stamp box and an address side, and prints a 6 × 4 inch card with a dashed cut line. Give it a `charLimit` (about 300 fits) and usually `maxPoints`; the preview counts characters and warns past the limit. The address side shows the recipient's name, then the lines of `address` on their entry in `recipient.options`, if it has one.

Check a file with `npm run build && node scripts/validate.mjs path/to/campaign.json`. It checks campaign lists too.

## Preview your own campaigns locally

The preview serves the form with the same strict CSP a production page would use, and lists every campaign file in a folder you choose. Your files stay where they are; nothing is copied into this repo.

```sh
cp .env.example .env   # gitignored: set FYV_CAMPAIGNS_DIR and FYV_THEME_FILE to your own files
npm ci && npm run build
docker compose up      # http://localhost:8088
```

Edit a campaign and reload. After changing `src/`, run `npm run build` again. Problems in the campaign and low-contrast theme colours show at the top of the page. `local/` is gitignored too, for files you want beside the repo.

## Develop

```sh
npm ci
npm test          # vitest + jsdom
npm run typecheck
npm run build     # dist/: ES module, script-tag build, types, CSS
```

## Licence

MIT. See [LICENSE](LICENSE).
