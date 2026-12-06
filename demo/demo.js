// Local preview: lists the mounted campaigns, checks the chosen one and mounts
// the form. Loaded as a file because the page's CSP allows no inline script.
(() => {
  const FYV = window.FindYourVoice;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let controller = null;

  function setList(el, items) {
    el.replaceChildren(...items.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
    (el.closest('section') ?? el).hidden = items.length === 0;
  }

  async function campaigns() {
    const res = await fetch('/campaigns/');
    const entries = await res.json();
    return entries.filter((e) => e.type === 'file' && e.name.endsWith('.json')).map((e) => e.name).sort();
  }

  async function load() {
    const file = $('campaign').value;
    if (!file) return;
    const url = `/campaigns/${encodeURIComponent(file)}`;
    params.set('campaign', file);
    params.set('storage', $('storage').value);
    $('review').checked ? params.set('review', '1') : params.delete('review');
    history.replaceState(null, '', `?${params}`);

    let data;
    try {
      data = await (await fetch(url)).json();
    } catch (err) {
      setList($('problem-list'), [`${file} is not readable JSON: ${err.message}`]);
      return;
    }
    setList($('problem-list'), FYV.validateCampaign(data));
    controller?.destroy();
    controller = null;
    try {
      controller = await FYV.mount('#form', {
        campaign: data,
        stylesheet: '/dist/find-your-voice.css',
        storage: $('storage').value,
        reviewMode: $('review').checked,
        theme: {},
      });
      // Theme comes from theme.css; check what the page actually resolved.
      const css = getComputedStyle($('form'));
      const theme = {};
      for (const [key, cssVar] of Object.entries(FYV.THEME_VARS)) {
        const v = css.getPropertyValue(cssVar).trim();
        if (v.startsWith('#')) theme[key] = v;
      }
      setList($('warnings'), FYV.checkTheme(theme));
    } catch (err) {
      console.error(err);
    }
  }

  async function start() {
    const names = await campaigns();
    $('campaign').replaceChildren(...names.map((n) => new Option(n, n)));
    if (params.get('campaign') && names.includes(params.get('campaign'))) $('campaign').value = params.get('campaign');
    if (params.get('storage')) $('storage').value = params.get('storage');
    $('review').checked = params.has('review');
    for (const id of ['campaign', 'storage', 'review']) $(id).addEventListener('change', load);
    $('controls').addEventListener('submit', (e) => e.preventDefault());
    await load();
  }

  start().catch((err) => setList($('problem-list'), [String(err)]));
})();
