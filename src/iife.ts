// The <script src> build: exposes window.FindYourVoice and registers
// <find-your-voice>. Its stylesheet defaults to find-your-voice.css next to
// this script, so a page needs no configuration and no inline script.
import * as api from './index';

const script = document.currentScript as HTMLScriptElement | null;
if (script?.src) api.setDefaultStylesheet(new URL('find-your-voice.css', script.src).href);
api.defineElement();

export default api;
